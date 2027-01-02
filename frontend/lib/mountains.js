// Shared helpers for the server-rendered resort pages and the sitemap.

// In getServerSideProps we need an absolute URL to reach the backend directly
// (Node can't fetch the same-origin /api proxy path the browser uses). The
// backend mounts its routes under /api, so build that explicitly from the
// internal backend URL — configurable via BACKEND_INTERNAL_URL.
function apiBase() {
  const base = (process.env.BACKEND_INTERNAL_URL || "http://localhost:5000").replace(/\/+$/, "");
  return `${base}/api`;
}

export function slugify(name) {
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/['".]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// Fetch all resorts from the backend. Returns [] on any failure so SSR pages
// and the sitemap degrade gracefully rather than throwing a 500.
export async function fetchMountains() {
  try {
    const res = await fetch(`${apiBase()}/mountains`, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function fetchMountainBySlug(slug) {
  const mountains = await fetchMountains();
  return mountains.find((m) => slugify(m.name) === slug) || null;
}
