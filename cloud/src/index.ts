import { env } from "cloudflare:workers";
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import defaultHandler from "./auth";
import { GarageHub } from "./garage-hub";
import { mcpHandler } from "./mcp";

export { GarageHub };

export default new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: {
    fetch(request: Request, bindings: Env, ctx: ExecutionContext) {
      return mcpHandler(request, bindings, ctx);
    },
  },
  defaultHandler,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/token",
  clientRegistrationEndpoint: "/register",
  scopesSupported: ["mcp:read", "mcp:write", "offline_access"],
  requiredScopes: ["mcp:read", "mcp:write"],
  clientIdMetadataDocumentEnabled: true,
  resourceMetadata: { resource: env.MCP_RESOURCE },
});
