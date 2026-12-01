-- Trail groups, follow-ups to 20261128000001 (docs/trail-groups.md):
--   Leaving an org keeps your groups there (unseen until you rejoin); removing someone by
--     mistake no longer costs them their filing.
--   Group names are stored lowercase, so names are unique regardless of case.
--   Trails inside a group have your order: newly filed ones go to the top; reorder_group_trails
--     sets the rest.

drop trigger org_members_delete_groups on public.org_members;
drop function public.org_members_delete_groups();

-- ---------------------------------------------------------------------------
-- Lowercase names
-- ---------------------------------------------------------------------------
update public.trail_groups set name = lower(name) where name <> lower(name);
alter table public.trail_groups add constraint trail_groups_name_lower check (name = lower(name));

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
    new.name := lower(btrim(new.name));
    return new;
end;
$$;

create or replace function public.trail_groups_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.name := lower(btrim(new.name));
    return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Order inside a group
-- ---------------------------------------------------------------------------
alter table public.trail_placements add column position int not null default 0;

-- Filed into a group (or moved to another): first in it. Refiling into the same group keeps
-- its place.
create or replace function public.trail_placements_file()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if tg_op = 'INSERT' or new.group_id is distinct from old.group_id then
        select coalesce(min(p.position) - 1, 0) into new.position
          from public.trail_placements p
         where p.user_id = new.user_id and p.group_id = new.group_id;
    end if;
    return new;
end;
$$;

create trigger trail_placements_file
    before insert or update of group_id on public.trail_placements
    for each row execute function public.trail_placements_file();

-- Positions from the array's order for the caller's trails in one of their groups. Trails left
-- out keep their relative order after the listed ones. Idempotent.
create or replace function public.reorder_group_trails(grp uuid, ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
    with ranked as (
        select p.trail_id,
               (row_number() over (order by u.ord nulls last, p.position, p.trail_id) - 1)::int as pos
          from public.trail_placements p
          left join unnest(ids) with ordinality as u (id, ord) on u.id = p.trail_id
         where p.user_id = (select auth.uid()) and p.group_id = grp
    )
    update public.trail_placements p set position = r.pos
      from ranked r
     where p.user_id = (select auth.uid()) and p.trail_id = r.trail_id and p.position <> r.pos;
$$;
revoke all on function public.reorder_group_trails(uuid, uuid[]) from public;
grant execute on function public.reorder_group_trails(uuid, uuid[]) to authenticated;
