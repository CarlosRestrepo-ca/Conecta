-- Avisos push: detecta cada novedad y pide a la función "enviar-avisos" que la mande a los dispositivos.
do $$ begin
  if exists(select 1 from pg_available_extensions where name='pg_net') then create extension if not exists pg_net with schema extensions; end if;
end $$;

-- Configuración interna. Las claves las crea el propio servidor y nunca salen de aquí.
-- Actívala una vez con: update private.push_config set url = 'https://TU-PROYECTO.supabase.co/functions/v1/enviar-avisos', subject = 'https://TU-PAGINA/';
create table private.push_config (id boolean primary key default true check (id), url text, subject text, vapid_public text, vapid_private text,
  hook_secret text not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
insert into private.push_config default values;
create table private.push_subscriptions (endpoint text primary key, uid text not null, p256dh text not null, auth text not null, created_at timestamptz not null default now());
create index on private.push_subscriptions (uid);
create table private.push_recent (key text primary key, at timestamptz not null default now());
alter table private.push_config enable row level security;
alter table private.push_subscriptions enable row level security;
alter table private.push_recent enable row level security;
revoke all on private.push_config, private.push_subscriptions, private.push_recent from public, anon, authenticated;

-- 1) Lo que usa la aplicación
create function public.push_public_key() returns text language sql stable security definer set search_path='' as $$ select vapid_public from private.push_config $$;
create function public.push_save(p_endpoint text, p_p256dh text, p_auth text) returns void language plpgsql security definer set search_path='' as $$
declare me text := private.uid();
begin
  if me is null then perform private.deny('Inicia sesión.'); end if;
  -- Solo servicios de avisos de los navegadores: así nadie puede usar el servidor para llamar a otras direcciones.
  if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]+$'
     or coalesce(p_p256dh,'') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_auth,'') !~ '^[A-Za-z0-9_-]{16,40}$' then
    raise exception 'Dispositivo no válido.' using errcode='22023';
  end if;
  insert into private.push_subscriptions(endpoint,uid,p256dh,auth) values (p_endpoint,me,p_p256dh,p_auth)
    on conflict (endpoint) do update set uid=excluded.uid, p256dh=excluded.p256dh, auth=excluded.auth, created_at=now();
  delete from private.push_subscriptions where endpoint in (select endpoint from private.push_subscriptions where uid=me order by created_at desc offset 10);
end $$;
create function public.push_remove(p_endpoint text) returns void language sql security definer set search_path='' as
$$ delete from private.push_subscriptions where endpoint = p_endpoint and uid = private.uid() $$;

-- 2) Lo que usa la función que envía (solo con la clave del servidor)
create function public.push_job(p_uids text[]) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('secret',hook_secret,'subject',subject,'publicKey',vapid_public,'privateKey',vapid_private,'subs',
    coalesce((select jsonb_agg(jsonb_build_object('endpoint',endpoint,'keys',jsonb_build_object('p256dh',p256dh,'auth',auth))) from private.push_subscriptions where uid = any(p_uids)),'[]'::jsonb))
  from private.push_config $$;
create function public.push_set_keys(p_public text, p_private text) returns void language sql security definer set search_path='' as
$$ update private.push_config set vapid_public=p_public, vapid_private=p_private where vapid_public is null $$;
create function public.push_forget(p_endpoints text[]) returns void language sql security definer set search_path='' as
$$ delete from private.push_subscriptions where endpoint = any(p_endpoints) $$;
revoke all on function public.push_public_key(), public.push_save(text,text,text), public.push_remove(text), public.push_job(text[]), public.push_set_keys(text,text), public.push_forget(text[]) from public, anon, authenticated;
grant execute on function public.push_public_key(), public.push_save(text,text,text), public.push_remove(text) to authenticated;
grant execute on function public.push_job(text[]), public.push_set_keys(text,text), public.push_forget(text[]) to service_role;

-- 3) Envío. Si algo falla, la acción del usuario (comentar, escribir…) sigue adelante igualmente.
create function private.snip(t text, n int default 120) returns text language sql immutable set search_path='' as
$$ select case when length(s) > n then left(s,n)||'…' else s end from (select trim(regexp_replace(coalesce(t,''),'\s+',' ','g')) s) x $$;
create function private.push_send(p_uids text[], p_title text, p_body text, p_url text, p_tag text) returns void language plpgsql security definer set search_path='' as $$
declare c private.push_config; targets text[];
begin
  select * into c from private.push_config;
  if c.url is null then return; end if;
  select array_agg(distinct uid) into targets from private.push_subscriptions where uid = any(p_uids);
  if targets is null then return; end if;
  perform net.http_post(url := c.url, headers := jsonb_build_object('Content-Type','application/json','x-conecta-secreto',c.hook_secret),
    body := jsonb_build_object('uids',targets,'title',private.snip(p_title,80),'body',private.snip(p_body,160),'url',p_url,'tag',p_tag), timeout_milliseconds := 10000);
exception when others then raise warning 'Aviso push no enviado: %', sqlerrm;
end $$;
-- Evita repetir el mismo aviso si alguien pone y quita una reacción o una solicitud.
create function private.push_once(k text) returns boolean language plpgsql security definer set search_path='' as $$
begin
  delete from private.push_recent where at < now() - interval '1 hour';
  insert into private.push_recent(key) values (k) on conflict do nothing;
  return found;
end $$;

-- 4) Novedades que generan aviso
create function private.push_event() returns trigger language plpgsql security definer set search_path='' as $$
declare d jsonb := new.data; who text; owner text; u text; e text; g jsonb;
begin
  case tg_table_name
  when 'notifications' then -- menciones, respuestas, grupos y CIPAS
    who := d->>'from';
    if d->>'userId' is distinct from who then
      perform private.push_send(array[d->>'userId'], case when d->>'type'='group_private_message' then 'CONECTA' else private.display_name(who) end,
        coalesce(d->>'message',d->>'text','Tienes una nueva notificación.'),
        case when d->>'postId' is not null then './#post_'||(d->>'postId') when d->>'groupId' is not null then './#grupo_'||(d->>'groupId') else './#avisos' end, 'aviso_'||new.id);
    end if;
  when 'chat_messages' then
    who := d->>'sender'; owner := d->>'receiver';
    if owner <> who and owner = any(string_to_array(new.parent_id,'_')) then
      perform private.push_send(array[owner], private.display_name(who),
        case when private.snip(d->>'message') <> '' then d->>'message' when d->>'audio' is not null then '🎤 Nota de voz' when d->>'image' is not null then '📷 Foto' else 'Te envió un mensaje' end,
        './#chat_'||who, 'chat_'||who);
    end if;
  when 'campus_group_messages' then
    who := coalesce(d->>'authorId',d->>'uid',d->>'senderId');
    select data into g from public.campus_groups where id = new.parent_id;
    if d->'onlyForTutor' = 'true'::jsonb then -- los privados a tutores ya crean su propia notificación
      if d->>'privateToUid' is not null then
        perform private.push_send(array[d->>'privateToUid'], 'CONECTA', 'Un tutor te respondió en privado en el grupo “'||coalesce(g->>'name','')||'”.', './#grupo_'||new.parent_id, 'grupo_'||new.parent_id);
      end if;
    else
      perform private.push_send(array(select x from jsonb_array_elements_text(private.arr(g->'memberIds')) x where x <> who), coalesce(g->>'name','Grupo'),
        private.display_name(who)||': '||case when private.snip(d->>'text') <> '' then d->>'text' when coalesce(d->>'audio','') <> '' then '🎤 Nota de voz' when coalesce(d->>'image','') <> '' then '📷 Foto' else 'envió un mensaje' end,
        case when g->>'type'='cipas' then './#avisos' else './#grupo_'||new.parent_id end, 'grupo_'||new.parent_id);
    end if;
  when 'post_comments' then
    who := d->>'authorId';
    select data->>'authorId' into owner from public.posts where id = new.parent_id;
    -- Si ya recibe el aviso de respuesta o mención, no se repite.
    if owner <> who and not exists(select 1 from public.post_comments c where c.parent_id=new.parent_id and c.id=d->>'parentCommentId' and c.data->>'authorId'=owner) then
      perform private.push_send(array[owner], private.display_name(who), 'Comentó en tu publicación: "'||private.snip(d->>'text')||'"', './#post_'||new.parent_id, 'comentario_'||new.id);
    end if;
  when 'posts' then
    owner := d->>'authorId';
    for e, u in select r.key, x from jsonb_each(case when jsonb_typeof(d->'reactions')='object' then d->'reactions' else '{}' end) r, jsonb_array_elements_text(private.arr(r.value)) x loop
      if u <> owner and not coalesce(jsonb_path_exists(old.data->'reactions','$.*[*] ? (@ == $u)', jsonb_build_object('u',u)),false) and private.push_once('r:'||new.id||':'||u) then
        perform private.push_send(array[owner], private.display_name(u), 'Reaccionó con '||left(e,8)||' a tu publicación.', './#post_'||new.id, 'reaccion_'||new.id||'_'||u);
      end if;
    end loop;
  when 'users' then
    for u in select x from jsonb_array_elements_text(private.arr(d->'friendRequests')) x where not private.arr(old.data->'friendRequests') ? x loop
      if private.push_once('s:'||new.id||':'||u) then perform private.push_send(array[new.id], private.display_name(u), 'Te envió una solicitud de amistad.', './#amigos', 'solicitud_'||u); end if;
    end loop;
    for u in select x from jsonb_array_elements_text(private.arr(d->'friends')) x where not private.arr(old.data->'friends') ? x
      and (private.arr(old.data->'sentFriendRequests') ? x or private.arr(old.data->'friendRequestsSent') ? x) loop
      if private.push_once('a:'||new.id||':'||u) then perform private.push_send(array[new.id], private.display_name(u), 'Aceptó tu solicitud de amistad.', './#amigos', 'amistad_'||u); end if;
    end loop;
  end case;
  return null;
exception when others then raise warning 'Aviso push omitido: %', sqlerrm; return null;
end $$;
create trigger push after insert on public.notifications for each row execute function private.push_event();
create trigger push after insert on public.chat_messages for each row execute function private.push_event();
create trigger push after insert on public.campus_group_messages for each row execute function private.push_event();
create trigger push after insert on public.post_comments for each row execute function private.push_event();
create trigger push after update on public.posts for each row when (old.data->'reactions' is distinct from new.data->'reactions') execute function private.push_event();
create trigger push after update on public.users for each row when (old.data->'friendRequests' is distinct from new.data->'friendRequests' or old.data->'friends' is distinct from new.data->'friends') execute function private.push_event();
revoke all on function private.push_send(text[],text,text,text,text), private.push_once(text), private.push_event() from public, anon, authenticated;
