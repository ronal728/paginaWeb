// Descarga durante la compilación; el navegador utiliza recursos del mismo origen.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const version = "6.5.438";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-engine-"));
try {
  const metadata = JSON.parse(
    execFileSync(
      "npm",
      ["pack", "pdfjs-dist@" + version, "--ignore-scripts", "--json", "--pack-destination", tmp],
      { encoding: "utf8", timeout: 120000 }
    )
  )[0];
  if (
    metadata.name !== "pdfjs-dist" ||
    metadata.version !== version ||
    !metadata.integrity?.startsWith("sha512-")
  )
    throw Error("Unexpected package metadata");
  const archive = path.join(tmp, metadata.filename);
  const actual =
    "sha512-" +
    require("node:crypto").createHash("sha512").update(fs.readFileSync(archive)).digest("base64");
  if (actual !== metadata.integrity) throw Error("PDF engine integrity mismatch");
  execFileSync("tar", ["-xzf", archive, "-C", tmp]);
  const src = path.join(tmp, "package"),
    dest = path.join(__dirname, "../public/dashboard/vendor/pdfjs");
  fs.mkdirSync(dest, { recursive: true });
  for (const name of ["pdf.mjs", "pdf.worker.mjs"])
    fs.copyFileSync(path.join(src, "legacy/build", name), path.join(dest, name));
  for (const name of ["cmaps", "standard_fonts"])
    fs.cpSync(path.join(src, name), path.join(dest, name), { recursive: true });
  fs.copyFileSync(path.join(src, "LICENSE"), path.join(dest, "LICENSE"));
  console.log("PDF.js " + version + " verified: " + actual);
  // The optional Spanish dictionary is data only; no dependency code is executed.
  const dictTmp = path.join(tmp, "dictionary-es");
  fs.mkdirSync(dictTmp);
  try {
    const d = JSON.parse(
      execFileSync(
        "npm",
        [
          "pack",
          "dictionary-es@4.0.0",
          "--ignore-scripts",
          "--json",
          "--pack-destination",
          dictTmp,
        ],
        { encoding: "utf8", timeout: 60000 }
      )
    )[0];
    if (d.name !== "dictionary-es" || d.version !== "4.0.0" || !d.integrity?.startsWith("sha512-"))
      throw Error("Unexpected dictionary metadata");
    const archive = path.join(dictTmp, d.filename);
    const hash =
      "sha512-" +
      require("node:crypto").createHash("sha512").update(fs.readFileSync(archive)).digest("base64");
    if (hash !== d.integrity) throw Error("Dictionary integrity mismatch");
    execFileSync("tar", ["-xzf", archive, "-C", dictTmp]);
    const dir = path.join(dest, "dictionary-es");
    fs.mkdirSync(dir, { recursive: true });
    for (const name of ["index.dic", "index.aff", "license", "readme.md"])
      fs.copyFileSync(path.join(dictTmp, "package", name), path.join(dir, name));
    console.log("Spanish dictionary verified: " + hash);
  } catch (error) {
    fs.rmSync(path.join(dest, "dictionary-es"), { recursive: true, force: true });
    console.warn("Optional dictionary unavailable; using document evidence only:", error.message);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
