/* =====================================================================
   PEB · Escena 3D (three.js r158). Planta ilustrativa, no es una planta real.
   Unidades: metros. x hacia el este, z hacia el sur, y hacia arriba.
   ===================================================================== */
(function () {
'use strict';
const T = THREE;
const E = {};                 // API pública: window.Escena
let renderer, scene, camera, sol, reloj = 0;
const techos = [], animados = [], etiquetas = [], clicables = [];
const pantallas = [];          // pantallas con textura dinámica (HMI de cada máquina y tablero)
let hemi = null, techoEnvasado = null;
const PICK_MAT = new T.MeshBasicMaterial({ visible: false });
function zonaPick(datos, cx, cy, cz, w, h, d, padre) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), PICK_MAT); m.position.set(cx, cy, cz); m.userData = datos; (padre || scene).add(m); clicables.push(m); return m;
}
function pantalla(w, h, cw, ch) {
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
  return { m, ctx: c.getContext('2d'), tex, W: cw, H: ch };
}

/* ---------------- materiales y piezas ---------------- */
const matCache = {};
function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!matCache[k]) matCache[k] = new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05 }, o));
  return matCache[k];
}
const METAL = (c = 0xc9d2d8) => mat(c, { roughness: 0.35, metalness: 0.75 });
const VIDRIO = mat(0x9fd3ea, { roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.45 });
function sombra(m, c = true, r = true) { m.castShadow = c; m.receiveShadow = r; return m; }
function caja(w, h, d, m, x, y, z, padre) {
  const o = sombra(new T.Mesh(new T.BoxGeometry(w, h, d), m)); o.position.set(x, y, z); (padre || scene).add(o); return o;
}
function cil(rt, rb, h, m, x, y, z, padre, seg = 24) {
  const o = sombra(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m)); o.position.set(x, y, z); (padre || scene).add(o); return o;
}
function esfera(r, m, x, y, z, padre, phiLen = Math.PI) {
  const o = sombra(new T.Mesh(new T.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, phiLen), m)); o.position.set(x, y, z); (padre || scene).add(o); return o;
}
function grupo(x = 0, y = 0, z = 0, padre) { const g = new T.Group(); g.position.set(x, y, z); (padre || scene).add(g); return g; }

/* Letrero con texto (textura de canvas) */
function letrero(texto, w, x, y, z, ry = 0, o = {}) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  c.width = 1024; c.height = Math.round(1024 * (o.alto || 0.18));
  ctx.fillStyle = o.fondo || '#14324a'; ctx.fillRect(0, 0, c.width, c.height);
  if (o.borde !== false) { ctx.strokeStyle = o.bordeColor || '#f3ba66'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, c.width - 10, c.height - 10); }
  ctx.fillStyle = o.color || '#ffffff'; let f = Math.round(c.height * 0.55);
  ctx.font = `800 ${f}px "Segoe UI", system-ui, sans-serif`;
  while (ctx.measureText(texto).width > c.width - 60 && f > 10) { f -= 2; ctx.font = `800 ${f}px "Segoe UI", system-ui, sans-serif`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(texto, c.width / 2, c.height / 2 + 2);
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(w, w * c.height / c.width), new T.MeshBasicMaterial({ map: tx, side: o.doble ? T.DoubleSide : T.FrontSide }));
  m.position.set(x, y, z); m.rotation.y = ry; if (o.plano) m.rotation.x = -Math.PI / 2; (o.padre || scene).add(m); return m;
}
function etiqueta(id, texto, x, y, z, area) { etiquetas.push({ id, texto, pos: new T.Vector3(x, y, z), area }); }

/* ---------------- cielo, terreno y montañas ---------------- */
function cielo() {
  const geo = new T.SphereGeometry(1400, 32, 16);
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color(0x3f86c9) }, b: { value: new T.Color(0xdbeaf5) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 a; uniform vec3 b; varying float h; void main(){ gl_FragColor = vec4(mix(b, a, pow(max(h,0.0),0.6)),1.0); }' });
  scene.add(new T.Mesh(geo, m));
  scene.fog = new T.Fog(0xcfdfea, 380, 1300);
}
function terreno() {
  const suelo = new T.Mesh(new T.PlaneGeometry(3000, 3000), mat(0xa89a74, { roughness: 1 }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.y = -0.05; suelo.receiveShadow = true; scene.add(suelo);
  const predio = new T.Mesh(new T.PlaneGeometry(330, 260), mat(0xb9b9b0, { roughness: 0.95 }));
  predio.rotation.x = -Math.PI / 2; predio.position.set(5, 0, 10); predio.receiveShadow = true; scene.add(predio);
  const asf = mat(0x3d4146, { roughness: 0.9 });
  const losa = (w, d, x, z) => { const p = new T.Mesh(new T.PlaneGeometry(w, d), asf); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.02, z); p.receiveShadow = true; scene.add(p); return p; };
  losa(110, 52, -78, 72);          // patio de camiones
  losa(14, 50, -30, 112);          // acceso principal
  losa(300, 10, 5, -102);          // vía norte
  losa(10, 200, 155, 0);           // vía este
  losa(300, 9, 5, 100);            // vía sur
  losa(60, 30, 45, 103);           // parqueo
  // marcas viales
  const blanco = mat(0xf2f2f2), amarillo = mat(0xf2c230);
  for (let z = 92; z < 135; z += 5) caja(0.2, 0.03, 2.4, blanco, -30, 0.04, z);
  for (let k = 0; k < 12; k++) { const x = -114 + k * 4.6; caja(0.15, 0.03, 9, amarillo, x - 2.2, 0.04, 54); }
  for (let k = 0; k < 9; k++) caja(0.15, 0.03, 4.6, blanco, 26 + k * 5, 0.04, 103);
  // cerco perimetral
  const cerco = mat(0x7d868c, { metalness: 0.4, roughness: 0.5 });
  const lados = [[5, -125, 330, 0], [5, 140, 330, 0], [-160, 7, 265, 1], [170, 7, 265, 1]];
  for (const [x, z, L, r] of lados) {
    const g = grupo(x, 0, z); if (r) g.rotation.y = Math.PI / 2;
    for (let s = -L / 2; s <= L / 2; s += 6) cil(0.07, 0.07, 2.4, cerco, s, 1.2, 0, g, 6);
    const malla = new T.Mesh(new T.PlaneGeometry(L, 2.2), mat(0x8a949b, { transparent: true, opacity: 0.25, side: T.DoubleSide }));
    malla.position.set(0, 1.2, 0); g.add(malla);
  }
  // montañas (cordillera genérica)
  const roca = mat(0x7b6f63, { roughness: 1, flatShading: true }), nieve = mat(0xf4f6f8, { roughness: 0.8, flatShading: true });
  const R = (a) => { const x = Math.sin(a * 12.9898) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2, d = 820 + R(i) * 280, h = 90 + R(i + 7) * 230, r = 120 + R(i + 3) * 150;
    const m = new T.Mesh(new T.ConeGeometry(r, h, 7), roca); m.position.set(Math.cos(a) * d, h / 2 - 5, Math.sin(a) * d); scene.add(m);
    if (h > 210) { const n = new T.Mesh(new T.ConeGeometry(r * 0.32, h * 0.32, 7), nieve); n.position.set(m.position.x, h - h * 0.16 - 5, m.position.z); scene.add(n); }
  }
  // árboles (eucaliptos) alrededor de oficinas y acceso
  const copa = mat(0x5f7d4a, { roughness: 1, flatShading: true }), tronco = mat(0x7a5a3a);
  const arbol = (x, z, s = 1) => { cil(0.25 * s, 0.35 * s, 6 * s, tronco, x, 3 * s, z, null, 6); const c = new T.Mesh(new T.IcosahedronGeometry(2.6 * s, 0), copa); c.position.set(x, 7.5 * s, z); c.castShadow = true; scene.add(c); };
  for (let k = 0; k < 9; k++) arbol(10 + k * 7, 92, 0.9 + (k % 3) * 0.1);
  for (let k = 0; k < 6; k++) arbol(-44, 95 + k * 7);
  for (let k = 0; k < 10; k++) arbol(-150 + k * 4, 130);
}

/* ---------------- edificios ---------------- */
function nave(x0, z0, x1, z1, alto, color, nombre, o = {}) {
  const g = grupo(); const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const pared = mat(color, { roughness: 0.85 });
  const zocalo = mat(0x6d7780);
  // muros con un zócalo y franjas de ventanas
  caja(w, alto, 0.4, pared, cx, alto / 2, z0, g); caja(w, alto, 0.4, pared, cx, alto / 2, z1, g);
  caja(0.4, alto, d, pared, x0, alto / 2, cz, g); caja(0.4, alto, d, pared, x1, alto / 2, cz, g);
  for (const [a, b, x, z] of [[w + 0.2, 0.7, cx, z0], [w + 0.2, 0.7, cx, z1], [0.7, d + 0.2, x0, cz], [0.7, d + 0.2, x1, cz]]) caja(a, 1.2, b, zocalo, x, 0.6, z, g);   // zócalo perimetral
  if (o.ventanas !== false) for (let x = x0 + 4; x < x1 - 3; x += 7) { caja(4.5, 1.6, 0.1, VIDRIO, x, alto - 2.4, z0 - 0.25, g); caja(4.5, 1.6, 0.1, VIDRIO, x, alto - 2.4, z1 + 0.25, g); }
  // techo (grupo removible) con lucernarios
  const techo = grupo(0, 0, 0, g);
  caja(w + 1.2, 0.5, d + 1.2, mat(o.techo || 0xb8c0c6, { roughness: 0.6, metalness: 0.3 }), cx, alto + 0.25, cz, techo);
  for (let x = x0 + 6; x < x1 - 4; x += 10) caja(3, 0.8, d * 0.7, mat(0xdfe9ef, { transparent: true, opacity: 0.7 }), x, alto + 0.8, cz, techo);
  techo.userData.nombre = nombre; techos.push(techo);
  // piso interior
  const piso = new T.Mesh(new T.PlaneGeometry(w - 0.6, d - 0.6), mat(o.piso || 0xc5cbcf, { roughness: 0.6 }));
  piso.rotation.x = -Math.PI / 2; piso.position.set(cx, 0.04, cz); piso.receiveShadow = true; g.add(piso);
  return g;
}

function edificioEnvasado() {
  nave(-50, -5, 50, 45, 12, 0xe7ebee, 'Envasado', { piso: 0xbfc7cc });
  techoEnvasado = techos[techos.length - 1];
  interiorEnvasado();
  letrero('ENVASADO · LÍNEA 1', 26, 0, 9.5, 45.3, 0);
  letrero('ENVASADO', 22, 0, 9.5, -5.3, Math.PI);
  caja(8, 6, 0.3, mat(0x3c4a55), -50.2, 3, 32).rotation.y = Math.PI / 2;       // portón hacia el almacén
  // pasillos peatonales pintados
  const verde = mat(0x2e9f5a);
  caja(96, 0.03, 1.6, verde, 0, 0.06, 19); caja(1.6, 0.03, 46, verde, -46, 0.06, 20);
  letrero('PASILLO PEATONAL', 8, -20, 0.08, 19, 0, { plano: true, fondo: '#2e9f5a', bordeColor: '#ffffff', alto: 0.16 });
  etiqueta('envasado', 'Envasado', 0, 15, 20, 'envasado');
}
function marco(cx, cz, w, d, c = 0xf2c230) {
  const m = mat(c, { roughness: 0.7 });
  for (const [a, b, x, z] of [[w, 0.12, cx, cz - d / 2], [w, 0.12, cx, cz + d / 2], [0.12, d, cx - w / 2, cz], [0.12, d, cx + w / 2, cz]]) caja(a, 0.02, b, m, x, 0.055, z).castShadow = false;
}
function cerca(x0, z0, x1, z1) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.5)), am = mat(0xf2c230), malla = mat(0x2b3036, { transparent: true, opacity: 0.35 });
  for (let k = 0; k <= n; k++) cil(0.05, 0.05, 2, am, x0 + (x1 - x0) * k / n, 1, z0 + (z1 - z0) * k / n, null, 6);
  const p = caja(0.03, 1.8, L, malla, (x0 + x1) / 2, 1.05, (z0 + z1) / 2); p.rotation.y = Math.atan2(x1 - x0, z1 - z0); p.castShadow = false;
}
function interiorEnvasado() {
  const t = techoEnvasado, alto = 12, acero = mat(0x6f7c87, { metalness: 0.55, roughness: 0.45 });
  // cielo raso claro, cerchas, luminarias, ducto y bandeja de cables (se quitan con el techo)
  const cielo = new T.Mesh(new T.PlaneGeometry(99, 49), mat(0xe4e9ec, { roughness: 0.9, emissive: 0x2a3036 }));
  cielo.rotation.x = Math.PI / 2; cielo.position.set(0, alto - 0.05, 20); t.add(cielo);
  for (let x = -45; x <= 45; x += 10) {
    caja(0.2, 0.22, 49, acero, x, alto - 0.25, 20, t); caja(0.2, 0.22, 49, acero, x, alto - 1.45, 20, t);
    for (let z = -3; z <= 43; z += 6.5) caja(0.12, 1.2, 0.12, acero, x, alto - 0.85, z, t);
  }
  const luz = mat(0xffffff, { emissive: 0xfff3d6, emissiveIntensity: 1.4 });
  for (let x = -40; x <= 40; x += 10) for (const z of [3, 13, 26, 37]) caja(0.5, 0.12, 2.6, luz, x, alto - 1.7, z, t).castShadow = false;
  const ducto = cil(0.55, 0.55, 96, METAL(), 0, alto - 2.4, -2.6, t, 16); ducto.rotation.z = Math.PI / 2;
  caja(96, 0.12, 0.6, mat(0xf2c230), 0, alto - 3, 42.5, t);
  // columnas perimetrales con protección amarilla
  for (let x = -43.75; x <= 44; x += 12.5) for (const z of [-4.4, 44.4]) { caja(0.6, alto, 0.6, mat(0x5b6b78, { metalness: 0.4, roughness: 0.5 }), x, alto / 2, z); caja(0.72, 1.2, 0.72, mat(0xf2c230), x, 0.6, z); }
  // carril de montacargas y señalética
  const am = mat(0xf2c230, { roughness: 0.7 });
  caja(40, 0.02, 0.15, am, -30, 0.055, 34.2).castShadow = false; caja(40, 0.02, 0.15, am, -30, 0.055, 38.8).castShadow = false;
  letrero('ZONA DE MONTACARGAS', 8, -32, 0.07, 36.5, 0, { plano: true, fondo: '#f2c230', color: '#14324a', bordeColor: '#14324a', alto: 0.14 });
  letrero('USO OBLIGATORIO DE EPP · CASCO · LENTES · PROTECTOR AUDITIVO', 10, -38, 3.2, -4.7, 0, { fondo: '#1f6fb2', bordeColor: '#ffffff', alto: 0.12 });
  letrero('PRECAUCIÓN · TRÁNSITO DE MONTACARGAS', 8, -30, 3.2, 44.7, Math.PI, { fondo: '#f2c230', color: '#14324a', bordeColor: '#14324a', alto: 0.12 });
  letrero('META DEL TURNO: OEE ≥ 85 %', 6, 20, 3.2, -4.7, 0, { fondo: '#14324a', alto: 0.14 });
  // tablero de producción (andon) en la pared norte
  caja(8.4, 4.9, 0.2, mat(0x1d2730), -20, 6.5, -4.6);
  const tb = pantalla(8, 4.5, 640, 360); tb.m.position.set(-20, 6.5, -4.48); scene.add(tb.m); pantallas.push(Object.assign(tb, { tipo: 'tablero' }));
  zonaPick({ tipo: 'zona', id: 'tablero' }, -20, 6.5, -4.3, 8.4, 4.9, 0.4);
  // cerco de seguridad de la celda de paletizado
  cerca(-6.5, 27, 2.5, 27); cerca(2.5, 27, 2.5, 29.2); cerca(2.5, 30.8, 2.5, 34.5); cerca(2.5, 34.5, -6.5, 34.5); cerca(-6.5, 27, -6.5, 31.5);
}
function edificioAlmacen() {
  nave(-122, -5, -55, 45, 14, 0xdfe4e8, 'Almacén', { piso: 0xc9cdd0 });
  letrero('ALMACÉN DE PRODUCTO TERMINADO', 34, -88.5, 11.2, 45.3, 0);
  // racks
  const azul = mat(0x2b5da8, { metalness: 0.5, roughness: 0.4 }), naranja = mat(0xe8741c, { metalness: 0.4, roughness: 0.5 });
  for (const z of [3, 13, 23, 33]) {
    for (let x = -116; x <= -64; x += 4) cil(0.08, 0.08, 9, azul, x, 4.5, z, null, 6);
    for (const y of [0.2, 3, 6, 8.9]) caja(52, 0.15, 2.4, naranja, -90, y, z);
  }
  // andenes (puertas y rampas niveladoras)
  for (let k = 0; k < 12; k++) {
    const x = -114 + k * 4.6;
    caja(3.4, 3.8, 0.2, mat(0x56616b, { metalness: 0.5 }), x, 2.6, 45.35);
    caja(3.6, 1.2, 1.6, mat(0x3c4247), x, 0.6, 46.3);
    letrero(String(k + 1), 1.6, x, 5, 45.5, 0, { fondo: '#f3ba66', color: '#14324a', alto: 0.5 });
  }
  etiqueta('almacen', 'Almacén y andenes', -88, 17, 20, 'despacho');
}
function edificioElaboracion() {
  nave(-22, -80, 32, -35, 24, 0xd9dee2, 'Cocimiento', { piso: 0xb8a990 });
  letrero('COCIMIENTO', 20, 5, 20, -34.7, 0);
  // fachada de vidrio para ver las ollas
  caja(30, 14, 0.15, VIDRIO, 5, 9, -34.5);
  const cobre = mat(0xb87333, { metalness: 0.85, roughness: 0.3 }), inox = METAL();
  const ollas = [['Macerador', -10], ['Filtro lauter', 2], ['Olla de hervor', 14], ['Whirlpool', 24]];
  for (const [n, x] of ollas) {
    cil(4, 4, 7, x === 14 ? cobre : inox, x, 4.5, -55); esfera(4, x === 14 ? cobre : inox, x, 8, -55, null, Math.PI / 2);
    cil(0.4, 0.4, 14, inox, x, 16, -55, null, 10);
    letrero(n.toUpperCase(), 7, x, 2.4, -50.9, 0, { alto: 0.16 });
  }
  caja(46, 0.3, 3, mat(0x4b5560), 7, 9, -49);  // pasarela
  // molino y tolva
  caja(5, 8, 5, mat(0x8b939a), -16, 4, -72); cil(2.6, 0.6, 4, inox, -16, 10, -72);
  etiqueta('cocimiento', 'Cocimiento', 5, 28, -57, 'elaboracion');
  // vapor
  animados.push(vapor(14, 30, -55, 0.9));
}
function silos() {
  const g = grupo(-60, 0, -72), m = mat(0xd5d9dc, { metalness: 0.5, roughness: 0.35 });
  const pos = [[-12, -8], [-3, -8], [6, -8], [-12, 4], [-3, 4], [6, 4]];
  for (const [x, z] of pos) { cil(4, 4, 22, m, x, 11 + 2, z, g); new T.Mesh(); const c = new T.Mesh(new T.ConeGeometry(4.1, 3, 24), m); c.position.set(x, 25.5, z); c.castShadow = true; g.add(c);
    for (const dx of [-3, 3]) for (const dz of [-3, 3]) cil(0.25, 0.25, 2, mat(0x4b5560), x + dx, 1, z + dz, g, 6); }
  caja(4, 32, 4, mat(0xb0b7bd), 13, 16, -2, g);                 // elevador de cangilones
  caja(28, 1.2, 1.4, mat(0x7d868c), -2, 30, -2, g);             // transportador superior
  letrero('SILOS DE MALTA Y ADJUNTOS', 18, -3, 5, 9.2, 0, { padre: g });
  etiqueta('silos', 'Silos de malta', -60, 32, -72, 'elaboracion');
}
function fermentacion() {
  const g = grupo(80, 0, -62), m = mat(0xe3e7ea, { metalness: 0.7, roughness: 0.28 }), pata = mat(0x8a949b, { metalness: 0.5 });
  let k = 0;
  for (let fx = 0; fx < 6; fx++) for (let fz = 0; fz < 3; fz++) {
    const x = -27 + fx * 10.8, z = -12 + fz * 11; k++;
    cil(3.6, 3.6, 15, m, x, 12.5, z, g); esfera(3.6, m, x, 20, z, g, Math.PI / 2);
    const cono = new T.Mesh(new T.ConeGeometry(3.6, 4, 24), m); cono.rotation.x = Math.PI; cono.position.set(x, 3, z); cono.castShadow = true; g.add(cono);
    for (const a of [0, 2.1, 4.2]) cil(0.18, 0.18, 5, pata, x + Math.cos(a) * 3, 2.5, z + Math.sin(a) * 3, g, 6);
    caja(2.2, 0.9, 0.05, mat(0x14324a), x, 13, z + 3.62, g);
  }
  caja(64, 0.3, 2, mat(0x4b5560), 0, 21.6, -6.5, g); caja(64, 0.3, 2, mat(0x4b5560), 0, 21.6, 4.5, g);   // pasarelas
  letrero('FERMENTACIÓN Y MADURACIÓN', 22, 0, 2.2, 21, 0, { padre: g });
  etiqueta('fermentacion', 'Fermentación y maduración', 80, 26, -62, 'elaboracion');
}
function filtracionBBT() {
  nave(62, -22, 98, 0, 10, 0xe3e7ea, 'Filtración', { ventanas: true });
  letrero('FILTRACIÓN', 12, 80, 7.5, 0.3, 0);
  const m = mat(0xdde2e6, { metalness: 0.7, roughness: 0.3 });
  for (let k = 0; k < 4; k++) { cil(2.6, 2.6, 12, m, 68 + k * 7, 6.5, 10); esfera(2.6, m, 68 + k * 7, 12.5, 10, null, Math.PI / 2); }
  letrero('TANQUES DE CERVEZA FILTRADA (BBT)', 20, 78.5, 1.6, 13, 0, { alto: 0.12 });
  // rack de tuberías hacia la llenadora
  const tubo = mat(0xb0b8be, { metalness: 0.8, roughness: 0.3 }), viga = mat(0x7d6a52);
  for (let x = 52; x <= 64; x += 4) { cil(0.15, 0.15, 7, viga, x, 3.5, 10, null, 6); }
  for (const [y, c] of [[6.6, tubo], [7.1, mat(0xf2c230)], [7.6, mat(0x2fb5d6)]]) { const p = cil(0.18, 0.18, 14, c, 57, y, 10, null, 8); p.rotation.z = Math.PI / 2; }
  etiqueta('filtracion', 'Filtración y BBT', 80, 16, 0, 'elaboracion');
}
function servicios() {
  // calderas
  nave(118, -25, 142, 0, 9, 0xcfd5da, 'Calderas', { ventanas: false });
  cil(1.3, 1.6, 30, mat(0x9aa3a9, { metalness: 0.4 }), 138, 15, -21);
  for (const y of [22, 27]) cil(1.35, 1.35, 1.2, mat(0xd93c2f), 138, y, -21);
  letrero('SALA DE CALDERAS', 12, 130, 6.5, 0.3, 0);
  animados.push(vapor(138, 31, -21, 1.3));
  etiqueta('calderas', 'Calderas', 130, 14, -12, 'servicios');
  // planta de CO2
  const blanco = mat(0xf2f4f5, { metalness: 0.4, roughness: 0.35 });
  for (const z of [20, 30]) { const t = cil(2.2, 2.2, 16, blanco, 130, 3, z); t.rotation.z = Math.PI / 2; }
  esfera(4.5, blanco, 146, 5.5, 25, null, Math.PI * 2);
  letrero('PLANTA DE CO₂', 10, 130, 6.6, 33, 0);
  etiqueta('co2', 'Planta de CO₂', 136, 12, 25, 'servicios');
  // tratamiento de agua
  const agua = mat(0x2f8fc0, { roughness: 0.2, metalness: 0.1 });
  for (let k = 0; k < 3; k++) { cil(3.5, 3.5, 10, mat(0xcfd8de, { metalness: 0.4 }), -118 + k * 9, 5, -70); }
  caja(22, 1.4, 12, mat(0x9aa4aa), -109, 0.7, -55); caja(20, 0.2, 10, agua, -109, 1.42, -55);
  letrero('TRATAMIENTO DE AGUA', 14, -109, 2.6, -48.6, 0);
  etiqueta('agua', 'Tratamiento de agua', -109, 14, -62, 'servicios');
  // PTAR
  for (const [x, z] of [[118, 82], [140, 82]]) { cil(9, 9, 3, mat(0x9aa4aa), x, 1.5, z, null, 40); cil(8.4, 8.4, 0.2, mat(0x5d7f62, { roughness: 0.3 }), x, 3, z, null, 40);
    const brazo = caja(17, 0.3, 0.6, mat(0xf2c230), x, 3.4, z); animados.push({ tick: (dt) => { brazo.rotation.y += dt * 0.15; } }); }
  caja(18, 2, 30, mat(0x9aa4aa), 129, 1, 108); caja(17, 0.2, 29, mat(0x6f8a5e), 129, 2.01, 108);
  letrero('PLANTA DE TRATAMIENTO DE AGUAS RESIDUALES', 22, 129, 3, 123.5, 0, { alto: 0.12 });
  etiqueta('ptar', 'PTAR', 129, 12, 95, 'servicios');
}
function oficinas() {
  const g = grupo(42, 0, 72);
  caja(40, 9, 18, mat(0xf0f2f4), 0, 4.5, 0, g);
  for (let y = 2.2; y < 9; y += 3.4) caja(40.2, 1.8, 18.2, VIDRIO, 0, y, 0, g);
  caja(42, 0.6, 20, mat(0x5b6670), 0, 9.3, 0, g);
  letrero('LABORATORIO DE CALIDAD · OFICINAS', 26, 0, 10.6, 9.2, 0, { padre: g, alto: 0.14 });
  etiqueta('lab', 'Laboratorio y oficinas', 42, 14, 72, 'servicios');
  // autos en el parqueo
  const colores = [0xd93c2f, 0x2b6cb0, 0xf2f2f2, 0x3a3f45, 0x9aa3a9, 0x2e9f5a];
  for (let k = 0; k < 10; k++) { const x = 23 + (k % 9) * 5, z = k < 9 ? 98 : 108; caja(2, 1.1, 4.2, mat(colores[k % 6], { metalness: 0.5, roughness: 0.4 }), x, 0.75, z); caja(1.8, 0.7, 2.2, VIDRIO, x, 1.6, z + 0.2); }
  // portería y barrera
  caja(6, 3.5, 5, mat(0xe9edf0), -40, 1.75, 125); caja(6.4, 0.4, 5.4, mat(0x5b6670), -40, 3.7, 125);
  const barrera = caja(7, 0.18, 0.18, mat(0xd93c2f), -33, 1.1, 120); barrera.geometry.translate(3.5, 0, 0); barrera.position.x = -36.5;
  E.barrera = barrera;
  letrero('PEB · PLANTA ILUSTRATIVA', 16, -40, 6.8, 127.7, 0, { fondo: '#071321' });
  const tot = caja(1, 9, 5, mat(0x14324a), -18, 4.5, 132); letrero('PEB', 4, -17.45, 7, 132, Math.PI / 2, { fondo: '#14324a', alto: 0.45 });
  etiqueta('porteria', 'Portería', -40, 8, 125, 'despacho');
}

/* vapor: partículas simples */
function vapor(x, y, z, s) {
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); return t; })();
  const ps = []; for (let i = 0; i < 14; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.6 })); sp.position.set(x, y, z); sp.userData.f = i / 14; scene.add(sp); ps.push(sp); }
  return { tick(dt) { for (const p of ps) { p.userData.f = (p.userData.f + dt * 0.12) % 1; const f = p.userData.f; p.position.set(x + f * 6, y + f * 14, z + Math.sin(f * 6) * 1.5); const k = (2 + f * 9) * s; p.scale.set(k, k, 1); p.material.opacity = 0.55 * (1 - f); } } };
}

/* ---------------- línea de envasado ---------------- */
const MAQ = [
  { x: -40, z: 6, tipo: 'despal' }, { x: -24, z: 6, tipo: 'lavad' }, { x: -10, z: 6, tipo: 'ebi' }, { x: 2, z: 6, tipo: 'llen' },
  { x: 25, z: 6, tipo: 'paste' }, { x: 34, z: 30, tipo: 'etiq' }, { x: 24, z: 30, tipo: 'fbi' }, { x: 12, z: 30, tipo: 'empac' }, { x: -2, z: 30, tipo: 'palet' },
];
const RUTAS = [   // cinta de acumulación a la salida de cada estación (buffer)
  [[-37, 6], [-30, 6]], [[-18, 6], [-11.5, 6]], [[-8.5, 6], [-6, 6], [-6, 15], [2, 15], [2, 9.4]],
  [[5.4, 6], [13, 6]], [[37, 6], [44, 6], [44, 30], [36, 30]], [[32, 30], [25.5, 30]], [[22.5, 30], [15, 30]], [[9, 30], [0.5, 30]],
];
const COLORES_ESTADO = [0x2ecc71, 0xf2c230, 0x3c8dde, 0xe74c3c];
const maquinas = [];
function andon(g, y) {
  const poste = cil(0.06, 0.06, 1.2, mat(0x333b42), 0, y + 0.6, 0, g, 6);
  const luz = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.5, 12), new T.MeshStandardMaterial({ color: 0x2ecc71, emissive: 0x2ecc71, emissiveIntensity: 1.2 }));
  luz.position.set(0, y + 1.4, 0); g.add(luz); return luz;
}
function construirMaquina(i, d) {
  const g = grupo(d.x, 0, d.z), inox = METAL(), gris = mat(0x56616b), azul = mat(0x2b6cb0, { roughness: 0.5 });
  let alto = 3, rotor = null, ancho = 4, fondo = 4;
  switch (d.tipo) {
    case 'despal': caja(6, 3.2, 6, azul, 0, 1.6, 0, g); caja(6.4, 0.3, 6.4, gris, 0, 3.4, 0, g); caja(1.4, 1.4, 1.4, mat(0x9a7b4f), -1.5, 3.9, 0, g); alto = 4; ancho = 6; fondo = 6; break;
    case 'lavad': caja(12, 6, 7, mat(0x8aa0ae, { metalness: 0.5, roughness: 0.35 }), 0, 3, 0, g); for (let k = -4; k <= 4; k += 2.6) caja(1.6, 1.4, 0.1, VIDRIO, k, 3.6, 3.56, g);
      cil(0.3, 0.3, 4, inox, 4, 8, -2, g, 8); animados.push(vapor(-24 + 4, 10, 4, 0.35)); alto = 6; ancho = 12; fondo = 7; break;
    case 'ebi': caja(3, 2.4, 3, mat(0x14324a), 0, 1.2, 0, g); caja(2.6, 0.9, 0.08, mat(0x2fd0c0, { emissive: 0x15665e }), 0, 1.9, 1.55, g); alto = 2.4; ancho = 3; fondo = 3; break;
    case 'llen': {
      cil(3.6, 3.6, 1, gris, 0, 0.5, 0, g, 32);
      rotor = grupo(0, 0, 0, g); cil(2.7, 2.7, 0.3, inox, 0, 1.6, 0, rotor, 32);
      for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; cil(0.12, 0.17, 0.5, mat(0x7a4a14, { roughness: 0.25 }), Math.cos(a) * 2.5, 2, Math.sin(a) * 2.5, rotor, 8); cil(0.05, 0.05, 1.2, inox, Math.cos(a) * 2.5, 2.9, Math.sin(a) * 2.5, rotor, 6); }
      cil(0.9, 0.9, 2.5, inox, 0, 3.5, 0, rotor, 20); esfera(1.6, inox, 0, 4.4, 0, g, Math.PI / 2);
      const vit = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 4, 24, 1, true), VIDRIO); vit.position.set(0, 3, 0); g.add(vit);
      caja(1.4, 2, 1.2, mat(0x14324a), 4, 1, 2.5, g); alto = 5.5; ancho = 7; fondo = 7; break; }
    case 'paste': caja(24, 3.6, 6, mat(0xa9b4bc, { metalness: 0.55, roughness: 0.35 }), 0, 1.8, 0, g); for (let k = -10; k <= 10; k += 4) caja(0.2, 3.7, 6.1, mat(0x2b6cb0), k, 1.85, 0, g);
      letrero('PASTEURIZADOR', 9, 0, 3.1, 3.06, 0, { padre: g, alto: 0.15 }); animados.push(vapor(25, 4.5, 6, 0.3)); alto = 3.6; ancho = 24; fondo = 6; break;
    case 'etiq': cil(2, 2, 1, gris, 0, 0.5, 0, g, 24); rotor = grupo(0, 0, 0, g); cil(1.6, 1.6, 0.25, inox, 0, 1.2, 0, rotor, 24);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; cil(0.12, 0.12, 0.5, mat(0x7a4a14), Math.cos(a) * 1.4, 1.6, Math.sin(a) * 1.4, rotor, 6); }
      cil(0.45, 0.45, 0.7, mat(0xf2f2f2), 2.2, 1.4, -1.4, g, 16); cil(0.45, 0.45, 0.7, mat(0xf2f2f2), 2.2, 1.4, 1.4, g, 16); alto = 2.2; ancho = 5; fondo = 5; break;
    case 'fbi': caja(3, 2.4, 3, mat(0x14324a), 0, 1.2, 0, g); caja(2.6, 0.9, 0.08, mat(0xf3ba66, { emissive: 0x5a3c10 }), 0, 1.9, -1.55, g); alto = 2.4; ancho = 3; fondo = 3; break;
    case 'empac': caja(6, 3.4, 5, azul, 0, 1.7, 0, g); for (let k = -2; k <= 2; k += 2) caja(0.15, 3.5, 5.1, mat(0xf2c230), k, 1.75, 0, g); alto = 3.4; ancho = 6; fondo = 5; break;
    case 'palet': {
      caja(5, 0.6, 5, gris, 0, 0.3, 0, g); for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) cil(0.12, 0.12, 5, mat(0xf2c230), x, 2.5, z, g, 6);
      rotor = grupo(0, 0.6, 0, g); cil(0.4, 0.5, 2.6, mat(0xe8741c), 0, 1.3, 0, rotor, 12); const brazo = caja(3, 0.35, 0.35, mat(0xe8741c), 1.3, 2.6, 0, rotor); brazo.castShadow = true;
      caja(0.5, 0.8, 0.5, gris, 2.7, 2.1, 0, rotor); alto = 5; ancho = 5; fondo = 5; break; }
  }
  const lado = d.z < 18 ? 1 : -1, off = d.tipo === 'palet' ? 1.6 : 0.7;
  marco(d.x, d.z, ancho + 2, fondo + 2);
  const hmi = grupo(ancho / 2 + 0.9, 0, lado * (fondo / 2 + off), g); hmi.rotation.y = lado > 0 ? 0 : Math.PI;
  cil(0.06, 0.06, 1.3, mat(0x56616b), 0, 0.65, 0, hmi, 8); caja(1.25, 0.82, 0.1, mat(0x1d2730), 0, 1.6, 0, hmi);
  const pn = pantalla(1.12, 0.7, 320, 200); pn.m.position.set(0, 1.6, 0.056); hmi.add(pn.m); pantallas.push(Object.assign(pn, { tipo: 'hmi', i }));
  zonaPick({ tipo: 'hmi', i }, 0, 1.3, 0, 1.4, 2.6, 0.5, hmi);
  const luz = andon(g, alto + 0.2);
  luz.position.x = ancho / 2 - 0.3; luz.position.z = -fondo / 2 + 0.3;
  const sel = new T.Mesh(new T.BoxGeometry(ancho + 0.6, alto + 0.6, fondo + 0.6), new T.MeshBasicMaterial({ visible: false }));
  sel.position.y = alto / 2; sel.userData = { tipo: 'maquina', i }; g.add(sel); clicables.push(sel);
  const halo = new T.Mesh(new T.RingGeometry(Math.max(ancho, fondo) * 0.62, Math.max(ancho, fondo) * 0.72, 48), new T.MeshBasicMaterial({ color: 0xe74c3c, transparent: true, opacity: 0, side: T.DoubleSide }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.1; g.add(halo);
  // operario
  const op = operario(0x2b6cb0, 0xf2c230); op.position.set(-ancho / 2 - 1, 0, fondo / 2 + 0.6); g.add(op);
  maquinas.push({ g, luz, rotor, halo, op, tipo: d.tipo, i, alto, ancho, fondo });
  etiqueta('maq' + i, PEB.ESTACIONES[i].nombre, d.x, alto + 2.4, d.z, 'linea');
}
function operario(ropa, casco, pick = true) {
  const g = new T.Group(), piel = mat(0xc89a72), pan = mat(0x2a3f6b);
  caja(0.55, 0.75, 0.32, mat(ropa), 0, 1.15, 0, g); caja(0.5, 0.12, 0.33, mat(0xf2c230, { emissive: 0x333300 }), 0, 1.3, 0, g);
  caja(0.22, 0.75, 0.26, pan, -0.14, 0.38, 0, g); caja(0.22, 0.75, 0.26, pan, 0.14, 0.38, 0, g);
  esfera(0.17, piel, 0, 1.72, 0, g, Math.PI * 2); esfera(0.2, mat(casco), 0, 1.8, 0, g, Math.PI / 2);
  caja(0.14, 0.62, 0.16, mat(ropa), -0.36, 1.15, 0, g); caja(0.14, 0.62, 0.16, mat(ropa), 0.36, 1.15, 0, g);
  if (pick) { const s = new T.Mesh(new T.BoxGeometry(0.8, 1.95, 0.6), PICK_MAT); s.position.y = 0.97; s.userData = { tipo: 'operario' }; g.add(s); clicables.push(s); }
  return g;
}
const texCinta = (() => {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#9aa6ae'; g.fillRect(0, 0, 32, 64); g.fillStyle = '#69757e'; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 32, 3);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; return t;
})();
const cintasTex = [];
function cinta(ruta, b) {
  const riel = mat(0xf2c230, { roughness: 0.5 }); cintasTex[b] = [];
  for (let k = 0; k < ruta.length - 1; k++) {
    const [ax, az] = ruta[k], [bx, bz] = ruta[k + 1], L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az);
    const tx = texCinta.clone(); tx.needsUpdate = true; tx.repeat.set(1, (L + 0.8) / 0.4); cintasTex[b].push(tx);
    const s = caja(0.8, 0.12, L + 0.8, new T.MeshStandardMaterial({ map: tx, roughness: 0.45, metalness: 0.4 }), (ax + bx) / 2, 0.85, (az + bz) / 2); s.rotation.y = ang;
    zonaPick({ tipo: 'buffer', b }, (ax + bx) / 2, 1.0, (az + bz) / 2, 1.1, 0.8, L + 0.8).rotation.y = ang;
    for (const o of [-0.45, 0.45]) { const r = caja(0.06, 0.18, L + 0.8, riel, (ax + bx) / 2 + Math.cos(ang) * o, 0.98, (az + bz) / 2 - Math.sin(ang) * o); r.rotation.y = ang; }
    for (let t = 0; t <= L; t += 2.5) cil(0.05, 0.05, 0.8, mat(0x6b7f8a), ax + (bx - ax) * t / L, 0.4, az + (bz - az) * t / L, null, 6);
  }
}
/* posiciones de cajas a lo largo de una ruta, desde el extremo de salida hacia atrás (acumulación) */
function ranuras(ruta, paso = 0.5) {
  const seg = []; let tot = 0;
  for (let k = 0; k < ruta.length - 1; k++) { const L = Math.hypot(ruta[k + 1][0] - ruta[k][0], ruta[k + 1][1] - ruta[k][1]); seg.push([k, L, tot]); tot += L; }
  const out = [];
  for (let d = tot - 0.4; d > 0.3; d -= paso) {
    const [k, L, a] = seg.find(([, L2, a2]) => d >= a2 && d <= a2 + L2 + 1e-9); const f = (d - a) / L;
    out.push([ruta[k][0] + (ruta[k + 1][0] - ruta[k][0]) * f, ruta[k][1] + (ruta[k + 1][1] - ruta[k][1]) * f, Math.atan2(ruta[k + 1][0] - ruta[k][0], ruta[k + 1][1] - ruta[k][1])]);
  }
  return out;
}
let instCajas, slots = [], instPallets, slotsRack = [], palletZona = [];
/* flujo continuo: cada cinta tiene su ruta parametrizada y una fase que avanza cuando la máquina siguiente procesa */
const rutasMeta = [], fase = new Array(9).fill(0), PASO_SLOT = 0.5;
function metaRuta(ruta) { const seg = []; let tot = 0; for (let k = 0; k < ruta.length - 1; k++) { const L = Math.hypot(ruta[k + 1][0] - ruta[k][0], ruta[k + 1][1] - ruta[k][1]); seg.push([k, L, tot]); tot += L; } return { ruta, seg, tot }; }
function puntoRuta(mt, d) {
  d = Math.max(0, Math.min(mt.tot, d)); let sg = mt.seg[mt.seg.length - 1];
  for (const x of mt.seg) if (d <= x[2] + x[1] + 1e-9) { sg = x; break; }
  const [k, L, a] = sg, r = mt.ruta, f = L ? (d - a) / L : 0;
  return [r[k][0] + (r[k + 1][0] - r[k][0]) * f, r[k][1] + (r[k + 1][1] - r[k][1]) * f, Math.atan2(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1])];
}
const posSlot = (b, k) => puntoRuta(rutasMeta[b], rutasMeta[b].tot - 0.4 - k * PASO_SLOT + fase[b]);
const BOTELLAS = [1, 2, 3, 4, 5, 6];     // cintas que llevan botellas sueltas; las demás llevan cajas
const OFS_BOT = [[-0.15, -0.075], [0, -0.075], [0.15, -0.075], [-0.15, 0.075], [0, 0.075], [0.15, 0.075]];
let instBot, instTapa, instEtq, baseBot = [];
function lineaEnvasado() {
  MAQ.forEach((d, i) => construirMaquina(i, d));
  RUTAS.forEach((r, b) => { cinta(r, b); slots.push(ranuras(r)); rutasMeta.push(metaRuta(r)); });
  let nb = 0; for (const b of BOTELLAS) { baseBot[b] = nb; nb += slots[b].length * 6; }
  const perfil = [[0, 0], [0.052, 0], [0.056, 0.012], [0.056, 0.17], [0.048, 0.21], [0.024, 0.255], [0.02, 0.3], [0.023, 0.305], [0.023, 0.315], [0, 0.315]].map(([r, y]) => new T.Vector2(r, y));
  instBot = new T.InstancedMesh(new T.LatheGeometry(perfil, 10), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.15 }), nb);
  instTapa = new T.InstancedMesh(new T.CylinderGeometry(0.026, 0.026, 0.014, 8), mat(0xd4a017, { metalness: 0.8, roughness: 0.3 }), nb);
  instEtq = new T.InstancedMesh(new T.CylinderGeometry(0.0575, 0.0575, 0.075, 10, 1, true), mat(0xf1ead6, { roughness: 0.7 }), nb);
  for (const im of [instBot, instTapa, instEtq]) { im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); }
  const cVid = new T.Color(0xb9dccb), cAmb = new T.Color(0x7a3b10);
  for (const b of BOTELLAS) for (let k = 0; k < slots[b].length * 6; k++) instBot.setColorAt(baseBot[b] + k, b <= 2 ? cVid : cAmb);
  const total = slots.reduce((a, s) => a + s.length, 0);
  const geo = new T.BoxGeometry(0.46, 0.36, 0.46);
  instCajas = new T.InstancedMesh(geo, mat(0xffffff, { roughness: 0.6 }), total);
  instCajas.castShadow = true; instCajas.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(instCajas);
  const c = new T.Color(); for (let k = 0; k < total; k++) instCajas.setColorAt(k, c.set(0x888888));
  // zona de formación de pallets
  for (let k = 0; k < 3; k++) { caja(1.3, 0.15, 1.3, mat(0x9a7b4f), -8 - k * 3.2, 0.08, 33); const p = caja(1.2, 1, 1.2, mat(0x6b2f1a), -8 - k * 3.2, 0.65, 33); p.visible = false; palletZona.push(p); }
  // pallets del almacén (stock)
  for (const z of [3, 13, 23, 33]) for (const y of [0.3, 3.1, 6.1]) for (const lado of [-0.6, 0.6]) for (let x = -115; x <= -66; x += 2) slotsRack.push([x, y, z + lado]);
  instPallets = new T.InstancedMesh(new T.BoxGeometry(1.5, 1.7, 1.1), mat(0x7a4b2a, { roughness: 0.8 }), slotsRack.length);
  instPallets.castShadow = true; scene.add(instPallets);
  // botellas giratorias visibles en la llenadora y paneles
  // detalles de la nave: sala de control, CIP, pallets de envases vacíos, tableros
  const sala = grupo(-30, 0, 26.5); sala.rotation.y = Math.PI; caja(10, 3.2, 6, mat(0xe9edf0), 0, 1.6, 0, sala); caja(10.1, 1.4, 6.1, VIDRIO, 0, 2.1, 0, sala); caja(10.4, 0.3, 6.4, mat(0x5b6670), 0, 3.35, 0, sala);
  letrero('SALA DE CONTROL', 6, 0, 3.9, 3.25, 0, { padre: sala, alto: 0.16 });
  for (let k = 0; k < 3; k++) { caja(1.4, 0.9, 0.6, mat(0x14324a), -3 + k * 3, 1.2, -1.5, sala); caja(1.2, 0.6, 0.05, mat(0x6ee5bf, { emissive: 0x1d5f4c }), -3 + k * 3, 1.75, -1.2, sala); }
  const cip = mat(0xdfe5e9, { metalness: 0.7, roughness: 0.3 });
  for (let k = 0; k < 3; k++) { cil(1.1, 1.1, 4, cip, 8 + k * 2.6, 2, -1, null, 20); esfera(1.1, cip, 8 + k * 2.6, 4, -1, null, Math.PI / 2); }
  letrero('CIP', 3, 10.6, 1.2, 0.15, 0, { alto: 0.3 });
  for (let f = 0; f < 3; f++) for (let k = 0; k < 4; k++) { const z = -2 + k * 2.2, x = -47.5 + f * 0; caja(1.3, 0.15, 1.3, mat(0x9a7b4f), x, 0.08 + f * 1.25, z); caja(1.2, 1.05, 1.2, mat(0x7fa6c9), x, 0.7 + f * 1.25, z); }
  letrero('ENVASES RETORNABLES', 7, -47.5, 4.6, 2.5, Math.PI / 2, { alto: 0.16 });
  for (let k = 0; k < 6; k++) caja(1.2, 2.2, 0.6, mat(0x5b6670), 46 - k * 1.4, 1.1, 43.8);
  letrero('TABLEROS ELÉCTRICOS', 8, 42.5, 2.9, 43.4, Math.PI, { alto: 0.14 });
}

/* ---------------- montacargas y camiones ---------------- */
function montacargas(interno) {
  const g = new T.Group(), am = mat(0xf2a900, { roughness: 0.5 }), ng = mat(0x2b3036);
  caja(1.3, 0.8, 2, am, 0, 0.75, -0.3, g); caja(1.3, 0.9, 0.7, ng, 0, 0.95, -1.2, g);
  for (const x of [-0.5, 0.5]) { caja(0.1, 2.4, 0.1, ng, x, 1.3, 0.9, g); caja(0.12, 0.06, 1.3, mat(0x8a949b), x, 0.12, 1.5, g); }
  for (const x of [-0.6, 0.6]) for (const z of [0.5, -0.9]) cil(0.06, 0.06, 1.2, ng, x, 1.8, z, g, 6);
  caja(1.4, 0.06, 1.6, ng, 0, 2.4, -0.2, g);
  for (const [x, z] of [[-0.7, 0.4], [0.7, 0.4], [-0.7, -1], [0.7, -1]]) { const r = cil(0.3, 0.3, 0.22, ng, x, 0.3, z, g, 12); r.rotation.z = Math.PI / 2; }
  const carga = caja(1.2, 1, 1.1, mat(0x7a4b2a), 0, 0.75, 1.55, g); carga.visible = false; g.userData.carga = carga;
  const op = operario(0x2b6cb0, 0xf2c230, false); op.scale.setScalar(0.85); op.position.set(0, 0.45, -0.3); g.add(op);
  const s = new T.Mesh(new T.BoxGeometry(1.7, 2.7, 3.8), PICK_MAT); s.position.set(0, 1.35, 0.1); s.userData = { tipo: 'montacargas', interno }; g.add(s); clicables.push(s);
  scene.add(g); return g;
}
function camion(k) {
  const g = new T.Group(), cabC = [0x2b6cb0, 0xd93c2f, 0xf2f4f5, 0x2e9f5a, 0x3a3f45][k % 5];
  caja(2.6, 3, 8.2, mat(0xf4f6f7, { roughness: 0.5 }), 0, 2.6, -1.2, g); caja(2.64, 0.3, 8.24, mat(0xe8741c), 0, 1.5, -1.2, g);
  caja(2.5, 2.3, 2.2, mat(cabC, { metalness: 0.4, roughness: 0.4 }), 0, 1.95, 4.2, g); caja(2.3, 0.9, 0.06, VIDRIO, 0, 2.5, 5.31, g);
  caja(2.4, 0.4, 10.6, mat(0x333b42), 0, 0.75, 0, g);
  for (const z of [-4.2, -3, 4.3]) for (const x of [-1.15, 1.15]) { const r = cil(0.5, 0.5, 0.4, mat(0x15181c), x, 0.5, z, g, 14); r.rotation.z = Math.PI / 2; }
  for (const x of [-0.8, 0.8]) caja(0.4, 0.22, 0.05, mat(0xfff2a8, { emissive: 0x665d20 }), x, 1.3, 5.32, g);
  const sel = new T.Mesh(new T.BoxGeometry(3, 4, 11), PICK_MAT); sel.position.y = 2; sel.userData = { tipo: 'camion', id: null }; g.add(sel); g.userData.sel = sel; clicables.push(sel);
  scene.add(g); return g;
}

/* rutas del patio */
const ANDEN_X = (k) => -114 + k * 4.6;
const COLA_POS = (q) => (q < 9 ? [-110 + q * 9, 82] : [-34, 90 + (q - 9) * 11]);
function moverHacia(obj, x, z, v, dt, reversa) {
  const p = obj.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return true;
  const paso = Math.min(d, v * dt); p.x += dx / d * paso; p.z += dz / d * paso;
  const ang = Math.atan2(dx, dz) + (reversa ? Math.PI : 0);
  let da = ang - obj.rotation.y; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  obj.rotation.y += da * Math.min(1, dt * 6);
  return d - paso < 0.05;
}
const camiones = new Map();   // id → {g, ruta, fase}
let poolCamiones = [];
function syncCamiones(M, dt, vel) {
  const vistos = new Set(), v = Math.min(400, 8 * Math.max(1, vel)), rapido = vel >= 20;
  const cola = M.cola;
  for (const c of M.camiones) {
    vistos.add(c.id);
    let o = camiones.get(c.id);
    if (!o) { const g = poolCamiones.pop() || camion(c.id); g.visible = true; g.position.set(-34, 0, 138); g.rotation.y = Math.PI; o = { g, wp: [], id: c.id }; camiones.set(c.id, o); g.userData.sel.userData.id = c.id; }
    o.estado = c.estado; o.anden = c.anden;
    let objetivo;
    if (c.estado === 'cola') { const q = cola.indexOf(c); objetivo = [[...COLA_POS(Math.max(0, q))]]; if (q >= 9) objetivo.unshift([-34, 120]); else objetivo.unshift([-34, 82]); }
    else if (c.estado === 'carga') objetivo = [[ANDEN_X(c.anden), 64], [ANDEN_X(c.anden), 52.6, 'r']];
    else objetivo = rapido ? [] : [[ANDEN_X(c.anden), 64], [-26, 64], [-26, 145]];
    if (c.estado === 'sale' && rapido) { o.g.visible = false; continue; }
    const clave = c.estado + (c.estado === 'cola' ? cola.indexOf(c) : c.anden);
    if (o.clave !== clave) { o.clave = clave; o.wp = objetivo.map((p) => p.slice()); }
    while (o.wp.length) { const [x, z, r] = o.wp[0]; if (moverHacia(o.g, x, z, r ? v * 0.4 : v, dt, !!r)) o.wp.shift(); else break; }
  }
  for (const [id, o] of camiones) if (!vistos.has(id)) {
    if (!o.saliendo) { o.saliendo = true; o.wp = rapido ? [] : [[ANDEN_X(Math.max(0, o.anden)), 64], [-26, 64], [-26, 145]]; }
    while (o.wp.length) { const [x, z] = o.wp[0]; if (moverHacia(o.g, x, z, v, dt)) o.wp.shift(); else break; }
    if (!o.wp.length) { o.g.visible = false; poolCamiones.push(o.g); camiones.delete(id); }
  }
}
let montInt = [], montDes = [];
function syncMontacargas(M) {
  const t = M.t;
  // internos: zona de pallets (-10,33) → portón (-50,32) → rack
  const viajes = M.montInt.viajes;
  for (let k = 0; k < montInt.length; k++) {
    const g = montInt[k], v = viajes[k];
    if (!v) { g.position.set(-14 - k * 3, 0, 36.5); g.rotation.y = 0; g.userData.carga.visible = false; continue; }
    const ida = t < v.t1, f = ida ? (t - v.t0) / (v.t1 - v.t0) : (t - v.t1) / (v.t2 - v.t1);
    const ruta = [[-10, 36], [-50, 36], [-58, 38], [-70 - (v.id % 10) * 4, 38]];
    const P = ida ? ruta : ruta.slice().reverse();
    const seg = P.length - 1, u = Math.max(0, Math.min(0.9999, f)) * seg, s = Math.floor(u), w = u - s;
    const x = P[s][0] + (P[s + 1][0] - P[s][0]) * w, z = P[s][1] + (P[s + 1][1] - P[s][1]) * w;
    g.rotation.y = Math.atan2(P[s + 1][0] - P[s][0], P[s + 1][1] - P[s][1]); g.position.set(x, 0, z); g.userData.carga.visible = ida;
  }
  // despacho: uno por andén ocupado, va y viene entre el andén y el camión
  const cargando = M.camiones.filter((c) => c.estado === 'carga');
  for (let k = 0; k < montDes.length; k++) {
    const g = montDes[k], c = cargando[k];
    if (!c) { g.position.set(-118 + k * 2.2, 0, 41); g.rotation.y = Math.PI; g.userData.carga.visible = false; continue; }
    const x = ANDEN_X(c.anden), f = ((t - c.inicio) / 1.6) % 1, ida = f < 0.5, z = ida ? 40 - (-f * 2) * 4 - 0 : 0;
    const zz = 38 + (ida ? f * 2 : (1 - f) * 2) * 7.5;
    g.position.set(x, 0, Math.min(46.5, zz)); g.rotation.y = ida ? 0 : Math.PI; g.userData.carga.visible = ida;
  }
}

/* ---------------- sincronizar con el modelo ---------------- */
function syncBotellas(b, n) {
  const S = slots[b], tapa = b >= 3, etq = b >= 5;
  for (let k = 0; k < S.length; k++) {
    const [sx, sz, a] = k < n ? posSlot(b, k) : S[k], sa = Math.sin(a), ca = Math.cos(a);
    for (let j = 0; j < 6; j++) {
      const idx = baseBot[b] + k * 6 + j;
      if (k < n) { const [u, v] = OFS_BOT[j]; tmp.position.set(sx + sa * u + ca * v, 0.92, sz + ca * u - sa * v); tmp.scale.setScalar(1); } else { tmp.position.set(0, -10, 0); tmp.scale.setScalar(0.001); }
      tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); instBot.setMatrixAt(idx, tmp.matrix);
      const vis = k < n; tmp.position.y += 0.322; if (!(vis && tapa)) tmp.scale.setScalar(0.001); tmp.updateMatrix(); instTapa.setMatrixAt(idx, tmp.matrix);
      tmp.position.y += -0.322 + 0.115; tmp.scale.setScalar(vis && etq ? 1 : 0.001); tmp.updateMatrix(); instEtq.setMatrixAt(idx, tmp.matrix);
    }
  }
  instBot.instanceMatrix.needsUpdate = instTapa.instanceMatrix.needsUpdate = instEtq.instanceMatrix.needsUpdate = true;
  if (instBot.instanceColor) instBot.instanceColor.needsUpdate = true;
}
const NOMBRE_EST = ['PROCESANDO', 'SIN CAJAS', 'BLOQUEADA', 'EN FALLA'], CSS_EST = ['#2ecc71', '#f2c230', '#3c8dde', '#e74c3c'];
const fmtN = (v, d = 0) => Number(v).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d });
function ajustar(g, txt, max, peso, tam) { let f = tam; g.font = `${peso} ${f}px Segoe UI, system-ui, sans-serif`; while (g.measureText(txt).width > max && f > 9) { f--; g.font = `${peso} ${f}px Segoe UI, system-ui, sans-serif`; } }
function oeeVivo(M) {
  const t = Math.max(M.t, 1e-9), ll = M.m[3], te = ll.tEstado.slice(); te[ll.estado] += M.t - ll.desde;
  const disp = 1 - te[3] / t, oper = t - te[3], rend = Math.min(1, oper > 0 ? ll.procesadas * ll.s / oper : 0), cal = M.botellasLlenadas ? 1 - M.rechFBI / M.botellasLlenadas : 1;
  return disp * rend * cal;
}
function dibujarPantallas(M) {
  for (const p of pantallas) {
    const g = p.ctx, W = p.W, H = p.H;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (p.tipo === 'hmi') {
      const mq = M.m[p.i], d = PEB.ESTACIONES[p.i], ent = p.i > 0 ? M.b[p.i - 1] : null, sal = M.b[p.i];
      g.fillStyle = '#0b1b2c'; g.fillRect(0, 0, W, H); g.fillStyle = '#14324a'; g.fillRect(0, 0, W, 40);
      g.fillStyle = '#f3ba66'; ajustar(g, `${p.i + 1}. ${d.nombre}`, W - 20, 700, 20); g.fillText(`${p.i + 1}. ${d.nombre}`, 10, 27);
      g.fillStyle = CSS_EST[mq.estado]; g.fillRect(10, 50, W - 20, 46);
      g.fillStyle = '#0b1b2c'; g.font = '800 27px Segoe UI, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(NOMBRE_EST[mq.estado], W / 2, 83); g.textAlign = 'left';
      g.fillStyle = '#e3edf5'; g.font = '600 18px Segoe UI, system-ui, sans-serif';
      g.fillText(`Cajas: ${fmtN(mq.procesadas)}`, 12, 126); g.fillText(`Fallas: ${mq.fallas}`, 200, 126);
      g.fillText(`Entrada: ${ent ? ent.n + '/' + ent.cap : '—'}`, 12, 156); g.fillText(`Salida: ${sal.n}/${sal.cap}`, 175, 156);
      g.fillStyle = '#9fb6c8'; g.font = '15px Segoe UI, system-ui, sans-serif'; g.fillText(`Nominal ${fmtN(1 / d.s)} cajas/min · K = ${mq.K}`, 12, 186);
    } else {
      const m = 360 + M.t, hora = String(Math.floor((m % 1440) / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
      g.fillStyle = '#071321'; g.fillRect(0, 0, W, H); g.fillStyle = '#14324a'; g.fillRect(0, 0, W, 56);
      g.fillStyle = '#f3ba66'; g.font = '800 27px Segoe UI, system-ui, sans-serif'; g.fillText('TABLERO DE PRODUCCIÓN · LÍNEA 1', 18, 38);
      g.textAlign = 'right'; g.fillStyle = '#6ee5bf'; g.font = '800 30px Segoe UI, system-ui, sans-serif'; g.fillText(hora, W - 18, 40); g.textAlign = 'left';
      const oee = oeeVivo(M), kp = [['CAJAS', fmtN(M.cajasProd)], ['HECTOLITROS', fmtN(M.mlOK / 1e5, 1)], ['OEE LLENADORA', fmtN(100 * oee, 1) + ' %'], ['CAMIONES EN COLA', String(M.cola.length)], ['ALMACÉN (PALLETS)', fmtN(Math.floor(M.stock / M.p.cajasPorPallet))], ['FALLAS DEL TURNO', String(M.m.reduce((a, x) => a + x.fallas, 0))]];
      kp.forEach(([t, v], k) => { const x = 18 + (k % 3) * 207, y = 72 + Math.floor(k / 3) * 112; g.fillStyle = '#10263b'; g.fillRect(x, y, 195, 100);
        g.fillStyle = '#9fb6c8'; g.font = '700 15px Segoe UI, system-ui, sans-serif'; g.fillText(t, x + 12, y + 26);
        g.fillStyle = k === 2 ? (oee >= 0.85 ? '#6ee5bf' : '#f3ba66') : '#eef4f9'; g.font = '800 38px Segoe UI, system-ui, sans-serif'; g.fillText(v, x + 12, y + 76); });
      M.m.forEach((mq, k) => { const x = 40 + k * 66; g.fillStyle = CSS_EST[mq.estado]; g.beginPath(); g.arc(x, 322, 18, 0, 7); g.fill(); g.fillStyle = '#071321'; g.font = '800 17px Segoe UI, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(k + 1), x, 328); g.textAlign = 'left'; });
    }
    p.tex.needsUpdate = true;
  }
}
const tmp = new T.Object3D(), colTmp = new T.Color();
const COL_VACIA = new T.Color(0x7fa6c9), COL_LLENA = new T.Color(0xd9822b);
function syncLinea(M, dt, vel) {
  let idx = 0;
  for (let b = 0; b < slots.length; b++) {
    const n = M.b[b].n, S = slots[b], lleno = b >= 3, bot = BOTELLAS.includes(b);
    if (bot) syncBotellas(b, n);
    const mov = vel > 0 && (M.m[b].estado === 0 || M.m[b + 1].estado === 0);
    if (mov) for (const t of cintasTex[b]) t.offset.y += dt * 1.6;
    if (vel > 0 && M.m[b + 1].estado === 0) fase[b] = (fase[b] + dt * 0.8) % PASO_SLOT;   // la máquina siguiente consume: la fila avanza
    for (let k = 0; k < S.length; k++) {
      if (k < n && !bot) { const q = posSlot(b, k); tmp.position.set(q[0], 1.12, q[1]); tmp.rotation.set(0, q[2], 0); tmp.scale.setScalar(1); } else { tmp.position.set(0, -10, 0); tmp.scale.setScalar(0.001); }
      tmp.updateMatrix(); tmp.rotation.set(0, 0, 0); instCajas.setMatrixAt(idx, tmp.matrix); instCajas.setColorAt(idx, lleno ? COL_LLENA : COL_VACIA); idx++;
    }
  }
  instCajas.instanceMatrix.needsUpdate = true; if (instCajas.instanceColor) instCajas.instanceColor.needsUpdate = true;
  const nz = M.b[8].n, pc = M.p.cajasPorPallet;
  palletZona.forEach((p, k) => { const c = Math.min(pc, Math.max(0, nz - k * pc)); p.visible = c > 0; p.scale.y = Math.max(0.05, c / pc) * 1.4; p.position.y = 0.15 + p.scale.y * 0.5; });
  const pal = Math.min(slotsRack.length, Math.floor(M.stock / pc));
  for (let k = 0; k < slotsRack.length; k++) { if (k < pal) { tmp.position.set(slotsRack[k][0], slotsRack[k][1] + 0.85, slotsRack[k][2]); tmp.scale.setScalar(1); } else { tmp.position.set(0, -10, 0); tmp.scale.setScalar(0.001); } tmp.updateMatrix(); instPallets.setMatrixAt(k, tmp.matrix); }
  instPallets.instanceMatrix.needsUpdate = true;
  for (const mq of maquinas) {
    const s = M.m[mq.i], e = s.estado;
    mq.luz.material.color.setHex(COLORES_ESTADO[e]); mq.luz.material.emissive.setHex(COLORES_ESTADO[e]);
    if (mq.glow) { mq.glow.material.color.setHex(COLORES_ESTADO[e]); const k = e === 3 ? 1.8 + 0.7 * Math.sin(reloj * 8) : 1.6; mq.glow.scale.set(k, k, 1); }
    mq.halo.material.opacity = e === 3 ? 0.45 + 0.35 * Math.sin(reloj * 8) : 0;
    if (mq.rotor && e === 0) mq.rotor.rotation.y += dt * (mq.tipo === 'palet' ? 1.2 : 2.2) * Math.min(3, Math.max(0.6, vel / 2));
    // el operario camina hacia la máquina cuando está en falla
    const destino = e === 3 ? [0, 0] : [-(mq.g.children[0] ? 1 : 1) * 2.5, 3.2];
    mq.op.position.x += (destino[0] - mq.op.position.x) * Math.min(1, dt * 2);
    mq.op.position.z += ((e === 3 ? 3.2 : 3.6) - mq.op.position.z) * Math.min(1, dt * 2);
  }
}

/* ---------------- cámara ---------------- */
const cam = { modo: 'orbita', obj: new T.Vector3(0, 0, 0), yaw: 0.6, pitch: 0.55, dist: 330, vuelo: null, sigue: null, walk: { x: -30, z: 60, yaw: Math.PI, pitch: 0 } };
const deseo = { obj: new T.Vector3(), yaw: 0, pitch: 0, dist: 0 };
function setOrbita(obj, yaw, pitch, dist, inmediato) {
  deseo.obj.copy(obj); deseo.yaw = yaw; deseo.pitch = pitch; deseo.dist = dist;
  if (inmediato) { cam.obj.copy(obj); cam.yaw = yaw; cam.pitch = pitch; cam.dist = dist; }
}
function volarA(obj, yaw, pitch, dist, dur = 2.2) {
  cam.modo = 'orbita'; cam.sigue = null;
  let dy = yaw - cam.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  cam.vuelo = { t: 0, dur, de: { obj: cam.obj.clone(), yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }, a: { obj: obj.clone(), yaw: cam.yaw + dy, pitch, dist } };
  setOrbita(obj, cam.yaw + dy, pitch, dist);
}
const VISTAS = {
  exterior: () => volarA(new T.Vector3(0, 0, 0), 0.62, 0.5, 340),
  aerea: () => volarA(new T.Vector3(5, 0, 5), 0.0001, 1.45, 330),
  envasado: () => { E.techos(false); volarA(new T.Vector3(2, 0, 18), 0.35, 0.9, 80); },
  llenadora: () => { E.techos(false); volarA(new T.Vector3(2, 2, 8), 0.5, 0.45, 22); },
  elaboracion: () => volarA(new T.Vector3(10, 6, -60), -0.5, 0.42, 160),
  despacho: () => volarA(new T.Vector3(-85, 0, 60), 0.15, 0.6, 115),
  almacen: () => { E.techos(false); volarA(new T.Vector3(-88, 0, 22), -0.4, 0.9, 85); },
  servicios: () => volarA(new T.Vector3(120, 0, 30), 1.1, 0.55, 190),
  fermentacion: () => volarA(new T.Vector3(80, 4, -62), 0.4, 0.45, 120),
};
E.terminarVuelo = () => {
  if (cam.vuelo) cam.vuelo.t = cam.vuelo.dur;
  if (cam.paseo && cam.paseo.wp.length) { const P = cam.paseo, w = cam.walk, [x, z] = P.wp[P.wp.length - 1]; w.x = x; w.z = z; P.wp = []; const [tx, , tz] = PASEO[P.k].mira; w.yaw = Math.atan2(-(tx - x), -(tz - z)); if (E.onParada) E.onParada(PASEO[P.k], P.k); }
};
E.aPantalla = (x, y, z) => { const v = new T.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, z: v.z }; };
E.vista = (n) => { if (VISTAS[n]) { cortarPaseo(); cam.modo = 'orbita'; VISTAS[n](); } };
E.volarA = (x, y, z, yaw, pitch, dist, dur) => volarA(new T.Vector3(x, y, z), yaw, pitch, dist, dur);
E.modoCamara = () => cam.modo;
function cortarPaseo() { if (cam.paseo) { cam.paseo = null; if (E.onParada) E.onParada(null, -1); } }
E.aPie = () => { cortarPaseo(); cam.modo = 'pie'; cam.walk = { x: -44, z: 19, yaw: -Math.PI / 2, pitch: -0.05 }; E.techos(true); };
E.seguirCamion = () => { cortarPaseo(); cam.modo = 'sigue'; cam.sigue = null; };
E.dron = () => { cortarPaseo(); cam.modo = 'dron'; cam.dronT = 0; };
/* paseo automático a pie por la línea: camina por el pasillo y se detiene frente a cada estación */
const PASEO = [   // paradas en el pasillo peatonal, en diagonal a cada máquina para verla entera
  { m: 0, p: [-33.5, 16.5], mira: [-40, 1.8, 6] }, { m: 1, p: [-16.5, 18], mira: [-24, 2.6, 6] }, { m: 2, p: [-7, 16.8], mira: [-10, 1.2, 6] },
  { m: 3, p: [8, 13.5], mira: [2, 1.9, 6] }, { m: 4, p: [15.5, 17.5], mira: [25, 1.6, 6] }, { m: 5, p: [29.5, 24], mira: [34, 1, 30] },
  { m: 6, p: [19.5, 22.5], mira: [24, 1.2, 30] }, { m: 7, p: [3.5, 19], mira: [12, 1.5, 29] }, { m: 8, p: [2.5, 22.5], mira: [-2, 1.4, 30] },
  { z: 'zonapallets', p: [-11, 27.5], mira: [-11, 1, 33] },
];
E.PASEO = PASEO;
E.paseo = () => {
  if (cam.modo !== 'pie') { cam.walk = { x: -44, z: 19, yaw: -Math.PI / 2, pitch: -0.05 }; E.techos(true); }
  cam.modo = 'paseo'; cam.paseo = { k: -1, wp: [], t: 0, dur: 11, auto: true }; E.paseoSiguiente(1);
};
E.paseoSiguiente = (d = 1) => {
  const P = cam.paseo; if (!P) return; const k = P.k + d; if (k < 0) return;
  if (k >= PASEO.length) { E.paseoSalir(); return; }
  const w = cam.walk, [x, z] = PASEO[k].p; P.k = k; P.t = 0; P.wp = [[w.x, 19], [x, 19], [x, z]]; if (E.onParada) E.onParada(null, k);
};
E.paseoSalir = () => { if (cam.modo === 'paseo') cam.modo = 'pie'; cortarPaseo(); };
E.paseoAuto = () => { if (!cam.paseo) return false; cam.paseo.auto = !cam.paseo.auto; cam.paseo.t = 0; return cam.paseo.auto; };
function girar(w, objetivo, k) { let da = objetivo - w.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; w.yaw += da * Math.min(1, k); }
const teclas = {};
function camaraTick(dt) {
  if (cam.modo === 'paseo' && cam.paseo) {
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => teclas[k])) { cam.modo = 'pie'; cortarPaseo(); }
    else {
      const P = cam.paseo, w = cam.walk;
      if (P.wp.length) {
        const [x, z] = P.wp[0], dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz), paso = Math.min(d, 3.2 * dt);
        if (d > 1e-3) { w.x += dx / d * paso; w.z += dz / d * paso; girar(w, Math.atan2(-dx, -dz), dt * 3); }
        w.pitch += (-0.05 - w.pitch) * Math.min(1, dt * 3);
        if (d - paso < 0.02) { P.wp.shift(); if (!P.wp.length && E.onParada) E.onParada(PASEO[P.k], P.k); }
      } else {
        const [tx, ty, tz] = PASEO[P.k].mira, dist = Math.hypot(tx - w.x, tz - w.z);
        girar(w, Math.atan2(-(tx - w.x), -(tz - w.z)), dt * 2.5); w.pitch += (Math.atan2(ty - 1.7, dist) - w.pitch) * Math.min(1, dt * 2.5);
        P.t += dt; if (P.auto && P.t > P.dur) E.paseoSiguiente(1);
      }
      camera.position.set(w.x, 1.7 + (P.wp.length ? Math.sin(reloj * 7) * 0.025 : 0), w.z); camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ'); return;
    }
  }
  if (cam.modo === 'pie' || cam.modo === 'paseo') {
    const w = cam.walk, f = (teclas.w || teclas.arrowup ? 1 : 0) - (teclas.s || teclas.arrowdown ? 1 : 0), r = (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0);
    if (teclas.arrowleft) w.yaw += dt * 1.6; if (teclas.arrowright) w.yaw -= dt * 1.6;
    const v = (teclas.shift ? 14 : 5) * dt;
    w.x += (-Math.sin(w.yaw) * f + Math.cos(w.yaw) * r) * v; w.z += (-Math.cos(w.yaw) * f - Math.sin(w.yaw) * r) * v;
    w.x = Math.max(-158, Math.min(168, w.x)); w.z = Math.max(-123, Math.min(138, w.z));
    camera.position.set(w.x, 1.7, w.z); camera.rotation.set(w.pitch, w.yaw, 0, 'YXZ'); return;
  }
  if (cam.modo === 'dron') {
    cam.dronT += dt; const a = cam.dronT * 0.05, R = 200 + 60 * Math.sin(cam.dronT * 0.07);
    camera.position.set(Math.cos(a) * R, 70 + 35 * Math.sin(cam.dronT * 0.11), Math.sin(a) * R + 10);
    camera.lookAt(-10, 8, 0); return;
  }
  if (cam.modo === 'sigue') {
    if (!cam.sigue || !camiones.has(cam.sigue)) { const vivos = [...camiones.values()].filter((o) => !o.saliendo && o.estado !== 'sale'); cam.sigue = vivos.length ? vivos[vivos.length - 1].id : null; }
    const o = cam.sigue && camiones.get(cam.sigue);
    if (o) { const p = o.g.position, ry = o.g.rotation.y; const objetivo = new T.Vector3(p.x - Math.sin(ry) * 16, 8, p.z - Math.cos(ry) * 16);
      camera.position.lerp(objetivo, Math.min(1, dt * 2)); camera.lookAt(p.x, 2, p.z); }
    return;
  }
  if (cam.vuelo) {
    const v = cam.vuelo; v.t += dt; const u = Math.min(1, v.t / v.dur), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    cam.obj.lerpVectors(v.de.obj, v.a.obj, e); cam.yaw = v.de.yaw + (v.a.yaw - v.de.yaw) * e; cam.pitch = v.de.pitch + (v.a.pitch - v.de.pitch) * e;
    cam.dist = v.de.dist + (v.a.dist - v.de.dist) * e + Math.sin(u * Math.PI) * Math.min(120, Math.abs(v.a.dist - v.de.dist) * 0.3 + v.de.obj.distanceTo(v.a.obj) * 0.25);
    if (u >= 1) cam.vuelo = null;
  } else {
    const k = 1 - Math.exp(-8 * dt);
    cam.obj.lerp(deseo.obj, k); cam.yaw += (deseo.yaw - cam.yaw) * k; cam.pitch += (deseo.pitch - cam.pitch) * k; cam.dist += (deseo.dist - cam.dist) * k;
  }
  const cp = Math.cos(cam.pitch);
  camera.position.set(cam.obj.x + cam.dist * cp * Math.sin(cam.yaw), cam.obj.y + cam.dist * Math.sin(cam.pitch), cam.obj.z + cam.dist * cp * Math.cos(cam.yaw));
  camera.lookAt(cam.obj);
}
function controles(canvas) {
  let arrastre = 0, lx = 0, ly = 0, boton = 0, movido = 0, bloqueadoAlBajar = false;
  E.arrastrando = () => arrastre === 1 && movido > 3;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { arrastre = 1; boton = e.button; lx = e.clientX; ly = e.clientY; movido = 0; bloqueadoAlBajar = document.pointerLockElement === canvas;
    if (cam.modo === 'pie' && canvas.requestPointerLock) try { canvas.requestPointerLock(); } catch (_) {} });
  addEventListener('pointerup', (e) => { if (arrastre && movido < 4 && E.onClick && (cam.modo !== 'pie' || bloqueadoAlBajar)) E.onClick(pick(e.clientX, e.clientY)); arrastre = 0; });
  addEventListener('pointermove', (e) => {
    const bloqueado = document.pointerLockElement === canvas;
    if (!arrastre && !bloqueado) return;
    const dx = bloqueado ? e.movementX : e.clientX - lx, dy = bloqueado ? e.movementY : e.clientY - ly; lx = e.clientX; ly = e.clientY; movido += Math.abs(dx) + Math.abs(dy);
    if (cam.modo === 'pie') { cam.walk.yaw -= dx * 0.004; cam.walk.pitch = Math.max(-1.2, Math.min(1.2, cam.walk.pitch - dy * 0.004)); return; }
    if (cam.modo !== 'orbita') { if (movido > 4) { cam.modo = 'orbita'; setOrbita(cam.obj, cam.yaw, cam.pitch, cam.dist); } return; }
    cam.vuelo = null;
    if (boton === 2 || e.shiftKey) { const s = deseo.dist * 0.0016, cy = Math.cos(deseo.yaw), sy = Math.sin(deseo.yaw);
      deseo.obj.x -= (dx * cy - dy * sy) * s; deseo.obj.z -= (-dx * sy - dy * cy) * s; }
    else { deseo.yaw -= dx * 0.005; deseo.pitch = Math.max(0.06, Math.min(1.5, deseo.pitch + dy * 0.004)); }
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (cam.modo !== 'orbita') return; cam.vuelo = null; deseo.dist = Math.max(8, Math.min(700, deseo.dist * (1 + e.deltaY * 0.0011))); }, { passive: false });
  addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; teclas[e.key.toLowerCase()] = 1; });
  addEventListener('keyup', (e) => delete teclas[e.key.toLowerCase()]);
}
const ray = new T.Raycaster(), ndc = new T.Vector2();
function visibleCadena(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function pickNDC(nx, ny) {
  ndc.set(nx, ny); ray.setFromCamera(ndc, camera); ray.far = cam.modo === 'pie' || cam.modo === 'paseo' ? 40 : Infinity;
  let h = ray.intersectObjects(clicables, false).filter((x) => visibleCadena(x.object));
  if (!E.techosVisibles) { const s = h.filter((x) => !x.object.userData.nave); if (s.length) h = s; }
  return h.length ? h[0].object.userData : null;
}
function pick(x, y) {
  if (document.pointerLockElement === renderer.domElement) return pickNDC(0, 0);
  const r = renderer.domElement.getBoundingClientRect(); return pickNDC((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1);
}
E.pick = pick; E.pickCentro = () => pickNDC(0, 0);
function zonas() {
  const Z = (id, cx, cy, cz, w, h, d, nave) => zonaPick({ tipo: 'zona', id, nave: !!nave }, cx, cy, cz, w, h, d);
  Z('envasado', 0, 6.2, 20, 100, 12.6, 50, 1); Z('almacen', -88.5, 7.2, 20, 67, 14.6, 50, 1); Z('andenes', -88.5, 2.6, 46.3, 56, 5.2, 2.4);
  Z('patio', -78, 0.25, 72, 110, 0.5, 44); Z('cocimiento', 5, 12.2, -57.5, 54, 24.6, 45, 1); Z('silos', -61, 16, -74, 30, 32, 22);
  Z('fermentacion', 80, 12, -62, 66, 24, 36); Z('filtracion', 80, 5.2, -11, 36, 10.6, 22, 1); Z('bbt', 78.5, 7, 10, 28, 14, 6); Z('tuberias', 57, 6.6, 10, 14, 3, 2);
  Z('calderas', 130, 4.6, -12.5, 24, 9.4, 25, 1); Z('calderas', 138, 15, -21, 3.6, 30, 3.6); Z('co2', 137, 5, 25, 30, 11, 18); Z('agua', -109, 5, -62, 32, 10, 28);
  Z('ptar', 129, 2, 95, 44, 4, 60); Z('lab', 42, 5, 72, 40, 10, 18); Z('parqueo', 45, 0.8, 103, 60, 1.6, 30); Z('porteria', -40, 2, 125, 7, 4.2, 6);
  Z('sala', -30, 1.8, 26.5, 10.4, 3.6, 6.4); Z('cip', 10.6, 2.5, -1, 8.6, 5, 2.6); Z('envases', -47.5, 2.3, 1.3, 1.6, 4.6, 9.6); Z('tableros', 39, 1.1, 43.8, 8.6, 2.2, 0.7);
  Z('zonapallets', -11.2, 0.8, 33, 10, 1.6, 2); Z('racks', -90, 4.6, 18, 54, 9.2, 33);
}

/* ---------------- API ---------------- */
E.techos = (v) => { techos.forEach((t) => (t.visible = v)); E.techosVisibles = v; if (E.onTechos) E.onTechos(v); };
E.techosVisibles = true;
E.calidad = (alta) => { renderer.shadowMap.enabled = alta; renderer.setPixelRatio(alta ? Math.min(devicePixelRatio, 2) : 1); scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); };
E.etiquetas = () => {
  const out = [], v = new T.Vector3(), w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  for (const e of etiquetas) {
    v.copy(e.pos).project(camera); const d = camera.position.distanceTo(e.pos);
    out.push({ id: e.id, texto: e.texto, area: e.area, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1, d });
  }
  return out;
};
E.canvas = () => renderer.domElement;
let ENV = null;
function crearEntorno() {
  const es = new T.Scene();
  es.add(new T.Mesh(new T.BoxGeometry(60, 16, 60), new T.MeshBasicMaterial({ color: 0x6f7c88, side: T.BackSide })));
  const pz = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshBasicMaterial({ color: 0x3e464e })); pz.rotation.x = -Math.PI / 2; pz.position.y = -7.9; es.add(pz);
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const l = new T.Mesh(new T.PlaneGeometry(3.5, 1.2), new T.MeshBasicMaterial({ color: 0xffffff })); l.rotation.x = Math.PI / 2; l.position.set(i * 8, 7.8, j * 11); es.add(l); }
  for (const z of [-29.8, 29.8]) { const v = new T.Mesh(new T.PlaneGeometry(50, 3), new T.MeshBasicMaterial({ color: 0xd8ecff })); v.position.set(0, 4, z); if (z > 0) v.rotation.y = Math.PI; es.add(v); }
  const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(es, 0.035).texture; pm.dispose(); return tex;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
}
function realismo() {
  // reflejos del acero inoxidable y de las superficies metálicas
  scene.traverse((o) => { const m = o.isMesh && o.material; if (m && m.isMeshStandardMaterial && m.metalness >= 0.4 && !m.envMap) { m.envMap = ENV; m.envMapIntensity = 0.9; m.needsUpdate = true; } });
  // piso epóxico de la nave de envasado (brillo y reflejo suave)
  scene.traverse((o) => { if (o.isMesh && o.geometry.type === 'PlaneGeometry' && o.material.color && o.material.color.getHex() === 0xbfc7cc && o.geometry.parameters.width > 90) { o.material = new T.MeshStandardMaterial({ color: 0xbcc6cc, roughness: 0.3, metalness: 0.12, envMap: ENV, envMapIntensity: 0.55 }); } });
  // charcos junto a la lavadora y al pasteurizador (zonas húmedas)
  const agua = new T.MeshStandardMaterial({ color: 0x7f8c96, roughness: 0.04, metalness: 0.6, envMap: ENV, envMapIntensity: 1.2, transparent: true, opacity: 0.55, depthWrite: false });
  for (const [x, z, rx, rz] of [[-27, 10.4, 1.6, 0.8], [-21.5, 10.1, 1.1, 0.6], [21, 9.6, 1.8, 0.7], [29, 9.8, 1.2, 0.5], [3.5, 9.3, 0.9, 0.5]]) {
    const c = new T.Mesh(new T.CircleGeometry(1, 28), agua); c.rotation.x = -Math.PI / 2; c.scale.set(rx, rz, 1); c.position.set(x, 0.06, z); c.renderOrder = 1; scene.add(c);
  }
  // vapor del pasteurizador (zona caliente)
  animados.push(vapor(18, 4, 6, 0.22), vapor(30, 4, 6, 0.2));
  // brillo de las balizas (andon) de cada máquina
  const gt = glowTex();
  for (const mq of maquinas) { const sp = new T.Sprite(new T.SpriteMaterial({ map: gt, color: 0x2ecc71, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.85 })); sp.position.copy(mq.luz.position); sp.scale.set(1.6, 1.6, 1); mq.g.add(sp); mq.glow = sp; }
}

/* ---------------- foco del recorrido: flecha dorada y anillo sobre las máquinas que se mencionan ---------------- */
let focos = null, focoSel = [];
function crearFocos() {
  const oro = new T.MeshBasicMaterial({ color: 0xf3ba66, toneMapped: false }), anillo = new T.MeshBasicMaterial({ color: 0xf3ba66, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false, toneMapped: false });
  focos = maquinas.map((mq) => {
    const fl = new T.Group(); const cono = new T.Mesh(new T.ConeGeometry(0.7, 1.4, 20), oro); cono.rotation.x = Math.PI; fl.add(cono);
    const asta = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 1.2, 10), oro); asta.position.y = 1.2; fl.add(asta);
    const an = new T.Mesh(new T.RingGeometry(1, 1.18, 48), anillo.clone()); an.rotation.x = -Math.PI / 2; an.position.set(mq.g.position.x, 0.1, mq.g.position.z); an.renderOrder = 4;
    const R = Math.max(mq.ancho, mq.fondo || mq.ancho) / 2 + 1.6; an.userData.R = R;
    fl.visible = an.visible = false; scene.add(fl); scene.add(an); return { fl, an, mq };
  });
}
E.resaltar = (lista) => { if (!focos) crearFocos(); focoSel = (lista || []).filter((i) => i >= 0 && i < 9); focos.forEach((f, i) => { f.fl.visible = f.an.visible = focoSel.includes(i); }); };
function animarFocos(tt) {
  if (!focos || !focoSel.length) return;
  for (const i of focoSel) {
    const f = focos[i], base = calor && calor.on ? E.alturaCalor(i) + 1.6 : f.mq.alto + 2.6;
    f.fl.position.set(f.mq.g.position.x, base + 0.6 + 0.45 * Math.sin(tt * 4), f.mq.g.position.z);
    const k = (tt * 0.9) % 1, R = f.an.userData.R * (0.85 + 0.3 * k); f.an.scale.set(R, R, 1); f.an.material.opacity = 0.85 * (1 - k);
  }
}
/* vista a pie en una parada del paseo, sin avance automático (para el recorrido guiado) */
E.vistaPie = (k) => {
  cortarPaseo(); const st = PASEO[k], [x, z] = st.p, [tx, ty, tz] = st.mira;
  cam.modo = 'pie'; cam.walk = { x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch: Math.atan2(ty - 1.7, Math.hypot(tx - x, tz - z)) - 0.04 }; E.techos(true);
};

E.init = function (canvas) {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = T.SRGBColorSpace;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(50, 1, 0.3, 4000);
  hemi = new T.HemisphereLight(0xdfefff, 0x8a7a5a, 0.9); scene.add(hemi);
  sol = new T.DirectionalLight(0xfff1dc, 2.1); sol.position.set(160, 260, 120); sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048); const sc = sol.shadow.camera; sc.left = -220; sc.right = 220; sc.top = 200; sc.bottom = -200; sc.near = 50; sc.far = 700; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.6;
  scene.add(sol);
  ENV = crearEntorno();
  cielo(); terreno(); edificioEnvasado(); edificioAlmacen(); edificioElaboracion(); silos(); fermentacion(); filtracionBBT(); servicios(); oficinas(); lineaEnvasado();
  for (let k = 0; k < PEB.PARAMETROS_BASE.montacargasInternos + 2; k++) montInt.push(montacargas(true));
  for (let k = 0; k < 12; k++) montDes.push(montacargas(false));
  zonas(); realismo();
  // personal en pasillos
  E.caminantes = [0, 1, 2, 3, 4].map((k) => { const o = operario(k % 2 ? 0xe8741c : 0x2b6cb0, 0xffffff); o.position.set(-40 + k * 18, 0, 19); scene.add(o); return { o, v: 1.2 + k * 0.15, dir: k % 2 ? 1 : -1 }; });
  controles(canvas);
  setOrbita(new T.Vector3(0, 0, 0), 0.62, 0.5, 340, true);
  E.redimensionar();
};
E.redimensionar = () => { const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
let tPant = 1, dentroPrev = false;
E.tick = function (dt, M, vel) {
  reloj += dt;
  const dentro = cam.modo === 'pie' || cam.modo === 'paseo';
  if (dentro !== dentroPrev) {
    dentroPrev = dentro; for (const t of techos) t.traverse((o) => { if (o.isMesh) o.castShadow = !dentro; }); hemi.intensity = dentro ? 1.35 : 0.9;
    scene.fog.near = dentro ? 30 : 380; scene.fog.far = dentro ? 240 : 1300; scene.fog.color.setHex(dentro ? 0xd3dbe1 : 0xcfdfea);   // leve neblina de nave
  }
  if (M && (tPant += dt) > 0.5) { tPant = 0; dibujarPantallas(M); }
  if (M) { syncLinea(M, dt, vel); syncCamiones(M, dt, vel); syncMontacargas(M); }
  for (const a of animados) a.tick(dt);
  animarCalor(reloj); animarFocos(reloj);
  for (const c of E.caminantes) { c.o.position.x += c.dir * c.v * dt; if (c.o.position.x > 45) c.dir = -1; if (c.o.position.x < -45) c.dir = 1; c.o.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  if (E.barrera) E.barrera.rotation.z = [...camiones.values()].some((o) => o.g.position.z > 112 && o.g.position.z < 132) ? 1.3 : 0;
  camaraTick(dt);
  renderer.render(scene, camera);
};
/* ---- mapa de calor del cuello de botella: mancha en el piso + barra flotante por máquina ---- */
let calor = null;
function crearCalor() {
  calor = { items: maquinas.map((mq) => {
    const x = mq.g.position.x, z = mq.g.position.z;
    const disco = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
    disco.rotation.x = -Math.PI / 2; disco.position.set(x, 0.07, z); disco.scale.set(mq.ancho / 2 + 1.6, (mq.fondo || mq.ancho) / 2 + 1.6, 1); disco.renderOrder = 2;
    const barra = new T.Mesh(new T.BoxGeometry(1.1, 1, 1.1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false }));
    const marco = new T.Mesh(new T.BoxGeometry(1.3, 1, 1.3), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }));
    const base = mq.alto + 1.2; marco.scale.y = 6; marco.position.set(x, base + 3, z);
    const anillo = new T.Mesh(new T.RingGeometry(1, 1.25, 48), new T.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
    anillo.rotation.x = -Math.PI / 2; anillo.position.set(x, 0.09, z); anillo.renderOrder = 3;
    const R = Math.max(mq.ancho, mq.fondo || mq.ancho) / 2 + 2.2; anillo.userData.R = R;
    for (const o of [disco, barra, marco, anillo]) { o.visible = false; scene.add(o); }
    return { disco, barra, marco, anillo, base, x, z };
  }) };
}
const COL_CALOR = [[0, [0.17, 0.42, 0.56]], [0.5, [0.95, 0.76, 0.19]], [1, [0.91, 0.27, 0.22]]];
function colorCalor(v) {
  v = Math.max(0, Math.min(1, v)); let k = 0; while (k < COL_CALOR.length - 2 && v > COL_CALOR[k + 1][0]) k++;
  const [a, ca] = COL_CALOR[k], [b, cb] = COL_CALOR[k + 1], t = (v - a) / (b - a); return new T.Color(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t);
}
E.colorCalor = (v) => '#' + colorCalor(v).getHexString();
/* vals: arreglo de 9 valores 0–1 (o null para apagar); cuello: índice de la máquina cuello de botella (o −1) */
E.calor = (vals, cuello = -1) => {
  if (!vals) { if (calor) for (const it of calor.items) for (const o of [it.disco, it.barra, it.marco, it.anillo]) o.visible = false; if (calor) calor.on = false; return; }
  if (!calor) crearCalor(); calor.on = true; calor.cuello = cuello;
  calor.items.forEach((it, i) => {
    const v = vals[i], c = colorCalor(v), h = 0.15 + 6 * v;
    it.disco.material.color.copy(c); it.barra.material.color.copy(c); it.marco.material.color.copy(c);
    it.barra.scale.y = h; it.barra.position.set(it.x, it.base + h / 2, it.z);
    for (const o of [it.disco, it.barra, it.marco]) o.visible = true;
    it.anillo.visible = i === cuello;
  });
};
E.alturaCalor = (i) => (calor ? calor.items[i].base + calor.items[i].barra.scale.y : 0);
E.posMaquinas = () => maquinas.map((mq) => ({ x: mq.g.position.x, z: mq.g.position.z, alto: mq.alto }));
E.oyente = () => { const d = new T.Vector3(); camera.getWorldDirection(d); return { x: camera.position.x, y: camera.position.y, z: camera.position.z, dx: d.x, dz: d.z }; };
function animarCalor(tt) {
  if (!calor || !calor.on || calor.cuello < 0) return;
  const it = calor.items[calor.cuello], f = (tt * 0.8) % 1, R = it.anillo.userData.R * (1 + 0.5 * f);
  it.anillo.scale.set(R, R, 1); it.anillo.material.opacity = 0.9 * (1 - f);
}
E.reiniciarVisual = () => { for (const [, o] of camiones) { o.g.visible = false; poolCamiones.push(o.g); } camiones.clear(); };
window.Escena = E;
})();
