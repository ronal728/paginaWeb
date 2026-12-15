// Extrae únicamente los 80 archivos esperados del ZIP de certificados verificado.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const destination = path.join(root, "public", "assets", "certificados");
const archive = path.join(destination, "certificados_publicables.zip");
const expectedHash = "c5e755f6d78a66e9fe0ece2f49fd325b00dfd1d1e50f169950645afc86d5833c";
const archiveBytes = fs.readFileSync(archive);
if (
  archiveBytes.length !== 12803296 ||
  crypto.createHash("sha256").update(archiveBytes).digest("hex") !== expectedHash
) {
  throw new Error("Certificate archive integrity verification failed");
}
const files = [];
for (let i = 1; i <= 40; i++) {
  const number = String(i).padStart(2, "0");
  for (const extension of ["pdf", "webp"]) {
    const name = "certificado-" + number + "." + extension;
    const bytes = execFileSync("unzip", ["-p", archive, "certificados_publicables/" + name], {
      maxBuffer: 4 * 1024 * 1024,
    });
    const valid =
      extension === "pdf"
        ? bytes.subarray(0, 5).toString("ascii") === "%PDF-"
        : bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
          bytes.subarray(8, 12).toString("ascii") === "WEBP";
    if (!valid || bytes.length === 0) throw new Error("Invalid certificate file: " + name);
    files.push({ name, bytes });
  }
}
// Verifica el ZIP independiente del diplomado antes de extraer sus dos archivos.
const diplomaArchive = path.join(destination, "diplomado-unal-publicable.zip");
const diplomaBytes = fs.readFileSync(diplomaArchive);
if (
  diplomaBytes.length !== 466785 ||
  crypto.createHash("sha256").update(diplomaBytes).digest("hex") !==
    "4a884b8a04170cf368f1297498fedd3bff3aad6a41d33ffbcd72456416fff335"
) {
  throw new Error("Diploma archive integrity verification failed");
}
for (const extension of ["pdf", "webp"]) {
  const name = "certificado-41." + extension;
  const bytes = execFileSync("unzip", ["-p", diplomaArchive, name], {
    maxBuffer: 4 * 1024 * 1024,
  });
  const valid =
    extension === "pdf"
      ? bytes.subarray(0, 5).toString("ascii") === "%PDF-"
      : bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
        bytes.subarray(8, 12).toString("ascii") === "WEBP";
  if (!valid || bytes.length === 0) throw new Error("Invalid diploma file: " + name);
  files.push({ name, bytes });
}
fs.mkdirSync(destination, { recursive: true });
for (const { name, bytes } of files) {
  fs.writeFileSync(path.join(destination, name), bytes);
}
console.log("Certificates verified and extracted: 41 individual PDFs and 41 WebP previews.");
