# Putting Plainrole online

The live site uses two free services: Render runs the site and Neon holds the database. You do the steps marked **you**, because they need your accounts. Never paste a database address into a chat, a file or a commit.

## Before the first time

1. **Repository.** Create a public GitHub repository and push the project. The checks in `.github/workflows/checks.yml` must pass, because Render waits for them.
2. **Database (you).** In Neon, create a project called `plainrole` in Frankfurt. Turn off "Connection pooling" in the connection window, then copy the address. Its host name must not contain `-pooler`. The site keeps its own small pool, and it sets a time limit on queries that the pooled address does not support.
3. **Site (you).** In Render, choose New, then Blueprint, and pick the repository. Render reads `render.yaml` and asks for `DATABASE_URL` once. Paste the Neon address there.

The first start creates the tables, loads the sample and opens the site.

## What happens at each start

1. `prepare.cjs` waits for the database, applies new migrations and moves the sample dates forward.
2. `server.js` starts the site.

If the first step fails, the site does not start, and Render keeps the previous version running during a new release.

The free server sleeps after 15 minutes without visitors and starts again on the next visit. The first visitor waits about a minute, and the sample is refreshed.

## Check the live site

- `/healthz` answers `ok`.
- `/` shows jobs, and their closing dates are in the future.
- `/jobs?q=acountant` shows results for "accountant".
- The page headers include `X-Robots-Tag: noindex, nofollow`.
- Measure the speed of `/`, `/jobs` and one job page with Lighthouse on its phone settings, five times each, once the site is awake. Record the middle result in `docs/measurements.md`.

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

## Things to watch

- The log says `Email ... try ...` when the provider refuses an email. `provider answered 401` or `403` means that the key or the domain is wrong. The emails wait and go out once it is put right, if that is within a few hours.

- Render gives 750 free hours a month to the whole account. Tidebill uses them too.
- Do not add a service that visits the site to keep it awake. It would use up those hours.

## Undo a release

In Render, open the earlier release and choose Rollback. Database changes are not undone, so each migration must also work with the version before it.
