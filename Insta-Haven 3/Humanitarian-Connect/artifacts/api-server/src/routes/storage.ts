import { Router, type IRouter, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { ALLOWED_DOCUMENT_CONTENT_TYPES } from "../lib/verification-docs.js";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const uploadUrlLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "TooManyRequests", message: "Too many upload requests, please slow down." },
});

const MAX_UPLOAD_SIZE = 15 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = ALLOWED_DOCUMENT_CONTENT_TYPES;

router.post("/uploads/request-url", uploadUrlLimiter, async (req: Request, res: Response) => {
  const { name, size, contentType } = req.body ?? {};
  if (
    typeof name !== "string" ||
    name.trim().length === 0 ||
    typeof size !== "number" ||
    !Number.isFinite(size) ||
    size <= 0 ||
    typeof contentType !== "string" ||
    contentType.trim().length === 0
  ) {
    res.status(400).json({ error: "BadRequest", message: "Missing or invalid required fields." });
    return;
  }
  if (size > MAX_UPLOAD_SIZE) {
    res.status(400).json({ error: "BadRequest", message: "File is larger than the 15 MB limit." });
    return;
  }
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    res
      .status(400)
      .json({ error: "BadRequest", message: "Only PDF and image files are allowed." });
    return;
  }

  try {
    const uploadURL = await objectStorageService.getObjectEntityUploadURL();
    const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
    res.json({
      uploadURL,
      objectPath,
      metadata: { name, size, contentType },
    });
  } catch (error) {
    req.log.error({ err: error }, "Error generating upload URL");
    res.status(500).json({ error: "InternalServerError", message: "Failed to generate upload URL." });
  }
});

export default router;
