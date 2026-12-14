// Pruebas de formatos habilitados, validación de archivos y límites de imagen.
import test from "node:test";
import assert from "node:assert/strict";
import {
  available,
  extension,
  validateFile,
  signature,
  dimensionsOk,
  bmpBytes,
  imagePdf,
  MAX_BYTES,
} from "../public/dashboard/converter-core.mjs";
test("only actual conversions enabled", () => {
  assert.equal(available("PNG", "PDF"), true);
  assert.equal(available("PDF", "DOCX"), true);
  assert.equal(available("DOCX", "PDF"), false);
  assert.equal(available("SVG", "PNG"), false);
  assert.equal(extension("PHOTO.JPEG"), "JPG");
});
test("file validation and bounds", () => {
  assert.throws(() => validateFile({ name: "x.png", size: MAX_BYTES + 1 }, "PNG"));
  assert.throws(() => validateFile({ name: "x.pdf", size: 20 }, "PNG"));
  assert.equal(dimensionsOk(4000, 3000), true);
  assert.equal(dimensionsOk(4001, 3000), false);
  assert.equal(signature(new Uint8Array([60, 104, 116, 109, 108]), "PNG"), false);
});
test("BMP structure and row padding", () => {
  const b = bmpBytes(new Uint8Array([255, 0, 0, 255]), 1, 1);
  assert.equal(b.length, 58);
  assert.equal(new DataView(b.buffer).getUint32(10, true), 54);
  assert.deepEqual([...b.slice(54)], [0, 0, 255, 0]);
});
test("PDF container byte offsets", async () => {
  const pdf = imagePdf(new Uint8Array([255, 216, 255, 217]), 1, 1);
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  const str = new TextDecoder("latin1").decode(bytes);
  assert.equal(pdf.type, "application/pdf");
  assert.ok(str.startsWith("%PDF-1.4"));
  const xref = Number(str.match(/startxref\n(\d+)/)[1]);
  assert.equal(str.slice(xref, xref + 4), "xref");
  const offsets = str.slice(xref).split("\n").slice(3, 8);
  for (let i = 1; i <= 5; i++) {
    const offset = Number(offsets[i - 1].slice(0, 10));
    assert.equal(str.slice(offset, offset + 7), i + " 0 obj");
  }
});
