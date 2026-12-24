import { escapeHtml } from "./crypto";

const styles = `
  :root { color-scheme: light dark; font-family: ui-sans-serif, system-ui, sans-serif; }
  body { margin: 0; background: #111; color: #f4f1ea; }
  main { max-width: 40rem; margin: 0 auto; padding: 2.5rem 1.25rem; }
  h1 { font-size: 1.8rem; margin: 0 0 0.75rem; }
  p, li { line-height: 1.5; }
  .card { background: #1c1c1c; border: 1px solid #333; border-radius: 16px; padding: 1.25rem; }
  label { display: block; margin: 1rem 0 0.4rem; }
  input[type=password] { width: 100%; box-sizing: border-box; padding: 0.75rem; border-radius: 10px; border: 1px solid #555; background: #111; color: inherit; }
  .actions { display: flex; gap: 0.75rem; margin-top: 1.25rem; }
  button { border: 0; border-radius: 999px; padding: 0.7rem 1.1rem; font: inherit; cursor: pointer; }
  .allow { background: #e8b84a; color: #111; }
  .deny { background: #333; color: #f4f1ea; }
  .warn { color: #e8b84a; }
  .muted { color: #b9b3a7; }
`;

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>${styles}</style>
  </head>
  <body>
    <main>${body}</main>
  </body>
</html>`;
}

export function homePage(): string {
  return layout(
    "GaragePort",
    `<h1>GaragePort</h1>
     <div class="card">
       <p>This Worker lets an authorized MCP client or Apple Shortcut pulse the garage opener. Knowing the URL is not enough: MCP clients must complete owner authorization, and Shortcuts must send the Shortcuts token.</p>
       <p class="muted">MCP endpoint: <code>/mcp</code></p>
       <p class="muted">Shortcuts endpoints: <code>GET /api/status</code>, <code>POST /api/pulse</code></p>
     </div>`,
  );
}

export function errorPage(message: string): string {
  return layout(
    "GaragePort authorization",
    `<h1>Authorization failed</h1>
     <div class="card"><p>${escapeHtml(message)}</p></div>`,
  );
}

export function consentPage(input: {
  clientName: string;
  clientDomain?: string;
  redirectHost: string;
  redirectIsLoopback: boolean;
  scopes: string[];
  handle: string;
  error?: string;
}): string {
  const origin = input.clientDomain
    ? `Published by ${escapeHtml(input.clientDomain)}.`
    : "This app registered itself; its name is not verified.";
  const scopes = input.scopes
    .map((scope) => `<li>${escapeHtml(scope)}</li>`)
    .join("");
  const loopback = input.redirectIsLoopback
    ? `<p class="warn">This sends access to an app on your computer. Continue only if you just started signing in from it.</p>`
    : "";
  const error = input.error
    ? `<p class="warn">${escapeHtml(input.error)}</p>`
    : "";

  return layout(
    "Authorize GaragePort",
    `<h1>Allow ${escapeHtml(input.clientName)}?</h1>
     <div class="card">
       <p>${origin} Access will be sent to <strong>${escapeHtml(input.redirectHost)}</strong>.</p>
       ${loopback}
       <p>This connector can ask the garage ESP32 to pulse the opener.</p>
       <ul>${scopes}</ul>
       ${error}
       <form method="post" action="/authorize">
         <input type="hidden" name="handle" value="${escapeHtml(input.handle)}" />
         <label for="passphrase">Owner passphrase</label>
         <input id="passphrase" name="passphrase" type="password" autocomplete="current-password" required />
         <div class="actions">
           <button class="allow" type="submit" name="decision" value="approve">Allow</button>
           <button class="deny" type="submit" name="decision" value="deny">Deny</button>
         </div>
       </form>
     </div>`,
  );
}
