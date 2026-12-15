// Controlador del formulario de acceso y registro.
const $ = (id) => document.getElementById(id);
const messages = {
  recovery_email:
    "Si la cuenta admite recuperación y la solicitud es válida, recibirás un correo. Abre el enlace en este mismo navegador.",
  recovery_expired: "El enlace no es válido o ha caducado. Solicita uno nuevo.",
  password_updated: "Contraseña actualizada. Inicia sesión con tu nueva contraseña.",
  password_mismatch: "Las contraseñas no coinciden.",
  weak_password: "La contraseña debe cumplir todos los requisitos indicados.",
  recovery_weak_password:
    "Supabase rechazó la contraseña por su política de seguridad. Solicita un enlace nuevo.",
  recovery_same_password:
    "La nueva contraseña debe ser diferente a la anterior. Solicita un enlace nuevo.",
  recovery_identity:
    "Esta cuenta no admite recuperación por contraseña. Usa su método de acceso habitual.",
  recovery_failed:
    "No se pudo completar el cambio. Solicita un enlace nuevo e inténtalo nuevamente.",
  compromised_password:
    "Esta contraseña aparece en registros de filtraciones. Elige una contraseña nueva y única.",
  password_check_unavailable:
    "No se pudo verificar la seguridad de la contraseña. Intenta de nuevo más tarde.",
  configuracion: "El proveedor de autenticación todavía no está configurado.",
  sesion: "El enlace caducó o se abrió en otro navegador. Intenta de nuevo.",
  denegado: "Acceso no autorizado.",
  error: "No se pudo verificar tu identidad.",
  not_configured: "El registro todavía no está conectado al proveedor de autenticación.",
  registration_disabled: "El registro público aún no está habilitado.",
  google_disabled: "El acceso con Google aún no está habilitado para pruebas.",
  invalid_input: "Revisa los campos y acepta la información de privacidad.",
  invalid_credentials: "No se pudo iniciar sesión. Revisa tus datos y confirma tu correo.",
  registration_error: "No se pudo completar el registro. Intenta nuevamente más tarde.",
  check_email:
    "Si el registro es válido, recibirás un correo de confirmación. Abre el enlace en este mismo navegador.",
  network: "No se pudo conectar. Intenta nuevamente.",
};
let register = true,
  recoveryMode = null,
  busy = false,
  captchaToken = "",
  widgetId = null,
  loading = false,
  loadTimer = null,
  challengeTimer = null,
  scriptNode = null;
const captchaSiteKey = "0x4AAAAAAGvsQFqgDs5NyIKE";
// El efecto visual no realiza solicitudes ni determina si un correo existe.
let foldTimer = null;
function submitLabel() {
  return recoveryMode === "reset"
    ? "Restablecer contraseña"
    : recoveryMode === "recover"
      ? "Enviar enlace de recuperación"
      : register
        ? "Crear cuenta"
        : "Iniciar sesión";
}
function foldState(state = "idle") {
  clearTimeout(foldTimer);
  const button = $("auth-submit");
  button.dataset.foldMode = register || recoveryMode === "recover" ? "send" : "normal";
  button.dataset.foldState = state;
  button.setAttribute("aria-busy", String(state === "pending"));
  $("auth-submit-label").textContent =
    state === "pending"
      ? "Enviando solicitud…"
      : state === "success"
        ? "Solicitud procesada"
        : state === "error"
          ? "Reintentar"
          : submitLabel();
  if (state === "success" || state === "error") {
    foldTimer = setTimeout(() => foldState(), 2400);
  }
}
// Impide enviar el formulario mientras no exista un token CAPTCHA.
// Comprueba los requisitos sin transmitir ni guardar la contraseña.
function passwordRules(value) {
  return [
    value.length >= 12 && new TextEncoder().encode(value).length <= 72,
    /[A-Z]/.test(value),
    /[a-z]/.test(value),
    /[0-9]/.test(value),
    /[!@#$%^&*()_+\-=\[\]{};'\\:"|<>?,./`~]/.test(value),
  ];
}
function syncSubmit() {
  const reset = recoveryMode === "reset";
  const rules = passwordRules($("password").value);
  const matching = $("password").value !== "" && $("password").value === $("confirmation").value;
  $("password-rules").hidden = !reset;
  if (reset) {
    const labels = [
      "12 caracteres como mínimo (máximo 72 bytes)",
      "Mayúscula",
      "Minúscula",
      "Número",
      "Carácter especial",
    ];
    $("password-rules").textContent =
      rules.map((ok, i) => (ok ? "✓ " : "○ ") + labels[i]).join(" · ") +
      " · " +
      (matching ? "✓ " : "○ ") +
      "Las contraseñas coinciden";
  }
  $("auth-submit").disabled = busy || (reset ? !rules.every(Boolean) || !matching : !captchaToken);
}
$("password").addEventListener("input", syncSubmit);
$("confirmation").addEventListener("input", syncSubmit);
function captchaStatus(message, retry = false) {
  $("captcha-status").textContent = message;
  $("captcha-retry").hidden = !retry;
  syncSubmit();
}
function stopChallengeTimer() {
  clearTimeout(challengeTimer);
  challengeTimer = null;
}
function watchChallenge() {
  stopChallengeTimer();
  challengeTimer = setTimeout(() => {
    if (!captchaToken)
      captchaStatus(
        "La verificación está tardando demasiado. Reintenta o comprueba si tu navegador bloquea Cloudflare.",
        true
      );
  }, 20000);
}
function resetCaptcha() {
  captchaToken = "";
  captchaStatus("Verificando seguridad…");
  if (widgetId !== null && window.turnstile) {
    try {
      window.turnstile.reset(widgetId);
      watchChallenge();
    } catch {
      captchaStatus("No se pudo reiniciar la verificación. Recarga esta página.", true);
    }
  } else loadCaptcha();
}
// Renderiza Turnstile y controla errores, expiración y verificación.
function renderCaptcha() {
  if (widgetId !== null) return;
  if (!window.turnstile || typeof window.turnstile.render !== "function") {
    captchaStatus("Verificación no disponible.", true);
    return;
  }
  captchaStatus("Verificando seguridad…");
  watchChallenge();
  try {
    widgetId = window.turnstile.render("#turnstile-widget", {
      sitekey: captchaSiteKey,
      theme: "dark",
      size: "flexible",
      language: "es",
      appearance: "always",
      callback: (token) => {
        stopChallengeTimer();
        captchaToken = token;
        captchaStatus("Verificación de seguridad completada.");
      },
      "expired-callback": () => {
        stopChallengeTimer();
        captchaToken = "";
        captchaStatus("La verificación expiró.", true);
      },
      "timeout-callback": () => {
        stopChallengeTimer();
        captchaToken = "";
        captchaStatus("La verificación agotó el tiempo. Reintenta.", true);
      },
      "error-callback": (code) => {
        stopChallengeTimer();
        captchaToken = "";
        const n = String(code);
        const hint = ["110100", "110110"].includes(n)
          ? "Clave pública no válida."
          : n === "110200"
            ? "Este dominio no está autorizado."
            : "No se pudo verificar.";
        captchaStatus(hint + " Código: " + n.replace(/[^0-9]/g, "").slice(0, 9), true);
        return true;
      },
    });
  } catch {
    stopChallengeTimer();
    captchaStatus("No se pudo cargar la verificación.", true);
  }
}
// Carga el script oficial de Cloudflare con un tiempo máximo.
function loadCaptcha() {
  if (loading || widgetId !== null) return;
  if (window.turnstile && typeof window.turnstile.render === "function") {
    renderCaptcha();
    return;
  }
  loading = true;
  captchaStatus("Cargando verificación de seguridad…");
  const finish = () => {
    clearTimeout(loadTimer);
    loadTimer = null;
    loading = false;
  };
  const fail = () => {
    finish();
    scriptNode?.remove();
    scriptNode = null;
    captchaStatus(
      "Cloudflare no respondió. Reintenta o abre el sitio en una ventana de incógnito.",
      true
    );
  };
  window.cdTurnstileLoaded = () => {
    finish();
    renderCaptcha();
  };
  const script = document.createElement("script");
  scriptNode = script;
  script.src =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=cdTurnstileLoaded";
  script.async = true;
  script.onerror = fail;
  loadTimer = setTimeout(fail, 15000);
  document.head.append(script);
}
$("captcha-retry").addEventListener("click", () => {
  if (widgetId !== null) resetCaptcha();
  else loadCaptcha();
});
function message(key) {
  $("auth-message").textContent = messages[key] || messages.error;
  $("auth-message").hidden = false;
}
// Alterna entre registro e inicio de sesión y ajusta los campos.
function mode(value) {
  recoveryMode = null;
  register = value;
  $("title").textContent = value ? "Crea tu cuenta." : "Bienvenido de nuevo.";
  $("auth-description").textContent = value
    ? "Únete a CyberDefense Center y accede a nuestras herramientas."
    : "Inicia sesión para acceder a CyberDefense Center.";
  $("register-tab").setAttribute("aria-pressed", String(value));
  $("login-tab").setAttribute("aria-pressed", String(!value));
  $("name-fields").hidden = !value;
  $("password-help").hidden = !value;
  for (const id of ["first-name", "last-name"]) {
    $(id).disabled = !value;
    $(id).required = value;
  }
  $("password").minLength = value ? 12 : 1;
  $("password").autocomplete = value ? "new-password" : "current-password";
  $("password").placeholder = value ? "Mínimo 12 caracteres" : "Tu contraseña";
  foldState();
  $("auth-message").hidden = true;
  $("forgot-password").hidden = value;
  $("email-label").hidden = false;
  $("email").disabled = false;
  $("email").required = true;
  $("password-label").hidden = false;
  $("password").disabled = false;
  $("password").required = true;
  $("confirmation-label").hidden = true;
  $("confirmation").disabled = true;
  $("confirmation").required = false;
  $("confirmation").value = "";
  for (const id of ["consent", "terms"]) {
    $(id + "-label").hidden = false;
    $(id).disabled = false;
    $(id).required = true;
  }
  $("captcha-area").hidden = false;
  $("auth-or").hidden = false;
  $("google-button").hidden = false;
  syncSubmit();
}
// Mantiene la recuperación en el mismo formulario sin solicitar consentimiento nuevo.
function recoverMode(reset = false) {
  mode(false);
  recoveryMode = reset ? "reset" : "recover";
  $("title").textContent = reset ? "Nueva contraseña." : "Recupera tu cuenta.";
  $("auth-description").textContent = reset
    ? "Elige una contraseña nueva y única, de al menos 12 caracteres."
    : "Escribe tu correo para solicitar un enlace seguro de recuperación.";
  $("forgot-password").hidden = true;
  $("email-label").hidden = reset;
  $("email").disabled = reset;
  $("email").required = !reset;
  $("password-label").hidden = !reset;
  $("password").disabled = !reset;
  $("password").required = reset;
  $("password").value = "";
  $("password").minLength = 12;
  $("password").autocomplete = "new-password";
  $("password").placeholder = "Mínimo 12 caracteres";
  $("confirmation-label").hidden = !reset;
  $("confirmation").disabled = !reset;
  $("confirmation").required = reset;
  for (const id of ["consent", "terms"]) {
    $(id + "-label").hidden = true;
    $(id).disabled = true;
    $(id).required = false;
  }
  $("captcha-area").hidden = reset;
  $("auth-or").hidden = true;
  $("google-button").hidden = true;
  foldState();
  syncSubmit();
}
$("forgot-password").addEventListener("click", () => {
  if (!busy) recoverMode();
});
$("register-tab").addEventListener("click", () => {
  if (!busy) {
    mode(true);
    if (!captchaToken) loadCaptcha();
  }
});
$("login-tab").addEventListener("click", () => {
  if (!busy) {
    mode(false);
    if (!captchaToken) loadCaptcha();
  }
});
$("show-password").addEventListener("click", () => {
  const visible = $("password").type === "password";
  $("password").type = visible ? "text" : "password";
  $("show-password").textContent = visible ? "Ocultar" : "Ver";
  $("show-password").setAttribute("aria-pressed", String(visible));
  $("show-password").setAttribute(
    "aria-label",
    visible ? "Ocultar contraseña" : "Mostrar contraseña"
  );
});
// Envía datos al servidor del mismo origen; no almacena contraseñas en el navegador.
$("account-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy || (recoveryMode !== "reset" && !captchaToken)) return;
  if (recoveryMode === "reset" && !passwordRules($("password").value).every(Boolean)) {
    message("weak_password");
    return;
  }
  if (recoveryMode === "reset" && $("password").value !== $("confirmation").value) {
    message("password_mismatch");
    return;
  }
  busy = true;
  const animateSend = register || recoveryMode === "recover";
  if (animateSend) foldState("pending");
  $("auth-submit").disabled = true;
  $("auth-message").hidden = true;
  const payload =
    recoveryMode === "reset"
      ? {
          password: $("password").value,
          confirmation: $("confirmation").value,
        }
      : recoveryMode === "recover"
        ? {
            email: $("email").value,
            captcha_token: captchaToken,
          }
        : {
            captcha_token: captchaToken,
            email: $("email").value,
            password: $("password").value,
            consent: $("consent").checked,
            terms: $("terms").checked,
            ...(register
              ? {
                  first_name: $("first-name").value,
                  last_name: $("last-name").value,
                  consent: $("consent").checked,
                  terms: $("terms").checked,
                }
              : {}),
          };
  try {
    const endpoint =
      recoveryMode === "reset"
        ? "/api/auth/reset"
        : recoveryMode === "recover"
          ? "/api/auth/recover"
          : register
            ? "/api/auth/register"
            : "/api/auth/login";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.ok && result.status === "signed_in") {
      location.replace("/dashboard/index.html");
      return;
    }
    if (result.status === "password_updated") {
      $("password").value = "";
      mode(false);
    } else if (
      [
        "recovery_expired",
        "recovery_weak_password",
        "recovery_same_password",
        "recovery_identity",
        "recovery_failed",
      ].includes(result.status)
    ) {
      recoverMode();
    }
    message(result.status);
    if (animateSend) {
      const accepted = response.ok && ["check_email", "recovery_email"].includes(result.status);
      foldState(accepted ? "success" : "error");
    }
    if (result.status === "check_email") $("password").value = "";
  } catch {
    if (animateSend) foldState("error");
    message("network");
  } finally {
    busy = false;
    if (recoveryMode !== "reset") resetCaptcha();
    syncSubmit();
  }
});
const state = new URLSearchParams(location.search).get("estado");
if (state === "reset") {
  recoverMode(true);
  history.replaceState(null, "", location.pathname);
} else if (Object.hasOwn(messages, state)) {
  message(state);
  history.replaceState(null, "", location.pathname);
}
if (recoveryMode !== "reset") loadCaptcha();
foldState();
syncSubmit();

// Solicita el flujo OAuth al servidor y valida el destino de la redirección.
$("google-button").addEventListener("click", async () => {
  if (busy) return;
  if (!$("consent").checked || !$("terms").checked) {
    message("invalid_input");
    return;
  }
  busy = true;
  $("google-button").disabled = true;
  $("auth-submit").disabled = true;
  try {
    const r = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: true, terms: true }),
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
    });
    const v = await r.json();
    if (r.ok && v.status === "oauth_redirect") {
      const u = new URL(v.url);
      if (
        u.origin !== "https://yeholllsoqmzwavlbhmf.supabase.co" ||
        u.pathname !== "/auth/v1/authorize"
      )
        throw Error("invalid redirect");
      location.assign(u.href);
      return;
    }
    message(v.status);
  } catch {
    message("network");
  } finally {
    busy = false;
    $("google-button").disabled = false;
    syncSubmit();
  }
});
$("google-button").disabled = false;
