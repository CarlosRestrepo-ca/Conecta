create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create table public.users (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.posts (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.chat_settings (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.birthday_letters (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.notifications (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.notification_read_state (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.stories (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.campus_groups (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.campus_events (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.polls (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.cipas (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.user_reports (id text primary key check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.post_comments (parent_id text not null references public.posts(id) on delete cascade, id text not null check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (parent_id, id));
create table public.chat_messages (parent_id text not null, id text not null check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (parent_id, id));
create table public.chat_typing (parent_id text not null, id text not null check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (parent_id, id));
create table public.story_views (parent_id text not null references public.stories(id) on delete cascade, id text not null check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (parent_id, id));
create table public.campus_group_messages (parent_id text not null references public.campus_groups(id) on delete cascade, id text not null check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (parent_id, id));
create table public.poll_votes (parent_id text not null references public.polls(id) on delete cascade, id text not null check (length(id) between 1 and 200), data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object'), version bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (parent_id, id));
create table private.app_admins (email text primary key);
-- Añade tu cuenta de administración desde el editor SQL de Supabase (no la escribas aquí):
-- insert into private.app_admins values ('tu-correo@ejemplo.com');

-- Identidad: los usuarios traídos de Firebase conservan su UID en app_metadata.legacy_uid (solo editable por el servidor).
create function private.uid() returns text language sql stable set search_path='' as
$$ select coalesce(nullif(auth.jwt()->'app_metadata'->>'legacy_uid',''), auth.uid()::text) $$;
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from private.app_admins where email = lower(auth.jwt()->>'email')) $$;
create function private.is_tutor() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.users where id = private.uid() and data->'tutorVerified' = 'true'::jsonb) $$;
create function private.is_friend_of(author text) returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.users where id = author and data->'friends' ? private.uid()) $$;
create function private.is_group_member(gid text) returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.campus_groups where id = gid and data->'memberIds' ? private.uid()) $$;
create function private.is_group_creator(gid text) returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.campus_groups where id = gid and data->>'createdBy' = private.uid()) $$;
create function private.is_chat_member(cid text) returns boolean language sql stable set search_path='' as
$$ select private.uid() = any(string_to_array(cid,'_')) $$;
create function private.is_story_author(sid text) returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.stories where id = sid and data->>'authorId' = private.uid()) $$;
create function private.can_vote(pid text, vid text, vote jsonb) returns boolean language sql stable security definer set search_path='' as
$$ select vid = encode(sha256(convert_to(pid||':'||private.uid(),'UTF8')),'hex') and exists(
     select 1 from public.polls p where p.id = pid and (p.data->>'expiresAt')::numeric > extract(epoch from now())*1000
       and p.data->'options' @> jsonb_build_array(jsonb_build_object('id', vote->>'optionId'))) $$;
create function private.can_delete_comment(pid text, cid text) returns boolean language sql stable security definer set search_path='' as
$$ with recursive up as (
     select id, data, 1 as d from public.post_comments where parent_id = pid and id = cid
     union all
     select c.id, c.data, up.d+1 from public.post_comments c join up on c.parent_id = pid and c.id = up.data->>'parentCommentId' where up.d < 60)
   select exists(select 1 from up where data->>'authorId' = private.uid())
       or exists(select 1 from public.posts where id = pid and data->>'authorId' = private.uid()) $$;

-- Utilidades JSON
create function private.jset(d jsonb, p text[], v jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare b jsonb := case when jsonb_typeof(d)='object' then d else '{}'::jsonb end;
begin
  if array_length(p,1)=1 then return b || jsonb_build_object(p[1], v); end if;
  return b || jsonb_build_object(p[1], private.jset(b->p[1], p[2:], v));
end $$;
create function private.arr(v jsonb) returns jsonb language sql immutable set search_path='' as
$$ select case when jsonb_typeof(v)='array' then v else '[]'::jsonb end $$;
-- Conserva la lista antigua y solo admite que cambie la presencia del propio usuario.
create function private.merge_me(old_v jsonb, new_v jsonb, me text) returns jsonb language sql immutable set search_path='' as
$$ select (private.arr(old_v) - me) || case when private.arr(new_v) ? me then jsonb_build_array(me) else '[]'::jsonb end $$;
create function private.changed_keys(a jsonb, b jsonb) returns text[] language sql immutable set search_path='' as
$$ select coalesce(array_agg(k),'{}') from (select jsonb_object_keys(a) k union select jsonb_object_keys(b)) s where a->k is distinct from b->k $$;
create function private.fs_apply(d jsonb, fields jsonb) returns jsonb language plpgsql volatile set search_path='' as $$
declare f jsonb; p text[]; cur jsonb; v jsonb;
begin
  for f in select value from jsonb_array_elements(coalesce(fields,'[]'::jsonb)) loop
    select array_agg(x order by o) into p from jsonb_array_elements_text(f->'p') with ordinality t(x,o);
    cur := d #> p; v := f->'v';
    case f->>'k'
      when 'set' then d := private.jset(d,p,v);
      when 'now' then d := private.jset(d,p,jsonb_build_object('__ts', floor(extract(epoch from clock_timestamp())*1000)::bigint));
      when 'inc' then d := private.jset(d,p,to_jsonb((case when jsonb_typeof(cur)='number' then (cur#>>'{}')::numeric else 0 end) + (v#>>'{}')::numeric));
      when 'union' then
        cur := private.arr(cur);
        select cur || coalesce(jsonb_agg(value),'[]'::jsonb) into cur from (select distinct value from jsonb_array_elements(v)) s where not cur @> jsonb_build_array(value);
        d := private.jset(d,p,cur);
      when 'remove' then
        select coalesce(jsonb_agg(value order by o),'[]'::jsonb) into cur from jsonb_array_elements(private.arr(cur)) with ordinality t(value,o) where not exists(select 1 from jsonb_array_elements(v) r where r.value = t.value);
        d := private.jset(d,p,cur);
      when 'delete' then d := d #- p;
      else raise exception 'Operación no válida' using errcode='22023';
    end case;
  end loop;
  return d;
end $$;
create function private.deny(msg text) returns void language plpgsql set search_path='' as $$ begin raise exception '%', msg using errcode='42501'; end $$;

create function private.touch() returns trigger language plpgsql set search_path='' as $$
begin new.version := old.version+1; new.updated_at := now(); new.created_at := old.created_at; return new; end $$;

-- Protecciones por campo
create function private.guard_users() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); ch text[]; k text; o jsonb;
  tut text[] := array['tutorVerified','tutorVerifiedAt','tutorVerifiedBy'];
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op='INSERT' then
    if new.data ?| tut and not private.is_admin() then perform private.deny('No puedes verificar tutores.'); end if;
    return new;
  end if;
  o := old.data; ch := private.changed_keys(o,new.data);
  if ch && tut and not private.is_admin() then
    -- Un guardado completo del propio perfil no puede tocar la verificación.
    if new.id = me and not (new.data ?| tut) then
      new.data := new.data || coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(o) e where e.key = any(tut)),'{}'::jsonb);
    else perform private.deny('Solo la administración puede verificar tutores.'); end if;
  end if;
  if new.id = me then return new; end if;
  foreach k in array ch loop
    if k = any(tut) then continue; end if;
    if k not in ('friends','friendRequests','friendRequestsSent','sentFriendRequests') then
      perform private.deny('No puedes modificar el perfil de otra persona.'); end if;
    if k='friends' and private.arr(new.data->k) ? me and not private.arr(o->k) ? me
       and not (private.arr(o->'friendRequestsSent') ? me or private.arr(o->'sentFriendRequests') ? me) then
      perform private.deny('Esa persona no te ha enviado una solicitud.'); end if;
    new.data := new.data || jsonb_build_object(k, private.merge_me(o->k, new.data->k, me));
  end loop;
  return new;
end $$;
create trigger guard before insert or update on public.users for each row execute function private.guard_users();

create function private.guard_posts() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); ch text[]; r jsonb; e record; v jsonb; mine boolean := old.data->>'authorId' = me;
begin
  if current_user <> 'authenticated' then return new; end if;
  ch := private.changed_keys(old.data,new.data);
  if 'authorId' = any(ch) then perform private.deny('No puedes cambiar el autor.'); end if;
  if not mine and not ch <@ array['reactions','videoViews','poll'] then perform private.deny('Solo el autor puede editar la publicación.'); end if;
  if 'reactions' = any(ch) then
    r := '{}';
    for e in select key, private.arr(value) - me as value from jsonb_each(coalesce(old.data->'reactions','{}')) loop
      if jsonb_array_length(e.value)>0 then r := r || jsonb_build_object(e.key,e.value); end if;
    end loop;
    for e in select key from jsonb_each(coalesce(new.data->'reactions','{}')) where private.arr(value) ? me loop
      r := r || jsonb_build_object(e.key, private.arr(r->e.key) || jsonb_build_array(me));
    end loop;
    new.data := new.data || jsonb_build_object('reactions', r);
  end if;
  if not mine and 'videoViews' = any(ch) then
    new.data := new.data || jsonb_build_object('videoViews', coalesce((old.data->>'videoViews')::numeric,0)+1); end if;
  if not mine and 'poll' = any(ch) then
    v := coalesce(old.data#>'{poll,voters}','{}');
    if v ? me or new.data#>array['poll','voters',me] is null then new.data := new.data || jsonb_build_object('poll', old.data->'poll');
    else
      v := v || jsonb_build_object(me, new.data#>array['poll','voters',me]);
      new.data := new.data || jsonb_build_object('poll', (old.data->'poll') || jsonb_build_object('voters', v, 'votes',
        (select jsonb_agg((select count(*) from jsonb_each(v) x where x.value = to_jsonb(i-1)) order by i) from generate_series(1, jsonb_array_length(old.data#>'{poll,options}')) i)));
    end if;
  end if;
  return new;
end $$;
create trigger guard before update on public.posts for each row execute function private.guard_posts();

create function private.guard_chat_messages() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user = 'authenticated' and not private.changed_keys(old.data,new.data) <@ array['read','readTimestamp'] then
    perform private.deny('Un mensaje enviado no se puede modificar.'); end if;
  return new;
end $$;
create trigger guard before update on public.chat_messages for each row execute function private.guard_chat_messages();

create function private.guard_notifications() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user = 'authenticated' and not private.changed_keys(old.data,new.data) <@ array['read','viewed','readAt'] then
    perform private.deny('Una notificación no se puede modificar.'); end if;
  return new;
end $$;
create trigger guard before update on public.notifications for each row execute function private.guard_notifications();

create function private.guard_stories() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if 'authorId' = any(private.changed_keys(old.data,new.data)) then perform private.deny('No puedes cambiar el autor.'); end if;
  if old.data->>'authorId' = private.uid() then return new; end if;
  if not private.changed_keys(old.data,new.data) <@ array['viewCount'] then perform private.deny('Solo el autor puede editar la historia.'); end if;
  new.data := new.data || jsonb_build_object('viewCount', coalesce((old.data->>'viewCount')::numeric,0)+1);
  return new;
end $$;
create trigger guard before update on public.stories for each row execute function private.guard_stories();

create function private.guard_groups() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid();
begin
  if current_user <> 'authenticated' then return new; end if;
  if 'createdBy' = any(private.changed_keys(old.data,new.data)) then perform private.deny('No puedes cambiar la persona creadora.'); end if;
  if old.data->>'createdBy' = me then return new; end if;
  if not private.changed_keys(old.data,new.data) <@ array['memberIds'] then perform private.deny('Solo la persona creadora puede editar el grupo.'); end if;
  if old.data->>'cipaId' is not null and private.arr(new.data->'memberIds') ? me and not private.arr(old.data->'memberIds') ? me then
    perform private.deny('La persona creadora debe aceptar tu solicitud.'); end if;
  new.data := new.data || jsonb_build_object('memberIds', private.merge_me(old.data->'memberIds', new.data->'memberIds', me));
  return new;
end $$;
create trigger guard before update on public.campus_groups for each row execute function private.guard_groups();

create function private.guard_group_messages() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); ch text[];
begin
  if current_user <> 'authenticated' then return new; end if;
  ch := private.changed_keys(old.data,new.data);
  if 'hiddenFor' = any(ch) then new.data := new.data || jsonb_build_object('hiddenFor', private.merge_me(old.data->'hiddenFor', new.data->'hiddenFor', me)); end if;
  if ch <@ array['hiddenFor'] then return new; end if;
  if not (coalesce(old.data->>'authorId', old.data->>'uid') = me or private.is_tutor())
     or not ch <@ array['hiddenFor','deletedForAll','deletedBy','deletedAt','text','imageUrl','image','audioUrl','audio','voiceUrl']
     or new.data->'deletedForAll' is distinct from 'true'::jsonb or coalesce(new.data->>'text','') <> ''
     or new.data ?| array['imageUrl','image','audioUrl','audio','voiceUrl'] then
    perform private.deny('Solo el autor o un tutor verificado puede eliminar este mensaje.'); end if;
  return new;
end $$;
create trigger guard before update on public.campus_group_messages for each row execute function private.guard_group_messages();

create function private.guard_cipas() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); k text; ch text[];
begin
  if current_user <> 'authenticated' then return new; end if;
  ch := private.changed_keys(old.data,new.data);
  if 'createdBy' = any(ch) or 'chatId' = any(ch) then perform private.deny('Ese dato no se puede cambiar.'); end if;
  if jsonb_array_length(private.arr(new.data->'memberIds')) > 5 then perform private.deny('La CIPA ya está completa.'); end if;
  if old.data->>'createdBy' = me then return new; end if;
  foreach k in array ch loop
    if k='requestIds' then new.data := new.data || jsonb_build_object(k, private.merge_me(old.data->k,new.data->k,me));
    elsif k='memberIds' then
      if private.arr(new.data->k) ? me and not private.arr(old.data->k) ? me then perform private.deny('La persona creadora debe aceptar tu solicitud.'); end if;
      new.data := new.data || jsonb_build_object(k, private.merge_me(old.data->k,new.data->k,me));
    elsif k in ('requestNames','memberNames') then
      new.data := new.data || jsonb_build_object(k, (coalesce(old.data->k,'{}') - me) || case when new.data->k ? me then jsonb_build_object(me,new.data->k->me) else '{}'::jsonb end);
    else perform private.deny('Solo la persona creadora puede editar la CIPA.'); end if;
  end loop;
  return new;
end $$;
create trigger guard before update on public.cipas for each row execute function private.guard_cipas();

create function private.cascade_replies() returns trigger language plpgsql security definer set search_path='' as $$
begin delete from public.post_comments where parent_id = old.parent_id and data->>'parentCommentId' = old.id; return null; end $$;
create trigger cascade_replies after delete on public.post_comments for each row execute function private.cascade_replies();

-- Perfil automático al registrarse
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.users(id,data) values (coalesce(nullif(new.raw_app_meta_data->>'legacy_uid',''), new.id::text), jsonb_build_object(
    'email', new.email, 'username', lower(split_part(coalesce(new.email,''),'@',1)), 'online', false, 'activeStatus', true,
    'profile', jsonb_build_object('name','','photo','','cover','','birthDate','','civilStatus','','birthPlace',''),
    'privacy', jsonb_build_object('birthDate','public','civilStatus','public','email','private'),
    'friends','[]'::jsonb,'friendRequests','[]'::jsonb,'friendRequestsSent','[]'::jsonb)) on conflict (id) do nothing;
  return new;
end $$;
create trigger conecta_new_user after insert on auth.users for each row execute function private.handle_new_user();

create index on public.posts ((data->'timestamp') desc);
create index on public.posts ((data->>'authorId'));
create index on public.post_comments (parent_id, (data->'timestamp'));
create index on public.post_comments (parent_id, (data->>'parentCommentId'));
create index on public.chat_messages (parent_id, (data->'timestamp') desc);
create index on public.campus_group_messages (parent_id, (data->'createdAt'));
create index on public.notifications ((data->>'userId'));
create index on public.stories ((data->'createdAt') desc);
create index on public.users ((data->>'online'));
create index on public.cipas using gin ((data->'memberIds'));

alter table public.users enable row level security;
revoke all on public.users from anon, authenticated;
grant select, insert, update, delete on public.users to authenticated;
grant all on public.users to service_role;
create trigger zz_touch before update on public.users for each row execute function private.touch();
alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant all on public.posts to service_role;
create trigger zz_touch before update on public.posts for each row execute function private.touch();
alter table public.chat_settings enable row level security;
revoke all on public.chat_settings from anon, authenticated;
grant select, insert, update, delete on public.chat_settings to authenticated;
grant all on public.chat_settings to service_role;
create trigger zz_touch before update on public.chat_settings for each row execute function private.touch();
alter table public.birthday_letters enable row level security;
revoke all on public.birthday_letters from anon, authenticated;
grant select, insert, update, delete on public.birthday_letters to authenticated;
grant all on public.birthday_letters to service_role;
create trigger zz_touch before update on public.birthday_letters for each row execute function private.touch();
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
create trigger zz_touch before update on public.notifications for each row execute function private.touch();
alter table public.notification_read_state enable row level security;
revoke all on public.notification_read_state from anon, authenticated;
grant select, insert, update, delete on public.notification_read_state to authenticated;
grant all on public.notification_read_state to service_role;
create trigger zz_touch before update on public.notification_read_state for each row execute function private.touch();
alter table public.stories enable row level security;
revoke all on public.stories from anon, authenticated;
grant select, insert, update, delete on public.stories to authenticated;
grant all on public.stories to service_role;
create trigger zz_touch before update on public.stories for each row execute function private.touch();
alter table public.campus_groups enable row level security;
revoke all on public.campus_groups from anon, authenticated;
grant select, insert, update, delete on public.campus_groups to authenticated;
grant all on public.campus_groups to service_role;
create trigger zz_touch before update on public.campus_groups for each row execute function private.touch();
alter table public.campus_events enable row level security;
revoke all on public.campus_events from anon, authenticated;
grant select, insert, update, delete on public.campus_events to authenticated;
grant all on public.campus_events to service_role;
create trigger zz_touch before update on public.campus_events for each row execute function private.touch();
alter table public.polls enable row level security;
revoke all on public.polls from anon, authenticated;
grant select, insert, update, delete on public.polls to authenticated;
grant all on public.polls to service_role;
create trigger zz_touch before update on public.polls for each row execute function private.touch();
alter table public.cipas enable row level security;
revoke all on public.cipas from anon, authenticated;
grant select, insert, update, delete on public.cipas to authenticated;
grant all on public.cipas to service_role;
create trigger zz_touch before update on public.cipas for each row execute function private.touch();
alter table public.user_reports enable row level security;
revoke all on public.user_reports from anon, authenticated;
grant select, insert, update, delete on public.user_reports to authenticated;
grant all on public.user_reports to service_role;
create trigger zz_touch before update on public.user_reports for each row execute function private.touch();
alter table public.post_comments enable row level security;
revoke all on public.post_comments from anon, authenticated;
grant select, insert, update, delete on public.post_comments to authenticated;
grant all on public.post_comments to service_role;
create trigger zz_touch before update on public.post_comments for each row execute function private.touch();
alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon, authenticated;
grant select, insert, update, delete on public.chat_messages to authenticated;
grant all on public.chat_messages to service_role;
create trigger zz_touch before update on public.chat_messages for each row execute function private.touch();
alter table public.chat_typing enable row level security;
revoke all on public.chat_typing from anon, authenticated;
grant select, insert, update, delete on public.chat_typing to authenticated;
grant all on public.chat_typing to service_role;
create trigger zz_touch before update on public.chat_typing for each row execute function private.touch();
alter table public.story_views enable row level security;
revoke all on public.story_views from anon, authenticated;
grant select, insert, update, delete on public.story_views to authenticated;
grant all on public.story_views to service_role;
create trigger zz_touch before update on public.story_views for each row execute function private.touch();
alter table public.campus_group_messages enable row level security;
revoke all on public.campus_group_messages from anon, authenticated;
grant select, insert, update, delete on public.campus_group_messages to authenticated;
grant all on public.campus_group_messages to service_role;
create trigger zz_touch before update on public.campus_group_messages for each row execute function private.touch();
alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon, authenticated;
grant select, insert, update, delete on public.poll_votes to authenticated;
grant all on public.poll_votes to service_role;
create trigger zz_touch before update on public.poll_votes for each row execute function private.touch();
alter publication supabase_realtime add table public.users, public.posts, public.chat_settings, public.birthday_letters, public.notifications, public.notification_read_state, public.stories, public.campus_groups, public.campus_events, public.polls, public.cipas, public.user_reports, public.post_comments, public.chat_messages, public.chat_typing, public.story_views, public.campus_group_messages, public.poll_votes;
