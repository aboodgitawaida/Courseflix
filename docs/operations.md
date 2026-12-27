# Operations

How Courseflix is run day to day. See [`CLAUDE.md`](../CLAUDE.md) for the rules that protect production data.

## Local development

```sh
cp .env.example .env   # fill in your Supabase and Resend keys
npm ci
npm run dev
```

Before pushing: `npm run check` (typecheck, lint, formatting and tests). CI runs the same checks, plus a production build, on every pull request.

## Refreshing class times, instructors and requirements

`npm run timetable` pulls the current sections and published instructors from the U of T Timetable Builder and rewrites five files in `src/lib`: `course-instructors.ts`, `term-offerings.ts` (which courses run in which term), `term-details.ts` (online sections and enrolment limits) and `class-times-data.ts` (every section's days, times and rooms, used by course pages and the week planner) and `course-rules.ts` (exclusions and corequisites). Pages show the date it last ran whenever live times can't be reached. It takes a few seconds and saves nothing if a page fails to load. Run it at the start of each term and again in the weeks around it, when sections still move. For a new academic year, update `TERMS` at the top of `scripts/fetch-timetable.mjs` first, newest term first. The term's deadlines are in `src/lib/key-dates.ts`, from the registrar's page: add the new term's there too.

Seats, times and instructors are also read live, through `/api/timetable/<code>` and `/api/seats` (`src/lib/timetable.server.ts`), which ask the same Timetable Builder and are cached at the edge for 2 and 15 minutes. If it is down, those routes answer 503 and the site falls back to the saved files without seat counts. Nothing needs restarting.

`node scripts/build-reddit-notes.mjs <reddit-course-summary.json> --list` rebuilds the workload, interest and study tips shown under "What Reddit says". Read every tip it lists before committing.

`npm run requirements` reads each program's Major from the UTM Academic Calendar into `src/lib/program-requirements-data.ts`, which decides what counts as "Your courses". Run it once a year, when the new calendar is published.

## Database changes

Vercel does not apply Supabase migrations. After merging anything in `supabase/migrations/`, review the new files and run them by hand in the Supabase SQL Editor, oldest first. Never run `supabase db push` or `supabase db reset` against production.

Migrations only add things (tables, columns with defaults, policies, functions). Some must run in a particular order relative to a deploy or a dashboard setting; each file's header comment says when.

## Who can post reviews

Sign-up is instant ("Confirm email" is off in Supabase), so anyone can browse, save courses and add friends straight away. Posting a review requires a confirmed email: Google sign-ins count automatically, and email sign-ups click a one-time link the site sends through Resend (`src/lib/review-verification.ts`). The check runs in `submitReview` (one course), in `submitRatings` (the "Rate your courses" page, `/rate`) and in the `course_ratings` insert/update policies.

`submitRatings` only ever adds reviews. If a student has already rated a course, that review is left exactly as it is; changing one goes through the course page.

Email sign-ups who haven't confirmed see a small, dismissible reminder a few seconds after they arrive (`ConfirmEmailReminder`). It shows their address, so typos get noticed, and sends the same one-time link. Dismissing it hides it for 3 days. Nothing is blocked.

## Bot check on sign-in (Cloudflare Turnstile)

Because sign-up needs no confirmation, the email sign-in and sign-up form can show a Cloudflare Turnstile check so one script can't create thousands of accounts. Google sign-in doesn't need it. It is off until a site key is set. Turn it on in this order, or every email sign-in will fail in between:

1. In Cloudflare, open **Turnstile → Add widget**, choose **Managed** mode and add `courseflix.ca` and `www.courseflix.ca` as hostnames. Copy the **site key** and the **secret key**.
2. In Vercel, add `VITE_TURNSTILE_SITE_KEY` (the site key) for Production and Preview, then **redeploy**. Check that the sign-in page shows the check.
3. Only then, in Supabase, open **Authentication → Attack Protection**, turn on **Captcha protection**, choose **Turnstile**, paste the **secret key** and save.

To turn it off again, reverse the order: switch off captcha in Supabase first, then remove the Vercel variable.

## Review moderation

New and edited reviews go through the `submitReview` server function, and reviews posted from `/rate` go through `submitRatings` (up to 10 at a time). Both can ask Claude to check the comment and instructor field against a deliberately lenient policy in `src/lib/review-moderation.server.ts`. Only threats, hate, sexual harassment, someone's private information and spam are blocked; harsh opinions, profanity and criticism of instructors are published.

- The check runs only when `ANTHROPIC_API_KEY` is set in Vercel. Without it, reviews publish unchecked.
- If the check fails (API error, timeout), the review is published and logged as `review_moderation_failed`. Blocked attempts are logged as `review_blocked` with the category only, never the text.

## Handling reported reviews

Reports arrive by email (the "Report review" link under each review) with the review ID and course code. The Help page promises a response within 48 hours.

Look the review up in the Supabase SQL Editor:

```sql
-- The review, including who wrote it (never shown on the site).
select id, user_id, course_code, prof_name, comment, created_at
from public.course_ratings where id = '<review-id>';

-- Everything else that account has written, if it looks like a pattern.
select id, course_code, comment, created_at
from public.course_ratings where user_id = '<user-id>' order by created_at desc;
```

If it breaks the Terms (personal attacks, someone's private information, spam, fake or duplicate reviews), save a copy of the row first, then delete that one row in the Table Editor (`course_ratings`). Stats update automatically. For repeat or clearly malicious accounts, delete the user under Authentication → Users. Negative but honest reviews ("hard tests, unclear lectures") stay up.

## Course bracket

`/bracket` runs a 16-course "Hardest course at UTM" knockout that signed-in students vote on (`src/lib/bracket.ts`, migration `20261016120000_course_brackets.sql`). Until that migration is run, the page says "coming soon" and the home banner stays hidden.

- **Starting it.** Deploy first, then run the migration. The bracket opens at the next full hour, and each of the four rounds lasts 48 hours (8 days in total). To choose another start, change it before anyone votes: `update public.brackets set starts_at = '2026-10-20 12:00-04' where id = 'hardest-course-fall-2026';`
- **Votes.** One vote per person per matchup, changeable until the round closes. Votes go through the `cast_bracket_vote` function, which rejects closed rounds. The public only sees counts (`bracket_vote_tallies`), never who voted. Ties go to the higher seed.
- **Seeds** are frozen in the migration (the courses r/UTM most often calls hard, at most two per subject), so later Reddit updates don't reshuffle a live bracket.
- **A new bracket** (say "best bird course") is a new `brackets` row with its own id and 16 seeds, plus pointing `ACTIVE_BRACKET_ID` at it. Old votes stay where they are.

## Database backups

`.github/workflows/backup-database.yml` saves an encrypted copy of the database every Monday (reviews, accounts, profiles, shortlists, friendships, notifications, achievements, bracket votes). It only reads, and each copy is kept for 90 days.

**One-time setup** (repository Settings → Secrets and variables → Actions → New repository secret):

- `SUPABASE_DB_URL`: in Supabase, click **Connect** at the top of the project, choose **Session pooler**, copy the URI and replace `[YOUR-PASSWORD]` with the database password (Project Settings → Database, where it can be reset; the site uses API keys, not this password). GitHub's runners can't reach the direct connection, so it must be the Session pooler one.
- `BACKUP_PASSPHRASE`: a long password you make up and keep in a password manager. The repo is public, so backups are encrypted with it. **Without it, a backup can't be opened.**

Then Actions → **Back up database** → **Run workflow** once to check it works.

**Getting a backup:** Actions → Back up database → a run → **Artifacts**, then unzip it.

```sh
gpg --decrypt courseflix-2026-11-02.dump.gpg > courseflix.dump   # asks for BACKUP_PASSPHRASE
pg_restore --list courseflix.dump                                   # what's inside

# Just the reviews, as readable SQL:
pg_restore --data-only --table=course_ratings -f reviews.sql courseflix.dump
```

**Restoring:** restore into a new, empty Supabase project or a local Postgres, never straight over production, and only after checking with the owner (see `CLAUDE.md`). `pg_restore --no-owner --no-privileges -d "<connection string>" courseflix.dump`. A "schema public already exists" message is normal.

GitHub pauses scheduled workflows in a repository with no commits for 60 days. If that happens, the Actions tab shows a button to turn them back on (this also applies to the keep-awake job below).

## Keeping Supabase awake

Free Supabase projects pause after about a week without activity. `.github/workflows/keep-supabase-awake.yml` makes one read-only request every 3 days. It needs the `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` repository secrets.

## Updating catalogue data

- Course catalogue and descriptions: `src/lib/utm-catalog.ts` and `src/lib/course-descriptions.ts`, generated from the UTM Academic Calendar.
- After changing the catalogue, run `npm run sitemap` to regenerate `public/sitemap.xml`.

## Rate My Professors scores

Professor ratings shown on course pages come from Rate My Professors (`src/lib/professor-ratings.ts`). To hide every score and review count, for example if RMP asks, set `SHOW_RMP_SCORES = false` in that file and deploy. Professors then show a plain "View on Rate My Professors" link instead.
