// Escape a value for safe interpolation into an HTML string. Road-closure
// popups in Map.js are built with Mapbox's setHTML, so every value coming from
// the Caltrans feeds (location names, descriptions, etc.) must be escaped to
// prevent markup in the feed from being injected into the DOM.
export default function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return ch;
    }
  });
}
