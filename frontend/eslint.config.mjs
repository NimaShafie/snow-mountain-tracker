import next from "eslint-config-next";

export default [
  { ignores: ["node_modules/**", ".next/**", "AGENTS.md"] },
  ...next,
  {
    // Report but don't fail the build on pre-existing style issues.
    rules: {
      "no-unused-vars": "warn",
      "react/no-unescaped-entities": "warn",
      "react-hooks/exhaustive-deps": "warn",
      // Pre-existing React 19 pattern (setState in effect); report, don't block.
      "react-hooks/set-state-in-effect": "warn",
      "@next/next/no-img-element": "warn",
    },
  },
];
