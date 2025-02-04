// @ts-check
const js = require("@eslint/js");
const tsParser = require("@typescript-eslint/parser");
const tsPlugin = require("@typescript-eslint/eslint-plugin");
const prettierConfig = require("eslint-config-prettier");

/** @type {import('eslint').Linter.Config[]} */
module.exports = [
  // Ignore generated/installed directories
  {
    ignores: ["node_modules/**", "dist/**", ".nx/**", "coverage/**"],
  },

  // Base JS rules for all files
  js.configs.recommended,

  // TypeScript files
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: "module",
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      // Downgrade to warn — useful during development
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_" },
      ],
      // TypeScript already covers these
      "no-undef": "off",
      "no-unused-vars": "off",
    },
  },

  // JS/JSX files (webpack configs, scripts)
  {
    files: ["**/*.js", "**/*.jsx"],
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },

  // Prettier: must be last — disables all ESLint rules that conflict with Prettier formatting
  prettierConfig,
];
