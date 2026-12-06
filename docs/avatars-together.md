# Avatars together: friends' companions on your desktop

While you chat with a friend, their companion stands next to yours on the desktop. In a group chat, anyone can
start an **avatar show**: the others see it, can join, and everyone in it has all of the show's companions
lined up on their desktop. Every companion that isn't yours mirrors its owner: it follows their **automatic**
posture as it changes, or shows the posture they **pinned**.

It builds on the chat feature ([chat.md](chat.md), [chats-page.md](chats-page.md)) and runs on the hosted
Supabase project.

![Amy's desktop during a group show: Cleo (pinned, sleeping), Ben (auto, studying), Amy](avatars/show-desktop-amy.png)

## Contents

1. [What you can do](#1-what-you-can-do)
2. [How it works](#2-how-it-works)
3. [Database](#3-database)
4. [Backend](#4-backend)
5. [The app](#5-the-app)
6. [Test cases](#6-test-cases)
7. [Automated tests](#7-automated-tests)
8. [Running it](#8-running-it)
9. [Notes and limits](#9-notes-and-limits)
10. [Files added and changed](#10-files-added-and-changed)

---

## 1. What you can do

**Chatting with a friend**

- Open your direct chat with a friend (Chats → the friend, or **💬 Chat** in the friend list). Their companion
  appears **beside yours**, on its left. Leave the chat (open another chat, or go to Friends) and it goes again.
- It shows what **their** companion is doing on their computer. A nameplate above it says whose it is, and
  whether it is **Auto** (their companion picks its own posture) or **Pinned** (they chose one):
  - **Auto:** when their companion moves on by itself (waving → studying → a break → …, or asleep at night),
    the copy on your desktop does the same within a second or two.
  - **Pinned:** it stays in the posture they picked (e.g. 🎮 Gaming) until they change it.
- If their app stops (they quit or log out), their companion falls asleep and the nameplate says **Offline**.

| Ben pinned Gaming | Ben on Automatic: his companion moved on to Studying, and Amy's copy followed |
|---|---|
| ![Direct chat, pinned](avatars/direct-pinned.png) | ![Direct chat, automatic](avatars/direct-follows-auto.png) |

**Group avatar shows**

- In a group chat, **🎭 Show avatars together** (top right) starts the group's avatar show. A **pop-up** opens
  with the line-up, and the chat gets the note "Amy started an avatar show. Join it to bring your companion
  along."
- Everyone else in the group sees it straight away:
  - a banner above the messages ("Amy started an avatar show · 1 companion so far") with **Join**;
  - the header button turns into **🎭 Join avatar show**;
  - a **🎭 N** marker on the group in the chat list.
- **Join** adds your companion to the show and opens the pop-up. Everyone in the show gets the others'
  companions next to theirs on the desktop.
- **Order:** whoever started the show stands **furthest right**; each newcomer joins **on the left**. The order
  is the same on every member's desktop, with each person's own companion in its place. If the row would run
  off the screen, your friend steps aside, and goes back to its spot when the show is over for you.
- Each companion in the show mirrors its owner, Auto or Pinned, exactly like in a direct chat.
- **Leave** (banner or pop-up) takes your companion out. You're in **one show at a time**: starting or joining
  another takes you out of the previous one. **Logging out or quitting** the app takes you out, and so does
  **leaving the group**. The show **ends when its last member leaves**.
- While you're in a show, it takes the place of a direct chat's companion.

| Ben's chat: banner with Join, 🎭 in the list, the note | The pop-up after Ben joined: Amy (started it) on the right, Ben on the left |
|---|---|
| ![Banner](avatars/show-banner.png) | ![Pop-up](avatars/show-lineup-dialog.png) |

| Amy's desktop with three in the show | Ben's desktop: same order, Ben in his place |
|---|---|
| ![Amy's desktop](avatars/show-desktop-amy.png) | ![Ben's desktop](avatars/show-desktop-ben.png) |

---

## 2. How it works

```
 Ben's app                                   Backend                                   Amy's app
┌─────────────────────────┐  PUT /profiles/me  ┌──────────────────────────────┐  SSE "companion"   ┌───────────────────────┐
│ main process: automatic │ ─────────────────▶ │ ProfileService               │ ─────────────────▶ │ ChatProvider (state)  │
│ posture (waving, …)     │  {characterId,     │  saves posture + auto,       │  (friends and      │        │              │
│ main window reports it  │   posture, auto}   │  tells friends & group mates │   group members)   │ useDesktopStage:      │
└─────────────────────────┘                    │                              │                    │ who stands where      │
                                               │ AvatarShowService            │  SSE "avatar-show" │        │ IPC stage:set │
 Any member: POST …/avatar-show (start)        │  start / join / leave,       │ ─────────────────▶ │        ▼              │
             POST …/avatar-show/join           │  one show per person,        │  (the chat's       │ main process: one     │
             DELETE …/avatar-show/me           │  offline → out of the show   │   members)         │ window per companion, │
                                               └──────────────────────────────┘                    │ lined up beside yours │
                                                                                                    └───────────────────────┘
```

1. **Your companion's state.** Each app already decides its companion's posture (Automatic, or the one you
   pinned). The main window now reports it with the character, `PUT /api/profiles/me {characterId, posture,
   autoPosture}`, a moment after it changes. The backend saves it on `profiles` and, if it changed, sends a
   `companion` event to everyone allowed to see your status (friends and fellow group members).
2. **Who stands on your desktop.** The main window works it out from the chats it has
   ([`shared/avatarStage.ts`](../frontend/src/shared/avatarStage.ts), `desktopStage`): the show you're in, else
   the friend of the open direct chat, else nobody. The list runs right to left (index 0 furthest right).
   Members whose app stopped (offline) are left out of a show; a direct chat's friend shows asleep.
3. **Windows.** The main window sends that list to the Electron main process (`stage:set`). The main process
   gives every other companion a small transparent window of its own (`#guest`), the same size as your friend,
   and lines them up on one row with yours (`layoutLineup`). The windows follow your friend when you drag it,
   hide when it hides (fullscreen apps, "Show friend on desktop" off), and close when you log out.
4. **Live.** `companion`, `presence` and `avatar-show` events update the chats in place; the stage is worked out
   again, and the main process only sends each guest window its new state.

---

## 3. Database

Migration: [`supabase/migrations/20261021000000_avatar_shows.sql`](../supabase/migrations/20261021000000_avatar_shows.sql),
**applied to the hosted Supabase project** on 21 October 2026 (over the backend's connection, in one
transaction). It only adds things and can be run again safely.

**`profiles`** gets two columns. Existing rows got the defaults (checked: all 5 profiles).

| Column | Type | Notes |
|---|---|---|
| `companion_posture` | text, default `'waving'` | `waving`, `studying`, `sleeping`, `gaming` or `away` |
| `companion_auto` | boolean, default `true` | true: Automatic; false: pinned |

**`avatar_shows`**: a group chat's running show. Deleted when it ends.

| Column | Notes |
|---|---|
| `id` | uuid, primary key |
| `conversation_id` | **unique**: one show per chat; deleting the chat (group) deletes it |
| `started_by` | who started it (`on delete set null`) |
| `started_at` | |

**`avatar_show_members`**: who is in it. Primary key `(show_id, user_id)`.

| Column | Notes |
|---|---|
| `show_id`, `conversation_id` | foreign key to `avatar_shows (id, conversation_id)`, so a member is always in the show's own chat |
| `user_id` | foreign key `(conversation_id, user_id)` → `conversation_members`, **on delete cascade**: leaving the group (and so its chat) takes you out of its show |
| `joined_at` | **orders the line-up** (first on the right) |

- A **unique index on `user_id`** keeps everyone in one show at a time.
- A trigger, `avatar_show_members_end_empty`, deletes a show once its last member is gone, however they left.
- Like the chat tables: RLS on with no policies, no grants to `anon` / `authenticated`. Asking Supabase's public
  API for either table returns `42501` (checked).

---

## 4. Backend

| Method | Path | Body | Answer |
|---|---|---|---|
| PUT | `/api/profiles/me` | `{characterId?, posture?, autoPosture?}` (posture and autoPosture together) | your profile, now with `companion` |
| POST | `/api/conversations/{id}/avatar-show` | | starts the group chat's show with you in it, or joins the running one |
| POST | `/api/conversations/{id}/avatar-show/join` | | joins the running show (404 "That avatar show has ended…" if none) |
| DELETE | `/api/conversations/{id}/avatar-show/me` | | leaves; 200 with the show, or 204 once it ended |

- Friends, group members, a direct chat's `partner` and show members now carry
  `companion: {posture, autoPosture}`. It is `null` where you may not see someone's status: a request you sent,
  or someone who is no longer a friend.
- Every chat in `GET /api/conversations` carries its `avatarShow` (members in join order, each with
  `characterId`, `presence` and `companion`), or null.
- Live events: `companion` `{userId, characterId, companion}` to friends and group members, only when something
  changed; `avatar-show` `{conversationId, show | null}` to the chat's members.

| Rule | Where |
|---|---|
| Only members of a group chat can start, join or leave its show; to anyone else it doesn't exist (404) | `AvatarShowService` → `ConversationService.requireMembership` |
| No shows in direct chats (400) | `AvatarShowService.startShow` |
| Two members starting at once end up in one show; joining twice changes nothing | `insert … on conflict do nothing` (`AvatarShowRepository`, `AvatarShowMemberRepository`) |
| One show per person: starting or joining another leaves the previous one | `AvatarShowService.leaveOtherShows` + unique index |
| Logging out or quitting (reported offline) takes you out | `PresenceService` publishes `UserWentOffline` → `AvatarShowService.onUserWentOffline` |
| Leaving the group takes you out; the last one out ends it | database: cascade + trigger |
| Posture is one of five; character must be known; posture and auto go together | `ProfileService.updateCompanion` |

`AvatarShowMapper` builds the show responses (one query each for shows, members and starters) and is shared by
`ConversationService` (chat list) and `AvatarShowService` (answers and events).

---

## 5. The app

| Part | File |
|---|---|
| Who stands where, layout, live-event patches, validation | [`shared/avatarStage.ts`](../frontend/src/shared/avatarStage.ts) |
| Reports your companion (character, posture, auto) | [`App.tsx`](../frontend/src/renderer/App.tsx) → `updateMyCompanion` |
| Hands the stage to the desktop app | [`useDesktopStage.ts`](../frontend/src/renderer/features/pets/useDesktopStage.ts) |
| A friend's companion window, with its nameplate | [`DesktopGuest.tsx`](../frontend/src/renderer/features/pets/DesktopGuest.tsx) (`#guest`) |
| Guest windows, line-up, following your friend | [`main/main.ts`](../frontend/src/main/main.ts) ("Companions together") |
| Show button, banner with Join, pop-up with the line-up | [`AvatarShow.tsx`](../frontend/src/renderer/features/chat/AvatarShow.tsx), used in `ChatView.tsx` |
| `avatar-show`, `companion` and `presence` events in chats | [`chat.tsx`](../frontend/src/renderer/features/chat/chat.tsx) (and `companion` in `social.tsx`) |
| 🎭 marker in the chat list | [`ChatList.tsx`](../frontend/src/renderer/features/chat/ChatList.tsx) |

The main process only accepts a stage from the main window, and checks it (`isDesktopStage`): known kind and
characters, valid postures, you in it exactly once, at most 8 companions. A big show shows you and the 7 who
joined first.

---

## 6. Test cases

Run on 21 October 2026 against the **hosted** Supabase: **Amy** (`friend_amy`) and **Ben** (`friend_ben`) each
in their own copy of the app (Amy's friend on the main screen, Ben's on the upper monitor), **Cleo**
(`friend_cleo`) through the API. The pictures of desktops are the app's own windows laid out where they stood
(captured from the windows, not the screen).

| ID | What | Steps | Expected | Result |
|---|---|---|---|---|
| TC-01 | Direct chat: friend beside you, pinned | Ben: Animation → **Gaming**. Amy: Chats → **Ben** | Ben's Clover appears left of Amy's Lovie, gaming, nameplate "Ben · Pinned" | ✅ Pass |
| TC-02 | Switch to Automatic | Ben: Animation → **Automatic** | Amy's copy changes to Ben's current automatic posture (Waving), nameplate "Auto" | ✅ Pass |
| TC-03 | Auto follows along | Ben's automatic posture moves on by itself (settle-down time set to 0:05) | Within a second Amy's copy is Studying, still "Auto"; nobody touched Amy's app | ✅ Pass |
| TC-04 | Leaving the chat | Amy: go to **Friends** | Ben's companion leaves Amy's desktop | ✅ Pass |
| TC-05 | Start a show | Amy: group "Avatar party" → **🎭 Show avatars together** | Pop-up "Companions together" with Amy (You, Started it); header "🎭 Avatar show · 1"; note in the chat | ✅ Pass |
| TC-06 | Others see it, Join | Ben opens "Avatar party" → **Join** on the banner | Before: banner "Amy started an avatar show · 1 companion so far", 🎭 1 in the list, the note. After: pop-up with Amy on the right, You on the left; Amy and Ben each see the other's companion | ✅ Pass |
| TC-07 | Order on every desktop | Cleo joins (API) | Both desktops, left to right: Cleo, Ben, Amy. Ben's friend stepped left on his monitor to make room for Amy on its right | ✅ Pass |
| TC-08 | Show mirrors owners | Cleo pins **Gaming** (API) | Her companion games on Amy's and Ben's desktops, "Pinned" | ✅ Pass |
| TC-09 | Leave | Ben: pop-up → **Leave the show** | Ben's guest windows close and his friend goes back to its spot; Amy's line-up closes up (Cleo, Amy); Ben's banner offers Join again | ✅ Pass |
| TC-10 | Log out takes you out | Amy: **Log out** | Amy's companions all leave her desktop; Ben's banner: "1 companion so far" | ✅ Pass |
| TC-11 | Last one out ends it | Cleo leaves (API) | Banner and 🎭 marker gone; button back to "🎭 Show avatars together" | ✅ Pass |

| TC-05: Amy starts the show | TC-08/09: after Ben left, Cleo pinned Gaming |
|---|---|
| ![Show started](avatars/show-started.png) | ![After Ben left](avatars/show-after-leave.png) |

**Worth trying yourself:** quit the app while in a show (the others lose your companion); start a show in a
second group (you leave the first); leave the group while in its show; drag your friend during a show (the
others follow it); turn off "Show friend on desktop" (the guests hide too).

---

## 7. Automated tests

| Suite | Command | Result |
|---|---|---|
| Backend: whole API on a throwaway Postgres with the real migrations | `cd backend && ./mvnw test` | **82 / 82** (12 new: `CompanionIntegrationTest` 5, `AvatarShowIntegrationTest` 7) |
| App unit tests | `cd frontend && npm test` | **64 / 64** (17 new: `tests/avatarStage.test.ts`) |
| End to end on the **hosted** Supabase, Amy / Ben / Cleo | `cd frontend && npm run test:e2e` | **38 / 38** (9 new: `tests/e2e/avatars.e2e.ts`; chat 11, friends & groups 18 still pass) |
| Typecheck | `cd frontend && npm run typecheck` | clean |

New backend tests: a new companion waves automatically; friends, group members and a direct chat's partner see
posture and Auto/Pinned; a sent request doesn't reveal it; changes reach friends and group members live but not
strangers, and repeating the same report sends nothing; unknown postures and half updates are refused. Shows:
starting tells the group (event + note) but no outsider; line-up in join order; "start" while running joins
it, with one note; members mirror their companion; leave, and the last one out ends it (event with `null`);
one show at a time; leaving the group and going offline take you out, and the last member leaving the group
leaves no show behind; outsiders get 404, direct chats 400.

New unit tests (`desktopStage`, `layoutLineup`, event patches, `isDesktopStage`): direct chat line-up, offline
friend asleep, nobody without a chat, group order with you in your place, offline members left out, show
before direct chat, cap of 8 including you; layout to the left, stepping aside at the right edge, dragging,
second monitor; companion and status patches, hidden companions stay hidden; stage validation.

The e2e run creates a throwaway group and deletes it; companions are reset to waving / automatic afterwards
(checked on the hosted database: no shows, no show members, no test groups left).

---

## 8. Running it

The migration is already applied to the hosted project. For another Supabase project, run
`supabase/migrations/20261021000000_avatar_shows.sql` in SQL Editor (whole file, nothing highlighted), then:

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'avatar_show%';  -- 2
```

**The backend must be the new build:** it reads the new `profiles` columns, and an older build answers the new
endpoints with 404. Run it and two copies of the app as in [chats-page.md §7](chats-page.md#7-testing-with-two-users-on-one-computer):

```sh
cd backend && ./mvnw spring-boot:run
docker compose -f docker-compose.dev.yml up -d     # from the project root
cd frontend && npm run start                        # log in as friend_amy
cd frontend && npm run start:second                 # log in as friend_ben
```

On one screen both friends start in the same corner. Drag one of them away (or to another monitor) so the two
line-ups don't overlap.

---

## 9. Notes and limits

- **nginx on this computer (dev only).** `docker-compose.dev.yml` points nginx at `host.docker.internal`, which
  resolves to an IPv4 and an IPv6 address. This computer has no IPv6, so nginx sometimes tries the IPv6 one,
  fails, and marks the backend down for 10 s; requests in that window get 503 "The server is starting or
  unavailable". It made the first e2e run fail. For the test runs nginx was started with the IPv4 gateway
  (`BACKEND_UPSTREAM=192.168.65.254:8080`) instead. Not changed in the repository; worth fixing in the dev
  compose file (e.g. an IPv4-only upstream).
- **One backend instance**, as before: live events are in the backend's memory.
- **A crashed app stays in its show** until it reports offline. Others stop showing it after 3 minutes
  (stale = offline), and it rejoins the line-up when the app comes back.
- Companions in a show start in their owner's posture. The bubble shows their name and Auto/Pinned, not their
  countdown.
- Clicking a friend's companion does nothing (double-click opens the app). It doesn't take the keyboard focus.

---

## 10. Files added and changed

**Database**: `supabase/migrations/20261021000000_avatar_shows.sql` (new).

**Backend** (`backend/src/main/java/com/desktopfriends/backend/`)

- New: `entity/AvatarShow`, `AvatarShowMember`, `AvatarShowMemberId`; `repository/AvatarShowRepository`,
  `AvatarShowMemberRepository`; `mapper/AvatarShowMapper`; `service/AvatarShowService`;
  `controller/AvatarShowController`; `event/UserWentOffline`; DTOs `CompanionResponse`,
  `CompanionChangeResponse`, `AvatarShowResponse`, `AvatarShowMemberResponse`, `AvatarShowChangeResponse`.
- Changed: `Profile` (companion columns), `ProfileService` / `ProfileController` / `UpdateProfileRequest`
  (posture + auto, `companion` event), `PresenceService` (`toCompanion`, offline event), `ConversationService`
  (`avatarShow` per chat), `FriendshipService`, `GroupService`, `SocialEvent` (`companion`, `avatar-show`),
  `CharacterCatalog` (postures), `FriendProfileResponse`, `GroupMemberResponse`, `ProfileResponse`,
  `ConversationResponse`.
- Tests: `CompanionIntegrationTest`, `AvatarShowIntegrationTest`.

**App** (`frontend/src/`)

- New: `shared/avatarStage.ts`; `renderer/features/pets/DesktopGuest.tsx`, `useDesktopStage.ts`;
  `renderer/features/chat/AvatarShow.tsx`.
- Changed: `main/main.ts` (guest windows, line-up), `preload/preload.ts` + `renderer/env.d.ts` (`stage`,
  `guest`), `renderer/main.tsx` (`#guest`), `App.tsx` (reports the companion, drives the stage),
  `features/chat/chat.tsx`, `ChatView.tsx`, `ChatList.tsx`, `features/social/social.tsx`, `services/chat.ts`,
  `shared/types.ts`, `styles.css`.
- Tests: `tests/avatarStage.test.ts`, `tests/e2e/avatars.e2e.ts`; `tests/chat.test.ts` fixture updated.

**Docs**: this file and `docs/avatars/` (screenshots).
