import { Storage, type File } from "@google-cloud/storage";
import { randomUUID } from "crypto";

// The object-storage credential/signing sidecar. Defaults to Replit's local
// sidecar, but is overridable so the server can point at an equivalent signer
// when deployed off Replit (full off-Replit storage also needs real GCS creds).
const REPLIT_SIDECAR_ENDPOINT =
  process.env.OBJECT_STORAGE_SIDECAR_ENDPOINT?.trim() || "http://127.0.0.1:1106";

export const objectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }
    return dir;
  }

  async getObjectEntityUploadURL(): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);
    return signObjectURL({ bucketName, objectName, method: "PUT", ttlSec: 900 });
  }

  async getObjectEntityDownloadURL(objectPath: string, ttlSec: number = 600): Promise<string> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }
    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }
    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    return signObjectURL({ bucketName, objectName, method: "GET", ttlSec });
  }

  private resolveEntityPath(objectPath: string): { bucketName: string; objectName: string } {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }
    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }
    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    return parseObjectPath(`${entityDir}${entityId}`);
  }

  async readObjectEntityBytes(objectPath: string, maxBytes: number): Promise<Buffer> {
    const { bucketName, objectName } = this.resolveEntityPath(objectPath);
    const file = objectStorageClient.bucket(bucketName).file(objectName);
    const [buf] = await file.download({ start: 0, end: Math.max(0, maxBytes - 1) });
    return buf;
  }

  async deleteObjectEntity(objectPath: string): Promise<void> {
    const { bucketName, objectName } = this.resolveEntityPath(objectPath);
    await deleteObject(bucketName, objectName);
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }
    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;
    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }
    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }
    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }
}

export function getPrivateObjectDir(): string | null {
  const dir = process.env["PRIVATE_OBJECT_DIR"];
  if (!dir || dir.trim().length === 0) return null;
  return dir.replace(/\/+$/, "");
}

export function parseObjectPath(path: string): { bucketName: string; objectName: string } {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const parts = normalized.split("/").filter((p) => p.length > 0);
  if (parts.length < 2) {
    throw new Error(`Invalid object path: ${path}`);
  }
  return {
    bucketName: parts[0]!,
    objectName: parts.slice(1).join("/"),
  };
}

export interface ListedObject {
  name: string;
  timeCreated: Date | null;
  // Size in bytes as reported by the storage backend, or null when the
  // metadata is missing/unparseable. Surfaced so the abandoned-upload
  // cleanup can total reclaimed storage per run.
  size: number | null;
}

export async function listUploadObjects(prefix: string): Promise<ListedObject[]> {
  const { bucketName, objectName } = parseObjectPath(prefix);
  const bucket = objectStorageClient.bucket(bucketName);
  const [files] = await bucket.getFiles({ prefix: objectName });
  return files.map((f: File) => {
    const tc = f.metadata?.timeCreated;
    const rawSize = f.metadata?.size;
    let size: number | null = null;
    if (typeof rawSize === "number" && Number.isFinite(rawSize)) {
      size = rawSize;
    } else if (typeof rawSize === "string" && rawSize.length > 0) {
      const parsed = Number(rawSize);
      if (Number.isFinite(parsed)) size = parsed;
    }
    return {
      name: f.name,
      timeCreated: typeof tc === "string" ? new Date(tc) : null,
      size,
    };
  });
}

export async function deleteObject(bucketName: string, objectName: string): Promise<void> {
  await objectStorageClient.bucket(bucketName).file(objectName).delete({ ignoreNotFound: true });
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  ttlSec: number;
}): Promise<string> {
  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(30_000),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`
    );
  }
  const { signed_url: signedURL } = (await response.json()) as { signed_url: string };
  return signedURL;
}
