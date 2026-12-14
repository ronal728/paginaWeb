"""Pruebas HTTP de la imagen local, sin dependencias externas."""
import hashlib
import json
import pathlib
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:8080"
PDF = "CyberShield_Web_Informe_Times_New_Roman_12.pdf"
EXPECTED_SHA256 = "822af0bc2aa456c366857bdf7b6cf56028e123d085b88ade596b4f0145e1e9e4"
HEADERS = json.loads((ROOT / "vercel.json").read_text())["headers"][0]["headers"]


# Comprueba el código HTTP y las cabeceras previstas para cada respuesta.
def fetch(path, expected=200):
    try:
        response = urllib.request.urlopen(BASE + path, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        assert response.status == expected, (path, response.status, expected)
        for header in HEADERS:
            assert response.headers.get(header["key"]) == header["value"], (
                path, header["key"]
            )
        return response.read(), response.headers.get_content_type()


# Comprueba disponibilidad, recursos estáticos, integridad y rutas restringidas.
assert fetch("/healthz")[0] == b"ok\n"
html, _ = fetch("/")
assert b"Ronal Estudio" in html
assert b"Descargar informe CyberShield" in html
for asset in ("/styles.css", "/main.js"):
    assert fetch(asset)[0]
for asset in ("luks-cifrado.webp", "cybershield-web.webp"):
    image, mime = fetch("/assets/" + asset)
    assert image.startswith(b"RIFF") and image[8:12] == b"WEBP", asset
    assert mime == "image/webp", mime
report, mime = fetch("/assets/" + PDF)
assert mime == "application/pdf", mime
assert report.startswith(b"%PDF-")
assert len(report) == 6613451
assert hashlib.sha256(report).hexdigest() == EXPECTED_SHA256
luks, mime = fetch("/assets/Informe-LUKS-Ronal-Figueroa.pdf")
assert mime == "application/pdf" and luks.startswith(b"%PDF-")
for missing in ("/no-existe", "/report-source/cybershield/00.part", "/package.json"):
    fetch(missing, 404)
fetch("/.env", 403)
print(f"HTTP, recursos, {len(HEADERS)} cabeceras, informes y SHA-256: verificados.")
