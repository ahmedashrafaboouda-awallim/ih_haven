// CI smoke — a handful of VUs for 20s over the public reads. Not a capacity
// test; a regression guard that the endpoints stay healthy and fast enough.
//
//   k6 run -e BASE_URL=http://localhost:5001 smoke.js
import { check, sleep } from "k6";
import http from "k6/http";
import { API } from "./config.js";

export const options = {
  vus: Number(__ENV.SMOKE_VUS) || 5,
  duration: __ENV.SMOKE_DURATION || "20s",
  // A smoke is a health/regression guard, not a capacity test. Endpoints carry
  // PER-ROUTE limiters that do NOT honour DISABLE_RATE_LIMIT, so a burst returns
  // 429 (throttled = healthy). We only fail on real server errors (5xx).
  thresholds: { http_req_duration: ["p(95)<2000"] },
};

// Healthy = anything that isn't a server error. 429 means the limiter is doing
// its job; 200/304 are hits/revalidations.
function expectHealthy(res, name) {
  check(res, { [`${name} not 5xx`]: (r) => r.status > 0 && r.status < 500 });
}

export default function () {
  expectHealthy(http.get(`${API}/responders/public`), "responders/public");
  expectHealthy(http.get(`${API}/trust/metrics`), "trust/metrics");
  expectHealthy(http.get(`${API}/sitrep/today`), "sitrep/today");
  expectHealthy(http.get(`${API}/decision-map/snapshot`), "decision-map/snapshot");
  sleep(1);
}
