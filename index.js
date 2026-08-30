import express from "express";
import { Inngest } from "inngest";
import { serve } from "inngest/express";
import { randomUUID } from "crypto";

export const reports = new Map();

export const inngest = new Inngest({ id: "report-api" });

export const sayHello = inngest.createFunction(
  { id: "say-hello" },
  { event: "test/hello" },
  async ({ step }) => {
    await step.sleep("sleep-5s", "5s");
    return "Hello from the background!";
  }
);

export const makeReport = inngest.createFunction(
  { id: "make-report", retries: 2 },
  { event: "report/requested" },
  async ({ event, step }) => {
    await step.sleep("do-the-slow-work", "8s");
    await step.run("build-report", async () => {
      const { id, topic } = event.data;
      if (reports.get(id)?.status === "done") return { id, skipped: true };
      if (topic === "fail") {
        reports.set(id, { id, topic, status: "failed", error: "The report oven is broken!" });
        throw new Error("The report oven is broken!");
      }
      const result = `Report on ${topic} #${id.slice(0, 8)}: done.`;
      reports.set(id, { id, topic, status: "done", result });
      return { id, result };
    });
  }
);

export const heartbeat = inngest.createFunction(
  { id: "heartbeat" },
  { cron: "* * * * *" },
  async ({ step }) => {
    await step.run("count-reports", async () => {
      const all = [...reports.values()];
      const pending = all.filter((r) => r.status === "pending").length;
      const done = all.filter((r) => r.status === "done").length;
      const failed = all.filter((r) => r.status === "failed").length;
      const line = `heartbeat: pending=${pending} done=${done} failed=${failed}`;
      console.log(line);
      return { pending, done, failed };
    });
  }
);

const app = express();
app.use(express.json());

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ error: "topic is required" });
  }
  next(err);
});

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.post("/reports", async (req, res) => {
  const raw = req.body?.topic;
  const topic = typeof raw === "string" ? raw.trim() : "";
  if (!topic) {
    return res.status(400).json({ error: "topic is required" });
  }
  const id = randomUUID();
  reports.set(id, { id, topic, status: "pending" });
  await inngest.send({ name: "report/requested", data: { id, topic } });
  return res.status(202).json({ id, status: "pending" });
});

app.get("/reports/:id", (req, res) => {
  const r = reports.get(req.params.id);
  if (!r) return res.status(404).json({ error: "report not found" });
  return res.json(r);
});

app.use("/api/inngest", serve({ client: inngest, functions: [sayHello, makeReport, heartbeat] }));

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
}

export default app;
