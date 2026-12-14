// Controlador de la interfaz de conversión: selecciona formatos y coordina motores locales.
import {
  MAX_BYTES,
  MAX_PIXELS,
  categories,
  outputs,
  available,
  extension,
  dimensionsOk,
  validateFile,
  signature,
  bmpBytes,
  imagePdf,
} from "./converter-core.mjs";
import { convertPdf } from "./pdf-converter.mjs";
import { textDocx } from "./document-zip.mjs";
import { createOfficeEngine, officePair, officeCompatible } from "./office-engine.mjs";
// Conecta controles, validaciones, estados de conversión y descarga.
export function installConverter(win) {
  const doc = win.document,
    $ = (id) => doc.getElementById(id);
  const from = $("cv-from"),
    to = $("cv-to"),
    input = $("cv-file"),
    convert = $("cv-convert"),
    drop = $("cv-drop");
  if (!from || !to || !input || !convert || !drop) return;
  let category = "all",
    file = null,
    busy = false,
    history = [],
    localPairs = new Set();
  const fidelity = $("cv-fidelity");
  const local = win.location.origin === "http://127.0.0.1:8765";
  const office = createOfficeEngine(win, (message) => status(message));
  const usesOffice = (s, t) => !local && officePair(s, t);
  const activate = doc.createElement("button");
  activate.type = "button";
  activate.className = "cv-primary";
  activate.textContent = "Activar motor Word a PDF";
  convert.before(activate);
  let activating = false;
  const cancel = doc.createElement("button");
  cancel.type = "button";
  cancel.className = "link";
  cancel.textContent = "Cancelar activación";
  cancel.hidden = true;
  activate.after(cancel);
  cancel.addEventListener("click", () => office.cancel());
  const needsOCR = (s, t) => s === "PDF" && t === "DOCX" && fidelity.value === "ocr";
  const useLocal = (s, t) => needsOCR(s, t) || !available(s, t);
  const isReady = (s, t) =>
    usesOffice(s, t)
      ? office.ready
      : useLocal(s, t)
        ? localPairs.has(s + ":" + t)
        : available(s, t);
  $("cv-local-info").textContent =
    "Word a PDF: motor experimental dentro del navegador. Otros formatos Office y OCR todavía requieren el motor local.";
  const names = {
    JPG: "JPG / JPEG",
    DOCX: "Word (.docx)",
    DOC: "Word (.doc)",
    PPTX: "PowerPoint (.pptx)",
    PPT: "PowerPoint (.ppt)",
    XLSX: "Excel (.xlsx)",
    XLS: "Excel (.xls)",
    PDF: "PDF (.pdf)",
  };
  function icon(node, format) {
    node.className =
      "cv-current-icon " +
      (format === "PDF"
        ? "cv-pdf"
        : /^(DOCX?|ODT|RTF|TXT)$/.test(format)
          ? "cv-word"
          : /^(PPTX?|ODP)$/.test(format)
            ? "cv-ppt"
            : /^(XLSX?|ODS|CSV)$/.test(format)
              ? "cv-sheet"
              : "cv-image");
    node.textContent = /^DOCX?$/.test(format)
      ? "W"
      : /^PPTX?$/.test(format)
        ? "P"
        : /^XLSX?$/.test(format)
          ? "X"
          : format;
  }
  function setOptions(sel, values, wanted) {
    sel.replaceChildren();
    for (const v of values) {
      const o = doc.createElement("option");
      o.value = v;
      o.textContent = names[v] || v;
      sel.append(o);
    }
    if (values.includes(wanted)) sel.value = wanted;
  }
  function status(text, error = false) {
    $("cv-result").textContent = text;
    $("cv-result").dataset.error = String(error);
  }
  function refresh() {
    const ready = isReady(from.value, to.value),
      officeSelected = usesOffice(from.value, to.value);
    activate.hidden = !officeSelected || office.ready || activating;
    activate.disabled = busy || !officeCompatible(win);
    cancel.hidden = !activating;
    $("cv-fidelity-box").hidden = !(from.value === "PDF" && to.value === "DOCX");
    for (const opt of to.options)
      opt.textContent =
        (names[opt.value] || opt.value) +
        (isReady(from.value, opt.value)
          ? ""
          : usesOffice(from.value, opt.value)
            ? " · activar motor web"
            : " · requiere motor local");
    icon($("cv-from-icon"), from.value);
    icon($("cv-to-icon"), to.value);
    $("cv-mode").dataset.ready = String(ready);
    $("cv-mode").textContent = ready
      ? useLocal(from.value, to.value)
        ? "Disponible en el motor aislado local. El formato puede variar si faltan fuentes."
        : from.value === "PDF"
          ? to.value === "DOCX"
            ? fidelity.value === "visual"
              ? "Alta fidelidad visual · páginas en imágenes, texto no editable."
              : fidelity.value === "layout"
                ? "Texto nativo editable, tablas con bordes e imágenes detectadas. El diseño y la paginación pueden variar."
                : "Extrae texto editable · no reproduce necesariamente el diseño."
            : to.value === "TXT"
              ? "Texto extraído, sin diseño original."
              : "Todas las páginas; ZIP si hay varias."
          : "Disponible · procesado en este navegador."
      : "Requiere motor local gratuito activo; no se envían documentos desde Vercel.";
    if (officeSelected)
      $("cv-mode").textContent = office.ready
        ? "Motor web verificado con un documento ficticio. Las fuentes y el diseño pueden variar."
        : officeCompatible(win)
          ? "Activa el motor web gratuito (descarga inicial de unos 240 MB). Los documentos no se suben a un servidor."
          : "Este navegador no admite el aislamiento requerido. Prueba Chrome o Edge actualizado.";
    input.accept =
      from.value === "JPG"
        ? ".jpg,.jpeg"
        : from.value === "TIFF"
          ? ".tif,.tiff"
          : from.value === "HEIC"
            ? ".heic,.heif"
            : "." + from.value.toLowerCase();
    $("cv-file-row").hidden = !file;
    $("cv-file-name").textContent = file
      ? file.name + " · " + (file.size / 1e6).toFixed(2) + " MB"
      : "";
    let valid = false;
    try {
      validateFile(file, from.value);
      valid = true;
    } catch {}
    convert.disabled = busy || !ready || !valid;
    $("cv-file-status").textContent = file
      ? valid
        ? "Archivo seleccionado localmente."
        : "El archivo no coincide con el formato seleccionado."
      : "Selecciona o arrastra un archivo.";
    convert.textContent = activating
      ? "Preparando motor Office…"
      : busy
        ? "Convirtiendo…"
        : !ready
          ? officeSelected
            ? "Activa primero el motor web"
            : "Conversión aún no disponible"
          : !valid
            ? "Selecciona un archivo para convertir"
            : "⟳ Convertir archivo";
    for (const b of doc.querySelectorAll("[data-cv-pair]")) {
      const [s, t] = b.dataset.cvPair.split(":");
      b.setAttribute("aria-pressed", String(b.dataset.cvPair === from.value + ":" + to.value));
      const label = b.querySelector(".cv-availability");
      if (label)
        label.textContent =
          s === "PDF" && t === "DOCX"
            ? "Visual o editable"
            : available(s, t)
              ? "Local"
              : usesOffice(s, t)
                ? office.ready
                  ? "Motor web activo"
                  : "Motor web experimental"
                : localPairs.has(s + ":" + t)
                  ? "Motor activo"
                  : "Motor local";
    }
  }
  activate.addEventListener("click", async () => {
    if (busy || !officeCompatible(win) || !usesOffice(from.value, to.value)) return;
    busy = true;
    activating = true;
    for (const control of [from, to, input, fidelity, $("cv-swap"), $("cv-remove")])
      control.disabled = true;
    refresh();
    status("Descargando y verificando motor Office…");
    try {
      await office.activate();
      status("Motor verificado. Selecciona tu Word y pulsa Convertir archivo.");
    } catch (error) {
      status(
        "No se pudo activar el motor web: " +
          (error instanceof Error ? error.message : "error desconocido"),
        true
      );
    } finally {
      activating = false;
      busy = false;
      for (const control of [from, to, input, fidelity, $("cv-swap"), $("cv-remove")])
        control.disabled = false;
      refresh();
    }
  });
  function choose(cat, source, target) {
    if (busy) return;
    category = cat;
    for (const b of doc.querySelectorAll("[data-cv-cat]"))
      b.setAttribute("aria-pressed", String(b.dataset.cvCat === cat));
    setOptions(from, categories[cat], source);
    setOptions(to, outputs[from.value] || [], target);
    status("");
    refresh();
  }
  for (const b of doc.querySelectorAll("[data-cv-cat]"))
    b.addEventListener("click", () => choose(b.dataset.cvCat));
  for (const b of doc.querySelectorAll("[data-cv-pair]"))
    b.addEventListener("click", () => {
      const [a, b2] = b.dataset.cvPair.split(":");
      choose("all", a, b2);
    });
  from.addEventListener("change", () => {
    setOptions(to, outputs[from.value] || []);
    status("");
    refresh();
  });
  to.addEventListener("change", () => {
    status("");
    refresh();
  });
  $("cv-swap").addEventListener("click", () => {
    const a = from.value,
      b = to.value;
    if (outputs[b]?.includes(a)) choose("all", b, a);
    else status("Esta conversión inversa no está prevista.", true);
  });
  // Comprueba el tamaño antes de admitir un archivo.
  function selectFile(f) {
    if (busy || !f) return;
    if (f.size > MAX_BYTES || f.size === 0) {
      status("El archivo debe tener entre 1 byte y 20 MB.", true);
      return;
    }
    const fmt = extension(f.name);
    if (!categories.all.includes(fmt)) {
      status("Formato no reconocido.", true);
      return;
    }
    file = f;
    const prev = to.value;
    if (fmt !== from.value) choose("all", fmt, prev);
    status("");
    refresh();
  }
  input.addEventListener("change", () => {
    selectFile(input.files[0]);
    input.value = "";
  });
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("cv-drag");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("cv-drag"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("cv-drag");
    if (e.dataTransfer.files.length !== 1) {
      status("Selecciona un archivo a la vez.", true);
      return;
    }
    selectFile(e.dataTransfer.files[0]);
  });
  $("cv-remove").addEventListener("click", () => {
    if (!busy) {
      file = null;
      input.value = "";
      status("");
      refresh();
    }
  });
  // Descarga el Blob generado mediante una URL temporal del navegador.
  function download(item) {
    const url = win.URL.createObjectURL(item.blob);
    const a = doc.createElement("a");
    a.href = url;
    a.download = item.name;
    doc.body.append(a);
    a.click();
    a.remove();
    win.setTimeout(() => win.URL.revokeObjectURL(url), 30000);
  }
  // Actualiza el historial que muestra el convertidor.
  function renderHistory() {
    const root = $("cv-history");
    root.replaceChildren();
    $("cv-clear-history").hidden = !history.length;
    if (!history.length) {
      const p = doc.createElement("p");
      p.textContent = "Aún no hay conversiones en esta sesión.";
      root.append(p);
    }
    for (const item of history) {
      const row = doc.createElement("div");
      row.className = "cv-history-row";
      const symbol = doc.createElement("span");
      icon(symbol, item.to);
      const info = doc.createElement("div"),
        title = doc.createElement("b"),
        sub = doc.createElement("small");
      title.textContent = item.name;
      sub.textContent = item.from + " → " + item.to;
      info.append(title, sub);
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = "↓";
      button.setAttribute("aria-label", "Descargar " + item.name);
      button.addEventListener("click", () => download(item));
      row.append(symbol, info, button);
      root.append(row);
    }
  }
  $("cv-clear-history").addEventListener("click", () => {
    history = [];
    renderHistory();
  });
  function canvasBlob(canvas, mime) {
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.type !== mime)
            reject(Error("El navegador no admite la codificación seleccionada."));
          else resolve(blob);
        },
        mime,
        0.92
      )
    );
  }
  convert.addEventListener("click", async () => {
    if (busy) return;
    const selected = file,
      source = from.value,
      target = to.value;
    if (!isReady(source, target)) return;
    busy = true;
    for (const control of [from, to, input, fidelity, $("cv-swap"), $("cv-remove")])
      control.disabled = true;
    refresh();
    status("Convirtiendo en tu dispositivo…");
    let bitmap, canvas;
    try {
      validateFile(selected, source);
      if (
        !useLocal(source, target) &&
        !signature(new Uint8Array(await selected.slice(0, 64).arrayBuffer()), source)
      )
        throw Error("La firma del archivo no coincide con el formato.");
      let blob,
        outputExtension = target.toLowerCase();
      if (usesOffice(source, target)) {
        blob = await office.convert(selected);
        outputExtension = "pdf";
      } else if (useLocal(source, target)) {
        const response = await win.fetch(
          "/local/convert?from=" + encodeURIComponent(source) + "&to=" + encodeURIComponent(target),
          {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: selected,
          }
        );
        if (!response.ok) throw Error(await response.text());
        outputExtension = response.headers.get("X-Output-Extension") || target.toLowerCase();
        blob = await response.blob();
        if (needsOCR(source, target)) {
          blob = textDocx((await blob.text()).split("\f"));
          outputExtension = "docx";
        }
      } else if (source === "PDF") {
        const result = await convertPdf(
          selected,
          target,
          doc,
          (message) => status(message),
          fidelity.value
        );
        blob = result.blob;
        outputExtension = result.extension;
      } else {
        if (typeof win.createImageBitmap !== "function")
          throw Error("Tu navegador no admite el decodificador local.");
        try {
          bitmap = await win.createImageBitmap(selected);
        } catch {
          throw Error("Tu navegador no puede decodificar esta imagen o está dañada.");
        }
        const w = bitmap.width,
          h = bitmap.height;
        if (!dimensionsOk(w, h))
          throw Error("La imagen supera el límite de 12 megapíxeles u 8192 píxeles por lado.");
        canvas = doc.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw Error("No se pudo preparar el lienzo.");
        if (["JPG", "PDF", "BMP"].includes(target)) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(bitmap, 0, 0);
        if (target === "BMP")
          blob = new Blob([bmpBytes(ctx.getImageData(0, 0, w, h).data, w, h)], {
            type: "image/bmp",
          });
        else if (target === "PDF")
          blob = imagePdf(
            new Uint8Array(await (await canvasBlob(canvas, "image/jpeg")).arrayBuffer()),
            w,
            h
          );
        else
          blob = await canvasBlob(
            canvas,
            { JPG: "image/jpeg", PNG: "image/png", WEBP: "image/webp" }[target]
          );
      }
      if (blob.size > 50_000_000) throw Error("El resultado supera el límite de salida de 50 MB.");
      const basename =
        selected.name
          .replace(/\.[^.]+$/, "")
          .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
          .slice(0, 120) || "archivo";
      const item = { name: basename + "." + outputExtension, blob, from: source, to: target };
      history = [item, ...history].slice(0, 3);
      while (history.reduce((n, i) => n + i.blob.size, 0) > 60_000_000) history.pop();
      renderHistory();
      status("Conversión finalizada. Descarga disponible en Conversiones recientes.");
      download(item);
    } catch (error) {
      status(error instanceof Error ? error.message : "No se pudo convertir el archivo.", true);
    } finally {
      bitmap?.close();
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      busy = false;
      for (const control of [from, to, input, fidelity, $("cv-swap"), $("cv-remove")])
        control.disabled = false;
      refresh();
    }
  });
  fidelity.addEventListener("change", () => {
    status("");
    refresh();
  });
  choose("all", "PDF", "DOCX");
  if (local)
    win
      .fetch("/local/capabilities", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        localPairs = new Set(data.pairs);
        $("cv-local-info").textContent = "Motor local activo · LibreOffice / OCR · sin nube.";
        refresh();
      })
      .catch(() => {
        $("cv-local-info").textContent = "Motor local no disponible.";
      });
}
