// Editable PDF reconstruction, using PDF.js coordinates and native OOXML.
// Heuristics for left-to-right, predominantly horizontal documents.
import { zipFiles } from "./document-zip.mjs";
const esc = (s) =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  P = "http://schemas.openxmlformats.org/package/2006/relationships";
const tw = (n) => Math.max(0, Math.round(n * 20));
const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
const point = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
// Obtiene la geometría del contenido textual a partir de las coordenadas PDF.
export function textGeometry(content, viewport) {
  const out = [];
  for (const it of content.items) {
    if (typeof it.str !== "string" || !it.str.trim() || !it.transform) continue;
    const m = mul(viewport.transform, it.transform),
      size = Math.hypot(m[2], m[3]);
    if (!Number.isFinite(size) || size < 1 || size > 150) continue;
    const style = content.styles[it.fontName] || {},
      family = style.fontFamily || "Arial",
      label = it.fontName + " " + family;
    out.push({
      text: it.str,
      x: m[4],
      y: m[5],
      w: Math.max(0, it.width * viewport.scale),
      size,
      fontName: it.fontName,
      font:
        /serif/i.test(family) && !/sans/i.test(family)
          ? "Times New Roman"
          : /mono/i.test(family)
            ? "Courier New"
            : "Arial",
      bold: /bold|black|heavy/i.test(label),
      italic: /italic|oblique/i.test(label),
    });
  }
  if (out.length > 30000) throw Error("Página demasiado compleja para reconstrucción editable.");
  return out;
}
// Agrupa elementos de texto en líneas para reconstruir su disposición.
export function groupLines(items) {
  const rows = [];
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let row = rows.at(-1);
    if (!row || Math.abs(item.y - row.y) > Math.max(1.5, Math.min(item.size, row.size) * 0.25)) {
      row = { y: item.y, size: item.size, items: [] };
      rows.push(row);
    }
    row.items.push(item);
    row.size = Math.max(row.size, item.size);
  }
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    r.x = r.items[0].x;
    r.right = Math.max(...r.items.map((t) => t.x + t.w));
  }
  return rows;
}
// Find rectangular ruled tables from repeated horizontal rules and matching vertical borders.
// Only strong grid candidates are accepted, otherwise text stays in editable paragraphs.
// Detecta posibles cuadrículas para reconstruir tablas; usa heurísticas.
export function detectGrids(data, width, height, scale) {
  // Include antialiased gray rules, but not very pale background shading.
  const dark = (x, y) => {
    const i = (y * width + x) * 4;
    return Math.max(data[i], data[i + 1], data[i + 2]) < 225 && data[i + 3] > 100;
  };
  const lines = [],
    minimum = Math.max(30, Math.round(width * 0.16)),
    tolerance = Math.max(3, Math.ceil(scale * 3));
  for (let y = 0; y < height; y++) {
    let start = -1,
      last = -1,
      hits = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && dark(x, y)) {
        if (start < 0) {
          start = x;
          hits = 0;
        }
        last = x;
        hits++;
      }
      if (start >= 0 && (x === width || x - last > tolerance)) {
        if (last - start >= minimum && hits / (last - start + 1) > 0.92) {
          const prev = lines.findLast(
            (l) =>
              y - l.y <= Math.max(2, Math.ceil(scale * 1.5)) &&
              Math.abs(l.a - start) <= tolerance &&
              Math.abs(l.b - last) <= tolerance
          );
          if (!prev) lines.push({ y, a: start, b: last });
        }
        start = -1;
        last = -1;
        hits = 0;
      }
    }
  }
  const groups = [];
  for (const l of lines) {
    let g = groups.find(
      (a) => Math.abs(a[0].a - l.a) <= tolerance * 2 && Math.abs(a[0].b - l.b) <= tolerance * 2
    );
    if (!g) {
      g = [];
      groups.push(g);
    }
    g.push(l);
  }
  const grids = [];
  const vertical = (x, top, bottom) => {
    let hits = 0;
    for (let y = top; y <= bottom; y++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx >= 0 && x + dx < width && dark(x + dx, y)) {
          hits++;
          break;
        }
      }
    }
    return hits / (bottom - top + 1);
  };
  for (const g of groups) {
    g.sort((a, b) => a.y - b.y);
    let band = [];
    const flush = () => {
      if (band.length >= 3 && band.length <= 60) {
        const top = band[0].y,
          bottom = band.at(-1).y,
          left = band[0].a,
          right = band[0].b,
          cols = [];
        for (
          let x = Math.max(0, left - tolerance);
          x <= Math.min(width - 1, right + tolerance);
          x++
        ) {
          if (
            vertical(x, top, bottom) > 0.78 &&
            (!cols.length || x - cols.at(-1) > Math.max(4, scale * 3))
          )
            cols.push(x);
        }
        if (
          cols.length >= 3 &&
          cols.length <= 12 &&
          Math.abs(cols[0] - left) <= tolerance * 2 &&
          Math.abs(cols.at(-1) - right) <= tolerance * 2
        )
          grids.push({ xs: cols.map((x) => x / scale), ys: band.map((l) => l.y / scale) });
      }
      band = [];
    };
    for (const l of g) {
      const prev = band.at(-1);
      if (prev) {
        if (l.y - prev.y < Math.max(4, scale * 3)) continue;
        // A break in either outer border separates two tables of equal width.
        if (vertical(prev.a, prev.y, l.y) < 0.65 || vertical(prev.b, prev.y, l.y) < 0.65) flush();
      }
      band.push(l);
    }
    flush();
  }
  return grids.filter(
    (g, i) =>
      !grids
        .slice(0, i)
        .some(
          (a) =>
            g.xs[0] < a.xs.at(-1) &&
            g.xs.at(-1) > a.xs[0] &&
            g.ys[0] < a.ys.at(-1) &&
            g.ys.at(-1) > a.ys[0]
        )
  );
}
// Detect colored table rows without vertical rules and preserve complex vector drawings.
// Identifica regiones sombreadas como señales del diseño original.
export function shadedRegions(data, width, height, scale, items) {
  const pale = new Uint8Array(width * height),
    bands = [];
  for (let i = 0; i < pale.length; i++) {
    const r = data[4 * i],
      g = data[4 * i + 1],
      b = data[4 * i + 2],
      lo = Math.min(r, g, b);
    pale[i] = lo >= 150 && lo < 248 && Math.max(r, g, b) - lo >= 5 ? 1 : 0;
  }
  for (let y = 0; y < height; y++) {
    let a = -1,
      b = -1,
      count = 0;
    const colors = new Map();
    for (let x = 0; x < width; x++) {
      const j = y * width + x;
      if (!pale[j]) continue;
      if (a < 0) a = x;
      b = x;
      count++;
      const c = (data[j * 4] << 16) | (data[j * 4 + 1] << 8) | data[j * 4 + 2];
      colors.set(c, (colors.get(c) || 0) + 1);
    }
    if (count < width * 0.5 || b - a < width * 0.55) continue;
    let white = 0,
      broken = false;
    for (let x = a; x <= b; x++) {
      const j = (y * width + x) * 4;
      if (Math.min(data[j], data[j + 1], data[j + 2]) >= 249) {
        if (++white > 5 * scale) {
          broken = true;
          break;
        }
      } else white = 0;
    }
    if (broken) continue;
    let color = 0,
      maximum = 0;
    for (const [c, n] of colors)
      if (n > maximum) {
        color = c;
        maximum = n;
      }
    if (maximum < width * 0.4) continue;
    const last = bands.at(-1);
    if (last && y - last.end <= 3 && last.color === color) {
      last.end = y;
      last.a = Math.min(last.a, a);
      last.b = Math.max(last.b, b);
    } else bands.push({ start: y, end: y, a, b, color });
  }
  const groups = [];
  for (const b of bands.filter((b) => b.end - b.start >= 6 * scale)) {
    const g = groups.at(-1),
      first = g?.[0],
      last = g?.at(-1);
    if (
      g &&
      b.start - last.end < 6 * scale &&
      Math.abs(first.a - b.a) < 8 * scale &&
      Math.abs(first.b - b.b) < 8 * scale
    )
      g.push(b);
    else groups.push([b]);
  }
  const grids = [];
  for (const g of groups.filter((g) => g.length >= 3 && g.length <= 60)) {
    const left = g[0].a / scale,
      right = (g[0].b + 1) / scale,
      top = g[0].start / scale,
      bottom = (g.at(-1).end + 1) / scale;
    const head = groupLines(
      items.filter(
        (t) =>
          t.y - t.size * 0.35 >= top &&
          t.y - t.size * 0.35 < g[1].start / scale &&
          t.x >= left - 2 &&
          t.x < right
      )
    );
    if (!head.length) continue;
    const parts = head[0].items,
      starts = [];
    let end = null;
    for (const t of parts) {
      if (end === null || t.x - end > Math.max(12, t.size * 1.05)) starts.push(t.x);
      end = t.x + t.w;
    }
    if (starts.length < 2 || starts.length > 8) continue;
    const padding = Math.max(2, Math.min(12, starts[0] - left));
    const xs = [left, ...starts.slice(1).map((x) => x - padding), right],
      ys = [top, ...g.slice(1).map((b, i) => (b.start + g[i].end + 1) / (2 * scale)), bottom];
    if (xs.some((x, i) => i && x - xs[i - 1] < 15)) continue;
    grids.push({
      xs,
      ys,
      colors: g.map((b) => b.color.toString(16).padStart(6, "0")),
      shaded: true,
    });
    for (let y = g[0].start; y <= g.at(-1).end; y++) pale.fill(0, y * width, (y + 1) * width);
  }
  const groupsY = [];
  for (let y = 0; y < height; y++) {
    let n = 0;
    for (let x = 0; x < width; x++) n += pale[y * width + x];
    if (n <= width * 0.08) continue;
    const g = groupsY.at(-1);
    if (g && y - g.end < 32 * scale) g.end = y;
    else groupsY.push({ start: y, end: y });
  }
  const figures = [];
  for (const g of groupsY) {
    if (g.end - g.start < 35 * scale) continue;
    let a = width,
      b = 0;
    for (let y = g.start; y <= g.end; y++)
      for (let x = 0; x < width; x++)
        if (pale[y * width + x]) {
          a = Math.min(a, x);
          b = Math.max(b, x);
        }
    if (b - a < width * 0.25) continue;
    let left = a / scale,
      right = (b + 1) / scale,
      top = g.start / scale,
      bottom = (g.end + 1) / scale;
    // Include labels at the same vertical positions, including labels beside a chart.
    const labels = items.filter((t) => t.y - t.size * 0.35 >= top && t.y - t.size * 0.35 <= bottom);
    if (labels.length < 3) continue;
    for (const t of labels) {
      left = Math.min(left, t.x);
      right = Math.max(right, t.x + t.w);
      top = Math.min(top, t.y - t.size);
      bottom = Math.max(bottom, t.y + 2);
    }
    left = Math.max(0, left - 2);
    right = Math.min(width / scale, right + 2);
    top = Math.max(0, top - 2);
    bottom = Math.min(height / scale, bottom + 2);
    if (
      grids.some((a) => top < a.ys.at(-1) && bottom > a.ys[0]) ||
      (right - left) * (bottom - top) > ((width * height) / (scale * scale)) * 0.76
    )
      continue;
    figures.push({ x: left, y: top, w: right - left, h: bottom - top });
  }
  return { grids, figures };
}
// Conservative fallback for captioned tables whose thin/absent borders defeat raster detection.
export function captionedTables(items, pageWidth) {
  const rows = groupLines(items),
    result = [];
  const text = (r) =>
    r.items
      .map((t) => t.text)
      .join(" ")
      .trim();
  const isCaption = (r) => /^(?:Cuadro|Tabla|Table)\s+\d+(?:[.:]|\s)/i.test(text(r));
  const segments = (r) => {
    const groups = [];
    let end = -Infinity;
    for (const t of r.items) {
      if (!groups.length || t.x - end > Math.max(9, t.size * 0.9)) groups.push([]);
      groups.at(-1).push(t);
      end = t.x + t.w;
    }
    return groups;
  };
  for (let ci = 0; ci < rows.length; ci++) {
    const cap = rows[ci];
    if (!isCaption(cap)) continue;
    let best = null;
    // Search just above the caption, not through unrelated sections or another caption.
    for (let hi = ci - 2; hi >= Math.max(0, ci - 32); hi--) {
      const h = rows[hi];
      if (isCaption(h) || cap.y - h.y > pageWidth * 0.56) break;
      const hs = segments(h);
      if (hs.length < 2 || hs.length > 6) continue;
      if (hs.some((a) => a.map((t) => t.text).join(" ").length > 90)) continue;
      const starts = hs.map((a) => a[0].x);
      if (starts.some((x, i) => i && x - starts[i - 1] < pageWidth * 0.075)) continue;
      const data = rows.slice(hi + 1, ci);
      if (
        data.length < 2 ||
        data.some((r, i) => i && r.y - data[i - 1].y > Math.max(28, r.size * 2.9))
      )
        continue;
      if (cap.y - data.at(-1).y > Math.max(38, cap.size * 4)) continue;
      const cellFor = (t) => {
        let k = 0;
        for (let j = 1; j < starts.length; j++) if (t.x >= starts[j] - 5) k = j;
        return k;
      };
      let multi = 0,
        first = 0,
        bad = 0,
        filled = new Set();
      for (const r of data) {
        const cs = new Set(r.items.map(cellFor));
        if (cs.size >= 2) multi++;
        if (cs.has(0)) first++;
        for (const t of r.items) {
          const k = cellFor(t);
          filled.add(k);
          if (k < starts.length - 1 && t.x + t.w > starts[k + 1] + 5) bad++;
        }
      }
      if (multi < 2 || first < 2 || filled.size !== starts.length || bad > 0) continue;
      // A header must begin near the first column and subsequent data must repeat its grid.
      const repeat = starts
        .slice(1)
        .every((x) => data.filter((r) => r.items.some((t) => Math.abs(t.x - x) < 9)).length >= 2);
      if (!repeat) continue;
      const score = multi * 3 + data.length + starts.length * 2;
      if (!best || score > best.score) best = { score, h, hs, starts, data, cellFor };
    }
    if (!best) continue;
    const { h, hs, starts, data, cellFor } = best;
    const cells = [hs.map((a) => a)],
      matched = [...h.items];
    let active = null,
      last = null;
    for (const r of data) {
      const line = Array.from({ length: starts.length }, () => []);
      for (const t of r.items) {
        line[cellFor(t)].push(t);
        matched.push(t);
      }
      const first = line[0].length > 0,
        others = line.slice(1).some((c) => c.length);
      const prevOthers = active?.slice(1).some((c) => c.length);
      const gap = last ? r.y - last.y : Infinity;
      const newRow =
        !active || (first && prevOthers && (!others || gap > Math.max(4, r.size * 0.95)));
      if (newRow) {
        active = Array.from({ length: starts.length }, () => []);
        cells.push(active);
      }
      for (let j = 0; j < line.length; j++) active[j].push(...line[j]);
      last = r;
    }
    if (cells.length < 3) continue;
    // Reject overlapping candidates and leave all text intact if a grid is uncertain.
    if (result.some((t) => matched.some((x) => t.matched.includes(x)))) continue;
    const left = Math.max(0, starts[0] - 4),
      right = Math.min(
        pageWidth - 4,
        Math.max(starts.at(-1) + 24, ...matched.map((t) => t.x + t.w)) + 4
      );
    const edges = [left, ...starts.slice(1).map((x) => x - 4), right];
    result.push({
      type: "table",
      x: left,
      y: h.y - h.size,
      bottom: data.at(-1).y + 2,
      widths: edges.slice(1).map((x, i) => x - edges[i]),
      cells: cells.map((row) => row.map(groupLines)),
      matched,
    });
  }
  return result;
}
// Definition lists with a narrow label column and wide multiline description.
// Preserve geometry in a native borderless table, without relying on specific words.
export function definitionBlocks(items, pageWidth) {
  const rows = groupLines(items),
    candidates = [];
  const shortLabel = (a) => {
    const str = a
      .map((t) => t.text)
      .join(" ")
      .trim();
    return (
      str.length >= 2 &&
      str.length <= 65 &&
      !/^(?:\d|[•●▪]|\[|(?:Fig(?:ura)?\.?|Cuadro|Tabla)\s+\d)/i.test(str) &&
      !/[.!?;]$/.test(str) &&
      str.split(/\s+/).length <= 8
    );
  };
  for (let i = 0; i < rows.length - 2; i++) {
    const r = rows[i],
      next = rows[i + 1];
    if (next.y - r.y > Math.max(26, r.size * 2.4)) continue;
    const x = next.x,
      left = r.x;
    if (x - left < pageWidth * 0.075 || x - left > pageWidth * 0.35 || left > pageWidth * 0.24)
      continue;
    const tolerance = Math.max(7, r.size * 0.65);
    let label = r.items.filter((t) => t.x < x - tolerance),
      first = r.items.filter((t) => t.x >= x - tolerance);
    // A standalone label may slightly exceed the nominal start of the next column.
    if (shortLabel(r.items) && r.right <= x + Math.max(8, r.size * 0.85)) {
      label = r.items;
      first = [];
    }
    if (!label.length || !shortLabel(label)) continue;
    if (first.length) {
      if (
        Math.abs(first[0].x - x) > Math.max(13, r.size * 1.2) ||
        first[0].x - Math.max(...label.map((t) => t.x + t.w)) < 2
      )
        continue;
    } else if (label.some((t) => t.x + t.w > x + Math.max(8, r.size * 0.85))) continue;
    const description = [...first],
      matched = [...r.items];
    let j = i + 1,
      last = r;
    for (; j < rows.length; j++) {
      const q = rows[j],
        offset = q.x - x;
      // The description may begin a new paragraph with a first-line indent.
      if (
        q.y - last.y > Math.max(32, last.size * 2.8) ||
        offset < -tolerance ||
        offset > Math.max(34, q.size * 3.1) ||
        Math.abs(q.size - r.size) > Math.max(1.8, r.size * 0.2)
      )
        break;
      if (q.items.some((t) => t.x < x - tolerance) || q.right > pageWidth + 2) break;
      description.push(...q.items);
      matched.push(...q.items);
      last = q;
    }
    const desc = groupLines(description);
    if (desc.length < 3 || desc.filter((q) => q.right - q.x > pageWidth * 0.36).length < 2)
      continue;
    // At least two lines must actually return to the inferred base column.
    if (desc.filter((q) => Math.abs(q.x - x) <= tolerance).length < 2) continue;
    const right = Math.min(pageWidth, Math.max(...desc.map((q) => q.right)) + 3);
    candidates.push({
      i,
      j,
      label,
      desc,
      matched,
      left,
      x,
      right,
      y: r.y - r.size,
      bottom: last.y + 2,
    });
    i = j - 1;
  }
  const clusters = [];
  for (const c of candidates) {
    const g = clusters.at(-1),
      p = g?.at(-1);
    if (
      p &&
      c.i === p.j &&
      Math.abs(c.x - p.x) <= 16 &&
      Math.abs(c.left - p.left) <= 12 &&
      c.y - p.bottom < 36
    )
      g.push(c);
    else clusters.push([c]);
  }
  return clusters
    .filter((g) => g.length >= 2 || (g[0].i <= 2 && g[0].desc.length >= 5))
    .map((g) => {
      const left = Math.max(0, Math.min(...g.map((c) => c.left)) - 2),
        x = Math.min(...g.map((c) => c.x)) - 2,
        right = Math.max(...g.map((c) => c.right));
      return {
        type: "table",
        definition: true,
        x: left,
        y: g[0].y,
        bottom: g.at(-1).bottom,
        widths: [x - left, right - x],
        cells: g.map((c) => [groupLines(c.label), c.desc]),
        matched: g.flatMap((c) => c.matched),
      };
    });
}
function imageBoxes(ops, OPS, viewport) {
  let m = viewport.transform,
    stack = [],
    boxes = [];
  const imageOps = new Set(
    [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintJpegXObject].filter(
      Number.isInteger
    )
  );
  for (let i = 0; i < ops.fnArray.length; i++) {
    const op = ops.fnArray[i],
      args = ops.argsArray[i] || [];
    if (op === OPS.save) stack.push(m);
    else if (op === OPS.restore) m = stack.pop() || viewport.transform;
    else if (op === OPS.transform) m = mul(m, args);
    else if (op === OPS.paintFormXObjectBegin) {
      stack.push(m);
      if (args[0]) m = mul(m, args[0]);
    } else if (op === OPS.paintFormXObjectEnd) m = stack.pop() || viewport.transform;
    else if (imageOps.has(op)) {
      const p = [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ].map(([x, y]) => point(m, x, y));
      const x = Math.max(0, Math.min(...p.map((a) => a[0]))),
        y = Math.max(0, Math.min(...p.map((a) => a[1]))),
        right = Math.min(viewport.width, Math.max(...p.map((a) => a[0]))),
        bottom = Math.min(viewport.height, Math.max(...p.map((a) => a[1])));
      if (
        right - x >= 12 &&
        bottom - y >= 12 &&
        (right - x) * (bottom - y) < viewport.width * viewport.height * 0.82
      )
        boxes.push({ x, y, w: right - x, h: bottom - y });
    }
  }
  return boxes
    .filter(
      (b, i) =>
        !boxes
          .slice(0, i)
          .some(
            (a) =>
              Math.abs(a.x - b.x) +
                Math.abs(a.y - b.y) +
                Math.abs(a.w - b.w) +
                Math.abs(a.h - b.h) <
              5
          )
    )
    .slice(0, 35);
}
// Reconstruye los bloques de una página a partir del contenido y las operaciones de dibujo.
export async function reconstructPage(page, pdfjs, doc) {
  const vp = page.getViewport({ scale: 1 }),
    text = await page.getTextContent({ includeMarkedContent: false });
  const items = textGeometry(text, vp);
  if (!items.length)
    throw Error(
      "Una página no contiene texto seleccionable. Usa OCR o el modo visual; no se perderá silenciosamente."
    );
  const scale = Math.min(
    1.6,
    2200 / Math.max(vp.width, vp.height),
    Math.sqrt(3_500_000 / (vp.width * vp.height))
  );
  const canvas = doc.createElement("canvas"),
    v = page.getViewport({ scale });
  canvas.width = Math.ceil(v.width);
  canvas.height = Math.ceil(v.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("No se pudo reconstruir la página.");
  try {
    await page.render({
      canvasContext: ctx,
      canvas,
      viewport: v,
      annotationMode: pdfjs.AnnotationMode.DISABLE,
      background: "#ffffff",
    }).promise;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    // Sample darkest glyph pixels rather than antialiasing around the letters.
    for (const t of items) {
      try {
        const font = page.commonObjs.get(t.fontName);
        const name = String(font?.name || "") + " " + String(font?.loadedName || "");
        t.bold = t.bold || !!font?.bold || /bold|black|heavy|semibold|demi/i.test(name);
        t.italic = t.italic || !!font?.italic || /italic|oblique/i.test(name);
      } catch {
        /* Font metadata is optional. */
      }
      const sample = [],
        x0 = Math.max(0, Math.floor(t.x * scale)),
        x1 = Math.min(canvas.width, Math.ceil((t.x + t.w) * scale)),
        y0 = Math.max(0, Math.floor((t.y - t.size) * scale)),
        y1 = Math.min(canvas.height, Math.ceil(t.y * scale));
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * canvas.width + x) * 4,
            r = pixels[i],
            g = pixels[i + 1],
            b = pixels[i + 2];
          if (Math.min(r, g, b) < 185)
            sample.push({ r, g, b, l: 0.2126 * r + 0.7152 * g + 0.0722 * b });
        }
      sample.sort((a, b) => a.l - b.l);
      const core = sample.slice(0, Math.max(1, Math.ceil(sample.length * 0.18)));
      if (!core.length) {
        t.color = "000000";
        continue;
      }
      const chroma = core.filter((c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 45);
      // Neutral text is black for reliable contrast; preserve chromatic accents.
      if (chroma.length < core.length * 0.55) {
        t.color = "000000";
        continue;
      }
      const rgb = ["r", "g", "b"].map((k) =>
        Math.round(chroma.reduce((n, c) => n + c[k], 0) / chroma.length)
      );
      t.color = rgb.map((n) => n.toString(16).padStart(2, "0")).join("");
    }
    const shaded = shadedRegions(pixels, canvas.width, canvas.height, scale, items),
      used = new Set(),
      blocks = [];
    const grids = [
      ...shaded.grids,
      ...detectGrids(pixels, canvas.width, canvas.height, scale).filter(
        (g) => !shaded.grids.some((a) => g.ys[0] < a.ys.at(-1) && g.ys.at(-1) > a.ys[0])
      ),
    ];
    for (const g of grids) {
      const cells = Array.from({ length: g.ys.length - 1 }, () =>
        Array.from({ length: g.xs.length - 1 }, () => [])
      );
      let n = 0;
      const matched = [];
      for (const t of items) {
        if (used.has(t)) continue;
        const x = t.x + Math.min(t.w / 2, 2),
          y = t.y - t.size * 0.35;
        const c = g.xs.findIndex((v, i) => i < g.xs.length - 1 && x >= v - 1 && x < g.xs[i + 1]),
          r = g.ys.findIndex((v, i) => i < g.ys.length - 1 && y >= v && y < g.ys[i + 1]);
        if (r >= 0 && c >= 0) {
          cells[r][c].push(t);
          matched.push(t);
          n++;
        }
      }
      if (n < 4 || cells.filter((row) => row.some((c) => c.length)).length < 2) continue;
      for (const t of matched) used.add(t);
      blocks.push({
        type: "table",
        x: g.xs[0],
        y: g.ys[0],
        bottom: g.ys.at(-1),
        widths: g.xs.slice(1).map((x, i) => x - g.xs[i]),
        cells: cells.map((row) => row.map(groupLines)),
        colors: g.colors,
        shaded: g.shaded,
      });
    }
    const ops = await page.getOperatorList();
    for (const b of [
      ...shaded.figures.map((b) => ({ ...b, vector: true })),
      ...imageBoxes(ops, pdfjs.OPS, vp),
    ]) {
      // Don't duplicate selectable text by rasterizing a region that contains it.
      if (
        !b.vector &&
        items.some(
          (t) => t.x < b.x + b.w && t.x + t.w > b.x && t.y > b.y && t.y - t.size < b.y + b.h
        )
      )
        continue;
      if (b.vector)
        for (const t of items)
          if (
            t.x >= b.x - 2 &&
            t.x + t.w <= b.x + b.w + 2 &&
            t.y - t.size * 0.35 >= b.y &&
            t.y - t.size * 0.35 <= b.y + b.h
          )
            used.add(t);
      const crop = doc.createElement("canvas");
      crop.width = Math.max(1, Math.floor(b.w * scale));
      crop.height = Math.max(1, Math.floor(b.h * scale));
      try {
        crop
          .getContext("2d")
          .drawImage(
            canvas,
            b.x * scale,
            b.y * scale,
            b.w * scale,
            b.h * scale,
            0,
            0,
            crop.width,
            crop.height
          );
        const blob = await new Promise((resolve, reject) =>
          crop.toBlob((x) => (x ? resolve(x) : reject(Error("Imagen no disponible"))), "image/png")
        );
        blocks.push({
          type: "image",
          ...b,
          bottom: b.y + b.h,
          bytes: new Uint8Array(await blob.arrayBuffer()),
        });
      } finally {
        crop.width = 0;
        crop.height = 0;
      }
    }
    for (const table of captionedTables(
      items.filter((t) => !used.has(t)),
      vp.width
    )) {
      const { matched, ...block } = table;
      if (blocks.some((b) => b.type === "table" && block.y < b.bottom && block.bottom > b.y))
        continue;
      for (const t of matched) used.add(t);
      blocks.push(block);
    }
    for (const table of definitionBlocks(
      items.filter((t) => !used.has(t)),
      vp.width
    )) {
      const { matched, ...block } = table;
      if (
        blocks.some(
          (b) =>
            (b.type === "table" || b.type === "image") &&
            block.y < b.bottom &&
            block.bottom > b.y &&
            block.x < b.x + (b.w || b.widths?.reduce((a, c) => a + c, 0) || 0)
        )
      )
        continue;
      for (const t of matched) used.add(t);
      blocks.push(block);
    }
    const free = groupLines(items.filter((t) => !used.has(t)));
    const typical =
      free.map((r) => r.size).sort((a, b) => a - b)[Math.floor(free.length / 2)] || 11;
    for (const row of free) {
      const label = row.items.map((t) => t.text).join(" ");
      if (/^\s*\d+(?:\.\d+)*\s+\S/.test(label) && row.size >= typical * 1.08 && label.length < 110)
        for (const t of row.items) t.bold = true;
      blocks.push({ type: "line", ...row, y: row.y - row.size, bottom: row.y });
    }
    return {
      width: vp.width,
      height: vp.height,
      blocks: blocks.sort((a, b) => a.y - b.y || a.x - b.x),
      chars: items.reduce((n, t) => n + t.text.length, 0),
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
const run = (t) =>
  '<w:r><w:rPr><w:rFonts w:ascii="' +
  esc(t.font || "Arial") +
  '" w:hAnsi="' +
  esc(t.font || "Arial") +
  '"/><w:sz w:val="' +
  Math.max(2, Math.round(t.size * 2)) +
  '"/>' +
  (t.bold ? "<w:b/>" : "") +
  (t.italic ? "<w:i/>" : "") +
  '<w:color w:val="' +
  (/^[0-9a-f]{6}$/i.test(t.color) ? t.color : "000000") +
  '"/></w:rPr><w:t xml:space="preserve">' +
  esc(t.text) +
  "</w:t></w:r>";
const rowText = (r) =>
  r.items
    .map((t) => t.text)
    .join(" ")
    .trim();
const marker = (s) => /^(?:[•●▪◦‣–]\s*|\[\d{1,4}\]\s*)/.test(s);
const heading = (r) => r.items.every((t) => t.bold) && rowText(r).length < 120;
const caption = (r) => /^(?:Fig(?:ura)?\.?|Cuadro|Tabla|Figure)\s+\d/i.test(rowText(r));
function bounds(blocks, width) {
  const rows = blocks.filter(
    (b) => b.type === "line" && b.right - b.x > width * 0.56 && !marker(rowText(b)) && !heading(b)
  );
  if (!rows.length)
    return { left: Math.max(18, width * 0.075), right: width - Math.max(18, width * 0.075) };
  const xs = rows.map((r) => r.x).sort((a, b) => a - b),
    rs = rows.map((r) => r.right).sort((a, b) => a - b);
  return {
    left: Math.max(18, xs[Math.floor(xs.length * 0.2)]),
    right: Math.min(width - 18, rs[Math.floor((rs.length - 1) * 0.88)]),
  };
}
// Agrupa bloques de texto para formar párrafos editables.
export function groupParagraphs(blocks, width, limits = bounds(blocks, width)) {
  const out = [];
  let current = null;
  const flush = () => {
    if (current) {
      out.push(current);
      current = null;
    }
  };
  for (const b of blocks) {
    if (b.type !== "line") {
      flush();
      out.push(b);
      continue;
    }
    const t = rowText(b),
      span = b.right - b.x,
      center =
        Math.abs((b.x + b.right) / 2 - width / 2) < width * 0.045 &&
        span < (limits.right - limits.left) * 0.83 &&
        b.x > limits.left + 8 &&
        !marker(t);
    const special = heading(b) || caption(b) || center;
    const starts = marker(t);
    const last = current?.rows.at(-1);
    const gap = last ? b.bottom - last.bottom : 0;
    const sameSize = last && Math.abs(b.size - last.size) <= Math.max(1.1, last.size * 0.12);
    const typicalGap = last ? Math.max(last.size, b.size) : b.size;
    const continuous = last && gap > 0 && gap <= typicalGap * 1.45 && sameSize;
    const nearLeft = last && Math.abs(b.x - current.x) <= Math.max(4, b.size * 0.55);
    const hanging = current?.list && last && b.x >= current.x - 3 && b.x - current.x <= 36;
    const lineFull = last && last.right >= limits.right - Math.max(15, last.size * 1.5);
    // Lists and references use hanging indentation; short last lines end a paragraph.
    const continuation =
      continuous &&
      !starts &&
      !special &&
      !current.special &&
      (hanging || ((nearLeft || Math.abs(b.x - last.x) < 4) && lineFull));
    if (!continuation) {
      flush();
      current = {
        type: "paragraph",
        rows: [b],
        x: b.x,
        right: b.right,
        y: b.y,
        bottom: b.bottom,
        size: b.size,
        list: starts,
        special,
        align:
          center || caption(b)
            ? "center"
            : starts
              ? "both"
              : special
                ? "left"
                : span > (limits.right - limits.left) * 0.72
                  ? "both"
                  : "left",
        limits,
      };
    } else {
      current.rows.push(b);
      current.right = Math.max(current.right, b.right);
      current.bottom = b.bottom;
      if (current.rows.length > 1) current.align = "both";
    }
  }
  flush();
  return out;
}
function styledLine(row, compact = false) {
  const parts = [];
  let end = null;
  for (const t of row.items) {
    const gap = end === null ? 0 : t.x - end;
    end = t.x + t.w;
    const prev = parts.at(-1);
    if (prev && gap > t.size * 0.15 && !/\s$/.test(prev.text) && !/^\s/.test(t.text))
      parts.push({
        ...t,
        text: compact
          ? " "
          : " ".repeat(Math.min(8, Math.max(1, Math.round(gap / (t.size * 0.28))))),
      });
    parts.push({ ...t });
  }
  return parts;
}
// Only change discretionary hyphens at original line boundaries, never internal terms.
// Evalúa si un guion de final de línea corresponde a una palabra partida.
export function shouldJoinHyphen(left, right, known) {
  const a = left.match(/(?:^|[^\p{L}\p{N}_-])(\p{Ll}{2,})[-‐]$/u)?.[1];
  const b = right.match(/^(\p{Ll}{2,})(?=$|[^\p{L}\p{N}_-])/u)?.[1];
  if (!a || !b || !known) return false;
  return known(a + b) && !known(a + "-" + b) && !(known(a) && known(b));
}
export function documentWords(pages) {
  const set = new Set();
  const add = (rows) => {
    for (const row of rows)
      for (const w of rowText(row).matchAll(/(?<![\p{L}\p{N}_-])\p{Ll}{3,}(?![\p{L}\p{N}_-])/gu))
        set.add(w[0]);
  };
  for (const p of pages)
    for (const b of p.blocks) {
      if (b.type === "line") add([b]);
      else if (b.type === "table") for (const row of b.cells) for (const cell of row) add(cell);
    }
  return set;
}
function paragraphRuns(rows, compact = true, known = null) {
  const parts = [];
  for (const row of rows) {
    const next = styledLine(row, compact);
    if (compact && parts.length && next.length) {
      const prev = parts.at(-1),
        first = next[0];
      const left = parts
          .slice(-12)
          .map((t) => t.text)
          .join(""),
        right = next
          .slice(0, 12)
          .map((t) => t.text)
          .join("");
      if (prev.text.endsWith("\u00ad") || shouldJoinHyphen(left, right, known))
        prev.text = prev.text.slice(0, -1);
      else if (!/[-‐\s]$/.test(prev.text) && !/^\s/.test(first.text))
        parts.push({ ...first, text: " " });
    }
    parts.push(...next);
  }
  return parts.map(run).join("");
}
function para(row, left = 0, before = 0, cell = false, known = null) {
  const rows = row.rows || [row],
    size = Math.max(...rows.map((r) => r.size));
  const align = cell ? row.align || "left" : row.align || "left";
  const limits = row.limits;
  let indent = cell || align === "center" ? 0 : Math.max(0, row.x - left),
    right = 0,
    hanging = 0;
  if (!cell && align === "both" && limits) {
    right = Math.max(0, (row.pageWidth || 0) - left - limits.right);
    if (row.list) {
      hanging = Math.min(32, Math.max(9, rows[1] ? rows[1].x - row.x : 12));
      indent += hanging;
    }
  }
  const line = tw(size * 1.12);
  return (
    '<w:p><w:pPr><w:spacing w:before="' +
    tw(before) +
    '" w:after="0" w:line="' +
    line +
    '" w:lineRule="atLeast"/><w:ind w:left="' +
    tw(indent) +
    '" w:right="' +
    tw(right) +
    '"' +
    (hanging ? ' w:hanging="' + tw(hanging) + '"' : "") +
    '/><w:jc w:val="' +
    align +
    '"/><w:keepNext w:val="0"/><w:keepLines w:val="0"/><w:widowControl w:val="0"/><w:rPr><w:sz w:val="' +
    Math.round(size * 2) +
    '"/></w:rPr></w:pPr>' +
    paragraphRuns(rows, cell || rows.length > 1 || row.list, known) +
    "</w:p>"
  );
}
// Definition lists are prose, not tables. Reconstruct native paragraphs with
// a hanging indent and a tab stop at the original description column.
function definitionParagraphs(block, pageWidth, left, gap, known) {
  const xml = [];
  const indent = Math.max(0, block.x + block.widths[0] + 2 - left);
  const labelIndent = Math.max(0, block.x + 2 - left);
  const right = Math.max(0, pageWidth - left - block.x - block.widths.reduce((a, b) => a + b, 0));
  for (let i = 0; i < block.cells.length; i++) {
    const [label, description] = block.cells[i];
    if (!label.length || !description.length) continue;
    const base = Math.min(...description.map((r) => r.x)),
      groups = [];
    let current = [];
    for (const row of description) {
      const last = current.at(-1);
      if (
        last &&
        (row.x - base > Math.max(8, row.size * 0.9) ||
          row.y - last.y > Math.max(20, row.size * 1.65))
      ) {
        groups.push(current);
        current = [];
      }
      current.push(row);
    }
    if (current.length) groups.push(current);
    const size = Math.max(...label.map((r) => r.size), ...description.map((r) => r.size));
    const before =
      i === 0 ? gap : Math.max(0, label[0].y - block.cells[i - 1][1].at(-1).y - size * 1.12);
    const hanging = Math.max(0, indent - labelIndent);
    // Keep labels that originally occupied their own line separate; never force
    // a long label through a tab stop or a narrow artificial cell.
    const inline =
      label.length === 1 &&
      Math.abs(label[0].y - description[0].y) <= Math.max(2, size * 0.3) &&
      label[0].right + 3 <= base;
    function props(space, start, hang = 0, tab = false, first = 0, align = "both") {
      return (
        "<w:pPr>" +
        (tab ? '<w:tabs><w:tab w:val="left" w:pos="' + tw(indent) + '"/></w:tabs>' : "") +
        '<w:spacing w:before="' +
        tw(space) +
        '" w:after="0" w:line="' +
        tw(size * 1.12) +
        '" w:lineRule="atLeast"/><w:ind w:left="' +
        tw(start) +
        '" w:right="' +
        tw(right) +
        '"' +
        (hang ? ' w:hanging="' + tw(hang) + '"' : first ? ' w:firstLine="' + tw(first) + '"' : "") +
        '/><w:jc w:val="' +
        align +
        '"/><w:widowControl w:val="0"/><w:rPr><w:sz w:val="' +
        Math.round(size * 2) +
        '"/></w:rPr></w:pPr>'
      );
    }
    if (!inline)
      xml.push(
        "<w:p>" +
          props(before, labelIndent, 0, false, 0, "left") +
          paragraphRuns(label, true, known) +
          "</w:p>"
      );
    for (let j = 0; j < groups.length; j++) {
      const g = groups[j],
        joined = paragraphRuns(g, true, known);
      if (j === 0 && inline)
        xml.push(
          "<w:p>" +
            props(before, indent, hanging, true) +
            paragraphRuns(label, true, known) +
            "<w:r><w:tab/></w:r>" +
            joined +
            "</w:p>"
        );
      else
        xml.push(
          "<w:p>" +
            props(j ? 2 : 0, indent, 0, false, Math.max(0, g[0].x - base)) +
            joined +
            "</w:p>"
        );
    }
  }
  return xml.join("");
}
// Escribe el resultado en OOXML para crear un DOCX editable.
export function editableLayoutDocx(pages, dictionary = new Set()) {
  if (!pages.length || pages.length > 50) throw Error("Páginas inválidas.");
  const vocabulary = documentWords(pages),
    known = (w) => vocabulary.has(w) || dictionary.has(w);
  const files = [],
    rels = [],
    body = [];
  let id = 0,
    hasFooter = false;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (!p.chars) throw Error("No hay texto editable.");
    const left = 18,
      right = 18,
      usable = p.width - left - right;
    let prev = 18;
    const footer = p.blocks.find(
      (b) =>
        b.type === "line" &&
        b.y > p.height * 0.89 &&
        Math.abs((b.x + b.right) / 2 - p.width / 2) < p.width * 0.12 &&
        b.items
          .map((t) => t.text)
          .join("")
          .trim() === String(i + 1)
    );
    if (footer) hasFooter = true;
    const blocks = groupParagraphs(
      p.blocks.filter((b) => b !== footer),
      p.width
    );
    for (const b of blocks) {
      const gap = Math.min(100, Math.max(0, b.y - prev - 3));
      if (b.type === "paragraph")
        body.push(para({ ...b, pageWidth: p.width }, left, gap, false, known));
      else if (b.type === "table" && b.definition)
        body.push(definitionParagraphs(b, p.width, left, gap, known));
      else if (b.type === "table") {
        if (gap > 3)
          body.push(
            '<w:p><w:pPr><w:spacing w:before="0" w:after="' +
              tw(gap) +
              '" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>'
          );
        const widths = b.widths.map((x) =>
          tw(
            x *
              Math.min(
                1,
                Math.max(1, usable - Math.max(0, b.x - left)) / b.widths.reduce((a, c) => a + c, 0)
              )
          )
        );
        body.push(
          '<w:tbl><w:tblPr><w:tblW w:w="' +
            widths.reduce((a, c) => a + c, 0) +
            '" w:type="dxa"/><w:tblInd w:w="' +
            tw(Math.max(0, b.x - left)) +
            '" w:type="dxa"/><w:tblBorders>' +
            ["top", "left", "bottom", "right", "insideH", "insideV"]
              .map((k) =>
                b.definition
                  ? "<w:" + k + ' w:val="nil"/>'
                  : "<w:" +
                    k +
                    ' w:val="single" w:sz="4" w:color="' +
                    (b.shaded ? "D9D5CC" : "777777") +
                    '"/>'
              )
              .join("") +
            '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="45" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="45" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
            widths.map((w) => '<w:gridCol w:w="' + w + '"/>').join("") +
            "</w:tblGrid>" +
            b.cells
              .map(
                (row, ri) =>
                  "<w:tr>" +
                  row
                    .map(
                      (cell, c) =>
                        '<w:tc><w:tcPr><w:tcW w:w="' +
                        widths[c] +
                        '" w:type="dxa"/>' +
                        (b.colors?.[ri]
                          ? '<w:shd w:val="clear" w:fill="' + b.colors[ri] + '"/>'
                          : "") +
                        "</w:tcPr>" +
                        (cell.length
                          ? para(
                              {
                                rows: cell,
                                x: 0,
                                align: "left",
                                size: Math.max(...cell.map((r) => r.size)),
                              },
                              0,
                              0,
                              true,
                              known
                            )
                          : "<w:p/>") +
                        "</w:tc>"
                    )
                    .join("") +
                  "</w:tr>"
              )
              .join("") +
            "</w:tbl>"
        );
      } else if (b.type === "image") {
        id++;
        const name = "graphic" + id + ".png";
        files.push(["word/media/" + name, b.bytes]);
        rels.push(
          '<Relationship Id="rId' + id + '" Type="' + R + '/image" Target="media/' + name + '"/>'
        );
        const ratio = Math.min(1, Math.max(1, usable - Math.max(0, b.x - left)) / b.w),
          cx = Math.round(b.w * ratio * 12700),
          cy = Math.round(b.h * ratio * 12700);
        body.push(
          '<w:p><w:pPr><w:spacing w:before="' +
            tw(gap) +
            '" w:after="0"/><w:ind w:left="' +
            tw(Math.max(0, b.x - left)) +
            '"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="' +
            cx +
            '" cy="' +
            cy +
            '"/><wp:docPr id="' +
            id +
            '" name="Imagen ' +
            id +
            '"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' +
            id +
            '" name="' +
            name +
            '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId' +
            id +
            '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
            cx +
            '" cy="' +
            cy +
            '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
        );
      }
      prev = Math.max(prev, b.bottom);
    }
    const sect =
      "<w:sectPr>" +
      (footer ? '<w:footerReference w:type="default" r:id="rIdFooter"/>' : "") +
      '<w:type w:val="nextPage"/><w:pgSz w:w="' +
      tw(p.width) +
      '" w:h="' +
      tw(p.height) +
      '"' +
      (p.width > p.height ? ' w:orient="landscape"' : "") +
      '/><w:pgMar w:top="360" w:right="360" w:bottom="360" w:left="360" w:header="0" w:footer="120" w:gutter="0"/></w:sectPr>';
    if (i === pages.length - 1) body.push(sect);
    else
      body.push(
        '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr>' +
          sect +
          "</w:pPr></w:p>"
      );
  }
  if (hasFooter) {
    rels.push('<Relationship Id="rIdFooter" Type="' + R + '/footer" Target="footer1.xml"/>');
    files.push([
      "word/footer1.xml",
      '<w:ftr xmlns:w="' +
        W +
        '"><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:fldSimple w:instr="PAGE"><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>',
    ]);
  }
  return zipFiles(
    [
      [
        "[Content_Types].xml",
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          (hasFooter
            ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
            : "") +
          "</Types>",
      ],
      [
        "_rels/.rels",
        '<Relationships xmlns="' +
          P +
          '"><Relationship Id="rId1" Type="' +
          R +
          '/officeDocument" Target="word/document.xml"/></Relationships>',
      ],
      [
        "word/_rels/document.xml.rels",
        '<Relationships xmlns="' + P + '">' + rels.join("") + "</Relationships>",
      ],
      [
        "word/document.xml",
        '<w:document xmlns:w="' +
          W +
          '" xmlns:r="' +
          R +
          '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>' +
          body.join("") +
          "</w:body></w:document>",
      ],
      ...files,
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}
