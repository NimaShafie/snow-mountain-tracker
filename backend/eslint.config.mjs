import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/**", "coverage/**"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: { ...globals.node },
    },
    rules: {
      // Report but don't fail the build on pre-existing style issues.
      "no-unused-vars": "warn",
      "no-empty": "warn",
    },
  },
  {
    // Test files also use the Node test-runner globals. The .mjs case is an
    // ES-module test that imports the frontend's pure escape helper directly.
    files: ["tests/**/*.js", "tests/**/*.mjs"],
    languageOptions: {
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
];
