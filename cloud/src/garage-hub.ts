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
  cancelConfirm,
  confirmAndQueue,
  emptyState,
  expireConfirm,
  normalizeState,
  queuePulse,
  readConfirm,
  requestConfirm,
  snapshot,
  takeCommand,
  type AckInput,
  type GarageState,
  type PendingConfirm,
  type StatusSnapshot,
} from "./garage-state";

export class GarageHub extends DurableObject<Env> {
  private async load(): Promise<GarageState> {
    const stored = await this.ctx.storage.get<GarageState>("state");
    return stored ? normalizeState(stored) : emptyState();
  }

  private async save(state: GarageState): Promise<void> {
    await this.ctx.storage.put("state", state);
  }

  async status(): Promise<StatusSnapshot> {
    const now = Date.now();
    const loaded = await this.load();
    const state = expireConfirm(loaded, now);
    if (state.pendingConfirm !== loaded.pendingConfirm) {
      await this.save(state);
    }
    return snapshot(state, now);
  }

  async queuePulse(): Promise<
    { ok: true; commandId: string } | { ok: false; error: string }
  > {
    const now = Date.now();
    const result = queuePulse(
      expireConfirm(await this.load(), now),
      now,
      crypto.randomUUID(),
    );
    await this.save(result.state);
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, commandId: result.command.id };
  }

  async requestConfirm(): Promise<
    { ok: true; confirmId: string } | { ok: false; error: string }
  > {
    const result = requestConfirm(await this.load(), Date.now(), crypto.randomUUID());
    await this.save(result.state);
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, confirmId: result.confirm.id };
  }

  async readConfirm(confirmId: string): Promise<PendingConfirm | null> {
    const now = Date.now();
    const loaded = await this.load();
    const state = expireConfirm(loaded, now);
    if (state.pendingConfirm !== loaded.pendingConfirm) {
      await this.save(state);
    }
    return readConfirm(state, now, confirmId);
  }

  async cancelConfirm(confirmId: string): Promise<void> {
    await this.save(cancelConfirm(await this.load(), Date.now(), confirmId));
  }

  async confirmPulse(
    confirmId: string,
  ): Promise<{ ok: true; commandId: string } | { ok: false; error: string }> {
    const result = confirmAndQueue(
      await this.load(),
      Date.now(),
      confirmId,
      crypto.randomUUID(),
    );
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
