# Estándar de código — Ronal Estudio

Estas instrucciones se aplican a todo el código propio del repositorio, tanto en producción como en las ramas de desarrollo y en las plantillas de correo de CyberDefense Center.

## Formato y documentación

- Usar dos espacios de indentación en HTML, CSS, JavaScript, TypeScript, JSON y YAML, sin tabulaciones; en Python usar cuatro espacios (PEP 8).
- Mantener las convenciones del lenguaje y del formateador existente. Usar finales de línea LF y conservar la codificación UTF-8.
- Escribir comentarios claros en español en módulos, funciones relevantes y bloques no evidentes. Explicar propósito, responsabilidades, decisiones, límites y controles de seguridad; evitar repetir instrucciones obvias.
- En HTML y correos usar comentarios HTML, en CSS y JavaScript los propios del lenguaje, en Python/YAML/Dockerfile usar sus comentarios válidos. JSON no admite comentarios: documentarlo en Markdown relacionado.
- Documentar datos simulados, límites de tamaño, gestión de errores, autenticación y autorización sin incluir secretos, tokens, datos personales ni mecanismos de evasión.
- Mantener comentarios sincronizados con el comportamiento real; nunca afirmar que una prueba o control funciona sin evidencia.
- No editar dependencias vendorizadas, archivos binarios, artefactos generados ni el lockfile solo para añadir comentarios.

## Validación y publicación

- Separar cambios de formato y documentación de cambios funcionales.
- Revisar diferencias, ejecutar las pruebas y verificar el diseño y la seguridad antes de fusionar con main.
- Mantener intactos textos visibles, estilos, rutas, variables de Supabase, políticas de acceso, CSP y demás controles durante una limpieza.
- Usar npm run format y npm run check para la validación existente. Los comandos format:all y format:all:check cubren el código propio configurado; el segundo se exige en GitHub Actions. Aplicar el primero en una rama de revisión y evaluar sus diferencias antes de publicar.
- Para Python, SQL, Docker y otros formatos no cubiertos por Prettier, revisar con herramientas compatibles y sin introducir dependencias o servicios de pago sin autorización.
