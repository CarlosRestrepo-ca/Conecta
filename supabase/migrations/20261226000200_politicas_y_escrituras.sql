create policy r on public.users for select to authenticated using (true);
create policy i on public.users for insert to authenticated with check (id = (select private.uid()));
create policy u on public.users for update to authenticated using (true) with check (true); -- campos limitados por private.guard_users

create policy r on public.posts for select to authenticated using (data->>'authorId' = (select private.uid()) or coalesce(data->>'privacy','public') not in ('friends','private') or (data->>'privacy'='friends' and private.is_friend_of(data->>'authorId')));
create policy i on public.posts for insert to authenticated with check (data->>'authorId' = (select private.uid()));
create policy u on public.posts for update to authenticated using (data->>'authorId' = (select private.uid()) or coalesce(data->>'privacy','public') not in ('friends','private') or (data->>'privacy'='friends' and private.is_friend_of(data->>'authorId'))) with check (true); -- campos limitados por private.guard_posts
create policy d on public.posts for delete to authenticated using (data->>'authorId' = (select private.uid()));

create policy r on public.post_comments for select to authenticated using (exists(select 1 from public.posts p where p.id = parent_id));
create policy i on public.post_comments for insert to authenticated with check (data->>'authorId' = (select private.uid()) and exists(select 1 from public.posts p where p.id = parent_id));
create policy d on public.post_comments for delete to authenticated using (private.can_delete_comment(parent_id,id));

create policy r on public.chat_messages for select to authenticated using ((select private.uid()) = any(string_to_array(parent_id,'_')));
create policy i on public.chat_messages for insert to authenticated with check (data->>'sender' = (select private.uid()) and (select private.uid()) = any(string_to_array(parent_id,'_')) and data->>'receiver' = any(string_to_array(parent_id,'_')));
create policy u on public.chat_messages for update to authenticated using (data->>'receiver' = (select private.uid()) and (select private.uid()) = any(string_to_array(parent_id,'_'))) with check (true); -- campos limitados por private.guard_chat_messages
create policy d on public.chat_messages for delete to authenticated using ((select private.uid()) = any(string_to_array(parent_id,'_')));

create policy r on public.chat_typing for select to authenticated using (private.is_chat_member(parent_id));
create policy i on public.chat_typing for insert to authenticated with check (id = (select private.uid()) and private.is_chat_member(parent_id));
create policy u on public.chat_typing for update to authenticated using (id = (select private.uid()) and private.is_chat_member(parent_id)) with check (id = (select private.uid()) and private.is_chat_member(parent_id));

create policy r on public.chat_settings for select to authenticated using (private.is_chat_member(id));
create policy i on public.chat_settings for insert to authenticated with check (private.is_chat_member(id));
create policy u on public.chat_settings for update to authenticated using (private.is_chat_member(id)) with check (private.is_chat_member(id));

create policy r on public.birthday_letters for select to authenticated using ((select private.uid()) in (data->>'senderId', data->>'recipientId'));
create policy i on public.birthday_letters for insert to authenticated with check (data->>'senderId' = (select private.uid()));

create policy r on public.notifications for select to authenticated using (data->>'userId' = (select private.uid()));
create policy i on public.notifications for insert to authenticated with check (data->>'from' = (select private.uid()));
create policy u on public.notifications for update to authenticated using (data->>'userId' = (select private.uid())) with check (data->>'userId' = (select private.uid()));
create policy d on public.notifications for delete to authenticated using (data->>'userId' = (select private.uid()));

create policy a on public.notification_read_state for all to authenticated using (id = (select private.uid())) with check (id = (select private.uid()));

create policy r on public.stories for select to authenticated using (true);
create policy i on public.stories for insert to authenticated with check (data->>'authorId' = (select private.uid()));
create policy u on public.stories for update to authenticated using (true) with check (true); -- campos limitados por private.guard_stories
create policy d on public.stories for delete to authenticated using (data->>'authorId' = (select private.uid()));
create policy r on public.story_views for select to authenticated using (id = (select private.uid()) or private.is_story_author(parent_id));
create policy i on public.story_views for insert to authenticated with check (id = (select private.uid()));

create policy r on public.campus_groups for select to authenticated using (true);
create policy i on public.campus_groups for insert to authenticated with check (data->>'createdBy' = (select private.uid()));
create policy u on public.campus_groups for update to authenticated using (true) with check (true); -- campos limitados por private.guard_groups
create policy d on public.campus_groups for delete to authenticated using (data->>'createdBy' = (select private.uid()));

create policy r on public.campus_group_messages for select to authenticated using (private.is_group_member(parent_id) and (data->'visibleTo' is null or data->'visibleTo' ? (select private.uid()) or data->>'authorId' = (select private.uid())));
create policy i on public.campus_group_messages for insert to authenticated with check (private.is_group_member(parent_id) and coalesce(data->>'authorId',data->>'uid') = (select private.uid()));
create policy u on public.campus_group_messages for update to authenticated using (private.is_group_member(parent_id) and (data->'visibleTo' is null or data->'visibleTo' ? (select private.uid()) or data->>'authorId' = (select private.uid()))) with check (true); -- campos limitados por private.guard_group_messages
create policy d on public.campus_group_messages for delete to authenticated using (coalesce(data->>'authorId',data->>'uid') = (select private.uid()) or private.is_group_creator(parent_id));

create policy r on public.campus_events for select to authenticated using (true);
create policy i on public.campus_events for insert to authenticated with check (data->>'createdBy' = (select private.uid()));
create policy u on public.campus_events for update to authenticated using (data->>'createdBy' = (select private.uid())) with check (data->>'createdBy' = (select private.uid()));
create policy d on public.campus_events for delete to authenticated using (data->>'createdBy' = (select private.uid()));

create policy r on public.polls for select to authenticated using (true);
create policy i on public.polls for insert to authenticated with check (data->>'authorId' = (select private.uid()));
create policy u on public.polls for update to authenticated using (data->>'authorId' = (select private.uid())) with check (data->>'authorId' = (select private.uid()));
create policy d on public.polls for delete to authenticated using (data->>'authorId' = (select private.uid()));
create policy r on public.poll_votes for select to authenticated using (true);
create policy i on public.poll_votes for insert to authenticated with check (private.can_vote(parent_id,id,data));

create policy r on public.cipas for select to authenticated using (true);
create policy i on public.cipas for insert to authenticated with check (data->>'createdBy' = (select private.uid()));
create policy u on public.cipas for update to authenticated using (true) with check (true); -- campos limitados por private.guard_cipas
create policy d on public.cipas for delete to authenticated using (data->>'createdBy' = (select private.uid()));

create policy r on public.user_reports for select to authenticated using (data->>'reporterUid' = (select private.uid()) or private.is_admin());
create policy i on public.user_reports for insert to authenticated with check (data->>'reporterUid' = (select private.uid()));

-- Escrituras atómicas (transacciones, incrementos, marcas de tiempo del servidor). Respeta RLS: se ejecuta como el usuario.
create function public.fs_commit(ops jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare op jsonb; t text; pid text; i text; w text; n bigint; ex boolean; isub boolean; k text; d jsonb;
begin
  if private.uid() is null then perform private.deny('Debes iniciar sesión.'); end if;
  if jsonb_array_length(ops) > 500 then raise exception 'Demasiadas operaciones' using errcode='22023'; end if;
  for op in select value from jsonb_array_elements(ops) loop
    t := op->>'t'; pid := op->>'parent'; i := op->>'id'; k := op->>'k';
    isub := t in ('post_comments','chat_messages','chat_typing','story_views','campus_group_messages','poll_votes');
    if not isub and t not in ('users','posts','chat_settings','birthday_letters','notifications','notification_read_state','stories','campus_groups','campus_events','polls','cipas','user_reports') then
      raise exception 'Colección no válida' using errcode='22023'; end if;
    w := case when isub then ' where id=$1 and parent_id=$2' else ' where id=$1 and $2::text is null' end;
    if not isub then pid := null; end if;
    if k = 'create' then ex := false;
    else execute format('select exists(select 1 from public.%I%s)', t, w) into ex using i, pid; end if;
    if op ? 'ver' then
      if (op->>'ver')::bigint = 0 then
        if ex then raise exception 'Los datos cambiaron' using errcode='40001'; end if;
      else
        execute format('select count(*) from public.%I%s and version=$3', t, w) into n using i, pid, (op->>'ver')::bigint;
        if n = 0 then raise exception 'Los datos cambiaron' using errcode='40001'; end if;
      end if;
    end if;
    if k = 'check' then continue; end if;
    if k = 'delete' then
      execute format('delete from public.%I%s', t, w) using i, pid;
      get diagnostics n = row_count;
      if ex and n = 0 then perform private.deny('No tienes permiso para eliminar esto.'); end if;
    elsif k = 'update' and not ex then
      raise exception 'El documento no existe' using errcode='P0002';
    elsif ex then
      if k = 'set' then
        execute format('update public.%I set data = private.fs_apply($3,$4)%s', t, w) using i, pid, coalesce(op->'data','{}'::jsonb), op->'fields';
      else
        execute format('update public.%I set data = private.fs_apply(data,$3)%s and ($4::bigint is null or version=$4)', t, w) using i, pid, op->'fields', nullif((op->>'ver')::bigint,0);
      end if;
      get diagnostics n = row_count;
      if n = 0 then
        if op ? 'ver' then raise exception 'Los datos cambiaron' using errcode='40001'; end if;
        perform private.deny('No tienes permiso para modificar esto.');
      end if;
    else
      d := private.fs_apply(coalesce(op->'data','{}'::jsonb), op->'fields');
      if isub then execute format('insert into public.%I(parent_id,id,data) values($2,$1,$3)', t) using i, pid, d;
      else execute format('insert into public.%I(id,data) values($1,$2)', t) using i, d; end if;
    end if;
  end loop;
end $$;
revoke all on function public.fs_commit(jsonb) from public, anon;
grant execute on function public.fs_commit(jsonb) to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;
revoke execute on function private.handle_new_user(), private.cascade_replies() from authenticated;

