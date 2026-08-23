export const APP_AUTH_CHANGED_EVENT = "lunch-stars-auth-changed";

export function announceAppAuthChange() {
  window.dispatchEvent(new Event(APP_AUTH_CHANGED_EVENT));
}

export async function lockLunchStars() {
  try {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) return false;
    announceAppAuthChange();
    return true;
  } catch {
    return false;
  }
}
