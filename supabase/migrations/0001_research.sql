-- Dineout 360 — research data layer (Supabase / Postgres)
-- ------------------------------------------------------------------
-- Design:
--  * All research tables live in a PRIVATE schema `research` that is NOT exposed through the
--    Supabase Data API and has no grants for anon/authenticated. RLS is enabled on every table as
--    defence in depth.
--  * Browsers (anon key) can ONLY call three write functions: ingest_events, submit_feedback,
--    submit_presurvey. Each validates input, enforces size limits and rate limits, and writes.
--  * Reading research data is possible ONLY through admin_research_data(), which checks an explicit
--    allowlist (research.admins) against the caller's Supabase Auth user id. Anonymous callers
--    cannot even execute it.
--  * Restaurant partner consoles use demo data in the browser and have no database role at all,
--    so partner access and research-admin access are separate by construction.
--  * No service-role key is needed by the app.
-- ------------------------------------------------------------------

create schema if not exists research;
revoke all on schema research from public;

-- ---------- tables ----------
create table if not exists research.admins (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  email     text not null,
  added_at  timestamptz not null default now()
);

create table if not exists research.sessions (
  session_id  uuid primary key,
  visitor_id  uuid not null,
  cohort      text check (cohort in ('ug_1_2','ug_3_plus','pg','phd','other')),
  device      text check (device in ('mobile','tablet','desktop')),
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  is_internal boolean not null default false,
  app_version text check (length(app_version) <= 20)
);

create table if not exists research.events (
  id          bigint generated always as identity primary key,
  event_id    uuid not null unique,                       -- client-generated: retries can't duplicate
  session_id  uuid not null references research.sessions(session_id) on delete cascade,
  visitor_id  uuid not null,
  attempt_id  uuid,
  event_name  text not null,
  screen      text check (length(screen) <= 30),
  restaurant_id text check (restaurant_id ~ '^[a-z0-9_-]{1,20}$'),
  scenario    text check (scenario in ('challenge','explore')),
  props       jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 1200),
  client_ts   timestamptz not null,
  received_at timestamptz not null default now(),
  is_internal boolean not null default false,
  constraint event_name_allowed check (event_name in (
    'prototype_opened','research_consent_granted','test_started','test_abandoned',
    'ai_assistant_opened','ai_query_submitted','restaurant_recommended','restaurant_selected',
    'group_created','group_vote_submitted','budget_guard_viewed','budget_warning_shown',
    'reservation_started','demo_reservation_confirmed','ride_comparison_viewed','ride_option_selected',
    'menu_opened','menu_item_added','preorder_submitted','restaurant_preorder_accepted',
    'eta_delay_simulated','kitchen_schedule_updated','journey_completed','feedback_submitted','app_error'))
);
create index if not exists events_session_idx on research.events (session_id);
create index if not exists events_time_idx on research.events (client_ts);
-- Once-per-attempt milestones are deduplicated server-side too.
create unique index if not exists events_once_idx on research.events (session_id, event_name, coalesce(attempt_id::text, ''))
  where event_name in ('prototype_opened','research_consent_granted','test_started','journey_completed','test_abandoned','feedback_submitted');

create table if not exists research.feedback (
  id              bigint generated always as identity primary key,
  session_id      uuid not null references research.sessions(session_id) on delete cascade,
  visitor_id      uuid not null,
  attempt_key     text not null default '',               -- attempt id, or '' for free exploration
  usefulness      smallint check (usefulness between 1 and 5),
  future_use      text check (future_use in ('definitely','probably','not_sure','probably_not','definitely_not')),
  valued_feature  text check (valued_feature in ('ai_discovery','group_planning','all_in_budget','ride_comparison','meal_preorder','eta_kitchen')),
  biggest_problem text check (biggest_problem in ('confusing_navigation','too_many_steps','unclear_pricing','distrust_estimates','unnecessary_features','nothing_significant','other')),
  problem_other   text check (length(problem_other) <= 200),
  improve         text check (length(improve) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  is_internal     boolean not null default false,
  unique (session_id, attempt_key)
);

create table if not exists research.presurvey (
  id            bigint generated always as identity primary key,
  session_id    uuid not null unique references research.sessions(session_id) on delete cascade,
  visitor_id    uuid not null,
  inconvenience text not null check (inconvenience in ('agreeing_place','budget_differences','travel_timing','waiting_food','splitting_bill','finding_offers','booking_table','nothing','other')),
  other_text    text check (length(other_text) <= 200),
  created_at    timestamptz not null default now(),
  is_internal   boolean not null default false
);

create table if not exists research.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (key, window_start)
);

-- RLS on everything (deny by default). Only admins get SELECT, and only if the schema were ever exposed.
alter table research.admins      enable row level security;
alter table research.sessions    enable row level security;
alter table research.events      enable row level security;
alter table research.feedback    enable row level security;
alter table research.presurvey   enable row level security;
alter table research.rate_limits enable row level security;

-- ---------- helpers (private) ----------
create or replace function research.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from research.admins a where a.user_id = auth.uid());
$$;
revoke all on function research.is_admin() from public;

create policy admins_read_sessions  on research.sessions  for select to authenticated using (research.is_admin());
create policy admins_read_events    on research.events    for select to authenticated using (research.is_admin());
create policy admins_read_feedback  on research.feedback  for select to authenticated using (research.is_admin());
create policy admins_read_presurvey on research.presurvey for select to authenticated using (research.is_admin());

create or replace function research.hit_limit(p_key text, p_unit text, p_max integer, p_add integer) returns void
language plpgsql security definer set search_path = '' as $$
declare c integer; w timestamptz := date_trunc(p_unit, now());
begin
  insert into research.rate_limits as r (key, window_start, count) values (p_key, w, p_add)
  on conflict (key, window_start) do update set count = r.count + p_add
  returning r.count into c;
  if c > p_max then
    raise exception 'rate limit exceeded' using errcode = 'P0429';
  end if;
  delete from research.rate_limits where window_start < now() - interval '2 days';
end $$;
revoke all on function research.hit_limit(text, text, integer, integer) from public;

create or replace function research.clean_text(t text, maxlen integer) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(left(regexp_replace(coalesce(t, ''), '[[:cntrl:]]', ' ', 'g'), maxlen)), '');
$$;

create or replace function research.client_ip_hash() returns text
language plpgsql stable set search_path = '' as $$
declare h json; ip text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  ip := split_part(coalesce(h ->> 'x-forwarded-for', h ->> 'x-real-ip', ''), ',', 1);
  if ip = '' then return null; end if;
  return md5(ip || 'dineout360');   -- only a hash is used, and only for rate limiting; never stored with events
end $$;

-- ---------- public write API (anon) ----------
create or replace function public.ingest_events(p_events jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb; n integer; v_session uuid; v_visitor uuid; v_internal boolean; v_ip text; k text; v jsonb;
begin
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 50 then
    raise exception 'batch must be an array of 1-50 events' using errcode = '22023';
  end if;
  v_session := (p_events -> 0 ->> 'session_id')::uuid;
  v_visitor := (p_events -> 0 ->> 'visitor_id')::uuid;
  if v_session is null or v_visitor is null then raise exception 'session_id and visitor_id required' using errcode = '22023'; end if;

  for e in select * from jsonb_array_elements(p_events) loop
    if (e ->> 'session_id')::uuid is distinct from v_session or (e ->> 'visitor_id')::uuid is distinct from v_visitor then
      raise exception 'mixed sessions in batch' using errcode = '22023';
    end if;
    if (e ->> 'event_id') is null or (e ->> 'client_ts') is null then raise exception 'event_id and client_ts required' using errcode = '22023'; end if;
    if abs(extract(epoch from (now() - (e ->> 'client_ts')::timestamptz))) > 86400 then
      raise exception 'client_ts out of range' using errcode = '22023';
    end if;
    if jsonb_typeof(coalesce(e -> 'props', '{}'::jsonb)) <> 'object' then raise exception 'props must be an object' using errcode = '22023'; end if;
    if (select count(*) from jsonb_object_keys(coalesce(e -> 'props', '{}'::jsonb))) > 12 then raise exception 'too many props' using errcode = '22023'; end if;
    for k, v in select * from jsonb_each(coalesce(e -> 'props', '{}'::jsonb)) loop
      if k !~ '^[a-z_]{1,30}$' or jsonb_typeof(v) not in ('string','number','boolean') or (jsonb_typeof(v) = 'string' and length(v #>> '{}') > 120) then
        raise exception 'invalid prop %', k using errcode = '22023';
      end if;
    end loop;
  end loop;

  perform research.hit_limit('s:' || v_session, 'minute', 120, jsonb_array_length(p_events));
  perform research.hit_limit('s:' || v_session, 'hour', 1500, jsonb_array_length(p_events));
  v_ip := research.client_ip_hash();
  if v_ip is not null then perform research.hit_limit('ip:' || v_ip, 'hour', 6000, jsonb_array_length(p_events)); end if;

  -- Admin/team traffic is flagged internal and excluded from research metrics.
  v_internal := coalesce((p_events -> 0 ->> 'internal')::boolean, false) or research.is_admin();

  insert into research.sessions as s (session_id, visitor_id, cohort, device, is_internal, app_version)
  values (v_session, v_visitor, nullif(p_events -> 0 ->> 'cohort', ''), nullif(p_events -> 0 ->> 'device', ''), v_internal, left(p_events -> 0 ->> 'app_version', 20))
  on conflict (session_id) do update set
    last_seen = now(),
    cohort = coalesce(excluded.cohort, s.cohort),
    is_internal = s.is_internal or excluded.is_internal;

  insert into research.events (event_id, session_id, visitor_id, attempt_id, event_name, screen, restaurant_id, scenario, props, client_ts, is_internal)
  select (x ->> 'event_id')::uuid, v_session, v_visitor, nullif(x ->> 'attempt_id', '')::uuid, x ->> 'event_name',
         left(x ->> 'screen', 30), nullif(x ->> 'restaurant_id', ''), nullif(x ->> 'scenario', ''),
         coalesce(x -> 'props', '{}'::jsonb), (x ->> 'client_ts')::timestamptz, v_internal
  from jsonb_array_elements(p_events) x
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.submit_feedback(p jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_session uuid := (p ->> 'session_id')::uuid; v_visitor uuid := (p ->> 'visitor_id')::uuid; v_internal boolean;
begin
  if v_session is null or v_visitor is null then raise exception 'session_id and visitor_id required' using errcode = '22023'; end if;
  perform research.hit_limit('fb:' || v_session, 'hour', 10, 1);
  v_internal := coalesce((p ->> 'internal')::boolean, false) or research.is_admin();
  insert into research.sessions as s (session_id, visitor_id, is_internal) values (v_session, v_visitor, v_internal)
  on conflict (session_id) do update set last_seen = now(), is_internal = s.is_internal or excluded.is_internal;
  insert into research.feedback as f (session_id, visitor_id, attempt_key, usefulness, future_use, valued_feature, biggest_problem, problem_other, improve, is_internal)
  values (v_session, v_visitor, coalesce(nullif(p ->> 'attempt_id', ''), ''), (p ->> 'usefulness')::smallint, nullif(p ->> 'future_use', ''),
          nullif(p ->> 'valued_feature', ''), nullif(p ->> 'biggest_problem', ''), research.clean_text(p ->> 'problem_other', 200),
          research.clean_text(p ->> 'improve', 1000), v_internal)
  on conflict (session_id, attempt_key) do update set
    usefulness = excluded.usefulness, future_use = excluded.future_use, valued_feature = excluded.valued_feature,
    biggest_problem = excluded.biggest_problem, problem_other = excluded.problem_other, improve = excluded.improve,
    updated_at = now(), is_internal = f.is_internal or excluded.is_internal;
  return true;
end $$;

create or replace function public.submit_presurvey(p jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_session uuid := (p ->> 'session_id')::uuid; v_visitor uuid := (p ->> 'visitor_id')::uuid; v_internal boolean;
begin
  if v_session is null or v_visitor is null then raise exception 'session_id and visitor_id required' using errcode = '22023'; end if;
  perform research.hit_limit('ps:' || v_session, 'hour', 5, 1);
  v_internal := coalesce((p ->> 'internal')::boolean, false) or research.is_admin();
  insert into research.sessions as s (session_id, visitor_id, cohort, is_internal) values (v_session, v_visitor, nullif(p ->> 'cohort', ''), v_internal)
  on conflict (session_id) do update set last_seen = now(), cohort = coalesce(excluded.cohort, s.cohort), is_internal = s.is_internal or excluded.is_internal;
  insert into research.presurvey as ps (session_id, visitor_id, inconvenience, other_text, is_internal)
  values (v_session, v_visitor, p ->> 'inconvenience', research.clean_text(p ->> 'other_text', 200), v_internal)
  on conflict (session_id) do update set inconvenience = excluded.inconvenience, other_text = excluded.other_text;
  return true;
end $$;

-- ---------- admin read API (authenticated + allowlisted only) ----------
create or replace function public.is_research_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select research.is_admin(); $$;

create or replace function public.admin_research_data(p_from timestamptz default null, p_to timestamptz default null, p_include_internal boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare f timestamptz := coalesce(p_from, '-infinity'); t timestamptz := coalesce(p_to, 'infinity');
begin
  if not research.is_admin() then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generated_at', now(),
    'sessions',  coalesce((select jsonb_agg(to_jsonb(s) order by s.first_seen) from research.sessions s
                           where s.first_seen between f and t and (p_include_internal or not s.is_internal)), '[]'::jsonb),
    'events',    coalesce((select jsonb_agg(jsonb_build_object('session_id', e.session_id, 'visitor_id', e.visitor_id, 'attempt_id', e.attempt_id,
                             'event_name', e.event_name, 'screen', e.screen, 'restaurant_id', e.restaurant_id, 'scenario', e.scenario,
                             'props', e.props, 'client_ts', e.client_ts) order by e.client_ts)
                           from research.events e where e.client_ts between f and t and (p_include_internal or not e.is_internal)), '[]'::jsonb),
    'feedback',  coalesce((select jsonb_agg(to_jsonb(x) - 'id' order by x.created_at) from research.feedback x
                           where x.created_at between f and t and (p_include_internal or not x.is_internal)), '[]'::jsonb),
    'presurvey', coalesce((select jsonb_agg(to_jsonb(x) - 'id' order by x.created_at) from research.presurvey x
                           where x.created_at between f and t and (p_include_internal or not x.is_internal)), '[]'::jsonb)
  );
end $$;

-- ---------- privileges ----------
-- Supabase grants EXECUTE on new public functions to anon/authenticated by default; reset explicitly.
revoke all on function public.ingest_events(jsonb)        from public, anon, authenticated;
revoke all on function public.submit_feedback(jsonb)      from public, anon, authenticated;
revoke all on function public.submit_presurvey(jsonb)     from public, anon, authenticated;
revoke all on function public.is_research_admin()         from public, anon, authenticated;
revoke all on function public.admin_research_data(timestamptz, timestamptz, boolean) from public, anon, authenticated;
revoke all on function research.clean_text(text, integer) from public;
revoke all on function research.client_ip_hash()          from public;

grant execute on function public.ingest_events(jsonb)    to anon, authenticated;
grant execute on function public.submit_feedback(jsonb)  to anon, authenticated;
grant execute on function public.submit_presurvey(jsonb) to anon, authenticated;
grant execute on function public.is_research_admin()     to authenticated;
grant execute on function public.admin_research_data(timestamptz, timestamptz, boolean) to authenticated;

-- research schema: no usage for API roles at all.
revoke all on all tables in schema research from public, anon, authenticated;

-- ---------- add yourself as the research admin (run once, after signing up in Auth) ----------
-- insert into research.admins (user_id, email)
--   select id, email from auth.users where email = 'you@iitb.ac.in';
