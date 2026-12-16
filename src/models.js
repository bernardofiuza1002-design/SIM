import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Em GPUs por software, texturas de canvas em meia resolução aceleram a montagem */
const TEX_SCALE = typeof window !== 'undefined' && window.__CAMGM_LOW_POWER__ ? 0.5 : 1;

function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  w = Math.max(8, Math.round(w * TEX_SCALE));
  h = Math.max(8, Math.round(h * TEX_SCALE));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

/* ------------------------------------------------------------------ */
/* Geometria                                                           */
/* ------------------------------------------------------------------ */

// Praça esportiva arredondada (estádio): eixo longo em X, largura em Y (planta)
function stadiumShape(halfLen, halfWid, r = halfWid) {
  const s = new THREE.Shape();
  const cx = halfLen - r;
  s.absarc(cx, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.absarc(-cx, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  s.closePath();
  return s;
}

// Prisma de arco: planta (x,y) com centro do arco em (0, Rc); eixo da curva
// ao longo do arco. Após rotateX(-PI/2), a altura fica em +Y e o arco
// avança para +Z no centro e recua para -Z nas extremidades.
function arcShape(Rc, thickness, halfAngle) {
  const Ro = Rc + thickness / 2;
  const Ri = Rc - thickness / 2;
  const s = new THREE.Shape();
  s.absarc(0, Rc, Ro, -Math.PI / 2 - halfAngle, -Math.PI / 2 + halfAngle, false);
  s.absarc(0, Rc, Ri, -Math.PI / 2 + halfAngle, -Math.PI / 2 - halfAngle, true);
  s.closePath();
  return s;
}

function extrudeUp(shape, height, material, opts = {}) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: opts.curveSegments ?? 48,
  });
  geo.rotateX(-Math.PI / 2);
  if (opts.mirror) geo.scale(1, 1, -1);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function blobShape(rx, ry, rng, n = 11, wobble = 0.16) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + (rng() * 2 - 1) * wobble;
    pts.push(new THREE.Vector2(Math.cos(a) * rx * r, Math.sin(a) * ry * r));
  }
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  s.splineThru(pts.slice(1).concat([pts[0]]));
  return s;
}

function setShadows(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}

/* ------------------------------------------------------------------ */
/* Complexo                                                            */
/* ------------------------------------------------------------------ */

export function buildComplex(scene) {
  const rng = mulberry32(20100304);
  const root = new THREE.Group();
  root.name = 'complex';
  scene.add(root);

  const pickables = [];
  const anchors = {};

  /* ---------------------------- materiais ---------------------------- */
  const glassMats = [];

  const glass = new THREE.MeshStandardMaterial({
    color: 0x1b3a55,
    roughness: 0.1,
    metalness: 0.86,
    envMapIntensity: 1.3,
    emissive: 0xffc27a,
    emissiveIntensity: 0,
  });
  const glassSoft = new THREE.MeshStandardMaterial({
    color: 0x4d7fa6,
    roughness: 0.08,
    metalness: 0.6,
    envMapIntensity: 1.2,
    transparent: true,
    opacity: 0.82,
    emissive: 0xffcf94,
    emissiveIntensity: 0,
  });
  glassMats.push(glass, glassSoft);

  const M = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.62, metalness: 0.02 }),
    concreteWarm: new THREE.MeshStandardMaterial({ color: 0xdcd6c8, roughness: 0.72, metalness: 0.02 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0xb9b5aa, roughness: 0.8 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x7e8892, roughness: 0.35, metalness: 0.9 }),
    glass,
    glassSoft,
    warm: new THREE.MeshStandardMaterial({ color: 0xc59a63, roughness: 0.65 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.55 }),
    asphalt: new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.92 }),
    paving: new THREE.MeshStandardMaterial({ color: 0xd5d2c6, roughness: 0.86 }),
    pavingDark: new THREE.MeshStandardMaterial({ color: 0xb4b0a3, roughness: 0.88 }),
    water: new THREE.MeshStandardMaterial({
      color: 0x2b6c7b,
      roughness: 0.05,
      metalness: 0.45,
      envMapIntensity: 1.4,
    }),
    lineWhite: new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.7 }),
  };

  const grassTex = canvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5d8b4b';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 1 + Math.random() * 3;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(64,110,58,0.35)' : 'rgba(128,164,92,0.3)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    64,
    64
  );
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, color: 0xffffff, roughness: 0.95 });

  const roadTex = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2b2e33';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.fillStyle = '#e9e6dc';
    for (let x = 0; x < w; x += 128) ctx.fillRect(x + 30, h / 2 - 3, 72, 6);
    ctx.fillStyle = '#d8d4c8';
    ctx.fillRect(0, 8, w, 4);
    ctx.fillRect(0, h - 12, w, 4);
  });
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 });

  const parkingTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#30333a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.fillStyle = '#d9d6cc';
    ctx.fillRect(0, 0, 5, h);
  });
  const parkingMat = new THREE.MeshStandardMaterial({ map: parkingTex, roughness: 0.9 });

  /* ------------------------------ terreno ---------------------------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -50);
  ground.receiveShadow = true;
  root.add(ground);

  const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(170, 0.24, 200), M.paving);
  plazaPad.position.set(0, 0.02, 178);
  plazaPad.receiveShadow = true;
  root.add(plazaPad);

  // faixa central da praça (eixo cívico)
  const axis = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 200), M.pavingDark);
  axis.position.set(0, 0.05, 178);
  axis.receiveShadow = true;
  root.add(axis);

  // pátio do Palácio
  const palacePad = new THREE.Mesh(new THREE.BoxGeometry(210, 0.2, 150), M.paving);
  palacePad.position.set(88, 0.02, 35);
  palacePad.receiveShadow = true;
  root.add(palacePad);

  // esplanada entre Centro de Convivência e prédios
  const esplanade = new THREE.Mesh(new THREE.BoxGeometry(240, 0.18, 110), M.pavingDark);
  esplanade.position.set(0, 0.02, -88);
  esplanade.receiveShadow = true;
  root.add(esplanade);

  /* ------------------------------ rodovias --------------------------- */
  const roadGroup = new THREE.Group();
  function roadStrip(width, length, x, z, rotY = 0, mat = roadMat) {
    const geo = new THREE.PlaneGeometry(length, width);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotY;
    mesh.position.set(x, 0.08, z);
    mesh.receiveShadow = true;
    return mesh;
  }
  // Rodovia Papa João Paulo II (duas pistas + canteiro)
  const roadMatA = roadMat.clone();
  roadMatA.map = roadTex.clone();
  roadMatA.map.repeat.set(30, 1);
  roadMatA.map.needsUpdate = true;
  roadGroup.add(roadStrip(13, 1300, 0, 338, 0, roadMatA));
  roadGroup.add(roadStrip(13, 1300, 0, 360, Math.PI, roadMatA));
  const median = new THREE.Mesh(new THREE.BoxGeometry(1300, 0.36, 8), M.concreteDark);
  median.position.set(0, 0.14, 349);
  median.receiveShadow = true;
  roadGroup.add(median);

  // avenida de acesso (eixo)
  const aveMat = roadMat.clone();
  aveMat.map = roadTex.clone();
  aveMat.map.repeat.set(3, 0.8);
  aveMat.map.rotation = Math.PI / 2;
  aveMat.map.needsUpdate = true;
  const avenue = roadStrip(26, 120, 0, 316, 0, aveMat);
  roadGroup.add(avenue);

  // via de contorno dos estacionamentos / acesso lateral
  const sideMat = roadMat.clone();
  sideMat.map = roadTex.clone();
  sideMat.map.repeat.set(18, 1);
  sideMat.map.needsUpdate = true;
  roadGroup.add(roadStrip(11, 700, 0, 292, 0, sideMat));
  roadGroup.add(roadStrip(11, 190, 345, 200, Math.PI / 2, sideMat.clone()));
  roadGroup.add(roadStrip(11, 190, -345, 200, Math.PI / 2, sideMat.clone()));

  root.add(roadGroup);

  /* ------------------------------ estacionamentos -------------------- */
  const parkGroup = new THREE.Group();
  function parkingLot(x, z, w, d, rot = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    const pm = parkingMat.clone();
    pm.map = parkingTex.clone();
    pm.map.repeat.set(Math.round(w / 2.8), 1);
    pm.map.needsUpdate = true;
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pm);
    lot.rotation.x = -Math.PI / 2;
    lot.position.y = 0.09;
    lot.receiveShadow = true;
    g.add(lot);
    parkGroup.add(g);
    return g;
  }
  const lotL = parkingLot(-305, 105, 190, 120);
  const lotR = parkingLot(305, 85, 180, 120);
  const lotBack = parkingLot(0, -175, 260, 46);
  root.add(parkGroup);

  // carros estacionados (instanciados)
  const carGeo = new THREE.BoxGeometry(4.3, 1.45, 1.9);
  carGeo.translate(0, 0.95, 0);
  const carColors = [0xd9d9d9, 0x2e2e33, 0x9aa3ad, 0xb53a32, 0x2f5f9e, 0xe6e1d3, 0x3c6e4f, 0x8a8f96];
  const carCount = 150;
  const parked = new THREE.InstancedMesh(
    carGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.5 }),
    carCount
  );
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let ci = 0;
  function fillLot(cx, cz, w, d, rot) {
    const rows = Math.floor(d / 17);
    for (let r = 0; r < rows && ci < carCount; r++) {
      const zl = -d / 2 + 12 + r * 17;
      for (let xl = -w / 2 + 6; xl < w / 2 - 6 && ci < carCount; xl += 5.2) {
        if (rng() > 0.62) continue;
        const px = xl + (rng() - 0.5) * 0.5;
        const pxr = px * Math.cos(rot) + zl * Math.sin(rot);
        const pzr = -px * Math.sin(rot) + zl * Math.cos(rot);
        dummy.position.set(cx + pxr, 0.1, cz + pzr);
        dummy.rotation.set(0, rot + (rng() > 0.5 ? 0 : Math.PI), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        parked.setMatrixAt(ci, dummy.matrix);
        col.setHex(carColors[Math.floor(rng() * carColors.length)]);
        parked.setColorAt(ci, col);
        ci++;
      }
    }
  }
  fillLot(-305, 105, 190, 116, 0);
  fillLot(305, 85, 180, 116, 0);
  fillLot(0, -175, 256, 44, 0);
  parked.count = ci;
  parked.castShadow = false;
  parked.receiveShadow = true;
  parked.instanceMatrix.needsUpdate = true;
  if (parked.instanceColor) parked.instanceColor.needsUpdate = true;
  root.add(parked);

  /* ------------------------------ lagos ------------------------------ */
  const lakeGroup = new THREE.Group();
  function lake(x, z, rx, ry) {
    const shape = blobShape(rx, ry, rng);
    const rim = extrudeUp(blobShape(rx + 3.5, ry + 3.5, rng), 0.45, M.concreteDark);
    rim.position.set(x, 0.0, z);
    rim.castShadow = false;
    lakeGroup.add(rim);
    const water = extrudeUp(shape, 0.3, M.water, { curveSegments: 36 });
    water.position.set(x, 0.16, z);
    water.castShadow = false;
    lakeGroup.add(water);
  }
  lake(-118, 168, 62, 30);
  lake(122, 172, 66, 32);
  root.add(lakeGroup);
  pickables.push({ id: 'praca', objects: lakeGroup.children.slice() });

  /* ------------------------------ Praça: mastros --------------------- */
  const flagGroup = new THREE.Group();
  const flags = [];
  function flagTexture(kind) {
    return canvasTexture(512, 320, (ctx, w, h) => {
      if (kind === 'brasil') {
        ctx.fillStyle = '#009c3b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffdf00';
        ctx.beginPath();
        ctx.moveTo(w / 2, 18);
        ctx.lineTo(w - 40, h / 2);
        ctx.lineTo(w / 2, h - 18);
        ctx.lineTo(40, h / 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#002776';
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(w / 2 - 18, h / 2 + 90, 148, -Math.PI * 0.62, -Math.PI * 0.38);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#d0202a';
        ctx.beginPath();
        ctx.moveTo(w / 2, 44);
        ctx.lineTo(w - 70, h - 44);
        ctx.lineTo(70, h - 44);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#d0202a';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('LIBERTAS QUÆ SERA TAMEN', w / 2, 74);
      }
    });
  }
  const texBrasil = flagTexture('brasil');
  const texMg = flagTexture('mg');
  function mast(x, z, height, kind) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, height, 8), M.steel);
    pole.position.set(x, height / 2, z);
    pole.castShadow = true;
    flagGroup.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 0.6, 12), M.concrete);
    base.position.set(x, 0.3, z);
    base.receiveShadow = true;
    flagGroup.add(base);
    const fw = 11.5;
    const fh = 7.2;
    const geo = new THREE.PlaneGeometry(fw, fh, 18, 8);
    geo.translate(fw / 2, 0, 0);
    const orig = geo.attributes.position.array.slice();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: kind === 'brasil' ? texBrasil : texMg,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0.0,
      })
    );
    mesh.position.set(x + 0.4, height - fh / 2 - 0.4, z);
    mesh.castShadow = false;
    flagGroup.add(mesh);
    flags.push({ mesh, orig, phase: flags.length * 1.7, w: fw });
  }
  mast(0, 232, 32, 'brasil');
  mast(-19, 228, 26, 'mg');
  mast(19, 228, 26, 'brasil');
  root.add(flagGroup);

  // postes de luz ao longo da praça
  const lampPoleGeo = new THREE.CylinderGeometry(0.16, 0.22, 9, 6);
  lampPoleGeo.translate(0, 4.5, 0);
  const lampBulbGeo = new THREE.SphereGeometry(0.55, 10, 8);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff1d6,
    emissive: 0xffd28a,
    emissiveIntensity: 0.2,
    roughness: 0.4,
  });
  const lampPositions = [];
  for (let z = 272; z >= 110; z -= 28) {
    lampPositions.push([-36, z], [36, z]);
  }
  for (let x = -150; x <= 150; x += 60) {
    if (Math.abs(x) < 30) continue;
    lampPositions.push([x, 262]);
  }
  for (let i = 0; i < 14; i++) {
    lampPositions.push([-120 + i * 18, 70], [-120 + i * 18, -10]);
  }
  const lampPoles = new THREE.InstancedMesh(lampPoleGeo, M.steel, lampPositions.length);
  const lampBulbs = new THREE.InstancedMesh(lampBulbGeo, lampBulbMat, lampPositions.length);
  lampPositions.forEach(([x, z], i) => {
    dummy.position.set(x, 0.1, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 9.2, z);
    dummy.updateMatrix();
    lampBulbs.setMatrixAt(i, dummy.matrix);
  });
  lampPoles.castShadow = true;
  root.add(lampPoles, lampBulbs);

  /* ------------------------------ Palácio Tiradentes ----------------- */
  const palace = new THREE.Group();
  palace.name = 'palacio';
  {
    const halfL = 73.5; // 147 m
    const halfW = 13; // 26 m
    const floors = 4;
    const fh = 4.2;
    const bodyH = floors * fh; // 16,8 m
    const y0 = 13.4; // altura da base suspensa

    // caixa envidraçada (faces de vidro + tampas de concreto)
    const body = extrudeUp(
      stadiumShape(halfL - 1, halfW - 1, 11.8),
      bodyH,
      [M.concrete, M.glass]
    );
    body.position.y = y0;
    palace.add(body);

    // faixas/lajes brancas entre pavimentos + topo e base
    for (let i = 0; i <= floors; i++) {
      const band = extrudeUp(stadiumShape(halfL + 0.5, halfW + 0.5, 12.6), 0.9, M.concrete);
      band.position.y = y0 + i * fh - (i === 0 || i === floors ? 0.75 : 0.45);
      palace.add(band);
    }
    const roof = extrudeUp(stadiumShape(halfL + 2.4, halfW + 2.6, 14.4), 0.8, M.concrete);
    roof.position.y = y0 + bodyH + 0.35;
    palace.add(roof);

    // claraboia elíptica no topo
    const sky = extrudeUp(stadiumShape(halfL * 0.62, halfW * 0.38, 4), 1.4, M.glassSoft);
    sky.position.y = y0 + bodyH + 1.1;
    palace.add(sky);

    // cobertura espelhada inferior (face de baixo)
    const soffit = extrudeUp(stadiumShape(halfL + 0.2, halfW + 0.4, 12.2), 0.7, M.concrete);
    soffit.position.y = y0 - 0.7;
    palace.add(soffit);

    // pórticos de extremidade (com vazio central)
    const portalShape = new THREE.Shape();
    portalShape.moveTo(-18, 0);
    portalShape.lineTo(-18, 34);
    portalShape.lineTo(18, 34);
    portalShape.lineTo(18, 0);
    portalShape.lineTo(11, 0);
    portalShape.lineTo(11, 29);
    portalShape.lineTo(-11, 29);
    portalShape.lineTo(-11, 0);
    portalShape.closePath();
    const portalGeo = new THREE.ExtrudeGeometry(portalShape, { depth: 5.5, bevelEnabled: false });
    portalGeo.translate(0, 0, -2.75);
    portalGeo.rotateY(Math.PI / 2); // planta em YZ, espessura em X
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(portalGeo, M.concrete);
      p.position.set(sx * 80, 0, 0);
      p.castShadow = true;
      p.receiveShadow = true;
      palace.add(p);
    }

    // vigas longitudinais dos pórticos
    for (const sz of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(172, 2.1, 3.4), M.concrete);
      beam.position.set(0, 33.2, sz * 14.4);
      beam.castShadow = true;
      palace.add(beam);
    }

    // 15 vigas transversais sobre os pórticos
    const trans = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.8, 1.1, 32),
      M.concrete,
      15
    );
    for (let i = 0; i < 15; i++) {
      dummy.position.set(-70 + i * 10, 34.75, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trans.setMatrixAt(i, dummy.matrix);
    }
    trans.castShadow = true;
    palace.add(trans);

    // 30 tirantes (2 por viga transversal)
    const rods = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.13, 0.13, 3.6, 6),
      M.steel,
      30
    );
    let ri = 0;
    for (let i = 0; i < 15; i++) {
      for (const sz of [-1, 1]) {
        dummy.position.set(-70 + i * 10, 32.45, sz * 12.5);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rods.setMatrixAt(ri++, dummy.matrix);
      }
    }
    palace.add(rods);

    // plataforma de entrada + marquise
    const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.7, 12), M.concrete);
    deck.position.set(0, y0 - 0.35, halfW + 9);
    deck.castShadow = true;
    deck.receiveShadow = true;
    palace.add(deck);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 10), M.concrete);
    canopy.position.set(0, y0 + 5.8, halfW + 8.5);
    canopy.castShadow = true;
    palace.add(canopy);
    for (const cx of [-15, -5, 5, 15]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5.6, 8), M.steel);
      c.position.set(cx, y0 + 2.9, halfW + 12.6);
      c.castShadow = true;
      palace.add(c);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(16, 5.4, 0.6), M.glassSoft);
    door.position.set(0, y0 + 2.9, halfW + 0.6);
    palace.add(door);

    // rampa de acesso monumental
    const rampGroup = new THREE.Group();
    const run = 46;
    const rise = y0 - 0.6;
    const slopeLen = Math.hypot(run, rise);
    const angle = Math.atan2(rise, run);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(11, 0.8, slopeLen), M.concrete);
    ramp.position.set(0, 0, -slopeLen / 2);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    rampGroup.add(ramp);
    for (const sx of [-1, 1]) {
      const par = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, slopeLen), M.concreteWarm);
      par.position.set(sx * 5.4, 0.8, -slopeLen / 2);
      par.castShadow = true;
      rampGroup.add(par);
    }
    rampGroup.position.set(-30, rise / 2 - 0.4, halfW + 15 + run);
    rampGroup.rotation.x = angle;
    palace.add(rampGroup);

    // espelho d'água frontal do palácio
    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 0.25, 48), M.water);
    mirror.scale.set(1, 1, 0.55);
    mirror.position.set(26, 0.22, halfW + 34);
    palace.add(mirror);
    const mirrorRim = new THREE.Mesh(new THREE.CylinderGeometry(23.5, 23.5, 0.33, 48), M.concreteDark);
    mirrorRim.scale.set(1, 1, 0.55);
    mirrorRim.position.set(26, 0.16, halfW + 34);
    palace.add(mirrorRim);
  }
  palace.position.set(85, 0, 10);
  palace.rotation.y = -0.08;
  palace.traverse((o) => {
    if (o.isMesh) o.userData.buildingId = 'palacio';
  });
  root.add(palace);
  pickables.push({ id: 'palacio', objects: [palace] });
  anchors.palacio = new THREE.Vector3(85, 40, 10);

  /* ------------------------------ Auditório JK ----------------------- */
  const auditorium = new THREE.Group();
  auditorium.name = 'auditorio';
  {
    // corpo em vidro/concreto
    const body = extrudeUp(stadiumShape(22, 13, 13), 7.6, [M.concrete, M.glass]);
    body.position.y = 0.2;
    auditorium.add(body);
    const baseBand = extrudeUp(stadiumShape(23, 14, 14), 0.8, M.concreteDark);
    baseBand.position.y = 0.0;
    auditorium.add(baseBand);

    // cobertura sinuosa de concreto
    const roofShape = new THREE.Shape();
    const half = 27;
    const N = 48;
    roofShape.moveTo(-half, 8.2);
    for (let i = 0; i <= N; i++) {
      const x = -half + (2 * half * i) / N;
      const t = x / half;
      const y =
        10.6 +
        3.6 * Math.pow(Math.cos((t * Math.PI) / 2), 1.2) +
        0.9 * Math.sin(t * Math.PI * 1.5) * Math.cos((t * Math.PI) / 2);
      roofShape.lineTo(x, y);
    }
    roofShape.lineTo(half, 7.6);
    roofShape.lineTo(-half, 7.6);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 38,
      bevelEnabled: true,
      bevelThickness: 0.7,
      bevelSize: 0.7,
      bevelSegments: 3,
      curveSegments: 24,
    });
    roofGeo.translate(0, 0, -19);
    const roofMesh = new THREE.Mesh(roofGeo, M.concrete);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    auditorium.add(roofMesh);

    // entrada / vidro frontal
    const entry = new THREE.Mesh(new THREE.BoxGeometry(12, 4.6, 0.7), M.glassSoft);
    entry.position.set(0, 2.5, 13.2);
    auditorium.add(entry);
    const marquise = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 6), M.concrete);
    marquise.position.set(0, 5.4, 15.6);
    marquise.castShadow = true;
    auditorium.add(marquise);
  }
  auditorium.position.set(-152, 0, 52);
  auditorium.rotation.y = 0.2;
  auditorium.traverse((o) => {
    if (o.isMesh) o.userData.buildingId = 'auditorio';
  });
  root.add(auditorium);
  pickables.push({ id: 'auditorio', objects: [auditorium] });
  anchors.auditorio = new THREE.Vector3(-152, 19, 52);

  /* ------------------------------ Centro de Convivência -------------- */
  const centro = new THREE.Group();
  centro.name = 'centro';
  {
    const R = 30;
    const fh = 4.6;
    const levels = 3;
    for (let i = 0; i < levels; i++) {
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(R - 0.4, R - 0.4, fh - 0.7, 56, 1, true),
        M.glass
      );
      drum.position.y = i * fh + (fh - 0.7) / 2;
      centro.add(drum);
      const slab = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.9, R + 0.9, 0.75, 56), M.concrete);
      slab.position.y = i * fh;
      slab.castShadow = true;
      slab.receiveShadow = true;
      centro.add(slab);
    }
    const topSlab = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.4, R + 1.4, 0.8, 56), M.concrete);
    topSlab.position.y = levels * fh;
    topSlab.castShadow = true;
    centro.add(topSlab);

    // tambor central / átrio
    const atrium = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, levels * fh, 40, 1, true), M.concreteWarm);
    atrium.position.y = (levels * fh) / 2;
    centro.add(atrium);

    // cúpula de vidro central
    const domeY = levels * fh;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(14.5, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2),
      M.glassSoft
    );
    dome.scale.y = 0.62;
    dome.position.y = domeY - 0.2;
    centro.add(dome);
    const ribGroup = new THREE.Group();
    const ribGeo = new THREE.TorusGeometry(14.7, 0.22, 6, 36, Math.PI);
    for (let i = 0; i < 12; i++) {
      const rib = new THREE.Mesh(ribGeo, M.concrete);
      rib.rotation.y = (i / 12) * Math.PI * 2;
      rib.castShadow = true;
      ribGroup.add(rib);
    }
    ribGroup.scale.y = 0.62;
    ribGroup.position.y = domeY - 0.2;
    centro.add(ribGroup);

    // anel de cúpula
    const ring = new THREE.Mesh(new THREE.TorusGeometry(14.5, 0.5, 8, 48), M.concrete);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = domeY + 0.2;
    centro.add(ring);

    // marquises de entrada
    for (const a of [0.35, Math.PI * 0.9, Math.PI * 1.35]) {
      const ex = Math.cos(a) * (R + 0.3);
      const ez = Math.sin(a) * (R + 0.3);
      const ent = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 0.8), M.glassSoft);
      ent.position.set(ex, 2.4, ez);
      ent.rotation.y = -a + Math.PI / 2;
      centro.add(ent);
      const mq = new THREE.Mesh(new THREE.BoxGeometry(13, 0.45, 5), M.concrete);
      mq.position.set(Math.cos(a) * (R + 2.4), 5.4, Math.sin(a) * (R + 2.4));
      mq.rotation.y = -a + Math.PI / 2;
      mq.castShadow = true;
      centro.add(mq);
    }
  }
  centro.position.set(0, 0, -95);
  centro.traverse((o) => {
    if (o.isMesh) o.userData.buildingId = 'centro';
  });
  root.add(centro);
  pickables.push({ id: 'centro', objects: [centro] });
  anchors.centro = new THREE.Vector3(0, 25, -95);

  /* ------------------------------ Minas e Gerais --------------------- */
  function curvedTower(id, x, z, rotY) {
    const g = new THREE.Group();
    g.name = id;
    const Rc = 420;
    const thickness = 32;
    const halfAngle = 0.145; // comprimento ~ 122 m
    const segs = 26;
    const floors = 14;
    const fh = 4.2;
    const podiumH = 7.8;
    const voidIndex = 8; // 9º pavimento (índice 8)

    // pilotis: colunas em duas fileiras curvas
    const nCols = 16;
    const cols = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.8, 0.8, podiumH, 10),
      M.concrete,
      nCols * 2
    );
    const dA = (2 * halfAngle) / segs;
    let k = 0;
    for (let i = 0; i < nCols; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / nCols - 0.5) * 2 * halfAngle;
      for (const side of [-1, 1]) {
        const Rb = Rc + side * (thickness / 2 - 3.2);
        dummy.position.set(Rb * Math.cos(a), podiumH / 2, -(Rc + Rb * Math.sin(a)));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cols.setMatrixAt(k++, dummy.matrix);
      }
    }
    cols.castShadow = true;
    cols.receiveShadow = true;
    g.add(cols);

    // lâmina de vidro: trecho inferior (pilotis até 9º) e superior
    const lowerH = voidIndex * fh; // 8 pavimentos
    const convH = fh;
    const upperH = (floors - voidIndex - 1) * fh; // 5 pavimentos
    const lower = extrudeUp(arcShape(Rc, thickness, halfAngle), lowerH, M.glass, { curveSegments: 64 });
    lower.position.y = podiumH;
    g.add(lower);

    const conv = extrudeUp(arcShape(Rc, thickness - 10, halfAngle), convH, M.concreteWarm, {
      curveSegments: 64,
    });
    conv.position.y = podiumH + lowerH;
    g.add(conv);

    const upper = extrudeUp(arcShape(Rc, thickness, halfAngle), upperH, M.glass, { curveSegments: 64 });
    upper.position.y = podiumH + lowerH + convH;
    g.add(upper);

    // laje técnica / cobertura
    const topY = podiumH + lowerH + convH + upperH;
    const roof = extrudeUp(arcShape(Rc, thickness + 4.4, halfAngle), 1.1, M.concrete, { curveSegments: 64 });
    roof.position.y = topY;
    g.add(roof);
    const parapet = extrudeUp(arcShape(Rc, thickness + 2.2, halfAngle), 0.9, M.concreteWarm, {
      curveSegments: 64,
    });
    parapet.position.y = topY + 1.1;
    g.add(parapet);

    // laje de piso do térreo / cobertura dos pilotis
    const podiumSlab = extrudeUp(arcShape(Rc, thickness + 3.2, halfAngle), 1.0, M.concrete, {
      curveSegments: 64,
    });
    podiumSlab.position.y = podiumH - 0.5;
    g.add(podiumSlab);

    // faixas/lajes brancas em cada pavimento (instanciadas ao longo do arco)
    const bandLevels = [];
    for (let f = 0; f <= floors; f++) bandLevels.push(podiumH + f * fh);
    const bands = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      M.concrete,
      bandLevels.length * segs
    );
    let bi = 0;
    for (const y of bandLevels) {
      for (let i = 0; i < segs; i++) {
        const a = -Math.PI / 2 + (i + 0.5 - segs / 2) * dA;
        const px = Rc * Math.cos(a);
        const pz = -(Rc + Rc * Math.sin(a));
        const rotYArc = Math.atan2(Math.cos(a), -Math.sin(a));
        dummy.position.set(px, y - 0.42, pz);
        dummy.rotation.set(0, rotYArc, 0);
        dummy.scale.set(Rc * dA * 1.05, 0.84, thickness + 1.2);
        dummy.updateMatrix();
        bands.setMatrixAt(bi++, dummy.matrix);
      }
    }
    bands.castShadow = true;
    bands.receiveShadow = true;
    g.add(bands);

    // núcleos verticais salientes no fundo
    for (const off of [-0.55, 0.55]) {
      const a = -Math.PI / 2 + off * halfAngle;
      const Rb = Rc + thickness / 2 + 4.5;
      const core = new THREE.Mesh(new THREE.BoxGeometry(12, topY, 9), M.concrete);
      core.position.set(Rb * Math.cos(a), topY / 2, -(Rc + Rb * Math.sin(a)));
      core.rotation.y = Math.atan2(Math.cos(a), -Math.sin(a));
      core.castShadow = true;
      g.add(core);
    }

    // átrio de entrada (térreo)
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(22, podiumH - 0.6, 10), M.glassSoft);
    lobby.position.set(0, (podiumH - 0.6) / 2, 13.5);
    g.add(lobby);
    const lobbyRoof = new THREE.Mesh(new THREE.BoxGeometry(28, 0.6, 14), M.concrete);
    lobbyRoof.position.set(0, podiumH - 0.2, 14);
    lobbyRoof.castShadow = true;
    g.add(lobbyRoof);

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    g.traverse((o) => {
      if (o.isMesh) o.userData.buildingId = id;
    });
    root.add(g);
    pickables.push({ id, objects: [g] });
    return { group: g, topY };
  }
  const minas = curvedTower('minas', -152, -100, -0.36);
  const gerais = curvedTower('gerais', 152, -100, 0.36);
  anchors.minas = new THREE.Vector3(-152, minas.topY + 6, -100);
  anchors.gerais = new THREE.Vector3(152, gerais.topY + 6, -100);

  /* ------------------------------ Prédio Alterosas ------------------- */
  const alterosas = new THREE.Group();
  alterosas.name = 'alterosas';
  {
    const W = 66, D = 26, H = 23.5;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W - 3, H, D - 3), M.glass);
    body.position.y = H / 2 + 0.3;
    body.castShadow = true;
    alterosas.add(body);
    for (let f = 0; f <= 5; f++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(W, 0.9, D), M.concrete);
      band.position.y = 0.6 + f * ((H - 1) / 5);
      band.castShadow = true;
      band.receiveShadow = true;
      alterosas.add(band);
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(W + 4, 1.2, D + 4), M.concreteDark);
    base.position.y = 0.6;
    alterosas.add(base);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 8, 1.6, D - 8), M.concrete);
    roof.position.y = H + 1.2;
    roof.castShadow = true;
    alterosas.add(roof);
    const ent = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 8), M.glassSoft);
    ent.position.set(0, 3, D / 2 + 2);
    alterosas.add(ent);
    const mq = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 10), M.concrete);
    mq.position.set(0, 6.2, D / 2 + 3.4);
    mq.castShadow = true;
    alterosas.add(mq);
  }
  alterosas.position.set(0, 0, -252);
  alterosas.traverse((o) => {
    if (o.isMesh) o.userData.buildingId = 'alterosas';
  });
  root.add(alterosas);
  pickables.push({ id: 'alterosas', objects: [alterosas] });
  anchors.alterosas = new THREE.Vector3(0, 29, -252);

  /* ------------------------------ portal / placa de entrada ---------- */
  const signGroup = new THREE.Group();
  {
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.4, 15, 2.4), M.concrete);
      col.position.set(sx * 20, 7.5, 0);
      col.castShadow = true;
      signGroup.add(col);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(44, 3.6, 2.8), M.concrete);
    beam.position.set(0, 14.2, 0);
    beam.castShadow = true;
    signGroup.add(beam);
    const signTex = canvasTexture(1024, 160, (ctx, w, h) => {
      ctx.fillStyle = '#123a2c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f4c542';
      ctx.fillRect(0, h - 10, w, 6);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 46px Arial, Helvetica, sans-serif';
      ctx.fillText('CIDADE ADMINISTRATIVA PRESIDENTE TANCREDO NEVES', w / 2, 70);
      ctx.fillStyle = '#e8e6dc';
      ctx.font = '30px Arial, Helvetica, sans-serif';
      ctx.fillText('GOVERNO DO ESTADO DE MINAS GERAIS', w / 2, 116);
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 6.2),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
    );
    sign.position.set(0, 11.4, 1.6);
    signGroup.add(sign);
  }
  signGroup.position.set(0, 0, 286);
  root.add(signGroup);

  /* ------------------------------ morros ao fundo -------------------- */
  const hillsMat = new THREE.MeshStandardMaterial({ color: 0x3c5c44, roughness: 1 });
  const hillDefs = [
    [-420, -720, 420, 130, 260],
    [120, -860, 520, 170, 320],
    [640, -700, 380, 120, 240],
    [-820, -520, 360, 110, 220],
    [860, -480, 400, 120, 230],
    [-180, -1020, 520, 150, 300],
  ];
  for (const [hx, hz, rx, ry, rz] of hillDefs) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), hillsMat);
    hill.scale.set(rx, ry, rz);
    hill.position.set(hx, -ry * 0.15, hz);
    root.add(hill);
  }

  /* ------------------------------ árvores ---------------------------- */
  const zones = [
    [85, 10, 110],
    [-152, 52, 48],
    [0, -95, 44],
    [-152, -100, 100],
    [152, -100, 100],
    [-118, 168, 48],
    [122, 172, 50],
    [-305, 105, 105],
    [305, 85, 100],
  ];
  function isFree(x, z) {
    if (Math.abs(x) > 560 || z < -330 || z > 300) return false;
    for (const [cx, cz, r] of zones) {
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < r * r) return false;
    }
    // praça pavimentada e eixo
    if (Math.abs(x) < 78 && z > 72 && z < 270) return false;
    // avenida de acesso
    if (Math.abs(x) < 24 && z > 260) return false;
    // Alterosas
    if (Math.abs(x) < 46 && z > -276 && z < -228) return false;
    // estacionamento traseiro
    if (Math.abs(x) < 136 && z > -204 && z < -148) return false;
    // vias laterais
    if (Math.abs(Math.abs(x) - 345) < 9 && z > 95 && z < 300) return false;
    // rodovia
    return z < 325;
  }
  const treeCount = typeof window !== 'undefined' && window.__CAMGM_LOW_POWER__ ? 130 : 430;
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 5, 6);
  trunkGeo.translate(0, 2.5, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.95 }), treeCount);
  const leaves = new THREE.InstancedMesh(
    leafGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
    treeCount
  );
  const leafColors = [0x4f7d3c, 0x5f8f45, 0x3f6f36, 0x6b9b4a, 0x487540];
  let ti = 0;
  let guard = 0;
  while (ti < treeCount && guard < treeCount * 30) {
    guard++;
    const x = (rng() * 2 - 1) * 560;
    const z = -330 + rng() * 630;
    if (!isFree(x, z)) continue;
    const s = 0.75 + rng() * 0.9;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rng() * 6.28, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(ti, dummy.matrix);
    dummy.position.set(x, 5 * s + 2.3 * s, z);
    dummy.rotation.set(rng(), rng(), rng());
    dummy.scale.set(4.1 * s, 3.5 * s, 4.1 * s);
    dummy.updateMatrix();
    leaves.setMatrixAt(ti, dummy.matrix);
    col.setHex(leafColors[Math.floor(rng() * leafColors.length)]);
    leaves.setColorAt(ti, col);
    ti++;
  }
  trunks.count = ti;
  leaves.count = ti;
  trunks.castShadow = true;
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  root.add(trunks, leaves);

  /* ------------------------------ carros em movimento ---------------- */
  const movingCars = [];
  {
    const bodyGeo = new THREE.BoxGeometry(4.4, 1.3, 1.9);
    bodyGeo.translate(0, 0.85, 0);
    const cabGeo = new THREE.BoxGeometry(2.4, 0.75, 1.7);
    cabGeo.translate(-0.2, 1.85, 0);
    for (let i = 0; i < 9; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: carColors[Math.floor(rng() * carColors.length)],
        roughness: 0.35,
        metalness: 0.6,
      });
      g.add(new THREE.Mesh(bodyGeo, mat));
      g.add(new THREE.Mesh(cabGeo, new THREE.MeshStandardMaterial({ color: 0x16232e, roughness: 0.15, metalness: 0.7 })));
      g.position.set((rng() * 2 - 1) * 520, 0.12, dir === 1 ? 338.5 : 359.5);
      g.rotation.y = dir === 1 ? 0 : Math.PI;
      root.add(g);
      movingCars.push({ obj: g, dir, speed: 16 + rng() * 12 });
    }
  }

  /* ------------------------------ API do complexo -------------------- */
  const nightRefs = { lampsOn: false };

  function setNight(on) {
    nightRefs.lampsOn = on;
    for (const m of glassMats) m.emissiveIntensity = on ? 0.95 : 0;
    lampBulbMat.emissiveIntensity = on ? 3.2 : 0.15;
    M.water.color.setHex(on ? 0x16323d : 0x2b6c7b);
  }

  const tmp = new THREE.Color();
  function update(time, dt) {
    // bandeiras ao vento
    for (const f of flags) {
      const pos = f.mesh.geometry.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < arr.length; i += 3) {
        const ox = f.orig[i];
        const oy = f.orig[i + 1];
        const k = ox / f.w;
        const wave =
          Math.sin(ox * 0.75 - time * 5.2 + f.phase + oy * 0.4) * 0.75 +
          Math.sin(ox * 0.32 - time * 3.1 + f.phase) * 0.45;
        arr[i + 2] = wave * k * k;
        arr[i + 1] = oy + Math.sin(ox * 0.5 - time * 4 + f.phase) * 0.18 * k;
      }
      pos.needsUpdate = true;
    }
    // carros na rodovia
    for (const c of movingCars) {
      c.obj.position.x += c.dir * c.speed * dt;
      if (c.obj.position.x > 640) c.obj.position.x = -640;
      if (c.obj.position.x < -640) c.obj.position.x = 640;
    }
    // leve respiração na água
    const t = 0.5 + Math.sin(time * 0.6) * 0.5;
    tmp.setHex(nightRefs.lampsOn ? 0x16323d : 0x2b6c7b).lerp(new THREE.Color(0x2f7c8c), t * 0.15);
    M.water.color.copy(tmp);
  }

  return {
    root,
    pickables,
    anchors,
    setNight,
    update,
  };
}
