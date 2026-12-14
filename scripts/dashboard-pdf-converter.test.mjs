// Pruebas de integridad ZIP, XML editable y extracción de texto del PDF.
import test from "node:test";
import assert from "node:assert/strict";
import { textDocx, zipFiles, crc32 } from "../public/dashboard/document-zip.mjs";
import { extractPageText } from "../public/dashboard/pdf-converter.mjs";
test("ZIP CRC32 standard vector", () =>
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926));
test("DOCX has valid ZIP local entries and escaped editable XML", async () => {
  const bytes = new Uint8Array(await textDocx(["Hola & <mundo>", "Página 2"]).arrayBuffer());
  const v = new DataView(bytes.buffer);
  let pos = 0,
    files = {};
  while (v.getUint32(pos, true) === 0x04034b50) {
    const size = v.getUint32(pos + 18, true),
      n = v.getUint16(pos + 26, true),
      start = pos + 30 + n;
    const name = new TextDecoder().decode(bytes.slice(pos + 30, start));
    const data = bytes.slice(start, start + size);
    assert.equal(crc32(data), v.getUint32(pos + 14, true));
    files[name] = new TextDecoder().decode(data);
    pos = start + size;
  }
  assert.equal(Object.keys(files).length, 3);
  assert.match(files["word/document.xml"], /Hola &amp; &lt;mundo&gt;/);
  assert.match(files["word/document.xml"], /w:type="page"/);
  assert.equal(v.getUint32(pos, true), 0x02014b50);
});
test("multi-image zip container", async () => {
  const b = new Uint8Array(
    await zipFiles([
      ["pagina-001.png", new Uint8Array([1])],
      ["pagina-002.png", new Uint8Array([2])],
    ]).arrayBuffer()
  );
  assert.equal(new DataView(b.buffer).getUint16(b.length - 12, true), 2);
});
test("PDF extracted text respects line breaks", () =>
  assert.equal(extractPageText([{ str: "Hola", hasEOL: true }, { str: "mundo" }]), "Hola\nmundo"));
