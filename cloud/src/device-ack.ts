export type DeviceAckBody = {
  commandId: string;
  ok: boolean;
  dryRun: boolean;
  error?: string;
};

export function parseDeviceAck(value: unknown): DeviceAckBody | null {
  if (!value || typeof value !== "object") return null;
  const body = value as {
    commandId?: unknown;
    ok?: unknown;
    dryRun?: unknown;
    error?: unknown;
  };
  if (typeof body.commandId !== "string" || body.commandId.length === 0) return null;
  if (body.commandId.length > 80) return null;
  if (typeof body.ok !== "boolean") return null;
  if (body.error !== undefined && typeof body.error !== "string") return null;
  if (typeof body.error === "string" && body.error.length > 200) return null;
  return {
    commandId: body.commandId,
    ok: body.ok,
    dryRun: Boolean(body.dryRun),
    error: body.error,
  };
}
