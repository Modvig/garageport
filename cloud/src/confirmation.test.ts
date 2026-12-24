import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { humanConfirmationEnabled } from "./confirmation.ts";
import {
  CONFIRM_TTL_MS,
  cancelConfirm,
  confirmAndQueue,
  emptyState,
  requestConfirm,
  takeCommand,
} from "./garage-state.ts";

describe("human confirmation flag", () => {
  it("turns on only for 1", () => {
    assert.equal(humanConfirmationEnabled("1"), true);
    assert.equal(humanConfirmationEnabled("0"), false);
    assert.equal(humanConfirmationEnabled(undefined), false);
  });
});

describe("pulse confirmation", () => {
  it("holds a pulse until the owner confirms", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const requested = requestConfirm(state, 1_100, "confirm-1");
    assert.equal(requested.ok, true);
    if (!requested.ok) return;
    state = requested.state;
    assert.equal(state.pending, null);
    assert.equal(state.pendingConfirm?.id, "confirm-1");

    const queued = confirmAndQueue(state, 1_200, "confirm-1", "cmd-1");
    assert.equal(queued.ok, true);
    if (!queued.ok) return;
    assert.equal(queued.command.id, "cmd-1");
    assert.equal(queued.state.pendingConfirm, null);
  });

  it("reuses an unexpired confirmation", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const first = requestConfirm(state, 1_100, "confirm-1");
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const second = requestConfirm(first.state, 1_200, "confirm-2");
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.confirm.id, "confirm-1");
  });

  it("expires a confirmation", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const requested = requestConfirm(state, 1_100, "confirm-1");
    assert.equal(requested.ok, true);
    if (!requested.ok) return;
    const queued = confirmAndQueue(
      requested.state,
      1_100 + CONFIRM_TTL_MS + 1,
      "confirm-1",
      "cmd-1",
    );
    assert.equal(queued.ok, false);
    if (!queued.ok) assert.equal(queued.error, "confirmation_missing");
  });

  it("cancels a confirmation without queueing", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const requested = requestConfirm(state, 1_100, "confirm-1");
    assert.equal(requested.ok, true);
    if (!requested.ok) return;
    state = cancelConfirm(requested.state, 1_200, "confirm-1");
    assert.equal(state.pendingConfirm, null);
    assert.equal(state.pending, null);
  });

  it("keeps a live confirmation when the id does not match", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const requested = requestConfirm(state, 1_100, "confirm-1");
    assert.equal(requested.ok, true);
    if (!requested.ok) return;
    const queued = confirmAndQueue(requested.state, 1_200, "other-id", "cmd-1");
    assert.equal(queued.ok, false);
    if (!queued.ok) assert.equal(queued.error, "confirmation_missing");
    assert.equal(queued.state.pendingConfirm?.id, "confirm-1");
  });
});
