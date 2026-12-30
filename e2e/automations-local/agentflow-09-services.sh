# Sourced only by run.sh in a new synthetic 136-history job. Never publish a
# port, attach an existing volume or print the local keys or container logs.
af09_prepare_services() {
  [[ ${AF09_STAGE:-} == services && ${SMS_TEST_HISTORY:-} == 136 &&
    "$db" =~ ^af-auto-test-[0-9]+-db$ && "$db" == "$prefix-db" &&
    "$auth" == "$prefix-auth" && "$network" == "$prefix-net" &&
    $PGOPTIONS == '-c agentflow.synthetic_channels=on' ]]
  [[ $(docker network inspect -f '{{.Internal}}' "$network") == true ]]
  [[ $(docker inspect -f '{{index .Config.Labels "agentflow-test"}}' "$db") == automations ]]
  [[ $("${sql[@]}" -Atc 'SHOW wal_level') == logical ]]
  local admin=(docker exec -i -e PGPASSWORD "$db" psql -XqAt -U supabase_admin -d postgres -v ON_ERROR_STOP=1)
  "${admin[@]}" <<'SQL'
DO $$ BEGIN
  IF to_regclass('public.organizations') IS NOT NULL OR to_regclass('storage.objects') IS NOT NULL
     OR current_setting('cron.launch_active_jobs') <> 'off' THEN
    RAISE EXCEPTION 'A new disposable cluster is required';
  END IF;
END $$;
\getenv pw PGPASSWORD
ALTER ROLE supabase_storage_admin PASSWORD :'pw';
CREATE SCHEMA IF NOT EXISTS _realtime AUTHORIZATION supabase_admin;
SQL
  local -x ANON_KEY SERVICE_KEY DATABASE_URL AUTH_JWT_SECRET
  ANON_KEY=$(node -p "require(process.env.AUTOMATIONS_LOCAL_SETTINGS).ANON_KEY")
  SERVICE_KEY=$(node -p "require(process.env.AUTOMATIONS_LOCAL_SETTINGS).SERVICE_ROLE_KEY")
  AUTH_JWT_SECRET="$GOTRUE_JWT_SECRET"
  DATABASE_URL="postgres://supabase_storage_admin:$PGPASSWORD@$db/postgres"
  start "$prefix-storage" -e ANON_KEY -e SERVICE_KEY -e AUTH_JWT_SECRET -e DATABASE_URL \
    -e POSTGREST_URL="http://$rest:3000" -e STORAGE_BACKEND=file -e FILE_STORAGE_BACKEND_PATH=/var/lib/storage \
    -e GLOBAL_S3_BUCKET=af09 -e REGION=local -e TENANT_ID=af09 -e FILE_SIZE_LIMIT=52428800 \
    -e ENABLE_IMAGE_TRANSFORMATION=false -e PORT=5000 supabase/storage-api:v1.44.11
  local status attempt
  for attempt in {1..90}; do
    status=$("${admin[@]}" -c "SELECT to_regclass('storage.objects') IS NOT NULL AND
       to_regclass('storage.buckets') IS NOT NULL AND EXISTS (SELECT FROM information_schema.columns
       WHERE table_schema='storage' AND table_name='objects' AND column_name='version')")
    if [[ $status == t ]] && docker exec "$prefix-storage" node -e \
      "fetch('http://127.0.0.1:5000/status').then(r=>process.exit(r.ok?0:1))" >/dev/null 2>&1; then break; fi
    [[ $attempt != 90 ]] || { echo 'Native Storage did not start' >&2; return 1; }
    sleep 1
  done
  [[ $status == t ]]
  # Storage still owns the native tables. Only the disposable DDL installer
  # needs policy creation rights. Authenticated API roles are unchanged.
  if [[ $("${admin[@]}" -c "SELECT pg_has_role('postgres','supabase_storage_admin','USAGE')") != t ]]; then
    [[ $("${admin[@]}" -c "SELECT pg_has_role('postgres','supabase_storage_admin','MEMBER')") == f ]]
    "${admin[@]}" -c 'GRANT supabase_storage_admin TO postgres WITH INHERIT TRUE'
    af09_temp_storage_grant=1
  fi
}

af09_run_services() {
  [[ $AF09_STAGE == services && $("${sql[@]}" -Atc 'SHOW cron.launch_active_jobs') == off ]]
  if [[ ${af09_temp_storage_grant:-0} == 1 ]]; then
    docker exec -e PGPASSWORD "$db" psql -Xq -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
      -c 'REVOKE supabase_storage_admin FROM postgres'
  fi
  local -x API_JWT_SECRET METRICS_JWT_SECRET SECRET_KEY_BASE DB_ENC_KEY DB_PASSWORD
  API_JWT_SECRET="$GOTRUE_JWT_SECRET"
  METRICS_JWT_SECRET="$GOTRUE_JWT_SECRET"
  SECRET_KEY_BASE=$(openssl rand -hex 64)
  DB_ENC_KEY=$(openssl rand -hex 8)
  DB_PASSWORD="$PGPASSWORD"
  start "$prefix-realtime" --network-alias realtime-dev.supabase-realtime \
    -e PORT=4000 -e DB_HOST="$db" -e DB_PORT=5432 -e DB_USER=supabase_admin -e DB_PASSWORD \
    -e DB_NAME=postgres -e DB_AFTER_CONNECT_QUERY='SET search_path TO _realtime' \
    -e DB_ENC_KEY -e API_JWT_SECRET -e METRICS_JWT_SECRET -e SECRET_KEY_BASE \
    -e DB_IP_VERSION=ipv4 -e ERL_AFLAGS='-proto_dist inet_tcp' -e DNS_NODES="''" \
    -e RLIMIT_NOFILE=10000 -e APP_NAME=realtime -e SEED_SELF_HOST=true \
    -e SELF_HOST_TENANT_NAME=realtime-dev -e RUN_JANITOR=false supabase/realtime:v2.78.18
  "${clean[@]}" node e2e/automations-local/agentflow-09-fixture.mjs |
    "${clean[@]}" node e2e/automations-local/agentflow-09-services.mjs
}
