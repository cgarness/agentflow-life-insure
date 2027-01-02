#!/usr/bin/env bash
# Only local binaries, new database, disposable accounts and loopback HTTP.
# Python: psycopg[binary], aiosmtpd, requests, pyotp, playwright. Node >=22, npm ci.
# ITEM06_PGBIN: PG 17.6 bin directory. ITEM06_AUTH_BIN: GoTrue v2.177.0 executable,
# migrations/ adjacent. ITEM06_POSTGREST: PostgREST 13.0.7. CHROMIUM: local executable.
# With no arguments, run --trust --sql --provider --browser. Run --long separately
# for a real 905-second incomplete MFA timeout test. No production URI accepted.
set -euo pipefail
cd "$(dirname "$0")/../../.."
umask 077
export ITEM06_TMP
ITEM06_TMP="$(mktemp -d)"
trap 'rm -rf -- "$ITEM06_TMP"' EXIT
export PYTHONDONTWRITEBYTECODE=1
python3 -u - "$@" <<'PY_ITEM06'
"""Disposable, loopback-only Supabase Auth with a private mail sink."""
import html.parser,json,logging,os,queue,secrets,shutil,socket,subprocess,sys,time,uuid
from contextlib import ExitStack,contextmanager
from email import policy
from email.parser import BytesParser
from pathlib import Path
from urllib import parse as url
from aiosmtpd.controller import Controller
import psycopg,requests
logging.disable(logging.CRITICAL)
import runpy, re
TESTS = Path("scripts/tests/communications-agreement")
M = Path("supabase/migrations")
PG=Path(os.environ["ITEM06_PGBIN"]).resolve(strict=True)
AUTH=Path(os.environ["ITEM06_AUTH_BIN"]).resolve(strict=True)
REST=Path(os.environ["ITEM06_POSTGREST"]).resolve(strict=True)
ROOT=Path(os.environ["ITEM06_TMP"])
def private_env():
 return dict(env(), PATH=os.environ["PATH"], PYTHONPATH=os.environ.get("PYTHONPATH",""),
             PYTHONDONTWRITEBYTECODE="1", DENO_DIR=os.environ.get("DENO_DIR",str(ROOT/"deno")))
local="127.0.0.1"
LO=local
http=requests.Session();http.trust_env=False
def env():return dict(PATH='/usr/bin:/bin',HOME=str(ROOT),TMPDIR=str(ROOT),TZ='UTC',LC_ALL='C')
def port():
 with socket.socket() as s:
  s.bind((local,0));return s.getsockname()[1]
def must(v,msg):
 if not v:raise RuntimeError(msg)
def say(*s):print(*s,flush=True)
class Mail:
 def __init__(self):self.sender=None;self.box=queue.Queue();self.n=0
 async def handle_DATA(self,server,session,envelope):
  if not self.sender or not self.sender.endswith('@example.invalid') or envelope.rcpt_tos!=[self.sender]:return '550 private test account only'
  self.box.put(envelope.content);self.n+=1;return '250 OK'
 def delivery(self,origin):
  class Parser(html.parser.HTMLParser):
   def __init__(self):super().__init__();self.links=[]
   def handle_starttag(self,tag,attrs):
    if tag=='a':self.links.append(dict(attrs).get('href',''))
  mail=BytesParser(policy=policy.default).parsebytes(self.box.get(timeout=6))
  parser=Parser();parser.feed(mail.get_body(preferencelist=('html',)).get_content())
  must(len(parser.links)==1,'single local link')
  u=url.urlsplit(parser.links[0])
  must((u.scheme,u.netloc,u.path)==('http',url.urlsplit(origin).netloc,'/auth/v1/verify') and u.hostname==local and url.parse_qs(u.query).get('type')==['recovery'],'local mail link location')
  return parser.links[0]

@contextmanager
def stack(ttl=300):
 ports=set()
 while len(ports)<5:ports.add(port())
 dbport,api,www,smtp,home=ports
 auth=f'http://{local}:{api}';origin=f'http://{local}:{www}';dest=origin+'/reset-password'
 passwd=secrets.token_hex(32);db=ROOT/('run_'+secrets.token_hex(5));pg=[str(PG/'pg_ctl'),'-D',str(db)]
 with ExitStack() as clean:
  clean.callback(shutil.rmtree,db,ignore_errors=False)
  subprocess.run([str(PG/'initdb'),'--no-locale','--encoding=UTF8','-D',str(db),'--auth-host=scram-sha-256','--auth-local=peer','--pwfile=/dev/stdin','-U','fixture_admin'],input=(passwd+'\n').encode(),env=env(),stdout=subprocess.DEVNULL,check=True)
  subprocess.run(pg+['-l',str(db/'pg.log'),'-o',f"-k '' -p {dbport} -h {local} -c shared_buffers=32MB -c wal_level=logical -c log_min_error_statement=panic -c log_min_messages=panic",'-w','start'],check=True,env=env(),stdout=subprocess.DEVNULL)
  clean.callback(subprocess.run,pg+['-m','fast','-w','stop'],env=env(),check=True,stdout=subprocess.DEVNULL)
  sql=clean.enter_context(psycopg.connect(host=local,port=dbport,user='fixture_admin',password=passwd,dbname='postgres',autocommit=True))
  sql.execute('CREATE ROLE postgres NOLOGIN BYPASSRLS CREATEROLE; CREATE SCHEMA auth');sql.execute('ALTER DATABASE postgres SET search_path=auth,public')
  mailbox=Mail();mail=Controller(mailbox,hostname=local,port=smtp);mail.start();clean.callback(mail.stop)
  opts=dict(GOTRUE_DB_DRIVER='postgres',GOTRUE_DB_DATABASE_URL=f'postgres://fixture_admin:{passwd}@{local}:{dbport}/postgres?sslmode=disable',GOTRUE_DB_NAMESPACE='auth',GOTRUE_DB_MIGRATIONS_PATH=str(AUTH.parent/'migrations'),GOTRUE_SITE_URL=f'http://{local}:{home}',GOTRUE_URI_ALLOW_LIST=dest,GOTRUE_API_HOST=local,GOTRUE_API_PORT=str(api),PORT=str(api),
    GOTRUE_JWT_SECRET=secrets.token_hex(36),GOTRUE_JWT_AUD='authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME='authenticated',GOTRUE_JWT_EXP='3600',
    GOTRUE_EXTERNAL_EMAIL_ENABLED='true',GOTRUE_MAILER_AUTOCONFIRM='true',GOTRUE_SMTP_HOST=local,GOTRUE_SMTP_PORT=str(smtp),
    GOTRUE_SMTP_ADMIN_EMAIL='sender@example.invalid',GOTRUE_SMTP_SENDER_NAME='Rehearsal',GOTRUE_SMTP_MAX_FREQUENCY='1s',GOTRUE_RATE_LIMIT_EMAIL_SENT='15',
    GOTRUE_MAILER_OTP_EXP=str(ttl),GOTRUE_MAILER_URLPATHS_RECOVERY='/auth/v1/verify',API_EXTERNAL_URL=origin+'/auth/v1',GOTRUE_LOG_LEVEL='error',
    GOTRUE_MFA_TOTP_ENROLL_ENABLED='true',GOTRUE_MFA_TOTP_VERIFY_ENABLED='true',GOTRUE_MFA_MAX_ENROLLED_FACTORS='10',GOTRUE_SESSIONS_ALLOW_LOW_AAL='15m')
  server=subprocess.Popen([str(AUTH)],env={**env(),**opts},cwd=AUTH.parent,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
  def stop():
   if server.poll() is None:server.terminate()
   try:server.wait(timeout=5)
   except subprocess.TimeoutExpired:server.kill();server.wait()
  clean.callback(stop)
  for i in range(110):
   must(server.poll() is None,'local auth startup')
   try:
    if http.get(auth+'/health',timeout=.4,allow_redirects=False).json()['version']=='v2.177.0':break
   except requests.RequestException:pass
   time.sleep(.08)
  else:raise RuntimeError('Auth health')
  must(sql.execute('select count(*) from auth.users').fetchone()==(0,),'empty database')
  yield sql,auth,origin,mailbox,opts['GOTRUE_JWT_SECRET']
def baseline(sql):
 return sql.execute("SELECT id::text,raw_app_meta_data->>'organization_id',raw_app_meta_data->>'role',raw_app_meta_data->>'is_super_admin',role,email_confirmed_at is not null FROM auth.users order by id").fetchall()
def fixtures(sql,auth,mb):
 must(url.urlsplit(auth).hostname==local,'local fixture server')
 ids={};profiles={};orgA,orgB=str(uuid.uuid4()),str(uuid.uuid4())
 for typ,org,role in [('owner',orgA,'Admin'),('admin',orgB,'Admin'),('agent',orgB,'Agent'),('leader',orgB,'Team Leader')]:
  addr=typ+'-'+secrets.token_hex(5)+'@example.invalid';pw=secrets.token_urlsafe(26)+'9!xX'
  r=http.post(auth+'/signup',json=dict(email=addr,password=pw,data={'app_wizard_completed':True}),timeout=5,allow_redirects=False)
  must(r.status_code==200,'disposable signup')
  uid=r.json()['user']['id']
  meta=dict(organization_id=org,role=role,is_super_admin=bool(typ=='owner'))
  sql.execute("update auth.users set raw_app_meta_data=raw_app_meta_data||%s::jsonb where id=%s",(json.dumps(meta),uid))
  profiles[uid]=dict(id=uid,status='Active',first_name='Sample',last_name=typ.title(),email=addr,platform_role=None,**meta)
  ids[typ]=(addr,pw,uid)
  if typ=='owner':mb.sender=addr
 snap=baseline(sql)
 must(len(snap)==4 and sum(x[3]=='true' for x in snap)==1 and mb.n==0,'single test owner')
 return ids,profiles,snap

A='20270101211033_item06_verification_status'
B='20270101211037_item06_require_verification'
PUBLISHED=('call_scripts','calls','campaign_leads','campaigns','dnc_list','notifications',
           'phone_numbers','phone_settings','wins')
def apply(sql,name,reverse=False):
 path=M/'rollback'/(name+'.rollback.sql') if reverse else M/(name+'.sql')
 script=path.read_text()
 must(len(script)>250,'empty migration '+name)
 sql.execute(script)

def setup(sql,ids,profiles):
 # Narrow current-schema fixture. No scheduling, customer content, or external services.
 # Standard auth roles and helper contracts, non-superuser migration installer.
 pw=secrets.token_hex(32)
 sql.execute("""
 SET search_path=public;
 CREATE ROLE anon NOLOGIN;
 CREATE ROLE authenticated NOLOGIN;
 CREATE ROLE service_role NOLOGIN BYPASSRLS;
 CREATE ROLE authenticator NOINHERIT LOGIN PASSWORD '%s';
 GRANT anon,authenticated,service_role TO authenticator;
 GRANT authenticator TO postgres WITH ADMIN TRUE;
 GRANT SET ON PARAMETER "pgrst.db_pre_request" TO postgres;
 ALTER DATABASE postgres OWNER TO postgres;
 ALTER SCHEMA public OWNER TO postgres;
 CREATE SCHEMA private AUTHORIZATION postgres;
 CREATE SCHEMA storage AUTHORIZATION postgres;
 CREATE SCHEMA realtime AUTHORIZATION postgres;
 GRANT USAGE ON SCHEMA auth TO postgres,authenticated,anon,service_role;
 GRANT SELECT ON auth.sessions,auth.users,auth.mfa_factors TO postgres;
 CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),auth.jwt()->>'sub')::uuid $$;
 CREATE PUBLICATION supabase_realtime;
 ALTER PUBLICATION supabase_realtime OWNER TO postgres;
 SET ROLE postgres;
 SET agentflow.item06_disposable='yes';
 CREATE TABLE public.profiles(id uuid PRIMARY KEY, organization_id uuid NOT NULL,
  status text,role text,is_super_admin boolean NOT NULL, first_name text,last_name text,
  platform_role text,email text);
 ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
 GRANT SELECT ON public.profiles TO authenticated;
 CREATE POLICY profile_self ON public.profiles FOR SELECT TO authenticated USING (id=auth.uid());
 GRANT USAGE ON SCHEMA storage,realtime TO authenticated;
 """ % pw)
 # Only the owner UUID in this existing constraint is replaced, using the local signup.
 owner_check=next(M.glob('20261212031911_*.sql')).read_text().split('ALTER TABLE public.profiles ADD CONSTRAINT ',1)[1].split(';',1)[0]
 sql.execute('ALTER TABLE public.profiles ADD CONSTRAINT '+re.sub(r"[0-9a-f-]{36}",ids['owner'][2],owner_check))
 for table in ['storage.objects','realtime.messages']+['public.'+n for n in PUBLISHED]:
  sql.execute(f"""CREATE TABLE {table}(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, note text);
  ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
  GRANT SELECT,INSERT,UPDATE,DELETE ON {table} TO authenticated;
  CREATE POLICY same_agency ON {table} FOR ALL TO authenticated
   USING (organization_id=(auth.jwt()->'app_metadata'->>'organization_id')::uuid)
   WITH CHECK (organization_id=(auth.jwt()->'app_metadata'->>'organization_id')::uuid)""")
  if table.startswith('public.'):sql.execute('ALTER PUBLICATION supabase_realtime ADD TABLE '+table)
 sql.execute("""CREATE FUNCTION public.item06_owner_read() RETURNS boolean
   LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
     SELECT EXISTS (SELECT FROM public.profiles WHERE id=auth.uid() AND is_super_admin AND status='Active') $$;
   REVOKE ALL ON FUNCTION public.item06_owner_read() FROM PUBLIC;
   GRANT EXECUTE ON FUNCTION public.item06_owner_read() TO authenticated;
   CREATE TABLE public.item06_rows(id int GENERATED ALWAYS AS IDENTITY,organization_id uuid NOT NULL);
   ALTER TABLE public.item06_rows ENABLE ROW LEVEL SECURITY;
   GRANT SELECT,INSERT ON public.item06_rows TO authenticated;
   CREATE POLICY rows_same_agency ON public.item06_rows FOR ALL TO authenticated
   USING (organization_id=(auth.jwt()->'app_metadata'->>'organization_id')::uuid)
   WITH CHECK (organization_id=(auth.jwt()->'app_metadata'->>'organization_id')::uuid)""")
 for ver in ['20261129052927','20261224205000']:
  apply(sql,next(M.glob(ver+'_*.sql')).stem)
 # Item 09 added a separate identity check to notifications after initial installation.
 guard=(M/'20261224204000_sms_session_read_guards.sql').read_text()
 sql.execute(guard[guard.index('CREATE FUNCTION private.sms_read_identity'):guard.index('-- The two existing permissive')])
 sql.execute(guard[guard.index('ALTER POLICY communications_agreement_access'):guard.index('ALTER POLICY inbound_sms_notification_scope')])
 must(sql.execute("select md5(qual) from pg_policies where schemaname='public' and tablename='notifications' and policyname='communications_agreement_access'").fetchone()==('19402b8065099d78a493621955cf2c79',),'notifications identity policy')
 must(sql.execute("select current_user,current_setting('is_superuser')").fetchone()==('postgres','off'),'installer role')
 return pw

def populate(sql,profiles):
 for p in profiles.values():
  sql.execute('INSERT INTO public.profiles(id,organization_id,status,role,is_super_admin,first_name,last_name,platform_role,email) VALUES (%(id)s,%(organization_id)s,%(status)s,%(role)s,%(is_super_admin)s,%(first_name)s,%(last_name)s,%(platform_role)s,%(email)s)',p)
 for org in {p['organization_id'] for p in profiles.values()}:
  sql.execute('insert into public.item06_rows(organization_id) values (%s)',(org,))

@contextmanager
def rest(sql,pw,secret):
 pn=port()
 api=f'http://{local}:{pn}'
 settings=dict(PGRST_DB_URI=f'postgres://authenticator:{pw}@{local}:{sql.info.port}/postgres?sslmode=disable',
   PGRST_JWT_SECRET=secret,PGRST_DB_SCHEMAS='public',PGRST_DB_ANON_ROLE='anon',
   PGRST_SERVER_HOST=local,PGRST_SERVER_PORT=str(pn),PGRST_LOG_LEVEL='error',
   PGRST_DB_POOL='4',PGRST_DB_CONFIG='true',PGRST_DB_EXTRA_SEARCH_PATH='public')
 with subprocess.Popen([str(REST),'+RTS','-N2','-RTS'],env={**env(),**settings},
                       stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as proc:
  try:
   for _ in range(100):
    must(proc.poll() is None,'PostgREST startup')
    try:
     if http.get(api+'/',timeout=.6,allow_redirects=False).status_code==200: break
    except requests.RequestException:pass
    time.sleep(.1)
   else:raise RuntimeError('PostgREST readiness')
   yield api
  finally:
   proc.terminate()
   try:proc.wait(timeout=5)
   except subprocess.TimeoutExpired:proc.kill()

def snapshot(sql):
 return sql.execute("""SELECT p.oid::regprocedure::text,md5(pg_get_functiondef(p.oid)),p.proacl::text
  FROM pg_proc p WHERE p.pronamespace IN ('public'::regnamespace,'private'::regnamespace)
  ORDER BY 1""").fetchall()
def node(script,auth,more=(),data=None):
 subprocess.run(['node',str(TESTS/script),*more],env=dict(private_env(),ITEM06_LOCAL_AUTH=auth),
                input=json.dumps(data).encode(),check=True)
def expect_refusal(sql,count):
 must(sql.execute("select count(*) from auth.mfa_factors where status='verified'").fetchone()==(count,),'factor count')
 prior=snapshot(sql)
 try:apply(sql,B)
 except psycopg.errors.RaiseException as e:
  sql.execute('ROLLBACK')
  must('factor' in str(e).lower() or 'authenticator' in str(e).lower(),'unexpected activation refusal')
 else:raise RuntimeError('Activation succeeded without required devices')
 must(prior==snapshot(sql),'refusal changed state')
 say('PASS activation refused at',count,'verified devices')
# Main entry points each create a different temporary database and Auth environment.
@contextmanager
def prepared(fresh=False):
 with stack(ttl=12) as (sql,auth,origin,mailbox,secret):
  ids,profiles,initial=fixtures(sql,auth,mailbox)
  pw=setup(sql,ids,profiles)
  baseline_catalog=snapshot(sql)
  if not fresh:populate(sql,profiles)
  apply(sql,A)
  if fresh:populate(sql,profiles)
  with rest(sql,pw,secret) as api:
   yield sql,auth,api,origin,mailbox,ids,baseline_catalog
  must(initial==baseline(sql),'identity, agency or role changed')
 say('PASS removed local database and stopped disposable servers')

def browser():
 with prepared() as (sql,auth,api,origin,mailbox,ids,_):
  def activate():
   apply(sql,B)
   say('PASS activated Stage B on synthetic browser fixture')
  runpy.run_path(str(TESTS/'item06-browser.py'))['run'](
   origin,auth,api,ids,mailbox,activate,chromium=os.environ['CHROMIUM'],ttl=12)
  must(sql.execute('select count(*) from private.communications_agreement_acceptances').fetchone()==(4,),'four acceptances')

def checks(fresh):
 with prepared(fresh) as (sql,auth,api,origin,mailbox,ids,baseline_catalog):
  say('PASS installed A on', 'empty profile fixture' if fresh else 'populated two-agency fixture')
  stage_a=snapshot(sql)
  expect_refusal(sql,0)
  with subprocess.Popen(['node',str(TESTS/'item06-verification.mjs')],
       env=dict(private_env(),ITEM06_LOCAL_AUTH=auth),stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as job:
   def send(value):
    job.stdin.write(value+'\n');job.stdin.flush()
   send(json.dumps(dict(api=api,ids=ids)))
   seen=[]
   for event in job.stdout:
    line=event.strip()
    if line.startswith('PASS '):say(line)
    elif line in ['one','two']:
     seen.append(line)
     if line=='one':expect_refusal(sql,1)
     else:apply(sql,B)
     send('continue')
    else:raise RuntimeError('unexpected integration event')
   must(job.wait(timeout=20)==0 and seen==['one','two'],'PostgREST integration run')
  sql.execute((Path('supabase/tests')/'item06_account_verification.sql').read_text())
  say('PASS SQL authorization assertions')
  stage_b=snapshot(sql)
  def tenants():
   return sql.execute("""SELECT (SELECT count(*) FROM private.communications_agreement_acceptances),
    (SELECT count(*) FROM auth.mfa_factors WHERE status='verified'),
    (SELECT count(*) FROM public.item06_rows)""").fetchone()
  counts=tenants()
  apply(sql,B,True)
  must(snapshot(sql)==stage_a,'stage B reversal')
  apply(sql,A,True)
  must(snapshot(sql)==baseline_catalog,'stage A reversal')
  apply(sql,A)
  apply(sql,B)
  must(snapshot(sql)==stage_b and counts==tenants(),'round trip changed state')
  say('PASS reversible B to A to baseline, reapply, unchanged data counts, grants and functions')

def provider_checks():
 # Test supported Auth operations separately from the UI. The last-device
 # scenario consumes only a brand new, disposable account in its own stack.
 import pyotp
 def operation(path,body,session=None,method='POST',allowed=(200,204)):
  must(url.urlsplit(auth).hostname==LO,'local Auth only')
  r=http.request(method,auth+path,json=body,headers={'Authorization':'Bearer '+session['access_token']} if session else {},timeout=4,allow_redirects=False)
  must(r.status_code in allowed,'local auth response '+str(r.status_code))
  return r.json() if r.content else None
 def signin(who):
  email,password,_=ids[who]
  return operation('/token?grant_type=password',dict(email=email,password=password))
 def verify_factor(session,factor):
  base='/factors/'+factor['id']
  if time.time()%30>27:time.sleep(30.5-time.time()%30)
  challenge=operation(base+'/challenge',{},session)
  return operation(base+'/verify',{'challenge_id':challenge['id'],'code':pyotp.TOTP(factor['totp']['secret']).now()},session)
 def exercise(api,session,path,body=None,expected=200):
  must(url.urlsplit(api).hostname==LO,'local REST only')
  r=http.request('POST' if body is not None else 'GET',api+'/'+path,json=body,headers={'Authorization':'Bearer '+session['access_token']},timeout=5,allow_redirects=False)
  must(r.status_code==expected,'api response '+str(r.status_code))
  if expected==200:return r.json()
 def status(session,step):
  r=exercise(api,session,'rpc/get_my_account_verification',{})
  must(r['step']==step,'status '+step)
 def accept(session):
  target=exercise(api,session,'rpc/get_my_communications_agreement',{})
  must(exercise(api,session,'rpc/accept_communications_agreement',dict(p_version=target['version'],p_expected_actor=target['actor_id'],p_expected_organization=target['organization_id']))['accepted'],'accepted')
 def deliver_reset(who):
  email=ids[who][0]
  mailbox.sender=email
  operation('/recover?'+url.urlencode({'redirect_to':origin+'/reset-password'}),{'email':email})
  location=url.urlsplit(mailbox.delivery(origin))
  must(location.path=='/auth/v1/verify','mail path')
  r=http.get(auth+'/verify?'+location.query,timeout=5,allow_redirects=False)
  must(r.status_code in (302,303),'local confirmation')
  target=url.urlsplit(r.headers['Location'])
  must('http://'+target.netloc==origin,'local reset')
  vals=url.parse_qs(target.fragment)
  must(vals['type']==['recovery'],'recovery session')
  return {k:vals[k][0] for k in ('access_token','refresh_token')}

 with prepared() as (sql,auth,api,origin,mailbox,ids,_):
  must(all(v[0].endswith('@example.invalid') for v in ids.values()),'disposable identities required')
  owner=signin('owner')
  status(owner,'setup')
  accept(owner)
  must(len(exercise(api,owner,'profiles?select=id'))==1,'old client')
  print('PASS Stage A preserves an existing owner client before owner enrollment')
  recovery=deliver_reset('owner')
  status(recovery,'blocked')
  print('PASS Stage A recovery cannot begin owner setup')
  primary=operation('/factors',dict(factor_type='totp',friendly_name='Test primary'),owner)
  owner=verify_factor(owner,primary)
  backup=operation('/factors',dict(factor_type='totp',friendly_name='Test backup'),owner)
  owner=verify_factor(owner,backup)
  status(owner,'ready')
  legacy=signin('owner')
  must(len(exercise(api,legacy,'profiles?select=id'))==1,'before B')
  admin=signin('admin')
  accept(admin)
  apply(sql,B)
  status(legacy,'challenge')
  exercise(api,legacy,'profiles?select=id',expected=401)
  must(len(exercise(api,admin,'profiles?select=id'))==1,'agency user retained')
  print('PASS Stage B existing password-only owner must verify and agency Admin retains profile access')
  # Observe the private mail catcher's one-second recovery cool-down.
  time.sleep(2.5)

  recovery=deliver_reset('owner')
  status(recovery,'challenge')
  block=operation('/user',{'password':secrets.token_hex(32)+'aA!9'},recovery,method='PUT',allowed=(401,))
  must(block.get('error_code')=='insufficient_aal','insufficient assurance')
  print('PASS Auth refused owner password update with recovery alone, HTTP 401')
  agent=signin('agent')
  temp=operation('/factors',dict(factor_type='totp',friendly_name='Disposable test device'),agent)
  must(temp.get('id') is not None,'provider project behavior')
  operation('/factors/'+temp['id'],None,agent,method='DELETE')
  status(agent,'ready')
  print('LIMIT Auth accepts TOTP registration for a disposable non-owner. Unverified test record cancelled. AgentFlow settings stay hidden.')
  unverified=signin('owner')
  response=operation('/factors/'+primary['id'],None,unverified,method='DELETE',allowed=(422,))
  must(response.get('error_code')=='insufficient_aal','AAL required for removal')
  print('PASS Auth refuses removal of a verified factor with only a password, HTTP 422')
  operation('/factors/'+primary['id'],None,owner,method='DELETE')
  status(owner,'ready')
  operation('/factors/'+backup['id'],None,owner,method='DELETE')
  must(sql.execute("SELECT count(*) FROM auth.mfa_factors WHERE status='verified'").fetchone()==(0,),'no devices')
  no_device=signin('owner')
  status(no_device,'blocked')
  exercise(api,no_device,'profiles?select=id',expected=401)
  print('LIMIT Auth accepts last-factor removal by verified disposable owner. AgentFlow settings prevent it.')
  print('PASS Stage B denies a new login without any verified device after total loss, HTTP 401')

args=set(sys.argv[1:])
must(args<={'--browser','--long','--trust','--sql','--provider'},'Unknown argument')
if not args or args & {'--trust','--long'}:
 with stack() as (_,auth,*_):
  node('item06-trusted-browser.mjs',auth,['--long'] if '--long' in args else [])
if not args or '--sql' in args:
 checks(True)
 checks(False)
if not args or '--provider' in args: provider_checks()
if not args or '--browser' in args: browser()
PY_ITEM06
