export const DEVICE_ONLINE_MS = 15_000;
export const COMMAND_TTL_MS = 20_000;
export const PULSE_COOLDOWN_MS = 60_000;

export type PendingCommand = {
  id: string;
  action: "pulse";
  createdAt: number;
  expiresAt: number;
  deliveredAt: number | null;
};

export type PendingConfirm = {
  id: string;
  createdAt: number;
  expiresAt: number;
};

export type GarageState = {
  pending: PendingCommand | null;
  pendingConfirm: PendingConfirm | null;
  lastPollAt: number | null;
  lastAckAt: number | null;
  lastPulseAt: number | null;
  lastCommandId: string | null;
  lastError: string | null;
  lastDryRun: boolean | null;
  deviceOnlineHint: boolean;
};

export type StatusSnapshot = {
  deviceOnline: boolean;
  lastPollAt: number | null;
  lastAckAt: number | null;
  lastPulseAt: number | null;
  lastCommandId: string | null;
  lastError: string | null;
  lastDryRun: boolean | null;
  pendingCommandId: string | null;
  pendingConfirmId: string | null;
  doorPosition: "unknown";
};

export function emptyState(): GarageState {
  return {
    pending: null,
    pendingConfirm: null,
    lastPollAt: null,
    lastAckAt: null,
    lastPulseAt: null,
    lastCommandId: null,
    lastError: null,
    lastDryRun: null,
    deviceOnlineHint: false,
  };
}

export function isDeviceOnline(state: GarageState, now: number): boolean {
  return state.lastPollAt !== null && now - state.lastPollAt <= DEVICE_ONLINE_MS;
}

export function snapshot(state: GarageState, now: number): StatusSnapshot {
  return {
    deviceOnline: isDeviceOnline(state, now),
    lastPollAt: state.lastPollAt,
    lastAckAt: state.lastAckAt,
    lastPulseAt: state.lastPulseAt,
    lastCommandId: state.lastCommandId,
    lastError: state.lastError,
    lastDryRun: state.lastDryRun,
    pendingCommandId: state.pending?.id ?? null,
    pendingConfirmId: state.pendingConfirm?.id ?? null,
    doorPosition: "unknown",
  };
}

function expirePending(state: GarageState, now: number): GarageState {
  if (!state.pending) return state;
  if (now <= state.pending.expiresAt) return state;
  return {
    ...state,
    pending: null,
    lastError: "command_expired",
  };
}

export function recordPoll(state: GarageState, now: number): GarageState {
  return expirePending(
    {
      ...state,
      lastPollAt: now,
      deviceOnlineHint: true,
    },
    now,
  );
}

export type QueueResult =
  | { ok: true; state: GarageState; command: PendingCommand }
  | { ok: false; state: GarageState; error: string };

export function queuePulse(
  state: GarageState,
  now: number,
  commandId: string,
): QueueResult {
  const current = expirePending(state, now);

  if (!isDeviceOnline(current, now)) {
    return { ok: false, state: current, error: "device_offline" };
  }
  if (current.pending) {
    return { ok: false, state: current, error: "command_pending" };
  }
  if (current.pendingConfirm) {
    return { ok: false, state: current, error: "confirmation_pending" };
  }
  if (
    current.lastPulseAt !== null &&
    now - current.lastPulseAt < PULSE_COOLDOWN_MS
  ) {
    return { ok: false, state: current, error: "rate_limited" };
  }

  const command: PendingCommand = {
    id: commandId,
    action: "pulse",
    createdAt: now,
    expiresAt: now + COMMAND_TTL_MS,
    deliveredAt: null,
  };

  return {
    ok: true,
    command,
    state: {
      ...current,
      pending: command,
      lastError: null,
    },
  };
}

export type PollResult = {
  state: GarageState;
  command: PendingCommand | null;
};

export function takeCommand(state: GarageState, now: number): PollResult {
  const current = recordPoll(state, now);
  if (!current.pending || current.pending.deliveredAt !== null) {
    return { state: current, command: null };
  }

  const delivered: PendingCommand = {
    ...current.pending,
    deliveredAt: now,
  };

  return {
    command: delivered,
    state: {
      ...current,
      pending: delivered,
    },
  };
}

export type AckInput = {
  commandId: string;
  ok: boolean;
  dryRun: boolean;
  error?: string;
};

export function acknowledge(
  state: GarageState,
  now: number,
  ack: AckInput,
): GarageState {
  const current = expirePending(state, now);
  if (!current.pending || current.pending.id !== ack.commandId) {
    return {
      ...current,
      lastError: "unknown_command",
    };
  }

  return {
    ...current,
    pending: null,
    lastAckAt: now,
    lastPulseAt: ack.ok ? now : current.lastPulseAt,
    lastCommandId: ack.commandId,
    lastDryRun: ack.dryRun,
    lastError: ack.ok ? null : ack.error ?? "pulse_failed",
  };
}

export const CONFIRM_TTL_MS = 120_000;

export function normalizeState(state: GarageState): GarageState {
  return {
    ...state,
    pendingConfirm: state.pendingConfirm ?? null,
  };
}

export function expireConfirm(state: GarageState, now: number): GarageState {
  const current = normalizeState(state);
  if (!current.pendingConfirm) return current;
  if (now <= current.pendingConfirm.expiresAt) return current;
  return {
    ...current,
    pendingConfirm: null,
    lastError: "confirmation_expired",
  };
}

export type ConfirmRequestResult =
  | { ok: true; state: GarageState; confirm: PendingConfirm }
  | { ok: false; state: GarageState; error: string };

export function requestConfirm(
  state: GarageState,
  now: number,
  confirmId: string,
): ConfirmRequestResult {
  const current = expireConfirm(state, now);

  if (!isDeviceOnline(current, now)) {
    return { ok: false, state: current, error: "device_offline" };
  }
  if (current.pending) {
    return { ok: false, state: current, error: "command_pending" };
  }
  if (current.pendingConfirm) {
    return { ok: true, state: current, confirm: current.pendingConfirm };
  }
  if (
    current.lastPulseAt !== null &&
    now - current.lastPulseAt < PULSE_COOLDOWN_MS
  ) {
    return { ok: false, state: current, error: "rate_limited" };
  }

  const confirm: PendingConfirm = {
    id: confirmId,
    createdAt: now,
    expiresAt: now + CONFIRM_TTL_MS,
  };

  return {
    ok: true,
    confirm,
    state: {
      ...current,
      pendingConfirm: confirm,
      lastError: null,
    },
  };
}

export function readConfirm(
  state: GarageState,
  now: number,
  confirmId: string,
): PendingConfirm | null {
  const current = expireConfirm(state, now);
  if (!current.pendingConfirm || current.pendingConfirm.id !== confirmId) {
    return null;
  }
  return current.pendingConfirm;
}

export function cancelConfirm(
  state: GarageState,
  now: number,
  confirmId: string,
): GarageState {
  const current = expireConfirm(state, now);
  if (!current.pendingConfirm || current.pendingConfirm.id !== confirmId) {
    return current;
  }
  return {
    ...current,
    pendingConfirm: null,
  };
}

export function confirmAndQueue(
  state: GarageState,
  now: number,
  confirmId: string,
  commandId: string,
): QueueResult {
  const current = expireConfirm(state, now);
  if (!current.pendingConfirm || current.pendingConfirm.id !== confirmId) {
    return { ok: false, state: current, error: "confirmation_missing" };
  }

  return queuePulse(
    {
      ...current,
      pendingConfirm: null,
    },
    now,
    commandId,
  );
}
