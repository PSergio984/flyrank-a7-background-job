import express from "express";
import { Inngest } from "inngest";
import { serve } from "inngest/express";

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

const app = express();
app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/inngest", serve({ client: inngest, functions: [sayHello] }));

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
}

export default app;
