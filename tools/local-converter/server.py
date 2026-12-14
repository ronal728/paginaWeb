"""Loopback-only launcher. Do not expose this service on the Internet."""
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import json, subprocess, tempfile, shutil, uuid, os

ROOT = Path(__file__).resolve().parents[2] / "public"
ORIGIN = "http://127.0.0.1:8765"
IMAGE = "localhost/cyberdefense-converter:local"

# Solo se admiten rutas predefinidas. Las solicitudes no determinan nombres
# de archivos, argumentos de comandos ni cabeceras de respuesta.
ROUTES = {
    ("PDF", "DOCX"): (
        "input.pdf",
        "PDF",
        "DOCX",
        "result.txt",
        "text/plain; charset=utf-8",
        "txt",
        'attachment; filename="converted.txt"'
    ),
    ("PDF", "PPTX"): (
        "input.pdf",
        "PDF",
        "PPTX",
        "result.pptx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "pptx",
        'attachment; filename="converted.pptx"'
    ),
    ("DOCX", "PDF"): (
        "input.docx",
        "DOCX",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("DOCX", "ODT"): (
        "input.docx",
        "DOCX",
        "ODT",
        "result.odt",
        "application/vnd.oasis.opendocument.text",
        "odt",
        'attachment; filename="converted.odt"'
    ),
    ("DOCX", "TXT"): (
        "input.docx",
        "DOCX",
        "TXT",
        "result.txt",
        "text/plain; charset=utf-8",
        "txt",
        'attachment; filename="converted.txt"'
    ),
    ("DOCX", "RTF"): (
        "input.docx",
        "DOCX",
        "RTF",
        "result.rtf",
        "application/rtf",
        "rtf",
        'attachment; filename="converted.rtf"'
    ),
    ("DOC", "PDF"): (
        "input.doc",
        "DOC",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("DOC", "DOCX"): (
        "input.doc",
        "DOC",
        "DOCX",
        "result.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "docx",
        'attachment; filename="converted.docx"'
    ),
    ("DOC", "ODT"): (
        "input.doc",
        "DOC",
        "ODT",
        "result.odt",
        "application/vnd.oasis.opendocument.text",
        "odt",
        'attachment; filename="converted.odt"'
    ),
    ("ODT", "PDF"): (
        "input.odt",
        "ODT",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("ODT", "DOCX"): (
        "input.odt",
        "ODT",
        "DOCX",
        "result.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "docx",
        'attachment; filename="converted.docx"'
    ),
    ("ODT", "TXT"): (
        "input.odt",
        "ODT",
        "TXT",
        "result.txt",
        "text/plain; charset=utf-8",
        "txt",
        'attachment; filename="converted.txt"'
    ),
    ("RTF", "PDF"): (
        "input.rtf",
        "RTF",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("RTF", "DOCX"): (
        "input.rtf",
        "RTF",
        "DOCX",
        "result.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "docx",
        'attachment; filename="converted.docx"'
    ),
    ("RTF", "TXT"): (
        "input.rtf",
        "RTF",
        "TXT",
        "result.txt",
        "text/plain; charset=utf-8",
        "txt",
        'attachment; filename="converted.txt"'
    ),
    ("TXT", "PDF"): (
        "input.txt",
        "TXT",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("TXT", "DOCX"): (
        "input.txt",
        "TXT",
        "DOCX",
        "result.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "docx",
        'attachment; filename="converted.docx"'
    ),
    ("PPTX", "PDF"): (
        "input.pptx",
        "PPTX",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("PPTX", "ODP"): (
        "input.pptx",
        "PPTX",
        "ODP",
        "result.odp",
        "application/vnd.oasis.opendocument.presentation",
        "odp",
        'attachment; filename="converted.odp"'
    ),
    ("PPTX", "JPG"): (
        "input.pptx",
        "PPTX",
        "JPG",
        "result.zip",
        "application/zip",
        "zip",
        'attachment; filename="converted.zip"'
    ),
    ("PPTX", "PNG"): (
        "input.pptx",
        "PPTX",
        "PNG",
        "result.zip",
        "application/zip",
        "zip",
        'attachment; filename="converted.zip"'
    ),
    ("PPT", "PDF"): (
        "input.ppt",
        "PPT",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("PPT", "PPTX"): (
        "input.ppt",
        "PPT",
        "PPTX",
        "result.pptx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "pptx",
        'attachment; filename="converted.pptx"'
    ),
    ("ODP", "PDF"): (
        "input.odp",
        "ODP",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("ODP", "PPTX"): (
        "input.odp",
        "ODP",
        "PPTX",
        "result.pptx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "pptx",
        'attachment; filename="converted.pptx"'
    ),
    ("XLSX", "PDF"): (
        "input.xlsx",
        "XLSX",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("XLSX", "CSV"): (
        "input.xlsx",
        "XLSX",
        "CSV",
        "result.csv",
        "text/csv; charset=utf-8",
        "csv",
        'attachment; filename="converted.csv"'
    ),
    ("XLSX", "ODS"): (
        "input.xlsx",
        "XLSX",
        "ODS",
        "result.ods",
        "application/vnd.oasis.opendocument.spreadsheet",
        "ods",
        'attachment; filename="converted.ods"'
    ),
    ("XLS", "PDF"): (
        "input.xls",
        "XLS",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("XLS", "XLSX"): (
        "input.xls",
        "XLS",
        "XLSX",
        "result.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xlsx",
        'attachment; filename="converted.xlsx"'
    ),
    ("ODS", "PDF"): (
        "input.ods",
        "ODS",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
    ("ODS", "XLSX"): (
        "input.ods",
        "ODS",
        "XLSX",
        "result.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xlsx",
        'attachment; filename="converted.xlsx"'
    ),
    ("ODS", "CSV"): (
        "input.ods",
        "ODS",
        "CSV",
        "result.csv",
        "text/csv; charset=utf-8",
        "csv",
        'attachment; filename="converted.csv"'
    ),
    ("CSV", "XLSX"): (
        "input.csv",
        "CSV",
        "XLSX",
        "result.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xlsx",
        'attachment; filename="converted.xlsx"'
    ),
    ("CSV", "PDF"): (
        "input.csv",
        "CSV",
        "PDF",
        "result.pdf",
        "application/pdf",
        "pdf",
        'attachment; filename="converted.pdf"'
    ),
}


# Comprueba si la imagen local está instalada antes de permitir conversiones.
def image_ready():
    return subprocess.run(
        ["podman", "image", "exists", IMAGE],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL
    ).returncode == 0


class Handler(SimpleHTTPRequestHandler):
    # Sirve el dashboard desde el directorio público sin registrar solicitudes.
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, *args):
        pass

    # Añade las cabeceras de seguridad a las respuestas del servidor local.
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
        )
        super().end_headers()

    def trusted(self):
        return self.headers.get("Host") == "127.0.0.1:8765"

    # Construye una respuesta con tipo y longitud explícitos.
    def reply(self, code, body, mime="text/plain; charset=utf-8", extension=None, disposition=None):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        if extension and disposition:
            self.send_header("X-Output-Extension", extension)
            self.send_header("Content-Disposition", disposition)
        self.end_headers()
        self.wfile.write(body)

    # Expone las capacidades disponibles y limita el servicio al dashboard.
    def do_GET(self):
        if not self.trusted():
            return self.reply(403, "Host no permitido.")
        if self.path == "/local/capabilities":
            pairs = [source + ":" + target for source, target in ROUTES] if image_ready() else []
            return self.reply(200, json.dumps({"pairs": pairs}), "application/json")
        if not urlsplit(self.path).path.startswith("/dashboard/"):
            return self.reply(404, "Usa /dashboard/index.html")
        return super().do_GET()

    def list_directory(self, path):
        self.send_error(403)
        return None

    # Valida origen, ruta, formato y tamaño antes de leer datos del usuario.
    def do_POST(self):
        if not self.trusted() or self.headers.get("Origin") != ORIGIN:
            return self.reply(403, "Origen no permitido.")
        u = urlsplit(self.path)
        q = parse_qs(u.query)
        route = ROUTES.get((q.get("from", [""])[0], q.get("to", [""])[0]))
        if u.path != "/local/convert" or route is None:
            return self.reply(400, "Conversión no disponible.")
        input_name, source, target, output_name, mime, extension, disposition = route
        if self.headers.get("Content-Type") != "application/octet-stream":
            return self.reply(415, "Tipo de solicitud inválido.")
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.reply(400, "Tamaño inválido.")
        if not 0 < n <= 20_000_000:
            return self.reply(413, "Máximo 20 MB.")
        if not image_ready():
            return self.reply(503, "Motor local no instalado.")

        name = "cd-" + uuid.uuid4().hex
        self.connection.settimeout(30)
        try:
            # Aísla cada trabajo en un directorio temporal que se limpia al finalizar.
            with tempfile.TemporaryDirectory(prefix="cd-convert-") as tmp:
                folder = Path(tmp)
                data = self.rfile.read(n)
                if len(data) != n:
                    return self.reply(400, "Archivo incompleto.")
                (folder / input_name).write_bytes(data)
                del data

                # Mantiene el contenedor sin red, con límites y permisos restringidos.
                cmd = [
                    "podman", "run", "--rm", "--name", name, "--pull=never",
                    "--network=none", "--userns=keep-id", "--read-only",
                    "--tmpfs", "/tmp:rw,nosuid,nodev,size=256m", "--cap-drop=ALL",
                    "--security-opt=no-new-privileges", "--memory=1g", "--cpus=2",
                    "--pids-limit=128", "--ulimit", "fsize=60000000:60000000",
                    "-v", tmp + ":/work:Z", IMAGE, source, target
                ]
                try:
                    subprocess.run(
                        cmd, check=True, timeout=180,
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
                    )
                finally:
                    subprocess.run(
                        ["podman", "rm", "-f", name],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15
                    )

                # Rechaza enlaces simbólicos, resultados ausentes o demasiado grandes.
                output = folder / output_name
                if output.is_symlink() or not output.is_file() or not 0 < output.stat().st_size <= 50_000_000:
                    raise ValueError()
                return self.reply(200, output.read_bytes(), mime, extension, disposition)
        except (OSError, ValueError, subprocess.SubprocessError):
            return self.reply(422, "No se pudo convertir. Comprueba el archivo, fuentes, protección o límites del motor.")


# El servicio solo se inicia como usuario normal en la interfaz de loopback.
if __name__ == "__main__":
    if os.geteuid() == 0:
        raise SystemExit("Ejecuta como usuario normal, no root.")
    if not shutil.which("podman"):
        raise SystemExit("Instala Podman.")
    if not image_ready():
        raise SystemExit("Construye primero la imagen local.")
    print(ORIGIN + "/dashboard/index.html")
    HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
