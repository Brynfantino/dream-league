import assert from "node:assert/strict";
import { test } from "node:test";

import { playerPageHref } from "@/lib/league/player-links";

test("playerPageHref stays inside the given league site", () => {
  assert.equal(
    playerPageHref("abc-123", "dream-league-founders"),
    "/l/dream-league-founders/player-page?player=abc-123",
  );
  assert.equal(
    playerPageHref("abc-123"),
    "/l/dream-league/player-page?player=abc-123",
  );
});
