// Convierte documentos PDF de forma local mediante PDF.js y generadores DOCX/ZIP.
import { textDocx, zipFiles, visualDocx } from "./document-zip.mjs";
import { reconstructPage, editableLayoutDocx } from "./pdf-editable-layout.mjs";
// Reconstruye texto a partir de los elementos y saltos de línea de PDF.js.
export function extractPageText(items) {
  let out = "";
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    out += item.str + (item.hasEOL ? "\n" : " ");
  }
  return out.trim();
}
// Aplica límites de procesamiento y selecciona salida editable, visual, texto o imagen.
export async function convertPdf(file, target, doc, progress = () => {}, mode = "layout") {
  const base = new URL("./vendor/pdfjs/", import.meta.url);
  const pdfjs = await import("./vendor/pdfjs/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.mjs", base).href;
  // Desactiva evaluación de código y XFA; limita imágenes y usa recursos del mismo origen.
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useWasm: false,
    disableFontFace: true,
    useSystemFonts: true,
    enableXfa: false,
    maxImageSize: 12_000_000,
    cMapUrl: new URL("cmaps/", base).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("standard_fonts/", base).href,
  });
  let canvas;
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50) throw Error("El PDF supera el límite de 50 páginas.");
    const layout = target === "DOCX" && mode === "layout",
      visual = target === "DOCX" && mode === "visual",
      textMode = !layout && !visual && (target === "DOCX" || target === "TXT"),
      pages = [],
      images = [];
    let total = 0;
    // Procesa y libera cada página para limitar el consumo de memoria.
    for (let i = 1; i <= pdf.numPages; i++) {
      progress("Procesando página " + i + " de " + pdf.numPages + "…");
      const page = await pdf.getPage(i);
      try {
        if (layout) {
          const reconstructed = await reconstructPage(page, pdfjs, doc);
          total +=
            reconstructed.chars +
            reconstructed.blocks.reduce((n, b) => n + (b.bytes?.length || 0), 0);
          if (total > 45_000_000) throw Error("La salida supera el límite de tamaño.");
          pages.push(reconstructed);
        } else if (textMode) {
          const value = extractPageText((await page.getTextContent()).items);
          total += value.length;
          if (total > 2_000_000) throw Error("El texto supera el límite de salida.");
          pages.push(value);
        } else {
          const original = page.getViewport({ scale: 1 }),
            scale = Math.min(
              2,
              2400 / Math.max(original.width, original.height),
              Math.sqrt(4_000_000 / (original.width * original.height))
            );
          const viewport = page.getViewport({ scale });
          canvas = doc.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw Error("No se pudo preparar la imagen.");
          await page.render({
            canvasContext: context,
            canvas,
            viewport,
            annotationMode: pdfjs.AnnotationMode.DISABLE,
            background: "#ffffff",
          }).promise;
          const mime = visual
            ? "image/png"
            : { PNG: "image/png", JPG: "image/jpeg", WEBP: "image/webp" }[target];
          const blob = await new Promise((resolve, reject) =>
            canvas.toBlob(
              (b) =>
                b && b.type === mime
                  ? resolve(b)
                  : reject(Error("Formato de imagen no compatible.")),
              mime,
              0.92
            )
          );
          total += blob.size;
          if (total > 45_000_000) throw Error("La salida supera el límite de 45 MB.");
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (visual) pages.push({ width: original.width, height: original.height, bytes });
          else
            images.push([
              "pagina-" + String(i).padStart(3, "0") + "." + target.toLowerCase(),
              bytes,
            ]);
          canvas.width = 0;
          canvas.height = 0;
          canvas = null;
        }
      } finally {
        page.cleanup();
      }
    }
    // El diccionario es opcional: mejora la unión de palabras sin enviar el PDF.
    if (layout) {
      progress("Reconstruyendo párrafos y tablas editables…");
      const words = new Set();
      try {
        const response = await fetch(new URL("dictionary-es/index.dic", base), {
          credentials: "same-origin",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const value = await response.text();
          if (value.length < 2_000_000 && /^\uFEFF?\d+\s*[\r\n]/.test(value))
            for (const line of value.split(/\r?\n/).slice(1)) {
              const word = line.split(/[\/\s]/, 1)[0];
              if (/^\p{Ll}{2,}(?:-\p{Ll}{2,})*$/u.test(word)) words.add(word);
            }
        }
      } catch {
        /* Optional data: fall back to words in the source document. */
      }
      return { blob: editableLayoutDocx(pages, words), extension: "docx" };
    }
    if (visual) return { blob: visualDocx(pages), extension: "docx" };
    if (textMode) {
      if (!pages.some((t) => t.trim()))
        throw Error("Este PDF no contiene texto extraíble. Requiere OCR; usa PDF a imagen.");
      return target === "DOCX"
        ? { blob: textDocx(pages), extension: "docx" }
        : {
            blob: new Blob([pages.join("\n\n")], { type: "text/plain;charset=utf-8" }),
            extension: "txt",
          };
    }
    if (images.length === 1)
      return {
        blob: new Blob([images[0][1]], {
          type: { PNG: "image/png", JPG: "image/jpeg", WEBP: "image/webp" }[target],
        }),
        extension: target.toLowerCase(),
      };
    return { blob: zipFiles(images), extension: "zip" };
  } catch (error) {
    if (error?.name === "PasswordException")
      throw Error("El PDF está protegido con contraseña. Usa una copia autorizada sin contraseña.");
    throw error;
    // Libera el lienzo y destruye la tarea de PDF.js también si ocurre un error.
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    await task.destroy();
  }
}
