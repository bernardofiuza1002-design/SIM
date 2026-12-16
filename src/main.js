import './style.css';
import './ui.js';

/* Bootstrap leve: a interface (painel, tour, botões) já está ativa de imediato;
   a API é consultada em paralelo e a cena 3D é carregada em um chunk separado,
   que ao ficar pronta se sincroniza com o estado atual da interface. Assim a
   página responde a interações mesmo em dispositivos com GPU lenta ou
   renderização por software. */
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

const start = () => {
  import('./app.js').catch((err) => {
    console.error('Falha ao carregar a cena 3D', err);
    showFallback();
  });
};

/* espera o primeiro quadro da interface ser pintado antes de importar a cena */
requestAnimationFrame(() => setTimeout(start, 0));
