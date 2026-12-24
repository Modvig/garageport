import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyState, snapshot } from "./garage-state.ts";
import {
  interpretPulseProgress,
  spokenPulseResult,
  spokenQueueError,
  spokenStatus,
} from "./shortcuts-replies.ts";

describe("shortcuts spoken replies", () => {
  it("never claims the door moved", () => {
    const status = snapshot(emptyState(), 1_000);
    const spoken = spokenStatus(status);
    assert.match(spoken, /ESP32 is offline/);
    assert.match(spoken, /Door position is unknown/);
    assert.doesNotMatch(spoken, /door is open|door is closed/i);
  });

  it("explains queue refusals", () => {
    assert.equal(
      spokenQueueError("device_offline"),
      "Pulse was not queued: the ESP32 is offline.",
    );
    assert.equal(
      spokenQueueError("rate_limited"),
      "Pulse was not queued: wait 60 seconds after a successful pulse.",
    );
  });
});

describe("shortcuts pulse confirmation", () => {
  it("treats a matching ack as confirmation", () => {
    const status = snapshot(
      {
        ...emptyState(),
        lastCommandId: "cmd-1",
        lastPulseAt: 2_000,
        lastDryRun: true,
      },
      2_000,
    );
    const progress = interpretPulseProgress("cmd-1", status);
    assert.deepEqual(progress, { state: "confirmed", dryRun: true });
    assert.match(spokenPulseResult(progress), /Dry-run pulse sent/);
    assert.match(spokenPulseResult(progress), /does not prove the door moved/);
  });

  it("keeps waiting while the command is pending", () => {
    const status = snapshot(
      {
        ...emptyState(),
        pending: {
          id: "cmd-1",
          action: "pulse",
          createdAt: 1_000,
          expiresAt: 21_000,
          deliveredAt: null,
        },
      },
      1_100,
    );
    assert.deepEqual(interpretPulseProgress("cmd-1", status), {
      state: "pending",
    });
  });

  it("reports an ESP32 pulse failure", () => {
    const status = snapshot(
      {
        ...emptyState(),
        lastCommandId: "cmd-1",
        lastError: "cooldown",
      },
      2_000,
    );
    const progress = interpretPulseProgress("cmd-1", status);
    assert.deepEqual(progress, { state: "failed", error: "cooldown" });
    assert.match(spokenPulseResult(progress), /pulse failure: cooldown/);
  });
});
