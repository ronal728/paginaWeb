# Política de seguridad — CyberShield Web

## Alcance y versiones
El portafolio público y su código se mantienen en este repositorio. La rama `main` representa la versión estable y `security-hardening` se utiliza para preparar mejoras. El entorno Preview requiere autorización de acceso. Esta política no concede permiso para realizar pruebas activas contra producción, infraestructura de terceros o cuentas ajenas.

## Reportar una vulnerabilidad
Utiliza [la notificación privada de vulnerabilidades de GitHub](https://github.com/ronal728/paginaWeb/security/advisories/new). No publiques credenciales, datos personales ni detalles explotables en issues públicos. Incluye una descripción, componente afectado, versión, impacto estimado y evidencia mínima reproducible y redactada. No adjuntes tokens, contraseñas ni datos de terceros.

## Pruebas responsables
Las pruebas activas requieren autorización previa y alcance acordado. No se permiten interrupciones del servicio, acceso a datos ajenos, fuerza bruta, extracción de información o pruebas de carga sin permiso específico. Detén cualquier prueba que produzca efectos inesperados.

## Gestión de vulnerabilidades e incidentes
El mantenedor revisará los reportes según disponibilidad, evaluará impacto y prioridad, preparará correcciones en una rama independiente, verificará los cambios mediante pruebas y Pull Request, y coordinará la divulgación cuando corresponda. No se promete un plazo de respuesta garantizado. Si hay credenciales expuestas, revocarlas o rotarlas antes de eliminar su exposición. Registrar incidentes y evidencias de forma privada y limitar su acceso.

## Controles de desarrollo
Se utilizan protección de ramas, revisión mediante Pull Request, análisis de código, alertas de dependencias y secretos, y validación previa a producción. Los hallazgos se revisan antes de aplicar cambios; no se realizan despliegues productivos ni rollback sin autorización del propietario.

## Referencia
Política alineada de forma parcial con ISO/IEC 27001:2022, controles A.8.8, A.8.25, A.8.29, A.8.32 y A.6.8. No constituye certificación ni declaración integral de conformidad.
