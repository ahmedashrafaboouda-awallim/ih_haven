// Write scenario — public beneficiary aid-request submission (POST /api/cases),
// the highest-volume write at scale. It exercises the DB write path, the
// per-endpoint write rate limiter, and priority computation.
//
// ⚠️ THIS CREATES REAL ROWS. Run it ONLY against a disposable staging database,
// never production. Expect some 429s at high VUs — that is the write limiter
// working (tune DISABLE_RATE_LIMIT / limits on the staging box if measuring raw
// throughput). We accept 201 (created) and 429 (rate-limited) as valid.
//
//   k6 run -e BASE_URL=https://staging.example.com -e PEAK_VUS=100 submit-case.js
import { check, sleep } from "k6";
import http from "k6/http";
import { API, rampProfile, randomGov, pick } from "./config.js";

export const options = rampProfile;

const NEEDS = ["food", "water", "shelter", "medical", "clothing"];
const URGENCY = ["low", "medium", "high", "critical"];

export default function () {
  const payload = JSON.stringify({
    fullName: `Load Test ${__VU}-${__ITER}`,
    phone: `+97059${String(1000000 + Math.floor(Math.random() * 8999999))}`,
    governorate: randomGov(),
    area: "loadtest-area",
    familySize: 1 + Math.floor(Math.random() * 8),
    urgencyLevel: pick(URGENCY),
    needTypes: [pick(NEEDS)],
    description: "Automated load-test submission — safe to delete.",
    contactMethod: "phone",
    consentGiven: true,
  });
  const res = http.post(`${API}/cases`, payload, {
    headers: { "Content-Type": "application/json" },
  });
  check(res, {
    "case submit 201 or 429": (r) => r.status === 201 || r.status === 429,
  });
  sleep(Math.random() * 2);
}
