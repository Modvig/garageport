import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseDeviceAck } from "./device-ack.ts";

describe("parseDeviceAck", () => {
  it("accepts a valid ack", () => {
    assert.deepEqual(
      parseDeviceAck({ commandId: "cmd-1", ok: true, dryRun: true }),
      { commandId: "cmd-1", ok: true, dryRun: true, error: undefined },
    );
  });

  it("rejects malformed bodies", () => {
    assert.equal(parseDeviceAck(null), null);
    assert.equal(parseDeviceAck({ commandId: "cmd-1" }), null);
    assert.equal(parseDeviceAck({ commandId: "cmd-1", ok: "yes" }), null);
    assert.equal(
      parseDeviceAck({ commandId: "cmd-1", ok: false, error: "x".repeat(201) }),
      null,
    );
  });
});
