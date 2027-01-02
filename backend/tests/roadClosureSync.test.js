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
  cleanLocationName,
  makeIdsUnique,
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
        index: "T1CA",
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

// CC records live under data[].cc. Route and locationName live inside
// cc.location (alongside the coordinates), not on cc itself — see the real
// record in parseChainControlRecords's doc comment.
const CC_JSON = {
  data: [
    // kept: road closed near Big Bear
    { cc: { index: "8-SBD-18-40.0-W-100", inService: "true", location: { route: "SR-18", locationName: "Big Bear Dam", nearbyPlace: "Big Bear Lake", latitude: "34.2470", longitude: "-116.9100" }, statusData: { status: "RC", statusDescription: "Road closed" } } },
    // kept: chains required near Mammoth
    { cc: { index: "9-MNO-395-60.0-N-100", inService: "true", location: { route: "US-395", locationName: "Crestview", nearbyPlace: "Mammoth Lakes", latitude: "37.6500", longitude: "-118.9000" }, statusData: { status: "R-2", statusDescription: "Chains, except 4WD w/ snow tires" } } },
    // ignored: R-0 (no controls)
    { cc: { index: "10-MNO-203-0.0-E-100", inService: "true", location: { route: "SR-203", latitude: "37.6300", longitude: "-119.0000" }, statusData: { status: "R-0" } } },
    // ignored: truck-only control
    { cc: { index: "10-MNO-203-1.0-E-100", inService: "true", location: { route: "SR-203", latitude: "37.6310", longitude: "-119.0010" }, statusData: { status: "MAX" } } },
    // ignored: not in service
    { cc: { index: "8-SBD-18-39.0-W-100", inService: "false", location: { route: "SR-18", latitude: "34.2460", longitude: "-116.9110" }, statusData: { status: "R-1" } } },
    // ignored: malformed District 7 row — a longitude in the status field
    { cc: { index: "7-LA-2-50.0-N-100", inService: "true", location: { route: "SR-2", locationName: "Baldy", latitude: "34.2701", longitude: "-117.6220" }, statusData: { status: "-118.1234" } } },
    // ignored: missing coordinates
    { cc: { index: "8-SBD-18-38.0-W-100", inService: "true", location: { route: "SR-18", latitude: "", longitude: "" }, statusData: { status: "R-1" } } },
    // ignored: far from every covered mountain (Redding)
    { cc: { index: "2-SHA-5-1.0-N-100", inService: "true", location: { route: "I-5", latitude: "40.5865", longitude: "-122.3917" }, statusData: { status: "RC" } } },
  ],
};

// SR-173 near Lake Arrowhead (within Big Bear's coverage) as two full closures —
// one per direction. The two records carry the same end points in opposite order
// and begin at different coordinates, so only the end-name pair merges them.
const SR173_BOTH_DIRECTIONS = {
  data: [
    {
      lcs: {
        index: "T173CA",
        closure: { closureID: "T173CA", typeOfClosure: "Full", facility: "Conventional Hwy", code1097: { isCode1097: "true" }, code1098: { isCode1098: "false" }, code1022: { isCode1022: "false" } },
        location: { begin: { beginRoute: "SR-173", beginLatitude: "34.2500", beginLongitude: "-117.1900", beginLocationName: "Route 138" }, end: { endLocationName: "Lake Arrowhead Rd" } },
      },
    },
    {
      lcs: {
        index: "T173CB",
        // same closureID as the first direction, different index
        closure: { closureID: "T173CA", typeOfClosure: "Full", facility: "Conventional Hwy", code1097: { isCode1097: "true" }, code1098: { isCode1098: "false" }, code1022: { isCode1022: "false" } },
        location: { begin: { beginRoute: "SR-173", beginLatitude: "34.2600", beginLongitude: "-117.2000", beginLocationName: "Lake Arrowhead Rd" }, end: { endLocationName: "Route 138" } },
      },
    },
  ],
};

// Two genuinely separate stretches of SR-120 (near Mammoth) that share the single
// closureID T120AA. Different end-name pairs — they must stay two markers.
const SR120_TWO_STRETCHES = {
  data: [
    {
      lcs: {
        index: "T120AA-1",
        closure: { closureID: "T120AA", typeOfClosure: "Full", facility: "Conventional Hwy", code1097: { isCode1097: "true" }, code1098: { isCode1098: "false" }, code1022: { isCode1022: "false" } },
        location: { begin: { beginRoute: "SR-120", beginLatitude: "37.7000", beginLongitude: "-119.1000", beginLocationName: "Tioga Pass" }, end: { endLocationName: "Tuolumne Meadows" } },
      },
    },
    {
      lcs: {
        index: "T120AA-2",
        closure: { closureID: "T120AA", typeOfClosure: "Full", facility: "Conventional Hwy", code1097: { isCode1097: "true" }, code1098: { isCode1098: "false" }, code1022: { isCode1022: "false" } },
        location: { begin: { beginRoute: "SR-120", beginLatitude: "37.7200", beginLongitude: "-119.1200", beginLocationName: "Crane Flat" }, end: { endLocationName: "Big Oak Flat" } },
      },
    },
  ],
};

const FETCHED_AT = Date.UTC(2027, 0, 1, 12, 0, 0);

// --- closures ----------------------------------------------------------------

test("parseClosureRecords: keeps only started full closures; drops planned/ended/cancelled/ramps/partial/far", () => {
  const recs = parseClosureRecords(LCS_JSON, FETCHED_AT);

  assert.strictEqual(recs.length, 1);
  const r = recs[0];
  // id comes from lcs.index, not closure.closureID (which repeats across records).
  assert.strictEqual(r.id, "caltrans-lcs-T1CA");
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

test("mapChainStatus: maps RC/ROAD CLOSED, HT and R-1..R-3; ignores R-0, trucks and garbage", () => {
  assert.strictEqual(mapChainStatus("RC"), "Closed");
  assert.strictEqual(mapChainStatus("ROAD CLOSED"), "Closed");
  assert.strictEqual(mapChainStatus("HT"), "Traffic held");
  assert.strictEqual(mapChainStatus("R-1"), "Chains required");
  assert.strictEqual(mapChainStatus("R-2"), "Chains required");
  assert.strictEqual(mapChainStatus("R-3"), "Chains required");
  assert.strictEqual(mapChainStatus("R-0"), null);
  assert.strictEqual(mapChainStatus("MAX"), null);
  assert.strictEqual(mapChainStatus("TTA"), null);
  assert.strictEqual(mapChainStatus("-118.1234"), null); // malformed D7 row
  assert.strictEqual(mapChainStatus(undefined), null);
});

test("parseChainControlRecords: keeps in-service RC/R-x near a mountain; skips the rest", () => {
  const recs = parseChainControlRecords(CC_JSON, FETCHED_AT);

  assert.strictEqual(recs.length, 2);

  const closed = recs.find((r) => r.status === "Closed");
  assert.strictEqual(closed.mountain, "Big Bear Mountain");
  assert.strictEqual(closed.type, "chain-control");
  // route and locationName are read from cc.location, not from cc itself.
  assert.strictEqual(closed.route, "SR-18");
  assert.strictEqual(closed.location, "Big Bear Dam");
  // id is built from cc.index, not coordinates.
  assert.strictEqual(closed.id, "caltrans-cc-8-SBD-18-40.0-W-100");

  const chains = recs.find((r) => r.status === "Chains required");
  assert.strictEqual(chains.mountain, "Mammoth Mountain");
  assert.strictEqual(chains.route, "US-395");
  assert.strictEqual(chains.location, "Crestview");
  assert.strictEqual(chains.source, "https://quickmap.dot.ca.gov/");
});

test("parseChainControlRecords: keeps a held-traffic (HT) record with its route and name", () => {
  const json = {
    data: [
      {
        cc: {
          index: "3-ED-50-66.82-E-252",
          location: {
            district: "3",
            locationName: "Echo Summit (Holding only)",
            latitude: "38.813110",
            longitude: "-120.029660",
            direction: "East",
            route: "US-50",
          },
          inService: "true",
          statusData: {
            status: "HT",
            statusDescription:
              "All traffic is being held at the chain control check point due to incidents or weather related conditions.",
          },
        },
      },
    ],
  };

  const recs = parseChainControlRecords(json, FETCHED_AT);
  assert.strictEqual(recs.length, 1);
  const r = recs[0];
  assert.strictEqual(r.status, "Traffic held");
  assert.strictEqual(r.route, "US-50");
  assert.strictEqual(r.location, "Echo Summit (Holding only)");
  assert.strictEqual(r.id, "caltrans-cc-3-ED-50-66.82-E-252");
});

// --- point 1: every record carries a route and a name (read from cc.location) -

test("parseChainControlRecords: reads route and name from cc.location, never leaves them blank", () => {
  const recs = parseChainControlRecords(CC_JSON, FETCHED_AT);
  for (const r of recs) {
    assert.ok(r.route, `expected a route on ${r.id}`);
    assert.ok(r.location, `expected a name on ${r.id}`);
  }
});

// --- point 2: location-name cleanup ------------------------------------------

test("cleanLocationName: cuts the District 9 sign code, collapses spaces, trims", () => {
  assert.strictEqual(cleanLocationName("S Jct. 158 _ _ _ _ _ _ (20)34"), "S Jct. 158");
  assert.strictEqual(cleanLocationName("Lee Vining City Limits_ _ _ (20)23"), "Lee Vining City Limits");
  assert.strictEqual(cleanLocationName("  Twin   Lakes  "), "Twin Lakes");
  assert.strictEqual(cleanLocationName("_ _ _ (20)23"), ""); // nothing left -> caller uses nearbyPlace
  assert.strictEqual(cleanLocationName(undefined), "");
});

test("parseChainControlRecords: cleans sign codes and falls back to nearbyPlace when empty", () => {
  const json = {
    data: [
      // name carries a sign code after the underscores
      { cc: { index: "9-MNO-158-1.0-N-1", inService: "true", location: { route: "SR-158", locationName: "S Jct. 158 _ _ _ _ _ _ (20)34", nearbyPlace: "June Lake", latitude: "37.6400", longitude: "-119.0400" }, statusData: { status: "RC" } } },
      // name is only a sign code -> fall back to nearbyPlace
      { cc: { index: "9-MNO-395-2.0-N-1", inService: "true", location: { route: "US-395", locationName: "_ _ _ (20)23", nearbyPlace: "Lee Vining", latitude: "37.9560", longitude: "-119.1180" }, statusData: { status: "R-1" } } },
    ],
  };

  const recs = parseChainControlRecords(json, FETCHED_AT);
  assert.strictEqual(recs.length, 2);
  const byRoute = Object.fromEntries(recs.map((r) => [r.route, r]));
  assert.strictEqual(byRoute["SR-158"].location, "S Jct. 158");
  assert.strictEqual(byRoute["US-395"].location, "Lee Vining");
  for (const r of recs) assert.ok(!r.location.includes("_ _"), `name still has a sign code: ${r.location}`);
});

// --- point 3: stable, unique ids ---------------------------------------------

test("parseClosureRecords: uses lcs.index so records that share a closureID stay distinct", () => {
  const recs = parseClosureRecords(SR120_TWO_STRETCHES, FETCHED_AT);
  assert.strictEqual(recs.length, 2);
  const ids = recs.map((r) => r.id);
  assert.strictEqual(new Set(ids).size, 2, "two stretches sharing closureID T120AA must get distinct ids");
  assert.deepStrictEqual(ids.sort(), ["caltrans-lcs-T120AA-1", "caltrans-lcs-T120AA-2"]);
});

test("makeIdsUnique: breaks ties deterministically and leaves distinct ids untouched", () => {
  const dup = [
    { id: "x", lat: 37.6, lon: -119.0 },
    { id: "x", lat: 37.7, lon: -119.1 },
    { id: "x", lat: 37.7, lon: -119.1 }, // same id and coords -> counter suffix
    { id: "y", lat: 34.2, lon: -116.9 },
  ];
  const out = makeIdsUnique(dup);
  const ids = out.map((r) => r.id);
  assert.strictEqual(new Set(ids).size, ids.length, "all ids unique");
  assert.deepStrictEqual(ids, ["x", "x-37.7000--119.1000", "x-37.7000--119.1000-2", "y"]);
});

// --- point 4: merge both directions; keep separate stretches apart ------------

test("mergeFeeds: collapses the two directions of one closure by route and end names", () => {
  const recs = parseClosureRecords(SR173_BOTH_DIRECTIONS, FETCHED_AT);
  assert.strictEqual(recs.length, 2, "both directions parse as two records");

  const merged = mergeFeeds(recs, []);
  assert.strictEqual(merged.length, 1, "opposite directions of SR-173 merge into one");
  assert.strictEqual(merged[0].route, "SR-173");
  assert.ok(!("_endKey" in merged[0]), "internal merge key is stripped before serving");
});

test("mergeFeeds: keeps two separate stretches of a road that only share a closureID", () => {
  const recs = parseClosureRecords(SR120_TWO_STRETCHES, FETCHED_AT);
  const merged = mergeFeeds(recs, []);
  assert.strictEqual(merged.length, 2, "distinct SR-120 stretches must not merge");
});

// --- point 5: Closed wins over Chains required at the same spot ---------------

test("mergeFeeds: when a spot has both Closed and Chains required, only Closed is shown", () => {
  // Same route and spot, opposite directions, both from the chain-control feed.
  const chainRecs = [
    { id: "caltrans-cc-chains", route: "SR-18", status: "Chains required", lat: 34.2405, lon: -116.9312, type: "chain-control", mountain: "Big Bear Mountain", _endKey: null },
    { id: "caltrans-cc-closed", route: "SR-18", status: "Closed", lat: 34.2406, lon: -116.9313, type: "chain-control", mountain: "Big Bear Mountain", _endKey: null },
  ];
  const merged = mergeFeeds([], chainRecs);
  assert.strictEqual(merged.length, 1);
  assert.strictEqual(merged[0].status, "Closed", "Closed wins even when it is listed second");
});

// --- status ranking at one spot ----------------------------------------------

test("mergeFeeds: at one spot the most restrictive status wins, in any input order", () => {
  const spot = { route: "US-50", lat: 38.8131, lon: -120.0297, type: "chain-control", mountain: "Heavenly Mountain", _endKey: null };
  const closed = { ...spot, id: "closed", status: "Closed" };
  const held = { ...spot, id: "held", status: "Traffic held" };
  const chains = { ...spot, id: "chains", status: "Chains required" };

  // Closed beats Traffic held.
  assert.strictEqual(mergeFeeds([], [held, closed]).length, 1);
  assert.strictEqual(mergeFeeds([], [held, closed])[0].status, "Closed");
  assert.strictEqual(mergeFeeds([], [closed, held])[0].status, "Closed");

  // Traffic held beats Chains required.
  assert.strictEqual(mergeFeeds([], [chains, held]).length, 1);
  assert.strictEqual(mergeFeeds([], [chains, held])[0].status, "Traffic held");
  assert.strictEqual(mergeFeeds([], [held, chains])[0].status, "Traffic held");
});

test("mergeFeeds: a named closure and a chain-control entry at the same spot become one", () => {
  const closureRecs = [
    { id: "caltrans-lcs-gate", route: "US-50", status: "Closed", lat: 38.8131, lon: -120.0297, type: "closure", mountain: "Heavenly Mountain", _endKey: "50|echo summit|twin bridges" },
  ];
  const chainRecs = [
    { id: "caltrans-cc-ht", route: "US-50", status: "Traffic held", lat: 38.8132, lon: -120.0298, type: "chain-control", mountain: "Heavenly Mountain", _endKey: null },
  ];

  const merged = mergeFeeds(closureRecs, chainRecs);
  assert.strictEqual(merged.length, 1, "same spot on the same route collapses to one entry");
  assert.strictEqual(merged[0].status, "Closed");
});

test("mergeFeeds: two distant closures with identical end names stay separate", () => {
  const json = {
    data: [
      {
        lcs: {
          index: "TWCG-1",
          closure: { closureID: "TWCG", typeOfClosure: "Full", facility: "Conventional Hwy", code1097: { isCode1097: "true" }, code1098: { isCode1098: "false" }, code1022: { isCode1022: "false" } },
          location: { begin: { beginRoute: "SR-120", beginLatitude: "37.7000", beginLongitude: "-119.1000", beginLocationName: "Winter Closure Gate" }, end: { endLocationName: "Winter Closure Gate" } },
        },
      },
      {
        lcs: {
          index: "TWCG-2",
          closure: { closureID: "TWCG", typeOfClosure: "Full", facility: "Conventional Hwy", code1097: { isCode1097: "true" }, code1098: { isCode1098: "false" }, code1022: { isCode1022: "false" } },
          location: { begin: { beginRoute: "SR-120", beginLatitude: "37.7300", beginLongitude: "-119.1400", beginLocationName: "Winter Closure Gate" }, end: { endLocationName: "Winter Closure Gate" } },
        },
      },
    ],
  };

  const recs = parseClosureRecords(json, FETCHED_AT);
  assert.strictEqual(recs.length, 2);
  for (const r of recs) assert.strictEqual(r._endKey, null, "same-name ends give no merge key");

  const merged = mergeFeeds(recs, []);
  assert.strictEqual(merged.length, 2, "distant closures sharing an end name must not merge");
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
