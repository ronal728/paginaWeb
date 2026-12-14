// Pruebas con vectores SHA-256 conocidos, archivos alterados y referencias inválidas.
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { verifyFile, normalizeReference, MAX_FILE_BYTES } from "../public/dashboard/integrity.mjs";
const abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
test("SHA-256 known vector matches", async () => {
  const result = await verifyFile(new Blob(["abc"]), abc.toUpperCase(), webcrypto.subtle);
  assert.equal(result.digest, abc);
  assert.equal(result.matches, true);
});
test("modified file does not match", async () => {
  assert.equal((await verifyFile(new Blob(["abcd"]), abc, webcrypto.subtle)).matches, false);
});
test("invalid reference is rejected before reading", async () => {
  const file = {
    size: 3,
    arrayBuffer() {
      throw Error("must not read");
    },
  };
  await assert.rejects(() => verifyFile(file, "invalid", webcrypto.subtle), /64 caracteres/);
  assert.equal(normalizeReference("  " + abc.toUpperCase() + "  "), abc);
});
test("oversized file is rejected before reading", async () => {
  const file = {
    size: MAX_FILE_BYTES + 1,
    arrayBuffer() {
      throw Error("must not read");
    },
  };
  await assert.rejects(() => verifyFile(file, abc, webcrypto.subtle), /20 MB/);
});
test("missing file and insecure context", async () => {
  await assert.rejects(() => verifyFile(null, abc, webcrypto.subtle), /Selecciona/);
  await assert.rejects(() => verifyFile(new Blob(["abc"]), abc, null), /HTTPS/);
});
