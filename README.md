# Thought Map

Thought Map is a thinking tool. You map questions on a canvas and compile their answers into documents. This repository holds its specification and the web app.

- `thought-map-specs/specs/` is the specification. Start at `index.md`. `_extraction-notes.md` records the decisions made along the way.
- `apps/web/` is the web app, a single-page React app built with Vite.
- `supabase/` holds the database migrations and the local Supabase configuration.

The app is the Canvases page and the canvas itself: questions on a map, documents, arrows, frames, a presentation. Canvases are saved to Supabase as they change, backed up every hour, and can be downloaded and restored.

A visitor starts as a guest: a Supabase anonymous user, so `auth.uid()`, RLS and `save_items` treat guests and accounts alike. Only that browser can open a guest's canvases until the guest saves them to an account, with a code sent by email. Anonymous sign-ins must be enabled in the Supabase project (`enable_anonymous_sign_ins` in `supabase/config.toml`). Two optional build variables (in `.env.local` or in Vercel) change this:

- `VITE_REQUIRE_SIGN_IN=true` starts every visitor at the sign-in screen, with no guests.
- `VITE_GOOGLE_SIGN_IN=true` shows `Continue with Google` on the sign-in screen. Turn it on once Google is set up as a provider in the Supabase project.

## Run it locally

You need Node 24 or later and Docker Desktop, running. The first start downloads the Supabase images, about 2 GB, so it takes a few minutes. Later starts take about 20 seconds.

```bash
git clone https://github.com/XingzhiC-starlight/thought-map-app.git
cd thought-map-app/apps/web
npm ci
npm run db:start
npm run db:env
npm run dev
```

`npm run db:start` starts Supabase in Docker and applies every migration in `supabase/migrations/`. `npm run db:env` writes `apps/web/.env.local` with the local Supabase URL and its publishable key.

Open http://localhost:3000. The app opens on the Canvases page, as a guest. To save to an account:

1. Choose `Save to an account…` in the `⋮` menu, type any email address and press Enter.
2. Open the local mailbox at http://127.0.0.1:55324. No real email leaves your computer.
3. Type the code from the newest message. Its link works too, in the same browser.

`VITE_FAKE_BACKEND=true npm run dev` runs the app without Supabase. There any code of 6 to 10 digits works except `000000`, and `taken@example.com` already has an account.

The local Supabase uses ports 55320 to 55329, so it can run next to another Supabase project on the default ports. `npm run db:stop` stops it and keeps the data. `npm run db:reset` deletes the local data and applies the migrations again.

## Checks

Run these in `apps/web`. CI runs all four on every pull request.

```bash
npm run lint
npm run typecheck
npm test
npm run test:db
```

`npm test` runs the component tests. `npm run test:db` runs `save_items`, the backups and the row-level security rules against the local Supabase, as real signed-in users. It needs `npm run db:start` first.

## Change the database

Add a new file to `supabase/migrations/` with `npx supabase migration new <name> --workdir ../..` in `apps/web`, then run `npm run db:reset` to apply it. Never edit a migration that the hosted project has already applied.

## Backups

The database backs itself up, with no server of its own to run. `supabase/migrations/20261222224732_backups.sql` schedules `private.back_up_all()` with pg_cron at 7 minutes past every hour. It adds a row to `canvas_backups` for each canvas that changed since its last backup, then deletes what is too old: it keeps every backup of the last day, then the last one of each day for 30 days. Deleting a canvas backs it up first, and an existing canvas always keeps its newest backup. ACCT-090 to ACCT-097 in the specification have the rules and the format of the downloaded file.

To make a backup now on the local Supabase, run this in `apps/web`:

```bash
npx supabase db query --local --workdir ../.. "select private.back_up_all()"
```

The backups are in the same database as the canvases, so they protect against a deleted canvas or a bad edit, not against losing the Supabase project. For that, download everything from the account menu, or use Supabase's own database backups.

## Hosting

- The app runs on Vercel as the project `thought-map`, at https://thought-map-six.vercel.app. Its root directory is `apps/web`. Vercel builds it with the Vite framework preset and serves `dist/` as static files, with no server code.
- The build reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` and writes their values into the JavaScript it ships. A change to either variable takes effect at the next deployment.
- Both variables are set by hand in the Vercel project for Production and Preview. They hold only public values, so no Supabase secret lives in Vercel. Supabase's Vercel integration does not fit this app. The variables it documents use the `NEXT_PUBLIC_` names, not the `VITE_` names the app reads. It also copies the secret key and the database password into Vercel. Look at it again when Supabase preview branches are turned on.
- The data lives in the Supabase project `thought-map` (`sjzxdgwedkjoteggsqpy`, us-east-1). The publishable key is safe in the browser, because row-level security decides what each user can read and write.
- Sign-in emails come from Supabase. Their three templates are in `supabase/templates/`, and a change to one is pasted into the hosted project by hand, under Authentication › Emails: `confirmation.html` is Confirm sign up, `magic_link.html` is Magic link, `email_change.html` is Change email address, each with the subject `Your Thought Map code`. The dashboard lets them be edited only once custom SMTP is set up, on the same page. Until then the emails hold a link and no code: a browser opens it, and in the Mac app it is copied and pasted into the code field.
- Until then too, mail only reaches members of the Supabase organization, and only a few messages an hour.
- `save_items` is a Postgres function in that project. The browser calls it directly with the signed-in user's token. NEW-71 in the extraction notes says why.
