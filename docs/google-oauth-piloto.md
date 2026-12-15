# Piloto de autenticación Google

- `CYBERDEFENSE_REGISTRATION_ENABLED=false` conserva cerrado el registro por correo.
- `CYBERDEFENSE_GOOGLE_ENABLED=true` habilita el piloto únicamente si existe `CYBERDEFENSE_GOOGLE_TEST_USER_ID`, el UUID de una cuenta autorizada en Supabase.
- Ambos controles quedan cerrados por defecto. Se verifica la identidad devuelta por Supabase antes de emitir una sesión local o registrar consentimiento.
- Mantener deshabilitada la creación pública de usuarios en Supabase; el piloto requiere una cuenta existente y confirmada. No confiar exclusivamente en el modo de pruebas de Google como lista de autorización.
- No publicar credenciales, correos de prueba ni UUID personales en el repositorio. Configurar las variables en Vercel.
- Pendiente: prueba real de Google, confirmación de cuenta, política de privacidad y recuperación de contraseña antes de abrir al público.
