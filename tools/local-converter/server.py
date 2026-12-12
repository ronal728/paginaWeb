"""Loopback-only launcher. Do not expose this service on the Internet."""
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import json, subprocess, tempfile, shutil, uuid, os, mimetypes
ROOT=Path(__file__).resolve().parents[2]/"public"
ORIGIN="http://127.0.0.1:8765"
IMAGE="localhost/cyberdefense-converter:local"
PAIRS={"PDF":["DOCX","PPTX"],"DOCX":["PDF","ODT","TXT","RTF"],"DOC":["PDF","DOCX","ODT"],"ODT":["PDF","DOCX","TXT"],"RTF":["PDF","DOCX","TXT"],"TXT":["PDF","DOCX"],"PPTX":["PDF","ODP","JPG","PNG"],"PPT":["PDF","PPTX"],"ODP":["PDF","PPTX"],"XLSX":["PDF","CSV","ODS"],"XLS":["PDF","XLSX"],"ODS":["PDF","XLSX","CSV"],"CSV":["XLSX","PDF"]}
def allowed(source,target):return target in PAIRS.get(source,[])
def image_ready():
    return subprocess.run(["podman","image","exists",IMAGE],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
    def log_message(self,*args):pass
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        super().end_headers()
    def trusted(self):return self.headers.get("Host")=="127.0.0.1:8765"
    def reply(self,code,body,mime="text/plain; charset=utf-8",extension=None):
        if isinstance(body,str):body=body.encode()
        self.send_response(code);self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(body)))
        if extension:self.send_header("X-Output-Extension",extension);self.send_header("Content-Disposition",'attachment; filename="converted.'+extension+'"')
        self.end_headers();self.wfile.write(body)
    def do_GET(self):
        if not self.trusted():return self.reply(403,"Host no permitido.")
        if self.path=="/local/capabilities":
            pairs=[s+":"+t for s,ts in PAIRS.items() for t in ts] if image_ready() else []
            return self.reply(200,json.dumps({"pairs":pairs}),"application/json")
        if not urlsplit(self.path).path.startswith("/dashboard/"):return self.reply(404,"Usa /dashboard/index.html")
        return super().do_GET()
    def list_directory(self,path):self.send_error(403);return None
    def do_POST(self):
        if not self.trusted() or self.headers.get("Origin")!=ORIGIN:return self.reply(403,"Origen no permitido.")
        u=urlsplit(self.path);q=parse_qs(u.query);s=q.get("from",[""])[0];t=q.get("to",[""])[0]
        if u.path!="/local/convert" or not allowed(s,t):return self.reply(400,"Conversión no disponible.")
        if self.headers.get("Content-Type")!="application/octet-stream":return self.reply(415,"Tipo de solicitud inválido.")
        try:n=int(self.headers.get("Content-Length","0"))
        except ValueError:return self.reply(400,"Tamaño inválido.")
        if not 0<n<=20_000_000:return self.reply(413,"Máximo 20 MB.")
        if not image_ready():return self.reply(503,"Motor local no instalado.")
        name="cd-"+uuid.uuid4().hex
        self.connection.settimeout(30)
        try:
            with tempfile.TemporaryDirectory(prefix="cd-convert-") as tmp:
                folder=Path(tmp)
                data=self.rfile.read(n)
                if len(data)!=n:return self.reply(400,"Archivo incompleto.")
                (folder/("input."+s.lower())).write_bytes(data)
                del data
                cmd=["podman","run","--rm","--name",name,"--pull=never","--network=none","--userns=keep-id","--read-only","--tmpfs","/tmp:rw,nosuid,nodev,size=256m","--cap-drop=ALL","--security-opt=no-new-privileges","--memory=1g","--cpus=2","--pids-limit=128","--ulimit","fsize=60000000:60000000","-v",tmp+":/work:Z",IMAGE,s,t]
                try:subprocess.run(cmd,check=True,timeout=180,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                finally:subprocess.run(["podman","rm","-f",name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15)
                ext="txt" if s=="PDF" and t=="DOCX" else "zip" if s=="PPTX" and t in ("PNG","JPG") else t.lower()
                output=folder/("result."+ext)
                if output.is_symlink() or not output.is_file() or not 0<output.stat().st_size<=50_000_000:raise ValueError()
                mime=mimetypes.guess_type(output.name)[0] or "application/octet-stream"
                return self.reply(200,output.read_bytes(),mime,ext)
        except (OSError,ValueError,subprocess.SubprocessError):
            return self.reply(422,"No se pudo convertir. Comprueba el archivo, fuentes, protección o límites del motor.")
if __name__=="__main__":
    if os.geteuid()==0:raise SystemExit("Ejecuta como usuario normal, no root.")
    if not shutil.which("podman"):raise SystemExit("Instala Podman.")
    if not image_ready():raise SystemExit("Construye primero la imagen local.")
    print(ORIGIN+"/dashboard/index.html")
    HTTPServer(("127.0.0.1",8765),Handler).serve_forever()
