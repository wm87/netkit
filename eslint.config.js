import js from "@eslint/js";
import ts from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";
export default [
  {
    ignores: [
      ".private/**",
      ".demo/**",
      "dist/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["offline.js", "scripts/*.js"],
    languageOptions: { globals: globals.node },
  },
  ...ts.configs.recommended,
  {
    files: ["src/**/*.tsx"],
    ...hooks.configs.flat.recommended,
    languageOptions: { globals: globals.browser },
  },
];
