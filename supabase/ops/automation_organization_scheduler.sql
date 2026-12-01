-- Enable only after an authenticated empty tick at the dedicated Edge route is verified.
-- Disable with SELECT cron.unschedule('automations-ffl-chris-garness-minute') as the job owner.
DO $install$
DECLARE
  pilot constant uuid := 'a0000000-0000-0000-0000-000000000001';
  job_name constant text := 'automations-ffl-chris-garness-minute';
  worker_path constant text := '/functions/v1/automation-organization-worker';
  command_text constant text := $tick$
SELECT net.http_post(
  url := 'https://jncvvsvckxhqgqvkppmj.supabase.co/functions/v1/automation-organization-worker',
  body := jsonb_build_object('organization_id', ctl.organization_id),
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'X-Automation-Timestamp', tick.epoch,
    'X-Automation-Signature', encode(extensions.hmac(
      convert_to(concat_ws(chr(10), 'automation-organization-worker', ctl.organization_id::text, tick.epoch), 'UTF8'),
      convert_to(config.workflow_internal_secret, 'UTF8'), 'sha256'), 'hex')),
  timeout_milliseconds := 30000)
FROM private.automation_release_controls ctl
JOIN private.workflow_engine_config config ON rtrim(config.supabase_url, '/') = 'https://jncvvsvckxhqgqvkppmj.supabase.co'
CROSS JOIN (SELECT floor(extract(epoch FROM statement_timestamp()))::bigint::text AS epoch) tick
WHERE ctl.organization_id = 'a0000000-0000-0000-0000-000000000001'
  AND ctl.enrollment_enabled AND length(config.workflow_internal_secret) > 0
  AND NOT EXISTS (SELECT FROM net.http_request_queue q
    WHERE q.url = 'https://jncvvsvckxhqgqvkppmj.supabase.co/functions/v1/automation-organization-worker')
$tick$;
BEGIN
  IF current_user <> 'postgres' OR NOT pg_try_advisory_xact_lock(hashtextextended(job_name,0)) THEN
    RAISE EXCEPTION 'The production job owner must install the schedule without concurrent changes';
  END IF;
  IF EXISTS (SELECT FROM cron.job WHERE jobname = job_name AND username = current_user
      AND schedule = '* * * * *' AND command = command_text AND active)
      AND NOT EXISTS (SELECT FROM cron.job WHERE jobname <> job_name AND active
        AND (position(worker_path in command)>0 OR command ILIKE '%/workflow-resume-paused%')) THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT FROM cron.job WHERE jobname = job_name OR
        (active AND (position(worker_path in command)>0 OR command ILIKE '%/workflow-resume-paused%'))) THEN
    RAISE EXCEPTION 'A conflicting schedule already exists';
  END IF;
  IF NOT EXISTS (SELECT FROM private.automation_release_controls ctl JOIN public.organizations org ON org.id=ctl.organization_id
      WHERE ctl.organization_id=pilot AND org.name='Family First Life - Chris Garness' AND ctl.enrollment_enabled)
      OR (SELECT count(*) FROM private.workflow_engine_config WHERE rtrim(supabase_url,'/')='https://jncvvsvckxhqgqvkppmj.supabase.co'
        AND length(workflow_internal_secret)>0) <> 1 THEN
    RAISE EXCEPTION 'Pilot or internal worker configuration changed';
  END IF;
  IF to_regprocedure('public.automation_process_events_for_org(uuid,integer)') IS NULL
     OR to_regprocedure('public.automation_claim_work_for_org(uuid,integer)') IS NULL
     OR to_regprocedure('public.automation_repair_messages_for_org(uuid,integer)') IS NULL THEN
    RAISE EXCEPTION 'Organization worker database functions are missing';
  END IF;
  IF EXISTS (SELECT FROM public.workflows WHERE organization_id=pilot AND status::text='active')
    OR EXISTS (SELECT FROM public.workflow_versions WHERE organization_id=pilot)
    OR EXISTS (SELECT FROM public.automation_intervals WHERE organization_id=pilot AND ends_at IS NULL)
    OR EXISTS (SELECT FROM private.automation_runs WHERE organization_id=pilot)
    OR EXISTS (SELECT FROM private.automation_messages WHERE organization_id=pilot)
    OR EXISTS (SELECT FROM private.automation_intents WHERE organization_id=pilot) THEN
    RAISE EXCEPTION 'Pilot work exists; recheck before enabling this new schedule';
  END IF;
  PERFORM cron.schedule(job_name, '* * * * *', command_text);
END
$install$;
