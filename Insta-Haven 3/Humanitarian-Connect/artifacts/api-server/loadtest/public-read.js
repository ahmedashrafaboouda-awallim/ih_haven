// Public-read load scenario — the CDN/cache-eligible GET traffic that dominates
// at 2M concurrent. Safe to run anywhere (no writes). These paths back the
// Wave-2 shared cache (decision-map, trust/metrics) and carry Cache-Control, so
// a CDN in front should absorb most of this before it reaches the app.
//
//   k6 run -e BASE_URL=https://staging.example.com -e PEAK_VUS=500 public-read.js
import { group, sleep } from "k6";
import http from "k6/http";
import { API, rampProfile, expectOk, randomGov } from "./config.js";

export const options = rampProfile;

export default function () {
  group("public reads", () => {
    expectOk(http.get(`${API}/responders/public`), "responders/public");
    expectOk(http.get(`${API}/trust/metrics`), "trust/metrics");
    expectOk(http.get(`${API}/sitrep/today`), "sitrep/today");
    expectOk(http.get(`${API}/decision-map/snapshot`), "decision-map/snapshot");
    expectOk(
      http.get(`${API}/decision-map/summary?gov=${randomGov()}`),
      "decision-map/summary",
    );
    expectOk(http.get(`${API}/transparency`), "transparency");
    expectOk(
      http.get(`${API}/reunification/entries?entryType=looking_for&page=1&pageSize=24`),
      "reunification/entries",
    );
  });
  sleep(Math.random() * 1.5);
}
