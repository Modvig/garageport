import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COMMAND_TTL_MS,
  DEVICE_ONLINE_MS,
  PULSE_COOLDOWN_MS,
  acknowledge,
  emptyState,
  queuePulse,
  takeCommand,
} from "./garage-state.ts";

describe("garage command queue", () => {
  it("refuses a pulse while the ESP32 is offline", () => {
    const result = queuePulse(emptyState(), 1_000, "cmd-1");
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, "device_offline");
  });

  it("delivers a pulse once and records the ack", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const queued = queuePulse(state, 1_100, "cmd-1");
    assert.equal(queued.ok, true);
    if (!queued.ok) return;
    state = queued.state;

    const firstPoll = takeCommand(state, 1_200);
    assert.equal(firstPoll.command?.id, "cmd-1");
    state = firstPoll.state;

    const secondPoll = takeCommand(state, 1_300);
    assert.equal(secondPoll.command, null);

    state = acknowledge(state, 1_400, {
      commandId: "cmd-1",
      ok: true,
      dryRun: true,
    });
    assert.equal(state.pending, null);
    assert.equal(state.lastDryRun, true);
    assert.equal(state.lastPulseAt, 1_400);
  });

  it("expires undelivered commands", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const queued = queuePulse(state, 1_100, "cmd-1");
    assert.equal(queued.ok, true);
    if (!queued.ok) return;
    state = takeCommand(queued.state, 1_100 + COMMAND_TTL_MS + 1).state;
    assert.equal(state.pending, null);
    assert.equal(state.lastError, "command_expired");
  });

  it("enforces cooldown after a successful pulse", () => {
    let state = takeCommand(emptyState(), 1_000).state;
    const queued = queuePulse(state, 1_100, "cmd-1");
    assert.equal(queued.ok, true);
    if (!queued.ok) return;
    state = takeCommand(queued.state, 1_200).state;
    state = acknowledge(state, 1_300, {
      commandId: "cmd-1",
      ok: true,
      dryRun: false,
    });
    state = takeCommand(state, 1_300 + PULSE_COOLDOWN_MS - 2).state;
    const again = queuePulse(state, 1_300 + PULSE_COOLDOWN_MS - 1, "cmd-2");
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.error, "rate_limited");

    state = takeCommand(state, 1_300 + PULSE_COOLDOWN_MS).state;
    const afterCooldown = queuePulse(state, 1_300 + PULSE_COOLDOWN_MS, "cmd-3");
    assert.equal(afterCooldown.ok, true);
  });
});
