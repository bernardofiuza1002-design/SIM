import { COMPLEX, BUILDINGS, TOUR } from './data.js';

/* Interface leve (sem three.js): painel, tour, botões e rótulos funcionam de
   imediato, mesmo antes de a cena 3D terminar de carregar. As ações que precisam
   da cena são delegadas a um "adapter" registrado por app.js; o estado atual da
   interface é aplicado à cena assim que ela fica disponível. */

const $ = (id) => document.getElementById(id);

export const state = {
  selectedId: null,
  tourIndex: -1,
  night: false,
  xray: false,
  labelsVisible: true,
  autoRotate: false,
  viewIntent: null, // { name, dur } — última vista pedida
};

let adapter = null;

function dispatch(op, ...args) {
  if (!adapter) return;
  try {
    adapter[op](...args);
  } catch (err) {
    console.error(`Falha ao executar ${op} na cena 3D`, err);
  }
}

/* ------------------------------------------------------------------ */
/* Rótulos HTML (a cena 3D apenas os posiciona)                        */
/* ------------------------------------------------------------------ */
export const labelEls = {};
const labelsEl = $('labels');
for (const b of Object.values(BUILDINGS)) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'label';
  el.style.setProperty('--dot', b.color);
  el.innerHTML = `<i></i><span>${b.name}</span>`;
  el.addEventListener('click', () => select(b.id, true));
  labelsEl.appendChild(el);
  labelEls[b.id] = el;
}

/* ------------------------------------------------------------------ */
/* Painel de informações                                               */
/* ------------------------------------------------------------------ */
function renderPanel(id) {
  const panelEl = $('panel');
  const panelBody = $('panel-body');
  if (id === 'geral' || !BUILDINGS[id]) {
    panelBody.innerHTML = `
      <div class="p-kicker"><i></i>Complexo</div>
      <h2>${COMPLEX.nome}</h2>
      <div class="p-role">${COMPLEX.orgao} · ${COMPLEX.endereco}</div>
      <p class="p-desc">${COMPLEX.resumo}</p>
      <div class="facts">
        <div class="fact"><b>Arquiteto</b><span>${COMPLEX.arquiteto}</span></div>
        <div class="fact"><b>Inauguração</b><span>${COMPLEX.inauguracao}</span></div>
        <div class="fact"><b>Terreno</b><span>${COMPLEX.terreno}</span></div>
        <div class="fact"><b>Área construída</b><span>${COMPLEX.areaConstruida}</span></div>
        <div class="fact"><b>Edificações</b><span>${COMPLEX.edificacoes}</span></div>
        <div class="fact"><b>Servidores</b><span>${COMPLEX.servidores}</span></div>
      </div>
      <div class="p-foot">Clique em uma edificação no modelo ou em um rótulo para explorar cada prédio.</div>
    `;
    panelEl.classList.add('open');
    return;
  }
  const b = BUILDINGS[id];
  panelBody.innerHTML = `
    <div class="p-kicker" style="color:${b.color}"><i style="background:${b.color};box-shadow:0 0 12px ${b.color}"></i>Edificação</div>
    <h2>${b.name}</h2>
    <div class="p-role">${b.role}</div>
    <p class="p-desc">${b.description}</p>
    <div class="facts">
      ${b.facts.map(([k, v]) => `<div class="fact"><b>${k}</b><span>${v}</span></div>`).join('')}
    </div>
    <div class="p-foot">Modelo esquemático procedural · proporções baseadas em dados públicos (Wikipédia / Anual Design).</div>
  `;
  panelEl.classList.add('open');
}

/* ------------------------------------------------------------------ */
/* Seleção                                                             */
/* ------------------------------------------------------------------ */
export function select(id, fly = true, focusKey = null) {
  state.selectedId = id;
  for (const [bid, el] of Object.entries(labelEls)) {
    el.classList.toggle('active', bid === id);
  }
  renderPanel(id);
  dispatch('placeRing', id);
  if (fly) {
    const key = focusKey || id;
    state.viewIntent = { name: key, dur: 1500 };
    dispatch('flyToView', key, 1500);
  }
}

export function deselect() {
  state.selectedId = null;
  $('panel').classList.remove('open');
  for (const el of Object.values(labelEls)) el.classList.remove('active');
  dispatch('placeRing', null);
}

$('panel-close').addEventListener('click', deselect);

/* ------------------------------------------------------------------ */
/* Tour guiado                                                         */
/* ------------------------------------------------------------------ */
export function goTourStep(i) {
  state.tourIndex = ((i % TOUR.length) + TOUR.length) % TOUR.length;
  const key = TOUR[state.tourIndex];
  $('tourbar').classList.add('open');
  $('tour-step').textContent = `Tour · ${state.tourIndex + 1}/${TOUR.length}`;
  if (key === 'geral') {
    $('tour-name').textContent = 'Visão geral do complexo';
    state.selectedId = null;
    for (const el of Object.values(labelEls)) el.classList.remove('active');
    dispatch('placeRing', null);
    renderPanel('geral');
    state.viewIntent = { name: 'geral', dur: 1800 };
    dispatch('flyToView', 'geral', 1800);
  } else {
    const b = BUILDINGS[key];
    $('tour-name').textContent = b ? b.name : key;
    select(key, true, key);
  }
}

$('btn-tour').addEventListener('click', () => {
  state.autoRotate = false;
  $('btn-rotate').setAttribute('aria-pressed', 'false');
  dispatch('setAutoRotate', false);
  goTourStep(0);
});
$('tour-next').addEventListener('click', () => goTourStep(state.tourIndex + 1));
$('tour-stop').addEventListener('click', () => {
  $('tourbar').classList.remove('open');
  state.tourIndex = -1;
});

/* ------------------------------------------------------------------ */
/* Dia / Noite                                                         */
/* ------------------------------------------------------------------ */
function applyModeButton() {
  const btn = $('btn-mode');
  btn.textContent = state.night ? 'Modo: Noite' : 'Modo: Dia';
  btn.setAttribute('aria-pressed', String(state.night));
}

$('btn-mode').addEventListener('click', () => {
  state.night = !state.night;
  applyModeButton();
  dispatch('setNight', state.night);
});

/* ------------------------------------------------------------------ */
/* Raio-X / Rótulos / Auto-rotação / Reset                             */
/* ------------------------------------------------------------------ */
$('btn-xray').addEventListener('click', () => {
  state.xray = !state.xray;
  $('btn-xray').setAttribute('aria-pressed', String(state.xray));
  dispatch('setXray', state.xray);
});

$('btn-labels').addEventListener('click', () => {
  state.labelsVisible = !state.labelsVisible;
  labelsEl.style.display = state.labelsVisible ? '' : 'none';
  $('btn-labels').setAttribute('aria-pressed', String(state.labelsVisible));
});

$('btn-rotate').addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  $('btn-rotate').setAttribute('aria-pressed', String(state.autoRotate));
  dispatch('setAutoRotate', state.autoRotate);
  if (state.autoRotate && $('tourbar').classList.contains('open')) {
    $('tourbar').classList.remove('open');
    state.tourIndex = -1;
  }
});

$('btn-reset').addEventListener('click', () => {
  state.autoRotate = false;
  $('btn-rotate').setAttribute('aria-pressed', 'false');
  dispatch('setAutoRotate', false);
  deselect();
  state.viewIntent = { name: 'geral', dur: 1300 };
  dispatch('flyToView', 'geral', 1300);
});

/* ------------------------------------------------------------------ */
/* Sincronização com a cena 3D                                         */
/* ------------------------------------------------------------------ */
export function registerAdapter(a) {
  adapter = a;
  adapter.setNight(state.night);
  adapter.setXray(state.xray);
  adapter.setAutoRotate(state.autoRotate);
  adapter.placeRing(state.selectedId);
  const intent = state.viewIntent || { name: 'geral', dur: 2000 };
  adapter.flyToView(intent.name, intent.dur);
}

/* ------------------------------------------------------------------ */
/* Estado inicial                                                      */
/* ------------------------------------------------------------------ */
renderPanel('geral');
applyModeButton();
if (window.innerWidth <= 900) {
  // em telas pequenas começa com menos rótulos sobrepostos
  state.labelsVisible = false;
  labelsEl.style.display = 'none';
  $('btn-labels').setAttribute('aria-pressed', 'false');
}

window.__camgmUI = {
  getState: () => ({ ...state }),
  select,
  deselect,
  goTourStep,
  registerAdapter,
};
