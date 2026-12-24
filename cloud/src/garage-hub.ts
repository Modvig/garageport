import { DurableObject } from "cloudflare:workers";
import {
  clearAuthFailures,
  emptyAuthGuard,
  isAuthLocked,
  recordAuthFailure,
  type AuthGuardState,
} from "./auth-guard";
import {
  acknowledge,
  emptyState,
  queuePulse,
  snapshot,
  takeCommand,
  type AckInput,
  type GarageState,
  type StatusSnapshot,
} from "./garage-state";

export class GarageHub extends DurableObject<Env> {
  private async load(): Promise<GarageState> {
    return (await this.ctx.storage.get<GarageState>("state")) ?? emptyState();
  }

  private async save(state: GarageState): Promise<void> {
    await this.ctx.storage.put("state", state);
  }

  async status(): Promise<StatusSnapshot> {
    const state = await this.load();
    return snapshot(state, Date.now());
  }

  async queuePulse(): Promise<
    { ok: true; commandId: string } | { ok: false; error: string }
  > {
    const now = Date.now();
    const result = queuePulse(await this.load(), now, crypto.randomUUID());
    await this.save(result.state);
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, commandId: result.command.id };
  }

  async poll(): Promise<{ command: { id: string; action: "pulse" } | null }> {
    const result = takeCommand(await this.load(), Date.now());
    await this.save(result.state);
    if (!result.command) return { command: null };
    return { command: { id: result.command.id, action: "pulse" } };
  }

  async ack(input: AckInput): Promise<StatusSnapshot> {
    const state = acknowledge(await this.load(), Date.now(), input);
    await this.save(state);
    return snapshot(state, Date.now());
  }

  private async loadAuthGuard(): Promise<AuthGuardState> {
    return (await this.ctx.storage.get<AuthGuardState>("authGuard")) ?? emptyAuthGuard();
  }

  async authLocked(now = Date.now()): Promise<boolean> {
    return isAuthLocked(await this.loadAuthGuard(), now);
  }

  async recordAuthFailure(now = Date.now()): Promise<boolean> {
    const next = recordAuthFailure(await this.loadAuthGuard(), now);
    await this.ctx.storage.put("authGuard", next);
    return isAuthLocked(next, now);
  }

  async clearAuthFailures(): Promise<void> {
    await this.ctx.storage.put("authGuard", clearAuthFailures());
  }
}
