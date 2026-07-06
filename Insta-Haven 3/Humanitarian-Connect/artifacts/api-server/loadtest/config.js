// Shared k6 config for the RahmaCare load tests.
//
// Target the API base via env: `k6 run -e BASE_URL=https://staging.example.com public-read.js`.
// NEVER point the write scenarios at production — they create real rows.
import { check } from "k6";

export const BASE_URL = (__ENV.BASE_URL || "http://localhost:5001").replace(/\/$/, "");
export const API = `${BASE_URL}/api`;

// Staged ramp toward a high-concurrency target. Override VU counts with
// -e PEAK_VUS=… ; keep ramps gentle so you can watch p99/error-rate climb.
const PEAK = Number(__ENV.PEAK_VUS) || 200;
export const rampProfile = {
  stages: [
    { duration: __ENV.RAMP || "30s", target: Math.ceil(PEAK / 4) },
    { duration: __ENV.RAMP || "30s", target: PEAK },
    { duration: __ENV.HOLD || "1m", target: PEAK },
    { duration: "20s", target: 0 },
  ],
  thresholds: {
    // Tune these against staging results; they are launch-readiness gates.
    http_req_failed: ["rate<0.01"], // <1% errors
    http_req_duration: ["p(95)<800", "p(99)<2000"],
  },
};

// Low-VU smoke used in CI — proves the scripts + endpoints work, not capacity.
export const smokeProfile = {
  vus: Number(__ENV.SMOKE_VUS) || 5,
  duration: __ENV.SMOKE_DURATION || "20s",
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<2000"],
  },
};

const GOVERNORATES = ["gaza", "north_gaza", "khan_younis", "rafah", "deir_al_balah"];
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const randomGov = () => pick(GOVERNORATES);

export function expectOk(res, name) {
  check(res, {
    [`${name} status 2xx/3xx`]: (r) => r.status >= 200 && r.status < 400,
  });
}
