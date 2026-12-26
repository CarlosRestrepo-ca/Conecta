-- 1) Bloqueo de inicio de sesión: 5 intentos por cuenta y 30 segundos de espera
create table private.login_attempts (
  key text primary key, attempts int not null default 0, locked_until timestamptz, updated_at timestamptz not null default now());
create function private.login_gate(p_email text) returns jsonb language plpgsql security definer set search_path='' as $$
declare k text := encode(sha256(convert_to(lower(trim(coalesce(p_email,''))),'UTF8')),'hex'); r private.login_attempts;
begin
  if length(coalesce(p_email,'')) not between 3 and 320 then raise exception 'Correo no válido' using errcode='22023'; end if;
  if random() < 0.01 then delete from private.login_attempts where updated_at < now() - interval '1 day'; end if;
  insert into private.login_attempts(key) values (k) on conflict (key) do nothing;
  select * into r from private.login_attempts where key = k for update;
  if r.locked_until > now() then
    return jsonb_build_object('allowed', false, 'wait', ceil(extract(epoch from r.locked_until - now()))::int);
  end if;
  if r.locked_until is not null or r.updated_at < now() - interval '15 minutes' then r.attempts := 0; end if;
  r.attempts := r.attempts + 1;
  update private.login_attempts set attempts = r.attempts, updated_at = now(),
    locked_until = case when r.attempts >= 5 then now() + interval '30 seconds' end where key = k;
  return jsonb_build_object('allowed', true, 'remaining', 5 - r.attempts);
end $$;
create function private.login_ok() returns void language sql security definer set search_path='' as
$$ delete from private.login_attempts where key = encode(sha256(convert_to(lower(auth.jwt()->>'email'),'UTF8')),'hex') $$;
create function public.login_gate(p_email text) returns jsonb language sql security invoker set search_path='' as $$ select private.login_gate(p_email) $$;
create function public.login_ok() returns void language sql security invoker set search_path='' as $$ select private.login_ok() $$;

create function public.is_admin() returns boolean language sql stable security invoker set search_path='' as $$ select private.is_admin() $$;

-- 2) Límite de publicaciones por minuto (antispam). Argumentos: máximo, segundos
create table private.rate_counters (uid text, kind text, started_at timestamptz not null default now(), n int not null default 1, primary key (uid, kind));
create function private.rate_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare me text := private.uid(); c int;
begin
  if coalesce(auth.jwt()->>'role','') <> 'authenticated' then return new; end if;
  insert into private.rate_counters as r (uid,kind) values (me, tg_table_name)
  on conflict (uid,kind) do update set
    n = case when r.started_at < now() - make_interval(secs => tg_argv[1]::int) then 1 else r.n + 1 end,
    started_at = case when r.started_at < now() - make_interval(secs => tg_argv[1]::int) then now() else r.started_at end
  returning n into c;
  if c > tg_argv[0]::int then raise exception 'Vas muy rápido. Espera un momento e inténtalo de nuevo.' using errcode='PT429'; end if;
  return new;
end $$;
do $do$ declare r record; begin
  for r in select * from (values ('posts',10,60),('post_comments',20,60),('chat_messages',40,60),('campus_group_messages',40,60),('stories',10,600),
    ('polls',5,600),('poll_votes',60,60),('campus_groups',10,3600),('cipas',10,3600),('campus_events',10,3600),('notifications',300,60),
    ('user_reports',10,3600),('birthday_letters',20,3600)) v(t,m,s) loop
    execute format('create trigger aa_rate before insert on public.%I for each row execute function private.rate_limit(%L,%L)', r.t, r.m, r.s);
  end loop;
  -- 3) Tamaño máximo por registro
  for r in select unnest(array['users','posts','post_comments','chat_messages','chat_typing','chat_settings','birthday_letters','notifications','notification_read_state','stories','story_views','campus_groups','campus_events','polls','poll_votes','cipas','user_reports']) t loop
    execute format('alter table public.%I add constraint size_limit check (octet_length(data::text) <= 200000)', r.t);
  end loop;
end $do$;
alter table public.campus_group_messages add constraint size_limit check (octet_length(data::text) <= 1500000);
alter table public.posts add constraint text_limit check (length(data->>'text') <= 10000);
alter table public.post_comments add constraint text_limit check (length(data->>'text') <= 3000);
alter table public.chat_messages add constraint text_limit check (length(data->>'message') <= 10000);
alter table public.stories add constraint text_limit check (length(data->>'text') <= 3000);

-- 4) Autoría real: el nombre mostrado lo pone la base de datos, no el navegador
create function private.display_name(u text) returns text language sql stable security definer set search_path='' as
$$ select coalesce(nullif(trim(data#>>'{profile,name}'),''), nullif(trim(data->>'username'),''), 'Usuario') from public.users where id = u $$;
create function private.stamp_author() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); f text; nm text;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op='UPDATE' then
    foreach f in array tg_argv loop
      if new.data->f is distinct from old.data->f then new.data := (new.data - f) || case when old.data ? f then jsonb_build_object(f, old.data->f) else '{}'::jsonb end; end if;
    end loop;
    return new;
  end if;
  nm := coalesce(private.display_name(me),'Usuario');
  foreach f in array tg_argv loop
    if new.data ? f then new.data := new.data || jsonb_build_object(f, nm); end if;
  end loop;
  return new;
end $$;
create trigger ab_author before insert or update on public.posts for each row execute function private.stamp_author('authorName');
create trigger ab_author before insert on public.post_comments for each row execute function private.stamp_author('authorName');
create trigger ab_author before insert or update on public.stories for each row execute function private.stamp_author('authorName');
create trigger ab_author before insert or update on public.polls for each row execute function private.stamp_author('authorName');
create trigger ab_author before insert on public.poll_votes for each row execute function private.stamp_author('voterName');
create trigger ab_author before insert on public.birthday_letters for each row execute function private.stamp_author('senderName');
create trigger ab_author before insert on public.campus_group_messages for each row execute function private.stamp_author('authorName','senderName');
create trigger ab_author before insert on public.story_views for each row execute function private.stamp_author('name');

-- 5) Nombres con insignia: solo la administración o su dueño pueden usarlos
create table private.reserved_names (name_key text primary key, owner_uid text);
insert into private.reserved_names(name_key) values ('carlos restrepo'),('la oya activo'),('conecta'),('administrador'),('soporte conecta');
create function private.name_key(v text) returns text language sql immutable set search_path='' as
$$ select trim(regexp_replace(lower(regexp_replace(coalesce(v,''), '[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]', '', 'g')), '\s+', ' ', 'g')) $$;
create function private.name_allowed(v text, u text) returns boolean language sql stable security definer set search_path='' as
$$ select not exists(select 1 from private.reserved_names where name_key = private.name_key(v) and owner_uid is distinct from u) or private.is_admin() $$;
create function private.guard_names() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (tg_op='INSERT' or new.data#>'{profile,name}' is distinct from old.data#>'{profile,name}') and not private.name_allowed(new.data#>>'{profile,name}', new.id)
     or (tg_op='INSERT' or new.data->'username' is distinct from old.data->'username') and not private.name_allowed(new.data->>'username', new.id) then
    perform private.deny('Ese nombre está reservado para una cuenta verificada.'); end if;
  if length(new.data#>>'{profile,name}') > 80 or length(new.data->>'username') > 80 then perform private.deny('El nombre es demasiado largo.'); end if;
  return new;
end $$;
create trigger guard_names before insert or update on public.users for each row execute function private.guard_names();

-- 6) Datos personales: lo que no es público sale de la tabla visible y queda protegido aparte
create table public.user_private (
  user_id text not null references public.users(id) on delete cascade deferrable initially deferred,
  field text not null check (field in ('email','birthDate','civilStatus')),
  level text not null check (level in ('friends','private')), value jsonb not null, primary key (user_id, field));
alter table public.user_private enable row level security;
revoke all on public.user_private from anon, authenticated;
grant select on public.user_private to authenticated;
grant all on public.user_private to service_role;
create policy r on public.user_private for select to authenticated using (
  user_id = (select private.uid()) or (select private.is_admin()) or (level = 'friends' and private.is_friend_of(user_id)));
create function private.split_private() returns trigger language plpgsql security definer set search_path='' as $$
declare f text; p text[]; lvl text; v jsonb; st jsonb; real_email text;
begin
  if new.data ? 'email' and (tg_op='INSERT' or new.data->'email' is distinct from old.data->'email') then
    select email into real_email from auth.users where id::text = new.id or raw_app_meta_data->>'legacy_uid' = new.id limit 1;
    if real_email is not null then new.data := new.data || jsonb_build_object('email', real_email); end if;
  end if;
  foreach f in array array['email','birthDate','civilStatus'] loop
    p := case when f='email' then array['email'] else array['profile',f] end;
    lvl := coalesce(nullif(new.data->'privacy'->>f,''), case when f='email' then 'private' else 'public' end);
    if lvl not in ('public','friends') then lvl := 'private'; end if;
    v := new.data #> p;
    if v is null then select value into st from public.user_private where user_id = new.id and field = f; v := st; end if;
    if v is null then continue; end if;
    if lvl = 'public' then
      new.data := private.jset(new.data, p, v);
      delete from public.user_private where user_id = new.id and field = f;
    else
      insert into public.user_private as up values (new.id, f, lvl, v) on conflict (user_id, field)
        do update set level = excluded.level, value = excluded.value where up.level <> excluded.level or up.value <> excluded.value;
      new.data := new.data #- p;
    end if;
    st := null;
  end loop;
  return new;
end $$;
create trigger split_private before insert or update on public.users for each row execute function private.split_private();
update public.users set data = data;

-- 7) Solo correos institucionales (o administración y cuentas migradas) pueden registrarse
create function private.check_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if lower(new.email) like '%@unicartagena.edu.co' or new.raw_app_meta_data ? 'legacy_uid'
     or exists(select 1 from private.app_admins where email = lower(new.email)) then return new; end if;
  raise exception 'Solo correos @unicartagena.edu.co' using errcode='42501';
end $$;
create trigger conecta_check_signup before insert on auth.users for each row execute function private.check_signup();

-- 8) Permisos mínimos
alter table private.app_admins enable row level security;
alter table private.login_attempts enable row level security;
alter table private.rate_counters enable row level security;
alter table private.reserved_names enable row level security;
grant usage on schema private to anon;
revoke execute on all functions in schema private from public, anon;
revoke all on function public.login_gate(text), public.login_ok(), public.is_admin() from public, anon, authenticated;
grant execute on function public.login_gate(text), private.login_gate(text) to anon, authenticated;
grant execute on function public.is_admin(), public.login_ok(), private.login_ok(), private.display_name(text), private.name_key(text), private.name_allowed(text,text), private.stamp_author(), private.guard_names(), private.rate_limit(), private.split_private() to authenticated;
grant execute on all functions in schema private to service_role;
revoke execute on function private.check_signup() from authenticated;
