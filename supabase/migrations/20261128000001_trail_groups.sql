-- Trail groups (docs/trail-groups.md): sidebar sections for trails, private to each person.
--   trail_groups: a person's groups in one context (org_id; null = Public), in their order.
--   trail_placements: which of your groups a trail sits in, one per (person, trail). Never a
--     column on trails: the same shared trail can be in the owner's group and a recipient's.
--   A trail goes only into a group of its own context, and only while you can read it: a
--   revoked share takes the recipient's placement with it. Unplaced trails are "Recent".

create table public.trail_groups (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
    org_id     uuid references public.orgs (id) on delete cascade,   -- null = Public context
    name       text not null check (char_length(btrim(name)) between 1 and 80),
    position   int  not null default 0,                                -- set by trigger on insert
    collapsed  boolean not null default false,
    created_at timestamptz not null default now(),
    unique nulls not distinct (user_id, org_id, name)
);

create table public.trail_placements (
    user_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
    trail_id uuid not null references public.trails (id) on delete cascade,
    group_id uuid not null references public.trail_groups (id) on delete cascade,
    primary key (user_id, trail_id)
);
create index trail_placements_group_idx on public.trail_placements (group_id);
create index trail_placements_trail_idx on public.trail_placements (trail_id);

-- A group's owner and context are fixed: only its name, order and collapsed state change.
revoke update on public.trail_groups from anon, authenticated;
grant update (name, position, collapsed) on public.trail_groups to authenticated;

-- ---------------------------------------------------------------------------
-- Integrity
-- ---------------------------------------------------------------------------

-- New groups go last in their context; at most 50 per (person, context).
create or replace function public.trail_groups_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    n int;
begin
    perform pg_advisory_xact_lock(
        hashtextextended(new.user_id::text || coalesce(new.org_id::text, 'public'), 0));
    select count(*), coalesce(max(g.position) + 1, 0) into n, new.position
      from public.trail_groups g
     where g.user_id = new.user_id and g.org_id is not distinct from new.org_id;
    if n >= 50 then
        raise exception 'at most 50 groups per context' using errcode = '23514';
    end if;
    new.name := btrim(new.name);
    return new;
end;
$$;

create trigger trail_groups_insert
    before insert on public.trail_groups
    for each row execute function public.trail_groups_insert();

create or replace function public.trail_groups_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.name := btrim(new.name);
    return new;
end;
$$;

create trigger trail_groups_update
    before update of name on public.trail_groups
    for each row execute function public.trail_groups_update();

-- The caller may file this trail in this group: they can read the trail, own the group, and
-- the group is in the trail's context. (A composite FK can't say this with a nullable org_id.)
create or replace function public.can_place_trail(p_trail_id uuid, p_group_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
    select public.can_read_trail(p_trail_id) and exists (
        select 1 from public.trail_groups g join public.trails t on t.id = p_trail_id
        where g.id = p_group_id and g.user_id = (select auth.uid())
          and g.org_id is not distinct from t.org_id
    );
$$;
revoke all on function public.can_place_trail(uuid, uuid) from public;
grant execute on function public.can_place_trail(uuid, uuid) to authenticated;

-- A revoked share takes the recipient's placement with it. security definer: the owner who
-- revokes can't see the recipient's rows.
create or replace function public.trail_shares_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.trail_placements p where p.user_id = old.user_id and p.trail_id = old.trail_id;
    return old;
end;
$$;
revoke all on function public.trail_shares_delete() from public;

create trigger trail_shares_delete
    after delete on public.trail_shares
    for each row execute function public.trail_shares_delete();

-- A trail moved to another context leaves groups of the old one (everyone's placements).
create or replace function public.trails_context_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.trail_placements p using public.trail_groups g
     where p.trail_id = new.id and g.id = p.group_id and g.org_id is distinct from new.org_id;
    return new;
end;
$$;
revoke all on function public.trails_context_change() from public;

create trigger trails_context_change
    after update of org_id on public.trails
    for each row when (old.org_id is distinct from new.org_id)
    execute function public.trails_context_change();

-- Leaving an org drops your groups there: groups exist only in contexts you have.
create or replace function public.org_members_delete_groups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.trail_groups g where g.user_id = old.user_id and g.org_id = old.org_id;
    return old;
end;
$$;
revoke all on function public.org_members_delete_groups() from public;

create trigger org_members_delete_groups
    after delete on public.org_members
    for each row execute function public.org_members_delete_groups();

-- ---------------------------------------------------------------------------
-- RLS: both tables are the owner's alone, for every operation.
-- ---------------------------------------------------------------------------
alter table public.trail_groups enable row level security;
alter table public.trail_placements enable row level security;

create policy "trail_groups: read own" on public.trail_groups
    for select to authenticated
    using (user_id = (select auth.uid()));

create policy "trail_groups: insert own in a context you have" on public.trail_groups
    for insert to authenticated
    with check (
        user_id = (select auth.uid())
        and (org_id is null or public.is_org_member(org_id))
    );

create policy "trail_groups: update own" on public.trail_groups
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

create policy "trail_groups: delete own" on public.trail_groups
    for delete to authenticated
    using (user_id = (select auth.uid()));

create policy "trail_placements: read own" on public.trail_placements
    for select to authenticated
    using (user_id = (select auth.uid()));

create policy "trail_placements: file a readable trail in your group" on public.trail_placements
    for insert to authenticated
    with check (user_id = (select auth.uid()) and public.can_place_trail(trail_id, group_id));

create policy "trail_placements: move within the same rules" on public.trail_placements
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()) and public.can_place_trail(trail_id, group_id));

create policy "trail_placements: delete own" on public.trail_placements
    for delete to authenticated
    using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Order: positions from the array's order for the caller's groups in one context. Groups left
-- out keep their relative order after the listed ones. Idempotent.
-- ---------------------------------------------------------------------------
create or replace function public.reorder_trail_groups(org uuid, ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
    with ranked as (
        select g.id,
               (row_number() over (order by u.ord nulls last, g.position, g.created_at) - 1)::int as pos
          from public.trail_groups g
          left join unnest(ids) with ordinality as u (id, ord) on u.id = g.id
         where g.user_id = (select auth.uid()) and g.org_id is not distinct from org
    )
    update public.trail_groups g set position = r.pos
      from ranked r
     where g.id = r.id and g.position <> r.pos;
$$;
revoke all on function public.reorder_trail_groups(uuid, uuid[]) from public;
grant execute on function public.reorder_trail_groups(uuid, uuid[]) to authenticated;
