import './style.css';

/* Bootstrap leve: pinta HUD e overlay de carregamento imediatamente, consulta a API
   do servidor e só então carrega a cena 3D (chunk separado). Assim a página responde
   a interações mesmo em dispositivos com GPU lenta ou renderização por software. */
const mark = (name) => { try { performance.mark(name); } catch (e) {} };
mark('m:main-start');

const statusEl = document.getElementById('api-status');

fetch('/api/overview')
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
  .then((data) => {
    statusEl.classList.add('ok');
    statusEl.querySelector('span').textContent = `API · ${data.buildings.length} edificações`;
  })
  .catch(() => {
    statusEl.classList.add('err');
    statusEl.querySelector('span').textContent = 'API offline';
  });

function showFallback() {
  const l = document.getElementById('loading');
  if (l) l.classList.add('hide');
  const fb = document.getElementById('fallback');
  if (fb) fb.hidden = false;
}

/* Enquanto a cena carrega, a HUD já está visível: guarda os cliques feitos nesse
   intervalo e os repete quando a cena fica pronta, para nenhum comando se perder. */
const queuedClicks = [];
let appReady = false;
const HUD_ACTIONS = ['btn-tour', 'btn-mode', 'btn-xray', 'btn-labels', 'btn-rotate', 'btn-reset'];
for (const id of HUD_ACTIONS) {
  const el = document.getElementById(id);
  if (!el) continue;
  el.addEventListener(
    'click',
    () => {
      if (!appReady) queuedClicks.push(el);
    },
    true,
  );
}

const start = () => {
  mark('m:import-start');
  import('./app.js').catch((err) => {
    console.error('Falha ao carregar a cena 3D', err);
    showFallback();
  });
};

/* espera o primeiro quadro da interface ser pintado antes de importar a cena */
requestAnimationFrame(() => setTimeout(start, 0));

/* quando a cena fica pronta (window.__camgm), libera a fila de cliques */
const flushTimer = setInterval(() => {
  if (!window.__camgm || !window.__camgm.ready) return;
  clearInterval(flushTimer);
  appReady = true;
  const pending = queuedClicks.splice(0);
  for (const el of pending) el.click();
}, 80);
