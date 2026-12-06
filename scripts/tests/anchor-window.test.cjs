const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function loadWindow() {
  const file = path.resolve(__dirname, "../../utils/circles/anchorWindow.ts");
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(
    code,
    { module, exports: module.exports },
    { filename: file },
  );
  return module.exports;
}

const anchorWindow = loadWindow();
const now = new Date("2026-10-27T12:00:00.000Z");

const anchor = (daysAgo, extra = {}) => ({
  createdAt: "2026-10-27T11:55:00.000Z",
  publishedAt: new Date(
    now.getTime() - daysAgo * 24 * 60 * 60 * 1000,
  ).toISOString(),
  expiresAt: new Date(
    now.getTime() - (daysAgo - 1) * 24 * 60 * 60 * 1000,
  ).toISOString(),
  ...extra,
});

test("uses published_at, not created_at, as the anchor air date", () => {
  const seeded = anchor(3);
  assert.equal(anchorWindow.getAnchorUtcDate(seeded), "2026-10-24");
  assert.equal(anchorWindow.doesAnchorExistForDaysAgo([seeded], 3, now), true);
  assert.equal(anchorWindow.doesAnchorExistForDaysAgo([seeded], 1, now), false);
});

test("falls back to created_at only when publishedAt is missing", () => {
  const legacy = { createdAt: "2026-10-25T09:00:00.000Z" };
  assert.equal(anchorWindow.getAnchorUtcDate(legacy), "2026-10-25");
});

test("seeded anchors whose rows were all created today still expose every past day", () => {
  const activeAnchor = anchor(0);
  const pastAnchors = [1, 2, 3, 4, 5].map((d) => anchor(d));

  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        pastAnchors,
        activeAnchor,
        undefined,
        now,
      ),
    ],
    [
      "Today",
      "Yesterday",
      "2 days ago",
      "3 days ago",
      "4 days ago",
      "5 days ago",
    ],
  );
});

test("server anchorDates are merged with dates carried by anchor payloads", () => {
  const pastAnchors = [
    {
      createdAt: "2026-10-27T11:55:00.000Z",
      publishedAt: "2026-10-27T09:00:00.000Z",
    },
  ];
  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        pastAnchors,
        undefined,
        ["2026-10-25"],
        now,
      ),
    ],
    ["Today", "2 days ago"],
  );
});

test("older filters stay available when a newer anchor is present", () => {
  const activeAnchor = anchor(0);
  const pastAnchors = [1, 2, 3].map((d) => anchor(d));
  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        pastAnchors,
        activeAnchor,
        ["2026-10-27"],
        now,
      ),
    ],
    ["Today", "Yesterday", "2 days ago", "3 days ago"],
  );
});

test("offers every date present in the payloads (the backend owns the 5-day window)", () => {
  // The client no longer re-filters to a fixed Today..5-days-ago published list;
  // it offers whatever dates the backend returned (already capped to the 5-day
  // post-expiry display window).
  const pastAnchors = [6, 7].map((d) => anchor(d));
  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        pastAnchors,
        undefined,
        undefined,
        now,
      ),
    ],
    ["6 days ago", "7 days ago"],
  );
});

test("live anchor published yesterday still appears under Today (the default)", () => {
  // The active anchor was published yesterday but is still within its 24h
  // window (expires in the future). It must be offered as "Today", not hidden
  // because its publish date is yesterday.
  const liveYesterday = anchor(1, {
    expiresAt: new Date(now.getTime() + 23 * 60 * 60 * 1000).toISOString(),
  });
  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        [],
        liveYesterday,
        undefined,
        now,
      ),
    ],
    ["Today"],
  );
});

test("no anchors means no filter options", () => {
  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        [],
        undefined,
        undefined,
        now,
      ),
    ],
    [],
  );
});

test("expired anchor aired 6 days ago (still within the 5-day post-expiry window) is offered", () => {
  // anchor(6): published 6 days ago, expired 5 days ago — exactly the case the
  // old fixed option list dropped, hiding both the filter and the card.
  const aired6 = anchor(6);
  assert.deepEqual(
    [
      ...anchorWindow.getAvailableAnchorFilters(
        [aired6],
        undefined,
        undefined,
        now,
      ),
    ],
    ["6 days ago"],
  );
});

test("display window is measured from expiry, matching the backend", () => {
  const fiveDays = 5 * 24 * 60 * 60 * 1000;
  const justInside = {
    expiresAt: new Date(now.getTime() - fiveDays + 60_000).toISOString(),
  };
  const justOutside = {
    expiresAt: new Date(now.getTime() - fiveDays - 60_000).toISOString(),
  };

  assert.equal(
    anchorWindow.isAnchorWithinDisplayWindow(justInside, now.getTime()),
    true,
  );
  assert.equal(
    anchorWindow.isAnchorWithinDisplayWindow(justOutside, now.getTime()),
    false,
  );
  assert.equal(
    anchorWindow.isAnchorWithinDisplayWindow({}, now.getTime()),
    true,
  );
  assert.equal(
    anchorWindow.isAnchorWithinDisplayWindow(null, now.getTime()),
    false,
  );
});

test("filter labels map to UTC days", () => {
  assert.equal(anchorWindow.getAnchorDaysAgo("Today"), 0);
  assert.equal(anchorWindow.getAnchorDaysAgo("Yesterday"), 1);
  assert.equal(anchorWindow.getAnchorDaysAgo("5 days ago"), 5);
  assert.equal(anchorWindow.anchorDateForDaysAgo(1, now), "2026-10-26");
  assert.equal(anchorWindow.anchorDateForDaysAgo(5, now), "2026-10-22");
});

test("selected-date query result is displayed even if its timestamp uses another day", () => {
  const queriedAnchor = {
    id: "queried",
    publishedAt: "2026-10-26T23:30:00-05:00",
  };
  assert.equal(
    anchorWindow.resolveAnchorForDate(queriedAnchor, [], "2026-10-26"),
    queriedAnchor,
  );
});

test("selected-date query falls back to matching past anchor history", () => {
  const pastAnchor = { id: "history", publishedAt: "2026-10-26T09:00:00.000Z" };
  assert.equal(
    anchorWindow.resolveAnchorForDate(undefined, [pastAnchor], "2026-10-26"),
    pastAnchor,
  );
});
