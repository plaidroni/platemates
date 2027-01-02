# Platemates

A workout calendar you fill in with friends. Every planned workout is a plate, every week is a barbell.

- **Calendar first.** Monday legs, Tuesday chest and triceps, Wednesday back and biceps, Thursday legs and arms. Change it any time in Settings.
- **Calisthenics skill tree.** 84 steps in eight branches, from wall push-ups to the planche. Steps unlock from the sets you log.
- **369 exercises, and every way to do them.** Search by muscle or equipment, then set one side at a time, other equipment, grip, position, style and gear. Each variation keeps its own history and targets.
- **Training blocks.** Add a few weeks with one aim on top of your plan or in place of it: ready-made calisthenics programs, strength and muscle blocks, or your own.
- **Fast logging.** Weight, reps, sets, warm-ups, drop sets, reps in reserve, notes, bodyweight and time. Works offline and syncs later.
- **Suggestions.** Each exercise opens with a target worked out from your last sessions: add weight, add a rep, repeat, or ease off.
- **Celebrations.** New bests, milestones, full weeks and streaks.
- **Train together.** Join a crew mate's workout. Everyone keeps their own log, and anyone in the session can log sets for anyone else.
- **Daily habits.** Creatine and a water goal, in the app and on the widget, with an evening check-in and an optional notification if creatine is still open. Always private.
- **Crews.** One invite link, up to 20 people. Join several, each with its own sharing setting. See everyone's week, cheer, and nudge.

## How it runs

| Part | Where | Cost |
|---|---|---|
| App (`src/`) | GitHub Pages | Free |
| Server and database (`worker/`) | Cloudflare Workers with D1 | Free plan |

Pushing to `main` tests and deploys both.

## Turn on accounts and crews (once)

Without this step the site still works, but workouts stay on one device.

1. Create a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Open [this token link](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&accountId=%2A&zoneId=all&name=Platemates). Check that it lists Workers Scripts: Edit, D1: Edit and Account Settings: Read, then create the token and copy it.
3. In this repository, open **Settings > Secrets and variables > Actions**, add a secret named `CLOUDFLARE_API_TOKEN`, and paste the token.
4. Open **Actions > Deploy > Run workflow**.

If your token reaches more than one Cloudflare account, also add `CLOUDFLARE_ACCOUNT_ID`.

## Privacy

Each person picks what each of their crews sees. The server enforces it, so hidden details are never sent.

| | Check-ins | Highlights (default) | Everything |
|---|---|---|---|
| Which days you trained | yes | yes | yes |
| New bests as a percentage, sets, time, milestones | | yes | yes |
| Weights and reps of your best sets | | | yes |
| Full set lists | in a shared workout only | in a shared workout only | in a shared workout only |
| Notes, bodyweight, effort, creatine, water | never | never | never |

There is no search and no public profile. Passwords are stretched on the device, then salted and hashed again on the server, and never sent as typed. Whoever runs the Cloudflare account can read the database.

## Widget endpoint

In the app: **You > Settings > iPhone widget**. That makes a key and a ready script for the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app.

```
GET https://<your-server>/widget
Authorization: Bearer <widget key>      (or ?key=<widget key>)
```

```json
{
  "version": 1, "date": "2026-12-31", "weekday": "Thursday", "name": "Sam",
  "status": "active", "title": "Legs and arms", "color": "green", "message": "In progress",
  "progress": { "done": 1, "total": 5 },
  "tasks": [{ "name": "Deadlift", "target": "3 × 5 at 235 lb", "sets_done": 3, "sets_goal": 3, "done": true }],
  "week": { "done": 3, "goal": 4, "days": [{ "date": "2026-12-28", "title": "Legs", "color": "red", "done": true }] },
  "habits": [
    { "id": "creatine", "name": "Creatine", "done": true, "detail": "5 g" },
    { "id": "water", "name": "Water", "done": false, "detail": "48 oz of 0.9 gal", "amount": 48, "goal": 115.2, "unit": "oz", "progress": 0.42 }
  ],
  "streak_weeks": 5,
  "next": { "date": "2027-01-04", "weekday": "Monday", "title": "Legs" },
  "crew": [{ "name": "Priya", "color": "blue", "done": true }]
}
```

`status` is `todo`, `active`, `done` or `rest`.

`block` holds the current training block (`name`, `week`, `weeks`, `phase`) or is `null`. The creatine habit has `due: true` in the evening while it is still open.

Check off a habit with `POST /widget`, as JSON or as query parameters. The reply is the updated payload above.

| Body | Effect |
|---|---|
| `{ "habit": "creatine" }` | Flip today's creatine. Add `"done": true` or `false` to set it. |
| `{ "habit": "water", "add": 16 }` | Add water. `unit` can be `oz`, `ml`, `l` or `gal`; negative numbers take it back. |
| `{ "habit": "water", "done": true }` | Mark the full goal done |

These two habits are the only thing a widget key can change. Keys made before check-off existed stay read-only (403) until replaced.

## Run it locally

```sh
npm install
npm run dev:api                                   # server on :8787
npm run seed                                      # optional sample crew, sign in as sam / password123
VITE_API_URL=http://127.0.0.1:8787 npm run dev    # app on :5173
npm test
```
