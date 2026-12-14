"""Offline worker: only fixed format pairs and fixed file names."""
import pathlib, subprocess, sys, re
from PIL import Image
from pptx import Presentation
from pptx.util import Inches

W = pathlib.Path("/work")


# Ejecuta las herramientas de conversión con un tiempo máximo.
def run(args, timeout=90):
    p = subprocess.run(
        args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout, check=True
    )
    return p.stdout


# Convierte las páginas a imágenes y limita el número de páginas y la resolución.
def raster_pdf(src):
    info = run(["pdfinfo", str(src)]).decode("utf-8", "replace")
    n = re.search(r"^Pages:\s+(\d+)", info, re.M)
    if not n or not 1 <= int(n.group(1)) <= 50:
        raise ValueError("PDF: máximo 50 páginas")
    run(["pdftoppm", "-scale-to", "2200", "-png", str(src), str(W / "page")])
    return sorted(W.glob("page-*.png"), key=lambda p: int(p.stem.split("-")[-1]))


# Utiliza filtros de LibreOffice conocidos y comprueba el archivo de salida.
def office(src, target, outdir):
    filters = {
        "docx": "docx:Office Open XML Text",
        "pptx": "pptx:Impress MS PowerPoint 2007 XML",
        "xlsx": "xlsx:Calc MS Excel 2007 XML",
        "csv": "csv:Text - txt - csv (StarCalc):44,34,76"
    }
    run([
        "soffice", "-env:UserInstallation=file:///tmp/lo-profile", "--headless",
        "--norestore", "--convert-to", filters.get(target, target),
        "--outdir", str(outdir), str(src)
    ])
    output = outdir / (src.stem + "." + target)
    if not output.is_file():
        raise ValueError("No se produjo el archivo")
    return output


# Selecciona el proceso según el par de formatos recibido del servidor local.
def main():
    source, target = sys.argv[1:3]
    src = W / ("input." + source.lower())
    out = W / "out"
    out.mkdir(exist_ok=True)

    # OCR de páginas PDF para recuperar texto en español e inglés.
    if source == "PDF" and target == "DOCX":
        pages = raster_pdf(src)
        texts = []
        for p in pages:
            text = run(["tesseract", str(p), "stdout", "-l", "spa+eng"], 45).decode("utf-8", "replace")
            texts.append(text.strip())
        if not any(texts):
            raise ValueError("OCR no encontró texto")
        result = out / "result.txt"
        result.write_text("\f".join(texts), encoding="utf-8")

    # Conserva la apariencia del PDF como una imagen por diapositiva.
    elif source == "PDF" and target == "PPTX":
        pages = raster_pdf(src)
        deck = Presentation()
        with Image.open(pages[0]) as im:
            w, h = im.size
        s = min(13.333 / w, 13.333 / h)
        deck.slide_width = Inches(w * s)
        deck.slide_height = Inches(h * s)
        for page in pages:
            slide = deck.slides.add_slide(deck.slide_layouts[6])
            with Image.open(page) as im:
                w, h = im.size
            scale = min(deck.slide_width / w, deck.slide_height / h)
            sw, sh = int(w * scale), int(h * scale)
            slide.shapes.add_picture(
                str(page), int((deck.slide_width - sw) / 2),
                int((deck.slide_height - sh) / 2), width=sw, height=sh
            )
        result = out / "result.pptx"
        deck.save(result)

    # Empaqueta imágenes de diapositivas en un ZIP sin compresión.
    elif target in ("PNG", "JPG") and source == "PPTX":
        import zipfile
        pdf = office(src, "pdf", out)
        pages = raster_pdf(pdf)
        result = out / "result.zip"
        with zipfile.ZipFile(result, "w", zipfile.ZIP_STORED) as z:
            for i, p in enumerate(pages, 1):
                if target == "JPG":
                    q = p.with_suffix(".jpg")
                    with Image.open(p) as im:
                        im.convert("RGB").save(q, quality=94)
                else:
                    q = p
                z.write(q, f"diapositiva-{i:03d}.{target.lower()}")
    else:
        result = office(src, target.lower(), out)

    # Impide entregar archivos vacíos o que excedan el límite de salida.
    if not 0 < result.stat().st_size <= 50_000_000:
        raise ValueError("Límite de salida: 50 MB")
    final = W / ("result." + result.suffix[1:])
    result.rename(final)


if __name__ == "__main__":
    main()
