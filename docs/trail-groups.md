# Trail groups (handover)

Slack-style sidebar sections for trails. Status: **built** (branch `feat/trail-groups`; migration
`20261128000001_trail_groups.sql` pushed to the hosted project 2026-11-28). Share levels: not built.
**Internal for now** (2026-11-30): only platform admins get groups (`canGroupTrails`); everyone
else sees the plain trail list, and `POST /trail-groups` refuses them. Visual proposal with
sidebar mockups: https://claude.ai/artifact/4XqdF7qNLpiGMpz3agURjm (private to the founder).

## Decided

- **Groups are private to each person.** Nobody sees another person's groups or filing.
- **Placement is per (person, trail).** A trail sits in at most one of _your_ groups. Trails can
  already be shared with org members (`trail_shares`) and show in the recipient's sidebar, so the
  same trail can be in the owner's `Shared` group and in a teammate's `Kettle Ridge EA` group. Never
  put a group id on `trails`.
- **Groups are scoped to the org context** (`org_id`, null = Public) and show only in that context.
  A trail can only be placed in a group of its own context.
- **Groups are plain, renamable, deletable.** No built-in group, no naming convention. Names are
  stored lowercase, so they are unique whatever the case (2026-11-29).
- **A trail is in at most one of your groups.** No tags or multi-group filing (reconfirmed 2026-11-29).
- **Leaving an org keeps your groups there**, unseen until you rejoin (2026-11-29).

## Also decided (2026-11-28, from the mockups)

- **Recent** is not a group: it is the trails you haven't placed, newest first, with today's
  "show all" behaviour. It is always the last section, so it can't push groups off screen. Someone
  who never makes a group sees today's sidebar.
- **No seeded "starred".** With no groups yet, "New group…" suggests the name _starred_.
- **Group order** is yours. **Trails inside a group** are in your order too (changed 2026-11-29):
  a filed trail goes to the top of the group unless it was dropped at a specific spot in its rows.
  Keyboard and phone: "Move up in group" / "Move down in group" in the trail menu.
- **Drag and drop** (founder asked for it to be smart): drag a trail onto a group header or into a
  group's rows to file it; onto Recent to remove it from its group; drag group headers to reorder.
  A collapsed group springs open after a short hover; a clear drop line/target shows where it lands;
  Escape cancels. The menus ("Move to group", "Move up / Move down") stay as the keyboard, screen-reader
  and phone path, and drag uses the same actions.
- **Collapsed** state is stored on the group (follows you across devices); a collapsed header shows
  its count.
- **Deleting a group** never deletes trails; they return to Recent. No confirm step.
- **Trail menu** gains "Move to group" (your groups in this context, "New group…", "Remove from
  group"). **Group header menu:** Rename, Move up, Move down, Delete group.

## Data

New migration under `supabase/migrations/`, update `src/lib/supabase/types.ts`, pgTAP in
`supabase/tests/`.

```
trail_groups
  id          uuid pk default gen_random_uuid()
  user_id     uuid not null default auth.uid() references profiles on delete cascade
  org_id      uuid null references orgs on delete cascade      -- null = Public context
  name        text not null check (char_length(btrim(name)) between 1 and 80)  -- stored lowercase
  position    int  not null
  collapsed   bool not null default false
  created_at  timestamptz not null default now()
  unique nulls not distinct (user_id, org_id, name)

trail_placements
  user_id     uuid not null default auth.uid() references profiles on delete cascade
  trail_id    uuid not null references trails on delete cascade
  group_id    uuid not null references trail_groups on delete cascade
  position    int  not null                                    -- order in the group; filed = top (trigger)
  primary key (user_id, trail_id)                              -- one group per person per trail

reorder_trail_groups(org uuid, ids uuid[])  -- RPC: positions from array order; caller's groups only; idempotent
reorder_group_trails(grp uuid, ids uuid[])   -- RPC: trail_placements.position from array order; idempotent
```

RLS and integrity (the parts that are expensive to get wrong):

- Both tables owner-only (`user_id = auth.uid()`) for every operation.
- A placement may be written only when the caller can read the trail (reuse the existing
  "own or shared" check from `20261031000001_search_trail.sql`), owns the group, and
  `group.org_id IS NOT DISTINCT FROM trail.org_id`. A composite FK can't express that with a
  nullable `org_id`; use the insert/update policy or a trigger.
- When a share is revoked, delete the recipient's placement for that trail (trigger on
  `trail_shares` delete). Reads should still join through readable trails so a stale row can never
  leak a title.
- Cap groups per (user, context) at about 50.
- pgTAP: another user can't read, write or place into your groups; you can't place a trail you
  can't read; cross-context placement is refused; share revocation removes the placement; group
  delete returns trails to Recent.

## Related, separate feature: share levels

A trail can already be shared with any number of members of its org (`trail_shares`, one row per
recipient; Public-context trails can't be shared). Sharing stays within the org (decided
2026-11-28). Shares are read-only today. The plan is a share
level per recipient: **read-only** or **full**
(the recipient can add steps / work on the trail). That is a change to `trail_shares` (e.g. a
`role` of `read` | `edit`) and to the step-writing RLS, and ships on its own. It doesn't touch
groups: a person files a shared trail in their own groups the same way at either level, and
groups never show who else has the trail or how they filed it. Don't build it as part of this.

## Where it goes in the app

- `src/routes/(app)/+layout.server.ts` loads the sidebar trails (`listTrails`, `TRAIL_LIMIT`); load
  the context's groups and placements in the same round trip and split trails into sections there.
  Grouped trails are always shown in full; the limit / "show all" applies to Recent only.
- `src/routes/(app)/TrailList.svelte` / `Sidebar.svelte`: sections with collapsible headers and the
  group menu. `src/lib/components/search/TrailMenu.svelte`: "Move to group". Keep each `.svelte`
  under 300 lines (split a `TrailGroup.svelte`).
- Mutations through form actions or `+server.ts` with the user's session; no service-role key.
- Follow `docs/ui.md`: one-line rows, mono section labels, theme tokens only.

## Shipping

The layout queries these tables on every page, so the hosted migration must land before the web
deploy: hand the founder `! supabase db push --linked` (after a `--dry-run`) before merging to main.
Verify with `bun run check && bun run lint && bun run test`, `supabase test db`, then the real
sidebar as the member test login, light and dark, desktop and phone drawer.
