import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { grantableScopes, hasScope, MCP_READ, MCP_WRITE } from "./scopes.ts";

describe("grantableScopes", () => {
  it("keeps requested read and write scopes", () => {
    assert.deepEqual(grantableScopes(["mcp:read", "mcp:write", "offline_access"]), [
      "mcp:read",
      "mcp:write",
      "offline_access",
    ]);
  });

  it("does not add write when the client asked only for read", () => {
    assert.deepEqual(grantableScopes(["mcp:read"]), ["mcp:read"]);
  });

  it("always includes read", () => {
    assert.deepEqual(grantableScopes(["mcp:write"]), ["mcp:read", "mcp:write"]);
  });

  it("drops unknown scopes", () => {
    assert.deepEqual(grantableScopes(["admin", "mcp:read"]), ["mcp:read"]);
  });
});

describe("hasScope", () => {
  it("detects write access", () => {
    assert.equal(hasScope([MCP_READ, MCP_WRITE], MCP_WRITE), true);
    assert.equal(hasScope([MCP_READ], MCP_WRITE), false);
  });
});
