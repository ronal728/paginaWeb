// Motor experimental preparado durante la compilación; no envía documentos al registro de paquetes.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { execFileSync } = require("node:child_process");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "office-wasm-"));
const dest = path.join(__dirname, "../public/dashboard/vendor/office");
try {
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      tmp,
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--save-exact",
      "@matbee/libreoffice-converter@2.7.2",
      "esbuild@0.25.12",
      "zod@4.1.13",
      "jszip@3.10.1",
    ],
    { stdio: "inherit", timeout: 240000 }
  );
  const modules = path.join(tmp, "node_modules"),
    src = path.join(modules, "@matbee/libreoffice-converter");
  const pkg = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
  if (pkg.version !== "2.7.2") throw Error("Unexpected Office engine version");
  fs.mkdirSync(path.join(dest, "wasm"), { recursive: true });
  const worker = ["browser.worker.global.js", "browser.worker.js"].find((n) =>
    fs.existsSync(path.join(src, "dist", n))
  );
  if (!worker) throw Error("Browser worker missing");
  require(path.join(modules, "esbuild")).buildSync({
    entryPoints: [path.join(src, "dist/browser.js")],
    bundle: true,
    platform: "browser",
    format: "esm",
    target: "es2022",
    outfile: path.join(dest, "browser.js"),
    logLevel: "warning",
  });
  fs.copyFileSync(path.join(src, "dist", worker), path.join(dest, "browser.worker.js"));
  for (const n of ["soffice.js", "soffice.wasm", "soffice.data", "soffice.worker.js"]) {
    const input = path.join(src, "wasm", n);
    if ((n.endsWith(".wasm") || n.endsWith(".data")) && fs.statSync(input).size < 1000000)
      throw Error("Incomplete engine binary " + n);
    fs.copyFileSync(input, path.join(dest, "wasm", n));
  }
  for (const n of ["LICENSE", "README.md"])
    if (fs.existsSync(path.join(src, n))) fs.copyFileSync(path.join(src, n), path.join(dest, n));
  fs.writeFileSync(
    path.join(dest, "NOTICE.txt"),
    "LibreOffice WASM, @matbee/libreoffice-converter 2.7.2, MPL-2.0. Source: https://github.com/matbeedotcom/libreoffice-document-converter\\nUpstream LibreOffice: https://www.libreoffice.org/about-us/source-code/\\n"
  );
  console.log("Office browser runtime prepared; runtime conversion must be tested separately.");
} catch (e) {
  fs.rmSync(dest, { recursive: true, force: true });
  throw e;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
