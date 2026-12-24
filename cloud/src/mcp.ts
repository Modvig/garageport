import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler, getMcpAuthContext } from "agents/mcp/server";
import { confirmUrl, humanConfirmationEnabled } from "./confirmation";
import { garageHub } from "./hub";
import { hasScope, MCP_WRITE } from "./scopes";

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

function createServer(env: Env) {
  const server = new McpServer({
    name: "GaragePort",
    version: "1.0.0",
  });

  server.registerTool(
    "garage_status",
    {
      description:
        "Check whether the garage ESP32 is online and when the last pulse was sent. Door position is unknown unless a sensor is added later. Never claim the door is open or closed.",
    },
    async () => {
      const status = await garageHub(env).status();
      const online = status.deviceOnline ? "online" : "offline";
      const lastPulse = status.lastPulseAt
        ? new Date(status.lastPulseAt).toISOString()
        : "never";
      const dryRun =
        status.lastDryRun === null
          ? "unknown"
          : status.lastDryRun
            ? "yes"
            : "no";
      return textResult(
        [
          `ESP32 is ${online}.`,
          `Last pulse: ${lastPulse}.`,
          `Last pulse was dry-run: ${dryRun}.`,
          `Pending command: ${status.pendingCommandId ?? "none"}.`,
          `Last error: ${status.lastError ?? "none"}.`,
          "Door position is unknown because no door sensor is installed.",
        ].join(" "),
      );
    },
  );

  server.registerTool(
    "pulse_garage",
    {
      description:
        "Queue one impulse for the garage opener. This is the same as pressing the wall button: it may open, stop, or close the door. Use only when the person explicitly asks to operate the garage. A second pulse is refused for 60 seconds after a successful pulse. Reply that a pulse was sent, not that the door is open.",
    },
    async (context) => {
      const scopes =
        context.http?.authInfo?.scopes ??
        (getMcpAuthContext()?.props.scope as string[] | undefined);
      if (!hasScope(scopes, MCP_WRITE)) {
        return textResult(
          "Pulse was not queued: this connector was authorized for status only.",
        );
      }
      if (humanConfirmationEnabled(env.HUMAN_CONFIRMATION)) {
        const requested = await garageHub(env).requestConfirm();
        if (!requested.ok) {
          return textResult(`Pulse was not queued: ${requested.error}.`);
        }
        return textResult(
          `Human confirmation is required. Open ${confirmUrl(env.MCP_RESOURCE, requested.confirmId)} and enter the owner passphrase to pulse. The link expires in 2 minutes. The door has not moved.`,
        );
      }
      const result = await garageHub(env).queuePulse();
      if (!result.ok) {
        return textResult(`Pulse was not queued: ${result.error}.`);
      }
      return textResult(
        `Pulse queued as ${result.commandId}. The ESP32 still has to fetch it. This does not prove the door moved.`,
      );
    },
  );

  return server;
}

export function mcpHandler(request: Request, env: Env, ctx: ExecutionContext) {
  return createMcpHandler(() => createServer(env))(request, env, ctx);
}
