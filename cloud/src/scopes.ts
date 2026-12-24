export const MCP_READ = "mcp:read";
export const MCP_WRITE = "mcp:write";
export const OFFLINE_ACCESS = "offline_access";

const GRANTABLE = new Set([MCP_READ, MCP_WRITE, OFFLINE_ACCESS]);

export function grantableScopes(requested: string[]): string[] {
  const granted = [...new Set(requested.filter((scope) => GRANTABLE.has(scope)))];
  if (!granted.includes(MCP_READ)) granted.unshift(MCP_READ);
  return granted;
}

export function hasScope(scopes: readonly string[] | undefined, needed: string): boolean {
  return Boolean(scopes?.includes(needed));
}
