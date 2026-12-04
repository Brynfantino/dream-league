import assert from "node:assert/strict";

import { safeAuthNextPath } from "./safe-next-path";

assert.equal(safeAuthNextPath(null), "/account-settings");
assert.equal(safeAuthNextPath(""), "/account-settings");
assert.equal(safeAuthNextPath("/account-settings"), "/account-settings");
assert.equal(
  safeAuthNextPath("/matchday-centre?tab=feed"),
  "/matchday-centre?tab=feed",
);
assert.equal(safeAuthNextPath("//evil.example"), "/account-settings");
assert.equal(safeAuthNextPath("/\\evil.example"), "/account-settings");
assert.equal(safeAuthNextPath("https://evil.example"), "/account-settings");
assert.equal(safeAuthNextPath("javascript:alert(1)"), "/account-settings");
assert.equal(safeAuthNextPath("/login@evil.example"), "/account-settings");

console.log("safe-next-path tests passed");
