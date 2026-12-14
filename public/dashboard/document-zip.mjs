// Minimal ZIP (stored entries) and editable text-only DOCX writer.
const enc = new TextEncoder();
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let k = 0; k < 8; k++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i >>> 0;
});
// Calcula el CRC-32 requerido por el formato ZIP; no es una firma criptográfica.
export function crc32(bytes) {
  let n = 0xffffffff;
  for (const b of bytes) n = (n >>> 8) ^ table[(n ^ b) & 255];
  return (n ^ 0xffffffff) >>> 0;
}
// Construye registros ZIP sin compresión y limita cantidad y tamaño de entradas.
export function zipFiles(entries, mime = "application/zip") {
  const parts = [],
    central = [];
  let pos = 0,
    cdSize = 0;
  if (entries.length > 200) throw Error("Demasiados archivos.");
  for (const [name, value] of entries) {
    const key = enc.encode(name),
      data = typeof value === "string" ? enc.encode(value) : value;
    if (key.length > 255 || pos + data.length > 48_000_000)
      throw Error("El resultado supera el límite de tamaño.");
    const crc = crc32(data),
      local = new Uint8Array(30 + key.length),
      l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x800, true);
    l.setUint16(12, 33, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, data.length, true);
    l.setUint32(22, data.length, true);
    l.setUint16(26, key.length, true);
    local.set(key, 30);
    const c = new Uint8Array(46 + key.length),
      v = new DataView(c.buffer);
    v.setUint32(0, 0x02014b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 20, true);
    v.setUint16(8, 0x800, true);
    v.setUint16(14, 33, true);
    v.setUint32(16, crc, true);
    v.setUint32(20, data.length, true);
    v.setUint32(24, data.length, true);
    v.setUint16(28, key.length, true);
    v.setUint32(42, pos, true);
    c.set(key, 46);
    parts.push(local, data);
    central.push(c);
    pos += local.length + data.length;
    cdSize += c.length;
  }
  const end = new Uint8Array(22),
    e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, entries.length, true);
  e.setUint16(10, entries.length, true);
  e.setUint32(12, cdSize, true);
  e.setUint32(16, pos, true);
  return new Blob([...parts, ...central, end], { type: mime });
}
const xml = (s) =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
// Genera un documento Word editable de texto y escapa caracteres XML.
export function textDocx(pages) {
  const body = pages
    .map(
      (page, i) =>
        (i ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : "") +
        page
          .split("\n")
          .map((line) => '<w:p><w:r><w:t xml:space="preserve">' + xml(line) + "</w:t></w:r></w:p>")
          .join("")
    )
    .join("");
  return zipFiles(
    [
      [
        "[Content_Types].xml",
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ],
      [
        "_rels/.rels",
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ],
      [
        "word/document.xml",
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
          body +
          '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>',
      ],
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

// Raster pages preserve rendered appearance, not editable text.
// Conserva las páginas como imágenes; el contenido no es editable como texto.
export function visualDocx(pages) {
  if (!pages.length || pages.length > 50) throw Error("Número de páginas no válido.");
  const files = [],
    rels = [],
    content = [];
  const relns = "http://schemas.openxmlformats.org/package/2006/relationships";
  const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const sect = (w, h) =>
    '<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="' +
    w +
    '" w:h="' +
    h +
    '"' +
    (w > h ? ' w:orient="landscape"' : "") +
    '/><w:pgMar w:top="240" w:right="240" w:bottom="240" w:left="240" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i],
      n = i + 1;
    if (!Number.isFinite(p.width) || !Number.isFinite(p.height) || p.width <= 0 || p.height <= 0)
      throw Error("Tamaño de página inválido.");
    const factor = Math.min(1, 1584 / Math.max(p.width, p.height)),
      w = Math.max(720, Math.round(p.width * factor * 20)),
      h = Math.max(960, Math.round(p.height * factor * 20));
    // Reserve page margins and room for the paragraph/section mark; exact line height clips inline images in Word.
    const ratio = Math.min(
        ((w - 480) * 635) / (p.width * 12700),
        ((h - 720) * 635) / (p.height * 12700)
      ),
      cx = Math.round(p.width * 12700 * ratio),
      cy = Math.round(p.height * 12700 * ratio);
    files.push(["word/media/page" + n + ".png", p.bytes]);
    rels.push(
      '<Relationship Id="rId' +
        n +
        '" Type="' +
        office +
        '/image" Target="media/page' +
        n +
        '.png"/>'
    );
    content.push(
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' +
        cx +
        '" cy="' +
        cy +
        '"/><wp:docPr id="' +
        n +
        '" name="Página ' +
        n +
        '"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' +
        n +
        '" name="Página ' +
        n +
        '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId' +
        n +
        '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
        cx +
        '" cy="' +
        cy +
        '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
    );
    if (i < pages.length - 1)
      content.push(
        '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>' +
          sect(w, h) +
          "</w:pPr></w:p>"
      );
    else content.push(sect(w, h));
  }
  return zipFiles(
    [
      [
        "[Content_Types].xml",
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ],
      [
        "_rels/.rels",
        '<Relationships xmlns="' +
          relns +
          '"><Relationship Id="rId1" Type="' +
          office +
          '/officeDocument" Target="word/document.xml"/></Relationships>',
      ],
      [
        "word/_rels/document.xml.rels",
        '<Relationships xmlns="' + relns + '">' + rels.join("") + "</Relationships>",
      ],
      [
        "word/document.xml",
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="' +
          office +
          '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>' +
          content.join("") +
          "</w:body></w:document>",
      ],
      ...files,
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}
