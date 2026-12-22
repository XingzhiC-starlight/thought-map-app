-- A guest's canvases move into an account that already exists (NEW-88).
--
-- A guest whose address is new needs none of this: Supabase turns that anonymous user into a permanent
-- one and the user id stays. When the address already has an account, the guest takes out a ticket
-- here, the browser signs in to that account, and the account hands in the ticket. The ticket's secret
-- proves that the browser signing in is the one that held the guest's session.

create table private.guest_tickets (
  guest_id    uuid primary key references auth.users(id) on delete cascade,
  secret_hash bytea not null,
  expires_at  timestamptz not null
);
alter table private.guest_tickets enable row level security;

create function private.is_guest(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_anonymous from auth.users where id = p_user), false);
$$;

-- Returns the secret. A new ticket replaces the guest's last one. It lasts 30 days, because a browser
-- that signed in but could not reach the server to hand it in has no other way back to the guest.
create function public.offer_guest_canvases() returns text
language plpgsql security definer set search_path = '' as $$
declare
  guest uuid := (select auth.uid());
  secret text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  if guest is null or not private.is_guest(guest) then
    raise exception 'only a guest can offer its canvases' using errcode = '42501';
  end if;
  insert into private.guest_tickets values (guest, sha256(secret::bytea), now() + interval '30 days')
    on conflict (guest_id) do update set secret_hash = excluded.secret_hash, expires_at = excluded.expires_at;
  return secret;
end;
$$;

-- Moves everything the ticket's guest owns to the caller and returns how many canvases moved. Handing
-- in a used, expired or unknown ticket moves nothing and returns 0, so a retry is safe.
create function public.claim_guest_canvases(p_secret text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  account uuid := (select auth.uid());
  guest uuid;
  moved integer;
begin
  if account is null or private.is_guest(account) then
    raise exception 'only an account can claim a guest''s canvases' using errcode = '42501';
  end if;
  delete from private.guest_tickets
    where secret_hash = sha256(p_secret::bytea) and expires_at > now()
    returning guest_id into guest;
  -- A guest that became an account of its own meanwhile keeps its canvases.
  if guest is null or not private.is_guest(guest) then
    return 0;
  end if;

  insert into public.folders (user_id, id, name, ord, created_at)
    select account, id, name, ord, created_at from public.folders where user_id = guest
    on conflict do nothing;
  -- The account may already be a member of a canvas the guest is in; the guest's row wins if it owns it.
  delete from public.members a using public.members g
    where a.user_id = account and g.user_id = guest and g.canvas_id = a.canvas_id and g.role = 'owner';
  update public.members g set user_id = account where g.user_id = guest
    and not exists (select 1 from public.members a where a.user_id = account and a.canvas_id = g.canvas_id);
  update public.canvases set owner_id = account where owner_id = guest;
  get diagnostics moved = row_count;
  update public.canvas_backups set owner_id = account where owner_id = guest;
  insert into public.preferences (user_id, data)
    select account, data from public.preferences where user_id = guest
    on conflict do nothing;
  delete from public.folders where user_id = guest;
  return moved;
end;
$$;

revoke all on function private.is_guest(uuid) from public, anon, authenticated;
revoke execute on function public.offer_guest_canvases(), public.claim_guest_canvases(text) from public, anon;
grant execute on function public.offer_guest_canvases(), public.claim_guest_canvases(text) to authenticated;
