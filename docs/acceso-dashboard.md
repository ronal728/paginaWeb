# Registro y acceso de CyberDefense Center

Vista previa: formulario de nombre, apellido, correo y contraseña, opción Google y acceso con correo. El portafolio sigue público. Supabase Auth almacena las identidades y gestiona contraseñas. El servidor usa la clave publicable, no service_role. El perfil no determina privilegios: únicamente el UUID configurado por el administrador puede consultar /api/monitoring. Las sesiones locales firmadas duran diez minutos; no hay renovación ni recuperación de contraseña implementadas todavía.

## Configurar antes de habilitar

Crear un proyecto Supabase dedicado en una organización y plan gratuitos autorizados. Configurar correo con confirmación obligatoria, longitud mínima de 12 caracteres, deshabilitar usuarios anónimos y configurar Google en Authentication > Providers. Registrar la URL de callback del proveedor Supabase en Google Cloud; registrar el origen exacto de Vercel y /api/auth/callback en Supabase URL Configuration. Mantener el flujo PKCE; el correo de confirmación debe abrirse en el navegador que inició el registro. El SMTP incluido de Supabase restringe destinatarios a miembros del equipo: configurar SMTP propio y comprobar límites antes de abrir registros públicos.

Variables de servidor en Vercel (nunca en el código público): CYBERDEFENSE_AUTH_ORIGIN, CYBERDEFENSE_SUPABASE_URL, CYBERDEFENSE_SUPABASE_PUBLISHABLE_KEY, CYBERDEFENSE_SESSION_KEY (32 bytes aleatorios en hex), CYBERDEFENSE_ADMIN_USER_ID (UUID asignado manualmente tras verificar identidad). CYBERDEFENSE_REGISTRATION_ENABLED se mantiene desactivada hasta revisar política de privacidad, correo y protección antiabuso. Antes de activarla, integrar CAPTCHA compatible con Supabase Auth, validar recuperación de contraseña y límites de solicitudes; la configuración del registro público todavía no está completa. Google también permanece deshabilitado hasta activación. No almacenar secretos en chats o repositorio.

Probar registro y confirmación por correo, Google, login, expiración y logout con usuarios reales; comprobar aislamiento del administrador y ausencia de fuga de credenciales. Las pruebas unitarias emplean respuestas simuladas y no sustituyen estas pruebas. No fusionar a main antes de validar. El diseño es propio, no usa React Bits Pro de pago.

## Comprobación de contraseñas comprometidas

Los nuevos registros desde el formulario consultan Pwned Passwords por rango SHA-1 con respuesta acolchada. El hash es temporal para consultar, no para almacenar contraseñas. Si la consulta falla, no se registra la cuenta. Esta comprobación de aplicación no impide llamadas directas al proveedor Auth y no elimina el aviso nativo de Supabase Free; no equivale a protección universal. Mantener el registro cerrado hasta configurar CAPTCHA nativo, mínimos de contraseña del proveedor, confirmación de correo, política legal definitiva y pruebas reales. Rotar la clave de sesión de pruebas antes de producción, generándola localmente y guardándola directamente en Vercel.

## Turnstile

Widget administrado con clave pública en login.mjs, dominio de vista previa autorizado y pre-clearance desactivado. El formulario de correo envía el token bajo gotrue_meta_security.captcha_token a Supabase Auth; no consumir el token antes en otro verificador. En Supabase Attack Protection, seleccionar Cloudflare Turnstile e introducir directamente la clave secreta. Activar únicamente tras comprobar el widget y probar el login. Las rutas OAuth no deben considerarse protegidas por este control de correo; requieren revisión separada. Mantener el registro público cerrado hasta completar los demás requisitos.

## Lista de salida a producción

Mantener cerrado el registro y Google. Autorizar el dominio definitivo en Turnstile y configurar el origen y las redirecciones de Supabase. Configurar las variables de producción y una clave de sesión nueva directamente en Vercel. No publicar hasta normalizar el formato del código integrado, retirar el paso temporal de formato en CI y comprobar acceso, cierre de sesión, recursos del dashboard y denegación sin sesión. No asignar permisos administrativos por defecto. La recuperación y aceptación de invitaciones no están implementadas de extremo a extremo.
