import test from "node:test";
import assert from "node:assert";

// The frontend escapes every Caltrans feed value before Map.js injects it into
// a popup with setHTML. This guards that helper (imported directly — it is a
// dependency-free pure function) against HTML in a feed value leaking through.
import escapeHtml from "../../frontend/utils/escapeHtml.js";

test("escapeHtml: neutralizes markup from a feed value", () => {
  const raw = `<img src=x onerror="alert('xss')">Baldy & "SR-2"`;
  const out = escapeHtml(raw);

  assert.doesNotMatch(out, /</);
  assert.doesNotMatch(out, />/);
  assert.strictEqual(
    out,
    "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;Baldy &amp; &quot;SR-2&quot;"
  );
});

test("escapeHtml: handles null/undefined without throwing", () => {
  assert.strictEqual(escapeHtml(null), "");
  assert.strictEqual(escapeHtml(undefined), "");
});
