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

## Page speed

Not measured yet. It will be measured on the live site.
