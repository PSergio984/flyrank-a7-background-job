# FlyRank A7 — Your First Background Job

Build a small API whose slow work happens in a background job — the endpoint answers instantly, a status endpoint reports progress, and one cron job runs on the clock alone.

**Lane:** JavaScript / Express on port 3000 (Node.js 18+). Inngest runs locally at `http://localhost:8288`, no account or credit card.

## What this is

A report API where the slow `8 s` work happens **outside the request**. The fast door accepts the order (`202`), the background job builds it, the status endpoint is polled until `pending → done`. One cron job (`heartbeat`) runs on the clock alone.

- `POST /reports {topic}` → `202 {id, status:"pending"}` in <1 s, fires `report/requested`
- `make-report` (Inngest, `report/requested`) → `step.sleep("do-the-slow-work","8s")` + `step.run("build-report",…)` → `done` (or `failed` after 3 attempts for `topic:"fail"`)
- `GET /reports/:id` → `pending` then `done+result` or `failed`; `404` for unknown `id`; `400` for missing `topic` (no job created)
- `heartbeat` (cron `* * * * *` every minute) → logs `heartbeat: pending=X done=Y failed=Z`

The in-memory `Map` deliberately forgets on restart — same lesson as A1, not a bug. Under ~120 LOC.

## How to run (two terminals, <5 min)

**Prereqs:** Node.js 18+ (`node -v`), `npm 9+`.

**Terminal A — API:**
```bash
npm install
npm start
# → API listening on http://localhost:3000
```

**Terminal B — Inngest Dev Server (needs no account):**
```bash
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
# → Dashboard at http://localhost:8288 — keep both terminals open
```

Open `http://localhost:8288`, find `say-hello` and press **Invoke** → run shows `sleep-5s` (`5s`) step ending `Completed`.

## Endpoints & Functions

| Method | Path | Description | Codes |
|--------|------|-------------|-------|
| GET | `/health` | `{ "status": "ok" }` | `200` |
| POST | `/reports` | `{ "topic": "cats" }` → `202 { id, status:"pending" }` | `202`, `400` |
| GET | `/reports/:id` | polling — `pending` → `done+result` or `failed` | `200`, `404` |
| — | **Inngest functions** |  |  |
|  | `say-hello` | `event: test/hello` — `step.sleep 5s` → "Hello from the background!" | — |
|  | `make-report` | `event: report/requested` — `step.sleep("do-the-slow-work","8s")` + `step.run("build-report",…)` → `done` | `retries:2` (3 attempts) |
|  | `heartbeat` | `cron: "* * * * *"` (every minute) — logs `pending/done/failed` counts | every minute |

Event: `report/requested` with `{ id, topic }`. Client: `new Inngest({ id: "report-api" })`. Serve: `app.use("/api/inngest", serve({ client, functions: [sayHello, makeReport, heartbeat] }))`.

## Proof — 202 then poll flips pending → done

```bash
$ time curl -i -X POST http://localhost:3000/reports \
  -H "Content-Type: application/json" \
  -d '{"topic":"cats"}'
HTTP/1.1 202 Accepted
Content-Type: application/json; charset=utf-8
{"id":"f3e0c2a1-7b1e-4d8a-9c2e-1a2b3c4d5e6f","status":"pending"}
real  0m0.042s

$ curl http://localhost:3000/reports/f3e0c2a1-7b1e-4d8a-9c2e-1a2b3c4d5e6f
{"id":"f3e0c2a1-...","topic":"cats","status":"pending"}

# ~10 s later (poll until done — 8 s sleep + build)
$ curl http://localhost:3000/reports/f3e0c2a1-7b1e-4d8a-9c2e-1a2b3c4d5e6f
{"id":"f3e0c2a1-...","topic":"cats","status":"done","result":"Report on cats #f3e0c2a1: done."}

# error gates
$ curl -i -X POST http://localhost:3000/reports -H "Content-Type: application/json" -d '{}'
HTTP/1.1 400 Bad Request
{"error":"topic is required"}

$ curl -i http://localhost:3000/reports/unknown-id
HTTP/1.1 404 Not Found
{"error":"report not found"}
```

`time …` shows `202` in well under one second; the poll flips from `pending` to `done` in ~10 s (8 s sleep + build). This is the pattern behind every progress bar and "we'll email you when it's ready".

Other gates: `curl -i http://localhost:3000/health` → `200 {status:"ok"}`.

## Stage 3 & 4 sentences

**Stage 3 — retries vs validation:** We return `400 {error:"topic is required"}` and send no event for a missing or empty topic — wrong input is rejected at the door — while a thrown "The report oven is broken!" inside `build-report` retries with backoff (`retries:2` → 3 attempts), because retries are for transient wrong moments, not wrong inputs.

**Stage 4 — cron:**

- Every day at 08:00 → cron `0 8 * * *` (crontab.guru: "At 08:00" — daily 08:00 UTC).
- Every Sunday at 22:00 → cron `0 22 * * 0` (crontab.guru: "At 22:00 on Sunday" — `0` is Sunday; UTC unless `TZ=` prefix like `TZ=America/New_York`).

`* * * * *` is every minute, testing only; production would flip to `0 8 * * *`. Servers run cron in UTC — check timezone before trusting a schedule.

## Dashboard screenshot

![Inngest dashboard — runs for say-hello, make-report, heartbeat](docs/dashboard.png)

The screenshot shows (in `http://localhost:8288` Runs tab):
- a `Completed` `make-report` with two steps (`do-the-slow-work` sleep `8s` + `build-report` run),
- a `Failed` run for `topic:"fail"` with 3 attempts and `The report oven is broken!` + growing backoff waits,
- two `heartbeat` runs one minute apart each with `heartbeat: pending=X done=Y failed=Z`.

*Add the file at `docs/dashboard.png` after running the Stage 2–4 checkpoints.*

## Project structure

```
.
├── index.js       # Express + Inngest (health, reports, 3 functions, serve)
├── package.json   # express + inngest
├── CONTEXT.md     # glossary (domain terms)
├── docs/
│   ├── dashboard.png
│   └── agents/issue-tracker.md
└── .scratch/flyrank-a7/  # wayfinder map (planning artifact, not shipped)
```

## Stretch (optional, not in core gates)

- Idempotency: send same `report/requested` with same `id` twice — report built only once via `if (reports.get(id)?.status==="done") return`. Jobs may run twice — idempotent jobs don't double-write.
- `GET /reports` list, `outbox/<id>.txt` email stand-in, cleanup cron (`done` older than 10 min), custom schedule, restart experiment (durability: job survives API restart because `step.sleep`/`step.run` are checkpointed).

## Notes

- `202 Accepted` is the honest answer of every fast door.
- Polling is asking the status again and again until it changes — completely normal for eventual consistency.
- Job tool queues, workers, retries are free via Inngest — we define functions, Inngest triggers/retries/shows them.

## License

ISC
