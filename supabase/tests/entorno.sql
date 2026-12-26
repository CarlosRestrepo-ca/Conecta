create role anon; create role authenticated; create role service_role bypassrls;

create schema auth; grant usage on schema auth to authenticated,anon,service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb default '{}');
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create publication supabase_realtime;
