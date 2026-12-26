# Plainrole

A job site and hiring tool. Every job shows its pay, place, hours and closing date first, always in the same order.

It shows real jobs from [Himalayas](https://himalayas.app) and [Jobicy](https://jobicy.com) (remote) and from [Teaching Vacancies](https://teaching-vacancies.service.gov.uk) (schools in England, on site), where people apply on those sites. Companies will also post their own jobs here, and people will apply to those with a CV, without an account.

**Live site:** https://plainrole.onrender.com (it sleeps when nobody visits, so the first page can take about a minute)

**Status:** stages 1 to 7 and 9 of 10 are built. Visitors can search real jobs by kind of work and by where the work happens. Companies can sign in, invite a team, and write, publish and close jobs. People can apply to those jobs with a private CV, and the company reviews them, emails them and sets interview times. Visitors can ask for job alerts by email. Administrators approve companies, hide jobs and deal with reports. The company area and applying stay switched off on the live site until the launch list in the plan is finished. [PLAN.md](PLAN.md) lists what comes next and the rules every part follows.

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
| An email to an applicant waits 30 minutes, and is checked again before it goes | A wrong click can be undone, and nobody gets news that is no longer true |
| A job alert starts only after a button in an email, and stopping it deletes the address | Nobody can sign up a stranger, and nothing is kept that is not needed |
| AI training jobs are listed only when somebody picks them | They arrive by the hundred and would bury everything else |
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
| Every look at an applicant goes through one rule: right company, right role, chosen for the job, address confirmed | A new page cannot forget a check |
| A CV goes through our server, not through a link to storage | There is no link that can be passed on |
| Access is checked again after the file arrives, together with writing the record | Nobody gets a file without a record, or after losing access |
| A move names the step that the person deciding saw | A colleague's decision is never overwritten |
| Applicants see a move after 30 minutes | A wrong click can be undone before it hurts somebody |
| Hiring managers write notes but do not move applicants | A move is a promise to a person, and will send an email later |
| The same job on two platforms is shown once | Nobody reads or applies twice. The copy we had first stays |
| Administrators are named in the settings of the server, not in the accounts table | A fault in the company area cannot make somebody an administrator |
| "Approved" and "not hidden" are part of the one rule for what the public sees | A new page cannot forget them |
| Every administrator decision needs a reason and is written down | Others can check it later, and a blocked company is told why |
| A changed company name needs a new approval | An approved company cannot turn into a famous one |
| Administrators cannot see applicants or CVs | They do not need them to do this work |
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

`.env.example` expects PostgreSQL on port 5441. Change both addresses in `.env` if yours is elsewhere. `db:create` makes one user and eight databases: one to work in and seven for tests and measurements.

Use `npm ci`, not `npm install`. After changing a package in `package.json`, run `npm run fresh-lock` and then `npm ci`. A fault in npm can otherwise leave out files that the test tool needs.

`npm run db:sample` loads invented companies and jobs for work on your own computer. Run it again to move the closing dates forward. The live site never loads them, and removes any that it finds when it starts.

To see real jobs instead, set `OUTSIDE_JOBS=himalayas,jobicy,teaching-vacancies` in `.env`. Do not use both at once, so that real and invented jobs are never mixed.

## How search works

A trigger keeps a search column on each job. Title words count most, then skills, then company and city, then the description. Typed words match the start of a word's stem, so "accounting" also finds "accountant". `src/db/search.ts` builds the queries and `drizzle/0001_search.sql` holds the trigger.

On 20,000 generated jobs, 95 of 100 searches took 69 milliseconds or less on a laptop. [docs/measurements.md](docs/measurements.md) has the details and limits.

## Where the outside jobs come from

Each platform has a worker that reads its public list at most once every 20 hours, one request a second. No keys are needed. Every job names its platform, links to it and sends people there to apply.

| Platform | Jobs | How we check that an older job is still open |
|---|---|---|
| [Himalayas](https://himalayas.app/api) | Remote | One question for each job |
| [Jobicy](https://github.com/Jobicy/remote-jobs-api) | Remote, the last week | One question for up to 100 jobs |
| [Teaching Vacancies](https://teaching-vacancies.service.gov.uk/pages/terms-and-conditions) | Schools and colleges in England, on site | One question for each job |

- Jobs without pay, with an unknown country, or already closed are left out.
- "Worldwide" jobs that accept only some time zones are left out too, because they are not really worldwide.
- A job that another platform brought already is left out: same employer, same title and a shared country.
- The 1,500 best matches of each remote platform are kept: worldwide jobs first, then the newest. For schools, the newest 600.
- A closed job is deleted, not archived. So is one that could not be checked for 3 days.
- When a title says "part time" and the platform says full time, the title wins.
- The kind of work is worked out from the title by rules in `src/lib/categories.ts`. It can be wrong.
- Schools write pay in their own words. Only a clear amount is read, the words are shown too, and a job that can be full or part time is left out. No level is given, so none is shown.
- The school jobs are reused under the [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), which each of their pages says. Its terms forbid charging for hiring through them.
- Freelance work that trains AI has its own category. Lists, counts, the home page and alerts leave it out unless that category is picked. It is recognised by title, by a list of companies and by what the advert says, so it can be wrong.

Remote jobs come from two platforms, and on-site jobs from schools and from companies that post here. No source of charity or NGO jobs was found that both allows reuse and states pay and a closing date. `src/sources` holds all of it. A new platform needs one file that turns its jobs into our form, and a line in `names.ts` and `instrumentation.ts`.

A sleeping server reads nothing, so `.github/workflows/daily-jobs.yml` visits `/healthz/jobs` every morning and waits until each platform has been read. GitHub emails the owner when that fails.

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
| Recruiter | Writes, publishes, closes and copies jobs, chooses their hiring managers, and moves applicants from step to step |
| Hiring manager | Reads CVs and writes notes, only for the jobs they are chosen for |

`src/company` holds the rules. Better Auth handles passwords and sessions, and the team rules are our own.

The area opens only when `COMPANY_AREA` is `on`. A server also needs `SITE_URL`, its own `BETTER_AUTH_SECRET`, and email.

## Reviewing applicants

Each person is at one step: new, call, interview, offer, hired or turned down. The longest waiting come first. Nobody is scored or ranked.

Each applicant has a history of who moved them, who downloaded the CV and who wrote which note, with the time. A note can be removed by its writer. Nothing else in the history can be changed from the site.

A person who has downloaded a CV has a copy that we cannot take back. The history says who has one.

`src/company/applicants.ts` holds the rules.

## Emails to applicants and interview times

Moving an applicant offers an email, filled in from the company's own words, which the recruiter can change. It goes after 30 minutes. Answers go to the recruiter. Moving the person again, or pressing "Do not send it", stops it.

At the call and interview steps a recruiter can set a time and place. The applicant gets an email after 30 minutes and a reminder the day before, and sees the time on their private page.

## Job alerts

With `ALERTS` set to `on`, a search on the job list can be saved as a daily or weekly email. It starts when the address confirms it. Every email has a link to stop it, and the one-click "Unsubscribe" of mail programs works too. `src/alerts` holds the rules.

## The administrator area

`/admin` exists only when `ADMINS` is set. Make the value in your own terminal with `npm run admin:create`. It asks for a name and a password, shows a key for an authenticator app, and prints one line to paste. The line holds a slow fingerprint of the password, never the password.

An administrator can:

- approve or block a company. Its jobs are public only once it is approved
- read what visitors reported, and hide a job or show it again
- see each daily round of each platform, and start one
- read the log of every decision

Signing in needs the password and a code from the app. A code works once. A session lasts 12 hours. A company may publish 20 jobs in a day.

`src/admin` holds the rules, and `src/reports` the reports from visitors.

## How email works

1. The change and its email are saved together in PostgreSQL. An email can be given a later time.
2. A small worker, in the same process as the site, takes one email at a time and hands it to [Resend](https://resend.com).
3. If that fails, it tries again after 30 seconds, then 2, 8 and 32 minutes, then every hour. It stops when the email would be too late to be useful.
4. If the server stops halfway, the email becomes due again after 2 minutes. The repeat carries the same id, and Resend drops a repeat it has seen in the last 24 hours. No email is tried for longer than 20 hours, so repeats stay inside that time.

"Sent" means that the provider accepted the email. It does not prove that it arrived, and bounced emails are not tracked yet.

Limits: 5 emails of one kind to one address in an hour (15 for the kinds an applicant gets), and 20 invitations from one company in a day. Records are deleted after 30 days, except those in an applicant's history, and accounts that were never confirmed after 7.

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
