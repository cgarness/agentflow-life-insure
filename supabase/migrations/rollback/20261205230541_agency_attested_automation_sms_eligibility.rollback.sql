BEGIN;
SET LOCAL lock_timeout = '5s';

DO $guard$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=
      'private.automation_sms_refused(uuid,text,text,text)'::regprocedure)
      NOT IN ('1c208cecffa1f9d5589138d999830fc8','5ab1060710c742ce785def7a9724fe17') THEN
    RAISE EXCEPTION 'Unexpected SMS refusal function. Review its current definition.';
  END IF;
END $guard$;

-- Serialize the precondition with configuration changes. Keep all dispatch receipts.
LOCK TABLE private.automation_sms_route_policies IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF EXISTS (SELECT FROM private.automation_sms_route_policies
      WHERE purpose='marketing' AND basis='agency_attested') THEN
    RAISE EXCEPTION 'Retire agency-attested marketing routes before rolling back this migration.';
  END IF;
END $guard$;

ALTER TABLE private.automation_sms_route_policies
  DROP CONSTRAINT automation_sms_route_policies_check1,
  ADD CONSTRAINT automation_sms_route_policies_check1 CHECK (
    (purpose='informational' AND basis='agency_attested') OR
    (purpose='marketing' AND basis='agency_written'));

CREATE OR REPLACE FUNCTION private.automation_sms_refused(p_org uuid,p_phone text,p_purpose text,p_campaign text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT EXISTS (SELECT FROM private.automation_sms_permission_records f
    WHERE f.organization_id=p_org AND f.phone_e164=p_phone AND f.purpose=p_purpose AND f.decision='refused'
      AND NOT EXISTS (SELECT FROM private.automation_sms_permission_records grant_record
        WHERE grant_record.organization_id=f.organization_id AND grant_record.phone_e164=f.phone_e164
          AND grant_record.purpose=f.purpose AND grant_record.campaign_sid=p_campaign
          AND grant_record.decision='written_permission' AND grant_record.recorded_at>f.recorded_at
          AND grant_record.recorded_at<=clock_timestamp() AND grant_record.revoked_at IS NULL
          AND grant_record.valid_until>clock_timestamp()))
$$;

COMMIT;
