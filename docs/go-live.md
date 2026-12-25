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

## Things to watch

- Render gives 750 free hours a month to the whole account. Tidebill uses them too.
- Do not add a service that visits the site to keep it awake. It would use up those hours.

## Undo a release

In Render, open the earlier release and choose Rollback. Database changes are not undone, so each migration must also work with the version before it.
