-- pgTAP: trail_groups, trail_placements RLS; placement rules; share revocation; order. Everything rolls back.
begin;
select plan(40);

insert into auth.users (id, email, email_confirmed_at) values
    ('00000000-0000-0000-0000-00000000000c', 'owner@acme.test',    now()),
    ('00000000-0000-0000-0000-00000000000d', 'peer@acme.test',     now()),
    ('00000000-0000-0000-0000-00000000000e', 'nobody@public.test', now());
insert into public.orgs (id, slug, name) values
    ('10000000-0000-0000-0000-000000000001', 'acme',  'Acme'),
    ('10000000-0000-0000-0000-000000000002', 'other', 'Other');
insert into public.org_members (org_id, user_id, role) values
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'member'),
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d', 'member'),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000d', 'member');
insert into public.trails (id, org_id, user_id, title) values
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Shared acme trail'),
    ('20000000-0000-0000-0000-000000000002', null,                                   '00000000-0000-0000-0000-00000000000c', 'Public trail'),
    ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Private acme trail'),
    ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Second acme trail');
insert into public.trail_shares (trail_id, user_id) values
    ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
    select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
    set local role authenticated;
$$;

-- ---------------------------------------------------------------- owner's groups
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select lives_ok($$ insert into public.trail_groups (id, org_id, name) values
    ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '  Kettle Ridge  '),
    ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Starred'),
    ('30000000-0000-0000-0000-000000000003', null, 'Public reading') $$,
    'owner makes groups in an org context and in Public');
select results_eq($$ select name, position from public.trail_groups
                     where org_id = '10000000-0000-0000-0000-000000000001' order by position $$,
    $$ values ('kettle ridge', 0), ('starred', 1) $$, 'names are trimmed and lowercased; new groups go last');
select throws_ok($$ insert into public.trail_groups (org_id, name) values ('10000000-0000-0000-0000-000000000001', 'STARRED') $$,
    '23505', null, 'group names are unique per context, whatever the case');
select lives_ok($$ update public.trail_groups set name = 'Kettle Ridge EA' where id = '30000000-0000-0000-0000-000000000001' $$,
    'owner renames a group');
select is((select name from public.trail_groups where id = '30000000-0000-0000-0000-000000000001'), 'kettle ridge ea',
    'a renamed group is stored lowercase');
select lives_ok($$ insert into public.trail_groups (org_id, name) values (null, 'Starred') $$,
    'the same name is fine in another context');
select throws_ok($$ insert into public.trail_groups (org_id, name) values (null, '   ') $$,
    '23514', null, 'a group needs a name');
select throws_ok($$ insert into public.trail_groups (org_id, name) values ('10000000-0000-0000-0000-000000000002', 'x') $$,
    '42501', null, 'no group in an org you are not in');
select throws_ok($$ insert into public.trail_groups (user_id, org_id, name) values ('00000000-0000-0000-0000-00000000000d', null, 'x') $$,
    '42501', null, 'no group on behalf of another user');
select throws_ok($$ update public.trail_groups set org_id = null where id = '30000000-0000-0000-0000-000000000001' $$,
    '42501', null, 'a group''s context is fixed');

select lives_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
    ('20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001') $$,
    'owner files trails in a group of their context');
select throws_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002') $$,
    '42501', null, 'a Public trail cannot go in an org group');
select throws_ok($$ update public.trail_placements set group_id = '30000000-0000-0000-0000-000000000003'
                    where trail_id = '20000000-0000-0000-0000-000000000003' $$,
    '42501', null, 'an org trail cannot move to a Public group');
select throws_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002') $$,
    '23505', null, 'a trail sits in at most one of your groups');
select lives_ok($$ update public.trail_placements set group_id = '30000000-0000-0000-0000-000000000002'
                   where trail_id = '20000000-0000-0000-0000-000000000003' $$,
    'owner moves a trail to another group of the same context');
select lives_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000002') $$,
    'owner files a second trail in starred');
select results_eq($$ select trail_id from public.trail_placements
                     where group_id = '30000000-0000-0000-0000-000000000002' order by position $$,
    $$ values ('20000000-0000-0000-0000-000000000004'::uuid), ('20000000-0000-0000-0000-000000000003'::uuid) $$,
    'a newly filed trail goes to the top of its group');
select lives_ok($$ select public.reorder_group_trails('30000000-0000-0000-0000-000000000002',
    array['20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004']::uuid[]) $$,
    'owner orders the trails in a group');
select lives_ok($$ select public.reorder_group_trails('30000000-0000-0000-0000-000000000002',
    array['20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004']::uuid[]) $$,
    'ordering twice is harmless');
select results_eq($$ select trail_id, position from public.trail_placements
                     where group_id = '30000000-0000-0000-0000-000000000002' order by position $$,
    $$ values ('20000000-0000-0000-0000-000000000003'::uuid, 0), ('20000000-0000-0000-0000-000000000004'::uuid, 1) $$,
    'positions follow the array');
select lives_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000002')
    on conflict (user_id, trail_id) do update set group_id = excluded.group_id $$,
    'refiling into the same group');
select is((select position from public.trail_placements where trail_id = '20000000-0000-0000-0000-000000000004'), 1,
    'refiling into the same group keeps its place');
delete from public.trail_placements where trail_id = '20000000-0000-0000-0000-000000000004';

select lives_ok($$ select public.reorder_trail_groups('10000000-0000-0000-0000-000000000001',
    array['30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001']::uuid[]) $$,
    'owner reorders their groups');
select lives_ok($$ select public.reorder_trail_groups('10000000-0000-0000-0000-000000000001',
    array['30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001']::uuid[]) $$,
    'reordering twice is harmless');
select results_eq($$ select name, position from public.trail_groups
                     where org_id = '10000000-0000-0000-0000-000000000001' order by position $$,
    $$ values ('starred', 0), ('kettle ridge ea', 1) $$, 'positions follow the array');

-- ---------------------------------------------------------------- the recipient's own filing
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from public.trail_groups), 0, 'another user reads none of your groups');
select is((select count(*)::int from public.trail_placements), 0, 'another user reads none of your placements');
update public.trail_groups set name = 'mine' where id = '30000000-0000-0000-0000-000000000001';
delete from public.trail_groups where id = '30000000-0000-0000-0000-000000000002';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select results_eq($$ select name from public.trail_groups where org_id is not null order by position $$,
    $$ values ('starred'), ('kettle ridge ea') $$, 'another user cannot rename or delete your groups');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select throws_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001') $$,
    '42501', null, 'another user cannot place into your group');
select lives_ok($$ select public.reorder_trail_groups('10000000-0000-0000-0000-000000000001',
    array['30000000-0000-0000-0000-000000000001']::uuid[]) $$, 'reorder runs for anyone');
insert into public.trail_groups (id, org_id, name) values
    ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Kettle Ridge EA');
select lives_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004') $$,
    'a recipient files a shared trail in their own group');
select throws_ok($$ insert into public.trail_placements (trail_id, group_id) values
    ('20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004') $$,
    '42501', null, 'you cannot place a trail you cannot read');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select results_eq($$ select name, position from public.trail_groups
                     where org_id = '10000000-0000-0000-0000-000000000001' order by position $$,
    $$ values ('starred', 0), ('kettle ridge ea', 1) $$, 'another user''s reorder leaves your order alone');

-- ---------------------------------------------------------------- revoking a share, deleting a group
delete from public.trail_shares where trail_id = '20000000-0000-0000-0000-000000000001';
reset role;
select is((select count(*)::int from public.trail_placements
           where user_id = '00000000-0000-0000-0000-00000000000d'), 0,
    'revoking a share removes the recipient''s placement');
select is((select count(*)::int from public.trail_placements
           where user_id = '00000000-0000-0000-0000-00000000000c'), 2,
    'revoking a share leaves the owner''s placement');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
delete from public.trail_groups where id = '30000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.trails), 4, 'deleting a group deletes no trails');
select results_eq($$ select trail_id from public.trail_placements $$,
    $$ values ('20000000-0000-0000-0000-000000000003'::uuid) $$,
    'deleting a group returns its trails to Recent');

-- ---------------------------------------------------------------- cap, leaving an org
select lives_ok($$ insert into public.trail_groups (org_id, name)
                   select null, 'g' || i from generate_series(1, 48) i $$, 'fifty groups in a context');
select throws_ok($$ insert into public.trail_groups (org_id, name) values (null, 'one too many') $$,
    '23514', null, 'no more than fifty');
reset role;
delete from public.org_members
 where org_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000d';
select is((select count(*)::int from public.trail_groups where user_id = '00000000-0000-0000-0000-00000000000d'), 1,
    'leaving an org keeps your groups there');

select * from finish();
rollback;
