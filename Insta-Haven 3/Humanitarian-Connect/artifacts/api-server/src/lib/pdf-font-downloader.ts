import fs from "node:fs/promises";
import path from "node:path";
import { logger } from "./logger.js";

const FONT_URL = "https://fastly.jsdelivr.net/gh/google/fonts@main/ofl/amiri/Amiri-Regular.ttf";

export async function ensureAmiriFont(): Promise<string> {
  const fontDir = path.resolve(process.cwd(), "../../scratch/fonts");
  await fs.mkdir(fontDir, { recursive: true });
  const fontPath = path.join(fontDir, "Amiri-Regular.ttf");

  try {
    await fs.access(fontPath);
    return fontPath;
  } catch {
    logger.info("[font-downloader] Amiri font not found locally, downloading...");
    try {
      const res = await fetch(FONT_URL);
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const arrayBuffer = await res.arrayBuffer();
      await fs.writeFile(fontPath, Buffer.from(arrayBuffer));
      logger.info("[font-downloader] Amiri font downloaded successfully");
      return fontPath;
    } catch (err) {
      logger.error({ err }, "[font-downloader] Failed to download Amiri font");
      // Fallback: check if Mac has supplemental Arial.ttf or similar
      const fallbackPaths = [
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
      ];
      for (const p of fallbackPaths) {
        try {
          await fs.access(p);
          logger.info({ fallbackPath: p }, "[font-downloader] Using system fallback font");
          return p;
        } catch {
          // ignore
        }
      }
      throw new Error("Failed to find or download a valid Arabic-supporting font for PDF generation");
    }
  }
}
