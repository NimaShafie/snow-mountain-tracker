const { getClosures } = require("../utils/roadClosureCache");

exports.getRoadClosures = async (req, res) => {
  try {
    const closures = getClosures();

    // Answer immediately with whatever is cached. When nothing has been synced
    // yet this is an empty array with status 200 (not 204) so clients can always
    // res.json() uniformly — a 204 has no body and would break parsing.
    res.status(200).json(Array.isArray(closures) ? closures : []);
  } catch (err) {
    console.error("❌ Failed to serve cached road closures:", err.message);
    res.status(500).json({ error: "Could not return road closures" });
  }
};
