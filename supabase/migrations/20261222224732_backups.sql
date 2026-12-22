-- Automatic backups, and one way back in for a backup or a downloaded file (NEW-87).
--
-- A backup is a whole canvas as it stood: its name and every item that was not deleted. It has no
-- foreign key to the canvas, because its main use is after the canvas is gone.
--
-- An item in a backup, in a downloaded file and in import_canvas's argument has one shape:
--   {id, kind, groups: [name], data}
-- `groups` names the field groups the row had saved, because the client reads a group from `data`
-- only when `vers` holds it (lib/items.ts).

create extension if not exists pg_cron with schema pg_catalog;

create table public.canvas_backups (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users(id) on delete cascade,
  canvas_id      uuid not null,
  name           text not null,
  taken_at       timestamptz not null default now(),
  ver            bigint not null,
  question_count integer not null,
  items          jsonb not null
);
create index canvas_backups_owner on public.canvas_backups (owner_id, taken_at desc);
create index canvas_backups_canvas on public.canvas_backups (canvas_id, taken_at desc);

alter table public.canvas_backups enable row level security;
revoke all on public.canvas_backups from anon, authenticated;
grant select on public.canvas_backups to authenticated;
create policy "owner reads backups" on public.canvas_backups for select to authenticated
  using (owner_id = (select auth.uid()));

-- The canvas's newest version, its name included. Deletions raise an item's `ver` too.
create function private.canvas_ver(p_canvas uuid) returns bigint
language sql stable set search_path = '' as $$
  select greatest(c.name_ver, (select max(i.ver) from public.items i where i.canvas_id = c.id))
  from public.canvases c where c.id = p_canvas;
$$;

-- A canvas with nothing in it is not backed up, so emptying one never pushes out its last full backup.
create function private.back_up(p_canvas uuid) returns void
language sql set search_path = '' as $$
  insert into public.canvas_backups (owner_id, canvas_id, name, ver, question_count, items)
  select c.owner_id, c.id, c.name, private.canvas_ver(c.id),
    count(*) filter (where i.kind = 'node' and coalesce(i.data->>'type', 'question') = 'question'),
    jsonb_agg(jsonb_build_object(
      'id', i.id, 'kind', i.kind, 'data', i.data,
      'groups', (select coalesce(jsonb_agg(g), '[]'::jsonb) from jsonb_object_keys(i.vers) g where g <> 'deleted')
    ) order by i.id)
  from public.canvases c
  join public.items i on i.canvas_id = c.id and not i.deleted
  where c.id = p_canvas
  group by c.id;
$$;

-- Hourly: a backup of every canvas changed since its last one, then the thinning. Every backup of the
-- last day stays, then the last of each day, for 30 days. A canvas that still exists always keeps its
-- newest, however old.
create function private.back_up_all() returns void
language plpgsql set search_path = '' as $$
begin
  perform private.back_up(c.id)
  from public.canvases c
  where private.canvas_ver(c.id) > coalesce(
    (select b.ver from public.canvas_backups b where b.canvas_id = c.id order by b.taken_at desc limit 1), 0);

  delete from public.canvas_backups b
  using (
    select id, canvas_id, taken_at,
      row_number() over (partition by canvas_id order by taken_at desc) as newest,
      row_number() over (partition by canvas_id, date_trunc('day', taken_at) order by taken_at desc) as of_day
    from public.canvas_backups
  ) r
  where b.id = r.id
    and not (r.newest = 1 and exists (select 1 from public.canvases c where c.id = r.canvas_id))
    and (r.taken_at < now() - interval '30 days'
      or (r.taken_at < now() - interval '1 day' and r.of_day > 1));
end;
$$;

-- Deleting a canvas backs it up first, so it can come back for 30 days. A deleted account takes its
-- canvases with it for good: by then its auth.users row is gone.
create function private.back_up_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users where id = old.owner_id) then
    perform private.back_up(old.id);
  end if;
  return old;
end;
$$;
create trigger canvases_back_up_deleted before delete on public.canvases
  for each row execute function private.back_up_deleted();

revoke all on function private.canvas_ver(uuid), private.back_up(uuid), private.back_up_all(), private.back_up_deleted()
  from public, anon, authenticated;

-- Fills a new, empty canvas and files it first on the caller's Canvases page. Runs with the rights of
-- whichever function calls it.
create function private.fill_canvas(p_canvas uuid, p_items jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v bigint := nextval('public.item_version');
  writer text := gen_random_uuid()::text;
begin
  insert into public.items (canvas_id, id, kind, data, vers, writers, ver, create_key, create_ver, updated_by)
  select p_canvas, i->>'id', i->>'kind', i->'data',
    (select coalesce(jsonb_object_agg(g, v), '{}'::jsonb) from jsonb_array_elements_text(i->'groups') g),
    (select coalesce(jsonb_object_agg(g, writer), '{}'::jsonb) from jsonb_array_elements_text(i->'groups') g),
    v, gen_random_uuid()::text, v, (select auth.uid())
  from jsonb_array_elements(p_items) i;

  update public.members set ord = least(
      (select min(m.ord) from public.members m where m.user_id = (select auth.uid())),
      (select min(f.ord) from public.folders f where f.user_id = (select auth.uid()))
    ) - 10
  where canvas_id = p_canvas and user_id = (select auth.uid());
end;
$$;
revoke all on function private.fill_canvas(uuid, jsonb) from public, anon;
grant execute on function private.fill_canvas(uuid, jsonb) to authenticated;

-- A downloaded canvas, back as a new canvas. The client has parsed every item (lib/archive).
create function public.import_canvas(p_name text, p_items jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  canvas uuid := gen_random_uuid();
begin
  insert into public.canvases (id, name) values (canvas, p_name);
  perform private.fill_canvas(canvas, p_items);
  return canvas;
end;
$$;

-- A deleted canvas comes back as itself. While the canvas still exists, its backup comes back beside
-- it as a new canvas named p_copy_name, so a restore never overwrites anything.
create function public.restore_backup(p_backup uuid, p_copy_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.canvas_backups;
  canvas uuid;
begin
  select * into b from public.canvas_backups where id = p_backup and owner_id = (select auth.uid());
  if not found then
    raise exception 'no such backup' using errcode = 'P0002';
  end if;

  insert into public.canvases (id, owner_id, name) values (b.canvas_id, b.owner_id, b.name)
    on conflict (id) do nothing returning id into canvas;
  if canvas is null then
    insert into public.canvases (owner_id, name) values (b.owner_id, p_copy_name) returning id into canvas;
  end if;
  perform private.fill_canvas(canvas, b.items);
  return canvas;
end;
$$;

revoke execute on function public.import_canvas(text, jsonb), public.restore_backup(uuid, text) from public, anon;
grant execute on function public.import_canvas(text, jsonb), public.restore_backup(uuid, text) to authenticated;

select private.back_up_all();
select cron.schedule('canvas-backups', '7 * * * *', 'select private.back_up_all()');
