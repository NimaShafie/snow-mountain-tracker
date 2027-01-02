// Shared helpers for the server-rendered road-closure pages and the sitemap.
// Closure records come from the backend /road-closures endpoint and look like:
//   { id, location, lat, lon, status, details, source, route, type, mountain, updatedAt }

function apiBase() {
  const base = (process.env.BACKEND_INTERNAL_URL || "http://localhost:5000").replace(/\/+$/, "");
  return `${base}/api`;
}

// "US-50" -> "us-50", "SR 89" -> "sr-89". Falls back to "other" for blanks.
export function routeSlug(route) {
  const slug = String(route || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return slug || "other";
}

export async function fetchClosures() {
  try {
    const res = await fetch(`${apiBase()}/road-closures`, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

// Group closures by their route, keyed by slug, preserving a display label.
export function groupByRoute(closures) {
  const map = new Map();
  for (const c of closures) {
    const slug = routeSlug(c.route);
    if (!map.has(slug)) {
      map.set(slug, { slug, route: c.route || "Other routes", items: [] });
    }
    map.get(slug).items.push(c);
  }
  return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
}

export async function fetchRouteClosures(slug) {
  const all = await fetchClosures();
  const items = all.filter((c) => routeSlug(c.route) === slug);
  return {
    items,
    route: items[0]?.route || slug.toUpperCase(),
  };
}
