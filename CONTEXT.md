# CONTEXT — FlyRank A7 Background Job

> Glossary for the FlyRank Internship Backend Track W4 A7 effort. Domain terms only — no implementation details. See `.scratch/flyrank-a7/map.md` for the wayfinding map and `docs/agents/issue-tracker.md` for how decisions are tracked.

## Ubiquitous Language

| Term | Definition |
|------|------------|
| **Lane** | The single language/framework choice for the entire assignment: **JavaScript lane** (Node.js 18+ + Express on port 3000) *or* **Python lane** (Python 3.10+ + FastAPI on port 8000). Picked once in *Choose language lane and repo shape* and held — switching mid-assignment is forbidden. Fixes `package.json` vs `pyproject`, serve adapter, and Dev Server URL. |
| **Dev Server** | Inngest's local engine + dashboard (`npx inngest-cli@latest dev -u http://localhost:3000/api/inngest`), running on `localhost:8288`. No account, no credit card. Shows every function, run, step, and retry. Started in a second terminal alongside the API — keep both open. |
| **Repo / Folder** | Submission shape. **Solo repo**: `D:\ai-eng\cron` itself becomes a new public GitHub repo (e.g., `flyrank-a7-background-job`) — preferred for this effort. **Shared folder** alternative: a clearly named folder like `background-job/` inside an existing repo. Public link is what is submitted. |
| **Background job** | Work the server starts but does not finish inside the request. Client gets `202 Accepted` now; work finishes later elsewhere. Here: `make-report` building the report after `8 s` of simulated slow work. |
| **Report** | The domain entity produced by the background job. Identity `id` (server-minted, `crypto.randomUUID()` in JS lane), input `topic` (string), `status` (`pending` → `done` or `failed`), optional `result`. Stored in-memory in a `Map` (gone on restart — intentional). |
| **ReportStatus** | Enum for `Report.status`: `pending` (accepted, not yet done), `done` (built, has `result`), `failed` (after 3 attempts for `topic:"fail"`). Used by `GET /reports/:id` and `heartbeat` counting. |
| **Event** | Small message saying "something happened" — e.g., `report/requested` with `{id, topic}`. Functions trigger on matching events. Sent via `inngest.send(...)`. |
| **Trigger** | What starts a function: an event (`report/requested`) or a schedule (`* * * * *`). |
| **Status endpoint** | `GET /reports/:id` — reports progress: `pending`, `done+result`, or `failed`. `404` for unknown `id`. |
| **Polling** | Asking the status endpoint again and again until the answer changes (`pending` → `done`). Simple and normal for eventual consistency. |
| **202 Accepted** | HTTP status meaning "I received your request and work will happen — but it is not done yet." The fast door's honest answer. |
| **Eventual consistency** | State between `accepted` and `done`: the answer exists soon, not now. UI handles it by showing progress/polling. |
| **Step** | One named piece of a job — e.g., `do-the-slow-work` (sleep) or `build-report` (run). Inngest checkpoints each finished step so a re-run skips it (durability). |
| **Retry / Backoff** | Re-running a failed job automatically; waits get longer each attempt (5 s → 30 s → 2 min) so a struggling service gets air. Here `retries:2` → 3 attempts total for `topic:"fail"`. Wrong input (`400`) never retries. |
| **Cron job / Schedule** | Task the scheduler starts at fixed times with no request. Schedule is a five-field `* * * * *` (minute hour dayOfMonth month dayOfWeek). Testing uses `* * * * *` (every minute); production examples `0 8 * * *` (daily 08:00 UTC) and `0 22 * * 0` (Sunday 22:00 UTC). |
| **Inngest** | Tool used to run background and cron jobs for this assignment. Code defines functions; Inngest triggers, retries, and shows them in the dashboard. Free, local. |
| **Heartbeat** | Cron function (`heartbeat`, schedule `* * * * *` for testing) that logs one summary line: counts of `pending`, `done`, `failed` reports. No endpoint, clock is the only trigger. |
| **Idempotency** | Running the same job twice has the effect once. Checked via `status` guard before building so duplicate `report/requested` events don't double-write. |
| **Dashboard** | Dev Server web page at `localhost:8288` — every function, run, step, retry visible. |

## Open Questions (groomed via grilling)

- Lane is now locked to **JavaScript / Express** — remaining glossary terms stabilize as tickets 02–07 close. No ADR yet: lane choice is hard-to-reverse but not surprising without context (assignment explicitly says pick one lane and stick).

*Last updated 2026-08-31 by resolution of **Choose language lane and repo shape**.*
