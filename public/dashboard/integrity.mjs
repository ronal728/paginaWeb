// Verificación SHA-256 local: no envía archivos ni los almacena de forma persistente.
export const MAX_FILE_BYTES = 20_000_000;

// Normaliza la huella esperada y exige los 64 caracteres hexadecimales de SHA-256.
export function normalizeReference(value) {
  const text = value.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(text))
    throw new Error("Introduce una huella SHA-256 válida de 64 caracteres hexadecimales.");
  return text;
}

// Valida el tamaño antes de leer el archivo y calcula su huella con Web Crypto.
export async function verifyFile(file, reference, subtle) {
  if (!file) throw new Error("Selecciona un archivo.");
  if (!Number.isSafeInteger(file.size) || file.size < 0 || file.size > MAX_FILE_BYTES)
    throw new Error("El archivo supera el límite de 20 MB.");
  const expected = normalizeReference(reference);
  if (!subtle) throw new Error("La verificación requiere un contexto seguro HTTPS.");
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength !== file.size || bytes.byteLength > MAX_FILE_BYTES)
    throw new Error("No se pudo leer el archivo completo.");
  const digest = Array.from(
    new Uint8Array(await subtle.digest("SHA-256", bytes)),
    b => b.toString(16).padStart(2, "0")
  ).join("");
  return { digest, matches: digest === expected };
}

// Conecta el verificador con los controles de la interfaz.
export function installIntegrityVerifier(doc, cryptoApi) {
  const $ = id => doc.getElementById(id);
  const fileInput = $("hash-file"),
    reference = $("hash-reference"),
    button = $("hash-button"),
    result = $("hash-result");
  const digestBox = $("hash-digest"),
    digestValue = $("hash-value"),
    fileLabel = $("hash-file-label");

  // La generación evita mostrar resultados obsoletos tras cambiar los datos.
  let generation = 0;
  let busy = false;

  function clearResult(message = "Sin verificar") {
    generation++;
    result.textContent = message;
    delete result.dataset.state;
    digestBox.hidden = true;
    digestValue.textContent = "";
  }

  // Valida el tamaño al seleccionar un archivo y actualiza su etiqueta.
  fileInput.addEventListener("change", () => {
    clearResult();
    const file = fileInput.files[0];
    if (file && file.size > MAX_FILE_BYTES) {
      fileInput.value = "";
      fileLabel.textContent = "PDF, imágenes u otros · máximo 20 MB";
      result.textContent = "El archivo supera el límite de 20 MB.";
      result.dataset.state = "error";
      return;
    }
    fileLabel.textContent = file
      ? file.name + " · " + (file.size / 1000000).toFixed(2) + " MB"
      : "PDF, imágenes u otros · máximo 20 MB";
  });

  // Invalida el resultado cuando se modifica la referencia o se limpia el formulario.
  reference.addEventListener("input", () => clearResult());
  $("hash-clear").addEventListener("click", () => {
    fileInput.value = "";
    reference.value = "";
    fileLabel.textContent = "PDF, imágenes u otros · máximo 20 MB";
    clearResult();
  });

  // Bloquea verificaciones simultáneas y descarta resultados desactualizados.
  button.addEventListener("click", async () => {
    if (busy) return;
    const token = ++generation;
    busy = true;
    button.disabled = true;
    result.textContent = "Verificando…";
    delete result.dataset.state;
    digestBox.hidden = true;
    digestValue.textContent = "";

    try {
      const checked = await verifyFile(fileInput.files[0], reference.value, cryptoApi?.subtle);
      if (token !== generation) return;
      digestValue.textContent = checked.digest;
      digestBox.hidden = false;
      result.textContent = checked.matches
        ? "Integridad verificada: las huellas coinciden."
        : "Las huellas no coinciden: el archivo es distinto de la referencia.";
      result.dataset.state = checked.matches ? "success" : "error";
    } catch (error) {
      if (token === generation) {
        result.textContent =
          error instanceof Error ? error.message : "No fue posible verificar el archivo.";
        result.dataset.state = "error";
      }
    } finally {
      // Restablece el botón incluso cuando falla el cálculo.
      busy = false;
      button.disabled = false;
    }
  });
}
