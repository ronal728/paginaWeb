// Reglas de calidad para el JavaScript del navegador y el script de compilación.
const rules = {
  "no-undef": "error",
  "no-unused-vars": ["error", { args: "after-used", caughtErrors: "none" }],
  "no-dupe-keys": "error",
  "no-redeclare": "error",
  "no-unreachable": "error",
  "no-unsafe-finally": "error",
};
export default [
  {
    files: ["public/main.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: Object.fromEntries(
        [
          "window",
          "document",
          "location",
          "URL",
          "fetch",
          "Blob",
          "Element",
          "setTimeout",
          "HTMLImageElement",
          "performance",
          "cancelAnimationFrame",
          "requestAnimationFrame",
          "getComputedStyle",
          "ResizeObserver",
          "clearTimeout",
          "Node",
          "IntersectionObserver",
          "matchMedia",
          "localStorage",
          "Event",
        ].map((name) => [name, "readonly"])
      ),
    },
    rules,
  },
  {
    files: ["scripts/**/*.cjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: {
        require: "readonly",
        __dirname: "readonly",
        Buffer: "readonly",
        console: "readonly",
      },
    },
    rules,
  },
];
