import { Router } from "express";
import fs from "node:fs/promises";
import path from "node:path";

const router = Router();

// Safety guard: only allow in development mode
router.use((req, res, next) => {
  if (process.env.NODE_ENV !== "development") {
    res.status(403).json({ error: "Only available in development mode" });
    return;
  }
  next();
});

router.get("/emails", async (req, res) => {
  const emailsDir = path.resolve(process.cwd(), "../../scratch/emails");
  try {
    const files = await fs.readdir(emailsDir);
    const emails = [];
    for (const file of files) {
      if (file.endsWith(".json")) {
        try {
          const content = await fs.readFile(path.join(emailsDir, file), "utf8");
          emails.push(JSON.parse(content));
        } catch (readErr) {
          // Ignore individual file read errors
        }
      }
    }
    // Sort by timestamp descending
    emails.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    res.json(emails);
  } catch (err) {
    res.json([]);
  }
});

router.get("/emails/:id/html", async (req, res) => {
  const id = req.params.id;
  const emailsDir = path.resolve(process.cwd(), "../../scratch/emails");
  try {
    const files = await fs.readdir(emailsDir);
    const file = files.find((f) => f.endsWith(`${id.slice(0, 8)}.html`));
    if (!file) {
      res.status(404).send("Email not found");
      return;
    }
    const html = await fs.readFile(path.join(emailsDir, file), "utf8");
    res.setHeader("Content-Type", "text/html");
    res.send(html);
  } catch (err) {
    res.status(500).send("Error reading email");
  }
});

router.get("/dispatches", async (req, res) => {
  const smsDir = path.resolve(process.cwd(), "../../scratch/sms");
  try {
    const files = await fs.readdir(smsDir);
    const dispatches = [];
    for (const file of files) {
      if (file.endsWith(".json")) {
        try {
          const content = await fs.readFile(path.join(smsDir, file), "utf8");
          dispatches.push(JSON.parse(content));
        } catch (readErr) {
          // Ignore individual file read errors
        }
      }
    }
    // Sort by timestamp descending
    dispatches.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    res.json(dispatches);
  } catch (err) {
    res.json([]);
  }
});

router.post("/clean", async (req, res) => {
  const emailsDir = path.resolve(process.cwd(), "../../scratch/emails");
  const smsDir = path.resolve(process.cwd(), "../../scratch/sms");
  try {
    await fs.rm(emailsDir, { recursive: true, force: true });
    await fs.rm(smsDir, { recursive: true, force: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to clean dev files" });
  }
});

export default router;
