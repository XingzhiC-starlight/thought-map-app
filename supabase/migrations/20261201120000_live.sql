-- ACCT-055: live delivery. Saved rows reach every member their RLS lets read them, through the
-- realtime publication; pointers, selections and presence travel on one private channel per
-- canvas (`presence:<canvas id>`), authorized by membership and never stored.
-- Guarded: the local stack runs with Realtime off (config.toml), so its schema may be absent.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.items, public.canvases, public.members;
  end if;

  if to_regclass('realtime.messages') is not null then
    create policy "members hear their canvas" on realtime.messages for select to authenticated
      using (
        realtime.topic() like 'presence:%'
        and private.is_member(nullif(split_part(realtime.topic(), ':', 2), '')::uuid)
      );
    create policy "members speak in their canvas" on realtime.messages for insert to authenticated
      with check (
        realtime.topic() like 'presence:%'
        and private.is_member(nullif(split_part(realtime.topic(), ':', 2), '')::uuid)
      );
  end if;
end
$$;
