# Motor local gratuito — CyberDefense Center

La página Vercel no recibe documentos. En el navegador se convierten PDF a imágenes, texto y Word visual/editable, y formatos de imagen compatibles. El Word visual contiene imágenes de las páginas, no texto editable. La apariencia puede variar por fuentes o renderizado. El archivo original no se modifica.

Para Office, Excel y OCR se necesita ejecutar el motor en tu equipo Linux (por ejemplo, una VM Red Hat con Podman rootless). No hace falta contratar servidores ni licencias adicionales. La imagen de herramientas utiliza Debian y se ejecuta sobre el host Red Hat; no es un servidor RHEL instalado por ChatGPT.

Desde la raíz de la rama feat/cyberdefense-dashboard, con Node.js, Python 3 y Podman disponibles:
```sh
node scripts/prepare-pdf-engine.cjs
podman build -t localhost/cyberdefense-converter:local tools/local-converter
python3 tools/local-converter/server.py
```

Abre http://127.0.0.1:8765/dashboard/index.html dentro del mismo equipo/VM. Selecciona Convertidor. Solo se anuncian las conversiones del motor si la imagen existe. No abrir puertos ni publicar el servicio. La red del contenedor está desactivada durante cada conversión, con límites de recursos y archivos temporales por trabajo; esto reduce riesgos, no garantiza aislamiento absoluto. No uses documentos desconocidos para las primeras pruebas. Mantén actualizado el contenedor.

LibreOffice convierte los formatos Office ofrecidos. Las fuentes disponibles, macros, objetos avanzados y opciones de impresión pueden afectar el resultado. CSV solo conserva datos de una hoja y no el diseño. PDF a PPTX usa una imagen por diapositiva (no texto editable; tamaños de página mixtos se ajustan). OCR español/inglés recupera texto, no reproduce la maquetación original. Límite de 20 MB y 50 páginas para PDF procesado por el motor. El servicio es experimental: requiere comprobar conversiones reales antes de usar documentos importantes.
