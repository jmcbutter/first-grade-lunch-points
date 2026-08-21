# Lunch Stars

Lunch Stars is a cheerful, picture-first lunchtime behavior tracker for early elementary classrooms. Teachers can select one or more classrooms, award one star to each, undo mistakes, and see recent activity. The read-only kid board updates automatically and shows today, this week, and this month without collecting any student information.

## What is included

- Six starter classroom mascots, with room for up to twelve classrooms
- Teacher PIN with a signed, secure session cookie
- Multi-class star awards and one-tap batch undo
- Event history stored in Cloudflare D1
- Chicago-time daily, weekly, and monthly totals
- Protected classroom creation and name editing in the teacher corner
- Full-screen child display that picks up phone awards in about 0–1.5 seconds while projected
- A projector-first stage with tall mascot leaderboard lanes and compact child-facing controls
- Vertical classroom lanes that glide sideways into their new order after an award
- One large, countable star for every classroom point, dropping down its lane with a bounce and confetti celebration
- A school-wide total bucket whose color fill rises as the group earns stars
- Projector controls for full celebrations or a still, highlighted update
- Keyboard support, screen-reader labels, visible focus, and reduced-motion support
- Responsive layouts for a phone, tablet, projector, or cafeteria display

## Run it locally

You need Node.js 22.13 or newer.

```text
npm install
npm run dev
```

Open `http://localhost:3000`. The local-only demonstration PIN is `1234`. That fallback is disabled automatically anywhere other than localhost.

Run the complete verification suite with:

```text
npm test
```

## Live phone-to-projector updates

The projected board checks for authoritative score changes every 1.5 seconds while its tab is visible, so an award from a teacher's phone appears in about 0–1.5 seconds. Tabs in the same browser also receive an immediate local wake-up. The score still comes from D1 before any animation runs, and decreases or undos never trigger a celebration. This keeps the small school workflow feeling live without requiring a separate WebSocket service.

## Where the data lives

The scoreboard is not stored in the browser. During local development, Wrangler keeps the D1 data in a private SQLite file under `.wrangler/state/v3/d1/`; that directory is ignored by Git. After deployment, the same tables live in the Cloudflare D1 database bound as `DB`. Redeploying the site does not erase the score history.

`classes` stores classroom labels and picture friends. Each award is an append-only record in `point_events`, grouped into an undoable action in `point_batches`. `login_attempts` stores only teacher-login throttle state. There are no student records. Browser `localStorage` and `BroadcastChannel` carry only a short-lived refresh hint so another open board checks D1 sooner; they never hold the scores.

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

5. Add the teacher PIN and a private signing secret. Choose a 6–12 digit PIN and a random secret at least 32 characters long; the prompts keep both values out of the project files. Login attempts are automatically throttled after five misses.

   ```text
   npx wrangler secret put TEACHER_PIN
   npx wrangler secret put SESSION_SECRET
   ```

6. Publish:

   ```text
   npm run deploy
   ```

Cloudflare returns a free `https://lunch-stars.<your-subdomain>.workers.dev` address. A custom domain is optional and is the only part that may cost money if the school does not already own one.

For an extra layer of staff protection, Cloudflare Access can cover `/teacher`, `/api/auth`, `/api/points`, `/api/classes`, and `/api/activity`. Keep `/` and `/api/leaderboard` public if children need to view the board directly.

## Privacy and child safety

Lunch Stars stores only classroom-level labels, mascots, timestamps, and aggregate point events. It has no student accounts, names, photos, advertising, analytics, or third-party trackers.

This project intentionally does not use ChatGPT Sites for publication because the [Sites usage limits](https://learn.chatgpt.com/docs/sites) say not to target children under 13. Direct Cloudflare hosting keeps the deployment portable and within the intended use of a general-purpose web host.

## Project map

- `app/page.tsx` — public kid board
- `app/teacher/` — teacher scoring and classroom setup
- `app/api/` — leaderboard, login, scoring, undo, activity, and classroom endpoints
- `db/schema.ts` — durable event-based score model
- `drizzle/` — database migration
- `wrangler.jsonc` — Cloudflare Worker and D1 configuration

The teacher corner can add and rename up to twelve classrooms after deployment, so normal school setup does not require a code change.
