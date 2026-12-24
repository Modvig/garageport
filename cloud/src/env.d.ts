interface Env {
  OAUTH_PROVIDER: import("@cloudflare/workers-oauth-provider").OAuthHelpers;
  SHORTCUTS_TOKEN: string;
  HUMAN_CONFIRMATION: string;
  MCP_RESOURCE: string;
}
