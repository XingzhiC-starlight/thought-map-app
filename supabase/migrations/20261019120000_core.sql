-- Storage schema of ACCT-050 to ACCT-052. Invites and the sharing functions of
-- ACCT-053 arrive with sharing; live delivery (ACCT-055) arrives with the canvas.

create schema if not exists private;

create sequence public.item_version;

create table public.folders (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  name       text not null default 'Untitled folder',
  ord        integer not null default 0,
  created_at bigint not null,
  primary key (user_id, id)
);

create table public.canvases (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null default 'Untitled canvas',
  name_ver    bigint not null default nextval('public.item_version'),
  name_writer text,
  created_at  timestamptz not null default now()
);
create index canvases_owner_id on public.canvases (owner_id);

create table public.members (
  canvas_id   uuid not null references public.canvases(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('owner', 'editor', 'viewer')),
  ink         smallint not null check (ink between 0 and 5),
  folder_id   text,
  ord         integer not null default 0,
  last_opened bigint not null default 0,
  view        jsonb not null default '{}',
  joined_at   timestamptz not null default now(),
  primary key (canvas_id, user_id),
  foreign key (user_id, folder_id) references public.folders(user_id, id) on delete set null (folder_id)
);
create index members_user_id on public.members (user_id);

create table public.items (
  canvas_id  uuid not null references public.canvases(id) on delete cascade,
  id         text not null,
  kind       text not null check (kind in ('node', 'edge', 'doc', 'block', 'slide')),
  data       jsonb not null check (jsonb_typeof(data) = 'object'),
  vers       jsonb not null,
  writers    jsonb not null,
  ver        bigint not null,
  create_key text not null,
  create_ver bigint not null,
  deleted    boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  primary key (canvas_id, id)
);
create unique index one_section_per_question on public.items (canvas_id, (data->>'nodeId'))
  where kind = 'block' and data->>'kind' = 'h1' and not deleted;
create unique index one_arrow_per_pair on public.items (canvas_id, (data->>'pairKey'))
  where kind = 'edge' and not deleted;
create index items_catch_up on public.items (canvas_id, ver);

create table public.preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data    jsonb not null default '{}'
);

-- Membership lookups for the policies. They read members without RLS, so the
-- members policy can use them without recursing into itself.
create function private.is_member(p_canvas uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where canvas_id = p_canvas and user_id = (select auth.uid())
  );
$$;

create function private.can_edit(p_canvas uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where canvas_id = p_canvas and user_id = (select auth.uid()) and role in ('owner', 'editor')
  );
$$;

create function private.add_owner_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members (canvas_id, user_id, role, ink) values (new.id, new.owner_id, 'owner', 0);
  return new;
end;
$$;

create trigger canvases_add_owner after insert on public.canvases
  for each row execute function private.add_owner_member();

revoke all on function private.is_member(uuid), private.can_edit(uuid), private.add_owner_member() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid), private.can_edit(uuid) to authenticated;

alter table public.folders enable row level security;
alter table public.canvases enable row level security;
alter table public.members enable row level security;
alter table public.items enable row level security;
alter table public.preferences enable row level security;

revoke all on public.folders, public.canvases, public.members, public.items, public.preferences from anon;
revoke all on sequence public.item_version from anon;

create policy "own folders" on public.folders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own preferences" on public.preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "members read canvases" on public.canvases for select to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_member(id)));
create policy "anyone creates own canvases" on public.canvases for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owner deletes canvases" on public.canvases for delete to authenticated
  using (owner_id = (select auth.uid()));
revoke update on public.canvases from authenticated;

create policy "members read members" on public.members for select to authenticated
  using ((select private.is_member(canvas_id)));
create policy "member writes own placement" on public.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "member leaves" on public.members for delete to authenticated
  using (user_id = (select auth.uid()) and role <> 'owner');
revoke insert, update on public.members from authenticated;
grant update (folder_id, ord, last_opened, view) on public.members to authenticated;

create policy "members read items" on public.items for select to authenticated
  using ((select private.is_member(canvas_id)));
create policy "editors create items" on public.items for insert to authenticated
  with check ((select private.can_edit(canvas_id)));
create policy "editors update items" on public.items for update to authenticated
  using ((select private.can_edit(canvas_id))) with check ((select private.can_edit(canvas_id)));
revoke delete on public.items from authenticated;

grant usage on sequence public.item_version to authenticated;

-- ACCT-052. Runs as the caller, so the policies above decide who may write.
-- p_writes is an array of
--   {id, kind, op: 'create' | 'update' | 'delete' | 'restore', createKey?, groups: {name: {base, fields}}}
-- and the result holds, per write, {id, accepted: {group: version}, refused: [group], reason, row}.
-- 'deleted' is reserved in vers and writers for the deletion stamp.
create function public.save_items(p_canvas uuid, p_writer text, p_writes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  w jsonb;
  g text;
  gw jsonb;
  r public.items;
  stored boolean;
  stale boolean;
  v bigint;
  accepted jsonb;
  refused text[];
  reason text;
  violated text;
  results jsonb := '[]'::jsonb;
begin
  if coalesce(p_writer, '') = '' then
    raise exception 'save_items needs a writer id';
  end if;

  for w in select * from jsonb_array_elements(p_writes) loop
    accepted := '{}'::jsonb;
    refused := '{}';
    reason := null;
    r := null;
    begin
      if not private.can_edit(p_canvas) then
        raise insufficient_privilege;
      end if;

      select * into r from public.items where canvas_id = p_canvas and id = w->>'id' for update;
      stored := found;

      if w->>'op' = 'create' and not stored then
        v := nextval('public.item_version');
        r := row(
          p_canvas, w->>'id', w->>'kind', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, v,
          w->>'createKey', v, false, (select auth.uid())
        )::public.items;
        for g, gw in select key, value from jsonb_each(w->'groups') loop
          r.data := r.data || coalesce(gw->'fields', '{}'::jsonb);
          r.vers := r.vers || jsonb_build_object(g, v);
          r.writers := r.writers || jsonb_build_object(g, p_writer);
          accepted := accepted || jsonb_build_object(g, v);
        end loop;
        insert into public.items select r.*;

      elsif not stored then
        reason := 'missing';

      elsif w->>'op' = 'create' and r.create_key is distinct from w->>'createKey' then
        reason := 'id taken';

      elsif w->>'op' = 'delete' then
        if r.deleted then
          reason := 'deleted';
        else
          v := nextval('public.item_version');
          r.deleted := true;
          r.vers := r.vers || jsonb_build_object('deleted', v);
          r.writers := r.writers || jsonb_build_object('deleted', p_writer);
          accepted := jsonb_build_object('deleted', v);
        end if;

      elsif r.deleted and not (w->>'op' = 'restore' and r.writers->>'deleted' = p_writer) then
        reason := 'deleted';

      else
        if w->>'op' = 'restore' then
          v := nextval('public.item_version');
          r.deleted := false;
          r.vers := r.vers || jsonb_build_object('deleted', v);
          r.writers := r.writers || jsonb_build_object('deleted', p_writer);
          accepted := jsonb_build_object('deleted', v);
        end if;
        for g, gw in select key, value from jsonb_each(coalesce(w->'groups', '{}'::jsonb)) loop
          if w->>'op' = 'create' then
            -- A re-sent create applies a group only while no one has saved it since the insert.
            stale := coalesce((r.vers->>g)::bigint, r.create_ver) <> r.create_ver;
          else
            stale := (r.vers->>g)::bigint > coalesce((gw->>'base')::bigint, 0)
                     and r.writers->>g is distinct from p_writer;
          end if;
          if stale then
            refused := refused || g;
          else
            v := nextval('public.item_version');
            r.data := r.data || coalesce(gw->'fields', '{}'::jsonb);
            r.vers := r.vers || jsonb_build_object(g, v);
            r.writers := r.writers || jsonb_build_object(g, p_writer);
            accepted := accepted || jsonb_build_object(g, v);
          end if;
        end loop;
        if cardinality(refused) > 0 then
          reason := 'conflict';
        end if;
      end if;

      if stored and accepted <> '{}'::jsonb then
        r.ver := greatest(r.ver, (select max(value::bigint) from jsonb_each_text(accepted)));
        r.updated_by := (select auth.uid());
        update public.items
          set data = r.data, vers = r.vers, writers = r.writers, ver = r.ver,
              deleted = r.deleted, updated_by = r.updated_by
          where canvas_id = p_canvas and id = r.id;
      end if;
    exception
      when unique_violation then
        get stacked diagnostics violated = constraint_name;
        accepted := '{}'::jsonb;
        refused := '{}';
        reason := violated;
        select * into r from public.items where canvas_id = p_canvas and id = w->>'id';
      when check_violation or not_null_violation then
        accepted := '{}'::jsonb;
        refused := '{}';
        reason := 'invalid';
        r := null;
      when insufficient_privilege then
        accepted := '{}'::jsonb;
        refused := '{}';
        reason := 'forbidden';
        r := null;
    end;

    results := results || jsonb_build_array(jsonb_build_object(
      'id', w->>'id',
      'accepted', accepted,
      'refused', to_jsonb(refused),
      'reason', reason,
      'row', case when reason is null or r.id is null then null else jsonb_build_object(
        'id', r.id, 'kind', r.kind, 'data', r.data, 'vers', r.vers, 'writers', r.writers,
        'ver', r.ver, 'deleted', r.deleted
      ) end
    ));
  end loop;

  return results;
end;
$$;

revoke execute on function public.save_items(uuid, text, jsonb) from public, anon;
grant execute on function public.save_items(uuid, text, jsonb) to authenticated;
