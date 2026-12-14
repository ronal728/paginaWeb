// Browser-only conversion engine. No network, no external dependencies.
// Límites de archivo y píxeles para acotar el consumo de recursos.
export const MAX_BYTES = 20_000_000,
  MAX_PIXELS = 12_000_000;
// Clasificación de formatos mostrados por la interfaz.
export const categories = {
  all: [
    "PDF",
    "DOCX",
    "DOC",
    "ODT",
    "RTF",
    "TXT",
    "JPG",
    "PNG",
    "WEBP",
    "GIF",
    "BMP",
    "AVIF",
    "TIFF",
    "HEIC",
    "SVG",
    "ICO",
    "PPTX",
    "PPT",
    "ODP",
    "XLSX",
    "XLS",
    "ODS",
    "CSV",
  ],
  pdf: ["PDF"],
  docs: ["DOCX", "DOC", "ODT", "RTF", "TXT"],
  images: ["JPG", "PNG", "WEBP", "GIF", "BMP", "AVIF", "TIFF", "HEIC", "SVG", "ICO"],
  slides: ["PPTX", "PPT", "ODP"],
  sheets: ["XLSX", "XLS", "ODS", "CSV"],
};
// Formatos de salida ofrecidos; la disponibilidad efectiva se valida aparte.
export const outputs = {
  PDF: ["DOCX", "PPTX", "PNG", "JPG", "WEBP", "TXT"],
  DOCX: ["PDF", "ODT", "TXT", "RTF"],
  DOC: ["PDF", "DOCX", "ODT"],
  ODT: ["PDF", "DOCX", "TXT"],
  RTF: ["PDF", "DOCX", "TXT"],
  TXT: ["PDF", "DOCX"],
  PPTX: ["PDF", "ODP", "JPG", "PNG"],
  PPT: ["PDF", "PPTX"],
  ODP: ["PDF", "PPTX"],
  XLSX: ["PDF", "CSV", "ODS"],
  XLS: ["PDF", "XLSX"],
  ODS: ["PDF", "XLSX", "CSV"],
  CSV: ["XLSX", "PDF"],
  ...Object.fromEntries(
    categories.images.map((f) => [
      f,
      ["JPG", "PNG", "WEBP", "BMP", "PDF", "AVIF", "TIFF", "GIF", "ICO"].filter((t) => t !== f),
    ])
  ),
};
const raster = ["JPG", "PNG", "WEBP", "GIF", "BMP", "AVIF", "TIFF", "HEIC", "ICO"];
// Normaliza extensiones equivalentes antes de validar el archivo.
export function extension(name) {
  const s = String(name).split(".").pop().toUpperCase();
  return { JPEG: "JPG", TIF: "TIFF", HEIF: "HEIC" }[s] || s;
}
export function available(from, to) {
  return (
    (from === "PDF" && ["DOCX", "TXT", "PNG", "JPG", "WEBP"].includes(to)) ||
    (raster.includes(from) && ["JPG", "PNG", "WEBP", "BMP", "PDF"].includes(to) && from !== to)
  );
}
export function dimensionsOk(w, h) {
  return (
    Number.isSafeInteger(w) &&
    Number.isSafeInteger(h) &&
    w > 0 &&
    h > 0 &&
    w <= 8192 &&
    h <= 8192 &&
    w * h <= MAX_PIXELS
  );
}
// Comprueba extensión y tamaño antes de procesar datos.
export function validateFile(file, from) {
  if (!file) throw Error("Selecciona un archivo.");
  if (extension(file.name) !== from)
    throw Error("El archivo no coincide con el formato de origen.");
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_BYTES)
    throw Error("Selecciona un archivo de hasta 20 MB.");
}
// Recognize only expected raster signatures, never decode SVG or HTML as images.
export function signature(bytes, format) {
  const b = bytes,
    str = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  if (format === "PDF") return str(0, 5) === "%PDF-";
  if (format === "JPG") return b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (format === "PNG")
    return (
      b[0] === 137 &&
      str(1, 3) === "PNG" &&
      b[4] === 13 &&
      b[5] === 10 &&
      b[6] === 26 &&
      b[7] === 10
    );
  if (format === "WEBP") return str(0, 4) === "RIFF" && str(8, 4) === "WEBP";
  if (format === "GIF") return ["GIF87a", "GIF89a"].includes(str(0, 6));
  if (format === "BMP") return str(0, 2) === "BM";
  if (format === "TIFF")
    return (
      (str(0, 2) === "II" && b[2] === 42 && b[3] === 0) ||
      (str(0, 2) === "MM" && b[2] === 0 && b[3] === 42)
    );
  if (format === "ICO") return b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0;
  if (["AVIF", "HEIC"].includes(format))
    return (
      str(4, 4) === "ftyp" &&
      (format === "AVIF"
        ? ["avif", "avis"]
        : ["heic", "heix", "hevc", "hevx", "mif1", "msf1"]
      ).some((brand) => str(8, Math.min(24, b.length - 8)).includes(brand))
    );
  return false;
}
// Construye un BMP de 24 bits, con filas alineadas y transparencia sobre fondo blanco.
export function bmpBytes(rgba, width, height) {
  if (!dimensionsOk(width, height) || rgba.length !== width * height * 4)
    throw Error("Dimensiones no válidas.");
  const stride = Math.ceil((width * 3) / 4) * 4,
    data = new Uint8Array(54 + stride * height),
    v = new DataView(data.buffer);
  data[0] = 66;
  data[1] = 77;
  v.setUint32(2, data.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, stride * height, true);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4,
        d = 54 + (height - 1 - y) * stride + x * 3,
        a = rgba[p + 3] / 255;
      data[d] = Math.round(rgba[p + 2] * a + 255 * (1 - a));
      data[d + 1] = Math.round(rgba[p + 1] * a + 255 * (1 - a));
      data[d + 2] = Math.round(rgba[p] * a + 255 * (1 - a));
    }
  return data;
}
// Single-page, RGB JPEG-backed PDF. Offsets count actual bytes.
export function imagePdf(jpeg, width, height) {
  if (!dimensionsOk(width, height) || !signature(jpeg, "JPG"))
    throw Error("Imagen JPEG no válida.");
  const enc = new TextEncoder(),
    chunks = [],
    offsets = [0];
  let length = 0;
  function push(value) {
    const b = typeof value === "string" ? enc.encode(value) : value;
    chunks.push(b);
    length += b.length;
  }
  function obj(n, body) {
    offsets[n] = length;
    push(n + " 0 obj\n");
    push(body);
    push("\nendobj\n");
  }
  const scale = Math.min(595 / width, 842 / height),
    w = (width * scale).toFixed(3),
    h = (height * scale).toFixed(3);
  push("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(
    3,
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
      w +
      " " +
      h +
      "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"
  );
  offsets[4] = length;
  push(
    "4 0 obj\n<< /Type /XObject /Subtype /Image /Width " +
      width +
      " /Height " +
      height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
      jpeg.length +
      " >>\nstream\n"
  );
  push(jpeg);
  push("\nendstream\nendobj\n");
  const stream = "q\n" + w + " 0 0 " + h + " 0 0 cm\n/Im0 Do\nQ\n";
  obj(5, "<< /Length " + enc.encode(stream).length + " >>\nstream\n" + stream + "endstream");
  const xref = length;
  push("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) push(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  push("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  return new Blob(chunks, { type: "application/pdf" });
}
