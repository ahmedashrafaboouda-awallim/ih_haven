import { Router, type IRouter } from "express";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const router: IRouter = Router();

const here = path.dirname(fileURLToPath(import.meta.url));

const candidatePaths = [
  path.resolve(here, "..", "..", "..", "..", "lib", "api-spec", "openapi.yaml"),
  path.resolve(here, "..", "..", "..", "lib", "api-spec", "openapi.yaml"),
  path.resolve(process.cwd(), "lib", "api-spec", "openapi.yaml"),
  path.resolve(process.cwd(), "..", "..", "lib", "api-spec", "openapi.yaml"),
];

let cachedSpec: unknown | null = null;
let cachedError: string | null = null;

function loadSpec(): unknown {
  if (cachedSpec) return cachedSpec;
  if (cachedError) throw new Error(cachedError);
  for (const candidate of candidatePaths) {
    try {
      const raw = readFileSync(candidate, "utf8");
      cachedSpec = YAML.parse(raw);
      return cachedSpec;
    } catch {
      // try next candidate
    }
  }
  cachedError = `openapi.yaml not found in any of: ${candidatePaths.join(", ")}`;
  throw new Error(cachedError);
}

router.get("/openapi.json", (_req, res) => {
  try {
    const spec = loadSpec();
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(spec);
  } catch (err) {
    res.status(500).json({
      error: "openapi_unavailable",
      message: err instanceof Error ? err.message : "Failed to load OpenAPI spec",
    });
  }
});

export default router;
