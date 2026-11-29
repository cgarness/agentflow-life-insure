-- Scoped counterparts for the existing cross-agency worker. The original entry points
-- remain the rollback-verified public contract for their existing callers. Keep the
-- node state machine and recovery logic in sync when either worker path changes.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- The scoped implementations below derive from these five installed bodies. Stop if
-- another worker release reached this database after this migration was prepared.
DO $preflight$
DECLARE expected record;
BEGIN
  IF to_regprocedure('private.automation_v2_rollback_guard()') IS NOT NULL OR
     to_regprocedure('private.automation_v2_backed_out()') IS NOT NULL THEN
    RAISE EXCEPTION 'Automations V2 is not installed for execution';
  END IF;
  FOR expected IN SELECT * FROM (VALUES
    ('public.automation_process_events(integer)', 'f65999124e01fc97732b06f9ce61e51f'),
    ('public.automation_claim_work(integer)', '55f075a629773ee6269d972cd1c08c29'),
    ('public.automation_repair_messages(integer)', '20f6b9c11f635178965124373b4a54b0'),
    ('private.automation_repair_replies(integer)', '98eaf5073a63522d0d8b90fa7464ce59'),
    ('private.automation_retry_answer_settlements(integer)', '19fff5de8b41cfec52394f1fd3cb2fab')
  ) body(signature,digest) LOOP
    IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(expected.signature))
       IS DISTINCT FROM expected.digest THEN
      RAISE EXCEPTION 'Unexpected automation worker body for %',expected.signature;
    END IF;
  END LOOP;
END $preflight$;

-- Enrollment off, an unknown organization, a null scope or a backed-out V2 runtime
-- must leave all queues untouched. Keep the control stable during each batch.
CREATE FUNCTION private.automation_org_sweep_enabled(p_organization_id uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
  SELECT to_regprocedure('private.automation_v2_rollback_guard()') IS NULL
    AND to_regprocedure('private.automation_v2_backed_out()') IS NULL
    AND EXISTS (
      SELECT 1 FROM private.automation_release_controls c
      WHERE c.organization_id=p_organization_id AND c.enrollment_enabled FOR SHARE
    )
$$;

CREATE FUNCTION private.automation_retry_answer_settlements_for_org(p_organization_id uuid, p_limit integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pending private.automation_answer_settlements; settled integer:=0; cutoff timestamptz:=clock_timestamp();
BEGIN
  FOR pending IN SELECT * FROM private.automation_answer_settlements WHERE organization_id=p_organization_id AND retry_at<=cutoff
      ORDER BY retry_at,organization_id,call_id LIMIT least(25,greatest(1,coalesce(p_limit,10))) FOR UPDATE SKIP LOCKED LOOP
    BEGIN
      PERFORM private.automation_settle_answered_call(pending.organization_id,pending.call_id);
      DELETE FROM private.automation_answer_settlements
        WHERE organization_id=pending.organization_id AND call_id=pending.call_id;
      settled:=settled+1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE private.automation_answer_settlements SET attempts=attempts+1,last_sqlstate=SQLSTATE,
          retry_at=CASE WHEN clock_timestamp()-first_attempt_at>interval '7 days' THEN 'infinity'::timestamptz
            ELSE clock_timestamp()+least(interval '1 hour',interval '1 minute'*power(2,least(attempts,6))) END
        WHERE organization_id=pending.organization_id AND call_id=pending.call_id;
    END;
  END LOOP;
  RETURN settled;
END $$;

CREATE FUNCTION private.automation_repair_replies_for_org(p_organization_id uuid, p_limit integer) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE pending private.automation_reply_recovery; email public.contact_emails;
BEGIN
  FOR pending IN SELECT * FROM private.automation_reply_recovery WHERE organization_id=p_organization_id AND retry_after<=clock_timestamp()
    ORDER BY retry_after,event_key LIMIT greatest(1,least(100,p_limit)) FOR UPDATE SKIP LOCKED LOOP
    UPDATE private.automation_reply_recovery SET retry_after=clock_timestamp()+interval '1 minute'
      WHERE organization_id=pending.organization_id AND channel=pending.channel AND event_key=pending.event_key;
    BEGIN
      IF pending.channel='email' THEN
        SELECT * INTO email FROM jsonb_populate_record(NULL::public.contact_emails,pending.data);
        IF email.organization_id IS DISTINCT FROM pending.organization_id THEN
          RAISE EXCEPTION 'Automation reply organization mismatch';
        END IF;
        PERFORM private.automation_process_email_reply(email);
      ELSE
        PERFORM public.automation_observe_sms_reply(pending.organization_id,pending.event_key,pending.data->>'from',
          pending.data->>'to',(pending.data->>'at')::timestamptz);
      END IF;
      DELETE FROM private.automation_reply_recovery WHERE organization_id=pending.organization_id AND channel=pending.channel AND event_key=pending.event_key;
    EXCEPTION WHEN OTHERS THEN RAISE LOG 'Automation reply recovery deferred, SQLSTATE %', SQLSTATE;
    END;
  END LOOP;
END $$;

CREATE FUNCTION public.automation_process_events_for_org(p_organization_id uuid, p_limit integer DEFAULT 10)
returns integer language plpgsql security definer set search_path='' as $$
declare
  e private.automation_events;
  candidate record;
  recovery private.automation_intake_recovery;
  visited integer;
  last_interval uuid;
  count_enrolled integer:=0;
  bounded integer:=least(25,greatest(1,coalesce(p_limit,10)));
  cutoff timestamptz:=clock_timestamp();
begin
  if not private.automation_org_sweep_enabled(p_organization_id) then return 0; end if;
  for recovery in select * from private.automation_intake_recovery
    where organization_id=p_organization_id and retry_at<=cutoff order by retry_at,id limit bounded for update skip locked
  loop
    begin
      insert into private.automation_events(organization_id,event_type,source_id,source_revision,contact_id,contact_type,
          campaign_id,lead_source,occurred_at,subject,scope_key,available_at)
        values(recovery.organization_id,recovery.event_type,recovery.source_id,1,recovery.contact_id,
          case when recovery.contact_id is null then null else coalesce(recovery.contact_type,'lead') end,
          recovery.campaign_id,recovery.lead_source,recovery.occurred_at,coalesce(recovery.subject,'{}'::jsonb),recovery.scope_key,
          greatest(cutoff,coalesce(recovery.available_at,cutoff)))
        on conflict do nothing;
      delete from private.automation_intake_recovery where id=recovery.id and organization_id=recovery.organization_id;
    exception when others then
      update private.automation_intake_recovery set attempts=attempts+1,last_sqlstate=sqlstate,
        retry_at=cutoff+interval '1 minute' where id=recovery.id and organization_id=recovery.organization_id;
      raise warning 'Automation intake repair delayed (SQLSTATE %)',sqlstate;
    end;
  end loop;

  -- A paused workflow never holds another interval behind its cursor.
  for candidate in select d.organization_id,d.event_id,d.interval_id from private.automation_deferred_admissions d
    join public.workflows w on w.id=d.workflow_id and w.organization_id=d.organization_id
    join private.automation_release_controls c on c.organization_id=w.organization_id
    where d.organization_id=p_organization_id and w.status<>'paused' and c.enrollment_enabled and d.retry_at<=cutoff order by d.retry_at,d.event_id,d.interval_id
    limit bounded for update of d skip locked for share of w,c
  loop
    begin
      select * into strict e from private.automation_events where id=candidate.event_id and organization_id=candidate.organization_id;
      count_enrolled:=count_enrolled+private.automation_admit_event(e,candidate.interval_id);
      delete from private.automation_deferred_admissions where event_id=e.id and interval_id=candidate.interval_id
        and organization_id=candidate.organization_id;
    exception when others then
      update private.automation_deferred_admissions set attempts=attempts+1,last_sqlstate=sqlstate,retry_at=cutoff+interval '1 minute'
        where event_id=candidate.event_id and interval_id=candidate.interval_id and organization_id=candidate.organization_id;
      raise warning 'Automation admission repair delayed (SQLSTATE %)',sqlstate;
    end;
  end loop;

  for e in select ev.* from private.automation_events ev
    join private.automation_release_controls ctl using(organization_id)
    where ev.organization_id=p_organization_id and ev.processed_at is null and ev.available_at<=cutoff and ctl.enrollment_enabled
    order by ev.available_at,ev.id limit bounded for update of ev skip locked for share of ctl
  loop
    if e.event_type='appointment_changed' then
      begin
        perform private.automation_refresh_appointment_runs(e.organization_id,e.subject->>'appointment_id');
        update private.automation_events set processed_at=clock_timestamp(),available_at=clock_timestamp() where id=e.id;
      exception when others then
        -- Every run is still checked against the appointment when it is next leased.
        update private.automation_events set available_at=cutoff+interval '1 minute' where id=e.id;
        raise warning 'Automation appointment refresh delayed (SQLSTATE %)',sqlstate;
      end;
      continue;
    end if;
    visited:=0;
    last_interval:=e.interval_cursor;
    for candidate in select i.id,i.workflow_id from public.automation_intervals i
      where i.organization_id=e.organization_id and i.starts_at<=e.occurred_at
        and (i.ends_at is null or i.ends_at>e.occurred_at)
        and (e.interval_cursor is null or i.id>e.interval_cursor)
      order by i.id limit 25
    loop
      visited:=visited+1;
      last_interval:=candidate.id;
      begin
        count_enrolled:=count_enrolled+private.automation_admit_event(e,candidate.id);
      exception when others then
        insert into private.automation_deferred_admissions(organization_id,event_id,interval_id,workflow_id,retry_at,attempts,last_sqlstate)
          values(e.organization_id,e.id,candidate.id,candidate.workflow_id,cutoff+interval '1 minute',1,sqlstate)
          on conflict(event_id,interval_id) do nothing;
        raise warning 'Automation admission retained for repair (SQLSTATE %)',sqlstate;
      end;
    end loop;
    update private.automation_events set processed_at=case when visited<25 then clock_timestamp() end,
      available_at=clock_timestamp(),interval_cursor=last_interval where id=e.id;
  end loop;
  -- Finish this agency's recorded late-answer cleanups after its admissions.
  perform private.automation_retry_answer_settlements_for_org(p_organization_id,bounded);
  return count_enrolled;
end $$;

CREATE FUNCTION public.automation_claim_work_for_org(p_organization_id uuid, p_limit integer DEFAULT 10)
returns setof jsonb language plpgsql security definer set search_path='' as $$
declare
  run private.automation_runs;
  graph jsonb;
  node jsonb;
  origin private.automation_events;
  slot_id uuid;
  slot_start timestamptz;
  calendar_start timestamptz;
  token uuid;
  previous_intent text;
  cutoff timestamptz := clock_timestamp();
  bounded integer := least(25,greatest(1,coalesce(p_limit,10)));
  leased integer := 0;
  examined integer := 0;
  fetched integer;
begin
  if not private.automation_org_sweep_enabled(p_organization_id) then return; end if;
  loop
    fetched:=0;
    for run in
      select r.* from private.automation_runs r
      join public.workflows w on w.id=r.workflow_id and w.organization_id=r.organization_id
      where r.organization_id=p_organization_id and w.status='active' and not r.workflow_paused and r.status in ('queued','waiting','held')
        and greatest(r.due_at,r.leased_until)<=cutoff
      order by greatest(r.due_at,r.leased_until),r.id limit bounded-leased for update of r skip locked
    loop
      fetched:=fetched+1;
      examined:=examined+1;
      if private.automation_settle_stop(run) then continue; end if;
      -- Its appointment moved after it gave a reminder, and admitting the new time will decide whether the
      -- automation starts again. Until then the run does nothing on the old time.
      if private.automation_awaits_restart(run) then
        update private.automation_runs set due_at=clock_timestamp()+interval '1 minute',updated_at=clock_timestamp()
          where id=run.id;
        continue;
      end if;
      select v.graph into graph from public.workflow_versions v
        where v.id=run.version_id and v.organization_id=run.organization_id and v.workflow_id=run.workflow_id;
      select n into node from jsonb_array_elements(graph->'nodes') n where n->>'id'=run.current_node_id;
      select * into origin from private.automation_events ev where ev.id=run.event_id and ev.organization_id=run.organization_id;
      slot_id:=null;
      slot_start:=null;
      calendar_start:=null;
      if origin.event_type='appointment_booked' then
        select s.occurrence_id,s.starts_at into slot_id,slot_start
          from private.automation_appointment_state(run.organization_id,nullif(origin.subject->>'appointment_id','')::uuid) s;
        select a.start_time into calendar_start from public.appointments a
          where a.organization_id=run.organization_id and a.id=nullif(origin.subject->>'appointment_id','')::uuid;
        calendar_start:=coalesce(calendar_start,slot_start);
      end if;
      -- An appointment moved away and back to the time a reminder was for is still at that time, so the reminder still
      -- describes it: the run follows the slot the appointment is in now.
      if run.reminded_for is not null and slot_id is not null and run.reminded_for is distinct from slot_id
          and exists (select 1 from private.appointment_occurrences o where o.organization_id=run.organization_id
            and o.id=run.reminded_for and o.scheduled_start=slot_start) then
        if run.anchor_id is not distinct from run.reminded_for then run.anchor_id:=slot_id; run.anchor_at:=slot_start; end if;
        run.reminded_for:=slot_id;
      end if;
      token:=gen_random_uuid();
      update private.automation_runs set lease_token=token,leased_until=clock_timestamp()+interval '2 minutes',leased_for=slot_id,
          reminded_for=run.reminded_for,anchor_id=run.anchor_id,anchor_at=run.anchor_at
        where id=run.id;
      -- A message whose provider result arrived while its run was stopped (a cancellation before the receipt) is
      -- finished from that result when the run carries on, never handed out again: written again for another time,
      -- it could not replay the accepted request.
      if node->>'type' in ('send_sms','send_email') then
        select i.status into previous_intent from private.automation_intents i where i.organization_id=run.organization_id
          and i.run_id=run.id and i.node_id=run.current_node_id;
        if previous_intent in ('accepted','failed') then
          perform public.automation_finish_node(run.id,token,previous_intent,
            case previous_intent when 'failed' then 'The provider did not accept this message' end);
          continue;
        end if;
      end if;
      -- A reminder is written for the time it became due for. When the appointment has moved since and the
      -- automation is not starting again for the new time, that reminder is not sent, and the run goes on to
      -- its next step, which follows the current time. A message that may already be with a provider is
      -- reconciled instead.
      if node->>'type' in ('send_sms','send_email') and run.reminded_for is not null
          and run.reminded_for is distinct from slot_id
          and not exists (select 1 from private.automation_intents i where i.organization_id=run.organization_id
            and i.run_id=run.id and i.node_id=run.current_node_id and i.status<>'prepared') then
        perform public.automation_finish_node(run.id,token,'skipped','The appointment moved after this reminder was due');
        continue;
      end if;
      -- A message timed before its appointment is not sent once the appointment has started, as a reminder wait whose
      -- time passed is not: one held until then (by sending hours, a limit, a pause) is skipped, and the run goes on. So
      -- is any message for an appointment that now begins at or before its booking, or, for a booking whose appointment
      -- was reopened, at or before that reopening (any recorded one, after the start included), which admission and
      -- pacing count it from. Reopened after the start, the appointment gets nothing more, as when the worker saw the
      -- cancellation: a run is carried on only for a time still to come. Started means by the slot
      -- record and by the calendar alike: a move the slot record missed to a time still ahead (a capture gap) is held by
      -- the final check until the record catches up, never dropped here (automation_message_issue applies the same rule).
      if node->>'type' in ('send_sms','send_email') and origin.event_type='appointment_booked'
          and greatest(slot_start,calendar_start)<=clock_timestamp()
          and (coalesce(run.paced_from,origin.occurred_at)<least(slot_start,calendar_start)
            or greatest(slot_start,calendar_start)<=greatest(origin.occurred_at,private.automation_stood_again(
              run.organization_id,nullif(origin.subject->>'appointment_id','')::uuid,origin.occurred_at)))
          and not exists (select 1 from private.automation_intents i where i.organization_id=run.organization_id
            and i.run_id=run.id and i.node_id=run.current_node_id and i.status<>'prepared') then
        perform public.automation_finish_node(run.id,token,'skipped','The appointment had already started');
        continue;
      end if;
      previous_intent:=null;
      if node->>'type' in ('send_sms','send_email') then
        insert into private.automation_intents(organization_id,run_id,node_id,status)
          values(run.organization_id,run.id,run.current_node_id,'prepared') on conflict do nothing;
        select i.status into previous_intent from private.automation_intents i where i.run_id=run.id
          and i.node_id=run.current_node_id and i.organization_id=run.organization_id;
      end if;
      return next jsonb_build_object('organization_id',run.organization_id,'workflow_id',run.workflow_id,
        'version_id',run.version_id,'run_id',run.id,'contact_id',run.contact_id,'contact_type',run.contact_type,
        'lease_token',token,'node_id',run.current_node_id,'status',run.status,
        'due_lag_ms',greatest(0,round(extract(epoch from cutoff-run.due_at)*1000)),
        'uncertain_handoff',previous_intent='handed_off','stop_on_reply',graph#>'{settings,stop_on_reply}','graph',graph,
        'trigger',origin.event_type,
        'context',jsonb_strip_nulls(jsonb_build_object(
          'appointment_start',case origin.event_type
            when 'appointment_booked' then slot_start
            when 'appointment_outcome_recorded' then (select o.scheduled_start from private.appointment_occurrences o
              where o.organization_id=run.organization_id and o.id=nullif(origin.subject->>'occurrence_id','')::uuid) end,
          'agency_timezone',private.automation_agency_time_zone(run.organization_id),
          'caller_phone',origin.subject->>'caller_phone',
          'sms_purpose',(select p.purpose from private.automation_sms_purposes p
            where p.organization_id=run.organization_id and p.version_id=run.version_id and p.node_id=run.current_node_id))));
      leased:=leased+1;
    end loop;
    -- Leased and stopped runs no longer match, so another pass only sees work not yet examined.
    exit when fetched=0 or leased>=bounded or examined>=bounded*8;
  end loop;
end $$;

CREATE FUNCTION public.automation_repair_messages_for_org(p_organization_id uuid, p_limit integer DEFAULT 10) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m private.automation_messages; n integer:=0;
BEGIN
  IF NOT private.automation_org_sweep_enabled(p_organization_id) THEN RETURN 0; END IF;
  FOR m IN SELECT * FROM private.automation_messages WHERE organization_id=p_organization_id AND projected_at IS NULL AND provider_id IS NOT NULL AND repair_after<=now()
    ORDER BY repair_after,id LIMIT greatest(1,least(100,p_limit)) FOR UPDATE SKIP LOCKED LOOP
    UPDATE private.automation_messages SET repair_after=clock_timestamp()+interval '1 minute' WHERE id=m.id;
    BEGIN
      IF private.automation_project_message(m) THEN n:=n+1; END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE LOG 'Automation history projection % needs repair, SQLSTATE %',m.id,SQLSTATE;
    END;
  END LOOP;
  PERFORM private.automation_repair_replies_for_org(p_organization_id,p_limit);
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION private.automation_org_sweep_enabled(uuid),
  private.automation_retry_answer_settlements_for_org(uuid,integer),
  private.automation_repair_replies_for_org(uuid,integer)
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.automation_process_events_for_org(uuid,integer),
  public.automation_claim_work_for_org(uuid,integer),
  public.automation_repair_messages_for_org(uuid,integer)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.automation_process_events_for_org(uuid,integer),
  public.automation_claim_work_for_org(uuid,integer),
  public.automation_repair_messages_for_org(uuid,integer)
  TO service_role;

COMMIT;
