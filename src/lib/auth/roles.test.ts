import assert from "node:assert/strict";

import {
  canAccessCommissionerConsole,
  canAccessPlatformAdministration,
  roleAfterManagerLink,
  roleAfterManagerUnlink,
  roleDisplayName,
} from "./roles";

assert.equal(canAccessCommissionerConsole("commissioner"), true);
assert.equal(canAccessCommissionerConsole("platform_admin"), true);
assert.equal(canAccessCommissionerConsole("manager"), false);
assert.equal(canAccessCommissionerConsole(null), false);

assert.equal(canAccessPlatformAdministration("platform_admin"), true);
assert.equal(canAccessPlatformAdministration("commissioner"), false);

assert.equal(roleDisplayName("visitor"), "Visitor");
assert.equal(roleDisplayName("manager"), "Manager");
assert.equal(roleDisplayName("commissioner"), "League Owner");
assert.equal(roleDisplayName("platform_admin"), "Platform Administrator");
assert.equal(roleDisplayName(null), "Visitor");

assert.equal(roleAfterManagerLink("visitor"), "manager");
assert.equal(roleAfterManagerLink("manager"), "manager");
assert.equal(roleAfterManagerLink("commissioner"), "commissioner");

assert.equal(roleAfterManagerUnlink("manager", 0), "visitor");
assert.equal(roleAfterManagerUnlink("manager", 1), "manager");
assert.equal(roleAfterManagerUnlink("commissioner", 0), "commissioner");

console.log("roles tests passed");
