// Motor de conversión DOCX a PDF mediante Office/WebAssembly aislado en el navegador.
import { textDocx } from "./document-zip.mjs";
const base = new URL("./vendor/office/", import.meta.url);
export const officePair = (from, to) => from === "DOCX" && to === "PDF";
// Comprueba el aislamiento y las APIs requeridas antes de activar el motor.
export const officeCompatible = (win) =>
  win.isSecureContext &&
  win.crossOriginIsolated &&
  typeof win.SharedArrayBuffer === "function" &&
  typeof win.WebAssembly === "object" &&
  typeof win.Worker === "function";
// Validación preliminar de tamaño y marcadores PDF; no sustituye el análisis estructural.
export function validPdf(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.length < 100 || bytes.length > 50_000_000) return false;
  const decoder = new TextDecoder();
  return (
    decoder.decode(bytes.subarray(0, 5)) === "%PDF-" &&
    decoder.decode(bytes.subarray(-2048)).includes("%%EOF")
  );
}
// Limita el tiempo de espera y libera el temporizador al finalizar.
function deadline(promise, ms, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}
export function createOfficeEngine(win, progress = () => {}) {
  let converter = null,
    ready = false,
    loading = false,
    controller = null,
    fail = null;
  // Version 2.7.2 destroy waits for an acknowledgment from the worker. A hung
  // worker cannot acknowledge; terminate it directly on failure/cancellation.
  function stop() {
    ready = false;
    controller?.abort();
    const current = converter;
    converter = null;
    if (current?.worker) {
      current.worker.terminate();
      current.worker = null;
    }
  }
  function cancel() {
    if (!loading) return;
    fail?.(Error("Activación cancelada."));
    stop();
  }
  // Comprueba que los recursos del motor estén disponibles en el mismo origen.
  async function verifyAssets(signal) {
    const paths = [
      "browser.js",
      "browser.worker.js",
      "wasm/soffice.js",
      "wasm/soffice.wasm",
      "wasm/soffice.data",
      "wasm/soffice.worker.js",
    ];
    for (const path of paths) {
      progress("Comprobando disponibilidad: " + path.split("/").pop() + "…");
      const r = await win.fetch(new URL(path, base), {
        method: "HEAD",
        signal,
        credentials: "same-origin",
        redirect: "error",
      });
      if (!r.ok) throw Error(path + ": HTTP " + r.status);
      const type = r.headers.get("content-type") || "";
      const n = Number(r.headers.get("content-length"));
      if (
        type.includes("text/html") ||
        ((path.endsWith(".wasm") || path.endsWith(".data")) && n > 0 && n < 1000000)
      )
        throw Error("Archivo del motor incompleto: " + path);
      if (path.endsWith(".wasm") && !type.includes("application/wasm"))
        throw Error("Vercel no sirve el binario como application/wasm.");
    }
  }
  // Verifica la respuesta del motor y construye un Blob descargable.
  async function convertBytes(data) {
    const result = await deadline(
      converter.convert(data, { outputFormat: "pdf" }, "document.docx"),
      120000,
      "La conversión superó el límite de 2 minutos."
    );
    if (!validPdf(result.data)) throw Error("El motor no produjo un PDF válido.");
    return new Blob([result.data], { type: "application/pdf" });
  }
  return {
    get ready() {
      return ready;
    },
    async activate() {
      if (ready) return;
      if (loading) throw Error("El motor ya se está iniciando.");
      if (!officeCompatible(win))
        throw Error("Este navegador no admite el motor aislado de Office.");
      loading = true;
      controller = new AbortController();
      const failed = new Promise((_, reject) => {
        fail = reject;
      });
      let phase = "verificación de archivos";
      const start = async () => {
        await verifyAssets(controller.signal);
        const { WorkerBrowserConverter, createWasmPaths } = await import(
          "./vendor/office/browser.js"
        );
        if (controller.signal.aborted) throw Error("Activación cancelada.");
        phase = "descarga e inicialización de WebAssembly";
        converter = new WorkerBrowserConverter({
          ...createWasmPaths(new URL("wasm/", base).href),
          browserWorkerJs: new URL("browser.worker.js", base).href,
          enableProgressTracking: false,
          onError: (error) => fail?.(error instanceof Error ? error : Error(String(error))),
          onProgress: (info) => {
            const message = String(info.message || "");
            if (/compiling/i.test(message)) {
              phase = "descarga y compilación de WebAssembly";
              progress(
                "Descargando y compilando WebAssembly (unos 240 MB). No es un porcentaje de descarga."
              );
            } else if (/filesystem/i.test(message)) {
              phase = "preparación del sistema de archivos";
              progress("Preparando archivos internos de Office…");
            } else if (/LibreOfficeKit/i.test(message)) {
              phase = "inicio de LibreOfficeKit";
              progress("Iniciando LibreOfficeKit…");
            } else if (/ready/i.test(message)) progress("Motor cargado; verificando conversión…");
            else progress(message || "Iniciando motor Office…");
          },
        });
        await converter.initialize();
        if (controller.signal.aborted) throw Error("Activación cancelada.");
        phase = "prueba Word a PDF";
        progress("Comprobando Word a PDF con un documento ficticio…");
        await convertBytes(
          new Uint8Array(
            await textDocx(["CyberDefense: prueba de conversión local."]).arrayBuffer()
          )
        );
      };
      try {
        await deadline(
          Promise.race([start(), failed]),
          300000,
          "El motor no respondió dentro del límite de inicialización."
        );
        ready = true;
      } catch (error) {
        stop();
        throw Error(phase + ": " + (error?.message || String(error)));
      } finally {
        fail = null;
        loading = false;
      }
    },
    async convert(file) {
      if (!ready || !converter) throw Error("Activa primero el motor de Office.");
      const data = new Uint8Array(await file.arrayBuffer());
      if (data.length < 4 || data[0] !== 80 || data[1] !== 75 || data[2] !== 3 || data[3] !== 4)
        throw Error("El archivo no parece un DOCX válido.");
      try {
        return await convertBytes(data);
      } catch (error) {
        stop();
        throw error;
      }
    },
    cancel,
    stop,
  };
}
