// Reconstruye el PDF original byte por byte; detiene la compilación si falla su integridad.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
const parts = Array.from({ length: 12 }, (_, i) =>
  fs.readFileSync(
    path.join(root, "report-source", "cybershield", String(i).padStart(2, "0") + ".part")
  )
);
const report = Buffer.concat(parts);
const expected = "822af0bc2aa456c366857bdf7b6cf56028e123d085b88ade596b4f0145e1e9e4";
const actual = crypto.createHash("sha256").update(report).digest("hex");
if (
  report.length !== 6613451 ||
  report.subarray(0, 5).toString("ascii") !== "%PDF-" ||
  actual !== expected
) {
  throw new Error("CyberShield PDF integrity verification failed");
}
fs.mkdirSync(path.join(root, "public", "assets"), { recursive: true });
fs.writeFileSync(
  path.join(root, "public", "assets", "CyberShield_Web_Informe_Times_New_Roman_12.pdf"),
  report
);
console.log("CyberShield PDF verified: " + report.length + " bytes, SHA-256 " + actual);
