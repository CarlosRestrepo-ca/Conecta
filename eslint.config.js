import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["dist/", "node_modules/"] },
  js.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-unused-vars": ["error", { caughtErrors: "none", argsIgnorePattern: "^_" }],
    },
  },
  { files: ["src/sw.js"], languageOptions: { globals: { ...globals.serviceworker } } },
  { files: ["scripts/**", "migracion/**", "*.config.js"], languageOptions: { globals: { ...globals.node } } },
];
