import { Router, type IRouter, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import sharp from "sharp";
import path from "node:path";
import fs from "node:fs/promises";

const router: IRouter = Router();

// The OG image endpoint runs a per-request sharp/libvips composite with
// attacker-controlled, cache-bustable query params — a CPU-amplification DoS
// surface (the threat model explicitly lists dynamic image generation as
// needing route-level limiting). Cap it tightly per IP, honoring the same
// DISABLE_RATE_LIMIT dev/test escape hatch as the app's other limiters.
const ogLimiter = rateLimit({
  windowMs: 60_000,
  max: process.env.DISABLE_RATE_LIMIT === "true" ? 999_999 : 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const W = 1200;
const H = 630;

// Resolve the rahma-care public dir from the api-server's working dir.
// In dev/start the server runs from `artifacts/api-server/`; allow override via
// env so deploys can point to wherever the static assets live.
const PUBLIC_DIR =
  process.env.OG_PUBLIC_DIR ??
  path.resolve(process.cwd(), "../rahma-care/public");

const BRAND_DARK = "#0f3027";
const BRAND_PRIMARY = "#1a4d3a";
const BRAND_GOLD = "#d4a574";

const KIND_LABELS: Record<string, { ar: string; en: string }> = {
  org: { ar: "جمعية إنسانية", en: "Humanitarian Organization" },
  appeal: { ar: "نداء", en: "Appeal" },
  distribution: { ar: "توزيع مساعدات", en: "Aid Distribution" },
  need: { ar: "حاجة شخصية", en: "Personal Need" },
  martyr: { ar: "ملف شهيد", en: "Martyr Profile" },
  letter: { ar: "رسالة إلى غزة", en: "Letter to Gaza" },
  voice: { ar: "صوت من غزة", en: "Voice from Gaza" },
  family: { ar: "كفالة عائلة", en: "Family Sponsorship" },
  impact: { ar: "أثر تبرّعك", en: "Your Impact" },
  shelter: { ar: "مأوى", en: "Shelter" },
  evacuation: { ar: "إخلاء طبي", en: "Medical Evacuation" },
  reunification: { ar: "لمّ شمل", en: "Reunification" },
  sitrep: { ar: "تقرير الوضع", en: "Situation Report" },
  brief: { ar: "موجز يومي", en: "Daily Brief" },
  page: { ar: "رحمة كير", en: "Rahma Care" },
};

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => {
    const map: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[c] ?? c;
  });
}

function wrapText(
  text: string,
  maxCharsPerLine: number,
  maxLines: number,
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  // For CJK or spaceless scripts, break by character. For Arabic + Latin,
  // splitting by whitespace works since both use spaces.
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const trial = current ? `${current} ${w}` : w;
    if (trial.length > maxCharsPerLine && current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        current = "";
        break;
      }
      current = w;
    } else {
      current = trial;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  // If we ran out of room mid-stream, ellipsize the last line.
  const usedAll = lines.join(" ") !== cleaned;
  if (usedAll && lines.length > 0) {
    const last = lines[lines.length - 1]!;
    const trimmed =
      last.length > maxCharsPerLine - 1
        ? last.slice(0, maxCharsPerLine - 1)
        : last;
    lines[lines.length - 1] = `${trimmed.replace(/[\s,;:.!?-]+$/, "")}…`;
  }
  return lines;
}

function buildOverlaySVG(opts: {
  title: string;
  subtitle: string;
  kindLabel: string;
  isRtl: boolean;
}): string {
  const { title, subtitle, kindLabel, isRtl } = opts;
  const titleLines = wrapText(title, isRtl ? 24 : 30, 3);
  const subtitleLines = wrapText(subtitle, isRtl ? 40 : 56, 2);

  const padX = 64;
  // SVG `text-anchor` semantics with RTL text (per SVG 1.1 / W3C):
  //   `end` → anchor the END of the text at x (LEFT edge of an RTL string)
  //   `start` → anchor the START of the text at x (RIGHT edge of an RTL string)
  // To put the right edge of an Arabic line at the right padding (x = W - padX),
  // we want `text-anchor="start"` (its "start" = logical first char = rightmost
  // visually for RTL). For LTR we use the conventional `start` at the left.
  const titleAnchor = "start";
  const titleX = isRtl ? W - padX : padX;
  const direction = isRtl ? "rtl" : "ltr";

  const TITLE_LINE_H = 80;
  const SUB_LINE_H = 38;

  const subtitleHeight = subtitleLines.length * SUB_LINE_H;
  const titleHeight = titleLines.length * TITLE_LINE_H;

  // Anchor the text block toward the bottom: subtitle bottom sits 110px above bottom edge.
  const subtitleBottomY = H - 110;
  const subtitleStartY = subtitleBottomY - subtitleHeight + 28;
  const titleBottomY = subtitleStartY - 24;
  const titleStartY = titleBottomY - titleHeight + TITLE_LINE_H * 0.7;

  // Eyebrow chip top-leading
  const eyebrowText = kindLabel.toUpperCase();
  const eyebrowW = Math.min(420, 24 + eyebrowText.length * 11);
  const eyebrowX = isRtl ? W - padX - eyebrowW : padX;
  const eyebrowTextX = eyebrowX + eyebrowW / 2;

  // Brand wordmark bottom-trailing
  const brandX = isRtl ? padX : W - padX;
  const brandAnchor = isRtl ? "start" : "end";

  const titleSvg = titleLines
    .map(
      (l, i) =>
        `<text x="${titleX}" y="${titleStartY + i * TITLE_LINE_H}" text-anchor="${titleAnchor}" fill="white" font-family="'Noto Naskh Arabic', 'Amiri', Georgia, 'Times New Roman', serif" font-size="64" font-weight="700" direction="${direction}" style="paint-order:stroke;stroke:rgba(0,0,0,0.35);stroke-width:2px">${escapeXml(l)}</text>`,
    )
    .join("");

  const subtitleSvg = subtitleLines
    .map(
      (l, i) =>
        `<text x="${titleX}" y="${subtitleStartY + i * SUB_LINE_H}" text-anchor="${titleAnchor}" fill="${BRAND_GOLD}" font-family="'Noto Sans Arabic', 'DejaVu Sans', Arial, sans-serif" font-size="28" font-weight="500" direction="${direction}">${escapeXml(l)}</text>`,
    )
    .join("");

  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="darken" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="rgba(0,0,0,0.10)" />
      <stop offset="45%" stop-color="rgba(0,0,0,0.25)" />
      <stop offset="100%" stop-color="rgba(0,0,0,0.88)" />
    </linearGradient>
    <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
      <stop offset="55%" stop-color="rgba(0,0,0,0)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.55)"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#darken)"/>
  <rect width="${W}" height="${H}" fill="url(#vignette)"/>
  <rect x="0" y="0" width="${W}" height="6" fill="${BRAND_GOLD}"/>
  <g>
    <rect x="${eyebrowX}" y="56" width="${eyebrowW}" height="40" rx="20" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.40)"/>
    <text x="${eyebrowTextX}" y="83" text-anchor="middle" fill="white" font-family="'Noto Sans Arabic', 'DejaVu Sans', Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="2">${escapeXml(eyebrowText)}</text>
  </g>
  ${titleSvg}
  ${subtitleSvg}
  <text x="${brandX}" y="${H - 56}" text-anchor="${brandAnchor}" fill="rgba(255,255,255,0.96)" font-family="Georgia, 'Times New Roman', serif" font-size="28" font-weight="700" letter-spacing="0.5">rahma.care</text>
</svg>`;
}

router.get("/", ogLimiter, async (req: Request, res: Response) => {
  try {
    const title = String(req.query.title ?? "Rahma Care").slice(0, 240);
    const subtitle = String(
      req.query.subtitle ?? "Gaza humanitarian coordination platform",
    ).slice(0, 220);
    const kind = String(req.query.kind ?? "page").toLowerCase().slice(0, 32);
    const bgParam = String(req.query.bg ?? "/orgs/atlas-hero.png");

    const hasArabic = /[\u0600-\u06FF]/.test(title);
    const kindLabel = (KIND_LABELS[kind] ?? KIND_LABELS.page)[
      hasArabic ? "ar" : "en"
    ];

    // Validate background path: only allow safe characters and known image extensions,
    // and ensure the resolved path stays inside PUBLIC_DIR (defense in depth against
    // path traversal). Fall back to the brand gradient if anything looks off.
    let bgPath: string | null = null;
    if (/^\/[a-zA-Z0-9_./-]+\.(png|jpg|jpeg|webp)$/i.test(bgParam)) {
      const safe = bgParam.replace(/^\//, "");
      const resolved = path.resolve(PUBLIC_DIR, safe);
      if (
        resolved === PUBLIC_DIR ||
        resolved.startsWith(PUBLIC_DIR + path.sep)
      ) {
        try {
          await fs.access(resolved);
          bgPath = resolved;
        } catch {
          bgPath = null;
        }
      }
    }

    let base: sharp.Sharp;
    if (bgPath) {
      base = sharp(bgPath).resize(W, H, { fit: "cover", position: "center" });
    } else {
      const bgSvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${BRAND_DARK}"/><stop offset="100%" stop-color="${BRAND_PRIMARY}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`;
      base = sharp(Buffer.from(bgSvg));
    }

    const overlaySvg = buildOverlaySVG({
      title,
      subtitle,
      kindLabel,
      isRtl: hasArabic,
    });
    const overlay = Buffer.from(overlaySvg);

    const png = await base
      .composite([{ input: overlay, top: 0, left: 0 }])
      .png({ compressionLevel: 9 })
      .toBuffer();

    res.setHeader("Content-Type", "image/png");
    res.setHeader(
      "Cache-Control",
      "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800",
    );
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(png);
  } catch (_err) {
    res
      .status(500)
      .setHeader("Content-Type", "application/json")
      .send(JSON.stringify({ error: "og_generation_failed" }));
  }
});

export default router;
