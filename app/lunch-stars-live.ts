export const LUNCH_STARS_CHANNEL = "lunch-stars-live";
export const LUNCH_STARS_STORAGE_KEY = "lunch-stars:last-change";

export type LunchStarsChange = {
  type: "points-awarded" | "points-undone" | "points-reset" | "class-renamed" | "class-updated" | "class-added" | "class-deleted" | "beary-settings-updated" | "seasonal-theme-updated" | "lunch-ended" | "lunch-group-changed";
  classIds?: number[];
  changedAt: number;
};

export function announceLunchStarsChange(
  type: LunchStarsChange["type"],
  classIds?: number[],
) {
  if (typeof window === "undefined") return;

  const message: LunchStarsChange = { type, classIds, changedAt: Date.now() };

  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel(LUNCH_STARS_CHANNEL);
    channel.postMessage(message);
    channel.close();
  }

  try {
    window.localStorage.setItem(LUNCH_STARS_STORAGE_KEY, JSON.stringify(message));
  } catch {
    // Private browsing can block storage. The normal refresh loop still keeps the board current.
  }
}
