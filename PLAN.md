# Plainrole: job site and hiring tool

**Status, 26 December 2026:** this plan was rewritten for a real launch and approved. Stages 1 to 7 and 9 are built. The live site at https://plainrole.onrender.com runs stages 1 to 6 and 9 and shows real remote jobs; stage 7 and the jobs in schools are not published yet. The company area, applying, reviewing and job alerts stay switched off there until launch.

Plainrole is a job site and hiring tool for real companies and real applicants. Companies post jobs, people apply with a CV, and recruiters move each applicant from first look to decision. Every job shows the same four facts first, in the same order: pay, place, hours and closing date. A job cannot be published without them.

## What changed, and why

The first plan was a demonstration with invented companies. The aim is now a site that people can depend on.

| Before | Now |
|---|---|
| Invented companies and jobs | Real ones. Invented data stays on our own computers, for tests |
| A notice on every page, and hidden from search engines | The notice goes with the invented jobs, now. Search engines are let in at launch |
| One-click demo with sample CVs | Dropped |
| No email sent | Real email, so accounts can be confirmed and passwords reset |
| Nobody checks who posts | A person approves each new company before its first job is public |
| Privacy near the end | Privacy is finished before the first real applicant |
| Free hosting that sleeps | Paid hosting that stays awake, with backups that have been tested |

**One rule:** the live site never shows an invented job, because someone could spend an evening applying for it. It removes any that it finds when it starts.

**Real jobs before launch:** you asked for real jobs and real applying. Real remote jobs come from Himalayas and Jobicy, whose rules allow other sites to show them, and people apply there. The site needs no CVs for that. Our own application form is for companies that post here, and opens at launch.

## Who uses it

| Person | What they do | How they get in |
|---|---|---|
| Job seeker | Searches, reads, sets up job alerts | No account |
| Applicant | Applies, follows progress, withdraws | A private link sent by email, no password |
| Recruiter | Posts jobs, reviews applicants, sends emails | Company account |
| Hiring manager | Reads CVs and writes notes for the jobs they are assigned to. A recruiter decides | Company account, invited |
| Company owner | Everything a recruiter does, plus the team and settings | Company account |
| Site administrator | Approves companies, handles reports, removes harmful jobs. Cannot open CVs | Separate role, with a second sign-in step |

A recruiter works for one company. Agencies that recruit for many companies are not planned.

## Why this product

- **Job adverts often hide what matters.** Plainrole refuses to publish one without pay, place, hours and a closing date. That promise is the reason to choose it.
- **The two halves need each other.** The public half must be fast and open to everyone. The company half must be private and strict.
- **People are treated fairly.** Nobody is scored or rejected by software, and every applicant can see where they stand.

## Settle these before launch

Code cannot answer these. The first two can stop the launch, so start them now, while the building goes on.

| Question | What is known | Who |
|---|---|---|
| Does the site need a licence as a private employment agency in Ghana? | Labour Act 651 defines one as a company that "acts as an intermediary" to find work for people or workers for employers. Section 7 allows only a company with a licence to run one. Nothing found says how this applies to a job website | You, with a lawyer or the Labour Department |
| Which data protection registration is needed? | Ghana's Act 843 requires anyone who decides how personal data is used to register with the Data Protection Commission. Data would be stored in Germany, so ask about that too | You, with a lawyer |
| Who is legally responsible for an application: Plainrole, the company, or both? | It decides what the terms and the privacy policy must say | Lawyer |
| Which country or city comes first? | This plan assumes Ghana. A second country brings its own rules | You |
| Which companies will post first? | The aim is 5 to 10 that agree before launch. A job site with no jobs helps nobody | You |
| Is the name free to use? | No trademark check has been done | You |

**If the licence turns out to be a barrier,** ask about a narrower product: hiring software where each company has its own jobs page, without a shared job list. Most of the code would stay. It would also avoid launching an empty job list. Whether it changes the legal answer is for the lawyer.

## What it must prove

| Claim | Proof |
|---|---|
| A CV is seen only by the right people | Tests that try every role, other companies, old links and guessed addresses |
| A scam job is hard to post and quick to remove | Tests that a job stays hidden until its company is approved, and that blocking a company hides all its jobs at once |
| Search is useful and quick | A fixed list of searches with expected results, and timings on 20,000 generated jobs |
| Emails are not lost, and mistakes can be stopped | Tests that crash the sender at each step and cancel an email before it goes |
| Public pages are fast | Speed measured on a phone profile and published for the home, search and job pages |
| It works for everyone | Search and the full application completed by keyboard, and at phone size |

## The hardest problem: keeping a CV private for its whole life

Putting a file in storage is easy. The hard part is that the right to open it changes: people join and leave teams, applicants withdraw, and files must one day disappear. The rules:

1. Files live in a private bucket under random names. The name holds no person, company or job. Nothing in the bucket has a public address.
2. An upload starts as "unchecked", and nobody at the company can open it. The server checks its size and looks inside it to confirm the type. Only a file that passes can be attached to an application. PDF and Word (`.docx`) are accepted, up to 5 MB. It must also pass a virus scan.
3. Every time someone opens a CV, the server checks again: same company, right role, assigned to this job if they are a hiring manager, and the application has not been withdrawn.
4. If the answer is yes, the server fetches the file, checks again, records who opened it and when, and hands it over. The first plan was a link that works for 60 seconds. Sending the file through our server is stricter, because there is no link to pass on.
5. If the answer is no, the reply is "not found". It does not reveal that the file exists.
6. The file downloads. It never opens inside our site, so a harmful file cannot run as part of our pages.
7. Withdrawing blocks new access at once, in the same database change. Deleting the stored file follows, and is tried again until storage confirms it is gone.
8. Each company sets how long applications are kept after a job closes, up to 12 months. The starting value is 6 months. After that, the file and personal details are deleted and only counts remain.
9. A daily check compares the bucket with the database, both ways, to find files that nobody owns and records whose file is missing.

**Limits to be honest about:** a downloaded copy is out of our control. A virus scan finds known threats and can miss new ones. Deleted details can remain in database backups until those expire.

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
| Virus scan | Scanii, a scanning service in the EU | It needs no extra memory. Each CV is sent to it, see below |
| Outside jobs | The public lists of Himalayas and Jobicy | Free, no key, and their rules allow this use |
| Hosting | One Docker image on Render, Neon in Frankfurt | Works today. Moves to paid plans at launch |
| Error alerts | Chosen in stage 10 | Someone must know when the site breaks. Personal details are removed first |

**The virus scan is a real decision.** ClamAV is free and keeps CVs on our own server, but its makers recommend 3 GB of memory or more. On Render that means a 4 GB server, listed at $85 a month. A scanning service costs less to run, but each CV is sent to another company, which the privacy policy must name. Stage 5 compared both and chose a service, [Scanii](https://www.scanii.com/pricing): $49 a month for 1,000 files, or $9.99 on a smaller plan if they accept us. It has an address in the EU and says that it [deletes each file after scanning](https://docs.scanii.com/article/122-security-overview), and keeps the result for up to 400 days. We do not send the file's name. No account exists yet, and it has not been tested with the real service.

On this computer, files are kept in a local folder outside the public site, behind the same rules, because Docker is not available. The real bucket is tested before uploads go live.

**To test early:**

- **Memory.** The smallest paid server also has 512 MB. Next.js and the worker must both fit. The site used 160 MB in a light test with the company area on.
- **Visitor addresses.** Sign-in limits count tries for each visitor address. Render adds to the usual header without clearing it, so a visitor can fake that one. Use the header that Cloudflare sets in front of Render, and confirm it on the live site.
- **Email delivery.** Confirm that messages reach Gmail, Outlook and Yahoo inboxes and not their spam folders. This needs a domain. Track bounced emails before the private trial.
- **Upload limits.** Confirm that Neon refuses a file that is too large or does not match its agreed fingerprint. If it does not, uploads pass through our server instead.
- **Automatic deletion.** Neon stores expiry rules for files but does not act on them, so our own worker does the deleting.

## How search works

- Words match the job title most strongly, then the skills, the company and the description.
- Small spelling mistakes still find results. "Acountant" finds accountants.
- Filters: kind of work (16 categories, each with narrower kinds), place, where the work happens, hours, type of contract, level, pay and date posted.
- Where the work happens has four choices: on site, hybrid, remote in named countries, and remote worldwide. Choosing a country also finds remote jobs open to people there.
- Each choice shows how many jobs it would leave.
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

Each stage ends with passing tests, a browser check at desktop and phone size, and interview notes. Each one needs your approval before it starts.

| Stage | What gets built | Why it is here |
|---|---|---|
| 1. Browse | Job list, job pages, company pages | Built |
| 2. Search | Search, filters with counts, first live version | Built |
| 3. Company area | Accounts, roles, invitations, writing, publishing and closing jobs | Built, switched off on the live site |
| 4. Email and accounts | Confirming addresses, password reset, invitations by email, a reliable list of waiting emails | Built, tested without a real provider |
| 5. Apply | Application form, private CV upload, virus scan, confirmation, private progress page. Also real jobs, categories and kinds of remote work | Built. Applying is switched off on the live site. Not tested with real storage, scanner or email |
| 6. Review | Applicant stages, notes, opening CVs, hiring manager access, log of who opened what | Built, switched off on the live site |
| 7. Automatic emails | Templates, delayed sending, undo, interview reminders, job alerts, unsubscribe | Saves recruiters time, safely |
| 8. Privacy | Withdrawal, a copy of your data, keeping periods, deletion, storage check, account deletion | Must exist before real CVs arrive |
| 9. Trust and safety | Administrator area, company approval, reporting a job, blocking a company, limits on posting | Built early, because you asked for it. The area opens once `ADMINS` is set |
| 10. Launch | Paid hosting, own domain, backups restored as a test, alerts, security review, private trial, then opening | See the launch list |

No real CV is accepted before stages 5, 8 and 9 are finished.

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

## Keeping people safe

**From scams**

- A new company can write jobs at once, but the first one goes public only after an administrator approves the company.
- The administrator sees the company name, website, email domain and first job, and records why they said yes or no. Free email addresses need extra proof.
- Changing the company name after approval sends it back for a new check.
- Every job has a "Report this job" link. No account is needed, and reports are limited for each visitor.
- Blocking a company hides all its jobs in one step and stops its team from opening applicant details.
- The site never asks applicants for money, bank details or identity documents, and says that no employer here should.

**With personal details**

- Only what is needed is collected: name, email, CV and the answers to the company's questions. A phone number is optional.
- Questions about health, religion, family, ethnic group and similar subjects are not allowed. Companies are told so, and reports are checked.
- Administrators can remove a job or a company, but cannot open CVs.
- The privacy policy lists every company that handles the data for us, and where.
- If data is exposed, a written plan says who is told, how and how fast. It is practised once before launch.

## Launch list

The site opens only when every line is true.

1. The licence and registration questions have written answers, and anything required is done.
2. A lawyer has checked the terms, the privacy policy and the agreement with companies.
3. Stages 4 to 9 are finished, and their tests pass on GitHub.
4. No invented company or job is left, and search engines are allowed in. A test proves both.
5. The site runs on its own domain and on paid plans that do not sleep.
6. A backup has been restored into an empty database, and the time it took is written down.
7. Alerts reach a person when the site is down, emails fail or the worker stops.
8. Somebody other than the builder has reviewed the security of sign-in, CV access and the administrator area.
9. A private trial with 2 or 3 companies has run for at least two weeks with real jobs, and its problems are fixed. It uses a separate copy of the site that never held invented jobs.
10. A support address is answered by a person, and the site says how soon.

**After opening:** submit a site map to Google and tell it when jobs open and close. Google allows its job listing only for real, open jobs with a way to apply, and may act against a site that leaves closed ones listed.

## What it will cost

Prices were read on 25 December 2026 and are before tax. They can change.

| Part | While building | At launch, each month |
|---|---|---|
| Website server | Free | $7 (512 MB). $25 if 2 GB is needed |
| Database | Free | About $20 to keep the smallest size awake all month, plus $0.35 for each GB |
| CV storage | Free up to 5 GB | $0.023 for each GB |
| Email | Free, up to 100 a day | Free at first. About $20 for up to 50,000 a month |
| Virus scan | Not needed yet | $49, or $9.99 on the smaller plan |
| Outside jobs | Free | Free |
| **Total** | **$0** | **About $40 to $100** |

Not included, because prices were not checked: the domain, the lawyer, and any licence or registration fees. The email prices come from several reviews that agree, not from the provider's own table, so check them before paying.

**How it could earn:** nothing is charged during the trial. Charging companies for each job or each month is a later decision. Applicants never pay.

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

**Plainrole** is the working name. It is short, easy to spell and says what the site does: jobs described plainly.

Checked on 24 December 2026: `plainrole.com` was not registered, the GitHub name `plainrole` was not taken, and one web search found no business with this name. That search did show Plain, a customer support software company, which has a similar name in a different field. This is not a trademark check. Do one before using the name for a real business.

Other names that were free in the same domain and GitHub check: Tallyrole, Nookhire, Shortlatch.

## Not planned

Agencies, scoring or ranking applicants, reading CVs automatically, searching inside CVs, a database of candidates open to all companies, chat, video interviews, calendar connections, maps, taking jobs from sites whose rules do not allow it, several languages and a mobile app. Payment by companies comes after launch, if the trial shows that they would pay.

Never planned: invented jobs, reviews or company logos on the live site to make it look busier.

## Test data

The 12 invented companies and 120 jobs, invented applicants and the 20,000 generated jobs are for tests and for work on our own computers. They use `example.com` addresses. The live site has no way to load them.

## Sources

Checked on 24 and 25 December 2026:

- [Google's rules for job postings](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- [Ghana Labour Act 2003, Act 651](https://gipc.gov.gh/wp-content/uploads/2024/07/LABOUR-ACT-2003-Act-651.pdf), sections 7 and 175
- [Ghana Labour Regulations 2007](https://ghalii.org/akn/gh/act/li/2007/1833/eng@2007-06-08)
- [Ghana Data Protection Commission: registration](https://dataprotection.org.gh/registration/) and [questions](https://dataprotection.org.gh/help-faqs/)
- [Render prices](https://render.com/pricing)
- [Neon prices](https://neon.com/pricing) and [Object Storage](https://neon.com/docs/storage/overview)
- [Resend prices](https://resend.com/pricing)
- [ClamAV memory needs](https://docs.clamav.net/)
- [Himalayas API](https://himalayas.app/api) and [terms](https://himalayas.app/terms)
- [Jobicy API and its fair use rules](https://github.com/Jobicy/remote-jobs-api)
- Platforms not used: [4dayweek.io](https://4dayweek.io/terms) and [Landing.jobs](https://landing.jobs/tos) do not allow it. Arbeitnow and Working Nomads give no pay. Remotive and Remote OK give no closing date
- Platforms that need an account of yours first: [Adzuna](https://developer.adzuna.com/docs/terms_of_service) and [Reed](https://www.reed.co.uk/developers/jobseeker)
- [Scanii prices](https://www.scanii.com/pricing) and [security](https://docs.scanii.com/article/122-security-overview)
- [Self-hosting Next.js](https://nextjs.org/docs/app/guides/self-hosting)

This plan is not legal advice.
