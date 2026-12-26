# Putting Plainrole online

The live site uses two free services: Render runs the site and Neon holds the database. You do the steps marked **you**, because they need your accounts. Never paste a database address into a chat, a file or a commit.

## Before the first time

1. **Repository.** Create a public GitHub repository and push the project. The checks in `.github/workflows/checks.yml` must pass, because Render waits for them.
2. **Database (you).** In Neon, create a project called `plainrole` in Frankfurt. Turn off "Connection pooling" in the connection window, then copy the address. Its host name must not contain `-pooler`. The site keeps its own small pool, and it sets a time limit on queries that the pooled address does not support.
3. **Site (you).** In Render, choose New, then Blueprint, and pick the repository. Render reads `render.yaml` and asks for `DATABASE_URL` once. Paste the Neon address there.

The first start creates the tables and opens the site. Real jobs begin to arrive within a minute, and the first full round takes a few minutes.

## What happens at each start

1. `prepare.cjs` waits for the database, applies new migrations and removes any invented companies.
2. `server.js` starts the site.
3. If the last round was more than 20 hours ago, a worker for each platform in `OUTSIDE_JOBS` reads its new jobs.

If the first step fails, the site does not start, and Render keeps the previous version running during a new release.

The free server sleeps after 15 minutes without visitors and starts again on the next visit. The first visitor waits about a minute. Jobs are only refreshed while the server is awake, so a GitHub workflow called "Daily jobs" visits once every morning. GitHub turns such workflows off when a repository has had no activity for 60 days. Turn it on again under Actions. A job that could not be checked for 3 days is removed.

## Check the live site

- `/healthz` answers `ok`.
- `/` shows real jobs, and their closing dates are in the future.
- One job page names its platform, and its Apply button opens the same job there.
- `/healthz/jobs` answers `ok` once every platform has been read.
- `/jobs?category=technology&place=GH` shows only technology jobs open to people in Ghana.
- No page says that jobs are invented.
- The page headers include `X-Robots-Tag: noindex, nofollow`.
- Measure the speed of `/`, `/jobs` and one job page with Lighthouse on its phone settings, five times each, once the site is awake. Record the middle result in `docs/measurements.md`.

## Opening the administrator area

All steps are **yours**. It works while the company area is closed.

1. In your own terminal, in the project folder, run `npm run admin:create` and follow it. You need an authenticator app on your phone.
2. In Render, add `VISITOR_ADDRESS_HEADER` with the value `cf-connecting-ip`. The limit on wrong passwords counts visitors by it.
3. In Render, add `ADMINS` with the line it printed. Never paste that line into a chat, a file or a commit.
4. Open `/admin`. Enter a wrong password 6 times on one connection. The sixth must say "Too many tries".

To remove somebody, take their part out of `ADMINS`. Their session ends with the restart. To change a password, run the command again and replace the line.

## Switching on the company area

Do this only when the launch list in `PLAN.md` says so. All steps are **yours**, because they need your accounts, a domain and money. Type the secret values into Render only.

1. Buy a domain. Without one, Resend sends only to your own address.
2. In Resend, add the domain and the DNS records it shows. Wait until it says "Verified". Make a key that may only send, for this domain only.
3. In Render, add these settings to the service:

| Setting | Value |
|---|---|
| `SITE_URL` | The full address, such as `https://example.com`, without a slash at the end |
| `BETTER_AUTH_SECRET` | A new random text of 32 characters or more. Render can generate it |
| `RESEND_API_KEY` | The key from Resend |
| `EMAIL_FROM` | Such as `Plainrole <hello@example.com>` |
| `VISITOR_ADDRESS_HEADER` | `cf-connecting-ip` |
| `COMPANY_AREA` | `on`, last of all |

4. Check that sign-in limits count real visitors. Try a wrong password 6 times on one connection, then once on a phone with mobile data. The phone must not be refused. Then send a made-up `cf-connecting-ip` header with each of 6 wrong tries. The sixth must still be refused.
5. Register with Gmail, Outlook and Yahoo addresses, and check that no email lands in spam.

If the secret or an email setting is missing, the new version does not start and its log says which one. `/healthz` fails, so Render keeps the previous version running. Changing `BETTER_AUTH_SECRET` later signs everyone out, and emails that are waiting at that moment are lost.

## Switching on job alerts

Alerts need email (steps 1 and 2 above) and these settings: `SITE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `VISITOR_ADDRESS_HEADER` and, last of all, `ALERTS` set to `on`. The company area can stay closed. Before this, write the privacy page (stage 8) and answer the data protection questions, because alerts store email addresses.

Then ask for an alert with your own address, confirm it, and press "Unsubscribe" in your mail program when the first one arrives. The free server sleeps, so an alert goes when the daily visit or another visitor wakes it.

## Opening applications

Do this only after stages 8 and 9 are finished and the company area works. All steps are **yours**.

1. Make a private bucket in Neon Object Storage, or another service that speaks S3. Make a key that can reach only that bucket.
2. Open a Scanii account and make a key.
3. In Render, add:

| Setting | Value |
|---|---|
| `FILES_ADDRESS` | The address of the storage, without the bucket name |
| `FILES_BUCKET`, `FILES_REGION` | The name of the bucket and its region |
| `FILES_KEY`, `FILES_SECRET` | The key for that bucket |
| `SCANII_ADDRESS` | Its address in the EU, `https://api-eu1.scanii.com` |
| `SCANII_KEY`, `SCANII_SECRET` | The key from Scanii |
| `APPLICATIONS` | `on`, last of all |

4. Apply to a test job with your own CV, then with the [standard test virus](https://www.eicar.org/download-anti-malware-testfile/). The first must be accepted and the second refused.
5. Open the bucket address of a stored file without signing in. It must be refused.

Without storage or a scanner, the site refuses to start with `APPLICATIONS` on.

## Stopping the outside jobs

`OUTSIDE_JOBS` lists the platforms, such as `himalayas,jobicy,teaching-vacancies`. Teaching Vacancies allows reuse only while nobody is charged for hiring through its jobs, so leave it out before charging anybody. Leave a name out to stop reading that platform, or set it to `off` in Render to stop them all. No new jobs are read. Those already shown disappear as they close.

## Things to watch

- The log says `Email ... try ...` when the provider refuses an email. `provider answered 401` or `403` means that the key or the domain is wrong. The emails wait and go out once it is put right, if that is within a few hours.

- Render gives 750 free hours a month to the whole account. Tidebill uses them too.
- Do not add a service that visits the site all day to keep it awake. It would use up those hours. The daily visit takes well under an hour.

## Undo a release

In Render, open the earlier release and choose Rollback. Database changes are not undone, so each migration must also work with the version before it.
