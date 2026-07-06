import { logger } from "./logger.js";

export type VerificationDocument = {
  url: string;
  filename: string;
  contentType: string;
  size?: number | null;
  // Optional ISO 8601 timestamp recording when the underlying credential
  // (license, registration, permit, etc.) expires. Used by the scheduled
  // partner-one-doc-expiring scan to flag approved partners whose only
  // remaining document is about to lapse so a reviewer can chase a
  // renewal before the partner becomes effectively unverified.
  expiresAt?: string | null;
};

export const ALLOWED_DOCUMENT_CONTENT_TYPES: ReadonlySet<string> = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/gif",
]);

const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "heim",
  "heis",
  "hevc",
  "hevx",
  "mif1",
  "msf1",
]);

export function sniffDocumentMimeType(bytes: Buffer): string | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "application/pdf";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 6) {
    const head = bytes.subarray(0, 6).toString("ascii");
    if (head === "GIF87a" || head === "GIF89a") return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = bytes.subarray(8, 12).toString("ascii").toLowerCase();
    if (HEIC_BRANDS.has(brand)) return "image/heic";
  }
  return null;
}

const EXT_TO_TYPE: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  heic: "image/heic",
  heif: "image/heif",
};

function deriveFilenameFromUrl(rawUrl: string): string {
  const path = rawUrl.startsWith("/") ? rawUrl : null;
  if (path) {
    const segs = path.split("/").filter(Boolean);
    const last = segs[segs.length - 1] ?? "";
    try {
      const decoded = decodeURIComponent(last).trim();
      return (decoded || path).slice(0, 200);
    } catch {
      return last.slice(0, 200);
    }
  }
  try {
    const u = new URL(rawUrl);
    const segs = u.pathname.split("/").filter(Boolean);
    const last = segs[segs.length - 1] ?? "";
    const decoded = decodeURIComponent(last).trim();
    if (decoded) return decoded.slice(0, 200);
    return u.hostname;
  } catch {
    return rawUrl.slice(0, 200);
  }
}

function deriveContentTypeFromName(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  if (!m) return "application/octet-stream";
  return EXT_TO_TYPE[m[1]!.toLowerCase()] ?? "application/octet-stream";
}

function parseFilenameFromContentDisposition(value: string | null): string | null {
  if (!value) return null;
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(value);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].replace(/^"|"$/g, "").trim());
    } catch {
      // fall through
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(value);
  if (plain?.[1]) return plain[1].trim();
  return null;
}

export async function probeDocumentMetadata(rawUrl: string): Promise<VerificationDocument> {
  const url = rawUrl.trim();
  const fallback: VerificationDocument = {
    url,
    filename: deriveFilenameFromUrl(url),
    contentType: deriveContentTypeFromName(deriveFilenameFromUrl(url)),
    size: null,
  };
  // Object-storage paths are not directly fetchable; metadata comes from the path/extension only.
  if (!/^https?:\/\//i.test(url)) {
    return fallback;
  }
  try {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(url, { method: "HEAD", signal: ctrl.signal, redirect: "follow" });
    clearTimeout(timeout);
    if (!resp.ok) return fallback;
    const cd = parseFilenameFromContentDisposition(resp.headers.get("content-disposition"));
    const ct = resp.headers.get("content-type")?.split(";")[0]?.trim() || fallback.contentType;
    const len = resp.headers.get("content-length");
    const size = len && /^\d+$/.test(len) ? Number(len) : null;
    return {
      url,
      filename: (cd && cd.trim()) || fallback.filename,
      contentType: ct || fallback.contentType,
      size,
    };
  } catch (err) {
    logger.debug({ err, url }, "Verification doc HEAD probe failed; using fallback metadata");
    return fallback;
  }
}

export function normalizeStoredDocuments(raw: string | null | undefined): VerificationDocument[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item): VerificationDocument | null => {
      if (typeof item === "string") {
        const filename = deriveFilenameFromUrl(item);
        return {
          url: item,
          filename,
          contentType: deriveContentTypeFromName(filename),
          size: null,
        };
      }
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const url = typeof obj.url === "string" ? obj.url : null;
        if (!url) return null;
        const filename =
          typeof obj.filename === "string" && obj.filename.trim()
            ? obj.filename.trim()
            : deriveFilenameFromUrl(url);
        const contentType =
          typeof obj.contentType === "string" && obj.contentType.trim()
            ? obj.contentType.trim()
            : deriveContentTypeFromName(filename);
        const size = typeof obj.size === "number" && Number.isFinite(obj.size) ? obj.size : null;
        // Normalize stored expiry to a real ISO string (or drop it if the
        // value is unparseable). Older rows written before the expiry
        // field existed simply leave this field undefined.
        let expiresAt: string | null | undefined;
        if (typeof obj.expiresAt === "string" && obj.expiresAt.trim()) {
          const parsed = new Date(obj.expiresAt);
          expiresAt = Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
        } else if (obj.expiresAt === null) {
          expiresAt = null;
        }
        return { url, filename, contentType, size, ...(expiresAt !== undefined ? { expiresAt } : {}) };
      }
      return null;
    })
    .filter((d): d is VerificationDocument => d !== null);
}
