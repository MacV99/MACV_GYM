/* ── GYM TRACKER · lógica cliente ──
   Archivo aparte (antes iba inline con define:vars) → Astro lo empaqueta y el
   navegador lo cachea, en vez de re-descargar catálogo + lógica en cada visita. */
import { ASSET_BY_KEY, ASSET_BY_NAME } from "../data/exercise-map.js";
import { CATALOG } from "../data/exercise-catalog.js";
import {
  UI,
  GROUP_LABELS,
  GROUP_MUSCLES,
  EQUIPO_META,
  EQUIPOS,
} from "../data/i18n.js";

const API_URL =
  "https://script.google.com/macros/s/AKfycbwAzgf3dkXJLt0Yhh9l93sBkL1GVhwZ8jekaj6kVT8D_m2QLNXvw3UNc-aCGuJR135KCA/exec";

/* ── EXERCISE ASSETS (ilustraciones @bryllim/workout-guide, CC BY-SA 4.0) ── */
function normKey(str) {
  return String(str ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/* ── I18N RUNTIME (idioma compartido con el layout via localStorage + evento) ── */
const LANG_KEY = "macv_lang";
let LANG = (() => {
  try {
    return localStorage.getItem(LANG_KEY) === "es" ? "es" : "en";
  } catch {
    return "en";
  }
})();
const t = (k) => UI[LANG][k] ?? k;

/* ── CATÁLOGO (índices cliente) ── */
const CAT_BY_SLUG = Object.fromEntries(CATALOG.map((x) => [x.slug, x]));
// músculos únicos (orden de aparición) para los chips del selector
const MUSCLES = [];
const MUSCLE_LABEL = {};
for (const x of CATALOG) {
  if (!MUSCLE_LABEL[x.muscle]) {
    MUSCLE_LABEL[x.muscle] = { en: x.muscle, es: x.muscleEs };
    MUSCLES.push(x.muscle);
  }
}

function resolveAssetSlug(nombre, equipo) {
  const byKey = ASSET_BY_KEY[`${normKey(nombre)}|${normKey(equipo)}`];
  if (byKey) return byKey;
  return ASSET_BY_NAME[normKey(nombre)] ?? null;
}

/* ── ETIQUETAS BILINGÜES ── */
function catItemFor(ej) {
  const slug = resolveAssetSlug(ej.nombre, ej.equipo);
  return slug ? CAT_BY_SLUG[slug] ?? null : null;
}
// nombre oficial en el idioma activo; si no está en catálogo, se muestra crudo
function displayName(ej) {
  const it = catItemFor(ej);
  return it ? it[LANG] : ej.nombre;
}
function groupLabel(id, nombre) {
  return GROUP_LABELS[id]?.[LANG] ?? nombre ?? id;
}
function equipMeta(token) {
  return (
    EQUIPO_META[normKey(token)] ?? { en: token, es: token, icon: "bi-dot" }
  );
}
function equipLabel(token) {
  return equipMeta(token)[LANG];
}

function buildFigureHtml(ej) {
  const slug = resolveAssetSlug(ej.nombre, ej.equipo);
  if (!slug) return "";
  return `
    <div class="card-figure" data-slug="${slug}" aria-hidden="true">
      <img class="card-figure-img" src="/exercises/${slug}/frame-1.webp"
           alt="" loading="lazy" decoding="async" width="320" height="320">
    </div>
  `;
}

/* ── FIGURE ANIMATION (tap corto = demo del movimiento por frames) ── */
const figPreload = new Set(); // slugs ya precargados (frames 2,3)

function preloadFrames(slug) {
  if (figPreload.has(slug)) return;
  figPreload.add(slug);
  [2, 3].forEach((n) => {
    const im = new Image();
    im.src = `/exercises/${slug}/frame-${n}.webp`;
  });
}

function animateFigure(card) {
  playFig(card.querySelector(".card-figure"));
}

function playFig(fig) {
  const img = fig?.querySelector(".card-figure-img");
  if (!fig || !img || fig.dataset.animating) return;
  const slug = fig.dataset.slug;
  if (!slug) return;

  fig.dataset.animating = "1";
  fig.classList.add("figure-playing");
  // ida y vuelta ×2: pose inicial → fases → inicio, se ve como el gesto
  const seq = [2, 3, 2, 1, 2, 3, 2, 1];
  let i = 0;
  const step = () => {
    if (i >= seq.length) {
      img.src = `/exercises/${slug}/frame-1.webp`;
      fig.classList.remove("figure-playing");
      delete fig.dataset.animating;
      return;
    }
    img.src = `/exercises/${slug}/frame-${seq[i++]}.webp`;
    setTimeout(step, 300);
  };
  step();
}

/* ── CONSTANTS ── */
const CACHE_KEY = "macv_gym_v1";

/* ── CACHE ── */
let gymData = null;
// grupo activo del selector: null = sin inicializar, "" = ninguno (mobile), "todos" = all, o id
let currentGroup = null;

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY));
  } catch {
    return null;
  }
}

function writeCache(grupos) {
  gymData = grupos;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(grupos));
  } catch {}
}

function updateCacheExercise(grupoId, oldNombre, patch) {
  if (!gymData) return;
  const g = gymData.find((g) => g.id === grupoId);
  const ej = g?.ejercicios.find((e) => e.nombre === oldNombre);
  if (ej) {
    Object.assign(ej, patch);
    writeCache(gymData);
  }
}

function addCacheExercise(grupoId, ej) {
  if (!gymData) return;
  const g = gymData.find((g) => g.id === grupoId);
  if (g) {
    g.ejercicios.push(ej);
    writeCache(gymData);
  }
}

function slug(equipo) {
  return equipo.replace("á", "a");
}

function slugify(str) {
  return (
    str
      .trim()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "grupo-" + Date.now()
  );
}

/* ── COMBO PORTAL ── */
let activePortal = null;

function getComboOptions(type) {
  if (type === "equipo") return EQUIPOS.map((e) => ({ value: e, label: e }));
  if (type === "grupo")
    return (gymData || []).map((g) => ({
      value: g.id,
      label: groupLabel(g.id, g.nombre),
    }));
  return [];
}

function openComboPortal(input, showAll = false) {
  closeComboPortal();

  const combo = input.closest(".combo-field");
  const type = combo?.dataset.type;
  const options = getComboOptions(type);
  const q = showAll ? "" : input.value.trim().toLowerCase();
  const filtered = options.filter((o) => o.label.toLowerCase().includes(q));
  const exact = options.some(
    (o) => o.label.toLowerCase() === input.value.trim().toLowerCase(),
  );

  let html = filtered
    .map(
      (o) =>
        `<div class="combo-opt" data-value="${o.value}" data-label="${o.label}">${o.label}</div>`,
    )
    .join("");

  if (input.value.trim() && !exact) {
    const val =
      type === "grupo" ? slugify(input.value.trim()) : input.value.trim();
    html =
      `<div class="combo-opt combo-opt-create" data-value="${val}" data-label="${input.value.trim()}">+ Crear &ldquo;${input.value.trim()}&rdquo;</div>` +
      html;
  }

  if (!html) return;

  const rect = input.getBoundingClientRect();
  const portal = document.createElement("div");
  portal.className = "combo-portal";
  portal.style.top = rect.bottom + 4 + "px";
  portal.style.left = rect.left + "px";
  portal.style.width = rect.width + "px";
  portal.innerHTML = html;
  document.body.appendChild(portal);
  activePortal = { portal, input };

  portal.addEventListener("mousedown", (e) => {
    const opt = e.target.closest(".combo-opt");
    if (!opt) return;
    e.preventDefault();
    applyComboOption(input, opt.dataset.value, opt.dataset.label);
  });
}

function applyComboOption(input, value, label) {
  const combo = input.closest(".combo-field");
  const hidden = combo?.querySelector("[data-combo-hidden]");
  input.value = label;
  if (hidden) hidden.value = value;

  // If creating a new grupo, add panel + option to DOM
  if (
    combo?.dataset.type === "grupo" &&
    gymData &&
    !gymData.find((g) => g.id === value)
  ) {
    const newGrupo = { id: value, nombre: label, ejercicios: [] };
    gymData.push(newGrupo);
    writeCache(gymData);

    document.getElementById("panels")?.insertAdjacentHTML(
      "beforeend",
      `
      <div id="${value}" class="muscle-panel" role="tabpanel">
        <div class="exercise-grid flex-column"></div>
      </div>
    `,
    );

    const select = document.getElementById("grupo-select");
    select?.insertAdjacentHTML(
      "beforeend",
      `<option value="${value}">${label}</option>`,
    );

    const count = document.getElementById("eyebrow-count");
    const total = gymData.reduce((s, g) => s + g.ejercicios.length, 0);
    if (count)
      count.textContent = `${gymData.length} ${t("groups_word")} · ${total} ${t("exercises_word")}`;
  }

  closeComboPortal();
}

function closeComboPortal() {
  if (activePortal) {
    activePortal.portal.remove();
    activePortal = null;
  }
}

// Focus → select all text + show all options
document.addEventListener("focusin", (e) => {
  const input = e.target.closest(".combo-input");
  if (!input) return;
  input.select();
  openComboPortal(input, true);
});

// Typing → filter options (show "Crear X" if no match)
document.addEventListener("input", (e) => {
  const input = e.target.closest(".combo-input");
  if (!input) return;
  const hidden = input
    .closest(".combo-field")
    ?.querySelector("[data-combo-hidden]");
  if (hidden) hidden.value = input.value.trim();
  openComboPortal(input, false);
});

// Click outside → close portal
document.addEventListener("mousedown", (e) => {
  if (
    !e.target.closest(".combo-field") &&
    !e.target.closest(".combo-portal")
  ) {
    closeComboPortal();
  }
});

/* ── BUILD CARD ── */
// GSheets devuelve celdas tipeadas como fecha en formato ISO (ej. "2026-05-07T05:00:00.000Z").
// El peso nunca es una fecha → lo tratamos como vacío para no mostrar basura.
function cleanPeso(v) {
  if (v == null || v === "") return null;
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  return s;
}

function buildMetricsHtml(ej) {
  const peso = cleanPeso(ej.peso);
  const pesoVal = peso
    ? `${peso}${ej.unidad ? " " + ej.unidad : ""}`
    : "—";
  return `
    <div class="metric flex-column">
      <span class="metric-val">${ej.series ?? "—"}</span>
      <span class="metric-lbl">${t("lbl_sets")}</span>
    </div>
    <div class="metric flex-column">
      <span class="metric-val">${ej.reps ?? "—"}</span>
      <span class="metric-lbl">${t("lbl_reps")}</span>
    </div>
    <div class="metric flex-column">
      <span class="metric-val">${pesoVal}</span>
      <span class="metric-lbl">${t("lbl_weight")}</span>
    </div>
  `;
}

// escapa comillas para atributos HTML (nombres oficiales pueden traer comillas, p.ej. Captain's)
function attr(v) {
  return String(v ?? "").replace(/"/g, "&quot;");
}

function buildCard(grupoId, grupoNombre, ej) {
  const s = slug(ej.equipo);
  const meta = equipMeta(ej.equipo);
  return `
    <article
      class="exercise-card flex-column equipo-${s}"
      data-grupo="${attr(grupoId)}"
      data-nombre="${attr(ej.nombre)}"
      data-unidad="${attr(ej.unidad ?? "")}"
    >
      <div class="card-top flex-column">
        <div class="card-top-row flex-row">
          <span class="card-grupo">${groupLabel(grupoId, grupoNombre)}</span>
          <div class="card-top-right flex-row">
            <span class="badge badge-${s} flex-row"><i class="bi ${meta.icon}"></i>${equipLabel(ej.equipo)}</span>
            <button type="button" class="drag-handle" aria-label="${t("reorder_aria")}" tabindex="-1">
              <i class="bi bi-grip-vertical"></i>
            </button>
          </div>
        </div>
        ${buildFigureHtml(ej)}
        <h4>${displayName(ej)}</h4>
      </div>
      <div class="card-metrics flex-row">${buildMetricsHtml(ej)}</div>
    </article>
  `;
}

/* ── MODAL (crear/editar con selector de catálogo) ── */
const modal = document.getElementById("modal-create");
const catPicker = document.getElementById("cat-picker");
const catDetail = document.getElementById("cat-detail");
const catSearch = document.getElementById("cat-search");
const catResults = document.getElementById("cat-results");
const catMuscles = document.getElementById("cat-muscles");
const catSelImg = document.getElementById("cat-selected-img");
const catSelFig = document.getElementById("cat-selected-fig");
const catSelName = document.getElementById("cat-selected-name");
const catSelEquip = document.getElementById("cat-selected-equip");
const modalForm = document.getElementById("form-create-modal");
const modalTitle = document.getElementById("modal-title");
const submitBtn = document.getElementById("btn-submit-modal");
const fieldGrupo = document.getElementById("field-grupo");

let modalMode = "create";
let editCard = null;
let selected = null; // { slug, nombre (EN oficial), equipo (token) }
let muscleFilter = "all";

function renderMuscleChips() {
  catMuscles.innerHTML = [
    `<button type="button" class="cat-chip" data-muscle="all" aria-pressed="${muscleFilter === "all"}">${t("all_muscles")}</button>`,
    ...MUSCLES.map(
      (m) =>
        `<button type="button" class="cat-chip" data-muscle="${m}" aria-pressed="${muscleFilter === m}">${MUSCLE_LABEL[m][LANG]}</button>`,
    ),
  ].join("");
}

function renderCatResults() {
  const q = normKey(catSearch.value);
  const list = CATALOG.filter((x) => {
    if (muscleFilter !== "all" && x.muscle !== muscleFilter) return false;
    if (!q) return true;
    return normKey(x.en).includes(q) || normKey(x.es).includes(q);
  }).slice(0, 120);

  if (!list.length) {
    catResults.innerHTML = `<p class="cat-empty">${t("no_results")}</p>`;
    return;
  }
  catResults.innerHTML = list
    .map(
      (x) => `
    <button type="button" class="cat-result" data-slug="${x.slug}">
      <img src="/exercises/${x.slug}/frame-1.webp" alt="" loading="lazy" decoding="async" width="320" height="320">
      <span class="cat-result-name">${x[LANG]}</span>
      <span class="cat-result-equip">${equipLabel(x.equipTok)}</span>
    </button>`,
    )
    .join("");
}

function selectCatItem(slugv) {
  const it = CAT_BY_SLUG[slugv];
  if (!it) return;
  selected = { slug: it.slug, nombre: it.en, equipo: it.equipTok };
  modalForm.elements.nombre.value = it.en;
  modalForm.elements.equipo.value = it.equipTok;
  modalForm.elements.slug.value = it.slug;
  catSelImg.src = `/exercises/${it.slug}/frame-1.webp`;
  catSelFig.dataset.slug = it.slug;
  catSelFig.classList.add("card-figure");
  catSelName.textContent = it[LANG];
  catSelEquip.innerHTML = `<i class="bi ${equipMeta(it.equipTok).icon}"></i>${equipLabel(it.equipTok)}`;
  preloadFrames(it.slug);
  catPicker.hidden = true;
  catDetail.hidden = false;
  submitBtn.disabled = false;
  playFig(catSelFig);
}

function clearSelection() {
  selected = null;
  modalForm.elements.nombre.value = "";
  modalForm.elements.equipo.value = "";
  modalForm.elements.slug.value = "";
  catDetail.hidden = true;
  catPicker.hidden = false;
  submitBtn.disabled = true;
  catSearch.value = "";
  catSearch.placeholder = t("ph_search");
  muscleFilter = "all";
  renderMuscleChips();
  renderCatResults();
}

function setSubmitLabel(key) {
  const span = submitBtn.querySelector("span");
  span.dataset.i18n = key;
  span.textContent = t(key);
}

function showModal() {
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  modal.querySelector(".modal-box")?.focus();
}

function closeModal() {
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = "";
  closeComboPortal();
}

function openModal() {
  // crear
  if (!modal) return;
  modalMode = "create";
  editCard = null;
  modalTitle.dataset.i18n = "modal_title";
  modalTitle.textContent = t("modal_title");
  setSubmitLabel("btn_create");
  modalForm.reset();
  fieldGrupo.hidden = false;
  const gc = modal.querySelector(".combo-field[data-type=grupo]");
  if (gc) {
    gc.querySelector(".combo-input").value = "";
    gc.querySelector(".combo-input").placeholder = t("ph_group");
    gc.querySelector("[data-combo-hidden]").value = "";
  }
  clearSelection();
  showModal();
}

function openEditModal(card) {
  // editar (grupo fijo)
  if (!modal) return;
  modalMode = "edit";
  editCard = card;
  modalTitle.dataset.i18n = "edit_title";
  modalTitle.textContent = t("edit_title");
  setSubmitLabel("btn_save");
  modalForm.reset();
  fieldGrupo.hidden = true;

  const grupoId = card.dataset.grupo;
  const oldNombre = card.dataset.nombre;
  const g = (gymData || []).find((x) => x.id === grupoId);
  const ej =
    g?.ejercicios.find((e) => e.nombre === oldNombre) ??
    { nombre: oldNombre, equipo: "", series: "", reps: "", peso: "" };

  modalForm.elements.grupo_id.value = grupoId;
  modalForm.elements.series.value = ej.series ?? "";
  modalForm.elements.reps.value = ej.reps ?? "";
  modalForm.elements.peso.value = cleanPeso(ej.peso) ?? "";

  const it = catItemFor(ej);
  if (it) {
    selectCatItem(it.slug);
  } else {
    selected = { slug: null, nombre: ej.nombre, equipo: ej.equipo };
    modalForm.elements.nombre.value = ej.nombre;
    modalForm.elements.equipo.value = ej.equipo;
    catSelImg.removeAttribute("src");
    catSelFig.dataset.slug = "";
    catSelName.textContent = ej.nombre;
    catSelEquip.innerHTML = `<i class="bi ${equipMeta(ej.equipo).icon}"></i>${equipLabel(ej.equipo)}`;
    catPicker.hidden = true;
    catDetail.hidden = false;
    submitBtn.disabled = false;
  }
  showModal();
}

// eventos del picker
catSearch?.addEventListener("input", renderCatResults);
catMuscles?.addEventListener("click", (e) => {
  const chip = e.target.closest(".cat-chip");
  if (!chip) return;
  muscleFilter = chip.dataset.muscle;
  renderMuscleChips();
  renderCatResults();
});
catResults?.addEventListener("click", (e) => {
  const r = e.target.closest(".cat-result");
  if (r) selectCatItem(r.dataset.slug);
});
document.getElementById("cat-change")?.addEventListener("click", () => {
  clearSelection();
  catSearch.focus();
});
catSelFig?.addEventListener("click", () => playFig(catSelFig));

modal?.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});
modal
  ?.querySelectorAll(".btn-modal-close")
  .forEach((btn) => btn.addEventListener("click", closeModal));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (activePortal) closeComboPortal();
    else if (!modal?.hidden) closeModal();
  }
});
window.addEventListener("gym:open-create", openModal);

/* ── PILLS ── */
function showPill(msg, type = "ok") {
  const pill = document.createElement("div");
  pill.className = `gym-pill gym-pill-${type} flex-row`;
  pill.innerHTML = `<i class="bi ${type === "ok" ? "bi-check-circle-fill" : "bi-exclamation-circle-fill"}"></i>${msg}`;
  document.getElementById("gym-pills").appendChild(pill);
  setTimeout(() => {
    pill.classList.add("gym-pill-out");
    pill.addEventListener("animationend", () => pill.remove(), {
      once: true,
    });
  }, 2500);
}

/* ── API ── */
/* Clave de escritura: el Apps Script rechaza POST sin la clave correcta
   ("unauthorized"). Se pide una vez y queda guardada en este dispositivo. */
const WRITE_KEY = "macv_gym_key";

function getWriteKey() {
  try {
    return localStorage.getItem(WRITE_KEY) || "";
  } catch {
    return "";
  }
}

async function postData(payload, retried = false) {
  const res = await fetch(API_URL, {
    method: "POST",
    mode: "cors",
    redirect: "follow",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ ...payload, key: getWriteKey() }),
  });
  const json = await res.json().catch(() => ({}));
  if (json.error === "unauthorized" && !retried) {
    const key = prompt(t("key_prompt"));
    if (key) {
      try {
        localStorage.setItem(WRITE_KEY, key.trim());
      } catch {}
      return postData(payload, true);
    }
  }
  if (!res.ok || !json.ok)
    throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

function submitModal() {
  if (!selected || !selected.nombre) return;
  const series = Number(modalForm.elements.series.value);
  const reps = Number(modalForm.elements.reps.value);
  const peso = modalForm.elements.peso.value.trim() || null;

  if (modalMode === "edit" && editCard) {
    const grupoId = editCard.dataset.grupo;
    const oldNombre = editCard.dataset.nombre;
    updateCacheExercise(grupoId, oldNombre, {
      nombre: selected.nombre,
      equipo: selected.equipo,
      series,
      reps,
      peso,
    });
    closeModal();
    if (gymData) renderGrupos(gymData);
    postData({
      action: "update",
      grupo_id: grupoId,
      old_nombre: oldNombre,
      nombre: selected.nombre,
      equipo: selected.equipo,
      series,
      reps,
      peso,
    })
      .then(() => showPill(t("pill_edited")))
      .catch(() => showPill(t("pill_err_save"), "err"));
    return;
  }

  // crear
  const grupoId = modalForm.elements.grupo_id.value;
  const grupoNombre =
    modal.querySelector("[data-type='grupo'] .combo-input")?.value.trim() ||
    grupoId;
  if (!grupoId) return;
  const ej = {
    nombre: selected.nombre,
    equipo: selected.equipo,
    series,
    reps,
    peso,
    unidad: null,
  };
  addCacheExercise(grupoId, ej);
  closeModal();
  if (gymData) renderGrupos(gymData);
  postData({
    action: "create",
    grupo_id: grupoId,
    grupo_nombre: grupoNombre,
    ...ej,
  })
    .then(() => showPill(t("pill_created")))
    .catch(() => showPill(t("pill_err_create"), "err"));
}

/* ── DATA ── */
function fetchJSONP(url) {
  return new Promise((resolve, reject) => {
    const cb = "_gym_" + Date.now();
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, 10000);
    function cleanup() {
      clearTimeout(timer);
      delete window[cb];
      script.remove();
    }
    window[cb] = (data) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("load failed"));
    };
    script.src = `${url}?callback=${cb}`;
    document.head.appendChild(script);
  });
}

function isDesktop() {
  return window.matchMedia("(min-width: 750px)").matches;
}

// aplica el estado del grupo activo: paneles activos, modo drag, colapso (mobile) y hint
function applyGroupUI(val) {
  const panelsEl = document.getElementById("panels");
  const tracker = document.getElementById("tracker");
  const hint = document.getElementById("tracker-hint");
  const showAll = val === "todos";
  const noneSel = val === "" || val == null;

  panelsEl.classList.toggle("mode-single", !showAll && !noneSel);
  // colapsa la cabecera al elegir grupo (los estilos solo aplican en mobile)
  tracker.classList.toggle("mode-collapsed", !noneSel);
  // estado inicial sin grupo: centra el bloque verticalmente (mobile)
  tracker.classList.toggle("mode-intro", noneSel);
  if (hint) hint.hidden = !noneSel;
  document.querySelectorAll(".muscle-panel").forEach((p) => {
    p.classList.toggle("active", showAll || p.id === val);
  });
}

function renderGrupos(grupos) {
  const panelsEl = document.getElementById("panels");
  const select = document.getElementById("grupo-select");

  // inicializa/valida el grupo activo (mobile arranca sin selección; desktop en "todos")
  if (currentGroup === null) currentGroup = isDesktop() ? "todos" : "";
  if (
    currentGroup &&
    currentGroup !== "todos" &&
    !grupos.some((g) => g.id === currentGroup)
  ) {
    currentGroup = isDesktop() ? "todos" : "";
  }

  const showAll = currentGroup === "todos";
  const noneSel = currentGroup === "";

  const total = grupos.reduce((s, g) => s + g.ejercicios.length, 0);
  document.getElementById("eyebrow-count").textContent =
    `${grupos.length} ${t("groups_word")} · ${total} ${t("exercises_word")}`;

  select.disabled = false;
  select.innerHTML =
    `<option value=""${noneSel ? " selected" : ""} hidden>${t("pick_group")}</option>` +
    `<option value="todos"${showAll ? " selected" : ""}>${t("all")}</option>` +
    grupos
      .map(
        (g) =>
          `<option value="${g.id}"${g.id === currentGroup ? " selected" : ""}>${groupLabel(g.id, g.nombre)}</option>`,
      )
      .join("");

  panelsEl.innerHTML = grupos
    .map(
      (g) => `
    <div id="${g.id}" class="muscle-panel${showAll || g.id === currentGroup ? " active" : ""}" role="tabpanel">
      <div class="exercise-grid flex-column">
        ${sortByOrden(g.ejercicios)
          .map((ej) => buildCard(g.id, g.nombre, ej))
          .join("")}
      </div>
    </div>
  `,
    )
    .join("");

  applyGroupUI(currentGroup);
  syncCustomSelect();
}

function sortByOrden(ejercicios) {
  return ejercicios
    .map((ej, i) => ({ ej, i }))
    .sort((a, b) => (a.ej.orden ?? a.i) - (b.ej.orden ?? b.i))
    .map((x) => x.ej);
}

async function loadData() {
  const panelsEl = document.getElementById("panels");
  const select = document.getElementById("grupo-select");

  const cached = readCache();
  if (cached) {
    writeCache(cached);
    renderGrupos(cached);
  } else {
    panelsEl.innerHTML = `<p class="tracker-loading">${t("loading")}</p>`;
    select.disabled = true;
  }

  const grupos = await fetchJSONP(API_URL);
  const changed = JSON.stringify(grupos) !== JSON.stringify(gymData);
  writeCache(grupos);
  if (!cached || changed) safeRender(grupos);
}

/* ── CONTEXT MENU PORTAL ── */
let activeContextMenu = null;

function showContextMenu(card, x, y) {
  // dedupe: si el timer de long-press y el contextmenu nativo disparan casi
  // a la vez (típico en el primer press tras recargar), el segundo llamado
  // borraría y recrearía el menú → titileo. Ignorar si ya hay uno abierto
  // para la misma card.
  if (activeContextMenu && activeContextMenu.card === card) return;
  closeContextMenu();
  const menu = document.createElement("div");
  menu.className = "card-context-menu flex-column";
  menu.innerHTML = `
    <button class="ctx-btn flex-row ctx-edit"><i class="bi bi-pencil-fill"></i>${t("btn_edit")}</button>
    <button class="ctx-btn flex-row ctx-delete"><i class="bi bi-trash3-fill"></i>${t("btn_delete")}</button>
  `;
  document.body.appendChild(menu);

  const mW = 160,
    mH = 88;
  let top = y + 10;
  let left = x - mW / 2;
  if (top + mH > window.innerHeight - 8) top = y - mH - 10;
  if (left < 8) left = 8;
  if (left + mW > window.innerWidth - 8) left = window.innerWidth - mW - 8;
  menu.style.top = top + "px";
  menu.style.left = left + "px";

  activeContextMenu = { menu, card };

  menu.querySelector(".ctx-edit").addEventListener("click", () => {
    openEditModal(card);
    closeContextMenu();
  });
  menu.querySelector(".ctx-delete").addEventListener("click", () => {
    deleteEjercicio(card);
    closeContextMenu();
  });
}

function closeContextMenu() {
  if (activeContextMenu) {
    activeContextMenu.menu.remove();
    activeContextMenu = null;
  }
  setTimeout(flushPending, 0);
}

document.addEventListener("pointerdown", (e) => {
  if (activeContextMenu && !e.target.closest(".card-context-menu"))
    closeContextMenu();
});

/* ── PENDING RENDER (defer re-render while user is interacting) ── */
let pendingGrupos = null;

function safeRender(grupos) {
  if (lpCard || activeContextMenu) {
    pendingGrupos = grupos;
    return;
  }
  pendingGrupos = null;
  renderGrupos(grupos);
}

function flushPending() {
  if (!pendingGrupos || lpCard || activeContextMenu) return;
  const g = pendingGrupos;
  pendingGrupos = null;
  renderGrupos(g);
}

/* ── LONG PRESS ── */
let lpTimer = null;
let lpCard = null;
let lpX = 0,
  lpY = 0;
let skipNextContextMenu = false;

function cancelLongPress() {
  if (!lpTimer) return;
  clearTimeout(lpTimer);
  lpTimer = null;
  if (lpCard) {
    lpCard.classList.remove("long-pressing");
    lpCard = null;
  }
  flushPending();
}

const panels = document.getElementById("panels");

panels.addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".exercise-card");
  if (!card || card.classList.contains("editing")) return;
  if (e.target.closest("button")) return;
  // solo botón primario: click derecho (button 2) va al menú contextual
  if (e.pointerType === "mouse" && e.button !== 0) return;
  lpCard = card;
  lpX = e.clientX;
  lpY = e.clientY;
  const fig = card.querySelector(".card-figure");
  if (fig?.dataset.slug) preloadFrames(fig.dataset.slug);
  lpTimer = setTimeout(() => {
    card.classList.remove("long-pressing");
    showContextMenu(card, lpX, lpY);
    skipNextContextMenu = true;
    lpCard = null;
    lpTimer = null;
  }, 500);
  card.classList.add("long-pressing");
});

panels.addEventListener("pointerup", (e) => {
  // tap corto = timer aún vivo (no llegó a long-press) y sin movimiento
  const isTap = lpTimer && lpCard;
  const tapCard = lpCard;
  cancelLongPress();
  // tap corto → demo del movimiento ciclando los frames
  if (isTap && tapCard) animateFigure(tapCard);
});
panels.addEventListener("pointercancel", cancelLongPress);
panels.addEventListener("pointermove", (e) => {
  if (!lpCard) return;
  const d = Math.hypot(e.clientX - lpX, e.clientY - lpY);
  if (d > 10) cancelLongPress();
});

panels.addEventListener("contextmenu", (e) => {
  const card = e.target.closest(".exercise-card");
  if (card && !card.classList.contains("editing")) {
    e.preventDefault();
    if (skipNextContextMenu) {
      skipNextContextMenu = false;
      return;
    }
    showContextMenu(card, e.clientX, e.clientY);
  }
});

/* ── DRAG REORDER (solo vista de una categoría) ── */
const FLIP_MS = 160;
// % de la OTRA card que el borde delantero debe cruzar para reordenar.
// 0.5 = mitad (menor = más sensible, mayor = hay que solapar más)
const SWAP_RATIO = 0.5;
let dragCard = null;
let dragGrid = null;
let dragGrupo = null;
let dragPointerId = null;
let grabY = 0; // ancla del puntero, se ajusta al reordenar
let lastY = 0; // última Y del puntero, para saber la dirección

// distancia (px) que sigue al dedo, sin la transición base de la card
function followPointer(clientY) {
  dragCard.style.transform = `translateY(${clientY - grabY}px) scale(1.02)`;
}

// top real de layout ignorando cualquier transform (propio o de FLIP en curso)
function untransformedTop(el) {
  const t = getComputedStyle(el).transform;
  let ty = 0;
  if (t && t !== "none") ty = new DOMMatrixReadOnly(t).m42;
  return el.getBoundingClientRect().top - ty;
}

// anima a las hermanas deslizándose a su nueva posición (técnica FLIP)
function flipSiblings(mutate) {
  const cards = [...dragGrid.querySelectorAll(".exercise-card")];
  const first = new Map(cards.map((c) => [c, c.getBoundingClientRect().top]));
  mutate();
  for (const c of cards) {
    if (c === dragCard) continue;
    const dy = first.get(c) - c.getBoundingClientRect().top;
    if (!dy) continue;
    c.style.transition = "none";
    c.style.transform = `translateY(${dy}px)`;
    requestAnimationFrame(() => {
      c.style.transition = `transform ${FLIP_MS}ms ease`;
      c.style.transform = "";
    });
  }
}

panels.addEventListener("pointerdown", (e) => {
  const handle = e.target.closest(".drag-handle");
  if (!handle) return;
  if (!panels.classList.contains("mode-single")) return;
  e.preventDefault();
  cancelLongPress();
  dragCard = handle.closest(".exercise-card");
  dragGrid = dragCard.closest(".exercise-grid");
  dragGrupo = dragCard.dataset.grupo;
  dragPointerId = e.pointerId;
  grabY = e.clientY;
  lastY = e.clientY;
  handle.setPointerCapture(e.pointerId);
  dragCard.classList.add("dragging");
  followPointer(e.clientY);
});

panels.addEventListener("pointermove", (e) => {
  if (!dragCard || e.pointerId !== dragPointerId) return;

  const siblings = [
    ...dragGrid.querySelectorAll(".exercise-card:not(.dragging)"),
  ];
  // Referencia = borde DELANTERO de la card arrastrada según dirección:
  // bajando → borde inferior, subiendo → borde superior. Así el cálculo es
  // independiente del dedo (que está arriba) y simétrico arriba/abajo.
  // Dispara al cruzar SWAP_RATIO de la altura de la otra card (0.5 = mitad).
  const goingDown = e.clientY >= lastY;
  lastY = e.clientY;
  const dragRect = dragCard.getBoundingClientRect();
  const ref = goingDown ? dragRect.bottom : dragRect.top;
  const target =
    siblings.find((s) => {
      const mid = untransformedTop(s) + s.offsetHeight * SWAP_RATIO;
      return ref < mid;
    }) ?? null;

  const needsMove =
    (target && dragCard.nextElementSibling !== target) ||
    (!target && dragCard !== dragGrid.lastElementChild);

  if (needsMove) {
    const before = untransformedTop(dragCard);
    flipSiblings(() => {
      if (target) dragGrid.insertBefore(dragCard, target);
      else dragGrid.appendChild(dragCard);
    });
    // el slot de la card cambió: reanclar para que siga bajo el dedo
    grabY += untransformedTop(dragCard) - before;
  }

  followPointer(e.clientY);
});

function endDrag(e) {
  if (!dragCard || (e && e.pointerId !== dragPointerId)) return;
  const card = dragCard;
  const grid = dragGrid;
  const grupoId = dragGrupo;
  dragCard = dragGrid = dragGrupo = null;
  dragPointerId = null;

  // asentar la card en su slot con una breve transición
  card.style.transition = `transform ${FLIP_MS}ms ease`;
  card.style.transform = "translateY(0) scale(1)";
  setTimeout(() => {
    card.classList.remove("dragging");
    card.style.transition = "";
    card.style.transform = "";
  }, FLIP_MS);

  const orden = [...grid.querySelectorAll(".exercise-card")].map(
    (c) => c.dataset.nombre,
  );
  reorderCache(grupoId, orden);
  postData({ action: "reorder", grupo_id: grupoId, orden })
    .then(() => showPill(t("pill_reorder")))
    .catch(() => showPill(t("pill_err_reorder"), "err"));
}

panels.addEventListener("pointerup", endDrag);
panels.addEventListener("pointercancel", endDrag);

/* ── DELETE ── */
function deleteCacheExercise(grupoId, nombre) {
  if (!gymData) return;
  const g = gymData.find((g) => g.id === grupoId);
  if (g) {
    g.ejercicios = g.ejercicios.filter((e) => e.nombre !== nombre);
    writeCache(gymData);
  }
}

function reorderCache(grupoId, nombresEnOrden) {
  if (!gymData) return;
  const g = gymData.find((g) => g.id === grupoId);
  if (!g) return;
  g.ejercicios.sort(
    (a, b) =>
      nombresEnOrden.indexOf(a.nombre) - nombresEnOrden.indexOf(b.nombre),
  );
  g.ejercicios.forEach((ej, i) => (ej.orden = i));
  writeCache(gymData);
}

function deleteEjercicio(card) {
  const grupoId = card.dataset.grupo;
  const nombre = card.dataset.nombre;

  deleteCacheExercise(grupoId, nombre);
  card.remove();
  const count = document.getElementById("eyebrow-count");
  const total = gymData.reduce((s, g) => s + g.ejercicios.length, 0);
  if (count)
    count.textContent = `${gymData.length} ${t("groups_word")} · ${total} ${t("exercises_word")}`;

  postData({ action: "delete", grupo_id: grupoId, nombre })
    .then(() => showPill(t("pill_deleted")))
    .catch(() => showPill(t("pill_err_delete"), "err"));
}

/* ── EVENT DELEGATION ── */
document
  .getElementById("form-create-modal")
  ?.addEventListener("submit", (e) => {
    e.preventDefault();
    submitModal();
  });

document.getElementById("grupo-select").addEventListener("change", (e) => {
  currentGroup = e.target.value;
  applyGroupUI(currentGroup);
  // en mobile, al elegir grupo sube al tope para que el selector sticky quede arriba
  if (currentGroup !== "" && !isDesktop()) {
    window.scrollTo({ top: 0 });
  }
});

/* ── CUSTOM SELECT (envuelve el <select> nativo, que sigue siendo el estado) ── */
function syncCustomSelect() {
  const select = document.getElementById("grupo-select");
  const trigger = document.getElementById("grupo-trigger");
  const label = document.getElementById("grupo-trigger-label");
  const list = document.getElementById("grupo-list");
  if (!select || !trigger || !label || !list) return;

  trigger.disabled = select.disabled;
  const cur = select.value;
  label.textContent = select.selectedOptions[0]?.textContent ?? t("pick_group");
  // la opción placeholder (value "") no se lista en el dropdown
  list.innerHTML = Array.from(select.options)
    .filter((o) => o.value !== "")
    .map(
      (o) =>
        `<button type="button" class="select-opt" role="option" data-value="${o.value}" aria-selected="${o.value === cur}">${o.textContent}</button>`,
    )
    .join("");
}

function closeGrupoList() {
  document.getElementById("grupo-list")?.classList.remove("open");
  document
    .getElementById("grupo-trigger")
    ?.setAttribute("aria-expanded", "false");
}

(function initCustomSelect() {
  const trigger = document.getElementById("grupo-trigger");
  const list = document.getElementById("grupo-list");
  if (!trigger || !list) return;

  trigger.addEventListener("click", () => {
    if (trigger.disabled) return;
    const open = list.classList.toggle("open");
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
  });

  list.addEventListener("click", (e) => {
    const btn = e.target.closest(".select-opt");
    if (!btn) return;
    const select = document.getElementById("grupo-select");
    select.value = btn.dataset.value;
    select.dispatchEvent(new Event("change"));
    syncCustomSelect();
    closeGrupoList();
    trigger.focus();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".select-wrap")) closeGrupoList();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeGrupoList();
  });
})();

/* ── CAMBIO DE IDIOMA EN VIVO ── */
window.addEventListener("macv:lang", () => {
  LANG = (() => {
    try {
      return localStorage.getItem(LANG_KEY) === "es" ? "es" : "en";
    } catch {
      return "en";
    }
  })();
  if (gymData) renderGrupos(gymData);
  // refresca el modal si está abierto
  if (modal && !modal.hidden) {
    modalTitle.textContent = t(modalTitle.dataset.i18n || "modal_title");
    const span = submitBtn.querySelector("span");
    span.textContent = t(span.dataset.i18n || "btn_create");
    catSearch.placeholder = t("ph_search");
    const gci = modal.querySelector(".combo-field[data-type=grupo] .combo-input");
    if (gci) gci.placeholder = t("ph_group");
    renderMuscleChips();
    renderCatResults();
    if (selected) {
      const it = selected.slug ? CAT_BY_SLUG[selected.slug] : null;
      catSelName.textContent = it ? it[LANG] : selected.nombre;
      catSelEquip.innerHTML = `<i class="bi ${equipMeta(selected.equipo).icon}"></i>${equipLabel(selected.equipo)}`;
    }
  }
});

loadData().catch(console.error);
