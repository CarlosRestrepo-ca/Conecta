-- La cuenta administradora puede marcar un reporte como atendido. Nadie más puede cambiarlos.
create policy u on public.user_reports for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
