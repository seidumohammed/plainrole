# Plainrole

A job site and hiring tool. Every job shows its pay, place, hours and closing date first, always in the same order.

It is being built for real use. Until it launches, the companies and jobs on the live site are invented, and every page says so.

**Live demo:** https://plainrole.onrender.com (it sleeps when nobody visits, so the first page can take about a minute)

**Status:** stage 3 of 8. Visitors can search, filter and browse. Companies can sign in, invite a team, and write, publish and close jobs. The company area stays switched off on the live site until the launch list in the plan is finished. [PLAN.md](PLAN.md) lists what comes next and the rules every part follows.

**Built with:** Next.js 16, React 19, TypeScript, PostgreSQL 16, Drizzle, Better Auth, Vitest and Playwright.

## Design decisions

| Decision | Reason |
|---|---|
| The database refuses to publish a job without pay, place, hours and a closing date | The promise holds whichever part of the code saves the job |
| Drafts may be incomplete | People write adverts in more than one sitting |
| PostgreSQL works out the closing moment from the date and time zone | It cannot disagree with the date shown, and clock changes are handled |
| "Open" is defined once and compares the closing time | A late background job cannot leave old jobs in the list |
| Job and company pages are stored, and lists are made fresh | Single pages get the most visits, and lists must never show a closed job |
| The browser also checks the closing time on stored pages | The first visitor after a quiet week can receive an old copy |
| The whole search is in the page address | It can be shared, and the back button works |
| Each filter shows how many jobs it would leave | Nobody has to try a choice to learn that it leads nowhere |
| A misspelled word is corrected only if no open job contains it | A rare but correct word is never changed |
| The spelling list comes from published titles, skills, companies and cities | A correction always leads towards something on the site, and drafts stay private |
| Pay is filtered within one currency and one period, with no conversion | A guessed exchange rate would make the filter wrong |
| An empty result says which part to remove, and what that would show | A dead end becomes a next step |
| The search form works without JavaScript | It is a plain form, improved when scripts load |
| Pay is stored in the smallest unit of its currency | Decimal fractions cannot hold most prices exactly |
| Dollars are shown as US$, CA$ or A$ | A plain $ would be a guess on an international site |
| Lists settle equal dates by id | Otherwise a job could appear on two pages, or on none |
| Every page asks search engines to stay away | Google does not allow listings for invented jobs |
| Every company function takes the signed-in member first, and gets the company from there | No address or form can choose another company |
| A job of another company gives the same "not found" as a missing one | The answer does not reveal that the job exists |
| The database links a hiring manager to a job through the company | Even a mistake in the code cannot join two companies |
| One account belongs to one company, by a database rule | There is never a question about which company a person is acting for |
| Sessions are read from the database on every request | A removed person loses access at once |
| Saving a job checks its version | An old form cannot overwrite newer work |
| Closing is final, by a database rule | People may already have applied. A company copies the job instead |
| An invitation keeps only a fingerprint of its link | A stolen copy of the table cannot be used to join |
| A new address ends in random letters | A guessed address could already be stored as "not found" |
| The site can be built without a database | Building needs no passwords |

## Run it locally

You need Node.js 22 and PostgreSQL 16.

```
npm ci
copy .env.example .env          (on macOS or Linux: cp .env.example .env)
npm run db:create
npm run db:migrate
npm run db:sample
npm run dev
```

Open http://localhost:5690.

`.env.example` expects PostgreSQL on port 5441. Change both addresses in `.env` if yours is elsewhere. `db:create` makes one user and five databases: one to work in and four for tests and measurements.

Use `npm ci`, not `npm install`. After changing a package in `package.json`, run `npm run fresh-lock` and then `npm ci`. A fault in npm can otherwise leave out files that the test tool needs.

Run `npm run db:sample` again at any time to move the closing dates forward.

## How search works

A trigger keeps a search column on each job. Title words count most, then skills, then company and city, then the description. Typed words match the start of a word's stem, so "accounting" also finds "accountant". `src/db/search.ts` builds the queries and `drizzle/0001_search.sql` holds the trigger.

On 20,000 generated jobs, 95 of 100 searches took 80 milliseconds or less on a laptop. [docs/measurements.md](docs/measurements.md) has the details and limits.

## The company area

Open http://localhost:5690/employers and create an account. Any address ending in `example.com` works, because no email is sent.

| Role | Can do |
|---|---|
| Owner | Everything, including the team and company details |
| Recruiter | Writes, publishes, closes and copies jobs, and chooses their hiring managers |
| Hiring manager | Sees only the jobs they are chosen for |

`src/company` holds the rules. Better Auth handles passwords and sessions, and the team rules are our own.

**Not there yet:** email arrives in stage 4. Until then an owner sends the invitation link by hand, email addresses are not confirmed, a forgotten password cannot be reset, and registering tells you if an address already has an account.

The area opens only when `COMPANY_AREA` is `on`. A server also needs `SITE_URL` and its own `BETTER_AUTH_SECRET`.

## Put it online

`Dockerfile` builds one image, `render.yaml` sets it up on Render, and [docs/go-live.md](docs/go-live.md) has the steps. To try the finished build here, run `npm run build` and then `npm start`.

## Checks

```
npm run format:check
npm run lint
npm run types
npm test
npm run build
npm run test:e2e
```

`npm test` covers the rules and the database. `npm run test:e2e` opens the finished build in a browser, at desktop and phone size, and includes accessibility checks. Run `npx playwright install chromium` once first, or set `TEST_BROWSER_PATH` in `.env` to a Chromium you already have.
