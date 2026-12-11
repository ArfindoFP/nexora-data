export const HOLD_DURATION_MS = 3000;

export function canFinishHold(
  elapsedMs: number,
  durationMs: number,
  stillHolding: boolean,
) {
  return stillHolding && elapsedMs >= durationMs;
}
