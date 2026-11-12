type AnchorLike = {
  publishedAt?: string | null;
  createdAt?: string | null;
  expiresAt?: string | null;
};

export const ANCHOR_DISPLAY_MAX_AGE_DAYS = 5;

export const anchorFilterOptions = [
  "Today",
  "Yesterday",
  "2 days ago",
  "3 days ago",
  "4 days ago",
  "5 days ago",
];

export function getAnchorDaysAgo(filter: string): number {
  if (filter === "Today") return 0;
  if (filter === "Yesterday") return 1;
  const match = filter.match(/(\d+) days ago/);
  return match ? parseInt(match[1], 10) : 0;
}

export function utcDateStr(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function anchorDateForDaysAgo(
  daysAgo: number,
  now: Date = new Date(),
): string {
  return utcDateStr(
    new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - daysAgo,
      ),
    ),
  );
}

/**
 * The day an anchor aired. `published_at` is authoritative; `created_at` is
 * only a fallback for payloads that predate the publishedAt field.
 */
export function getAnchorDate(anchor?: AnchorLike | null): string | undefined {
  return anchor?.publishedAt || anchor?.createdAt || undefined;
}

export function getAnchorUtcDate(
  anchor?: AnchorLike | null,
): string | undefined {
  const value = getAnchorDate(anchor);
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return utcDateStr(date);
}

export function resolveAnchorForDate<T extends AnchorLike>(
  queryAnchor: T | null | undefined,
  pastAnchors: T[] | undefined,
  date: string,
): T | undefined {
  if (queryAnchor) return queryAnchor;
  return pastAnchors?.find((anchor) => getAnchorUtcDate(anchor) === date);
}

/**
 * Mirrors the backend display window: an anchor stays visible for
 * ANCHOR_DISPLAY_MAX_AGE_DAYS after it expires.
 */
export function isAnchorWithinDisplayWindow(
  anchor?: AnchorLike | null,
  nowMs: number = Date.now(),
): boolean {
  if (!anchor) return false;
  if (!anchor.expiresAt) return true;
  const expires = new Date(anchor.expiresAt).getTime();
  if (Number.isNaN(expires)) return true;
  return expires >= nowMs - ANCHOR_DISPLAY_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
}

export function doesAnchorExistForDaysAgo(
  pastAnchors: AnchorLike[] | undefined,
  daysAgo: number,
  now: Date = new Date(),
): boolean {
  if (daysAgo === 0) return true;
  const target = anchorDateForDaysAgo(daysAgo, now);
  return (pastAnchors ?? []).some(
    (anchor) => getAnchorUtcDate(anchor) === target,
  );
}

export function getAvailableAnchorFilters(
  pastAnchors: AnchorLike[] | undefined,
  activeAnchor?: AnchorLike | null,
  anchorDates?: string[] | null,
  now: Date = new Date(),
): string[] {
  const availableDates = new Set<string>();

  for (const date of anchorDates ?? []) {
    if (date) availableDates.add(date);
  }

  const activeDate = getAnchorUtcDate(activeAnchor);
  if (activeDate) availableDates.add(activeDate);

  for (const anchor of pastAnchors ?? []) {
    const date = getAnchorUtcDate(anchor);
    if (date) availableDates.add(date);
  }

  return anchorFilterOptions.filter((option) =>
    availableDates.has(anchorDateForDaysAgo(getAnchorDaysAgo(option), now)),
  );
}
