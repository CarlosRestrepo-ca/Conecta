create role anon; create role authenticated; create role service_role bypassrls;

create schema auth; grant usage on schema auth to authenticated,anon,service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb default '{}');
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create publication supabase_realtime;
-- Imita pg_net: guarda las llamadas en una tabla en lugar de hacerlas.
create schema net; create table net.llamadas(id bigserial, url text, headers jsonb, body jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as
$$ insert into net.llamadas(url,headers,body) values(url,headers,body) returning id $$;

-- Almacén de archivos (lo mínimo que usan las migraciones).
create schema storage;
grant usage on schema storage to authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant select, insert, delete on storage.objects to authenticated;
