const $=id=>document.getElementById(id);
const messages={compromised_password:"Esta contraseña aparece en registros de filtraciones. Elige una contraseña nueva y única.",password_check_unavailable:"No se pudo verificar la seguridad de la contraseña. Intenta de nuevo más tarde.",configuracion:"El proveedor de autenticación todavía no está configurado.",sesion:"El enlace caducó o se abrió en otro navegador. Intenta de nuevo.",denegado:"Acceso no autorizado.",error:"No se pudo verificar tu identidad.",not_configured:"El registro todavía no está conectado al proveedor de autenticación.",registration_disabled:"El registro público aún no está habilitado.",invalid_input:"Revisa los campos y acepta la información de privacidad.",invalid_credentials:"No se pudo iniciar sesión. Revisa tus datos y confirma tu correo.",registration_error:"No se pudo completar el registro. Intenta nuevamente más tarde.",check_email:"Si el registro es válido, recibirás un correo de confirmación. Abre el enlace en este mismo navegador.",network:"No se pudo conectar. Intenta nuevamente."};
let register=true,busy=false,captchaToken="",widgetId=null,loading=false;
const captchaSiteKey="0x4AAAAAAGvsQFqgDs5NyIKE";
function syncSubmit(){$("auth-submit").disabled=busy||!captchaToken;}
function captchaStatus(message,retry=false){$("captcha-status").textContent=message;$("captcha-retry").hidden=!retry;syncSubmit();}
function resetCaptcha(){captchaToken="";if(widgetId!==null&&window.turnstile){window.turnstile.reset(widgetId);captchaStatus("Verificando seguridad…");}else{captchaStatus("Verificación no disponible.",true);}}
function renderCaptcha(){
 if(widgetId!==null)return;
 try{widgetId=window.turnstile.render("#turnstile-widget",{sitekey:captchaSiteKey,theme:"dark",size:"flexible",language:"es",callback:token=>{captchaToken=token;captchaStatus("Verificación de seguridad completada.");},"expired-callback":()=>{captchaToken="";captchaStatus("La verificación expiró.",true);},"error-callback":()=>{captchaToken="";captchaStatus("No se pudo verificar. Intenta de nuevo.",true);}});}catch{captchaStatus("No se pudo cargar la verificación.",true);}
}
function loadCaptcha(){if(window.turnstile){renderCaptcha();return;}if(loading)return;loading=true;const script=document.createElement("script");script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";script.async=true;script.onload=()=>{loading=false;if(window.turnstile)window.turnstile.ready(renderCaptcha);else captchaStatus("Verificación no disponible.",true);};script.onerror=()=>{loading=false;script.remove();captchaStatus("No se pudo cargar la verificación.",true);};document.head.append(script);}
$("captcha-retry").addEventListener("click",()=>{if(widgetId!==null)resetCaptcha();else loadCaptcha();});
function message(key){$("auth-message").textContent=messages[key]||messages.error;$("auth-message").hidden=false;}
function mode(value){register=value;$("title").textContent=value?"Crea tu cuenta.":"Bienvenido de nuevo.";$("auth-description").textContent=value?"Únete a CyberDefense Center y accede a nuestras herramientas.":"Inicia sesión para acceder a CyberDefense Center.";$("register-tab").setAttribute("aria-pressed",String(value));$("login-tab").setAttribute("aria-pressed",String(!value));$("name-fields").hidden=!value;$("password-help").hidden=!value;for(const id of ["first-name","last-name"]){$(id).disabled=!value;$(id).required=value;}$("password").minLength=value?12:1;$("password").autocomplete=value?"new-password":"current-password";$("password").placeholder=value?"Mínimo 12 caracteres":"Tu contraseña";$("auth-submit").textContent=value?"Crear cuenta →":"Iniciar sesión →";$("auth-message").hidden=true;}
$("register-tab").addEventListener("click",()=>{if(!busy)mode(true);});$("login-tab").addEventListener("click",()=>{if(!busy)mode(false);});
$("show-password").addEventListener("click",()=>{const visible=$("password").type==="password";$("password").type=visible?"text":"password";$("show-password").textContent=visible?"Ocultar":"Ver";$("show-password").setAttribute("aria-pressed",String(visible));$("show-password").setAttribute("aria-label",visible?"Ocultar contraseña":"Mostrar contraseña");});
$("account-form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy||!captchaToken)return;busy=true;$("auth-submit").disabled=true;$("auth-message").hidden=true;
 const payload={captcha_token:captchaToken,email:$("email").value,password:$("password").value,consent:$("consent").checked,terms:$("terms").checked,...(register?{first_name:$("first-name").value,last_name:$("last-name").value,consent:$("consent").checked,terms:$("terms").checked}:{})};
 try{const response=await fetch(register?"/api/auth/register":"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),credentials:"same-origin",redirect:"error",cache:"no-store"});const result=await response.json();if(response.ok&&result.status==="signed_in"){location.replace("/dashboard/index.html");return;}message(result.status);if(result.status==="check_email")$("password").value="";}
 catch{message("network");}finally{busy=false;resetCaptcha();syncSubmit();}
});
const state=new URLSearchParams(location.search).get("estado");if(Object.hasOwn(messages,state)){message(state);history.replaceState(null,"",location.pathname);}
loadCaptcha();syncSubmit();

$("google-button").addEventListener("click",async()=>{
 if(busy)return;
 if(!$("consent").checked||!$("terms").checked){message("invalid_input");return;}
 busy=true;$("google-button").disabled=true;$("auth-submit").disabled=true;
 try{
 const r=await fetch("/api/auth/google",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({consent:true,terms:true}),credentials:"same-origin",redirect:"error",cache:"no-store"});
 const v=await r.json();
 if(r.ok&&v.status==="oauth_redirect"){const u=new URL(v.url);if(u.origin!=="https://yeholllsoqmzwavlbhmf.supabase.co"||u.pathname!=="/auth/v1/authorize")throw Error("invalid redirect");location.assign(u.href);return;}message(v.status);
 }catch{message("network");}finally{busy=false;$("google-button").disabled=false;syncSubmit();}
});
$("google-button").disabled=false;
