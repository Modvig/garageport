export function humanConfirmationEnabled(value: string | undefined): boolean {
  return value === "1";
}

export function workerOrigin(mcpResource: string): string {
  return mcpResource.replace(/\/mcp\/?$/, "");
}

export function confirmUrl(mcpResource: string, confirmId: string): string {
  return `${workerOrigin(mcpResource)}/confirm?id=${encodeURIComponent(confirmId)}`;
}
