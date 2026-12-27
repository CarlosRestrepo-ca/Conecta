-- Avisos de cumpleaños: cada mañana avisa a las demás personas de quién cumple años dentro de 3 días.
do $$ begin
  if exists(select 1 from pg_available_extensions where name='pg_cron') then create extension if not exists pg_cron; end if;
end $$;

-- Respeta la privacidad de la fecha: pública avisa a todos, "amigos" solo a sus amistades y "solo yo" a nadie.
-- Si un día no se ejecutó, o la fecha se añadió tarde, avisa cuando falten 2 días o 1. El id fijo impide repetir el aviso.
create function private.avisar_cumpleanos(hoy date default (now() at time zone 'America/Bogota')::date) returns int
language plpgsql security definer set search_path='' as $$
declare p record; n int; dia date; total int := 0; hechos int;
  meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  for n in 1..3 loop
    dia := hoy + n;
    for p in
      select u.id, u.data, coalesce(v.level,'public') nivel, private.display_name(u.id) nombre
      from public.users u left join public.user_private v on v.user_id = u.id and v.field = 'birthDate'
      cross join lateral (select coalesce(v.value #>> '{}', u.data #>> '{profile,birthDate}', '') fecha) f
      where f.fecha ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(v.level,'public') <> 'private'
        and (substr(f.fecha,6) = to_char(dia,'MM-DD')
          -- Quien nació un 29 de febrero celebra el 28 en los años que no son bisiestos.
          or (substr(f.fecha,6) = '02-29' and to_char(dia,'MM-DD') = '02-28' and to_char(dia+1,'MM-DD') = '03-01'))
    loop
      insert into public.notifications(id,data)
      select 'cumple_'||to_char(dia,'YYYY')||'_'||p.id||'_'||r.id, jsonb_build_object(
        'type','birthday','userId',r.id,'from',p.id,'birthdayUid',p.id,'read',false,
        'message','🎂 '||p.nombre||' cumple años '||case n when 1 then 'mañana' else 'en '||n||' días' end
          ||' ('||extract(day from dia)||' de '||meses[extract(month from dia)::int]||').',
        'createdAt',jsonb_build_object('__ts',floor(extract(epoch from now())*1000)))
      from public.users r
      where r.id <> p.id and (p.nivel = 'public' or private.arr(p.data->'friends') ? r.id)
        and not private.arr(r.data->'blockedUsers') ? p.id and not private.arr(p.data->'blockedUsers') ? r.id
      on conflict do nothing;
      get diagnostics hechos = row_count;
      total := total + hechos;
    end loop;
  end loop;
  return total;
end $$;
revoke all on function private.avisar_cumpleanos(date) from public, anon, authenticated;

-- El aviso del celular abre la felicitación, y el de la carta no muestra la dirección web.
do $$ declare f text := pg_get_functiondef('private.push_event()'::regprocedure); c record;
begin
  for c in select * from (values
    ($a$d->>'type'='group_private_message'$a$, $b$d->>'type' in ('group_private_message','birthday')$b$),
    ($a$case when d->>'postId' is not null$a$, $b$case when d->>'birthdayUid' is not null then './#cumple_'||(d->>'birthdayUid') when d->>'letterId' is not null then './#birthday-letter='||(d->>'letterId') when d->>'postId' is not null$b$),
    ($a$then d->>'message' when d->>'audio'$a$, $b$then regexp_replace(d->>'message','\s*https?://\S*birthday-letter=\S*','','g') when d->>'audio'$b$)) v(antes,despues) loop
    if strpos(f, c.antes) = 0 then raise exception 'No se encontró en push_event: %', c.antes; end if;
    f := replace(f, c.antes, c.despues);
  end loop;
  execute f;
end $$;

-- Todos los días a las 7:00 a. m. de Colombia.
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('avisar-cumpleanos', '0 12 * * *', 'select private.avisar_cumpleanos()');
  end if;
end $$;
