// Pruebas del DOCX visual: imágenes separadas por página y geometría válida.
import test from "node:test";
import assert from "node:assert/strict";
import { visualDocx } from "../public/dashboard/document-zip.mjs";
test("visual Word contains separate image and relationship for each page", async () => {
  const b = await visualDocx([
    { width: 595, height: 842, bytes: new Uint8Array([1]) },
    { width: 842, height: 595, bytes: new Uint8Array([2]) },
  ]).arrayBuffer();
  const s = new TextDecoder().decode(b);
  assert.ok(s.includes("word/media/page1.png"));
  assert.ok(s.includes("word/media/page2.png"));
  assert.ok(s.includes('w:orient="landscape"'));
  assert.ok(s.includes('r:embed="rId2"'));
});
test("reject invalid page geometry", () =>
  assert.throws(() => visualDocx([{ width: 0, height: 3, bytes: new Uint8Array() }])));
