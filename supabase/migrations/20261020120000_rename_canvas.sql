-- Additive to 20261019120000_core.sql, which stands unchanged.
--
-- rename_canvas: ACCT-052's "canvas-name writes use the same comparison on name_ver". UPDATE on
-- canvases is revoked from authenticated, so the function runs as its definer and checks
-- private.can_edit itself. It returns {reason: null, nameVersion} when the name lands,
-- {reason: 'conflict', name, nameVersion} when another writer renamed since the base
-- (ACCT-014, ACCT-016), and {reason: 'forbidden' | 'missing'} otherwise.
create function public.rename_canvas(p_canvas uuid, p_writer text, p_base bigint, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.canvases;
  v bigint;
begin
  if coalesce(p_writer, '') = '' then
    raise exception 'rename_canvas needs a writer id';
  end if;
  if not private.can_edit(p_canvas) then
    return jsonb_build_object('reason', 'forbidden');
  end if;

  select * into r from public.canvases where id = p_canvas for update;
  if not found then
    return jsonb_build_object('reason', 'missing');
  end if;

  if r.name_ver > coalesce(p_base, 0) and r.name_writer is distinct from p_writer then
    return jsonb_build_object('reason', 'conflict', 'name', r.name, 'nameVersion', r.name_ver);
  end if;

  v := nextval('public.item_version');
  update public.canvases set name = p_name, name_ver = v, name_writer = p_writer where id = p_canvas;
  return jsonb_build_object('reason', null, 'nameVersion', v);
end;
$$;

revoke execute on function public.rename_canvas(uuid, text, bigint, text) from public, anon;
grant execute on function public.rename_canvas(uuid, text, bigint, text) to authenticated;

-- canvas_stats: ACCT-020's question count and shared flag per canvas, read with the caller's
-- rights so each member sees only their own canvases. A question is a node whose type is
-- 'question'; a node saved without a type key reads as a question, the client's fallback
-- (lib/model/schema.ts). member_count counts every member, the owner included; the shared flag
-- is member_count > 1 until pending invites exist (COLLAB-001).
create view public.canvas_stats with (security_invoker = true) as
select
  c.id as canvas_id,
  (select count(*) from public.items i
     where i.canvas_id = c.id and i.kind = 'node' and not i.deleted
       and coalesce(i.data->>'type', 'question') = 'question') as question_count,
  (select count(*) from public.members m where m.canvas_id = c.id) as member_count
from public.canvases c;

revoke all on public.canvas_stats from public, anon;
grant select on public.canvas_stats to authenticated;
