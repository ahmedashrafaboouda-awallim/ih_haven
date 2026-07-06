import { Router } from "express";
import { z } from "zod/v4";
import { randomUUID, timingSafeEqual } from "node:crypto";
import rateLimit from "express-rate-limit";

/**
 * Medical Bridge — anonymous in-browser WebRTC consultation channel
 * between a person inside Gaza needing a specialist and a volunteer
 * physician anywhere in the world.
 *
 * The server is a pure SDP/ICE signalling relay. It never sees audio,
 * video, or transcripts (live captions travel peer-to-peer over an
 * RTCDataChannel, never through this server). Long-poll friendly so it
 * works on terrible 2G connections.
 *
 * Roles:
 *  - patient — the requester. Creates the room, becomes "peer A".
 *  - clinician — the volunteer. Joins an existing room as "peer B".
 *
 * Pairing:
 *  - A patient calls /open and receives a shareable shortcode +
 *    a participantToken bound to the patient seat in that room.
 *  - A clinician calls /open?role=clinician with no shortcode → matched
 *    to the oldest waiting patient (FIFO triage). Or with a shortcode →
 *    direct join. They receive their own participantToken bound to the
 *    clinician seat.
 *  - Every /signal and /poll call must present a valid participantToken
 *    that matches the asserted role. Without it the request is rejected.
 *  - Rooms TTL after 60 minutes of silence; oldest swept on every call.
 */

const router = Router();

const openLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});
const signalLimiter = rateLimit({
  windowMs: 60_000,
  max: 600, // ICE candidates can be chatty
  standardHeaders: true,
  legacyHeaders: false,
});

const ROOM_TTL_MS = 60 * 60 * 1000;
const MAX_ROOMS = 500;
const MAX_SIGNALS_PER_ROOM = 200;

type Role = "patient" | "clinician";

// "transcript" is intentionally NOT relayed by this server — captions
// travel peer-to-peer over an RTCDataChannel. Only WebRTC handshake
// payloads are accepted.
type RelaySignalType = "offer" | "answer" | "ice" | "bye";

interface Signal {
  id: string;
  fromRole: Role;
  type: RelaySignalType;
  data: unknown;
  ts: number;
}

interface Room {
  roomId: string;
  shortcode: string; // human-shareable code (e.g. MED-7K2P9)
  createdAt: number;
  lastActivityAt: number;
  patientPresent: boolean;
  clinicianPresent: boolean;
  patientToken: string;
  clinicianToken: string | null;
  // Triage hint chosen by the patient (no PII, just a category)
  specialty: string;
  language: string;
  signals: Signal[];
}

const rooms = new Map<string, Room>();
const shortcodeIndex = new Map<string, string>(); // shortcode → roomId

function sweep(): void {
  const cutoff = Date.now() - ROOM_TTL_MS;
  for (const [id, r] of rooms) {
    if (r.lastActivityAt < cutoff) {
      rooms.delete(id);
      shortcodeIndex.delete(r.shortcode);
    }
  }
  if (rooms.size > MAX_ROOMS) {
    const sorted = Array.from(rooms.values()).sort((a, b) => a.lastActivityAt - b.lastActivityAt);
    const drop = sorted.slice(0, rooms.size - MAX_ROOMS);
    for (const r of drop) {
      rooms.delete(r.roomId);
      shortcodeIndex.delete(r.shortcode);
    }
  }
}

function makeShortcode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
  let s = "MED-";
  for (let i = 0; i < 5; i++) {
    s += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return s;
}

function tokenMatches(expected: string, presented: string): boolean {
  if (typeof presented !== "string" || presented.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(presented));
  } catch {
    return false;
  }
}

function authorize(
  room: Room,
  asRole: Role,
  presentedToken: string,
): boolean {
  if (asRole === "patient") return tokenMatches(room.patientToken, presentedToken);
  if (asRole === "clinician") {
    return !!room.clinicianToken && tokenMatches(room.clinicianToken, presentedToken);
  }
  return false;
}

const openSchema = z.object({
  role: z.enum(["patient", "clinician"]),
  specialty: z.string().trim().max(60).default(""),
  language: z.string().trim().max(20).default("ar"),
  shortcode: z.string().trim().regex(/^MED-[A-Z0-9]{5}$/i).optional(),
});

router.post("/open", openLimiter, (req, res) => {
  sweep();
  const parsed = openSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const { role, specialty, language, shortcode } = parsed.data;
  const now = Date.now();

  if (role === "patient") {
    if (shortcode) {
      res.status(400).json({ error: "BadRequest", message: "Patients open new rooms; do not pass shortcode" });
      return;
    }
    const roomId = randomUUID();
    let code = makeShortcode();
    // Avoid the rare collision
    let safety = 0;
    while (shortcodeIndex.has(code) && safety < 8) {
      code = makeShortcode();
      safety++;
    }
    const patientToken = randomUUID();
    const room: Room = {
      roomId,
      shortcode: code,
      createdAt: now,
      lastActivityAt: now,
      patientPresent: true,
      clinicianPresent: false,
      patientToken,
      clinicianToken: null,
      specialty,
      language,
      signals: [],
    };
    rooms.set(roomId, room);
    shortcodeIndex.set(code, roomId);
    res.status(201).json({
      roomId,
      shortcode: code,
      role: "patient",
      participantToken: patientToken,
      partnerPresent: false,
      expiresAt: new Date(now + ROOM_TTL_MS).toISOString(),
    });
    return;
  }

  // clinician
  let room: Room | undefined;
  if (shortcode) {
    const id = shortcodeIndex.get(shortcode.toUpperCase());
    room = id ? rooms.get(id) : undefined;
    if (!room) {
      res.status(404).json({ error: "NotFound", message: "Room not found or expired" });
      return;
    }
  } else {
    // FIFO triage: oldest waiting patient with no clinician yet
    const waiting = Array.from(rooms.values())
      .filter((r) => r.patientPresent && !r.clinicianPresent)
      .sort((a, b) => a.createdAt - b.createdAt);
    room = waiting[0];
    if (!room) {
      res.status(404).json({ error: "NoPatientsWaiting", message: "No patients waiting right now" });
      return;
    }
  }
  if (room.clinicianPresent && room.clinicianToken) {
    // The seat is taken; refuse to issue a second clinician token for this room.
    res.status(409).json({ error: "RoomFull", message: "A clinician has already joined this room" });
    return;
  }
  const clinicianToken = randomUUID();
  room.clinicianPresent = true;
  room.clinicianToken = clinicianToken;
  room.lastActivityAt = now;
  res.json({
    roomId: room.roomId,
    shortcode: room.shortcode,
    role: "clinician",
    participantToken: clinicianToken,
    partnerPresent: room.patientPresent,
    specialty: room.specialty,
    language: room.language,
    expiresAt: new Date(room.createdAt + ROOM_TTL_MS).toISOString(),
  });
});

const signalSchema = z.object({
  roomId: z.string().trim().min(1).max(40),
  fromRole: z.enum(["patient", "clinician"]),
  participantToken: z.string().trim().min(8).max(80),
  type: z.enum(["offer", "answer", "ice", "bye"]),
  data: z.unknown(),
});

router.post("/signal", signalLimiter, (req, res) => {
  const parsed = signalSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const room = rooms.get(parsed.data.roomId);
  if (!room) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (!authorize(room, parsed.data.fromRole, parsed.data.participantToken)) {
    res.status(403).json({ error: "Forbidden", message: "Invalid participant token" });
    return;
  }
  // `data` is z.unknown() (arbitrary SDP/ICE) — cap its serialized size so a
  // flood of huge blobs can't exhaust the in-memory signal store. 64KB
  // comfortably covers real WebRTC signaling payloads.
  if (Buffer.byteLength(JSON.stringify(parsed.data.data ?? "")) > 64 * 1024) {
    res.status(413).json({ error: "PayloadTooLarge" });
    return;
  }
  const sig: Signal = {
    id: randomUUID(),
    fromRole: parsed.data.fromRole,
    type: parsed.data.type,
    data: parsed.data.data,
    ts: Date.now(),
  };
  room.signals.push(sig);
  // cap signal buffer
  if (room.signals.length > MAX_SIGNALS_PER_ROOM) {
    room.signals.splice(0, room.signals.length - MAX_SIGNALS_PER_ROOM);
  }
  room.lastActivityAt = Date.now();
  if (parsed.data.type === "bye") {
    if (parsed.data.fromRole === "patient") {
      room.patientPresent = false;
    }
    if (parsed.data.fromRole === "clinician") {
      room.clinicianPresent = false;
    }
  }
  res.status(201).json({ ok: true, signalId: sig.id });
});

const pollSchema = z.object({
  roomId: z.string().trim().min(1).max(40),
  asRole: z.enum(["patient", "clinician"]),
  participantToken: z.string().trim().min(8).max(80),
  since: z.coerce.number().int().min(0).default(0),
});

router.get("/poll", signalLimiter, (req, res) => {
  const parsed = pollSchema.safeParse(req.query ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "ValidationFailed", details: parsed.error.issues });
    return;
  }
  const room = rooms.get(parsed.data.roomId);
  if (!room) {
    res.status(404).json({ error: "NotFound" });
    return;
  }
  if (!authorize(room, parsed.data.asRole, parsed.data.participantToken)) {
    res.status(403).json({ error: "Forbidden", message: "Invalid participant token" });
    return;
  }
  room.lastActivityAt = Date.now();
  // return signals NOT from this role (we don't echo our own back) and after `since`
  const newSignals = room.signals.filter(
    (s) => s.ts > parsed.data.since && s.fromRole !== parsed.data.asRole,
  );
  res.json({
    roomId: room.roomId,
    partnerPresent: parsed.data.asRole === "patient" ? room.clinicianPresent : room.patientPresent,
    signals: newSignals,
    serverTime: Date.now(),
  });
});

router.get("/stats", openLimiter, (_req, res) => {
  sweep();
  let waiting = 0;
  let active = 0;
  for (const r of rooms.values()) {
    if (r.patientPresent && !r.clinicianPresent) waiting++;
    else if (r.patientPresent && r.clinicianPresent) active++;
  }
  res.json({
    waitingPatients: waiting,
    activeConsultations: active,
    totalRooms: rooms.size,
  });
});

export default router;
