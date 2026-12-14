# Acceso privado de CyberDefense Center

El portafolio permanece público. La capa de autenticación cubre /dashboard y /api/monitoring; /acceso/index.html es pública. Solo la cuenta GitHub propietaria del repositorio (ID 204519372) está autorizada. No hay registro público ni contraseñas locales. Se usa OAuth con state, PKCE y cookie de sesión firmada de 2 horas. El cierre de sesión elimina la cookie del navegador; rotar la clave revoca todas las sesiones.

## Configuración antes de publicar

1. Crear una OAuth App en https://github.com/settings/developers, sin permisos de repositorios. Homepage URL: el origen HTTPS exacto de la vista previa que se va a probar. Authorization callback URL: ese mismo origen seguido de /api/auth/callback.
2. En Vercel > Project > Settings > Environment Variables, configurar para la rama de pruebas CYBERDEFENSE_AUTH_ORIGIN (origen exacto, sin barra final), CYBERDEFENSE_GITHUB_CLIENT_ID, CYBERDEFENSE_GITHUB_CLIENT_SECRET (sensible), CYBERDEFENSE_SESSION_KEY (sensible, 32 bytes aleatorios en hex). Generar la clave localmente con node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))". No pegar secretos en GitHub ni en chats.
3. Redesplegar la vista previa. Probar acceso autorizado, acceso denegado con otra cuenta, URL directa de dashboard y API sin sesión, cierre de sesión, expiración y rutas codificadas. Confirmar que el portafolio sigue público y que el convertidor conserva funcionalidad.
4. Para producción registrar el callback de https://paginawebportafolio.vercel.app/api/auth/callback y configurar las variables de producción, preferiblemente en una OAuth App separada. No fusionar hasta validar la autenticación extremo a extremo.

No configurar credenciales de monitoreo hasta comprobar los controles de acceso. No almacenar tokens OAuth de usuarios en el navegador ni registrar secretos. El acceso falla cerrado si falta configuración. El middleware usa una dependencia fijada en el comando de instalación de la vista previa; antes de producción, incorporarla al lockfile y comprobar las dependencias. El diseño es original, inspirado en el patrón de dos paneles, no incluye código de React Bits Pro. No se ha contratado ningún servicio de pago.
