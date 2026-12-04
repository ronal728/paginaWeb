# CyberShield Web — Seguridad del portafolio ISO/IEC 27001:2022

Fecha: 2026-12-03 (Colombia). Registro técnico de implementación y validación parcial, no certificación ni declaración de conformidad.

## Alcance y versiones
Sitio estático HTML/CSS/JS, GitHub, Vercel, recursos públicos y Spotify. Producción original: commit 66b9ed8456b326a311d72709e4cf8bd069cfd5da, READY. Preview evaluado: commit 4691b7128ee4cd5bb7b2fdfb03672943c961e51d. PR #1 abierto, sin fusionar. Los cambios de producción requieren autorización.

## Resultados y controles seleccionados
| Control | Evidencia | Estado |
| --- | --- | --- |
| A.8.4 Acceso al código fuente | Ruleset 28714550 activo, rama predeterminada, sin bypass | Configuración verificada |
| A.8.32 Gestión de cambios | PR obligatorio, resolución de conversaciones, prohibición de force push y eliminación | Configuración verificada; 0 aprobaciones externas |
| A.8.9 Configuración | CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy | Cabeceras observadas en Preview |
| A.8.26 Seguridad de aplicaciones | CSP impidió un script de feedback externo de Vercel | Evidencia de aplicación parcial; no prueba integral XSS |
| A.8.28 Codificación segura | Validación de rutas, Spotify y descarga PDF | Revisión estática y funcionamiento reportado |
| A.8.29 Pruebas de seguridad | 9/9 pruebas funcionales reportadas; 6/6 cabeceras; 2/3 reglas WAF verificadas individualmente | Parcial |
| A.8.31 Separación de entornos | Preview independiente, autenticación activa | Verificado |
| A.8.24 Criptografía | TLS 1.3, X25519MLKEM768, AES-128-GCM; HSTS 63072000 segundos, includeSubDomains, preload | Observado; no escaneo TLS exhaustivo ni prueba de inscripción preload |
| A.8.20 Seguridad de redes | WAF con tres reglas Log limitadas al hostname exacto y entorno Preview | Configuración verificada |
| A.8.15 / A.8.16 Registros y monitorización | Eventos CDN con identificación de regla y acción | Parcial |
| A.8.8 Vulnerabilidades | Revisión estática y patrones de secretos en siete archivos de texto sin coincidencias | Parcial, no escaneo integral |
| A.8.5 Autenticación segura | Protección de Preview; MFA de cuentas pendiente de comprobar | Parcial |
| A.8.13 Copias de seguridad | Procedimiento propuesto de rollback; respaldo independiente pendiente | No probado |
| A.5.34 Privacidad | Documentos e imágenes públicos pendientes de revisión | Pendiente |

## Evidencias de pruebas
- HTTP 200 y seis cabeceras esperadas observadas en DevTools. Certificado *.vercel.app, WR1 / Google Trust Services, expedido 31/10/2026, vence 29/01/2027. Sin contenido mixto en carga observada.
- 20:28:21.301: GET /waf-verificacion, HTTP 404 esperado, regla personalizada de diagnóstico, Log, Preview.
- 20:38:48.946: GET /wp-admin/, HTTP 403, system / DDoS Mitigation, deny, Preview. No demuestra coincidencia con regla personalizada de rutas sensibles. Las reglas de sistema preceden a las personalizadas; no se intentará eludirlas.
- 20:53:01.864: POST /waf-metodo-prueba sin datos, HTTP 404 esperado, regla personalizada de métodos no esperados, Log, Preview.
- CSP bloqueó script externo de feedback de Vercel; no se considera malicioso por ese solo hecho. Funciones habituales reportadas correctas.
- GitHub: rama principal protegida, ruleset activo sin bypass; PR abierto y compatible para fusión al consultar. No se ejecutó fusión ni despliegue productivo.
- Revisión final: siete archivos de texto del commit evaluado, cero coincidencias con patrones seleccionados de claves privadas, GitHub, AWS, Google, OpenAI, Slack y asignaciones de credenciales. Sintaxis JS y JSON correctas. Historial enumerado, no escaneado integralmente. Binarios y metadatos no analizados. Sin manifiesto de dependencias en árbol actual. No se verificó estado de alertas nativas de GitHub.

## Riesgos residuales
- WAF personalizado en Log, limitado al hostname Preview: no protege producción mediante esas reglas; tercera prueba individual pendiente. Indicadores CRS devueltos por API no acreditan disponibilidad de OWASP administrado; panel solicita plan Pro.
- Repositorio público, información personal y archivos descargables: revisar minimización, metadatos y secretos históricos antes de publicar informe.
- CORS wildcard en sitio estático: evaluar necesidad y ausencia de respuestas privadas; no constituye por sí solo vulnerabilidad.
- Comprobación de firma PDF solo verifica formato básico, no autenticidad ni contenido malicioso.
- Sin revisión independiente obligatoria ni checks CI exigidos; evaluar CodeQL y protección de secretos gratuitas disponibles para repositorios públicos.
- MFA, copia independiente y restauración pendientes de comprobación.
- No afirmar ausencia de vulnerabilidades ni cumplimiento integral ISO.

## Procedimiento de recuperación propuesto (no ejecutado)
1. Antes de publicar, guardar SHA original 66b9ed8 y referencia del despliegue productivo actual; no eliminar despliegues anteriores. Crear respaldo independiente del repositorio y recursos, verificar restauración en entorno aislado.
2. Con autorización, publicar mediante PR; verificar HTTP, cabeceras, navegación, Spotify, descargas y registros. Si hay pérdida funcional o errores relevantes, detener cambios y registrar incidente.
3. Con autorización, usar Instant Rollback en Vercel al despliegue productivo inmediatamente anterior (limitación Hobby). Verificar dominio público, versión y funcionalidades. No confundir Preview con producción.
4. Reconciliar Git mediante un PR de reversión del cambio defectuoso; no usar force push ni desactivar protección. Un rollback de Vercel no revierte Git ni necesariamente la configuración WAF; evaluar ésta por separado.
5. Documentar incidente, tiempos, versión restaurada, causa y pruebas de recuperación. No hay RTO/RPO medidos ni simulacro de rollback realizado.

## Próximas comprobaciones
Revisar Security and quality / Advanced Security en GitHub: Secret scanning, Push protection, alertas Dependabot y CodeQL si aplican. No habilitar opciones de pago. Verificar MFA sin solicitar códigos. Validar alcance de producción antes de cualquier cambio de WAF. Preparar informe Word con evidencias al cierre, revisando información sensible antes de publicar.

Referencias: https://www.iso.org/standard/27001 ; https://docs.github.com/en/code-security/getting-started/github-security-features ; https://vercel.com/docs/instant-rollback ; https://vercel.com/docs/security/vercel-waf/rule-configuration .

Documento de seguimiento; selección parcial de controles, no SoA completa.

## GO10 — Evidencias de seguridad avanzada (03/12/2026, Colombia)
- Capturas del propietario: notificación privada de vulnerabilidades, Dependency graph, Dependabot alerts, Malware alerts, Secret Protection y Push protection habilitados. Actualizaciones automáticas de Dependabot y AI Scan permanecen desactivadas.
- CodeQL default setup: JavaScript/TypeScript, suite Default, runner estándar, eventos push/PR a main y ramas protegidas, calendario semanal. Ejecución inicial [47253834482](https://github.com/ronal728/paginaWeb/actions/runs/47253834482) completada con éxito para main (66b9ed8), duración observada 58 s. Panel Code scanning filtrado a main: 0 abiertas y 0 cerradas. No implica ausencia absoluta de vulnerabilidades.
- Paneles Secret scanning, Dependabot vulnerabilities y Malware alerts: 0 abiertas y 0 cerradas en cada captura. No demuestran inspección de todos los formatos de secretos, dependencias no inventariadas ni archivos binarios.
- PR #1 permanecía abierto y sin checks para el commit 94ad454 antes de GO10. Se añade SECURITY.md únicamente a security-hardening; se consultará si los nuevos commits disparan un análisis del PR. No se considera validada la rama reforzada mediante CodeQL hasta observar ejecución y resultados asociados.
- Política de seguridad: canal privado de reportes, alcance autorizado, divulgación responsable y gestión de incidentes. Contribuye a A.6.8, A.8.8, A.8.25 y A.8.32. La política no estará publicada como política predeterminada hasta incorporarse a main con autorización.
- MFA de cuentas pendiente de verificación por el propietario en configuración de GitHub y Vercel; no solicitar códigos, QR ni claves de recuperación. No se ha probado restauración independiente. No se autoriza fusión, despliegue productivo ni pagos.

## GO11 — Cierre de comprobaciones GO10 y preparación de continuidad (03/12/2026, Colombia)
- CodeQL para PR #1, commit 2f690ade30d3fa8296d9775f21837741f411cfe4: [ejecución 47254688399](https://github.com/ronal728/paginaWeb/actions/runs/47254688399), estado completed/success verificado por API, duración 54 s observada. Capturas: 2 checks exitosos, sin nuevas alertas en código modificado y filtro `pr:1 tool:CodeQL is:open` con 0 abiertas y 0 cerradas visibles. No implica ausencia absoluta de vulnerabilidades ni certificación.
- GitHub: 2FA inicialmente deshabilitada, posteriormente activada con aplicación autenticadora según confirmación del propietario. Vercel: 2FA Active y Authenticator App (TOTP) Enrolled según capturas. Controles A.5.15, A.5.17 y A.8.5: evidencia de configuración; no se realizó prueba de recuperación de cuenta. No publicar códigos, QR, datos de cuenta ni información innecesaria.
- Punto de recuperación: dominio productivo paginawebportafolio.vercel.app, despliegue dpl_PWJJ7AmmCCn4LE5ViEL3saAoV6Qn, READY, rama main, commit 66b9ed8456b326a311d72709e4cf8bd069cfd5da. PR #1 abierto y sin fusionar; main protegida. Identificación confirmada por consulta de Vercel/GitHub; no se ha ejecutado rollback.
- Respaldo independiente: intento de acceso Git directo desde entorno de ejecución falló por resolución DNS. No se generó bundle real ni hash de respaldo. Preparado procedimiento local Windows: git clone --mirror del repositorio, git fsck --full, git bundle create --all, git bundle verify, SHA-256 con Get-FileHash, clonación aislada desde bundle, comparación de referencias y commits de ambas ramas, checkout local de ambas versiones sin remoto original. El propietario debe ejecutar y conservar el bundle y hash en almacenamiento independiente cifrado. Git bundle conserva objetos Git alcanzables y referencias; no incluye automáticamente configuración de GitHub/Vercel, secretos, alertas, ni objetos LFS externos si existieran. Verificar esos elementos por separado según alcance y autorización.
- A.8.13 / A.5.30: procedimiento preparado; respaldo, integridad SHA-256, restauración real y tiempos RTO/RPO pendientes de evidencia. No considerar fase cerrada hasta obtener resultados. Los cambios documentales posteriores al commit 2f690ad requieren comprobar los nuevos checks antes de publicar. No se autorizó fusión, despliegue de producción ni pagos.

### GO11 — Evidencia de ejecución y recuperación local (03/12/2026, 22:13–22:24 aprox., Colombia)
Evidencia: salidas de PowerShell aportadas por el propietario, no inspección directa del dispositivo ni de su cuenta Drive. Git 2.56.1.windows.1. Clonación --mirror: 165 objetos, 72 deltas, 4.09 MiB; git fsck --full sin errores reportados. Bundle CyberShield-Web.bundle de 4.287.320 bytes, verificación correcta, historial completo y cinco referencias (main, security-hardening, refs/pull/1/head, refs/pull/1/merge, HEAD). main: 66b9ed8456b326a311d72709e4cf8bd069cfd5da; security-hardening: d5349a36026b9b9bee05633dd15d378f4a06ac40. La referencia merge del PR es una referencia sintética, no una fusión efectuada en main.
SHA-256 del bundle: `6C8C7BD68F15C7D31917409CC21463980006E88BDDFA80333C4CCFD2CA4C6098`. Huella guardada en CyberShield-Web-SHA256.txt. Clonación --mirror desde bundle a repositorio aislado: 165 objetos recuperados, fsck sin errores, ramas coincidentes, Compare-Object show-ref sin diferencias, comparación de SHA-256 True. Checkout local de security-hardening recuperó docs, public, README.md, SECURITY.md y vercel.json. No se ha ejecutado el sitio restaurado ni un rollback productivo. No se midió formalmente RTO/RPO.
El propietario confirmó la carga de ambos archivos a Google Drive y aportó la salida Get-FileHash de la copia descargada, coincidente con el original. Acceso restringido, MFA de Google y cifrado independiente previo a carga no confirmados; mantener acceso restringido, verificar MFA, considerar cifrado local y conservar huella de confianza separada. SHA-256 comprueba coincidencia de bytes, no autenticidad frente a sustitución simultánea de archivo y huella. Copia Git no incluye configuraciones externas de plataforma ni objetos LFS externos si existieran. Controles A.8.13 y A.5.30: evidencia de respaldo y recuperación Git, no recuperación integral del servicio. El bundle representa el commit d5349a3, anterior a este registro documental: actualizar el respaldo antes de publicación y verificar checks del nuevo commit. No autoriza cambios en main, fusión, despliegue de producción ni pagos.
