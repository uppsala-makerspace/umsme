# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Monorepo Overview

UMSME (Uppsala MakerSpace MEmber administrative system) is a monorepo containing three Meteor applications that share a common codebase:

- **admin/** - Administrator dashboard (Meteor + React + MUI)
- **app/** - Member-facing PWA (Meteor + React + Tailwind CSS)
- **payment/** - Payment callback service (minimal Meteor, server-only)
- **common/** - Shared collections, schemas, and business logic

Each application has its own CLAUDE.md with specific guidance. See `admin/CLAUDE.md`, `app/CLAUDE.md`, and `payment/CLAUDE.md` for app-specific commands and patterns.

## Shared Code (common/)

All applications access shared code via symlinks (`imports/common -> ../../common/`).

**Collections** (`common/collections/`):
- members.js, users.js, memberships.js, payments.js
- liabilityDocuments.js, invites.js, pendingMembers.js
- messages.js, mails.js, templates.js
- pushSubs.js, unlocks.js, certificates.js

**Library** (`common/lib/`):
- `models.js` - Central data models and enums
- `schemas.js` - SimpleSchema definitions for Collection2
- `rules.js` - Business rules (membership pricing, duration calculations)
- `utils.js` - Shared utilities (memberStatus, date calculations)

Changes to common/ affect all applications. Test in all relevant apps after modifying shared code.

## Working Directory

When working on this monorepo:
- For admin work: operate within `admin/` and `common/`
- For app work: operate within `app/` and `common/`
- For payment work: operate within `payment/` and `common/`
- Run commands from within the respective application directory, not from the monorepo root

## Quick Reference

| Task | Admin | App | Payment |
|------|-------|-----|---------|
| Dev server | `npm run sigma` (port 3000) | `npm run dev` (port 3001) | `npm run dev` (port 3003) |
| Tests | `npm test` | `npm run test:e2e` | `npm test` |
| Build | `npm run build` | `npm run build` | `npm run build` |
| Component dev | `npm run storybook` (port 6007) | `npm run storybook` (port 6006) | N/A |

## Scripts

**scripts/fetch-slack-channels.js** - Updates Slack channel list for app
**scripts/mongodb/** - Database backup and restore utilities

## External Services

- **Swedbank** - Bank integration via separate umsme-bank proxy service
- **Swish** - Swedish mobile payments (app initiates, payment/ receives callbacks)
- **Door Lock API** - Custom integration for facility access
- **OAuth** - Google and Facebook login

## Manager events

Server-side dispatcher in `common/server/managerEvents/` posts operational
signals (a new payment, a renewal, a storage request) to subscribed
channels — Slack today, more transports later. Distinct from
`common/server/push.js` which delivers push notifications to members.

Call sites use:

```js
import { publishManagerEvent, ManagerEventType } from '/imports/common/server/managerEvents';
await publishManagerEvent(ManagerEventType.NEW_MEMBER_PAYMENT, {
  subject: 'New member payment',
  body: '*Alice* paid 700 kr — `memberBase`.',
});
```

Adding a new event type is three steps:
1. Add an entry to `ManagerEventType` in `common/server/managerEvents/index.js`.
2. Call `publishManagerEvent(...)` from the relevant server code.
3. List the type in the appropriate channel's `subscriptions` array under
   `private.managerEvents.channels` in the app's `settings.json`.

Settings live per-app because Meteor settings are per-app:
- `payment/settings.json` for payment-related events (where
  `processPayment` fires).
- `app/settings.json` for PWA-triggered events (e.g. box requests).
- `admin/settings.json` if admin-side events get wired later.

Dev tip: set `"webhookUrl": "console:dev"` on a channel to log the
formatted payload to stdout instead of POSTing to Slack.

## Att göra (routines and tasks)

Members' chores and one-off jobs (`plan/todo.md` has the decisions). A
*routine* is something that needs doing again and again; a *task* is one time
something is done, of a routine or on its own. A task of a routine inherits
every field it leaves empty (`resolveTask`), as an event does its activity.
Where one is shown follows its group: the workshop, area of interest or
course the group belongs to (`groupWorkshopIds`, as for activities), none
for a function group; there is no workshop field of its own. A routine may
have *choices* (rooms or free texts, `choices`): a task of it is for one or
more of them, and the lock on a task under way holds per choice. A routine
without choices has one implicit choice, the whole routine, and a task for
no choice holds every choice (`holds` and `statesOf` in `routines.js`): one
rule, one refusal (`busy`).

- Rules, pure and shared: `common/lib/todoRules.js` (steps, who may do what in
  `taskActions`/`routineActions`, what must be filled in to save and to
  publish, `whyNot`); form values in `common/lib/todoValues.js`.
- Server: `common/server/todo/`. Every function takes an *actor* from
  `actorFor` (`access.js`): the member, `isAdminish`, `active`, their groups
  and certificates. Every transition is a line in `TaskLog`. Those who
  manage a group (its active members and responsible, for an activity group
  also the steering group above it, and board/admin) publish, approve,
  confirm and close its routines and tasks.
- The app: methods `todo.*` in `app/server/methods/todo.js`, pages in
  `app/imports/pages/todo/`, and the cards on workshop, area-of-interest
  and group pages (`pages/areaCards`, with the events' and activities').
- Admin: `admin/server/methods/todo.js` and `admin/imports/ui/todo/`
  (Routines and Tasks under Operation). There the actor has `full`: board and
  admin may change a routine or task in any step and publish someone else's
  draft (`withFullAccess`). Admin offers the group's handlings only (publish,
  approve, confirm, return, close, archive…); taking and doing are the app's.
  The bare `admin` login has no member: it may act but not write a new one.
- Images through `imageStore` with signed URLs (`/api/todo/...`,
  `common/server/todo/images.js`).

## Developing against a copy of production

Local databases are often copies of production, full of real members, their
emails and their push subscriptions. Two settings keep dev from contacting them:

- `private.recipientWhitelist` (in each app's `settings.json`): when set,
  mail and push reach only these addresses, and an empty list reaches no one.
  Enforced in `common/server/recipientGuard.js` — `isEmailAllowed` for mail
  and `sendPushToSubscriptions` for every push. Production leaves the key out,
  which means everyone. The example settings ship with an empty list, so a
  fresh dev setup contacts no one until you add your own addresses. The older
  `private.emailWhitelist` is still honoured when the new key is absent, with
  its old meaning (empty means everyone).
- Local VAPID keys: dev uses its own `vapidPublicKey`/`vapidPrivateKey`, so
  push to subscriptions copied from production is rejected by the push
  services. Never put the production keys in a dev `settings.json`.

## Demo and test data

Each environment has its own ports and database, so they can all run at once:

| Environment | Admin | App | Payment | Database |
|-------------|-------|-----|---------|----------|
| Development | 3000 | 3001 | 3003 | `umsme` |
| Demo (`./scripts/demo.sh`) | 3100 | 3101 | 3103 | `umsme-demo` |
| E2e (`npm run test:e2e`) | 3200 | 3201 | – | `umsme-admin-e2e`, `umsme-e2e` |

The e2e servers of admin and the app build in `.meteor/local-e2e`
(`METEOR_LOCAL_DIR`), not `.meteor/local`, so a build or dev server of the
same app can run meanwhile without replacing the files the tests are served.

`./scripts/demo.sh` seeds the database `umsme-demo` and starts all three apps
against it. Admin's demo reads `admin/settings_demo.local.json` instead of
`settings_demo.json` when it exists: git ignores it (`settings*.local.json`),
so secrets such as a test calendar's service account go there, and the e2e
tests, which use `settings_demo.json`, are not affected. Seeding runs at startup when `SEED=demo` or `SEED=e2e` is set
(`runSeedFromEnv` in `common/server/seed/runFromEnv.js`, called by admin and
the app): the demo seeds in admin, the app's e2e tests in the app. The
scenarios are in `common/server/seed/scenarios/`, built from the blocks in
`common/server/seed/`, with the named logins in `scenarios/personas.js`.
Seeding empties the database first, so `assertSeedTarget` refuses any database
whose name does not end in `-demo` (or `-e2e`) and any settings whose
`private.recipientWhitelist` is not an empty list.

Keep the seed in step with the code: a new field, rule or collection needs a
counterpart in the building blocks and in the demo scenario, so that the demo
shows it and the data stays valid. Membership dates always come from payments
(`pay()` in `seed/members.js`), never set by hand.

## Git Commits

Do not include "Generated with Claude Code" or "Co-Authored-By" footers in commit messages.
