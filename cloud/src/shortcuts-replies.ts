import type { StatusSnapshot } from "./garage-state";

export type PulseProgress =
  | { state: "pending" }
  | { state: "confirmed"; dryRun: boolean }
  | { state: "failed"; error: string }
  | { state: "expired" };

function lastPulseLabel(status: StatusSnapshot): string {
  return status.lastPulseAt
    ? new Date(status.lastPulseAt).toISOString()
    : "never";
}

function dryRunLabel(status: StatusSnapshot): string {
  if (status.lastDryRun === null) return "unknown";
  return status.lastDryRun ? "yes" : "no";
}

export function spokenStatus(status: StatusSnapshot): string {
  const online = status.deviceOnline ? "online" : "offline";
  return [
    `ESP32 is ${online}.`,
    `Last pulse: ${lastPulseLabel(status)}.`,
    `Last pulse was dry-run: ${dryRunLabel(status)}.`,
    `Pending command: ${status.pendingCommandId ?? "none"}.`,
    `Last error: ${status.lastError ?? "none"}.`,
    "Door position is unknown because no door sensor is installed.",
  ].join(" ");
}

export function spokenQueueError(error: string): string {
  if (error === "device_offline") {
    return "Pulse was not queued: the ESP32 is offline.";
  }
  if (error === "command_pending") {
    return "Pulse was not queued: a command is already pending.";
  }
  if (error === "confirmation_pending") {
    return "Pulse was not queued: a confirmation is already waiting.";
  }
  if (error === "rate_limited") {
    return "Pulse was not queued: wait 60 seconds after a successful pulse.";
  }
  if (error === "confirmation_missing") {
    return "Pulse was not queued: the confirmation link is missing or expired.";
  }
  return `Pulse was not queued: ${error}.`;
}

export function interpretPulseProgress(
  commandId: string,
  status: StatusSnapshot,
): PulseProgress {
  if (status.lastCommandId === commandId) {
    if (status.lastError) return { state: "failed", error: status.lastError };
    return { state: "confirmed", dryRun: Boolean(status.lastDryRun) };
  }
  if (status.pendingCommandId === commandId) return { state: "pending" };
  if (status.lastError === "command_expired") return { state: "expired" };
  return { state: "pending" };
}

export function spokenPulseResult(progress: PulseProgress): string {
  if (progress.state === "confirmed") {
    if (progress.dryRun) {
      return "Dry-run pulse sent. The relay was not driven. This does not prove the door moved.";
    }
    return "Pulse sent. This does not prove the door moved.";
  }
  if (progress.state === "failed") {
    return `The ESP32 reported a pulse failure: ${progress.error}.`;
  }
  if (progress.state === "expired") {
    return "Pulse expired before the ESP32 fetched it. This does not prove the door moved.";
  }
  return "Pulse queued. The ESP32 has not confirmed it yet. This does not prove the door moved.";
}
