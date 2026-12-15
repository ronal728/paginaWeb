// Utilidad de comparación de dependencias del lockfile.
const old = require("/tmp/cd-auth-lock.json").packages;
const fresh = require("../package-lock.json").packages;
for (const k of new Set([...Object.keys(old), ...Object.keys(fresh)]))
  if (JSON.stringify(old[k]) !== JSON.stringify(fresh[k]))
    console.log("CD_LOCK_ENTRY " + JSON.stringify([k, fresh[k] ?? null]));
