// Preferencias de accesibilidad y estado de navegación.
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let pageAnimation;
const projects = [...document.querySelectorAll(".project")];
const pages = [...document.querySelectorAll("[data-page]")];
const categories = {
  proyectos: {
    title: "Proyectos",
    description:
      "Aplicaciones, laboratorios de ciberseguridad y experiencias en el sector público y universitario.",
    filter: "todos",
  },
  ciberseguridad: {
    title: "Ciberseguridad",
    description:
      "Laboratorios de la maestría para explorar la protección de datos y documentar su implementación.",
    filter: "seguridad",
  },
  "paginas-web": {
    title: "Páginas web y aplicaciones",
    description:
      "Diseño de aplicaciones, administración web y gestión de plataformas digitales. Aquí puedes conocer mi aporte a cada proyecto.",
    filter: "web",
  },
  "comunicacion-digital": {
    title: "Comunicación digital",
    description:
      "Experiencias de gestión de contenidos, producción audiovisual y difusión de información institucional.",
    filter: "comunicacion",
  },
};

// Navegación interna: selecciona la vista, actualiza el título y gestiona el foco.
function showPage() {
  pageAnimation?.cancel();
  const route = location.hash.slice(1) || "inicio";
  if (route === "contenido") {
    document.querySelector("main").focus();
    return;
  }
  let pageName = route;
  let title = "Ingeniería con propósito";
  const category = Object.prototype.hasOwnProperty.call(categories, route)
    ? categories[route]
    : undefined;
  if (
    [
      "ciberseguridad",
      "proyecto/ciberseguridad",
      "proyecto/cifrado-luks",
      "proyecto/cybershield-web",
    ].includes(route)
  ) {
    pageName = "seguridad-detalle";
    loadSecurityAssets();
  } else if (category) {
    pageName = "proyectos";
    loadSecurityAssets();
    title = category.title;
    document.querySelector("#project-title").textContent = title;
    document.querySelector(".section-heading > p").textContent = category.description;
    for (const project of projects) {
      project.hidden =
        category.filter !== "todos" &&
        !project.dataset.categories.split(" ").includes(category.filter);
    }
    for (const link of document.querySelectorAll("[data-filter]")) {
      link.toggleAttribute("data-active", link.dataset.filter === category.filter);
      if (link.dataset.filter === category.filter) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  } else if (route.startsWith("certificado/")) {
    const number = route.slice("certificado/".length);
    const selected = certificateEntries.find((item) => item.number === number);
    pageName = selected ? "certificado-detalle" : "no-encontrada";
    if (selected) renderCertificate(selected);
  } else if (route.startsWith("proyecto/")) {
    const slug = route.slice("proyecto/".length);
    const project = projects.find(
      (item) => item.querySelector("[data-project]").dataset.project === slug
    );
    pageName = project ? "detalle" : "no-encontrada";
    if (project) {
      title = project.querySelector("h3").textContent;
      document.querySelector("#detail-title").textContent = title;
      document.querySelector("#detail-category").textContent =
        project.querySelector(".eyebrow").textContent;
      document.querySelector("#detail-summary").textContent =
        project.querySelector(".card-content p").textContent;
      const detailBody = document.querySelector("#detail-body");
      detailBody.dataset.project = slug;
      detailBody.closest(".detail-layout").dataset.project = slug;
      detailBody.closest('[data-page="detalle"]').dataset.project = slug;
      detailBody.replaceChildren(project.querySelector("template").content.cloneNode(true));
      const visual = project.querySelector("img, .task-illustration").cloneNode(true);
      if (visual instanceof HTMLImageElement && visual.dataset.detailSrc) {
        visual.src = visual.dataset.detailSrc;
        visual.width = 510;
        visual.height = 680;
        delete visual.dataset.detailSrc;
      }
      const detailVisual = document.querySelector("#detail-visual");
      detailVisual.replaceChildren(visual);
      if (slug === "gestion-digital") {
        const border = document.createElement("span");
        border.className = "star-border-track municipal-image-border";
        border.setAttribute("aria-hidden", "true");
        detailVisual.append(border);
      }
    }
  }
  if (!pages.some((page) => page.dataset.page === pageName)) pageName = "no-encontrada";
  for (const page of pages) page.hidden = page.dataset.page !== pageName;
  const activePage = pages.find((page) => !page.hidden);
  if (!reducedMotion.matches && activePage.animate) {
    pageAnimation = activePage.animate(
      [
        { opacity: 0, transform: "translateY(16px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 360, easing: "cubic-bezier(.22,1,.36,1)" }
    );
  }
  if (pageName === "proyectos") animateProjectOverview(activePage);
  const heading = activePage.querySelector("h1");
  title = heading.textContent.trim();
  document.title = title + " · Ronal Estudio";
  for (const link of document.querySelectorAll(".site-header a")) {
    const target = link.hash.slice(1);
    const current =
      target === pageName ||
      (target === "certificados" && pageName === "certificado-detalle") ||
      (target === "proyectos" && ["detalle", "seguridad-detalle"].includes(pageName));
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
}

// Lista cerrada de informes autorizados para descarga.
const reportFiles = Object.freeze({
  "Ronal_Figueroa_Taller_DVWA.pdf": new URL(
    "./assets/Ronal_Figueroa_Taller_DVWA.pdf",
    location.href
  ).href,
  "Informe-LUKS-Ronal-Figueroa.pdf":
    "https://raw.githubusercontent.com/ronal728/paginaWeb/main/public/assets/Informe-LUKS-Ronal-Figueroa.pdf",
  "CyberShield_Web_Informe_Times_New_Roman_12.pdf": new URL(
    "./assets/CyberShield_Web_Informe_Times_New_Roman_12.pdf",
    location.href
  ).href,
});
// Comprueba la disponibilidad del PDF de CyberShield antes de habilitar el botón.
function loadSecurityAssets() {
  const link = document.querySelector("[data-cybershield-report]");
  if (!link || link.dataset.checked === "true") return;
  link.dataset.checked = "true";
  const status = link.parentElement.querySelector(".download-status");
  const file = "CyberShield_Web_Informe_Times_New_Roman_12.pdf";
  const preview = location.origin === "https://htmlpreview.github.io";
  if (preview) {
    status.textContent = "Informe disponible en la versión de Vercel.";
    return;
  }
  const source = reportFiles[file];
  fetch(source, {
    method: "HEAD",
    redirect: "error",
    credentials: preview ? "omit" : "same-origin",
  })
    .then((response) => {
      const type = response.headers.get("content-type") || "";
      if (!response.ok || !/^(application\/pdf|application\/octet-stream)(;|$)/i.test(type))
        throw new Error("Report unavailable");
      link.href = reportFiles[file];
      link.removeAttribute("aria-disabled");
      status.textContent = "";
    })
    .catch(() => {
      status.textContent = "No se pudo comprobar el informe. Recarga la página.";
    });
}
// Certificados: un documento por ficha, con rutas y archivos independientes.
const certificateEntries = [...document.querySelectorAll(".certificate-card")].map(
  (card, index) => ({
    // El identificador del archivo permanece fijo aunque cambie el orden del carrusel.
    number: card.querySelector(".certificate-open").getAttribute("href").split("/").at(-1),
    position: index + 1,
    title: card.classList.contains("certificate-featured")
      ? "Diplomado en Jurisdicción Especial Indígena, Coordinación Interjurisdiccional, Pluralismo Jurídico, Justicias Propias y Derechos de los Pueblos Étnicos"
      : card.querySelector("h2").textContent,
    issuer: card.querySelector("p").textContent,
  })
);
let certificateRequest = 0;
function renderCertificate(item) {
  const request = ++certificateRequest;
  const status = document.querySelector("#certificate-document-status");
  const link = document.querySelector("#certificate-pdf");
  const download = document.querySelector("#certificate-download-pdf");
  const image = document.querySelector("#certificate-image");
  document.querySelector("#certificate-number").textContent =
    "Documento " + String(item.position).padStart(2, "0") + " de " + certificateEntries.length;
  document.querySelector("#certificate-title").textContent = item.title;
  document.querySelector("#certificate-issuer").textContent = item.issuer;
  link.hidden = true;
  link.removeAttribute("href");
  download.hidden = true;
  download.removeAttribute("href");
  image.hidden = true;
  image.removeAttribute("src");
  status.hidden = false;
  status.textContent = "Documento en preparación para publicación.";
  // Solo archivos de la lista de certificados, con nombre fijo y mismo origen.
  const path = "./assets/certificados/certificado-" + item.number;
  fetch(path + ".pdf", { method: "HEAD", redirect: "error", credentials: "same-origin" })
    .then((response) => {
      if (
        request !== certificateRequest ||
        !response.ok ||
        !(response.headers.get("content-type") || "").includes("application/pdf")
      )
        return;
      link.href = path + ".pdf";
      link.hidden = false;
      download.href = path + ".pdf";
      download.download = "certificado-" + item.number + ".pdf";
      download.hidden = false;
      status.hidden = true;
    })
    .catch(() => {});
  fetch(path + ".webp", { method: "HEAD", redirect: "error", credentials: "same-origin" })
    .then((response) => {
      if (
        request !== certificateRequest ||
        !response.ok ||
        !(response.headers.get("content-type") || "").startsWith("image/")
      )
        return;
      image.alt = "Vista del certificado: " + item.title;
      image.src = path + ".webp";
      image.hidden = false;
    })
    .catch(() => {});
}

// Las vistas previas y descargas se habilitan únicamente cuando existen los archivos.
function initCertificateFiles() {
  for (const card of document.querySelectorAll(".certificate-card")) {
    const image = card.querySelector(".certificate-thumbnail");
    const icon = card.querySelector(".certificate-document-icon");
    const download = card.querySelector(".certificate-download");
    if (!image || !download) continue;
    let checked = false;
    function ready() {
      if (!image.naturalWidth) return;
      image.classList.add("is-ready");
      if (icon) icon.hidden = true;
      if (checked) return;
      checked = true;
      fetch(download.href, { method: "HEAD", redirect: "error", credentials: "same-origin" })
        .then((response) => {
          if (
            response.ok &&
            (response.headers.get("content-type") || "").includes("application/pdf")
          ) {
            download.hidden = false;
          }
        })
        .catch(() => {});
    }
    image.addEventListener("load", ready);
    image.addEventListener("error", () => {
      image.classList.remove("is-ready");
      if (icon) icon.hidden = false;
    });
    if (image.complete) ready();
  }
}
initCertificateFiles();

// Sling Button: native pointer gesture on the certificate download icon.
function initCertificateSling() {
  const link = document.querySelector("#certificate-download-pdf");
  if (!link) return;
  const seat = link.querySelector(".certificate-sling-seat");
  const pad = seat.querySelector(".certificate-sling-pad");
  const band = seat.querySelector("line");
  const meter = seat.querySelector(".certificate-sling-meter circle");
  const particles = seat.querySelector(".certificate-sling-particles");
  let drag = null,
    ignoreClickUntil = 0,
    sending = false,
    spring = null;
  const threshold = 42,
    limit = 88;
  function available() {
    return !link.hidden && link.hasAttribute("href");
  }
  function paint(x, y) {
    const length = Math.hypot(x, y);
    pad.style.setProperty("--sling-x", x + "px");
    pad.style.setProperty("--sling-y", y + "px");
    band.setAttribute("x2", String(x));
    band.setAttribute("y2", String(y));
    meter.style.strokeDashoffset = String(100 - Math.min(1, length / threshold) * 100);
    seat.classList.toggle("sling-loaded", length >= threshold);
  }
  function reset(x = 0, y = 0, launched = false) {
    seat.classList.remove("sling-dragging", "sling-loaded");
    paint(0, 0);
    if (spring) spring.cancel();
    if (!reducedMotion.matches && pad.animate && (x || y)) {
      const factor = launched ? -0.34 : -0.12;
      spring = pad.animate(
        [
          { transform: "translate(" + x + "px," + y + "px)" },
          { transform: "translate(" + x * factor + "px," + y * factor + "px)" },
          { transform: "translate(0,0)" },
        ],
        { duration: 430, easing: "cubic-bezier(.22,.8,.25,1)" }
      );
    }
  }
  function burst(x, y) {
    if (reducedMotion.matches || !particles.animate) return;
    const angle = Math.atan2(-y, -x);
    for (let i = 0; i < 10; i++) {
      const dot = document.createElement("span");
      dot.className = "certificate-sling-particle";
      particles.append(dot);
      const a = angle + (i - 4.5) * 0.15;
      const reach = 35 + (i % 4) * 12;
      const animation = dot.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            transform:
              "translate(" + Math.cos(a) * reach + "px," + Math.sin(a) * reach + "px) scale(.15)",
            opacity: 0,
          },
        ],
        { duration: 380 + (i % 3) * 70, easing: "ease-out" }
      );
      animation.onfinish = () => dot.remove();
      animation.oncancel = () => dot.remove();
    }
  }
  seat.addEventListener("pointerdown", (event) => {
    if (!available() || reducedMotion.matches || !event.isPrimary || event.button !== 0) return;
    if (spring) spring.cancel();
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: 0,
      y: 0,
      moved: false,
    };
    seat.classList.add("sling-dragging");
    try {
      seat.setPointerCapture(event.pointerId);
    } catch {}
  });
  seat.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    let x = event.clientX - drag.startX,
      y = event.clientY - drag.startY;
    const distance = Math.hypot(x, y);
    if (distance > 6) drag.moved = true;
    const scale = Math.min(1, limit / Math.max(1, distance));
    drag.x = x * scale;
    drag.y = y * scale;
    paint(drag.x, drag.y);
  });
  function release(event, canceled) {
    if (!drag || event.pointerId !== drag.id) return;
    const state = drag;
    drag = null;
    const armed = !canceled && Math.hypot(state.x, state.y) >= threshold && available();
    if (state.moved || canceled) ignoreClickUntil = performance.now() + 500;
    reset(state.x, state.y, armed);
    if (armed) {
      burst(state.x, state.y);
      // Keep the download in the synchronous user gesture; suppress the duplicate native click.
      sending = true;
      link.click();
      sending = false;
    }
  }
  seat.addEventListener("pointerup", (event) => release(event, false));
  seat.addEventListener("pointercancel", (event) => release(event, true));
  seat.addEventListener("lostpointercapture", (event) => release(event, true));
  link.addEventListener("dragstart", (event) => event.preventDefault());
  link.addEventListener(
    "click",
    (event) => {
      if (!sending && event.detail !== 0 && performance.now() < ignoreClickUntil) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
  link.addEventListener("keydown", (event) => {
    if (event.key === " " && available()) {
      event.preventDefault();
      if (!event.repeat) link.click();
    }
  });
  window.addEventListener("hashchange", () => {
    drag = null;
    ignoreClickUntil = 0;
    reset();
  });
}
initCertificateSling();

function initCertificateCarousel() {
  const page = document.querySelector("#certificados");
  const track = page?.querySelector(".certificate-track");
  if (!track) return;
  const cards = [...track.querySelectorAll(".certificate-card")];
  const count = page.querySelector(".certificate-count");
  const prev = page.querySelector(".certificate-prev");
  const next = page.querySelector(".certificate-next");
  const options = page.querySelector(".certificate-orbit-options");
  const pause = page.querySelector(".certificate-pause");
  const mode = page.querySelector(".certificate-mode");
  const help = page.querySelector(".certificate-help");
  const path = page.querySelector(".certificate-orbit-path");
  const ellipse = path.querySelector("ellipse");
  let active = 0,
    group = 4,
    phase = Math.PI / 2,
    frame = 0,
    last = 0;
  let paused = false,
    linear = false,
    orbit = false,
    hover = false,
    held = false;
  let startX = null,
    startY = null,
    blockClickUntil = 0;
  let width = 0,
    height = 0,
    rx = 0,
    ry = 0,
    visibleCards = [];
  const wrap = (n, max) => Math.max(0, Math.min(max, n));
  function label() {
    const end = Math.min(active + group, cards.length);
    const value = orbit
      ? active + 1 + "–" + end + " de " + cards.length
      : active + 1 + " de " + cards.length;
    if (count.textContent !== value) count.textContent = value;
    prev.disabled = active === 0;
    next.disabled = orbit ? end === cards.length : active === cards.length - 1;
  }
  function draw() {
    visibleCards.forEach((card, index) => {
      const a = phase + (index * Math.PI * 2) / visibleCards.length;
      const depth = (Math.sin(a) + 1) / 2;
      const x = width / 2 + Math.cos(a) * rx;
      const y = height / 2 + Math.sin(a) * ry;
      card.style.transform =
        "translate(" +
        x.toFixed(1) +
        "px," +
        y.toFixed(1) +
        "px) translate(-50%,-50%) scale(" +
        (0.72 + 0.28 * depth).toFixed(3) +
        ")";
      card.style.opacity = String(0.78 + 0.22 * depth);
      card.style.zIndex = String(2 + Math.round(depth * 100));
    });
  }
  function refreshGroup() {
    visibleCards = cards.slice(active, active + group);
    cards.forEach((card, index) => {
      card.hidden = index < active || index >= active + group;
    });
    phase = Math.PI / 2;
    label();
    draw();
  }
  function layout() {
    if (!orbit || page.hidden) return;
    width = track.clientWidth;
    height = track.clientHeight;
    if (!width || !height) return;
    const newGroup = width < 600 ? 2 : 4;
    if (group !== newGroup || !visibleCards.length) {
      group = newGroup;
      active = Math.floor(active / group) * group;
      refreshGroup();
    }
    const cardWidth = Math.max(...visibleCards.map((card) => card.offsetWidth));
    const cardHeight = Math.max(...visibleCards.map((card) => card.offsetHeight));
    rx = Math.max(0, (width - cardWidth) / 2 - 16);
    ry = Math.max(0, (height - cardHeight) / 2 - 12);
    path.setAttribute("viewBox", "0 0 " + width + " " + height);
    ellipse.setAttribute("cx", String(width / 2));
    ellipse.setAttribute("cy", String(height / 2));
    ellipse.setAttribute("rx", String(rx));
    ellipse.setAttribute("ry", String(ry));
    draw();
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }
  function allowed() {
    return (
      orbit &&
      !page.hidden &&
      !document.hidden &&
      !paused &&
      !hover &&
      !held &&
      !track.contains(document.activeElement)
    );
  }
  function tick(now) {
    frame = 0;
    if (!allowed()) {
      last = 0;
      return;
    }
    if (last) phase = (phase + (Math.min(now - last, 80) * Math.PI * 2) / 18000) % (Math.PI * 2);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    if (!allowed()) {
      stop();
      return;
    }
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function linearInset() {
    return parseFloat(getComputedStyle(track).paddingLeft) || 0;
  }
  function updateLinear() {
    if (orbit || page.hidden) return;
    const max = track.scrollWidth - track.clientWidth;
    const left = track.scrollLeft + linearInset();
    let nearest = 0;
    cards.forEach((card, index) => {
      if (Math.abs(card.offsetLeft - left) < Math.abs(cards[nearest].offsetLeft - left))
        nearest = index;
    });
    active = max > 1 && track.scrollLeft >= max - 2 ? cards.length - 1 : nearest;
    label();
  }
  function go(index) {
    if (orbit) {
      active = wrap(index, Math.floor((cards.length - 1) / group) * group);
      refreshGroup();
      sync();
    } else {
      active = wrap(index, cards.length - 1);
      const card = cards[active];
      let left = card.offsetLeft - linearInset();
      // Al regresar desde el final, avanzar una tarjeta hacia atrás sin quedar atrapado en el límite.
      if (
        track.scrollLeft >= track.scrollWidth - track.clientWidth - 2 &&
        active < cards.length - 1
      ) {
        left = Math.min(left, track.scrollLeft - card.offsetWidth - 14);
      }
      track.scrollTo({
        left: Math.max(0, left),
        behavior: reducedMotion.matches ? "auto" : "smooth",
      });
      label();
    }
  }
  function setMode() {
    stop();
    orbit = !linear && !reducedMotion.matches;
    track.classList.toggle("certificate-orbit", orbit);
    options.hidden = false;
    pause.hidden = !orbit;
    mode.hidden = reducedMotion.matches;
    mode.setAttribute("aria-pressed", String(!orbit));
    mode.textContent = orbit ? "Vista lineal" : "Vista orbital";
    help.textContent = orbit
      ? "Toca un certificado para abrirlo. Desliza o usa las flechas para cambiar de grupo."
      : "Desliza o utiliza las flechas para explorar los documentos.";
    prev.setAttribute("aria-label", orbit ? "Grupo anterior" : "Certificado anterior");
    next.setAttribute("aria-label", orbit ? "Grupo siguiente" : "Certificado siguiente");
    if (orbit) {
      track.scrollLeft = 0;
      group = track.clientWidth < 600 ? 2 : 4;
      active = Math.floor(active / group) * group;
      refreshGroup();
      layout();
      sync();
    } else {
      visibleCards = [];
      cards.forEach((card) => {
        card.hidden = false;
        card.style.removeProperty("transform");
        card.style.removeProperty("opacity");
        card.style.removeProperty("z-index");
        // Safari may defer images inside a horizontal scroller after an orbital view.
        const image = card.querySelector(".certificate-thumbnail");
        if (image && !page.hidden) {
          image.loading = "eager";
          if (image.complete && image.naturalWidth > 0) {
            image.classList.add("is-ready");
          }
        }
      });
      requestAnimationFrame(() => {
        if (!page.hidden) go(active);
      });
    }
    label();
  }
  prev.addEventListener("click", () => go(active - (orbit ? group : 1)));
  next.addEventListener("click", () => go(active + (orbit ? group : 1)));
  pause.addEventListener("click", () => {
    paused = !paused;
    pause.setAttribute("aria-pressed", String(paused));
    pause.textContent = paused ? "Reanudar órbita" : "Pausar órbita";
    sync();
  });
  mode.addEventListener("click", () => {
    linear = orbit;
    setMode();
  });
  track.addEventListener("scroll", updateLinear, { passive: true });
  track.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    go(active + (event.key === "ArrowRight" ? 1 : -1) * (orbit ? group : 1));
    if (orbit) track.focus({ preventScroll: true });
  });
  track.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") {
      hover = true;
      sync();
    }
  });
  track.addEventListener("pointerleave", () => {
    hover = false;
    sync();
  });
  track.addEventListener("focusin", sync);
  track.addEventListener("focusout", () => requestAnimationFrame(sync));
  track.addEventListener(
    "pointerdown",
    (event) => {
      if (!orbit || event.pointerType === "mouse") return;
      held = true;
      startX = event.clientX;
      startY = event.clientY;
      sync();
    },
    { passive: true }
  );
  window.addEventListener(
    "pointerup",
    (event) => {
      if (!held) return;
      const dx = event.clientX - startX,
        dy = event.clientY - startY;
      held = false;
      startX = startY = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        blockClickUntil = performance.now() + 500;
        go(active + (dx < 0 ? group : -group));
      }
      sync();
    },
    { passive: true }
  );
  window.addEventListener(
    "pointercancel",
    () => {
      held = false;
      startX = startY = null;
      sync();
    },
    { passive: true }
  );
  track.addEventListener(
    "click",
    (event) => {
      if (performance.now() < blockClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true
  );
  window.addEventListener("resize", () => {
    layout();
    updateLinear();
    sync();
  });
  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(track);
  window.addEventListener("hashchange", () =>
    requestAnimationFrame(() => {
      if (page.hidden) {
        stop();
        hover = held = false;
        return;
      }
      setMode();
    })
  );
  document.addEventListener("visibilitychange", sync);
  reducedMotion.addEventListener("change", setMode);
  requestAnimationFrame(() => {
    if (!page.hidden) setMode();
  });
}
initCertificateCarousel();

// Carrusel destacado independiente: navegación táctil y por teclado.
function initFeaturedCertificates() {
  const track = document.querySelector("#featured-cert-track");
  if (!track) return;
  const cards = [...track.querySelectorAll(".featured-cert-card")];
  const prev = document.querySelector("#featured-cert-prev");
  const next = document.querySelector("#featured-cert-next");
  const count = document.querySelector("#featured-cert-count");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active = 0;
  function sync() {
    if (!track.clientWidth) return;
    const left = track.getBoundingClientRect().left;
    active = cards.reduce(
      (best, card, index) =>
        Math.abs(card.getBoundingClientRect().left - left) <
        Math.abs(cards[best].getBoundingClientRect().left - left)
          ? index
          : best,
      0
    );
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    count.textContent = active + 1 + " de " + cards.length + " destacados";
  }
  function move(direction) {
    const index = Math.max(0, Math.min(cards.length - 1, active + direction));
    const distance =
      cards[index].getBoundingClientRect().left - track.getBoundingClientRect().left;
    track.scrollBy({ left: distance, behavior: reducedMotion.matches ? "instant" : "smooth" });
  }
  prev.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  track.addEventListener("scroll", sync, { passive: true });
  track.addEventListener("keydown", (event) => {
    if (event.target !== track || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  });
  window.addEventListener("hashchange", () => requestAnimationFrame(sync));
  window.addEventListener("resize", sync);
  requestAnimationFrame(sync);
}
initFeaturedCertificates();

// Inicialización de la navegación. showPage ya comprueba los informes cuando corresponde.
window.addEventListener("hashchange", showPage);
showPage();

// Reproductor de Spotify: carga diferida y validación del origen.
const music = document.querySelector(".music");
const musicToggle = music.querySelector(".music-toggle");
const musicPanel = music.querySelector("#music-panel");
const musicClose = music.querySelector("#music-close");
const player = music.querySelector("#player");

function setMusicOpen(open) {
  if (open && !player.firstElementChild) {
    const artistUrl = music.querySelector(".spotify-link").href;
    const source = new URL(artistUrl);
    const artistPath = source.pathname.replace(/^\/intl-[^/]+/, "");
    if (
      source.origin === "https://open.spotify.com" &&
      !source.username &&
      !source.password &&
      /^\/artist\/[A-Za-z0-9]{22}$/.test(artistPath)
    ) {
      const frame = document.createElement("iframe");
      frame.src = new URL("/embed" + artistPath, "https://open.spotify.com").href;
      frame.title = "Spotify · Bad Bunny";
      frame.height = "152";
      frame.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      player.append(frame);
    }
  }
  musicToggle.setAttribute("aria-expanded", String(open));
  musicPanel.classList.toggle("is-open", open);
  musicPanel.inert = !open;
  if (open) musicClose.focus({ preventScroll: true });
  else musicToggle.focus({ preventScroll: true });
}

musicToggle.hidden = false;
musicToggle.addEventListener("click", () => setMusicOpen(musicPanel.inert));
musicClose.addEventListener("click", () => setMusicOpen(false));
music.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !musicPanel.inert) setMusicOpen(false);
});

// Reflejos de los botones de cristal, respetando la preferencia de movimiento reducido.
const glassButtons = document.querySelectorAll(
  ".button, .filters a, .music-toggle, .icon-button, .project-button"
);

for (const control of glassButtons) {
  const surface = control.querySelector(".card-arrow") ?? control;

  function positionReflection(event) {
    if (reducedMotion.matches) return;

    const bounds = surface.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100));
    const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100));
    surface.style.setProperty("--glass-x", `${Math.round(x)}%`);
    surface.style.setProperty("--glass-y", `${Math.round(y)}%`);
  }

  function resetReflection() {
    surface.style.removeProperty("--glass-x");
    surface.style.removeProperty("--glass-y");
  }

  control.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "touch") positionReflection(event);
    },
    { passive: true }
  );
  control.addEventListener("pointerdown", positionReflection);
  control.addEventListener("pointerleave", resetReflection);
  control.addEventListener("pointercancel", resetReflection);
}

// Dynamic Island: reflects actual download requests without claiming the browser saved the file.
const downloadIsland = (() => {
  const node = document.querySelector("#download-island");
  const title = document.querySelector("#download-island-title");
  const name = document.querySelector("#download-island-name");
  let sequence = 0,
    timer = 0,
    hideTimer = 0,
    startedAt = 0;
  function fileLabel(link) {
    const card = link.closest(".certificate-card");
    if (card) return card.querySelector("h2").textContent.trim();
    if (link.id === "certificate-download-pdf")
      return document.querySelector("#certificate-title").textContent.trim();
    if (link.id === "download-cv") return "Hoja de vida · Ronal Figueroa";
    if (link.matches(".experience-download")) return "Certificación laboral · El Peñol";
    const file = link.download || "Documento PDF";
    return file.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
  }
  function start(link) {
    if (!node) return 0;
    const token = ++sequence;
    clearTimeout(timer);
    clearTimeout(hideTimer);
    startedAt = performance.now();
    node.classList.remove("is-closing");
    node.hidden = false;
    node.dataset.state = "loading";
    title.textContent = "Preparando descarga";
    name.textContent = fileLabel(link);
    return token;
  }
  function finish(token, ok) {
    if (!node || !token || token !== sequence) return;
    clearTimeout(timer);
    const delay = reducedMotion.matches ? 0 : Math.max(0, 550 - (performance.now() - startedAt));
    timer = setTimeout(() => {
      if (token !== sequence) return;
      node.dataset.state = ok ? "started" : "error";
      title.textContent = ok ? "Descarga iniciada" : "No se pudo descargar";
      timer = setTimeout(
        () => {
          if (token !== sequence) return;
          node.classList.add("is-closing");
          hideTimer = setTimeout(
            () => {
              if (token === sequence) {
                node.hidden = true;
                node.dataset.state = "idle";
              }
            },
            reducedMotion.matches ? 0 : 240
          );
        },
        ok ? 3200 : 4500
      );
    }, delay);
  }
  return { start, finish };
})();

// Native same-origin PDF downloads (including the Sling gesture's synthetic click).
// Preserve native browser behavior on iOS and Android; saving completion is not observable.
document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
    return;
  const link = event.target instanceof Element ? event.target.closest("a[download][href]") : null;
  if (
    !link ||
    link.hidden ||
    link.matches(".report-download-link") ||
    link.getAttribute("aria-disabled") === "true"
  )
    return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || !url.pathname.toLowerCase().endsWith(".pdf")) return;
  const token = downloadIsland.start(link);
  downloadIsland.finish(token, true);
});

// Descarga de informes sin salir del portafolio, incluida la vista HTMLPreview.
document.addEventListener("click", async (event) => {
  const link =
    event.target instanceof Element ? event.target.closest(".report-download-link") : null;
  if (!link) return;
  if (link.getAttribute("aria-disabled") === "true") {
    event.preventDefault();
    return;
  }
  if (
    link.href.startsWith("data:") ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  if (link.getAttribute("aria-busy") === "true") return;
  const status = link.parentElement.querySelector(".download-status");
  link.setAttribute("aria-busy", "true");
  status.textContent = "Preparando descarga…";
  const islandToken = downloadIsland.start(link);
  try {
    // Sirve los informes desde el despliegue y conserva la URL autorizada para HTMLPreview.
    const preview = location.origin === "https://htmlpreview.github.io";
    const file = link.download;
    if (!Object.hasOwn(reportFiles, file) || link.href !== reportFiles[file])
      throw new Error("Unexpected report URL");
    const rawReport = reportFiles[file];
    const source = preview ? rawReport : new URL("./assets/" + file, location.href).href;
    const response = await fetch(source, {
      redirect: "error",
      credentials: preview ? "omit" : "same-origin",
    });
    if (!response.ok) throw new Error("Download failed");
    const blob = await response.blob();
    const signature = await blob.slice(0, 5).text();
    if (signature !== "%PDF-") throw new Error("Unexpected file format");
    const url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = link.download;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    status.textContent = "Descarga iniciada.";
    downloadIsland.finish(islandToken, true);
  } catch {
    status.textContent = "No se pudo descargar el informe. Inténtalo de nuevo.";
    downloadIsland.finish(islandToken, false);
  } finally {
    link.removeAttribute("aria-busy");
  }
});

// Carrusel local: reutiliza los proyectos y sus enlaces de descarga autorizados.
function initSecurityCarousel() {
  const grid = document.querySelector(".security-grid");
  if (!grid) return;
  const items = [...grid.querySelectorAll(".security-project")];
  if (items.length < 2) return;
  const stage = document.createElement("div");
  stage.className = "security-carousel-stage";
  stage.setAttribute("role", "group");
  stage.setAttribute("aria-label", "Seleccionar proyecto de ciberseguridad");
  const count = document.createElement("p");
  count.className = "security-carousel-count";
  count.setAttribute("aria-live", "polite");
  let active = 1;
  let start = null;
  let swiped = false;
  const cards = items.map((item, index) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "security-carousel-card";
    const image = item.querySelector("img").cloneNode(true);
    image.alt = "";
    image.loading = "eager";
    image.draggable = false;
    const label = document.createElement("span");
    label.textContent = item.querySelector("h2").textContent;
    card.append(image, label);
    card.addEventListener("click", () => {
      if (!swiped) select(index);
    });
    stage.append(card);
    return card;
  });

  function select(index) {
    active = (index + items.length) % items.length;
    for (const [i, card] of cards.entries()) {
      const offset = (i - active + items.length) % items.length;
      card.dataset.position = offset === 0 ? "center" : offset === 1 ? "right" : "left";
      card.setAttribute("aria-pressed", String(i === active));
      items[i].hidden = i !== active;
    }
    count.textContent =
      "Proyecto " + (active + 1) + " de " + items.length + " · Desliza para explorar";
    if (!reducedMotion.matches && items[active].animate) {
      items[active].animate(
        [
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" }
      );
    }
  }

  for (const direction of [-1, 1]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className =
      "button security-carousel-arrow " +
      (direction < 0 ? "security-carousel-prev" : "security-carousel-next");
    button.textContent = direction < 0 ? "‹" : "›";
    button.setAttribute("aria-label", direction < 0 ? "Proyecto anterior" : "Proyecto siguiente");
    button.addEventListener("click", () => select(active + direction));
    stage.append(button);
  }
  stage.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    select(active + (event.key === "ArrowLeft" ? -1 : 1));
    cards[active].focus({ preventScroll: true });
  });
  stage.addEventListener("pointerdown", (event) => {
    swiped = false;
    start = event.clientX;
  });
  stage.addEventListener("pointerup", (event) => {
    if (start !== null && Math.abs(event.clientX - start) > 35) {
      swiped = true;
      select(active + (event.clientX < start ? 1 : -1));
    }
    start = null;
  });
  stage.addEventListener("pointercancel", () => {
    start = null;
  });
  grid.prepend(stage, count);
  grid.classList.add("carousel-ready");
  select(active);
}
initSecurityCarousel();

// Año del pie de página, sin dependencias externas.
const footerYear = document.querySelector("#footer-year");
if (footerYear) footerYear.textContent = String(new Date().getFullYear());

// Local adaptations of Animated Content, Fade Content and Magnet.
function animateProjectOverview(page) {
  if (reducedMotion.matches) return;
  const heading = page.querySelector(".section-heading");
  heading.animate(
    [
      { opacity: 0, filter: "blur(5px)" },
      { opacity: 1, filter: "blur(0)" },
    ],
    {
      duration: 480,
      easing: "ease-out",
    }
  );
  const cards = [...page.querySelectorAll(".project:not([hidden])")];
  for (const [index, card] of cards.entries()) {
    card.animate(
      [
        { opacity: 0, transform: "translateY(20px) scale(.98)" },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
      {
        duration: 620,
        delay: index * 90,
        easing: "cubic-bezier(.16,1,.3,1)",
        fill: "backwards",
      }
    );
  }
}
for (const link of document.querySelectorAll("#proyectos .project-button")) {
  const glare = document.createElement("span");
  glare.className = "project-glare";
  glare.setAttribute("aria-hidden", "true");
  link.append(glare);
  const arrow = link.querySelector(".card-arrow");
  let motion;
  link.addEventListener("pointermove", (event) => {
    if (!arrow || reducedMotion.matches || event.pointerType !== "mouse") return;
    const rect = link.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 12;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * 12;
    motion?.cancel();
    motion = arrow.animate([{ translate: x + "px " + y + "px" }], {
      duration: 250,
      fill: "forwards",
      easing: "ease-out",
    });
  });
  link.addEventListener("pointerleave", () => {
    motion?.cancel();
  });
}

// Crosshair local inspirado en React Bits: movimiento interpolado, sin dependencias.
function initProjectCrosshair() {
  const page = document.querySelector("#proyectos");
  if (!page) return;
  const mobile = window.matchMedia("(pointer: coarse), (hover: none) and (any-pointer: coarse)");
  const layer = document.createElement("div");
  layer.className = "project-crosshair";
  layer.setAttribute("aria-hidden", "true");
  const horizontal = document.createElement("span");
  horizontal.className = "project-crosshair-x";
  const vertical = document.createElement("span");
  vertical.className = "project-crosshair-y";
  layer.append(horizontal, vertical);
  page.prepend(layer);
  let x = 0,
    y = 0,
    targetX = 0,
    targetY = 0,
    frame = 0;
  let visible = false,
    touching = false,
    lastTouch = 0;

  function draw() {
    horizontal.style.transform = "translateY(" + y + "px)";
    vertical.style.transform = "translateX(" + x + "px)";
  }
  function allowed() {
    return !page.hidden && !document.hidden && !reducedMotion.matches;
  }
  function hide() {
    visible = false;
    touching = false;
    layer.classList.remove("is-visible");
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function show() {
    if (visible) return;
    x = targetX;
    y = targetY;
    visible = true;
    layer.classList.add("is-visible");
    draw();
  }
  function tick(now) {
    frame = 0;
    if (!allowed()) return hide();
    if (mobile.matches && !touching && now - lastTouch > 400) {
      const b = page.getBoundingClientRect();
      const top = Math.max(0, -b.top);
      const bottom = Math.min(b.height, window.innerHeight - b.top);
      if (bottom > top && b.width > 0) {
        targetX = b.width * (0.5 + 0.43 * Math.sin(now / 2400));
        targetY = top + (bottom - top) * (0.5 + 0.42 * Math.sin(now / 3100));
        show();
      } else {
        visible = false;
        layer.classList.remove("is-visible");
      }
    }
    if (visible) {
      x += (targetX - x) * 0.18;
      y += (targetY - y) * 0.18;
      draw();
    }
    if (mobile.matches || (visible && Math.abs(targetX - x) + Math.abs(targetY - y) > 0.3)) {
      frame = requestAnimationFrame(tick);
    }
  }
  function schedule() {
    if (!allowed()) return hide();
    if (mobile.matches && !frame) frame = requestAnimationFrame(tick);
  }
  function track(event) {
    if (!allowed()) return;
    const touch = event.pointerType === "touch" || event.pointerType === "pen";
    if (touch && !mobile.matches) return;
    if (!touch && event.pointerType !== "mouse") return;
    if (touch && event.type === "pointermove" && !touching) return;
    if (touch) {
      touching = true;
      lastTouch = performance.now();
    }
    const bounds = page.getBoundingClientRect();
    targetX = Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
    targetY = Math.max(0, Math.min(bounds.height, event.clientY - bounds.top));
    show();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function release() {
    touching = false;
    lastTouch = performance.now();
    schedule();
  }
  page.addEventListener("pointermove", track, { passive: true });
  page.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "mouse") track(event);
    },
    { passive: true }
  );
  page.addEventListener("pointerleave", () => {
    if (mobile.matches) release();
    else hide();
  });
  window.addEventListener("pointerup", release, { passive: true });
  window.addEventListener("pointercancel", release, { passive: true });
  window.addEventListener("hashchange", () => {
    hide();
    schedule();
  });
  document.addEventListener("visibilitychange", () => {
    hide();
    schedule();
  });
  reducedMotion.addEventListener("change", () => {
    hide();
    schedule();
  });
  mobile.addEventListener("change", () => {
    hide();
    schedule();
  });
  schedule();
}
initProjectCrosshair();

// Scroll Expand: adaptación local al carrusel de Ciberseguridad.
function initSecurityScrollExpand() {
  const page = document.querySelector(".security-page");
  const stage = page?.querySelector(".security-carousel-stage");
  if (!stage) return;
  let frame = 0;

  function render() {
    frame = 0;
    if (page.hidden || reducedMotion.matches) {
      stage.classList.remove("scroll-expand-ready");
      return;
    }
    stage.classList.add("scroll-expand-ready");
    const distance = Math.max(80, Math.min(160, window.innerHeight * 0.18));
    const available = document.documentElement.scrollHeight - window.innerHeight;
    const progress = Math.max(
      0,
      Math.min(1, window.scrollY / Math.max(1, Math.min(distance, available)))
    );
    const eased = 1 - (1 - progress) ** 2;
    stage.style.setProperty("--security-expand-width", (84 + 16 * eased).toFixed(2) + "%");
    stage.style.setProperty("--security-expand-scale", (0.94 + 0.06 * eased).toFixed(3));
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("hashchange", schedule);
  reducedMotion.addEventListener("change", schedule);
  page.addEventListener("click", schedule);
  render();
}
initSecurityScrollExpand();

// Star Border global: conserva los controles originales y sus acciones.
function applyGlobalStarBorder() {
  const controls = document.querySelectorAll(
    "button, .button, .nav-links a, .nav-contact, .filters a, .card-arrow, .music-toggle, .footer-icon"
  );
  for (const control of controls) {
    if (control.closest(".site-header") || control.matches(".back-link")) continue;
    if (control.classList.contains("star-border-host")) continue;
    if (getComputedStyle(control).position === "static") control.style.position = "relative";
    control.classList.add("star-border-host");
    const border = document.createElement("span");
    border.className = "star-border-track";
    border.setAttribute("aria-hidden", "true");
    control.append(border);
  }
}
applyGlobalStarBorder();
window.addEventListener("hashchange", applyGlobalStarBorder);

// 3D Card Effect: perspectiva local de la tarjeta original de Tus Tareas Ya.
function initTaskPreviewTilt() {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const selector =
    '.project-button[data-project="tus-tareas-ya"] .task-illustration, #detail-visual .task-illustration';
  let activeArea = null;
  let frame = 0;
  let x = 0,
    y = 0;
  function clear(area) {
    if (!area) return;
    area.classList.remove("task-tilt-active");
    const card = area.querySelector(".task-preview");
    if (!card) return;
    card.style.transition = "transform 280ms ease-out";
    card.style.removeProperty("transform");
    for (const layer of card.querySelectorAll(".task-preview-caption, strong, ol")) {
      layer.style.removeProperty("transform");
    }
  }
  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clear(activeArea);
    activeArea = null;
  }
  function render() {
    frame = 0;
    if (!activeArea || !activeArea.isConnected) return reset();
    const card = activeArea.querySelector(".task-preview");
    if (!card) return;
    card.style.transform =
      "perspective(900px) rotateX(" + -y * 12 + "deg) rotateY(" + x * 12 + "deg) rotateZ(-3deg)";
    const depths = [16, 32, 22];
    [...card.querySelectorAll(".task-preview-caption, strong, ol")].forEach((layer, i) => {
      layer.style.transform = "translateZ(" + depths[i] + "px)";
    });
  }
  function track(event) {
    if (reducedMotion.matches) return;
    const touch = event.pointerType === "touch" || event.pointerType === "pen";
    if (!touch && (event.pointerType !== "mouse" || !finePointer.matches)) return;
    if (touch && event.type === "pointermove" && !activeArea) return;
    const area = event.target instanceof Element ? event.target.closest(selector) : null;
    if (!area || !area.querySelector(".task-preview")) return reset();
    if (activeArea !== area) {
      reset();
      activeArea = area;
      area.classList.add("task-tilt-active");
      const card = area.querySelector(".task-preview");
      card.style.transformStyle = "preserve-3d";
      card.style.transition = "transform 110ms ease-out";
      for (const layer of card.querySelectorAll(".task-preview-caption, strong, ol")) {
        layer.style.transition = "transform 220ms ease-out";
      }
    }
    const bounds = area.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    x = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width) * 2 - 1));
    y = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height) * 2 - 1));
    if (!frame) frame = requestAnimationFrame(render);
  }
  document.addEventListener("pointermove", track, { passive: true });
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "mouse") track(event);
    },
    { passive: true }
  );
  document.addEventListener(
    "pointerup",
    (event) => {
      if (event.pointerType !== "mouse") reset();
    },
    { passive: true }
  );
  document.addEventListener("pointerout", (event) => {
    if (
      activeArea &&
      event.target instanceof Node &&
      activeArea.contains(event.target) &&
      (!(event.relatedTarget instanceof Node) || !activeArea.contains(event.relatedTarget))
    )
      reset();
  });
  document.addEventListener("pointercancel", reset);
  window.addEventListener("hashchange", reset);
  reducedMotion.addEventListener("change", reset);
  finePointer.addEventListener("change", reset);
}
initTaskPreviewTilt();

// Globe 3D: visual local del inicio, sin dependencias ni conexiones externas.
function initHomeGlobe() {
  const hero = document.querySelector('[data-page="inicio"]');
  if (!hero || hero.querySelector(".home-globe")) return;
  const canvas = document.createElement("canvas");
  canvas.className = "home-globe";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  hero.prepend(canvas);
  const continents = [
    [
      [-168, 66],
      [-140, 70],
      [-112, 73],
      [-80, 75],
      [-53, 55],
      [-65, 45],
      [-82, 25],
      [-98, 18],
      [-117, 32],
      [-130, 54],
    ],
    [
      [-81, 12],
      [-62, 10],
      [-35, -6],
      [-48, -27],
      [-67, -55],
      [-74, -38],
      [-80, -5],
    ],
    [
      [-52, 60],
      [-72, 78],
      [-26, 83],
      [-18, 70],
    ],
    [
      [-10, 36],
      [-17, 15],
      [-8, 4],
      [12, -35],
      [31, -30],
      [44, -12],
      [50, 12],
      [33, 31],
      [18, 37],
    ],
    [
      [-10, 36],
      [-10, 58],
      [15, 72],
      [45, 70],
      [70, 75],
      [105, 77],
      [145, 70],
      [178, 63],
      [160, 48],
      [141, 34],
      [122, 19],
      [105, 6],
      [91, 23],
      [77, 8],
      [60, 26],
      [42, 40],
      [27, 35],
    ],
    [
      [112, -12],
      [140, -10],
      [154, -27],
      [146, -40],
      [118, -35],
    ],
    [
      [47, -13],
      [50, -25],
      [44, -26],
    ],
    [
      [130, 31],
      [145, 45],
      [142, 32],
    ],
    [
      [95, 5],
      [119, 7],
      [141, -7],
      [116, -10],
    ],
    [
      [-180, -70],
      [-90, -73],
      [0, -71],
      [90, -73],
      [180, -70],
      [180, -89],
      [-180, -89],
    ],
  ];
  function inside(lon, lat, poly) {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i],
        b = poly[j];
      if (a[1] > lat !== b[1] > lat && lon < ((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]) + a[0])
        hit = !hit;
    }
    return hit;
  }
  const rad = Math.PI / 180;
  const dots = [];
  for (let lat = -86; lat <= 86; lat += 2.6) {
    const step = 2.6 / Math.max(0.15, Math.cos(lat * rad));
    for (let lon = -180; lon < 180; lon += step) {
      if (continents.some((p) => inside(lon, lat, p))) dots.push([lon * rad, lat * rad]);
    }
  }
  let size = 0,
    frame = 0,
    angle = 74 * rad,
    last = 0;
  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    size = box.width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  function draw() {
    if (!size) return;
    const mid = size / 2,
      r = size * 0.43;
    const light = document.documentElement.dataset.theme === "light";
    ctx.clearRect(0, 0, size, size);
    const halo = ctx.createRadialGradient(mid, mid, r * 0.87, mid, mid, r * 1.16);
    halo.addColorStop(0, "#74cdb300");
    halo.addColorStop(0.55, "#75d5b42c");
    halo.addColorStop(1, "#75d5b400");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);
    const ocean = ctx.createRadialGradient(mid - r * 0.35, mid - r * 0.4, r * 0.05, mid, mid, r);
    ocean.addColorStop(0, light ? "#f8fff9" : "#376b5f");
    ocean.addColorStop(0.7, light ? "#c3e2d4" : "#142f2a");
    ocean.addColorStop(1, light ? "#8cbda9" : "#091c19");
    ctx.beginPath();
    ctx.arc(mid, mid, r, 0, Math.PI * 2);
    ctx.fillStyle = ocean;
    ctx.fill();
    const tilt = 0.18;
    function project(lon, lat) {
      const a = lon + angle,
        cl = Math.cos(lat),
        x = cl * Math.sin(a),
        y = Math.sin(lat),
        z = cl * Math.cos(a);
      return [
        mid + r * x,
        mid - r * (y * Math.cos(tilt) - z * Math.sin(tilt)),
        y * Math.sin(tilt) + z * Math.cos(tilt),
      ];
    }
    for (const [lon, lat] of dots) {
      const [x, y, z] = project(lon, lat);
      if (z <= 0) continue;
      ctx.fillStyle = (light ? "rgba(22,105,80," : "rgba(150,232,199,") + (0.18 + 0.72 * z) + ")";
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.55, size * 0.0021), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = light ? "#438d7966" : "#9ee3ce66";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mid, mid, r, 0, Math.PI * 2);
    ctx.stroke();
    const [x, y, z] = project(-77.28 * rad, 1.21 * rad);
    if (z > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#b9ffe54a";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = light ? "#126e51" : "#f0fff7";
      ctx.fill();
    }
  }
  const mobileGlobe = window.matchMedia(
    "(pointer: coarse), (hover: none) and (any-pointer: coarse)"
  );
  function canAnimate() {
    if (hero.hidden || document.hidden || reducedMotion.matches) return false;
    const b = hero.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < window.innerHeight;
  }
  function tick(now) {
    frame = 0;
    if (!canAnimate()) {
      last = 0;
      return;
    }
    if (!size) resize();
    if (last)
      angle =
        (angle + Math.min(now - last, 180) * (mobileGlobe.matches ? 0.00038 : 0.00011)) %
        (2 * Math.PI);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    if (!canAnimate()) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      return;
    }
    if (!size) resize();
    if (!frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(sync).observe(hero);
  }
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      resize();
      sync();
    }).observe(canvas);
  }
  window.addEventListener(
    "resize",
    () => {
      resize();
      sync();
    },
    { passive: true }
  );
  window.addEventListener("scroll", sync, { passive: true });
  window.addEventListener("pageshow", sync);
  window.addEventListener("hashchange", () => {
    if (!hero.hidden) resize();
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("portfolio-theme-change", draw);
  reducedMotion.addEventListener("change", sync);
  mobileGlobe.addEventListener("change", sync);
  resize();
  sync();
}
initHomeGlobe();

// Text Hover Effect: contorno degradado localizado bajo el cursor, solo en el título.
function initHeroTextHover() {
  const title = document.querySelector('[data-page="inicio"] #hero-title');
  if (!title || title.querySelector(".hero-title-glow")) return;
  const layer = document.createElement("span");
  layer.className = "hero-title-glow";
  layer.setAttribute("aria-hidden", "true");
  for (const node of [...title.childNodes]) layer.append(node.cloneNode(true));
  title.append(layer);
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  function reset() {
    title.classList.remove("hero-title-hovering");
  }
  function track(event) {
    if (reducedMotion.matches) return;
    const touch = event.pointerType === "touch" || event.pointerType === "pen";
    if (!touch && (event.pointerType !== "mouse" || !fine.matches)) return;
    if (touch && event.type === "pointermove" && !title.classList.contains("hero-title-hovering"))
      return;
    const bounds = title.getBoundingClientRect();
    title.style.setProperty("--title-glow-x", event.clientX - bounds.left + "px");
    title.style.setProperty("--title-glow-y", event.clientY - bounds.top + "px");
    title.classList.add("hero-title-hovering");
  }
  title.addEventListener("pointermove", track, { passive: true });
  title.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "mouse") track(event);
    },
    { passive: true }
  );
  title.addEventListener(
    "pointerup",
    (event) => {
      if (event.pointerType !== "mouse") reset();
    },
    { passive: true }
  );
  title.addEventListener("pointerleave", reset);
  title.addEventListener("pointercancel", reset);
  window.addEventListener("hashchange", reset);
  reducedMotion.addEventListener("change", reset);
  fine.addEventListener("change", reset);
}
initHeroTextHover();

// Compare Slider: local theme selector, native range for touch and keyboard.
function initThemeCompare() {
  const root = document.documentElement;
  const control = document.querySelector(".theme-switch");
  const range = document.querySelector("#theme-compare-range");
  if (!control || !range) return;
  const moon = control.querySelector(".theme-moon");
  const sun = control.querySelector(".theme-sun");
  const meta = document.querySelector('meta[name="theme-color"]');
  const track = control.querySelector(".theme-compare");
  let transition = null;
  let dragging = false;
  function position(value) {
    range.value = String(value);
    track.style.setProperty("--theme-split", value + "%");
    range.setAttribute("aria-valuetext", value >= 50 ? "Claro" : "Oscuro");
  }
  function apply(theme) {
    root.dataset.theme = theme;
    position(theme === "light" ? 78 : 22);
    moon.setAttribute("aria-pressed", String(theme === "dark"));
    sun.setAttribute("aria-pressed", String(theme === "light"));
    if (meta) meta.content = theme === "light" ? "#eff7f2" : "#102621";
    try {
      localStorage.setItem("ronal-theme", theme);
    } catch {}
    document.dispatchEvent(new Event("portfolio-theme-change"));
  }
  function choose(theme) {
    if (root.dataset.theme === theme) {
      apply(theme);
      return;
    }
    if (transition) {
      transition.skipTransition();
      transition = null;
    }
    if (!reducedMotion.matches && typeof document.startViewTransition === "function") {
      root.classList.toggle("theme-wipe-light", theme === "light");
      root.classList.toggle("theme-wipe-dark", theme === "dark");
      const current = document.startViewTransition(() => apply(theme));
      transition = current;
      current.finished
        .catch(() => {})
        .finally(() => {
          if (transition === current) {
            transition = null;
            root.classList.remove("theme-wipe-light", "theme-wipe-dark");
          }
        });
    } else {
      apply(theme);
    }
  }
  range.addEventListener("pointerdown", () => {
    dragging = true;
    track.classList.add("is-dragging");
  });
  range.addEventListener("input", () => {
    position(Number(range.value));
  });
  function finish() {
    if (!dragging) return;
    dragging = false;
    track.classList.remove("is-dragging");
    choose(Number(range.value) >= 50 ? "light" : "dark");
  }
  range.addEventListener("change", () => {
    if (dragging) finish();
    else choose(Number(range.value) >= 50 ? "light" : "dark");
  });
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", () => {
    dragging = false;
    track.classList.remove("is-dragging");
    position(root.dataset.theme === "light" ? 78 : 22);
  });
  range.addEventListener("keydown", (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", " ", "Enter"].includes(
        event.key
      )
    )
      return;
    event.preventDefault();
    choose(
      ["ArrowLeft", "ArrowDown", "Home"].includes(event.key)
        ? "dark"
        : ["ArrowRight", "ArrowUp", "End"].includes(event.key)
          ? "light"
          : root.dataset.theme === "light"
            ? "dark"
            : "light"
    );
  });
  moon.addEventListener("click", () => choose("dark"));
  sun.addEventListener("click", () => choose("light"));
  apply(root.dataset.theme === "light" ? "light" : "dark");
}
initThemeCompare();
