-- Importa cuentas de Firebase conservando su contraseña y su identificador. Solo la puede usar la clave secreta.
create function public.importar_cuentas(cuentas jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c jsonb; correo text; uid text; u uuid; previo text; nuevas int := 0; enlazadas int := 0; omitidas jsonb := '[]'::jsonb;
begin
  for c in select value from jsonb_array_elements(cuentas) loop
    correo := lower(trim(c->>'email')); uid := c->>'uid';
    if coalesce(correo,'') = '' or coalesce(uid,'') = '' then omitidas := omitidas || jsonb_build_array(uid); continue; end if;
    if exists(select 1 from auth.users where raw_app_meta_data->>'legacy_uid' = uid) then continue; end if;
    select id, raw_app_meta_data->>'legacy_uid' into u, previo from auth.users where lower(email) = correo;
    if u is not null then
      -- Ya se registró en Supabase: conserva su contraseña nueva y recupera su perfil anterior.
      if previo is not null then omitidas := omitidas || jsonb_build_array(uid); continue; end if;
      update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || jsonb_build_object('legacy_uid', uid) where id = u;
      insert into public.users(id,data) select uid, data from public.users where id = u::text on conflict (id) do nothing;
      delete from public.users where id = u::text;
      enlazadas := enlazadas + 1;
      continue;
    end if;
    u := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, last_sign_in_at, banned_until, confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', correo, coalesce(c->>'password',''), now(),
      jsonb_build_object('provider','email','providers',jsonb_build_array('email'),'legacy_uid',uid), '{}'::jsonb,
      coalesce((c->>'created_at')::timestamptz, now()), now(), (c->>'last_sign_in_at')::timestamptz,
      case when (c->>'disabled')::boolean then 'infinity'::timestamptz end, '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (u::text, u, jsonb_build_object('sub',u::text,'email',correo,'email_verified',true,'phone_verified',false), 'email',
      (c->>'last_sign_in_at')::timestamptz, now(), now());
    nuevas := nuevas + 1;
  end loop;
  return jsonb_build_object('nuevas', nuevas, 'enlazadas', enlazadas, 'omitidas', omitidas);
end $$;
revoke all on function public.importar_cuentas(jsonb) from public, anon, authenticated;
grant execute on function public.importar_cuentas(jsonb) to service_role;
