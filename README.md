# Lunch Stars

Lunch Stars is a cheerful, picture-first lunchtime behavior tracker for early elementary classrooms. Teachers can select one or more classrooms, award one star to each, and undo mistakes. The read-only kid board updates automatically and shows current accumulated scores and this week without collecting any student information.

## What is included

- Six starter classroom avatars stored as small D1 blobs, with room for up to twelve active classrooms in each lunch group
- One shared app password protecting the kid board, teacher tools, and data APIs with a signed session cookie
- Multi-class star awards and one-tap batch undo
- Event history stored in Cloudflare D1
- Persistent current scores plus Chicago-time daily and weekly history
- Three independent lunch groups—Kindergarten, 1st Grade, and 2nd Grade—with a teacher-controlled active group that also switches the projected board
- Three protected lunch groups; switching the active group scopes both scoring and classroom setup, and existing classrooms begin in Kindergarten
- Compact classroom creation, removal, inline label editing, and direct avatar replacement in the teacher corner
- Guarded controls to reset today or clear every recorded star and return Beary to Baby; scores and Beary progress persist until a teacher manually resets them
- A teacher-triggered End Lunch finale that briefly builds suspense, then celebrates every classroom tied for the day’s most stars
- Full-screen child display that picks up phone awards in about 0–1.5 seconds while projected
- A projector-first stage with tall mascot leaderboard lanes and compact child-facing controls
- Vertical classroom lanes that glide sideways into their new order after an award
- One large, countable star for every classroom point, dropping down its lane with a bounce and confetti celebration
- Beary grows through six illustrated stages—Baby, Toddler, Kid, Cool Teen, Office Adult, and Swole—while eating and chomping the group’s stars
- Beary’s entire sidebar fills with magical star liquid to show exact progress through the current stage before he transforms
- Beary keeps earned stages and partial sidebar progress across days until a manual reset
- Protected teacher controls set the five strictly increasing stage totals and an optional daily minimum; the saved daily minimum is inactive while automatic resets are disabled
- Teachers choose which Swole Beary the board shows—Classic, Cheer, Marching Band, or Football—and each one brings its own arrival and star-throwing celebration
- A teacher-chosen board theme, with three Halloween-free fall dresses—Falling leaves, Pumpkin patch and Fall foliage—each bringing its own sky, its own scenery, its own leaf motion and its own Swole Beary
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

The projected board checks for authoritative score changes every 1.5 seconds while its tab is visible, so an award from a teacher's phone appears in about 0–1.5 seconds. Tabs in the same browser also receive an immediate local wake-up. The score still comes from D1 before any animation runs, and decreases or undos never trigger a celebration. This keeps the small school workflow feeling live without requiring a separate WebSocket service.

## Where the data lives

The scoreboard is not stored in the browser. During local development, Wrangler keeps the D1 data in a private SQLite file under `.wrangler/state/v3/d1/`; that directory is ignored by Git. After deployment, the same tables live in the Cloudflare D1 database bound as `DB`. Redeploying the site does not erase the score history.

`lunch_groups` stores the three fixed grade groups, and `lunch_group_state` records which one is currently shown and scored. `classes` stores classroom labels, picture friends, the current avatar ID, one lunch-group assignment, and whether the classroom is archived. Removing a classroom archives it and releases its avatar instead of deleting its historical stars; archived classrooms no longer appear in setup, scoring, leaderboards, or Beary totals. `classroom_avatars` stores each 256×256 WebP image as a bounded binary blob; replacing a classroom avatar assigns the new blob and deletes the previous one in the same database operation. Avatar bytes are returned through a password-protected, cacheable image route and never included in leaderboard JSON. Each award is an append-only record in `point_events`, grouped into an undoable action in `point_batches`. A manual group reset marks all of the active group’s point events as undone and returns its Beary to Baby instead of deleting records or changing another group. `beary_settings` stores the shared stage goals, the optional daily minimum, and which Swole Beary the board wears; `beary_group_state` stores each lunch group’s independent starting stage and progress start time until a manual reset. The legacy `beary_state` row is retained only to migrate existing installations safely. `lunch_ceremony` temporarily stores the active group’s End Lunch timing and winning classroom IDs so a teacher’s phone can cue the projected board. Calendar changes do not reset scores, partial progress, or Beary’s stage. Existing active historical stars are included in current scores. `login_attempts` stores only teacher-login throttle state. There are no student records. Browser `localStorage` and `BroadcastChannel` carry only a short-lived refresh hint so another open board checks D1 sooner; they never hold the scores.

## Choosing a board theme

Open **Board theme** in the teacher corner and pick a season. *Everyday* is the
school's own red, gold and silver board. The three fall dresses are:

| Theme | Sky | Scenery | Leaves | Beary |
| --- | --- | --- | --- | --- |
| Falling leaves | A cool afternoon warming to amber | A branch overhead, leaf piles below | Drift down the screen | Cheer |
| Pumpkin patch | A wide harvest sky over a green field, split on a hard horizon | Corn at the fences, a hay bale, a scarecrow | Tumble along the ground | Football |
| Fall foliage | Golden woods lit by a shaft of light | A treeline down both sides under a canopy | Drift down, slowly and sparsely | Marching band |

None of them use Halloween imagery: the decorations are harvest shapes, and there
are no jack-o'-lanterns, ghosts or bats. Every one is drawn as an SVG rather than
typed as an emoji, so no font substitution can turn a harvest pumpkin into a
jack-o'-lantern on someone else's projector.

A theme repaints only the wash behind the scoreboard and the scenery standing in
the margins around it. Classroom cards, stars, buttons and every piece of text keep
the school palette, so a theme can never change a checked contrast ratio — and the
test suite checks every stop of every themed wash against the board title and date,
which are the only text printed straight onto it.

### Seasons and Swole Bearies

Cheer, the marching band and football are fall extracurriculars, so they are the
costumes the fall themes offer, and each fall theme leads with a different one.
**Changing season dresses Beary for it**; a teacher can then pick a different
costume for that season under *Beary's stages*, and re-saving the same theme leaves
that choice alone. A costume from another season is kept in the database but stands
aside while a theme that does not offer it is on the board, so switching to a season
and back brings the teacher's own pick straight back. *Everyday* is the all-year
season and offers every costume whatever the date.

### Motion

Leaves only move while celebrations are on. Turning *Celebrations off* on the board,
or a display that asks for reduced motion, removes the loose leaves entirely and
stops the scenery swaying; the still scenery stays, so the board still reads as fall
with nothing moving.

The scoreboard fills the middle of a projector screen, so scenery is placed in the
side margins the stage leaves and in the gap in the header — the test suite fails if
a piece is placed or sized where the classroom cards would cover it. Below about
1800px wide those margins are gone, so overhead scenery drops out rather than crowd
the board title; the wash and the loose leaves still carry the season.

### Adding a season

`app/seasonal-themes.ts` holds the whole catalog: each theme's wash, its scenery, how
its leaves travel, and the Swole Beary it leads with, plus the per-season list of
costumes the teacher corner offers. Adding a theme means adding an entry there, a
`[data-seasonal-theme="…"]` token block in `app/globals.css`, any new shapes in
`app/SeasonalDecor.tsx`, and a migration that widens the `theme_settings` CHECK
constraint — the test suite fails if the catalog and that constraint disagree, if two
themes share a wash, or if a theme names a shape nothing draws.

## Choosing a Swole Beary

Open **Beary's stages** in the teacher corner and pick a costume under *Which Swole
Beary shows up?*. The choice is shared by every lunch group, it only changes the last
stage, and the projected board picks it up within about a second of saving without a
reload. All four have their own sprite set and their own celebration: Classic punches
and throws, Cheer runs a tumbling pass, the drummer marches a cadence, and Football
runs a play. Between celebrations each one stands at rest on its base still, the same
picture the picker shows.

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

A numbered sprite set plays in the order it was drawn — first sprite to last — and then
settles back onto the base still, which is also what the sidebar shows at rest. The
tests pin that, so a later edit cannot quietly shuffle a costume's frames.

Two timings are not the costume's to choose, because the star flight is keyed to them:
the `open` frame has to be on screen for the catch at 33.1%, and `throw` has to start at
58%. Beary is parked with the star riding his mouth from 33.1% to 45%, so unless a
costume's frames all carry their mouths in the same spot — Classic's do, being
face-registered — the `open` frame has to be held across that whole span or the star
comes loose. Measure the mouth anchor in `visuals` on that `open` frame; at the Swole
stage the sidebar never feeds, so those numbers only ever place the full-screen catch. Put the costume's mouth anchor
in `visuals`, measured on the frame the sidebar rests on, and make sure the `open`
frame carries its mouth about the same distance below its anchor — that is what lands
the star in the right place.

Where a costume flies is its own too. The shared keyframes only fix *when* Beary
reaches the catch, the swallow, and the throw; the four waypoints either side of those
come from that Beary's `motion.roam`, given as fractions of the viewport so the same
path plays on a phone and on a cafeteria projector. Aim the waypoints the way the artwork is drawn
moving: Cheer runs one tumbling pass left to right, so her cartwheel and her backflip
both keep travelling the same way, the drummer marches steadily rightward, Football
breaks left off the catch and leaps up-left to launch it, and Classic still sweeps the
corners.

A costume that stages something of its own between the swallow and the throw — Cheer's
backflip — can add a `motion.midFlight` waypoint at 52% to arc up and over. Leave it out
and Beary glides straight from one to the other, exactly as every costume did before the
field existed. `y` is the figure's bottom edge, so a
costume drawn on a tall canvas needs lower waypoints than Classic to keep its head on
screen.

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
- `app/seasonal-themes.ts` — the seasonal board themes and their decorations
- `db/schema.ts` — durable event-based score model
- `drizzle/` — database migration
- `wrangler.jsonc` — Cloudflare Worker and D1 configuration

The teacher corner can add, rename, remove, and reassign pictures for up to twelve active classrooms per lunch group after deployment, so normal school setup does not require a code change. Removing a classroom preserves its historical star events in D1.
