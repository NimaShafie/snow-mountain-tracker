const NodeCache = require("node-cache");
// No TTL (stdTTL: 0): keep the last good closures indefinitely until a
// successful refresh replaces them. The data is refreshed on a schedule by
// weatherSync, so expiring it here would only ever serve an empty list between
// refreshes.
const cache = new NodeCache({ stdTTL: 0 });

function getClosures() {
  return cache.get("road_closures") || [];
}

function setClosures(data) {
  cache.set("road_closures", data);
}

module.exports = { getClosures, setClosures };
