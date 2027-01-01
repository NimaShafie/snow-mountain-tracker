const test = require("node:test");
const assert = require("node:assert");

const axios = require("axios");
const roadClosureCache = require("../utils/roadClosureCache");
const roadClosureStore = require("../utils/roadClosureStore");
const roadClosureSync = require("../jobs/roadClosureSync");

const {
  parseClosureRecords,
  parseChainControlRecords,
  mergeFeeds,
  mapChainStatus,
  buildServed,
} = roadClosureSync;

// --- small fixtures ----------------------------------------------------------

// LCS records live under data[].lcs. Only the first is a started, un-ended,
// un-cancelled FULL closure on a conventional highway near a covered mountain.
const LCS_JSON = {
  data: [
    // kept: full, started, near Mammoth. Location name carries HTML to prove
    // the backend passes values through verbatim (the frontend escapes them).
    {
      lcs: {
        closure: {
          closureID: "C1",
          typeOfClosure: "Full",
          facility: "Mainline",
          typeOfWork: "snow removal",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "false" },
          isClosureEndIndefinite: "true",
        },
        location: {
          begin: {
            beginRoute: "SR-203",
            beginLatitude: "37.6400",
            beginLongitude: "-118.9700",
            beginLocationName: "<b>Minaret Rd</b> Jct",
          },
          end: { endLocationName: "Ski Area" },
        },
      },
    },
    // dropped: planned, not yet started (code1097 false)
    {
      lcs: {
        closure: {
          closureID: "C2",
          typeOfClosure: "Full",
          facility: "Mainline",
          code1097: { isCode1097: "false" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "false" },
        },
        location: { begin: { beginRoute: "SR-203", beginLatitude: "37.6410", beginLongitude: "-118.9710" }, end: {} },
      },
    },
    // dropped: already ended (code1098 true)
    {
      lcs: {
        closure: {
          closureID: "C3",
          typeOfClosure: "Full",
          facility: "Mainline",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "true" },
          code1022: { isCode1022: "false" },
        },
        location: { begin: { beginRoute: "SR-203", beginLatitude: "37.6420", beginLongitude: "-118.9720" }, end: {} },
      },
    },
    // dropped: cancelled (code1022 true)
    {
      lcs: {
        closure: {
          closureID: "C4",
          typeOfClosure: "Full",
          facility: "Mainline",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "true" },
        },
        location: { begin: { beginRoute: "SR-203", beginLatitude: "37.6430", beginLongitude: "-118.9730" }, end: {} },
      },
    },
    // dropped: not a full closure
    {
      lcs: {
        closure: {
          closureID: "C5",
          typeOfClosure: "Lane",
          facility: "Mainline",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "false" },
        },
        location: { begin: { beginRoute: "SR-203", beginLatitude: "37.6440", beginLongitude: "-118.9740" }, end: {} },
      },
    },
    // dropped: Interstate ramp noise near Mt. Baldy (beginRoute starts "I-")
    {
      lcs: {
        closure: {
          closureID: "C6",
          typeOfClosure: "Full",
          facility: "Mainline",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "false" },
        },
        location: { begin: { beginRoute: "I-210", beginLatitude: "34.2700", beginLongitude: "-117.6200" }, end: {} },
      },
    },
    // dropped: wrong facility (a ramp)
    {
      lcs: {
        closure: {
          closureID: "C7",
          typeOfClosure: "Full",
          facility: "Ramp",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "false" },
        },
        location: { begin: { beginRoute: "SR-18", beginLatitude: "34.2400", beginLongitude: "-116.8900" }, end: {} },
      },
    },
    // dropped: far from every covered mountain (Sacramento)
    {
      lcs: {
        closure: {
          closureID: "C8",
          typeOfClosure: "Full",
          facility: "Mainline",
          code1097: { isCode1097: "true" },
          code1098: { isCode1098: "false" },
          code1022: { isCode1022: "false" },
        },
        location: { begin: { beginRoute: "SR-99", beginLatitude: "38.5816", beginLongitude: "-121.4944" }, end: {} },
      },
    },
  ],
};

// CC records live under data[].cc.
const CC_JSON = {
  data: [
    // kept: road closed near Big Bear
    { cc: { inService: "true", route: "SR-18", locationName: "Big Bear Dam", location: { latitude: "34.2470", longitude: "-116.9100" }, statusData: { status: "RC", statusDescription: "Road closed" } } },
    // kept: chains required near Mammoth
    { cc: { inService: "true", route: "US-395", locationName: "Crestview", location: { latitude: "37.6500", longitude: "-118.9000" }, statusData: { status: "R-2", statusDescription: "Chains, except 4WD w/ snow tires" } } },
    // ignored: R-0 (no controls)
    { cc: { inService: "true", route: "SR-203", location: { latitude: "37.6300", longitude: "-119.0000" }, statusData: { status: "R-0" } } },
    // ignored: truck-only control
    { cc: { inService: "true", route: "SR-203", location: { latitude: "37.6310", longitude: "-119.0010" }, statusData: { status: "MAX" } } },
    // ignored: not in service
    { cc: { inService: "false", route: "SR-18", location: { latitude: "34.2460", longitude: "-116.9110" }, statusData: { status: "R-1" } } },
    // ignored: malformed District 7 row — a longitude in the status field
    { cc: { inService: "true", route: "SR-2", locationName: "Baldy", location: { latitude: "34.2701", longitude: "-117.6220" }, statusData: { status: "-118.1234" } } },
    // ignored: missing coordinates
    { cc: { inService: "true", route: "SR-18", location: { latitude: "", longitude: "" }, statusData: { status: "R-1" } } },
    // ignored: far from every covered mountain (Redding)
    { cc: { inService: "true", route: "I-5", location: { latitude: "40.5865", longitude: "-122.3917" }, statusData: { status: "RC" } } },
  ],
};

const FETCHED_AT = Date.UTC(2027, 0, 1, 12, 0, 0);

// --- closures ----------------------------------------------------------------

test("parseClosureRecords: keeps only started full closures; drops planned/ended/cancelled/ramps/partial/far", () => {
  const recs = parseClosureRecords(LCS_JSON, FETCHED_AT);

  assert.strictEqual(recs.length, 1);
  const r = recs[0];
  assert.strictEqual(r.id, "caltrans-lcs-C1");
  assert.strictEqual(r.status, "Closed");
  assert.strictEqual(r.type, "closure");
  assert.strictEqual(r.mountain, "Mammoth Mountain");
  assert.strictEqual(r.route, "SR-203");
  assert.strictEqual(r.source, "https://quickmap.dot.ca.gov/");
  assert.strictEqual(r.updatedAt, new Date(FETCHED_AT).toISOString());
  // Raw feed value is passed through unescaped (escaping is the frontend's job).
  assert.strictEqual(r.location, "<b>Minaret Rd</b> Jct");
  assert.match(r.details, /Full closure/);
  assert.match(r.details, /snow removal/);
});

// --- chain control -----------------------------------------------------------

test("mapChainStatus: maps RC/ROAD CLOSED and R-1..R-3; ignores R-0, trucks and garbage", () => {
  assert.strictEqual(mapChainStatus("RC"), "Closed");
  assert.strictEqual(mapChainStatus("ROAD CLOSED"), "Closed");
  assert.strictEqual(mapChainStatus("R-1"), "Chains required");
  assert.strictEqual(mapChainStatus("R-2"), "Chains required");
  assert.strictEqual(mapChainStatus("R-3"), "Chains required");
  assert.strictEqual(mapChainStatus("R-0"), null);
  assert.strictEqual(mapChainStatus("MAX"), null);
  assert.strictEqual(mapChainStatus("-118.1234"), null); // malformed D7 row
  assert.strictEqual(mapChainStatus(undefined), null);
});

test("parseChainControlRecords: keeps in-service RC/R-x near a mountain; skips the rest", () => {
  const recs = parseChainControlRecords(CC_JSON, FETCHED_AT);

  assert.strictEqual(recs.length, 2);

  const closed = recs.find((r) => r.status === "Closed");
  assert.strictEqual(closed.mountain, "Big Bear Mountain");
  assert.strictEqual(closed.type, "chain-control");
  assert.strictEqual(closed.route, "SR-18");

  const chains = recs.find((r) => r.status === "Chains required");
  assert.strictEqual(chains.mountain, "Mammoth Mountain");
  assert.strictEqual(chains.source, "https://quickmap.dot.ca.gov/");
});

// --- merge / dedupe ----------------------------------------------------------

test("mergeFeeds: collapses both directions and the same closure appearing in both feeds", () => {
  const closureRecs = [
    { id: "caltrans-lcs-A", route: "SR-18", status: "Closed", lat: 34.247, lon: -116.91, type: "closure", mountain: "Big Bear Mountain" },
    { id: "caltrans-lcs-B", route: "SR-18", status: "Closed", lat: 34.2472, lon: -116.9105, type: "closure", mountain: "Big Bear Mountain" }, // other direction
  ];
  const chainRecs = [
    { id: "caltrans-cc-SR-18", route: "SR-18", status: "Closed", lat: 34.2471, lon: -116.9101, type: "chain-control", mountain: "Big Bear Mountain" }, // same spot in cc feed
    { id: "caltrans-cc-US-395", route: "US-395", status: "Chains required", lat: 37.65, lon: -118.9, type: "chain-control", mountain: "Mammoth Mountain" },
  ];

  const merged = mergeFeeds(closureRecs, chainRecs);

  assert.strictEqual(merged.length, 2);
  // Closures are listed first, so the full-closure record wins the SR-18 group.
  assert.ok(merged.some((r) => r.id === "caltrans-lcs-A"));
  assert.ok(merged.some((r) => r.id === "caltrans-cc-US-395"));
});

// --- 2-hour staleness --------------------------------------------------------

test("buildServed: drops a feed's records after 2 hours without a successful fetch", () => {
  const now = Date.now();
  const state = {
    closures: {
      records: [{ id: "old", route: "SR-203", status: "Closed", lat: 37.64, lon: -118.97, type: "closure", mountain: "Mammoth Mountain" }],
      fetchedAt: now - 3 * 60 * 60 * 1000, // 3h old -> dropped
    },
    chainControl: {
      records: [{ id: "fresh", route: "US-395", status: "Chains required", lat: 37.65, lon: -118.9, type: "chain-control", mountain: "Mammoth Mountain" }],
      fetchedAt: now - 60 * 1000, // 1 min old -> kept
    },
  };

  const served = buildServed(state, now);

  assert.strictEqual(served.length, 1);
  assert.strictEqual(served[0].id, "fresh");
});

// --- one failed feed keeps its old data --------------------------------------

test("refreshRoadClosures: a failing feed keeps its previous records while the other updates", async (t) => {
  delete process.env.USE_MOCK_CLOSURES;

  const previousClosures = [
    { id: "caltrans-lcs-OLD", route: "SR-203", status: "Closed", lat: 37.64, lon: -118.97, type: "closure", mountain: "Mammoth Mountain", source: "https://quickmap.dot.ca.gov/", updatedAt: new Date().toISOString() },
  ];

  roadClosureCache.setClosures([]);
  roadClosureSync._setState({
    closures: { records: previousClosures, fetchedAt: Date.now() - 60 * 1000 },
    chainControl: { records: [], fetchedAt: 0 },
  });

  t.mock.method(roadClosureStore, "save", async () => {});
  // Every LCS file fails; every CC file succeeds.
  t.mock.method(axios, "get", async (url) => {
    if (url.includes("/lcs/")) {
      const err = new Error("timeout of 30000ms exceeded");
      err.code = "ECONNABORTED";
      throw err;
    }
    return { data: CC_JSON };
  });

  await roadClosureSync.refreshRoadClosures();

  const state = roadClosureSync._getState();
  // Closures feed untouched (kept previous); chain-control feed refreshed.
  assert.deepStrictEqual(state.closures.records, previousClosures);
  assert.strictEqual(state.chainControl.records.length > 0, true);

  const served = roadClosureCache.getClosures();
  assert.ok(served.some((r) => r.id === "caltrans-lcs-OLD")); // old closure still served
  assert.ok(served.some((r) => r.type === "chain-control")); // plus the new chain controls
});
