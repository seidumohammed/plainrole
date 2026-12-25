# Measurements

## Search, 25 December 2026

20,000 generated jobs, 12 different searches, 10 times each, on a Windows 11 laptop with a local PostgreSQL 16. The time covers the whole search: correcting the words, finding the page of results and counting every filter. Run it with `npm run measure:search`.

| | Target | Before | After |
|---|---|---|---|
| Half of all searches | | 45 ms | 30 ms |
| 95 of 100 searches | 100 ms | 155 ms | 80 ms |

**What changed:** counting the filters read every matching job again for each group of filters. Now jobs that agree on every filter are folded into one row with a count, and the groups add up those rows.

**Limits:** other programs were running, including a short background command during the first run, so small differences mean little. The live database is smaller and slower than this laptop, and holds about 120 jobs.

## The finished build under load, 25 December 2026

20 visitors at once asked for ten different pages, without pausing, for 30 seconds. The server and database ran on the same laptop.

| | First run | Second run |
|---|---|---|
| Requests answered | 394 | 315 |
| Wrong answers | 0 | 0 |
| Half of all requests | 1.3 s | 1.5 s |
| 95 of 100 requests | 8.8 s | 6.4 s |
| Memory of the site | 271 MB (highest) | 218 MB (at the end) |

**Memory** stayed well under the 512 MB of the free server. **Speed was poor**, at 10 to 13 requests a second. The laptop was about 88% busy with other programs when checked after the first run, so this does not show whether the site or the laptop was the limit. It must be measured again on a quiet computer or on the live site.

## Response times of the live site, 25 December 2026

The time from asking for a page to having all of its HTML, one request after another, 9 times each, while the site was awake. Measured from one laptop, so the journey to Frankfurt is included. The health page does almost no work, which makes it a guide to that journey.

| Page | Middle | Slowest |
|---|---|---|
| Health page | 275 ms | 287 ms |
| Home | 315 ms | 483 ms |
| Job list | 400 ms | 497 ms |
| Search for "chef" | 304 ms | 570 ms |
| Full-time jobs in the United Kingdom | 308 ms | 411 ms |
| One job (stored page) | 267 ms | 283 ms |

This is one visitor at a time. It says nothing about many visitors at once, or about how fast a page appears in a browser.

## Page speed

Not measured yet. It will be measured on the live site.
