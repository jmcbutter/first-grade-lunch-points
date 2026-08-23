export const LUNCH_CEREMONY_QUESTION_MS = 3_000;
export const LUNCH_CEREMONY_WINNERS_MS = 15_000;

export function lunchCeremonyQuestionDelay(revealAtMs: number, nowMs: number) {
  const remainingMs = revealAtMs - nowMs;
  if (!Number.isFinite(remainingMs)) return 0;
  return Math.max(0, Math.min(remainingMs, LUNCH_CEREMONY_QUESTION_MS));
}

export function lunchCeremonyEffectiveRevealAt(triggeredAtMs: number, revealAtMs: number) {
  return triggeredAtMs + lunchCeremonyQuestionDelay(revealAtMs, triggeredAtMs);
}
