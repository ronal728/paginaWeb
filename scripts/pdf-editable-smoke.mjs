// Pruebas de reconstrucción editable y funcionamiento en navegador con Playwright.
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
// Check paragraph grouping and native Word alignment separately from PDF rendering.
const {
  groupParagraphs,
  editableLayoutDocx,
  shadedRegions,
  captionedTables,
  shouldJoinHyphen,
  definitionBlocks,
} = await import("../public/dashboard/pdf-editable-layout.mjs");
const makeRow = (text, x, right, y) => ({
  type: "line",
  x,
  right,
  y: y - 11,
  bottom: y,
  size: 11,
  items: [{ text, x, w: right - x, size: 11, font: "Arial", color: "000000" }],
});
const fixture = [
  makeRow("First line of a long paragraph", 50, 545, 100),
  makeRow("continues on the next line.", 50, 270, 113),
  makeRow("• First bullet has a long description", 50, 545, 140),
  makeRow("with a hanging continuation.", 66, 310, 153),
  makeRow("[1] First reference", 50, 545, 180),
  makeRow("reference continuation", 70, 300, 193),
];
const grouped = groupParagraphs(fixture, 595, { left: 50, right: 545 });
assert.equal(grouped.length, 3);
assert.equal(grouped[0].rows.length, 2);
assert.equal(grouped[1].rows.length, 2);
assert.equal(grouped[2].rows.length, 2);
assert.equal(grouped[0].align, "both");
assert.equal(grouped[1].list, true);
const nativeXml = new TextDecoder().decode(
  await editableLayoutDocx([{ width: 595, height: 842, chars: 100, blocks: fixture }]).arrayBuffer()
);
assert.match(nativeXml, /w:jc w:val="both"/);
assert.match(nativeXml, /w:hanging="/);
assert.match(nativeXml, /continues on the next line/);
console.log("SUCCESS: paragraph reconstruction, justification and hanging indents");
const width = 595,
  height = 842,
  rgba = new Uint8Array(width * height * 4).fill(255);
function paint(x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      const i = (yy * width + xx) * 4;
      rgba.set([...c, 255], i);
    }
}
paint(45, 100, 510, 20, [242, 229, 211]);
paint(45, 120, 510, 34, [250, 244, 233]);
paint(45, 154, 510, 34, [234, 245, 238]);
paint(60, 250, 180, 45, [234, 245, 229]);
paint(350, 250, 180, 45, [248, 233, 232]);
paint(200, 310, 190, 45, [234, 245, 229]);
const t = (text, x, y, w = 80) => ({ text, x, y, w, size: 11, font: "Arial", color: "000000" });
const detected = shadedRegions(rgba, width, height, 1, [
  t("Label", 52, 115),
  t("Description", 250, 115),
  t("Row 1", 52, 133),
  t("Value 1", 250, 133),
  t("Row 2", 52, 167),
  t("Value 2", 250, 167),
  t("First", 80, 270),
  t("Second", 370, 270),
  t("Third", 230, 330),
]);
assert.equal(detected.grids.length, 1);
assert.equal(detected.grids[0].colors.length, 3);
assert.equal(detected.grids[0].xs.length, 3);
assert.equal(detected.figures.length, 1);
console.log("SUCCESS: borderless pastel table and separate vector region");
const fallbackItems = [
  t("Modelo", 50, 100, 35),
  t("Proveedor", 145, 100, 55),
  t("Organización cliente", 345, 100, 100),
  t("IaaS", 50, 118, 25),
  t("EC2", 50, 130, 25),
  t("Centro de datos", 145, 130, 90),
  t("Sistema y parches", 345, 130, 105),
  t("PaaS", 50, 154, 30),
  t("RDS", 50, 166, 25),
  t("Servicio gestionado", 145, 166, 100),
  t("Datos y permisos", 345, 166, 105),
  t("SaaS", 50, 190, 30),
  t("suite", 50, 202, 25),
  t("Correo", 145, 202, 60),
  t("Cuentas y archivos", 345, 202, 110),
  t("Cuadro 2. Responsabilidades orientativas", 100, 230, 300),
];
const recovered = captionedTables(fallbackItems, 595);
assert.equal(recovered.length, 1);
assert.equal(recovered[0].cells.length, 4);
assert.equal(recovered[0].widths.length, 3);
assert.equal(recovered[0].matched.length, fallbackItems.length - 1);
assert.equal(
  recovered[0].cells[1][0]
    .flatMap((r) => r.items)
    .map((t) => t.text)
    .join(" "),
  "IaaS EC2"
);
assert.equal(captionedTables(fallbackItems.slice(0, -1), 595).length, 0);
console.log("SUCCESS: captioned table with wrapped first-column labels");
const vocab = new Set([
  "educativa",
  "cuentas",
  "recuperación",
  "teórico",
  "práctico",
  "teóricopráctico",
]);
const known = (w) => vocab.has(w);
assert.equal(shouldJoinHyphen("plataforma educa-", "tiva ficticia", known), true);
assert.equal(shouldJoinHyphen("sus cuen-", "tas y datos", known), true);
assert.equal(shouldJoinHyphen("de recupera-", "ción)", known), true);
assert.equal(shouldJoinHyphen("Multi-", "AZ", known), false);
assert.equal(shouldJoinHyphen("teórico-", "práctico", known), false);
assert.equal(shouldJoinHyphen("descono-", "cido", known), false);
const splitFixture = [
  makeRow("Es una plataforma educa-", 50, 545, 100),
  makeRow("tiva ficticia.", 50, 200, 113),
];
const splitXml = new TextDecoder().decode(
  await editableLayoutDocx(
    [{ width: 595, height: 842, chars: 100, blocks: splitFixture }],
    vocab
  ).arrayBuffer()
);
assert.ok(!splitXml.includes("educa-"));
assert.ok(splitXml.includes("tiva ficticia."));
console.log("SUCCESS: verified line-end hyphen repair; ambiguous compounds preserved");
const descriptions = [
  t("Network", 45, 100, 48),
  t("The service receives and processes authorized requests.", 135, 100, 390),
  t("The application validates identity and access permissions.", 135, 113, 390),
  t("Traffic is restricted to the necessary connections.", 135, 126, 350),
  t("Identity", 45, 142, 48),
  t("The system verifies each account before granting access.", 135, 155, 390),
  t("Permissions are limited to the required resources.", 135, 168, 375),
  t("Administrative access is recorded for auditing.", 135, 181, 350),
  t("Data", 45, 197, 32),
  t("Sensitive information is stored using encryption.", 135, 197, 390),
  t("Only approved application services can access records.", 135, 210, 385),
  t("Backups are verified periodically to support recovery.", 135, 223, 385),
];
const definitions = definitionBlocks(descriptions, 595);
assert.equal(definitions.length, 1);
assert.equal(definitions[0].cells.length, 3);
assert.equal(definitions[0].matched.length, descriptions.length);
assert.equal(definitions[0].cells[1][0][0].items[0].text, "Identity");
assert.equal(definitions[0].cells[1][1].length, 3);
assert.equal(
  definitionBlocks(
    descriptions.filter((a) => a.x === 135),
    595
  ).length,
  0
);
const definitionXml = new TextDecoder().decode(
  await editableLayoutDocx([
    { width: 595, height: 842, chars: 200, blocks: definitions },
  ]).arrayBuffer()
);
assert.doesNotMatch(definitionXml, /<w:tbl[ >]/);
assert.doesNotMatch(definitionXml, /<w:pBdr/);
assert.match(definitionXml, /<w:tabs>/);
assert.match(definitionXml, /<w:r><w:tab\/><\/w:r>/);
assert.match(definitionXml, /w:hanging="/);
assert.match(definitionXml, /w:jc w:val="both"/);
console.log("SUCCESS: native definition paragraphs without tables or borders");
const variableIndent = [
  t("Network", 44, 100, 65),
  t("The service receives authorized requests.", 132, 100, 405),
  t("The application checks every connection.", 132, 113, 410),
  t("A second paragraph begins with an indent.", 152, 126, 390),
  t("It returns to the base description column.", 132, 139, 410),
  t("Users and access", 44, 153, 90),
  t("Identity is validated before granting access.", 132, 166, 410),
  t("Administrative permissions are restricted.", 132, 179, 400),
  t("Access is logged for subsequent review.", 132, 192, 390),
  t("Data and keys", 44, 206, 71),
  t("Sensitive records are protected in storage.", 128, 206, 410),
  t("Encryption and backups protect information.", 132, 219, 410),
  t("Recovery procedures are tested periodically.", 132, 232, 410),
];
const variable = definitionBlocks(variableIndent, 595);
assert.equal(variable.length, 1);
assert.equal(variable[0].cells.length, 3);
assert.equal(variable[0].matched.length, variableIndent.length);
assert.equal(variable[0].cells[0][1].length, 4);
assert.equal(variable[0].cells[1][0][0].items[0].text, "Users and access");
const variableXml = new TextDecoder().decode(
  await editableLayoutDocx([
    { width: 595, height: 842, chars: 200, blocks: variable },
  ]).arrayBuffer()
);
assert.doesNotMatch(variableXml, /<w:tbl[ >]/);
assert.doesNotMatch(variableXml, /<w:pBdr/);
assert.match(variableXml, /<w:tabs>/);
assert.match(variableXml, /w:jc w:val="both"/);
assert.match(variableXml, /A second paragraph begins with an indent/);
assert.ok(variableXml.includes("It returns to the base description column."));
assert.equal(
  definitionBlocks(
    variableIndent.filter((x) => x.x >= 128),
    595
  ).length,
  0
);
console.log("SUCCESS: variable indentation and near-column labels in native prose");

const root = path.resolve("public");
const cfg = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
const types = {
  ".html": "text/html",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
};
const server = http.createServer((req, res) => {
  const p = new URL(req.url, "http://127.0.0.1").pathname,
    f = path.resolve(root, "." + p);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile())
    return res.writeHead(404).end();
  for (const r of cfg.headers)
    if (new RegExp("^" + r.source + "$").test(p))
      for (const h of r.headers) res.setHeader(h.key, h.value);
  res.setHeader("Content-Type", types[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});
const stream =
  "BT /F1 18 Tf 1 0 0 rg 60 780 Td (Editable title) Tj ET\nBT /F1 12 Tf 0 0 0 rg 60 750 Td (Native editable paragraph) Tj ET\n0 0 0 RG 1.5 w 60 720 m 540 720 l 60 680 m 540 680 l 60 640 m 540 640 l 60 640 m 60 720 l 300 640 m 300 720 l 540 640 m 540 720 l S\nBT /F1 12 Tf 70 700 Td (Column A) Tj ET\nBT /F1 12 Tf 310 700 Td (Column B) Tj ET\nBT /F1 12 Tf 70 660 Td (Value one) Tj ET\nBT /F1 12 Tf 310 660 Td (Value two) Tj ET\nq 80 0 0 60 60 550 cm /Im0 Do Q\n0 0 0 RG 1 w 60 450 m 540 450 l 60 410 m 540 410 l 60 370 m 540 370 l 60 370 m 60 450 l 300 370 m 300 450 l 540 370 m 540 450 l S\nBT /F1 12 Tf 70 430 Td (Second grid) Tj ET\nBT /F1 12 Tf 310 430 Td (Column D) Tj ET\nBT /F1 12 Tf 70 390 Td (Value three) Tj ET\nBT /F1 12 Tf 310 390 Td (Value four) Tj ET\nBT /F1 10 Tf 295 25 Td (1) Tj ET";
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> /XObject << /Im0 6 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  "<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length 25 >>\nstream\nFF000000FF000000FFFFCC00>\nendstream",
];
let pdf = "%PDF-1.4\n",
  offsets = [0];
for (let i = 0; i < objects.length; i++) {
  offsets.push(pdf.length);
  pdf += i + 1 + " 0 obj\n" + objects[i] + "\nendobj\n";
}
const xref = pdf.length;
pdf +=
  "xref\n0 " +
  offsets.length +
  "\n0000000000 65535 f \n" +
  offsets
    .slice(1)
    .map((n) => String(n).padStart(10, "0") + " 00000 n \n")
    .join("") +
  "trailer\n<< /Size " +
  offsets.length +
  " /Root 1 0 R >>\nstartxref\n" +
  xref +
  "\n%%EOF\n";
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
  page.on("console", (m) => console.log(m.type(), m.text().slice(0, 300)));
  await page.goto("http://127.0.0.1:" + server.address().port + "/dashboard/index.html");
  const output = await page.evaluate(async (pdf) => {
    const { convertPdf } = await import("/dashboard/pdf-converter.mjs");
    const result = await convertPdf(
      new File([pdf], "synthetic.pdf", { type: "application/pdf" }),
      "DOCX",
      document,
      console.log,
      "layout"
    );
    return Array.from(new Uint8Array(await result.blob.arrayBuffer()));
  }, pdf);
  // Our ZIP stores entries uncompressed. Read actual local entries, not the central names.
  const buf = Buffer.from(output),
    entries = new Map();
  let pos = 0;
  while (buf.readUInt32LE(pos) === 0x04034b50) {
    const len = buf.readUInt32LE(pos + 18),
      n = buf.readUInt16LE(pos + 26),
      extra = buf.readUInt16LE(pos + 28);
    const name = buf.toString("utf8", pos + 30, pos + 30 + n);
    const start = pos + 30 + n + extra;
    entries.set(name, buf.subarray(start, start + len));
    pos = start + len;
  }
  const xml = entries.get("word/document.xml").toString("utf8");
  assert.match(xml, /Editable title/);
  assert.match(xml, /Native editable paragraph/);
  assert.equal((xml.match(/<w:tbl>/g) || []).length, 2);
  assert.match(xml, /Second grid/);
  assert.match(xml, /Value four/);
  assert.match(xml, /w:color w:val="000000"/);
  assert.match(xml, /<w:footerReference/);
  assert.match(entries.get("word/footer1.xml").toString("utf8"), /w:instr="PAGE"/);
  assert.match(xml, /Column A/);
  assert.match(xml, /Value two/);
  assert.match(xml, /<w:drawing>/);
  assert.ok([...entries.keys()].some((k) => k.startsWith("word/media/graphic")));
  assert.ok(![...entries.keys()].some((k) => k.startsWith("word/media/page")));
  console.log("SUCCESS: native text, native table and separate image in DOCX", buf.length);
} finally {
  if (browser) await browser.close();
  server.close();
}
