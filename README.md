# Plainrole

A job site and hiring tool. Every job shows its pay, place, hours and closing date first, always in the same order.

It shows real remote jobs from [Himalayas](https://himalayas.app), where people apply on that site. Companies will also post their own jobs here, and people will apply to those with a CV, without an account.

**Live site:** https://plainrole.onrender.com (it sleeps when nobody visits, so the first page can take about a minute)

**Status:** stage 5 of 10. Visitors can search real jobs by kind of work and by where the work happens. Companies can sign in, invite a team, and write, publish and close jobs. People can apply to those jobs with a private CV. The company area and applying stay switched off on the live site until the launch list in the plan is finished. [PLAN.md](PLAN.md) lists what comes next and the rules every part follows.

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
| Every page asks search engines to stay away until launch | The site is not ready for the public yet |
| Jobs from another site carry no job data for search engines | That site does not allow its jobs to be passed on |
| Every company function takes the signed-in member first, and gets the company from there | No address or form can choose another company |
| A job of another company gives the same "not found" as a missing one | The answer does not reveal that the job exists |
| The database links a hiring manager to a job through the company | Even a mistake in the code cannot join two companies |
| One account belongs to one company, by a database rule | There is never a question about which company a person is acting for |
| Sessions are read from the database on every request | A removed person loses access at once |
| Saving a job checks its version | An old form cannot overwrite newer work |
| Closing is final, by a database rule | People may already have applied. A company copies the job instead |
| An invitation keeps only a fingerprint of its link | A stolen copy of the table cannot be used to join |
| Confirming an address asks for the password as well as the link | Otherwise a stranger could register your address and wait for you to confirm it |
| Opening a link from an email never changes anything | Mail scanners open links by themselves |
| Registering and asking for a password answer the same for a known and an unknown address | A stranger cannot find out who has an account |
| An email is saved together with the change that caused it, and sent afterwards | A failed change sends nothing, and a crash loses nothing |
| The text of a waiting email is locked, and wiped once sent | It can hold a private link |
| The sender sleeps until the next email is due | Asking every few seconds would keep the database awake all month |
| Stored pages are thrown away twice, 8 seconds apart | A page that was being made during a change could otherwise keep the old facts |
| A new address ends in random letters | A guessed address could already be stored as "not found" |
| The site can be built without a database | Building needs no passwords |
| Only outside jobs that state their pay are taken | Pay is the first thing this site promises to show |
| A missing fact in an outside job says "Not given" | A guess would look like a fact |
| "Remote" names the countries, or says worldwide | "Remote" alone often hides a country limit that people find out about late |
| A job stores its kind of work, and the category follows from it | The two can never disagree |
| Outside descriptions are turned into plain lines | Nothing written on another site can run as part of our pages |
| A CV is scanned only after its email address is confirmed | Strangers cannot use up the scanner |
| The file is recorded before it is stored, and forgotten after it is deleted | A crash can never leave a CV that nobody knows about |
| Applying twice shows the same page as applying once | A stranger cannot find out who has applied. Only the inbox is told |
| The site refuses to start if applying is on without storage and a scanner | A forgotten setting cannot let unchecked files in |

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

`.env.example` expects PostgreSQL on port 5441. Change both addresses in `.env` if yours is elsewhere. `db:create` makes one user and seven databases: one to work in and six for tests and measurements.

Use `npm ci`, not `npm install`. After changing a package in `package.json`, run `npm run fresh-lock` and then `npm ci`. A fault in npm can otherwise leave out files that the test tool needs.

`npm run db:sample` loads invented companies and jobs for work on your own computer. Run it again to move the closing dates forward. The live site never loads them, and removes any that it finds when it starts.

To see real jobs instead, set `OUTSIDE_JOBS=himalayas` in `.env`. Do not use both at once, so that real and invented jobs are never mixed.

## How search works

A trigger keeps a search column on each job. Title words count most, then skills, then company and city, then the description. Typed words match the start of a word's stem, so "accounting" also finds "accountant". `src/db/search.ts` builds the queries and `drizzle/0001_search.sql` holds the trigger.

On 20,000 generated jobs, 95 of 100 searches took 86 milliseconds or less on a laptop. [docs/measurements.md](docs/measurements.md) has the details and limits.

## Where the outside jobs come from

A worker reads the public [Himalayas API](https://himalayas.app/api) at most once every 20 hours, one request a second. It needs no key. Every job names Himalayas, links to it and sends people there to apply.

- Jobs without pay, with an unknown country, or already closed are left out.
- "Worldwide" jobs that accept only some time zones are left out too, because they are not really worldwide.
- The 1,500 best matches are kept: worldwide jobs first, then the newest.
- A job that has gone from Himalayas is deleted. So is one that could not be checked for 3 days.
- The kind of work is worked out from the title by rules in `src/lib/categories.ts`. It can be wrong.

Himalayas lists remote jobs only. On-site and hybrid jobs come from companies that post here. `src/sources` holds all of it.

## How applying works

1. A person sends a name, an email address, a CV (PDF or Word, up to 5 MB) and answers to the company's questions. No account is needed.
2. The server checks the size and looks inside the file to confirm its type.
3. An email asks the person to confirm. Unconfirmed applications are deleted after 24 hours, with their files.
4. After that the CV is scanned for viruses. A harmful file is deleted, and the person is asked for another.
5. The link in the email then shows how the application is going.

On your own computer, files go to `.files` and a stand-in scanner accepts everything except the standard test virus. A live server refuses both, and needs S3-compatible storage and [Scanii](https://www.scanii.com).

**Known limit:** anyone who has the private link can open the progress page. It cannot be cancelled until withdrawing is built in stage 8.

## The company area

Open http://localhost:5690/employers and create an account. Any address ending in `example.com` works. Emails are not sent. They are written to the `.mail` folder, and you can open the `.html` files in a browser.

| Role | Can do |
|---|---|
| Owner | Everything, including the team and company details |
| Recruiter | Writes, publishes, closes and copies jobs, and chooses their hiring managers |
| Hiring manager | Sees only the jobs they are chosen for |

`src/company` holds the rules. Better Auth handles passwords and sessions, and the team rules are our own.

The area opens only when `COMPANY_AREA` is `on`. A server also needs `SITE_URL`, its own `BETTER_AUTH_SECRET`, and email.

## How email works

1. The change and its email are saved together in PostgreSQL.
2. A small worker, in the same process as the site, takes one email at a time and hands it to [Resend](https://resend.com).
3. If that fails, it tries again after 30 seconds, then 2, 8 and 32 minutes, then every hour. It stops when the email would be too late to be useful.
4. If the server stops halfway, the email becomes due again after 2 minutes. The repeat carries the same id, and Resend drops a repeat it has seen in the last 24 hours. No email is tried for longer than 20 hours, so repeats stay inside that time.

"Sent" means that the provider accepted the email. It does not prove that it arrived, and bounced emails are not tracked yet.

Limits: 5 emails of one kind to one address in an hour, and 20 invitations from one company in a day. Records are deleted after 30 days, and accounts that were never confirmed after 7.

`src/email` holds all of it.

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
