-- Documentos PDF y Word en los chats (grupos, CIPAS y privados): almacén privado y permisos.
-- También permite "Eliminar para mí" en los chats privados.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('archivos-chats', 'archivos-chats', false, 10485760,
  array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- La ruta es chat/autor/archivo, donde chat es el grupo o la conversación privada (uid_uid).
create function private.is_private_chat(cid text) returns boolean language sql stable set search_path='' as
$$ select array_length(string_to_array(cid,'_'),1) = 2 and private.is_chat_member(cid) $$;
create function private.can_upload_chat_file(path text) returns boolean language sql stable set search_path='' as
$$ select array_length(string_to_array(path,'/'),1) = 3 and split_part(path,'/',2) = private.uid()
     and (private.is_group_member(split_part(path,'/',1)) or private.is_private_chat(split_part(path,'/',1))) $$;
-- Solo lo ve quien lo subió y quien puede ver el mensaje que lo contiene.
create function private.can_read_chat_file(path text) returns boolean language sql stable security definer set search_path='' as
$$ select (private.is_group_member(split_part(path,'/',1)) and (split_part(path,'/',2) = private.uid() or exists(
       select 1 from public.campus_group_messages m where m.parent_id = split_part(path,'/',1) and m.data->>'filePath' = path
         and coalesce(m.data->>'authorId',m.data->>'uid') = split_part(path,'/',2) and (m.data->'visibleTo' is null or m.data->'visibleTo' ? private.uid()))))
     or (private.is_private_chat(split_part(path,'/',1)) and (split_part(path,'/',2) = private.uid() or exists(
       select 1 from public.chat_messages m where m.parent_id = split_part(path,'/',1) and m.data->>'filePath' = path
         and m.data->>'sender' = split_part(path,'/',2)))) $$;
revoke execute on function private.is_private_chat(text), private.can_upload_chat_file(text), private.can_read_chat_file(text) from public, anon;
grant execute on function private.is_private_chat(text), private.can_upload_chat_file(text), private.can_read_chat_file(text) to authenticated, service_role;

create policy archivos_chats_ver on storage.objects for select to authenticated
  using (bucket_id = 'archivos-chats' and private.can_read_chat_file(name));
create policy archivos_chats_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos-chats' and private.can_upload_chat_file(name));
-- Igual que los mensajes: en un grupo borra el autor o un tutor; en un chat privado, cualquiera de los dos.
create policy archivos_chats_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'archivos-chats' and private.can_read_chat_file(name)
    and (split_part(name,'/',2) = (select private.uid()) or (select private.is_tutor()) or private.is_private_chat(split_part(name,'/',1))));

-- Al eliminar un mensaje de grupo para todos también se quitan los datos del archivo.
create or replace function private.guard_group_messages() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); ch text[];
begin
  if current_user <> 'authenticated' then return new; end if;
  ch := private.changed_keys(old.data,new.data);
  if 'hiddenFor' = any(ch) then new.data := new.data || jsonb_build_object('hiddenFor', private.merge_me(old.data->'hiddenFor', new.data->'hiddenFor', me)); end if;
  if ch <@ array['hiddenFor'] then return new; end if;
  if not (coalesce(old.data->>'authorId', old.data->>'uid') = me or private.is_tutor())
     or not ch <@ array['hiddenFor','deletedForAll','deletedBy','deletedAt','text','imageUrl','image','audioUrl','audio','voiceUrl','filePath','fileName','fileSize']
     or new.data->'deletedForAll' is distinct from 'true'::jsonb or coalesce(new.data->>'text','') <> ''
     or new.data ?| array['imageUrl','image','audioUrl','audio','voiceUrl','filePath','fileName','fileSize'] then
    perform private.deny('Solo el autor o un tutor verificado puede eliminar este mensaje.'); end if;
  return new;
end $$;

-- Chat privado: cada persona puede ocultar un mensaje para sí misma; solo quien lo recibe lo marca como leído.
alter policy u on public.chat_messages using ((select private.uid()) = any(string_to_array(parent_id,'_')));
create or replace function private.guard_chat_messages() returns trigger language plpgsql set search_path='' as $$
declare me text := private.uid(); ch text[];
begin
  if current_user <> 'authenticated' then return new; end if;
  ch := private.changed_keys(old.data,new.data);
  if 'hiddenFor' = any(ch) then new.data := new.data || jsonb_build_object('hiddenFor', private.merge_me(old.data->'hiddenFor', new.data->'hiddenFor', me)); end if;
  if ch <@ array['hiddenFor'] then return new; end if;
  if old.data->>'receiver' is distinct from me or not ch <@ array['hiddenFor','read','readTimestamp'] then
    perform private.deny('Un mensaje enviado no se puede modificar.'); end if;
  return new;
end $$;
