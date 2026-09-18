# Lunch Stars

Lunch Stars is a cheerful, picture-first lunchtime behavior tracker for early elementary classrooms. Teachers can select one or more classrooms, award one star to each, and undo mistakes. The read-only kid board updates automatically and shows today and this week without collecting any student information.

## What is included

- Six starter classroom avatars stored as small D1 blobs, with room for up to twelve active classrooms in each lunch group
- One shared app password protecting the kid board, teacher tools, and data APIs with a signed session cookie
- Multi-class star awards and one-tap batch undo
- Event history stored in Cloudflare D1
- Chicago-time daily and weekly leaderboard totals
- Three independent lunch groups—Kindergarten, 1st Grade, and 2nd Grade—with separate teacher-scoring and kid-board selectors
- Three protected lunch groups; switching the teacher group scopes scoring and classroom setup without moving the kid board, and existing classrooms begin in Kindergarten
- Compact classroom creation, removal, inline label editing, and direct avatar replacement in the teacher corner
- Guarded controls to reset today or clear every recorded star and return Beary to Baby; normal daily totals roll over automatically at midnight Central Time
- A teacher-triggered End Lunch finale that briefly builds suspense, then celebrates every classroom tied for the day’s most stars
- Full-screen child display that picks up phone awards in about 0–1.5 seconds while projected
- A projector-first stage with tall mascot leaderboard lanes and compact child-facing controls
- Vertical classroom lanes that glide sideways into their new order after an award
- One large, countable star for every classroom point, dropping down its lane with a bounce and confetti celebration
- Beary grows through six illustrated stages—Baby, Toddler, Kid, Cool Teen, Office Adult, and Swole—while eating and chomping the group’s stars
- Beary’s entire sidebar fills with magical star liquid to show exact progress through the current stage before he transforms
- Beary carries earned stages into the next tracked day; partial sidebar progress starts fresh each day the board is used
- Protected teacher controls set the five strictly increasing stage totals and an optional daily minimum; missing that minimum drops Beary by exactly one stage
- Teachers choose which Swole Beary the board shows—Classic, Cheer, Marching Band, or Football—and each one brings its own arrival and star-throwing celebration
- Six illustrated teacher avatars mapped to the original six classrooms, with animal-picture fallbacks for added rooms
- Projector controls for full celebrations or a still, highlighted update
- Keyboard support, screen-reader labels, visible focus, and reduced-motion support
- Responsive layouts for a phone, tablet, projector, or cafeteria display

## Run it locally

You need Node.js 22.13 or newer.

```text
npm install
npm run dev
```

Open `http://localhost:3000`. The local-only demonstration password is `ldls2026`. That fallback is disabled automatically anywhere other than localhost.

Run the complete verification suite with:

```text
npm test
```

## Live phone-to-projector updates

The projected board checks for authoritative score changes every 1.5 seconds while its tab is visible, so an award for the group it is showing appears in about 0–1.5 seconds. Tabs in the same browser also receive an immediate local wake-up. The teacher corner can score a different lunch group without moving the kid board; its separate **Kid board showing** control changes the projected group when needed. The score still comes from D1 before any animation runs, and decreases or undos never trigger a celebration. This keeps the small school workflow feeling live without requiring a separate WebSocket service.

## Where the data lives

The scoreboard is not stored in the browser. During local development, Wrangler keeps the D1 data in a private SQLite file under `.wrangler/state/v3/d1/`; that directory is ignored by Git. After deployment, the same tables live in the Cloudflare D1 database bound as `DB`. Redeploying the site does not erase the score history.

`lunch_groups` stores the three fixed grade groups, and `lunch_group_state` records which one the kid board is currently showing. The teacher’s selected group is request-scoped instead of stored globally, so a teacher screen can work in another group without changing the classroom display. `classes` stores classroom labels, picture friends, the current avatar ID, one lunch-group assignment, and whether the classroom is archived. Removing a classroom archives it and releases its avatar instead of deleting its historical stars; archived classrooms no longer appear in setup, scoring, leaderboards, or Beary totals. `classroom_avatars` stores each 256×256 WebP image as a bounded binary blob; replacing a classroom avatar assigns the new blob and deletes the previous one in the same database operation. Avatar bytes are returned through a password-protected, cacheable image route and never included in leaderboard JSON. Each award is an append-only record in `point_events`, grouped into an undoable action in `point_batches`. A manual daily reset marks only the teacher-selected group’s point events as undone instead of deleting records or changing another group. `beary_settings` stores the shared stage goals, the optional daily minimum, and which Swole Beary the board wears; `beary_group_state` stores each lunch group’s independent starting stage for its current tracked day. The legacy `beary_state` row is retained only to migrate existing installations safely. `lunch_ceremony` temporarily stores the selected group’s End Lunch timing and winning classroom IDs so a teacher’s phone can cue the projected board when it is showing that group. Weekends are tracked whenever a group’s board is used, while unopened days are skipped rather than treated as zero-star days. `login_attempts` stores only teacher-login throttle state. There are no student records. Browser `localStorage` and `BroadcastChannel` carry only a short-lived refresh hint so another open board checks D1 sooner; they never hold the scores.

## Choosing a Swole Beary

Open **Beary's stages** in the teacher corner and pick a costume under *Which Swole
Beary shows up?*. The choice is shared by every lunch group, it only changes the last
stage, and the projected board picks it up within about a second of saving without a
reload. All four have their own sprite set and their own celebration: Classic punches
and throws, Cheer runs a tumbling pass, the drummer marches a cadence, and Football
runs a play.

### Adding poses to a Beary

Each Beary in `app/swole-poses.ts` answers to the same eight pose names, so the
full-screen scene, the CSS pose classes, and the shared catch-and-throw waypoints stay
the same no matter who is on the board. To add a costume, drop normalized WebP sprites
in `public/`, then measure them:

```text
node scripts/measure-swole-art.mjs beary-swole-cheer-sprite-1.webp
```

Give each pose an `anchorCenterX` — the feature it lines up on — and a
`registrationOffsetX` that puts that anchor back on the Beary's centre line once its
`visualScale` is applied. A costume that stays upright anchors on its head so the face
holds still; one that tumbles anchors on the middle of its artwork instead, because a
cartwheel pivoting around its head reads as broken. Cheer is the tumbling case, the
other three anchor on the head. The test suite fails if consecutive frames in a
timeline would jerk sideways.

A costume's `timelines` may tell its own story, but it has to keep an `open` pose over
the star catch, finish `gulp` at 45%, and start `throw` at 58%, because the roaming and
star-flight keyframes in `app/globals.css` are shared. Put the costume's mouth anchor
in `visuals`, measured on the frame the sidebar rests on, and make sure the `open`
frame carries its mouth about the same distance below its anchor — that is what lands
the star in the right place.

Where a costume flies is its own too. The shared keyframes only fix *when* Beary
reaches the catch, the swallow, and the throw; the four waypoints either side of those
come from that Beary's `motion.roam`, given as fractions of the viewport so the same
path plays on a phone and on a cafeteria projector. Classic sweeps the corners, Cheer
tumbles across the floor before finishing high, the drummer holds a level line, and
Football works upfield from a three-point stance. `y` is the figure's bottom edge, so a
costume drawn on a tall canvas needs lower waypoints than Classic to keep its head on
screen.
||||||| ed13172
`lunch_groups` stores the three fixed grade groups, and `lunch_group_state` records which one is currently shown and scored. `classes` stores classroom labels, picture friends, the current avatar ID, one lunch-group assignment, and whether the classroom is archived. Removing a classroom archives it and releases its avatar instead of deleting its historical stars; archived classrooms no longer appear in setup, scoring, leaderboards, or Beary totals. `classroom_avatars` stores each 256×256 WebP image as a bounded binary blob; replacing a classroom avatar assigns the new blob and deletes the previous one in the same database operation. Avatar bytes are returned through a password-protected, cacheable image route and never included in leaderboard JSON. Each award is an append-only record in `point_events`, grouped into an undoable action in `point_batches`. A manual daily reset marks only the active group’s point events as undone instead of deleting records or changing another group. `beary_settings` stores the shared stage goals and optional daily minimum; `beary_group_state` stores each lunch group’s independent starting stage for its current tracked day. The legacy `beary_state` row is retained only to migrate existing installations safely. `lunch_ceremony` temporarily stores the active group’s End Lunch timing and winning classroom IDs so a teacher’s phone can cue the projected board. Weekends are tracked whenever a group’s board is used, while unopened days are skipped rather than treated as zero-star days. `login_attempts` stores only teacher-login throttle state. There are no student records. Browser `localStorage` and `BroadcastChannel` carry only a short-lived refresh hint so another open board checks D1 sooner; they never hold the scores.

## Adding another avatar

Open **Classrooms** in the teacher corner and click the classroom avatar you want to change. Choose a PNG, JPEG, or WebP source image up to 10 MB; it is center-cropped and converted in the browser to a 256×256 WebP before upload. The server accepts only valid WebP payloads up to 256 KB. After a successful replacement, D1 stores the new image and deletes the avatar that classroom previously used. Failed uploads leave the current avatar unchanged. Up to 48 classroom avatars can be stored to keep this small application’s database predictable.

## Free Cloudflare deployment

The app is prepared for Cloudflare Workers and D1. A `workers.dev` address, Worker requests, and this app's small database can all fit comfortably inside Cloudflare's Free plan. Cloudflare's current limits are documented in [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

1. Create a free Cloudflare account, then sign in from the project:

   ```text
   npx wrangler login
   npx wrangler whoami
   ```

2. Create the free database:

   ```text
   npx wrangler d1 create lunch-stars
   ```

3. Copy the database ID returned by Cloudflare into `wrangler.jsonc`, replacing the all-zero placeholder. If Cloudflare asks for an account ID, copy the account ID from `wrangler whoami` into the same file as `"account_id": "..."`.

4. Create the tables and starter classrooms:

   ```text
   npx wrangler d1 migrations apply DB --remote
   ```

5. Add the shared app password and a private signing secret. Choose a password between 4 and 128 characters and a random secret at least 32 characters long; the prompts keep both values out of the project files. Login attempts are automatically throttled after five misses.

   ```text
   npx wrangler secret put APP_PASSWORD
   npx wrangler secret put SESSION_SECRET
   ```

   Existing deployments may keep using `TEACHER_PIN`; `APP_PASSWORD` takes precedence when both are set.

6. Publish:

   ```text
   npm run deploy
   ```

For later updates that add a file under `drizzle/`, run the migration command in step 4 before publishing the updated Worker. D1 records which migrations have already run, so the command is safe to repeat.

Cloudflare returns a free `https://lunch-stars.<your-subdomain>.workers.dev` address. A custom domain is optional and is the only part that may cost money if the school does not already own one.

For an optional second layer of protection, Cloudflare Access can cover the entire deployment. Lunch Stars itself already requires the shared password before showing either the kid board or teacher tools.

## Privacy and child safety

Lunch Stars stores only classroom-level labels, optional teacher-avatar images, mascots, timestamps, and aggregate point events. It has no student accounts, student names or photos, advertising, analytics, or third-party trackers. Obtain the school’s approval before uploading identifiable staff photos.

This project intentionally does not use ChatGPT Sites for publication because the [Sites usage limits](https://learn.chatgpt.com/docs/sites) say not to target children under 13. Direct Cloudflare hosting keeps the deployment portable and within the intended use of a general-purpose web host.

## Project map

- `app/page.tsx` — password-gated kid board
- `app/teacher/` — teacher scoring and classroom setup
- `app/api/` — leaderboard, login, scoring, undo, activity, and classroom endpoints
- `db/schema.ts` — durable event-based score model
- `drizzle/` — database migration
- `wrangler.jsonc` — Cloudflare Worker and D1 configuration

The teacher corner can add, rename, remove, and reassign pictures for up to twelve active classrooms per lunch group after deployment, so normal school setup does not require a code change. Removing a classroom preserves its historical star events in D1.
