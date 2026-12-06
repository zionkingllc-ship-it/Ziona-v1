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

/**
 * Whole calendar days between an ISO `YYYY-MM-DD` date and "now", both in UTC.
 * Returns NaN for an unparseable string.
 */
function daysAgoForDate(dateStr: string, now: Date): number {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return NaN;
  }
  const [year, month, day] = parts;
  const dateMs = Date.UTC(year, month - 1, day);
  const nowMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Math.round((nowMs - dateMs) / (24 * 60 * 60 * 1000));
}

function labelForDaysAgo(daysAgo: number): string {
  if (daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo} days ago`;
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
  // "Today" is the live anchor — the one still within its 24h window (not
  // expired) — regardless of the calendar date it was published on. This is the
  // default selection. Past days come from the dates actually present (the
  // backend already caps these to the 5-day post-expiry display window).
  let hasToday = !!activeAnchor;

  const availableDates = new Set<string>();
  for (const date of anchorDates ?? []) {
    if (date) availableDates.add(date);
  }
  for (const anchor of pastAnchors ?? []) {
    const date = getAnchorUtcDate(anchor);
    if (date) availableDates.add(date);
  }

  const pastDays: { daysAgo: number; label: string }[] = [];
  for (const date of availableDates) {
    const daysAgo = daysAgoForDate(date, now);
    if (!Number.isFinite(daysAgo) || daysAgo < 0) continue;
    if (daysAgo === 0) {
      // An anchor published today is live by definition.
      hasToday = true;
      continue;
    }
    pastDays.push({ daysAgo, label: labelForDaysAgo(daysAgo) });
  }

  pastDays.sort((a, b) => a.daysAgo - b.daysAgo);

  return [
    ...(hasToday ? ["Today"] : []),
    ...pastDays.map((entry) => entry.label),
  ];
}
