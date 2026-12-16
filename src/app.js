import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COMPLEX, BUILDINGS, TOUR } from './data.js';
import { buildComplex } from './models.js';

/* Inicialização em etapas: a HUD e o overlay de carregamento já pintaram antes
daqui (ver main.js) e cada fase pesada cede o quadro para a thread responder. */
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const mark = (name) => { try { performance.mark(name); } catch (e) {} };
mark('a:import-eval');

async function bootApp() {

/* ------------------------------------------------------------------ */
/* Referências de DOM                                                  */
/* ------------------------------------------------------------------ */
const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const labelsEl = $('labels');
const panelEl = $('panel');
const panelBody = $('panel-body');
const tooltipEl = $('tooltip');
const loadingEl = $('loading');
const tourbarEl = $('tourbar');
const tourStepEl = $('tour-step');
const tourNameEl = $('tour-name');
const apiStatusEl = $('api-status');

/* ------------------------------------------------------------------ */
/* Vistas                                                              */
/* ------------------------------------------------------------------ */
const VIEWS = {
  geral: { pos: [300, 235, 640], target: [6, 22, 20] },
  palacio: { pos: [138, 64, 152], target: [78, 24, 16] },
  minas: { pos: [-42, 80, 82], target: [-152, 34, -102] },
  gerais: { pos: [58, 80, 82], target: [152, 34, -102] },
  centro: { pos: [38, 46, 10], target: [0, 13, -95] },
  auditorio: { pos: [-72, 42, 130], target: [-152, 9, 52] },
  alterosas: { pos: [46, 48, -130], target: [0, 15, -252] },
  praca: { pos: [128, 92, 336], target: [0, 8, 168] },
};

const RING_RADIUS = {
  palacio: 96,
  minas: 78,
  gerais: 78,
  centro: 40,
  auditorio: 40,
  alterosas: 48,
  praca: 210,
};

/* ------------------------------------------------------------------ */
/* Renderer / cena / câmera                                            */
/* ------------------------------------------------------------------ */
await nextPaint();
mark('a:boot-start');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
} catch (err) {
  loadingEl.classList.add('hide');
  $('fallback').hidden = false;
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
mark('a:renderer-done');

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe1f0, 720, 2500);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 5000);
camera.position.set(300, 235, 640);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 22;
controls.maxDistance = 1400;
controls.maxPolarAngle = Math.PI * 0.492;
controls.target.set(6, 22, 20);
controls.autoRotateSpeed = 0.4;
controls.screenSpacePanning = false;

/* ------------------------------------------------------------------ */
/* Céu (shader)                                                        */
/* ------------------------------------------------------------------ */
const skyUniforms = {
  uTop: { value: new THREE.Vector3(0.16, 0.42, 0.8) },
  uHorizon: { value: new THREE.Vector3(0.76, 0.86, 0.95) },
  uBottom: { value: new THREE.Vector3(0.53, 0.63, 0.6) },
  uSunDir: { value: new THREE.Vector3(0.53, 0.7, 0.47).normalize() },
  uSunColor: { value: new THREE.Vector3(1.0, 0.94, 0.8) },
  uSunGlow: { value: 1.0 },
  uNight: { value: 0.0 },
};

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: skyUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uTop;
    uniform vec3 uHorizon;
    uniform vec3 uBottom;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform float uSunGlow;
    uniform float uNight;
    varying vec3 vDir;

    float hash21(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
      col = mix(col, uBottom, smoothstep(0.02, -0.35, h));
      float sd = max(dot(d, normalize(uSunDir)), 0.0);
      col += uSunColor * uSunGlow * (pow(sd, 1400.0) * 3.0 + pow(sd, 16.0) * 0.22);
      if (uNight > 0.01 && h > 0.0) {
        vec2 g = floor(d.xz * (150.0 / (0.35 + h)) + h * 33.0);
        float r = hash21(g);
        float star = step(0.9962, r);
        float twinkle = 0.55 + 0.45 * hash21(g + 3.1);
        col += vec3(0.82, 0.88, 1.0) * star * twinkle * uNight * smoothstep(0.0, 0.22, h);
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), skyMat);
sky.frustumCulled = false;
scene.add(sky);
mark('a:sky-done');

/* ------------------------------------------------------------------ */
/* Luzes e ambiente                                                    */
/* ------------------------------------------------------------------ */
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
if ('environmentIntensity' in scene) scene.environmentIntensity = 0.5;
pmrem.dispose();
mark('a:env-done');
await nextPaint();

const hemi = new THREE.HemisphereLight(0xbcd6f5, 0x6f7c5c, 0.85);
scene.add(hemi);

const ambient = new THREE.AmbientLight(0xffffff, 0.18);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff2dc, 2.3);
sun.position.set(300, 400, 265);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -360;
sun.shadow.camera.right = 360;
sun.shadow.camera.top = 360;
sun.shadow.camera.bottom = -360;
sun.shadow.camera.near = 40;
sun.shadow.camera.far = 1300;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.45;
sun.target.position.set(0, 10, 20);
scene.add(sun, sun.target);

const plazaLightA = new THREE.PointLight(0xffd49a, 0, 210, 1.8);
plazaLightA.position.set(0, 18, 190);
const plazaLightB = new THREE.PointLight(0xffd49a, 0, 190, 1.8);
plazaLightB.position.set(70, 18, 30);
const plazaLightC = new THREE.PointLight(0xffd49a, 0, 190, 1.8);
plazaLightC.position.set(0, 18, -95);
scene.add(plazaLightA, plazaLightB, plazaLightC);

/* ------------------------------------------------------------------ */
/* Complexo                                                            */
/* ------------------------------------------------------------------ */
await nextPaint(); // cede o quadro antes de montar o complexo
const complex = buildComplex(scene);
/* Sombras estáticas: o sol não se move, então o mapa de sombras é renderizado uma
   única vez em vez de todo quadro — mantém o app fluido em GPUs integradas e em
   renderização por software (o parque de luzes da praça não projeta sombras). */
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
mark('a:complex-done');
await nextPaint();

/* ------------------------------------------------------------------ */
/* Rótulos HTML                                                        */
/* ------------------------------------------------------------------ */
const labelEls = {};
for (const id of Object.keys(complex.anchors)) {
  const b = BUILDINGS[id];
  if (!b) continue;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'label';
  el.style.setProperty('--dot', b.color);
  el.innerHTML = `<i></i><span>${b.name}</span>`;
  el.addEventListener('click', () => select(id, true));
  labelsEl.appendChild(el);
  labelEls[id] = el;
}
let labelsVisible = true;

/* ------------------------------------------------------------------ */
/* Anel de seleção                                                     */
/* ------------------------------------------------------------------ */
let ring = null;
let ringRadius = 60;
const ringMat = new THREE.MeshBasicMaterial({
  color: 0xffc95c,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
});

function placeRing(id) {
  if (ring) {
    complex.root.remove(ring);
    ring.geometry.dispose();
    ring = null;
  }
  if (!id || !complex.anchors[id]) return;
  ringRadius = RING_RADIUS[id] || 60;
  const geo = new THREE.TorusGeometry(ringRadius, 0.7, 8, 96);
  ring = new THREE.Mesh(geo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  const a = complex.anchors[id];
  ring.position.set(a.x, 1.4, a.z);
  complex.root.add(ring);
}

/* ------------------------------------------------------------------ */
/* Câmera: voo suave                                                   */
/* ------------------------------------------------------------------ */
let flying = null;

function flyToView(name, duration = 1500) {
  const v = VIEWS[name];
  if (!v) return;
  flying = {
    fromPos: camera.position.clone(),
    toPos: new THREE.Vector3(...v.pos),
    fromTarget: controls.target.clone(),
    toTarget: new THREE.Vector3(...v.target),
    t: 0,
    dur: duration,
  };
}

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

controls.addEventListener('start', () => {
  flying = null;
});

/* ------------------------------------------------------------------ */
/* Painel de informações                                               */
/* ------------------------------------------------------------------ */
let selectedId = null;

function renderPanel(id) {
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

function select(id, fly = true, focusKey = null) {
  selectedId = id;
  for (const [bid, el] of Object.entries(labelEls)) {
    el.classList.toggle('active', bid === id);
  }
  renderPanel(id);
  placeRing(id);
  if (fly) {
    const key = focusKey || id;
    if (VIEWS[key]) flyToView(key, 1500);
  }
}

function deselect() {
  selectedId = null;
  panelEl.classList.remove('open');
  for (const el of Object.values(labelEls)) el.classList.remove('active');
  placeRing(null);
}

$('panel-close').addEventListener('click', deselect);

/* ------------------------------------------------------------------ */
/* Tour guiado                                                         */
/* ------------------------------------------------------------------ */
let tourIndex = -1;

function goTourStep(i) {
  tourIndex = ((i % TOUR.length) + TOUR.length) % TOUR.length;
  const key = TOUR[tourIndex];
  tourbarEl.classList.add('open');
  tourStepEl.textContent = `Tour · ${tourIndex + 1}/${TOUR.length}`;
  if (key === 'geral') {
    tourNameEl.textContent = 'Visão geral do complexo';
    selectedId = null;
    for (const el of Object.values(labelEls)) el.classList.remove('active');
    placeRing(null);
    renderPanel('geral');
    flyToView('geral', 1800);
  } else {
    const b = BUILDINGS[key];
    tourNameEl.textContent = b ? b.name : key;
    select(key, true, key);
  }
}

$('btn-tour').addEventListener('click', () => {
  controls.autoRotate = false;
  $('btn-rotate').setAttribute('aria-pressed', 'false');
  goTourStep(0);
});
$('tour-next').addEventListener('click', () => goTourStep(tourIndex + 1));
$('tour-stop').addEventListener('click', () => {
  tourbarEl.classList.remove('open');
  tourIndex = -1;
});

/* ------------------------------------------------------------------ */
/* Dia / Noite                                                         */
/* ------------------------------------------------------------------ */
let night = false;
const DAY = {
  sky: [[0.16, 0.42, 0.8], [0.76, 0.86, 0.95], [0.53, 0.63, 0.6]],
  sunDir: [0.53, 0.7, 0.47],
  sunColor: [1.0, 0.94, 0.8],
  sunGlow: 1.0,
  sunPos: [300, 400, 265],
  sunLight: [0xfff2dc, 2.3],
  hemi: [0xbcd6f5, 0x6f7c5c, 0.85],
  ambient: 0.18,
  fog: 0xcfe1f0,
  exposure: 1.02,
  env: 0.5,
  points: 0,
};
const NIGHT = {
  sky: [[0.015, 0.03, 0.09], [0.085, 0.12, 0.24], [0.03, 0.045, 0.09]],
  sunDir: [-0.45, 0.62, -0.42],
  sunColor: [0.72, 0.82, 1.0],
  sunGlow: 0.55,
  sunPos: [-240, 330, -220],
  sunLight: [0x9fb8ff, 0.42],
  hemi: [0x24335e, 0x0a1018, 0.42],
  ambient: 0.07,
  fog: 0x0d1526,
  exposure: 1.0,
  env: 0.2,
  points: 1,
};

function setSkyVec(uniform, arr) {
  uniform.value.set(arr[0], arr[1], arr[2]);
}

function applyNight(on) {
  night = on;
  const p = on ? NIGHT : DAY;
  setSkyVec(skyUniforms.uTop, p.sky[0]);
  setSkyVec(skyUniforms.uHorizon, p.sky[1]);
  setSkyVec(skyUniforms.uBottom, p.sky[2]);
  setSkyVec(skyUniforms.uSunColor, p.sunColor);
  skyUniforms.uSunDir.value.set(...p.sunDir).normalize();
  skyUniforms.uSunGlow.value = p.sunGlow;
  skyUniforms.uNight.value = on ? 1 : 0;

  sun.position.set(...p.sunPos);
  sun.color.setHex(p.sunLight[0]);
  sun.intensity = p.sunLight[1];
  hemi.color.setHex(p.hemi[0]);
  hemi.groundColor.setHex(p.hemi[1]);
  hemi.intensity = p.hemi[2];
  ambient.intensity = p.ambient;
  scene.fog.color.setHex(p.fog);
  renderer.toneMappingExposure = p.exposure;
  if ('environmentIntensity' in scene) scene.environmentIntensity = p.env;
  complex.setNight(on);

  plazaLightA.intensity = on ? 520 : 0;
  plazaLightB.intensity = on ? 360 : 0;
  plazaLightC.intensity = on ? 460 : 0;

  const btn = $('btn-mode');
  btn.textContent = on ? 'Modo: Noite' : 'Modo: Dia';
  btn.setAttribute('aria-pressed', String(on));
}

$('btn-mode').addEventListener('click', () => {
  applyNight(!night);
});

/* ------------------------------------------------------------------ */
/* Raio-X (wireframe global)                                           */
/* ------------------------------------------------------------------ */
const xrayMat = new THREE.MeshBasicMaterial({
  color: 0x6fd3ff,
  wireframe: true,
  transparent: true,
  opacity: 0.85,
  fog: false,
});
let xray = false;

$('btn-xray').addEventListener('click', () => {
  xray = !xray;
  scene.overrideMaterial = xray ? xrayMat : null;
  sky.visible = !xray;
  $('btn-xray').setAttribute('aria-pressed', String(xray));
});

/* ------------------------------------------------------------------ */
/* Rótulos / Auto-rotação / Reset                                      */
/* ------------------------------------------------------------------ */
$('btn-labels').addEventListener('click', () => {
  labelsVisible = !labelsVisible;
  labelsEl.style.display = labelsVisible ? '' : 'none';
  $('btn-labels').setAttribute('aria-pressed', String(labelsVisible));
});

$('btn-rotate').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  $('btn-rotate').setAttribute('aria-pressed', String(controls.autoRotate));
  if (controls.autoRotate && tourbarEl.classList.contains('open')) {
    tourbarEl.classList.remove('open');
    tourIndex = -1;
  }
});

$('btn-reset').addEventListener('click', () => {
  controls.autoRotate = false;
  $('btn-rotate').setAttribute('aria-pressed', 'false');
  deselect();
  flyToView('geral', 1300);
});

/* ------------------------------------------------------------------ */
/* Ponteiro: raycasting, seleção e tooltip                             */
/* ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hoverId = null;
let pointerDownAt = null;
let lastMove = 0;

function pickAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  let best = null;
  for (const p of complex.pickables) {
    const hits = raycaster.intersectObjects(p.objects, true);
    if (hits.length) {
      const h = hits[0];
      if (!best || h.distance < best.distance) {
        let obj = h.object;
        let bid = obj.userData.buildingId;
        while (!bid && obj.parent) {
          obj = obj.parent;
          bid = obj.userData.buildingId;
        }
        best = { distance: h.distance, id: bid || p.id };
      }
    }
  }
  return best;
}

canvas.addEventListener('pointerdown', (e) => {
  pointerDownAt = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button };
});

canvas.addEventListener('pointerup', (e) => {
  if (!pointerDownAt) return;
  const dx = e.clientX - pointerDownAt.x;
  const dy = e.clientY - pointerDownAt.y;
  const dt = performance.now() - pointerDownAt.t;
  const moved = Math.hypot(dx, dy);
  pointerDownAt = null;
  if (e.button !== 0 || moved > 6 || dt > 500) return;
  const hit = pickAt(e.clientX, e.clientY);
  if (hit && BUILDINGS[hit.id]) {
    select(hit.id, true);
  } else if (hit && hit.id === 'praca') {
    select('praca', true);
  } else {
    deselect();
  }
});

canvas.addEventListener('pointermove', (e) => {
  const now = performance.now();
  if (now - lastMove < 55) return;
  lastMove = now;
  const hit = pickAt(e.clientX, e.clientY);
  const id = hit && BUILDINGS[hit.id] ? hit.id : null;
  if (id !== hoverId) {
    hoverId = id;
    if (id) {
      tooltipEl.textContent = BUILDINGS[id].name;
      tooltipEl.classList.add('show');
    } else {
      tooltipEl.classList.remove('show');
    }
  }
  if (id) {
    tooltipEl.style.left = `${e.clientX + 14}px`;
    tooltipEl.style.top = `${e.clientY + 14}px`;
  }
});

canvas.addEventListener('pointerleave', () => {
  hoverId = null;
  tooltipEl.classList.remove('show');
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

/* ------------------------------------------------------------------ */
/* Resize                                                              */
/* ------------------------------------------------------------------ */
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
}
window.addEventListener('resize', onResize);

/* ------------------------------------------------------------------ */
/* Loop de renderização                                                */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock();
const proj = new THREE.Vector3();
let frames = 0;

function updateLabels() {
  if (!labelsVisible) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const [id, el] of Object.entries(labelEls)) {
    const a = complex.anchors[id];
    proj.copy(a).project(camera);
    const behind = proj.z > 1 || proj.z < -1;
    const sx = (proj.x * 0.5 + 0.5) * w;
    const sy = (-proj.y * 0.5 + 0.5) * h;
    const off = behind || sx < -80 || sx > w + 80 || sy < -40 || sy > h + 40;
    el.style.display = off ? 'none' : '';
    if (!off) {
      el.style.left = `${sx.toFixed(1)}px`;
      el.style.top = `${sy.toFixed(1)}px`;
      const dist = camera.position.distanceTo(a);
      el.style.opacity = dist > 1150 ? '0.25' : dist > 900 ? '0.6' : '1';
    }
  }
}

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  if (flying) {
    flying.t += dt * 1000;
    const k = Math.min(1, flying.t / flying.dur);
    const e = easeInOutCubic(k);
    camera.position.lerpVectors(flying.fromPos, flying.toPos, e);
    controls.target.lerpVectors(flying.fromTarget, flying.toTarget, e);
    if (k >= 1) flying = null;
  }

  controls.update();
  complex.update(time, dt);

  if (ring) {
    const p = 1 + Math.sin(time * 2.4) * 0.015;
    ring.scale.set(p, p, p);
    ringMat.opacity = 0.55 + Math.sin(time * 2.4) * 0.25;
    ring.rotation.z = time * 0.12;
  }

  updateLabels();
  renderer.render(scene, camera);

  frames++;
  if (frames === 2) {
    mark('a:ready');
    loadingEl.classList.add('hide');
    window.__camgm = {
      ready: true,
      ids: Object.keys(BUILDINGS),
      select: (id) => select(id, true),
      getState: () => ({ night, xray, selectedId, tourIndex }),
    };
  }
}

/* Compila os shaders de forma assíncrona (não bloqueia a thread) antes do 1º quadro */
await nextPaint();
try {
  await renderer.compileAsync(scene, camera);
} catch (err) {
  /* segue para o primeiro quadro; o three compila sob demanda */
}
mark('a:compile-done');
renderer.setAnimationLoop(animate);

/* Estado inicial: painel do complexo + voo de aproximação */
renderPanel('geral');
camera.position.set(420, 340, 880);
controls.target.set(6, 30, 20);
flyToView('geral', 2000);
if (window.innerWidth <= 900) {
  // em telas pequenas começa com menos rótulos sobrepostos
  setTimeout(() => {
    labelsEl.style.display = 'none';
    labelsVisible = false;
    $('btn-labels').setAttribute('aria-pressed', 'false');
  }, 0);
}

$('hint').textContent = `Arraste para orbitar · Scroll para zoom · Clique em uma edificação · ${COMPLEX.arquiteto}`;
} // bootApp

bootApp().catch((err) => {
  console.error('Falha ao iniciar a cena 3D', err);
  const l = document.getElementById('loading');
  if (l) l.classList.add('hide');
  const fb = document.getElementById('fallback');
  if (fb) fb.hidden = false;
});

