# Seguridad del portafolio — ISO/IEC 27001:2022

Fecha: 2026-12-03. Estado: propuesta técnica en rama independiente; no certificación ni declaración formal de conformidad.

## Alcance
Sitio estático, repositorio GitHub, configuración de alojamiento Vercel, recursos públicos e integración Spotify. Se excluyen cambios de producción, configuración de cuentas y tratamiento de documentos personales hasta autorización separada.

## Registro de controles (selección preliminar)
| Control | Aplicabilidad / justificación | Medida y evidencia | Estado |
| --- | --- | --- | --- |
| A.8.9 Configuración | Sí, navegador y despliegue | vercel.json: CSP explícita, DENY, Permissions-Policy; bloqueo de despliegue automático para esta rama | Preparado, pendiente de prueba |
| A.8.28 Codificación segura | Sí, JavaScript | public/main.js: rutas propias, URL de Spotify validada, descarga local con origen controlado y comprobación básica del formato | Preparado, pendiente de prueba |
| A.8.26 Seguridad de aplicaciones | Sí, sitio público | CSP, restricciones de navegación embebida y permisos | Preparado, pendiente de prueba |
| A.8.32 Gestión de cambios | Sí, versiones Git | rama security-hardening; revisión antes de fusionar | Preparado; protección de main pendiente de aprobación |
| A.8.29 Pruebas de seguridad | Sí | ejecutar lista de pruebas inferior y guardar evidencias | Pendiente |
| A.8.8 Vulnerabilidades | Sí | revisión periódica de código y configuración, análisis automatizado autorizado | Parcial; no escaneo integral |
| A.8.5 Autenticación segura | Sí | verificar MFA de GitHub/Vercel | Pendiente |
| A.8.24 Criptografía | Sí | verificar TLS y HSTS en respuesta real | Pendiente |
| A.8.13 Copias de seguridad | Sí | copia independiente y prueba de restauración | Pendiente |
| A.8.15 / A.8.16 Registros y monitorización | Sí | verificar firewall y registros de Vercel | Pendiente |
| A.5.34 Privacidad | Sí | revisión autorizada de documentos públicos y minimización | Pendiente; documentos sin modificar |

Responsable propuesto: propietario del portafolio. Revisar tras cada cambio relevante y periódicamente. La selección no es una SoA completa: falta valorar todos los controles, riesgo residual y aprobación del propietario.

## Validación previa a producción
- Confirmar rama de producción y configuración de Vercel; no activar despliegues sin autorización.
- Probar navegación principal, categorías, proyectos, rutas desconocidas y efectos de cristal.
- Probar Spotify (reproducción, controles, enlace externo), Figma, CV y descarga del informe PDF.
- Revisar consola del navegador, CSP y respuesta HTTP real; confirmar HSTS de plataforma.
- Confirmar que HTML, CSS, imágenes y PDF no han cambiado; comparar ramas.
- Comprobar que permisos de cámara, micrófono, geolocalización, pagos y USB quedan deshabilitados.
- Registrar resultados y aprobar cambios antes de fusionar. Si falla una función, corregir en esta rama; no modificar producción.

## Riesgos residuales
La CSP no sustituye la revisión del código. La firma PDF solo verifica el formato básico, no autenticidad ni ausencia de contenido malicioso. El repositorio es público. WAF, HSTS efectivo, MFA, protección de ramas y privacidad requieren comprobación o autorización adicional.

## Referencias
- https://www.iso.org/standard/27001
- https://vercel.com/docs/project-configuration/git-configuration
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP
- https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html
