# Plainrole: hiring platform

Status: stages 1 (browse) and 2 (search) are built and live at https://plainrole.onrender.com since 25 December 2026. Page speed on the live site is still to be measured.

Plainrole is a made-up job site and hiring tool. Companies post jobs, people apply with a CV, and recruiters move each applicant from first look to decision. Every job shows the same four facts first, in the same order: pay, place, hours and closing date. A job cannot be published without them.

The companies, jobs and applicants are invented. Nobody can get a real job here, and every page says so.

## Who uses it

| Person | What they do | How they get in |
|---|---|---|
| Job seeker | Searches, reads, sets up job alerts | No account |
| Applicant | Applies, follows progress, withdraws | A private link sent by email, no password |
| Recruiter | Posts jobs, reviews applicants, sends emails | Company account |
| Hiring manager | Reviews applicants for the jobs they are assigned to | Company account, invited |
| Company owner | Everything a recruiter does, plus the team and settings | Company account |

A recruiter works for one company. Agencies that recruit for many companies are not planned.

## Why this product

- **Two very different halves.** The public half must be fast and open to everyone. The company half must be private and strict. Joining them safely is the interesting work.
- **CVs are sensitive.** A CV holds a name, an address and a work history, so file handling has to be right.
- **Everyone understands it.** An interviewer has used a job site and needs no introduction.

## What it must prove

| Claim | Proof |
|---|---|
| A CV is seen only by the right people | Tests that try every role, other companies, old links and guessed addresses |
| Search is useful and quick | A fixed list of searches with expected results, and timings on 20,000 generated jobs |
| Emails are not lost, and mistakes can be stopped | Tests that crash the sender at each step and cancel an email before it goes |
| Public pages are fast | Speed measured on a phone profile and published for the home, search and job pages |
| It works for everyone | Search and the full application completed by keyboard, and at phone size |

## The hardest problem: keeping a CV private for its whole life

Putting a file in storage is easy. The hard part is that the right to open it changes: people join and leave teams, applicants withdraw, and files must one day disappear. The rules:

1. Files live in a private bucket under random names. The name holds no person, company or job. Nothing in the bucket has a public address.
2. An upload starts as "unchecked", and nobody at the company can open it. The server checks its size and looks inside it to confirm the type. Only a file that passes can be attached to an application. PDF and Word (`.docx`) are accepted, up to 5 MB.
3. Every time someone opens a CV, the server checks again: same company, right role, assigned to this job if they are a hiring manager, and the application has not been withdrawn.
4. If the answer is yes, the server gives a link that works for 60 seconds and records who opened the file and when. Links are never saved or put in emails.
5. If the answer is no, the reply is "not found". It does not reveal that the file exists.
6. The file downloads. It never opens inside our site, so a harmful file cannot run as part of our pages.
7. Withdrawing blocks new access at once, in the same database change. Deleting the stored file follows, and is tried again until storage confirms it is gone.
8. Each company sets how long applications are kept after a job closes, up to 12 months. The starting value is 6 months. After that, the file and personal details are deleted and only counts remain.
9. A daily check compares the bucket with the database, both ways, to find files that nobody owns and records whose file is missing.

**Limits to be honest about:** a link already handed out can be used by anyone who has it until its 60 seconds end. A downloaded copy is out of our control. Checking a file's type is not a virus scan, and a real service would add one. Deleted details can remain in database backups until those expire.

## The second problem: automatic emails

A wrong or repeated rejection email hurts a real person, so automation has limits.

1. A person makes every decision about an applicant. The system never scores, ranks or rejects anyone.
2. An email is saved in the same database change as the event that caused it. If the change fails, there is no email. If the server crashes, the email is still waiting.
3. Rejection emails wait 30 minutes. Moving the applicant back in that time cancels the email.
4. Just before sending, the system checks that the reason still holds. A withdrawn applicant gets no interview reminder.
5. One event can create only one email of each kind. The database enforces this.
6. Failed emails are tried again with longer waits, then shown to the recruiter as failed.
7. If the server stops after handing an email over but before recording it, the retry could send it twice. The mail provider's repeat protection is used to prevent that where it exists. The case study will say plainly what is and is not guaranteed.
8. Links in emails open a page with a button. Mail scanners open links by themselves, so opening one must never confirm, withdraw or unsubscribe.

## Technology

| Part | Choice | Reason |
|---|---|---|
| Website and server | Next.js, React, TypeScript | One codebase for fast public pages and the private area, and the other projects do not use it |
| Public pages | Job and company pages are stored ready-made and refreshed when a job changes | Most visits need no database work |
| Database | PostgreSQL | Search, permissions data and waiting emails stay in one place and change together |
| Database access | Drizzle, with SQL migrations kept in the project | Stays close to SQL, which search needs. It has not reached version 1, so its version is fixed |
| Search | PostgreSQL full-text search, plus `pg_trgm` for spelling mistakes | Enough for this size, with no second system to keep in step |
| Company sign-in | Better Auth, with sessions in our own database | Password handling should not be written by hand, and access can be ended at once |
| Files | Neon Object Storage, private bucket | Works with standard S3 tools, sits beside the database and has 5 GB on the free plan |
| Background work | A table of waiting work in PostgreSQL and a small worker | No Redis to host. The webhook project will show Redis and queues |
| Email | A mail provider's web API, behind one small interface | Render's free servers block the usual mail ports |
| Tests | Vitest for rules, Playwright for the browser, a real PostgreSQL for both | Permission and search tests mean little against a fake database |
| Hosting | One Docker image on Render, Neon in Frankfurt | Same setup as Tidebill |

Exact versions are chosen when stage 1 starts. On this computer, files are kept in a local folder outside the public site, behind the same rules, because Docker is not available. The real bucket is tested before uploads go live.

**To test early:**

- **Memory.** Render's free server has 512 MB. Next.js and the worker must both fit.
- **Waking up.** A free server sleeps after 15 minutes without visitors and takes about a minute to wake. Waiting emails and clean-up also pause, then catch up. Speed results will be measured on an awake server and say so.
- **Shared hours.** Render's 750 free hours a month are shared by every service in the account, including Tidebill.
- **Upload limits.** Confirm that Neon refuses a file that is too large or does not match its agreed fingerprint. If it does not, uploads pass through our server instead.
- **Automatic deletion.** Neon stores expiry rules for files but does not act on them, so our own worker does the deleting.
- **TypeScript.** Confirm that the newest version works with Next.js before choosing it.

## How search works

- Words match the job title most strongly, then the skills, the company and the description.
- Small spelling mistakes still find results. "Acountant" finds accountants.
- Filters: place, remote, hours, type of contract, level, pay and date posted. Each choice shows how many jobs it would leave.
- Places are plain city and country names. There is no map and no distance search.
- Pay is compared only within one currency and one period. Nothing is converted, because a guessed exchange rate would make the filter wrong.
- The search is part of the page address, so it can be shared, and the back button works.
- Closed and expired jobs never appear, even if a background job is late.
- An empty result suggests which filter to remove.

## Speed targets

Measured with Lighthouse's phone settings on the live site, using the middle of five runs:

| Measure | Target |
|---|---|
| Main content visible (LCP) | 2.5 seconds or less |
| Page movement while loading (CLS) | 0.1 or less |
| Search answer from the database, 20,000 jobs, 95 of 100 searches | 100 milliseconds or less, on this computer |

These are goals, not results. The case study will publish what is measured, including any target that is missed.

## Stages

Each stage ends with passing tests, a browser check at desktop and phone size, and interview notes.

| Stage | What gets built | Main skill shown |
|---|---|---|
| 1. Browse | Job list, job pages, company pages, sample data, automated checks | Data modelling, server rendering, stored pages |
| 2. Search and go live | Search, filters with counts, shareable addresses, first live version | PostgreSQL search, web performance, deployment |
| 3. Company area | Accounts, team roles, invitations, writing, publishing and closing jobs | Permissions, company data separation, refreshing stored pages |
| 4. Apply | Application form, private CV upload, email confirmation, private progress page | File security, form design, reliable email |
| 5. Review | Applicant stages, notes, opening CVs, hiring manager access, log of who opened what | Access rules, two people editing at once, activity history |
| 6. Email automation | Templates, delayed sending, undo, interview reminders, job alerts, unsubscribe | Background work, retries, failure handling |
| 7. Privacy | Withdrawal, a copy of your data, keeping periods, deletion, storage check | Data lifecycle, clean-up that can be proved |
| 8. Finish | One-click demo, speed, accessibility and security checks, case study | Running a finished product |

The site goes live after stage 2, so there is something to show early. Uploads are not live until stage 4 and its demo limits are both finished.

## Rules that hold in every stage

- Every company record is read through one shared function that takes the company from the session, never from the page address.
- Hiding a button is not security. Every action checks permission on the server.
- Each job has fixed states: draft, open, closed. Closing cannot be undone. A company copies the job to reopen it.
- A stored page may be a moment out of date, so the server checks that the job is still open when someone applies.
- One person can apply to a job once, by confirmed email address. The database enforces it. The page never tells a stranger that an address has already applied.
- An application counts only after the email address is confirmed. Unconfirmed ones are deleted after 24 hours, with their files.
- An application keeps the job title and questions as they were on the day.
- If two recruiters move the same applicant, the second is told what changed instead of overwriting it.
- Applicant details, file links and email contents never appear in logs or error reports.
- Private pages are never stored in the shared page cache.
- Times are stored in UTC. A closing date ends at midnight in the time zone chosen for the job, and the page names it.

## Public demo

The demo must be useful without storing anybody's personal details.

- **Applying:** a made-up applicant is filled in and cannot be edited. Visitors choose one of three sample CVs and pick ready-made answers. There is no file picker and no free text.
- **The server enforces this.** In demo mode it accepts only the three sample files, checked by fingerprint, and only the ready-made answers. Changing the page in the browser does not get around it.
- **Company area:** one click gives the visitor their own small copy of a made-up company. They can move applicants, schedule emails and undo them without affecting other visitors. Notes and email text come from ready-made choices.
- **Copies are temporary.** They are deleted after two hours, are limited in number and never appear in public search.
- **No email is sent.** An outbox page shows what would have gone out.
- **Registration is off,** and so are invitations and job alerts to real addresses.
- **What is stored:** one cookie that keeps the demo open. Search words are not saved. The hosting company may keep normal connection records, and the privacy page will say so.
- **Not a real job site.** A line on every page says the jobs are invented. Google does not allow postings for fake jobs, so every page asks search engines not to list it. The job details that search engines read are still built, and are checked with a validator instead.

Asking not to be listed lowers the search score in Lighthouse. The README will explain why.

## Design

**Idea:** a job advert reduced to what people need to decide. The writing and the four facts do the work, with no stock photos of smiling offices.

**The memorable part:** the fact line. Pay, place, hours and closing date sit in the same four positions on every result, job page, application and email. People learn it once, then compare jobs by running an eye down a column.

| Use | Colour | Contrast on white | Contrast on tint |
|---|---|---|---|
| Text | Aubergine `#2A1633` | 16.6 to 1 | 14.9 to 1 |
| Quiet text | Heather `#6A5872` | 6.4 to 1 | 5.7 to 1 |
| Buttons and links | Plum `#7A1F5C` | 9.6 to 1 | 8.6 to 1 |
| Errors | Red `#B42318` | 6.5 to 1 | 5.9 to 1 |
| Success | Green `#17714F` | 5.9 to 1 | 5.3 to 1 |
| Edges of form fields | Dusk `#8C7A94` | 3.9 to 1 | 3.5 to 1 |
| Soft background | Tint `#F6F1F8` | | |

A highlight such as "Closes tomorrow" is Aubergine text on Peach `#FF9E7A`, at 8.2 to 1.

These were calculated with the standard WCAG formula and rounded down. All text passes the 4.5 to 1 minimum, and field edges pass the 3 to 1 minimum for controls. Meaning is never shown by colour alone.

**Type:** Young Serif for headings and Hanken Grotesk for everything else, served from our own site. Figures line up in columns so pay is easy to compare.

**Search page**

```
+------------------------------------------------------------+
| These jobs are invented. This is a demonstration.          |
+------------------------------------------------------------+
| Plainrole            Jobs   Companies   For employers      |
+------------------------------------------------------------+
| [ Job title or skill        ] [ City or country ] [Search] |
+---------------+--------------------------------------------+
| Hours         |  42 jobs                   Newest first v  |
| [x] Full (31) |--------------------------------------------|
| [ ] Part (11) |  Payroll Accountant                        |
| Remote        |  Fennimore & Dray                          |
| [ ] Yes  (17) |  £38,000-44,000 | Leeds | Full | 14 Jan    |
| Pay           |--------------------------------------------|
| [GBP] [from ] |  Support Team Lead                         |
| Level         |  Oakhollow Software                        |
| [ ] Entry (9) |  €46,000-52,000 | Remote | Full | 20 Jan   |
+---------------+--------------------------------------------+
```

**Job page**

```
+------------------------------------------------------------+
|  Payroll Accountant                                        |
|  Fennimore & Dray                                          |
+--------------+--------------+--------------+---------------+
| Pay          | Place        | Hours        | Closes        |
| £38-44,000   | Leeds        | Full time    | 14 January    |
+--------------+--------------+--------------+---------------+
|  What you will do                          | [ Apply ]     |
|  What you need                             | About 5 min   |
|  How we decide: 1 call, 1 interview        | CV needed     |
+--------------------------------------------+---------------+
```

**Company area**

```
+------------------------------------------------------------+
|  Payroll Accountant     New 12 | Call 4 | Interview 2      |
+---------------------------+--------------------------------+
|  Ama Example    2 days    |  Ama Example                   |
|  Jon Sample     3 days    |  [ Open CV ]  opened by 2      |
|  Lena Madeup    5 days    |  Answers | Notes | Emails      |
|                           |  Rejection email in 28 min     |
|                           |  [ Undo ]                      |
+---------------------------+--------------------------------+
```

The company area uses a list and a detail panel, not cards that must be dragged. It works by keyboard and shows more people at once. On phones, filters open in a panel, the fact line becomes two rows of two, and "Apply" stays within reach at the bottom.

## Name

**Plainrole** is the suggested name. It is short, easy to spell and says what the site does: jobs described plainly.

Checked on 24 December 2026: `plainrole.com` was not registered, the GitHub name `plainrole` was not taken, and one web search found no business with this name. That search did show Plain, a customer support software company, which has a similar name in a different field. This is not a trademark check. Do one before using the name for a real business.

Other names that were free in the same domain and GitHub check: Tallyrole, Nookhire, Shortlatch.

## Not planned

Agencies, payment for adverts, scoring or ranking applicants, reading CVs automatically, searching inside CVs, a database of candidates open to all companies, chat, video interviews, calendar connections, maps, importing jobs from other sites, several languages and a mobile app.

## Sample data

- **Public site:** about 12 companies and 120 jobs across offices, shops, software, design, finance and hospitality, in several countries and currencies. Company names are checked with a web search before use.
- **Company area:** one company with 4 jobs and about 30 applicants at different stages, with a few weeks of history.
- **CVs:** three sample files written for this project, with invented people, `example.com` addresses and no photos.
- **Search test:** 20,000 generated jobs, used only on this computer.

Closing dates are worked out from the day the data is loaded and refreshed regularly, so the demo never looks abandoned.

## Sources

Checked on 24 December 2026:

- [Google's rules for job postings](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- [Render's free plan](https://render.com/docs/free)
- [Neon Object Storage overview](https://neon.com/docs/storage/overview) and [S3 compatibility](https://neon.com/docs/storage/s3-compatibility)
- [Self-hosting Next.js](https://nextjs.org/docs/app/guides/self-hosting)
