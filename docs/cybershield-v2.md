# CyberShield Web 2.0 — fase inicial

- Docker y Vercel reconstruyen los mismos certificados desde el ZIP verificado.
- El ZIP de origen queda fuera del directorio publicado; los 40 PDF y sus miniaturas siguen públicos. Esto no oculta el ZIP del historial ni del repositorio público.
- Prueba local de los 80 recursos: estado HTTP, MIME, firma e igualdad SHA-256 con el archivo fuente; también CV.
- ESLint y comprobación de sintaxis de los scripts nuevos, sin desactivar reglas.
- ZAP Baseline pasivo sobre una copia Docker en una red interna, sin apuntar a producción ni a terceros. Se registra el digest de la imagen utilizada; el tag stable es mutable. Las advertencias requieren revisión.
- No se modifican datos de los certificados, diseño ni cabeceras existentes. La optimización de miniaturas y la privacidad de los documentos quedan para una revisión específica.
