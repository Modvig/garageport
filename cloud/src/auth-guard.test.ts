import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTH_LOCK_MS,
  AUTH_MAX_FAILURES,
  clearAuthFailures,
  emptyAuthGuard,
  isAuthLocked,
  recordAuthFailure,
} from "./auth-guard.ts";

describe("auth guard", () => {
  it("locks after repeated failures", () => {
    let state = emptyAuthGuard();
    for (let i = 0; i < AUTH_MAX_FAILURES; i += 1) {
      state = recordAuthFailure(state, 1_000 + i);
    }
    assert.equal(isAuthLocked(state, 1_000 + AUTH_MAX_FAILURES), true);
    assert.equal(state.lockedUntil, 1_000 + AUTH_MAX_FAILURES - 1 + AUTH_LOCK_MS);
  });

  it("unlocks after the lock window", () => {
    let state = emptyAuthGuard();
    for (let i = 0; i < AUTH_MAX_FAILURES; i += 1) {
      state = recordAuthFailure(state, 1_000);
    }
    const unlockedAt = (state.lockedUntil ?? 0) + 1;
    assert.equal(isAuthLocked(state, unlockedAt), false);
    state = recordAuthFailure(state, unlockedAt);
    assert.equal(state.failures, 1);
    assert.equal(state.lockedUntil, null);
  });

  it("clears failures after a successful check", () => {
    const cleared = clearAuthFailures();
    assert.deepEqual(cleared, emptyAuthGuard());
  });
});
