import assert from "node:assert/strict";

import { safeAuthNextPath } from "./safe-next-path";

assert.equal(safeAuthNextPath(null), "/select-franchise");
assert.equal(safeAuthNextPath(""), "/select-franchise");
assert.equal(safeAuthNextPath("/account-settings"), "/account-settings");
assert.equal(safeAuthNextPath("/select-franchise"), "/select-franchise");
assert.equal(
  safeAuthNextPath("/l/dream-league/dashboard"),
  "/l/dream-league/dashboard",
);
assert.equal(
  safeAuthNextPath("/matchday-centre?tab=feed"),
  "/matchday-centre?tab=feed",
);
assert.equal(safeAuthNextPath("//evil.example"), "/select-franchise");
assert.equal(safeAuthNextPath("/\\evil.example"), "/select-franchise");
assert.equal(safeAuthNextPath("https://evil.example"), "/select-franchise");
assert.equal(safeAuthNextPath("javascript:alert(1)"), "/select-franchise");
assert.equal(safeAuthNextPath("/login@evil.example"), "/select-franchise");

console.log("safe-next-path tests passed");
