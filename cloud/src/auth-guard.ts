export const AUTH_MAX_FAILURES = 5;
export const AUTH_LOCK_MS = 15 * 60 * 1000;

export type AuthGuardState = {
  failures: number;
  lockedUntil: number | null;
};

export function emptyAuthGuard(): AuthGuardState {
  return { failures: 0, lockedUntil: null };
}

export function isAuthLocked(state: AuthGuardState, now: number): boolean {
  return state.lockedUntil !== null && now < state.lockedUntil;
}

export function recordAuthFailure(state: AuthGuardState, now: number): AuthGuardState {
  if (isAuthLocked(state, now)) return state;

  const failures =
    state.lockedUntil !== null && now >= state.lockedUntil ? 1 : state.failures + 1;

  if (failures >= AUTH_MAX_FAILURES) {
    return { failures, lockedUntil: now + AUTH_LOCK_MS };
  }

  return { failures, lockedUntil: null };
}

export function clearAuthFailures(): AuthGuardState {
  return emptyAuthGuard();
}
