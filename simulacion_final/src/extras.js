/* =====================================================================
   PEB · Capas extra sobre la simulación en vivo:
   1) gráficas en vivo (producción por hora y cola de camiones),
   2) mapa de calor del cuello de botella,
   3) sonido ambiente opcional (Web Audio, sin archivos).
   ===================================================================== */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (v, d = 0) => Number(v).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d });
const C = { azul: '#6fb6ff', oro: '#f3ba66', menta: '#6ee5bf', rojo: '#ff7b78', gris: '#8aa0b3', tinta: '#eef4f9', suave: '#9fb6c8', grid: '#22384d' };
const M = () => window.APP.M();
const VENTANA = 480;                       // minutos que muestran las gráficas (un turno)

/* ---------------- muestreo de la corrida en vivo ---------------- */
let modeloVisto = null, muestras = [], proxima = 0;
function muestrear() {
  const m = M(); if (!m) return;
  if (m !== modeloVisto) { modeloVisto = m; muestras = []; proxima = 0; }
  while (proxima <= m.t) { muestras.push({ t: proxima, cola: m.cola.length, stock: m.stock }); proxima += 2; }
  while (muestras.length && muestras[0].t < m.t - VENTANA - 4) muestras.shift();
}
const horaTxt = (h) => String((6 + h) % 24).padStart(2, '0');

/* ---------------- dibujo ---------------- */
function lienzo(cv, alto) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 360; cv.width = w * dpr; cv.height = alto * dpr; cv.style.height = alto + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, alto); return { g, w, h: alto };
}
function pintarProduccion(cv, alto, chico) {
  const m = M(), c = lienzo(cv, alto), g = c.g, L = chico ? 34 : 46, R = 8, T = chico ? 18 : 22, B = chico ? 16 : 26;
  const hAct = Math.floor(m.t / 60), parcial = m.t - hAct * 60;
  const barras = m.serieHora.map((s, k) => ({ h: k, v: s.cajas, parcial: false }));
  barras.push({ h: hAct, v: m._prodHora, parcial: true, min: parcial });
  const vis = barras.slice(-8), nominal = 60 / m.m[3].s, ymax = Math.max(nominal * 1.08, ...vis.map((b) => b.v)) || 1;
  const X = (k) => L + (k + 0.5) * (c.w - L - R) / 8, Y = (v) => c.h - B - v / ymax * (c.h - B - T), bw = (c.w - L - R) / 8 * 0.62;
  g.font = (chico ? '9.5px' : '10.5px') + ' Segoe UI, sans-serif'; g.strokeStyle = C.grid; g.fillStyle = C.suave; g.textAlign = 'right';
  for (const v of [0, 1000, 2000, 3000]) if (v <= ymax) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(c.w - R, Y(v)); g.stroke(); g.fillText(fmt(v), L - 4, Y(v) + 3); }
  g.textAlign = 'center';
  vis.forEach((b, k) => {
    g.fillStyle = b.parcial ? C.azul + '55' : C.azul + 'd0'; g.fillRect(X(k) - bw / 2, Y(b.v), bw, Y(0) - Y(b.v));
    if (b.parcial) { g.strokeStyle = C.azul; g.setLineDash([3, 2]); g.strokeRect(X(k) - bw / 2, Y(b.v), bw, Y(0) - Y(b.v)); g.setLineDash([]); }
    g.fillStyle = C.suave; g.fillText(`${horaTxt(b.h)}–${horaTxt(b.h + 1)}`, X(k), c.h - B + (chico ? 11 : 13));
    if (!chico && b.v > 0) { g.fillStyle = C.tinta; g.fillText(fmt(b.v), X(k), Y(b.v) - 4); }
  });
  g.strokeStyle = C.oro; g.lineWidth = 1.4; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(L, Y(nominal)); g.lineTo(c.w - R, Y(nominal)); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
  g.textAlign = 'left'; g.fillStyle = C.tinta; g.font = '600 ' + (chico ? '10.5px' : '11.5px') + ' Segoe UI, sans-serif';
  g.fillText('Producción por hora (cajas/h)', L, chico ? 11 : 14);
  g.font = (chico ? '9.5px' : '10.5px') + ' Segoe UI, sans-serif'; g.fillStyle = C.oro; g.textAlign = 'right'; g.fillText(`capacidad de la llenadora ${fmt(nominal)}`, c.w - R, chico ? 11 : 14);
}
function pintarCola(cv, alto, chico) {
  const m = M(), c = lienzo(cv, alto), g = c.g, L = chico ? 34 : 46, R = 8, T = chico ? 18 : 22, B = chico ? 16 : 26;
  const t1 = Math.max(m.t, 60), t0 = Math.max(0, t1 - VENTANA), ymax = Math.max(4, ...muestras.map((s) => s.cola)) * 1.15;
  const X = (t) => L + (t - t0) / (t1 - t0 || 1) * (c.w - L - R), Y = (v) => c.h - B - v / ymax * (c.h - B - T);
  g.font = (chico ? '9.5px' : '10.5px') + ' Segoe UI, sans-serif'; g.strokeStyle = C.grid; g.fillStyle = C.suave; g.textAlign = 'right';
  const paso = ymax > 30 ? 10 : ymax > 12 ? 5 : 2; for (let v = 0; v <= ymax; v += paso) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(c.w - R, Y(v)); g.stroke(); g.fillText(v, L - 4, Y(v) + 3); }
  g.textAlign = 'center'; for (let h = Math.ceil(t0 / 60); h * 60 <= t1; h++) g.fillText(`${horaTxt(h)}:00`, X(h * 60), c.h - B + (chico ? 11 : 13));
  const pts = muestras.filter((s) => s.t >= t0);
  if (pts.length > 1) {
    g.beginPath(); g.moveTo(X(pts[0].t), Y(0)); for (const s of pts) g.lineTo(X(s.t), Y(s.cola)); g.lineTo(X(pts[pts.length - 1].t), Y(0)); g.closePath(); g.fillStyle = '#f4a25933'; g.fill();
    g.beginPath(); pts.forEach((s, k) => (k ? g.lineTo(X(s.t), Y(s.cola)) : g.moveTo(X(s.t), Y(s.cola)))); g.strokeStyle = '#f4a259'; g.lineWidth = 1.8; g.stroke(); g.lineWidth = 1;
  }
  const media = pts.length ? pts.reduce((a, s) => a + s.cola, 0) / pts.length : 0;
  g.strokeStyle = C.menta; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(L, Y(media)); g.lineTo(c.w - R, Y(media)); g.stroke(); g.setLineDash([]);
  g.textAlign = 'left'; g.fillStyle = C.tinta; g.font = '600 ' + (chico ? '10.5px' : '11.5px') + ' Segoe UI, sans-serif'; g.fillText('Camiones esperando en el patio', L, chico ? 11 : 14);
  g.font = (chico ? '9.5px' : '10.5px') + ' Segoe UI, sans-serif'; g.textAlign = 'right'; g.fillStyle = '#f4a259'; g.fillText(`ahora ${m.cola.length}`, c.w - R - (chico ? 62 : 80), chico ? 11 : 14);
  g.fillStyle = C.menta; g.fillText(`media ${fmt(media, 1)}`, c.w - R, chico ? 11 : 14);
}

/* ---------------- tarjeta flotante ---------------- */
let tendOn = true;
function tarjeta() {
  const d = $('#tend'); if (!d) return;
  const ver = tendOn && !document.body.classList.contains('con-panel') && !document.body.classList.contains('en-tour') && innerWidth >= 1240 && innerHeight >= 560;
  d.style.display = ver ? 'block' : 'none'; if (!ver) return;
  pintarProduccion($('#tendP'), 96, true); pintarCola($('#tendC'), 86, true);
  const m = M(); $('#tendPie').innerHTML = `Almacén: <b>${fmt(Math.floor(m.stock / m.p.cajasPorPallet))}</b> pallets · camiones atendidos <b>${m.atendidos}</b>`;
}
function pintarPanel() { const a = $('#gVivoP'), b = $('#gVivoC'); if (a) pintarProduccion(a, 170, false); if (b) pintarCola(b, 150, false); }


/* ---------------- mapa de calor del cuello de botella ---------------- */
const METRICAS = {
  activo: ['Tiempo activo (procesando + en falla)', 'Método del periodo activo: el recurso que pasa más tiempo activo limita a toda la línea. Las demás máquinas esperan por él.'],
  bloq: ['Tiempo bloqueada', 'Las máquinas que están antes del cuello de botella se bloquean: no pueden soltar sus cajas porque la cinta siguiente está llena.'],
  hambre: ['Tiempo sin cajas', 'Las máquinas que están después del cuello de botella esperan cajas: él no les entrega lo suficiente.'],
  falla: ['Tiempo en falla', 'Dónde se pierde más tiempo por fallas. Una máquina con muchas fallas no es cuello de botella si las cintas la amortiguan.'],
};
let calorOn = false, metrica = 'activo';
const chipsCalor = [];
function pctVivo(m, mq) { const te = mq.tEstado.slice(); te[mq.estado] += m.t - mq.desde; const s = te.reduce((a, b) => a + b, 0) || 1; return te.map((x) => x / s); }
function usoMIVivo(m) { const n = m.p.montacargasInternos; if (m.t <= 0) return 0; return ((m.areaMI || 0) + (n - m.montInt.libres) * (m.t - (m.ultMI || 0))) / (n * m.t); }
const NOMBRES_CB = ['Despaletizadora', 'Lavadora', 'Inspector de vacías', 'Llenadora', 'Pasteurizador', 'Etiquetadora', 'Inspector de llenado', 'Encajonadora', 'Paletizadora', 'Montacargas internos'];
function actualizarCalor() {
  const caja = $('#calorChips'); if (!caja) return;
  if (!calorOn) { caja.style.display = 'none'; return; }
  const m = M(), P = m.m.map((mq) => pctVivo(m, mq)), act = P.map((p) => p[0] + p[3]), mi = usoMIVivo(m);
  const vals = P.map((p) => (metrica === 'activo' ? p[0] + p[3] : metrica === 'bloq' ? p[2] : metrica === 'hambre' ? p[1] : p[3]));
  const cand = [...act, mi], ib = m.t > 30 ? cand.indexOf(Math.max(...cand)) : -1;
  Escena.calor(vals, ib >= 0 && ib < 9 ? ib : -1);
  const aPie = ['pie', 'paseo'].includes(Escena.modoCamara()), pos = Escena.posMaquinas();
  caja.style.display = '';
  pos.forEach((p, i) => {
    const s = Escena.aPantalla(p.x, Escena.alturaCalor(i) + 0.7, p.z), el = chipsCalor[i];
    const ver = s.z < 1 && s.x > 0 && s.x < innerWidth && s.y > 60 && s.y < innerHeight;
    el.style.display = ver ? '' : 'none'; if (!ver) return;
    el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.classList.toggle('cb', i === ib); el.classList.toggle('chico', aPie);
    el.innerHTML = `<span>${NOMBRES_CB[i]}</span> ${fmt(100 * vals[i], 0)} %${i === ib ? '<small>CUELLO DE BOTELLA</small>' : ''}`; el.style.borderColor = Escena.colorCalor(vals[i]);
  });
  const sm = Escena.aPantalla(-15, 2.5, 25.5), el = chipsCalor[9], verMi = sm.z < 1 && sm.y > 60 && sm.y < innerHeight;
  el.style.display = verMi ? '' : 'none';
  if (verMi) { el.style.left = sm.x + 'px'; el.style.top = sm.y + 'px'; el.classList.toggle('cb', ib === 9); el.innerHTML = `Montacargas internos ocupados ${fmt(100 * mi, 0)} %${ib === 9 ? '<small>CUELLO DE BOTELLA</small>' : ''}`; }
  $('#calorCB').innerHTML = ib < 0 ? 'La línea recién arranca: el cuello de botella se identifica después de los primeros 30 min.'
    : `Cuello de botella ahora: <b>${NOMBRES_CB[ib]}</b> (${ib === 9 ? 'ocupados' : 'activa'} el ${fmt(100 * cand[ib], 0)} % del tiempo).<br><span>Le sigue: ${(() => { const o = cand.map((v, k) => [v, k]).filter(([, k]) => k !== ib).sort((a, b) => b[0] - a[0])[0]; return `${NOMBRES_CB[o[1]]} (${fmt(100 * o[0], 0)} %)`; })()}</span>`;
}
function alternarCalor(v, o = {}) {
  calorOn = v; $('#bCalor').classList.toggle('on', v); $('#calorPanel').style.display = v ? 'block' : 'none';
  if (o.metrica) { metrica = o.metrica; $('#calorMet').value = metrica; $('#calorTxt').textContent = METRICAS[metrica][1]; }
  if (v && !o.sinVista) { if (Escena.techosVisibles) Escena.techos(false); if (!['pie', 'paseo'].includes(Escena.modoCamara())) { const b = $('#top [data-v="envasado"]'); if (b) b.click(); } }
  else Escena.calor(null);
  actualizarCalor();
}

/* ---------------- sonido ambiente (Web Audio, sin archivos) ---------------- */
let audio = null, sonidoOn = false;
const SON = { despal: [900, 3, 60, 0], lavad: [320, 0.8, 50, 0], ebi: [2600, 5, 0, 0], llen: [1500, 2, 100, 7], paste: [260, 0.7, 50, 0], etiq: [1900, 3, 0, 9], fbi: [2600, 5, 0, 0], empac: [700, 2, 75, 3], palet: [520, 1.5, 0, 1.2] };
function crearAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null;
  const ctx = new Ctx(), master = ctx.createGain(), comp = ctx.createDynamicsCompressor();
  master.gain.value = 0; comp.connect(master); master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const fuente = (tipo, f, q) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const bq = ctx.createBiquadFilter(); bq.type = tipo; bq.frequency.value = f; bq.Q.value = q; s.connect(bq); s.start(ctx.currentTime + Math.random() * 0.5); return bq; };
  const fondo = ctx.createGain(); fondo.gain.value = 0; fuente('lowpass', 160, 0.7).connect(fondo); fondo.connect(comp);
  const viento = ctx.createGain(); viento.gain.value = 0; fuente('bandpass', 380, 0.4).connect(viento); viento.connect(comp);
  const maq = PEB.ESTACIONES.map((e) => {
    const [f, q, hum, lfo] = SON[e.id], g = ctx.createGain(), pan = ctx.createStereoPanner(); g.gain.value = 0; g.connect(pan); pan.connect(comp);
    let entrada = g;
    if (lfo) { const am = ctx.createGain(); am.gain.value = 0.55; const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = lfo; og.gain.value = 0.45; o.connect(og); og.connect(am.gain); o.start(); am.connect(g); entrada = am; }
    fuente('bandpass', f, q).connect(entrada);
    if (hum) { const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), hg = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = hum; lp.type = 'lowpass'; lp.frequency.value = hum * 3; hg.gain.value = 0.22; o.connect(lp); lp.connect(hg); hg.connect(entrada); o.start(); }
    return { g, pan };
  });
  return { ctx, master, comp, fondo, viento, maq, prev: [] };
}
function alarma(vol, pan) {
  const { ctx, comp } = audio, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(comp);
  for (let k = 0; k < 4; k++) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + k * 0.22;
    o.type = 'square'; o.frequency.value = k % 2 ? 660 : 880; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.02); g.gain.setValueAtTime(vol, t0 + 0.16); g.gain.linearRampToValueAtTime(0, t0 + 0.2);
    o.connect(g); g.connect(p); o.start(t0); o.stop(t0 + 0.22);
  }
}
function actualizarSonido() {
  if (!audio || !sonidoOn) return;
  const m = M(), o = Escena.oyente(), pos = Escena.posMaquinas(), t = audio.ctx.currentTime, quieto = window.APP.pausa;
  const rx = -o.dz, rz = o.dx, dentro = o.x > -50 && o.x < 50 && o.z > -5 && o.z < 45 && o.y < 12;
  m.m.forEach((mq, i) => {
    const p = pos[i], dx = p.x - o.x, dz = p.z - o.z, dist = Math.hypot(dx, dz, o.y - 2);
    const nivel = quieto ? 0 : mq.estado === 0 ? 1 : mq.estado === 3 ? 0 : 0.15;
    audio.maq[i].g.gain.setTargetAtTime(0.5 * nivel / (1 + (dist / 9) ** 2), t, 0.15);
    const pan = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / (Math.hypot(dx, dz) || 1)));
    audio.maq[i].pan.pan.setTargetAtTime(pan * 0.85, t, 0.1);
    if (!quieto && mq.estado === 3 && audio.prev[i] !== undefined && audio.prev[i] !== 3) alarma(Math.max(0.05, 0.35 / (1 + (dist / 18) ** 2)), pan * 0.85);
    audio.prev[i] = mq.estado;
  });
  audio.fondo.gain.setTargetAtTime(dentro ? 0.22 : 0.03, t, 0.4);
  audio.viento.gain.setTargetAtTime(dentro ? 0 : Math.min(0.06, 0.02 + o.y / 3000), t, 0.6);
}
function alternarSonido(v) {
  if (v && !audio) audio = crearAudio();
  if (!audio) { alert('Este navegador no permite generar sonido.'); return; }
  sonidoOn = v; $('#bSonido').classList.toggle('on', v); $('#bSonido').textContent = v ? 'Sonido: sí' : 'Sonido';
  if (v) audio.ctx.resume();
  audio.master.gain.setTargetAtTime(v ? 0.9 : 0, audio.ctx.currentTime, 0.2);
}


/* ---------------- narrador de eventos: qué pasa y por qué ---------------- */
const ART = ['la despaletizadora', 'la lavadora', 'el inspector de vacías', 'la llenadora', 'el pasteurizador', 'la etiquetadora', 'el inspector de llenado', 'la encajonadora', 'la paletizadora'];
const Mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const FEM = [1, 1, 0, 1, 0, 1, 0, 1, 1], bloqueadoA = (i) => (FEM[i] ? 'bloqueada' : 'bloqueado');
const enMin = (x) => (x < 0.15 ? 'de inmediato' : `en ~${fmt(x, 1)} min`);
const DIST_REP = { exp: 'exponencial', logn: 'lognormal', llog: 'log-logística, C3' };
let narrOn = true, narr = { modelo: null, prev: [], hechos: new Set(), colaAlta: false, horas: 0, stockBajo: false };
const mensajes = [];
const hhmm = (t) => { const m = 360 + t; return String(Math.floor((m % 1440) / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); };
function decir(m, tipo, html, maq, t) {
  mensajes.push({ t: t === undefined ? m.t : t, tipo, html, maq, nace: performance.now() }); if (mensajes.length > 60) mensajes.shift();
  if (narrOn) pintarNarrador();
}
function pintarNarrador() {
  const d = $('#narrador'); if (!d) return;
  d.style.display = narrOn ? '' : 'none'; if (!narrOn) return;
  const vivos = mensajes.filter((x) => performance.now() - x.nace < 11000).slice(document.body.classList.contains('en-tour') ? -2 : -3).reverse();
  const html = vivos.map((x) => `<div class="nmsg ${x.tipo}${performance.now() - x.nace > 9500 ? ' sale' : ''}"${x.maq !== undefined ? ` data-ay="maq:${x.maq}" data-maq="${x.maq}"` : ''}><time>${hhmm(x.t)}</time>${x.html}</div>`).join('');
  if (d.dataset.h !== html) { d.innerHTML = html; d.dataset.h = html; $$('.nmsg[data-maq]', d).forEach((e) => (e.onclick = () => window.AYUDA && AYUDA.abrir('maq:' + e.dataset.maq))); }
}
function narrar() {
  const m = M(); if (!m) return;
  if (m !== narr.modelo) {
    narr = { modelo: m, prev: m.m.map((x) => x.estado), hechos: new Set(), colaAlta: false, horas: m.serieHora.length, stockBajo: false };
    mensajes.length = 0;
    decir(m, 'info', 'Arranca el turno con la <b>línea vacía</b>. La primera caja tarda casi una hora en salir porque el pasteurizador demora 45 min: es el <b>calentamiento</b>.');
    return;
  }
  m.m.forEach((mq, i) => {
    const e = mq.estado, antes = narr.prev[i]; if (e === antes) return; narr.prev[i] = e;
    if (e === 3) {
      // la falla pudo empezar entre dos lecturas: se usa su duración total y lo que falta para repararla
      const dur = Math.max(0, mq.finFalla - mq.inicioFalla), resta = Math.max(0, mq.finFalla - m.t);
      const partes = [`<b>${Mayus(ART[i])}</b> falló: reparación de <b>${fmt(dur, 1)} min</b> (${DIST_REP[mq.def.rep[0]]}).`];
      if (i > 0) { const b = m.b[i - 1], tl = (b.cap - b.n) * m.m[i - 1].s; partes.push(tl < resta ? `Su cinta de entrada (${b.n}/${b.cap} cajas) se llena ${enMin(tl)} y ${ART[i - 1]} queda <span class="c-bloq">${bloqueadoA(i - 1)}</span>.` : `Su cinta de entrada tiene espacio para absorber la parada.`); }
      if (i < 8) { const b = m.b[i], tv = b.n * m.m[i + 1].s; partes.push(tv < resta ? `${Mayus(ART[i + 1])} se queda <span class="c-hambre">sin cajas</span> ${enMin(tv)}.` : `La cinta de salida (${b.n} cajas) alcanza para que ${ART[i + 1]} siga trabajando.`); }
      if (i === 3) partes.push('Es el <b>cuello de botella</b>: cada minuto parado es producción que no se recupera.');
      decir(m, 'falla', partes.join(' '), i, mq.inicioFalla);
    } else if (antes === 3) {
      decir(m, 'repara', `<b>${Mayus(ART[i])}</b> vuelve a producir después de ${fmt(mq.finFalla - mq.inicioFalla, 1)} min en falla.`, i, mq.finFalla);
    } else if (e === 2) {
      const j = m.m.findIndex((x, k) => k > i && x.estado === 3);
      if (j > 0) { const clave = `b${i}-${j}-${m.m[j].fallas}`; if (!narr.hechos.has(clave)) { narr.hechos.add(clave); decir(m, 'bloq', `<b>${Mayus(ART[i])}</b> quedó <span class="c-bloq">${bloqueadoA(i)}</span>: no puede soltar sus cajas porque ${ART[j]} está en falla y las cintas se llenaron.`, i); } }
    } else if (e === 1 && i > 0) {
      let j = -1; for (let k = i - 1; k >= 0; k--) if (m.m[k].estado === 3) { j = k; break; }
      if (j >= 0) { const clave = `h${i}-${j}-${m.m[j].fallas}`; if (!narr.hechos.has(clave)) { narr.hechos.add(clave); decir(m, 'hambre', `<b>${Mayus(ART[i])}</b> se quedó <span class="c-hambre">sin cajas</span>: ${ART[j]} está en falla y la cinta se vació.`, i); } }
    }
  });
  const n = m.cola.length;
  if (!narr.colaAlta && n >= 6) {
    narr.colaAlta = true; const pr = m.cola[0];
    const causa = pr && m.stock < pr.pedido ? `falta stock en el almacén para el pedido de ${pr.pedido} cajas` : m.montDesLibres === 0 ? `los ${m.p.montacargasDespacho} montacargas de despacho están ocupados` : m.andenesLibres === 0 ? 'no hay andenes libres' : 'llegaron varios camiones seguidos';
    decir(m, 'cola', `Se formó una <b>cola de ${n} camiones</b> en el patio: ${causa}. Las llegadas son aleatorias (exponencial, C1), así que la cola sube y baja.`);
  } else if (narr.colaAlta && n <= 2) narr.colaAlta = false;
  if (m.serieHora.length > narr.horas) {
    narr.horas = m.serieHora.length; const h = m.serieHora[narr.horas - 1], cap = 60 / m.m[3].s;
    decir(m, 'hora', `Cerró la hora <b>${hhmm((narr.horas - 1) * 60).slice(0, 2)}–${hhmm(narr.horas * 60).slice(0, 2)}</b>: ${fmt(h.cajas)} cajas, el ${fmt(100 * h.cajas / cap, 0)} % del ritmo nominal de la llenadora (${fmt(cap)} cajas/h).${narr.horas === 1 ? ' Es la hora de calentamiento: la línea todavía se está llenando.' : ''}`);
  }
  const pal = m.stock / m.p.cajasPorPallet;
  if (!narr.stockBajo && pal < 20 && m.t > 30) { narr.stockBajo = true; decir(m, 'cola', `El almacén bajó de <b>20 pallets</b>: la demanda de los camiones es mayor que la producción de la línea.`); }
}

/* ---------------- pantalla de inicio ---------------- */
function cerrarIntro(accion) {
  const d = $('#intro'); if (!d || d.classList.contains('fuera')) return;
  d.classList.add('fuera'); setTimeout(() => d.remove(), 700);
  document.dispatchEvent(new Event('intro-cerrada'));
  if (accion === 'tour') window.APP.irPaso(0);
  else if (accion === 'ayuda') { Escena.vista('exterior'); if (window.AYUDA) AYUDA.guia(); }
  else Escena.vista('exterior');
}
function prepararIntro() {
  const d = $('#intro'); if (!d) return;
  const R = window.RECORRIDO, min = Math.round(R.reduce((a, x) => a + x.duracion, 0) / 60);
  $('#introCarga').style.display = 'none'; $('#introBotones').style.display = '';
  $('#iTour').innerHTML = `▶ Comenzar el recorrido guiado <small>${R.length} paradas · ${min} min</small>`;
  $('#iTour').onclick = () => cerrarIntro('tour'); $('#iExplorar').onclick = () => cerrarIntro('explorar'); $('#iAyuda').onclick = () => cerrarIntro('ayuda');
  addEventListener('keydown', (e) => { if (!$('#intro') || $('#intro').classList.contains('fuera')) return; if (e.key === 'Enter') cerrarIntro('tour'); else if (e.key === 'Escape') cerrarIntro('explorar'); });
  Escena.dron();
}

/* ---------------- modo presentación ---------------- */
function alternarPresentacion(v) {
  const on = v === undefined ? !document.body.classList.contains('presentacion') : v;
  document.body.classList.toggle('presentacion', on);
  const b = $('#tPres'); if (b) b.classList.toggle('on', on);
  setTimeout(() => { Escena.redimensionar(); }, 50);
}

/* ---------------- arranque ---------------- */
window.addEventListener('DOMContentLoaded', () => {
  const capas = document.createElement('div'); capas.className = 'grp'; capas.id = 'capas';
  capas.innerHTML = '<label>Capas</label><button id="bTend" class="on">Gráficas en vivo</button><button id="bCalor">Mapa de calor</button><button id="bSonido">Sonido</button><button id="bNarr" class="on">Narrador</button>';
  $('#top').insertBefore(capas, $('#bAyuda') ? $('#bAyuda').parentNode : null);
  const d = document.createElement('div'); d.id = 'tend';
  d.innerHTML = '<div class="cab"><b>Tendencia del turno</b><span>corrida en vivo</span><button class="x" aria-label="Ocultar">✕</button></div><canvas id="tendP" data-ay="tend_prod"></canvas><canvas id="tendC" data-ay="tend_cola"></canvas><div id="tendPie"></div>';
  document.body.appendChild(d);
  const alternar = (v) => { tendOn = v; $('#bTend').classList.toggle('on', v); tarjeta(); };
  $('#bTend').onclick = () => alternar(!tendOn); d.querySelector('.x').onclick = () => alternar(false);
  const cp = document.createElement('div'); cp.id = 'calorPanel';
  cp.innerHTML = `<div class="cab" data-ay="calor_panel"><b>Mapa de calor · cuello de botella</b><button class="x" aria-label="Cerrar">✕</button></div>
    <select id="calorMet" data-ay="calor_metrica">${Object.entries(METRICAS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
    <div class="grad" data-ay="calor_escala"><span>0 %</span><i></i><span>100 %</span></div><div id="calorCB" data-ay="calor_cb"></div><p id="calorTxt">${METRICAS.activo[1]}</p>`;
  document.body.appendChild(cp);
  const chips = document.createElement('div'); chips.id = 'calorChips'; document.body.appendChild(chips);
  for (let i = 0; i < 10; i++) { const e = document.createElement('div'); e.className = 'cchip' + (i === 9 ? ' mi' : ''); chips.appendChild(e); chipsCalor.push(e); }
  $('#calorMet').onchange = (e) => { metrica = e.target.value; $('#calorTxt').textContent = METRICAS[metrica][1]; actualizarCalor(); };
  $('#bCalor').onclick = () => alternarCalor(!calorOn); cp.querySelector('.x').onclick = () => alternarCalor(false);
  $('#bSonido').onclick = () => alternarSonido(!sonidoOn);
  const nd = document.createElement('div'); nd.id = 'narrador'; nd.setAttribute('aria-live', 'polite'); document.body.appendChild(nd);
  $('#bNarr').onclick = () => { narrOn = !narrOn; $('#bNarr').classList.toggle('on', narrOn); pintarNarrador(); };
  setInterval(narrar, 200); setInterval(pintarNarrador, 1000);
  addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key.toLowerCase() === 'm' && !['pie', 'paseo'].includes(Escena.modoCamara())) alternarPresentacion(); });
  prepararIntro();
  setInterval(actualizarCalor, 250);
  setInterval(actualizarSonido, 100);
  setInterval(muestrear, 100);
  setInterval(tarjeta, 500);
  requestAnimationFrame(() => document.documentElement.style.setProperty('--top', $('#top').offsetHeight + 'px'));
});
window.EXTRAS = { alternarPresentacion, cerrarIntro, mensajes, get calorOn() { return calorOn; }, pintarPanel, muestras: () => muestras, alternarCalor, alternarSonido, get audio() { return audio; } };
})();
