/* =====================================================================
   PEB · Interfaz: HUD, paneles por unidad, laboratorio U6, recorrido
   guiado, exportación a Excel y grabación de video.
   ===================================================================== */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (v, d = 0) => Number(v).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d });
const COL = { azul: '#6fb6ff', naranja: '#f4a259', gris: '#8aa0b3', menta: '#6ee5bf', oro: '#f3ba66', rojo: '#ff7b78', tinta: '#eef4f9', suave: '#9fb6c8', grid: '#22384d' };
const ESTADO_COL = ['#2ecc71', '#f2c230', '#3c8dde', '#e74c3c'];

/* ---------------- estado ---------------- */
let M, escenario = 'base', vel = 5, pausa = false, tabActiva = 'planta', subU6 = 'terminal', maqSel = -1;
const R6 = { terminal: null, noterminal: null, escenarios: null, propio: null, validacion: null };
/* Fase I: «Datos cargados» por variable (remuestreo empírico) · semilla del generador · réplica que se ve en vivo */
const DATOS = {}; let usarDatos = false, semillaUsuario = PEB.SEMILLA_BASE, replicaViva = 0, turnoMax = 480, finTurnoHecho = false;
function extraGlobal(forzar) {   // forzar: 'teorica' | 'cargados' | undefined (según el interruptor)
  const x = {}; if (semillaUsuario !== PEB.SEMILLA_BASE) x.semilla = semillaUsuario;
  const conDatos = forzar ? forzar === 'cargados' : usarDatos, ks = Object.keys(DATOS);
  if (conDatos && ks.length) x.empiricos = Object.fromEntries(ks.map((k) => [k, DATOS[k].valores]));
  return x;
}
const conExtra = (par, forzar) => Object.assign({}, par, extraGlobal(forzar));
function nuevoModelo() {
  M = new PEB.Modelo({ replica: replicaViva, registrar: true, horizonte: 1e12, parametros: conExtra(escenario === 'propio' ? paramsPropios() : PEB.parametrosEscenario(escenario)) });
  finTurnoHecho = false; if (window.PROY) PROY.alReiniciar();
  Escena.reiniciarVisual && Escena.reiniciarVisual();
}

/* ---------------- gráficos en canvas ---------------- */
function lienzo(cv, alto) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 420; cv.width = w * dpr; cv.height = alto * dpr; cv.style.height = alto + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, alto); return { g, w, h: alto };
}
function marcas(lo, hi, n = 5) {
  const bruto = (hi - lo) / n || 1, pot = Math.pow(10, Math.floor(Math.log10(bruto))), paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((m) => m >= bruto);
  const a = Math.floor(lo / paso) * paso, b = Math.ceil(hi / paso) * paso, out = []; for (let v = a; v <= b + paso * 1e-9; v += paso) out.push(+v.toFixed(10)); return out;
}
function ejes(c, x0, x1, y0, y1, o = {}) {
  const { g, w, h } = c, L = o.izq || 52, R = 12, Tm = o.arriba || 22, B = 30;
  const yt = marcas(y0, y1, o.ny || 5); y0 = yt[0]; y1 = yt[yt.length - 1];
  const X = (x) => L + (x - x0) / (x1 - x0 || 1) * (w - L - R), Y = (y) => h - B - (y - y0) / (y1 - y0 || 1) * (h - B - Tm);
  g.font = '10.5px Segoe UI, sans-serif'; g.fillStyle = COL.suave; g.strokeStyle = COL.grid; g.lineWidth = 1;
  for (const v of yt) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - R, Y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(o.fy ? o.fy(v) : fmt(v, Math.abs(v) < 10 && v % 1 ? 2 : 0), L - 5, Y(v) + 3.5); }
  const xt = o.xt || marcas(x0, x1, o.nx || 8); g.textAlign = 'center';
  for (const v of xt) if (v >= x0 && v <= x1) g.fillText(o.fx ? o.fx(v) : fmt(v), X(v), h - B + 14);
  if (o.xlab) { g.fillText(o.xlab, (L + w - R) / 2, h - 3); }
  if (o.titulo) { g.textAlign = 'left'; g.fillStyle = COL.tinta; g.font = '600 11.5px Segoe UI, sans-serif'; g.fillText(o.titulo, L, 14); }
  return { X, Y, L, R, Tm, B, y0, y1 };
}
function linea(g, xs, ys, X, Y, color, ancho = 1.5, dash) {
  g.strokeStyle = color; g.lineWidth = ancho; g.setLineDash(dash || []); g.beginPath();
  xs.forEach((x, k) => (k ? g.lineTo(X(x), Y(ys[k])) : g.moveTo(X(x), Y(ys[k])))); g.stroke(); g.setLineDash([]);
}
function leyenda(c, items, y) {
  const { g, w } = c; let x = 56; g.font = '10.5px Segoe UI, sans-serif'; g.textAlign = 'left';
  for (const [t, col, dash] of items) { g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash(dash || []); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y); g.stroke(); g.setLineDash([]); g.fillStyle = COL.suave; g.fillText(t, x + 20, y + 3.5); x += 26 + g.measureText(t).width; if (x > w - 60) { x = 56; y += 14; } }
}
function histograma(cv, datos, o) {
  const c = lienzo(cv, 190), n = datos.length;
  let lo = o.lo ?? Math.min(...datos), hi = o.hi ?? Math.max(...datos);
  if (o.discreta) {
    const vals = [...new Set(datos)].sort((a, b) => a - b), cnt = vals.map((v) => datos.filter((d) => d === v).length / n);
    const pm = o.pmf ? vals.map(o.pmf) : [], ymax = Math.max(...cnt, ...pm) * 1.15;
    const A = ejes(c, -0.5, vals.length - 0.5, 0, ymax, { xt: vals.map((_, k) => k), fx: (k) => String(vals[k]), fy: (v) => v.toFixed(2), titulo: o.titulo, xlab: o.xlab });
    vals.forEach((v, k) => { c.g.fillStyle = COL.azul + 'cc'; const x = A.X(k - 0.3), x2 = A.X(k + 0.3); c.g.fillRect(x, A.Y(cnt[k]), x2 - x, A.Y(0) - A.Y(cnt[k])); if (o.pmf) { c.g.fillStyle = COL.naranja; c.g.beginPath(); c.g.arc(A.X(k), A.Y(pm[k]), 3.5, 0, 7); c.g.fill(); } });
    leyenda(c, [['Frecuencia relativa generada', COL.azul], ['Probabilidad teórica', COL.naranja]], 30); return;
  }
  const nb = o.nb || 30, bw = (hi - lo) / nb, ct = new Array(nb).fill(0);
  for (const v of datos) { const k = Math.floor((v - lo) / bw); if (k >= 0 && k < nb) ct[k]++; }
  const dens = ct.map((x) => x / (n * bw)); let pdfMax = 0; const xs = [], ys = [];
  if (o.pdf) for (let k = 0; k <= 120; k++) { const x = lo + (hi - lo) * k / 120; xs.push(x); const y = o.pdf(x); ys.push(y); if (isFinite(y)) pdfMax = Math.max(pdfMax, y); }
  const A = ejes(c, lo, hi, 0, Math.max(...dens, pdfMax) * 1.12, { titulo: o.titulo, xlab: o.xlab, fy: (v) => (v < 0.01 ? v.toExponential(0) : v.toFixed(v < 1 ? 2 : 1)) });
  c.g.fillStyle = COL.azul + 'b0'; dens.forEach((d, k) => { const x = A.X(lo + k * bw), x2 = A.X(lo + (k + 1) * bw); c.g.fillRect(x + 0.5, A.Y(d), x2 - x - 1, A.Y(0) - A.Y(d)); });
  if (o.pdf) linea(c.g, xs, ys.map((y) => Math.min(y, A.y1)), A.X, A.Y, COL.naranja, 2.2);
  leyenda(c, [['Histograma de valores generados', COL.azul], ['Densidad teórica', COL.naranja]], 30);
}

/* ---------------- HUD ---------------- */
function horaTurno(t) { const m = 360 + t, d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = Math.floor(m % 60); return (d ? `Día ${d + 1} · ` : '') + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
function kpisVivos() {
  const t = Math.max(M.t, 1e-9), ll = M.m[3], te = ll.tEstado.slice(); te[ll.estado] += M.t - ll.desde;
  const disp = 1 - te[3] / t, oper = t - te[3], rend = oper > 0 ? ll.procesadas * ll.s / oper : 0, cal = M.botellasLlenadas ? 1 - M.rechFBI / M.botellasLlenadas : 1;
  const esp = M.esperas, wq = esp.length ? esp.reduce((a, b) => a + b, 0) / esp.length : 0;
  return { disp, rend: Math.min(1, rend), cal, oee: disp * Math.min(1, rend) * cal, wq };
}
function hud() {
  const k = kpisVivos(), pal = Math.floor(M.stock / M.p.cajasPorPallet);
  $('#hud').innerHTML = `
  <div class="k reloj"><small>Reloj simulado (turno desde 06:00)</small><b>${horaTurno(M.t)}</b></div>
  <div class="k"><small>Lotes (pallets) · cajas · hL</small><b>${fmt(M.palletsFormados)} · ${fmt(M.cajasProd)} · ${fmt(M.mlOK / 1e5, 0)}</b></div>
  <div class="k oee"><small>OEE llenadora (A × R × C)</small><b>${fmt(100 * k.oee, 1)} %</b></div>
  <div class="k"><small>Camiones en cola · espera media</small><b>${M.cola.length} · ${fmt(k.wq, 1)} min</b></div>
  <div id="motor">Motor SED · reloj <b>t = ${fmt(M.t, 2)} min</b> · eventos procesados <b>${fmt(M.eventos)}</b> · lista de eventos futuros <b>${M.fel.size}</b> pendientes · almacén <b>${pal}</b> pallets · réplica <b>${replicaViva + 1}</b>${turnoMax > 0 ? ` · turno <b>${fmt(turnoMax)} min</b>` : ''}${usarDatos && Object.keys(DATOS).length ? ' · <b style="color:var(--mint)">datos cargados</b>' : ''} · escenario <b>${nombreEscenario()}</b>${pausa ? ' · <b style="color:var(--gold)">EN PAUSA</b>' : ''}</div>`;
}

/* ---------------- panel ---------------- */
const TABS = [['planta', 'Planta en vivo'], ['u1', 'U1 Modelo'], ['numeros', 'U2·U3 Números'], ['variables', 'U4·U5 Variables'], ['u6', 'U6 Análisis']];
function abrirPanel(tab) { $('#panel').classList.add('open'); document.body.classList.add('con-panel'); $('#abrirPanel').style.display = 'none'; if (tab) mostrarTab(tab); }
function cerrarPanel() { $('#panel').classList.remove('open'); document.body.classList.remove('con-panel'); $('#abrirPanel').style.display = ''; }
function mostrarTab(t) { tabActiva = t; $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); RENDER[t](); }

/* ---- Planta en vivo ---- */
function barraEstados(p) { return `<div class="barra" data-pct="${['Procesando', 'Sin cajas', 'Bloqueada', 'En falla'].map((n, k) => n + ' ' + fmt(100 * p[k], 1) + ' %').join(' · ')}">${p.map((x, k) => `<i style="width:${100 * x}%;background:${ESTADO_COL[k]}"></i>`).join('')}</div>`; }
function pctEstados(mq) { const te = mq.tEstado.slice(); te[mq.estado] += M.t - mq.desde; const s = te.reduce((a, b) => a + b, 0) || 1; return te.map((x) => x / s); }
const RENDER = {
  planta() {
    const k = kpisVivos();
    const filas = M.m.map((mq, i) => `<tr data-i="${i}" style="cursor:pointer${i === maqSel ? ';background:#22405e' : ''}"><td>${i + 1}. ${mq.def.nombre}</td><td style="color:${ESTADO_COL[mq.estado]};white-space:nowrap">${['Procesando', 'Sin cajas', 'Bloqueada', 'En falla'][mq.estado]}</td><td class="r">${fmt(mq.procesadas)}</td><td class="r">${mq.fallas}</td><td>${barraEstados(pctEstados(mq))}</td></tr>`).join('');
    const bufs = M.b.slice(0, 8).map((b, i) => `<tr><td>${M.m[i].def.nombre} → ${M.m[i + 1].def.nombre}</td><td class="r">${b.n}/${b.cap}</td><td><div class="barra"><i style="width:${100 * b.n / b.cap}%;background:${COL.oro}"></i></div></td></tr>`).join('');
    let ficha = '';
    if (maqSel >= 0) { const d = PEB.ESTACIONES[maqSel], f = d.falla, r = d.rep, mq = M.m[maqSel];
      const fd = f[0] === 'exp' ? `Exponencial, media ${f[1]} min` : `Weibull, k = ${M.p.llenadoraK}, η = ${M.p.llenadoraEta} min (C4)`;
      const rd = r[0] === 'exp' ? `Exponencial, media ${r[1]} min` : r[0] === 'logn' ? `Lognormal, media ${r[1]} min, desv. ${r[2]} min` : `Log-logística, α = ${M.p.reparacion[0]}, β = ${M.p.reparacion[1]} min (C3)`;
      ficha = `<div class="caja"><h4>${maqSel + 1}. ${d.nombre}</h4><table class="t"><tr><td>Velocidad nominal</td><td class="r">${fmt(1 / d.s)} cajas/min</td></tr><tr><td>Tiempo de tránsito dentro de la máquina</td><td class="r">${fmt(d.T, 1)} min</td></tr><tr><td>Capacidad interna</td><td class="r">${mq.K} cajas</td></tr><tr><td>Tiempo entre fallas</td><td class="r">${fd}</td></tr><tr><td>Tiempo de reparación</td><td class="r">${rd}</td></tr><tr><td>Cajas dentro ahora</td><td class="r">${mq.dentro.length - mq.cabeza}</td></tr><tr><td>Fallas en la corrida · min en falla</td><td class="r">${mq.fallas} · ${fmt(mq.tFalla + (mq.arriba ? 0 : M.t - mq.inicioFalla), 1)}</td></tr></table></div>`; }
    $('#pcuerpo').innerHTML = `<h3>Indicadores de la corrida en vivo</h3>
      <table class="t"><tr><td>Reloj</td><td class="r">${horaTurno(M.t)} (t = ${fmt(M.t, 1)} min)</td></tr>
      <tr><td>Cajas producidas · botellas conformes</td><td class="r">${fmt(M.cajasProd)} · ${fmt(M.botellasOK)}</td></tr>
      <tr><td>Volumen conforme (suma de los mL de cada botella)</td><td class="r">${fmt(M.mlOK / 1e5, 2)} hL</td></tr>
      <tr><td>OEE llenadora = disponibilidad × rendimiento × calidad</td><td class="r">${fmt(100 * k.disp, 1)} % × ${fmt(100 * k.rend, 1)} % × ${fmt(100 * k.cal, 2)} % = <b>${fmt(100 * k.oee, 1)} %</b></td></tr>
      <tr><td>Botellas rechazadas EBI (D2) · FBI (C5)</td><td class="r">${fmt(M.rechEBI)} · ${fmt(M.rechFBI)}</td></tr>
      <tr><td>Camiones atendidos · en cola · cargando</td><td class="r">${M.atendidos} · ${M.cola.length} · ${M.p.andenes - M.andenesLibres}</td></tr>
      <tr><td>Espera media en el patio (Wq)</td><td class="r">${fmt(k.wq, 2)} min</td></tr>
      <tr><td>Almacén de producto terminado</td><td class="r">${fmt(M.stock)} cajas (${Math.floor(M.stock / M.p.cajasPorPallet)} pallets)</td></tr></table>
      <h3>Tendencia del turno</h3><canvas class="graf" id="gVivoP"></canvas><canvas class="graf" id="gVivoC"></canvas>
      <h3>Estado de cada máquina</h3><p class="n">Haz clic en una fila o en una máquina del 3D para ver sus parámetros. La barra muestra el % del tiempo en cada estado.</p>
      <table class="t"><tr><th>Estación</th><th>Estado</th><th class="r">Cajas</th><th class="r">Fallas</th><th>Tiempo por estado</th></tr>${filas}</table>${ficha}
      <h3>Cintas de acumulación (buffers)</h3><table class="t">${bufs}</table>`;
    $$('#pcuerpo tr[data-i]').forEach((tr) => (tr.onclick = () => { maqSel = +tr.dataset.i; RENDER.planta(); }));
    if (window.EXTRAS) EXTRAS.pintarPanel();
  },
  u1() {
    const cajasEnSistema = M.b.reduce((a, b) => a + b.n, 0) + M.m.reduce((a, m) => a + m.dentro.length - m.cabeza, 0);
    const ult = (M.b[7].cajas[M.b[7].cajas.length - 1]) || null;
    const prox = M.fel.h.slice().sort((a, b) => a.t - b.t || a.s - b.s).slice(0, 6).map((e) => `<tr><td>${fmt(e.t, 2)}</td><td>${PEB.NOMBRE_EV[e.tipo]}</td><td>${[1, 2, 3, 4].includes(e.tipo) ? M.m[e.a].def.nombre : e.tipo === 6 ? 'Camión #' + e.a : ''}</td></tr>`).join('');
    const bit = M.bitacora.slice(-14).reverse().map((b) => `<div class="${b.tipo}"><time>${horaTurno(b.t)}</time>${b.texto}</div>`).join('') || '<div>Aún no hay fallas registradas.</div>';
    $('#pcuerpo').innerHTML = `<h3>Elementos del sistema (en vivo)</h3>
    <table class="t">
    <tr><td><b>Entidades</b></td><td>Cajas de 12 botellas de 620 mL, pallets de ${M.p.cajasPorPallet} cajas y camiones. En el sistema ahora: <b>${fmt(cajasEnSistema)}</b> cajas, <b>${M.camiones.filter((c) => c.estado !== 'sale').length}</b> camiones.</td></tr>
    <tr><td><b>Atributos</b></td><td>${ult ? `Última caja que salió del inspector de llenado: #${ult.id}, ingresó a las ${horaTurno(ult.t0)}, <b>${ult.bot}</b> botellas conformes, <b>${fmt(ult.ml, 1)}</b> mL en total.` : 'Botellas conformes, mL de cada botella, hora de ingreso.'}</td></tr>
    <tr><td><b>Localizaciones</b></td><td>9 máquinas, 8 cintas de acumulación, zona de pallets, almacén, patio y 12 andenes.</td></tr>
    <tr><td><b>Recursos</b></td><td>Montacargas internos libres <b>${M.montInt.libres}/${M.p.montacargasInternos}</b> · montacargas de despacho libres <b>${M.montDesLibres}/${M.p.montacargasDespacho}</b> · andenes libres <b>${M.andenesLibres}/${M.p.andenes}</b>.</td></tr>
    <tr><td><b>Estado del sistema</b></td><td>Máquinas: ${M.m.map((m) => `<span style="color:${ESTADO_COL[m.estado]}">●</span>`).join(' ')} · cajas en cintas: ${M.b.slice(0, 8).map((b) => b.n).join(' / ')} · cola de camiones: ${M.cola.length}.</td></tr>
    <tr><td><b>Reloj</b></td><td>t = <b>${fmt(M.t, 3)}</b> min. Avance al próximo evento: el reloj salta de un evento al siguiente.</td></tr>
    <tr><td><b>Eventos</b></td><td>${fmt(M.eventos)} procesados; ${M.fel.size} programados en la lista de eventos futuros.</td></tr></table>
    <h4>Próximos eventos de la lista (FEL)</h4><table class="t"><tr><th>t (min)</th><th>Evento</th><th>Dónde</th></tr>${prox}</table>
    <h4>Bitácora de fallas y reparaciones</h4><div class="log">${bit}</div>
    <h3>Los 10 pasos del estudio de simulación</h3><ol class="pasos">
    <li><b>Definición del sistema:</b> línea de embotellado y despacho; frontera: de los BBT y la despaletizadora al camión cargado.</li>
    <li><b>Modelo base:</b> estaciones en serie con cintas de acumulación, en forma de U.</li>
    <li><b>Recolección y análisis de datos:</b> variables C1–C5, D2 y D8 de la Unidad 4, con sus pruebas de bondad de ajuste.</li>
    <li><b>Modelo preliminar:</b> el modelo base más las distribuciones, generadas con los métodos de la Unidad 5 y el generador BBS (U2–U3).</li>
    <li><b>Verificación:</b> conservación de cajas, contadores coherentes y estados de máquina visibles en el 3D.</li>
    <li><b>Validación:</b> la producción simulada debería compararse con la histórica de la PEB (pendiente: los datos son supuestos).</li>
    <li><b>Modelo final:</b> esta simulación.</li>
    <li><b>Escenarios:</b> A actual, B mantenimiento preventivo, C un montacargas más, D demanda alta, E llenadora más rápida (55 cajas/min); B y E se comparan también por costo.</li>
    <li><b>Análisis:</b> réplicas, intervalos de confianza, longitud de réplica y comparación con números aleatorios comunes (U6).</li>
    <li><b>Documentación:</b> exportación a Excel, notebook de análisis y guion de la exposición.</li></ol>`;
  },
  numeros() { renderNumeros(); },
  variables() { renderVariables(); },
  u6() { renderU6(); },
};
const VIVOS = { planta: 1, u1: 1 };

/* ---- U2·U3 ---- */
let semillaPrueba = 1886, nPrueba = 200;
function renderNumeros() {
  const g = new PEB.BBS(semillaPrueba), r = [], X = [];
  for (let i = 0; i < nPrueba; i++) { r.push(g.r()); X.push(g.x); }
  const pr = PEB.pruebasU3(r);
  const okTodas = pr.every((p) => p.ok);
  $('#pcuerpo').innerHTML = `<h3>Generador Blum, Blum y Shub (U2)</h3>
  <div class="formula">X<sub>i+1</sub> = X<sub>i</sub><sup>2</sup> mod m &nbsp;&nbsp; r<sub>i</sub> = X<sub>i</sub> / (m − 1)<br><small>m = p · q = ${fmt(PEB.BBS_P)} × ${fmt(PEB.BBS_Q)} = ${fmt(PEB.BBS_M)} · p mod 4 = ${PEB.BBS_P % 4} · q mod 4 = ${PEB.BBS_Q % 4} (Blum: ambas = 3) · se descartan los primeros ${PEB.DESCARTE} valores</small></div>
  <div class="fila"><label>Semilla X₀ <input type="number" id="nsem" value="${semillaPrueba}" min="2"></label><label>n <input type="number" id="nn" value="${nPrueba}" min="40" max="5000" step="10"></label><button class="prim" id="nprobar">Generar y probar</button></div>
  <p class="n">La simulación usa una corriente por fuente aleatoria y por réplica: semilla = 1886 + 7919·fuente + 104 729·réplica. La semilla de la U3 es X₀ = 1886, el año de fundación de la PEB.</p>
  <table class="t"><tr><th>i</th><th class="r">X<sub>i</sub></th><th class="r">r<sub>i</sub></th><th>i</th><th class="r">X<sub>i</sub></th><th class="r">r<sub>i</sub></th></tr>
  ${Array.from({ length: 8 }, (_, k) => `<tr><td>${k + 1}</td><td class="r">${fmt(X[k])}</td><td class="r">${r[k].toFixed(5)}</td><td>${k + 9}</td><td class="r">${fmt(X[k + 8])}</td><td class="r">${r[k + 8].toFixed(5)}</td></tr>`).join('')}</table>
  <h3>Pruebas estadísticas (U3, α = 0.05)</h3>
  <table class="t"><tr><th>Prueba</th><th>Estadístico</th><th>Aceptación</th><th>Resultado</th></tr>
  ${pr.map((p) => `<tr><td>${p.prueba}</td><td>${p.texto}</td><td>${p.prueba.startsWith('Indep') ? '|Z₀| ≤ ' + p.lim[1].toFixed(3) : p.prueba.startsWith('Unif') ? '< ' + p.lim[1].toFixed(4) : '[' + p.lim[0].toFixed(5) + ', ' + p.lim[1].toFixed(5) + ']'}</td><td class="${p.ok ? 'ok' : 'no'}">${p.ok ? 'No se rechaza H₀' : 'Se rechaza H₀'}</td></tr>`).join('')}</table>
  <div class="${okTodas ? 'conclusion' : 'caja'}">${okTodas ? `Con n = ${nPrueba} números, el generador pasa las seis pruebas: los r<sub>i</sub> se comportan como uniformes e independientes y se pueden usar en la simulación.` : 'Alguna prueba rechaza H₀ con esta muestra. Con α = 0.05 se espera que esto ocurra en 1 de cada 20 muestras; se revisa la semilla o se amplía n.'}</div>
  <canvas class="graf" id="gU"></canvas><canvas class="graf" id="gS"></canvas>`;
  const chi = pr[2];
  histograma($('#gU'), r, { lo: 0, hi: 1, nb: chi.O.length, pdf: (x) => 1, titulo: 'Distribución de los r_i frente a la uniforme (0, 1)', xlab: 'r_i' });
  const c = lienzo($('#gS'), 220), A = ejes(c, 0, 1, 0, 1, { titulo: 'Independencia: pares (r_i, r_i+1)', xlab: 'r_i', fy: (v) => v.toFixed(1), fx: (v) => v.toFixed(1) });
  c.g.fillStyle = COL.menta + 'aa'; for (let i = 0; i < r.length - 1; i++) { c.g.beginPath(); c.g.arc(A.X(r[i]), A.Y(r[i + 1]), 2, 0, 7); c.g.fill(); }
  $('#nprobar').onclick = () => { semillaPrueba = Math.max(2, parseInt($('#nsem').value) || 1886); nPrueba = Math.max(40, Math.min(5000, parseInt($('#nn').value) || 200)); renderNumeros(); };
}

/* ---- U4·U5 ---- */
const P = PEB.PARAMETROS_BASE;
const lgam = (k) => { let f = 1; for (let i = 2; i < k; i++) f *= i; return f; };
const VARIABLES = [
  { id: 'C1', nombre: 'Tiempo entre llegadas de camiones', dist: `Exponencial, θ = ${P.llegadaCamion} min`, prueba: 'Chi-cuadrada: χ² = 0.8321 < 9.4877', metodo: 'Transformada inversa', formula: 'F(x) = 1 − e<sup>−x/θ</sup> = r &nbsp;⇒&nbsp; x = −θ · ln(1 − r)', uso: 'Llegada de cada camión al patio.', gen: (g) => PEB.Gen.exponencial(g, P.llegadaCamion), pdf: (x) => x < 0 ? 0 : Math.exp(-x / P.llegadaCamion) / P.llegadaCamion, lo: 0, hi: 9, xlab: 'minutos' },
  { id: 'D1', nombre: 'Camiones que llegan por hora', dist: 'Poisson, λ = 60/θ = 37.5', prueba: 'Consecuencia de C1 (proceso de Poisson)', metodo: 'Se obtiene contando las llegadas de C1 en cada hora', formula: 'P(x) = λ<sup>x</sup> e<sup>−λ</sup> / x! &nbsp;·&nbsp; E[X] = V[X] = λ', uso: 'Verificación: el conteo horario de la simulación debe ser Poisson.', especial: 'poisson', xlab: 'camiones por hora' },
  { id: 'C2', nombre: 'Tiempo de carga de un camión', dist: `Normal, μ = ${P.carga[0]}, σ = ${P.carga[1]} min`, prueba: 'Anderson-Darling: A² = 0.4115 < 0.7510', metodo: 'Box-Muller', formula: 'z = √(−2 ln r<sub>1</sub>) · cos(2π r<sub>2</sub>) &nbsp;⇒&nbsp; x = μ + σ z', uso: 'Duración de la carga en el andén (con un montacargas).', gen: (g) => PEB.Gen.normal(g, P.carga[0], P.carga[1]), pdf: (x) => Math.exp(-0.5 * ((x - P.carga[0]) / P.carga[1]) ** 2) / (P.carga[1] * 2.5066283), lo: 8, hi: 16, xlab: 'minutos' },
  { id: 'C3', nombre: 'Tiempo de reparación de la llenadora', dist: `Log-logística, α = ${P.reparacion[0]}, β = ${P.reparacion[1]} min`, prueba: 'Kolmogorov-Smirnov: D = 0.0353 < 0.1360', metodo: 'Transformada inversa', formula: 'F(x) = 1 / [1 + (x/β)<sup>−α</sup>] = r &nbsp;⇒&nbsp; x = β · (r / (1 − r))<sup>1/α</sup>', uso: 'Duración de cada parada de la llenadora.', gen: (g) => PEB.Gen.loglogistica(g, P.reparacion[0], P.reparacion[1]), pdf: (x) => { const a = P.reparacion[0], b = P.reparacion[1]; if (x <= 0) return 0; const u = Math.pow(x / b, a); return (a / b) * Math.pow(x / b, a - 1) / ((1 + u) ** 2); }, lo: 0, hi: 45, xlab: 'minutos' },
  { id: 'C4', nombre: 'Tiempo entre fallas de la llenadora', dist: `Weibull, k = ${P.llenadoraK} (desgaste), η = ${P.llenadoraEta} min`, prueba: 'Forma k > 1 de la U4; escala supuesta para paradas de la máquina', metodo: 'Transformada inversa', formula: 'F(x) = 1 − e<sup>−(x/η)<sup>k</sup></sup> = r &nbsp;⇒&nbsp; x = η · (−ln(1 − r))<sup>1/k</sup>', uso: 'Momento de la próxima falla de la llenadora.', gen: (g) => PEB.Gen.weibull(g, P.llenadoraK, P.llenadoraEta), pdf: (x) => { const k = P.llenadoraK, e = P.llenadoraEta; return x <= 0 ? 0 : (k / e) * Math.pow(x / e, k - 1) * Math.exp(-Math.pow(x / e, k)); }, lo: 0, hi: 450, xlab: 'minutos' },
  { id: 'C5', nombre: 'Contenido neto por botella', dist: `Normal, μ = ${P.contenido[0]} mL, σ = ${P.contenido[1]} mL`, prueba: 'Especificación 617–627 mL', metodo: 'Box-Muller', formula: 'x = μ + σ · √(−2 ln r<sub>1</sub>) · cos(2π r<sub>2</sub>) &nbsp;(y el seno para la botella siguiente)', uso: 'mL de cada botella; fuera de 617–627 mL se rechaza en el FBI.', gen: (g) => PEB.Gen.normal(g, P.contenido[0], P.contenido[1]), pdf: (x) => Math.exp(-0.5 * ((x - P.contenido[0]) / P.contenido[1]) ** 2) / (P.contenido[1] * 2.5066283), lo: 614, hi: 630, xlab: 'mL' },
  { id: 'D2', nombre: 'Inspección de una botella vacía', dist: `Bernoulli, p = ${P.pEBI}`, prueba: 'Toda variable 0–1 es Bernoulli; se verifica p estable', metodo: 'Comparación directa', formula: 'x = 1 si r < p; x = 0 en otro caso', uso: 'Rechazo de botellas en el EBI (se cuentan por caja de 12).', gen: (g) => { let s = 0; for (let k = 0; k < 12; k++) s += PEB.Gen.bernoulli(g, P.pEBI); return s; }, discreta: true, pmf: (x) => { let c = 1; for (let i = 0; i < x; i++) c = c * (12 - i) / (i + 1); return c * P.pEBI ** x * (1 - P.pEBI) ** (12 - x); }, xlab: 'botellas rechazadas por caja (Binomial 12, p)' },
  { id: 'D8', nombre: 'Tamaño del pedido de un distribuidor', dist: 'Empírica: ' + P.pedido.map(([x, p]) => `${x} (${p})`).join(', ') + ' cajas', prueba: 'Tabla de frecuencias relativas: Σ P(x) = 1', metodo: 'Transformada inversa discreta', formula: 'x = menor valor con F(x) > r, sobre la acumulada empírica', uso: 'Cajas que se lleva cada camión.', gen: (g) => PEB.Gen.empirica(g, P.pedido), discreta: true, pmf: (x) => (P.pedido.find((p) => p[0] === x) || [0, 0])[1], xlab: 'cajas por pedido' },
  { id: 'Erl', nombre: 'Viaje del montacargas interno', dist: `Erlang, k = ${P.viajeInterno[0]}, media ${P.viajeInterno[1]} min`, prueba: 'Supuesto didáctico', metodo: 'Convolución', formula: 'x = Σ<sub>j=1..k</sub> −(θ/k) ln(1 − r<sub>j</sub>)', uso: 'Viaje de la paletizadora al almacén.', gen: (g) => PEB.Gen.erlang(g, P.viajeInterno[0], P.viajeInterno[1]), pdf: (x) => { const k = P.viajeInterno[0], l = k / P.viajeInterno[1]; return x <= 0 ? 0 : Math.pow(l, k) * Math.pow(x, k - 1) * Math.exp(-l * x) / lgam(k); }, lo: 0, hi: 8, xlab: 'minutos' },
  { id: 'Logn', nombre: 'Reparación de otras máquinas', dist: 'Lognormal (p. ej. lavadora: media 15, desv. 6 min)', prueba: 'Supuesto didáctico', metodo: 'Box-Muller y exponencial', formula: 'σ² = ln(1 + (s/m)²), μ = ln m − σ²/2 &nbsp;⇒&nbsp; x = e<sup>μ + σz</sup>', uso: 'Reparaciones de la lavadora, el pasteurizador y la etiquetadora.', gen: (g) => PEB.Gen.lognormal(g, 15, 6), pdf: (x) => { const s2 = Math.log(1 + (6 / 15) ** 2), mu = Math.log(15) - s2 / 2, s = Math.sqrt(s2); return x <= 0 ? 0 : Math.exp(-0.5 * ((Math.log(x) - mu) / s) ** 2) / (x * s * 2.5066283); }, lo: 0, hi: 45, xlab: 'minutos' },
];
let varSel = 'C4';
function renderVariables() {
  const v = VARIABLES.find((x) => x.id === varSel);
  $('#pcuerpo').innerHTML = `<h3>Variables aleatorias de la PEB (U4) y su generación (U5)</h3>
  <table class="t"><tr><th>Var.</th><th>Qué representa</th><th>Distribución</th><th>Método (U5)</th></tr>
  ${VARIABLES.map((x) => `<tr data-v="${x.id}" style="cursor:pointer${x.id === varSel ? ';background:#22405e' : ''}"><td><b>${x.id}</b></td><td>${x.nombre}</td><td>${x.dist}</td><td>${x.metodo}</td></tr>`).join('')}</table>
  <div class="caja"><h4>${v.id} · ${v.nombre}</h4><p class="n">${v.dist} · Validación en la U4: ${v.prueba}<br>Uso en el modelo: ${v.uso}</p>
  <div class="formula">${v.formula}</div><div id="vpaso"></div></div>
  <canvas class="graf" id="gV"></canvas><p class="n">Se generan 4 000 valores con una corriente BBS propia (semilla 1886) y se comparan con la distribución teórica.</p>`;
  $$('#pcuerpo tr[data-v]').forEach((tr) => (tr.onclick = () => { varSel = tr.dataset.v; renderVariables(); }));
  if (window.PROY) PROY.seccionDatos();
  const g = new PEB.BBS(1886);
  if (v.especial === 'poisson') {
    const m = new PEB.Modelo({ replica: 3, horizonte: 60 * 300 }); const lleg = []; let ult = 0;
    m.correr(); const cnt = new Array(300).fill(0); // contar llegadas por hora con el generador de C1
    const g2 = new PEB.BBS(PEB.semillaCorriente(3, PEB.FUENTE.camion)); let t = 0; while (true) { t += PEB.Gen.exponencial(g2, P.llegadaCamion); const h = Math.floor(t / 60); if (h >= 300) break; cnt[h]++; }
    const lam = 60 / P.llegadaCamion, pois = (x) => Math.exp(-lam + x * Math.log(lam) - lnFact(x));
    $('#vpaso').innerHTML = `<p class="n">Se simularon 300 horas de llegadas con C1. Media del conteo = <b>${fmt(PEB.media(cnt), 2)}</b>, varianza = <b>${fmt(PEB.desv(cnt) ** 2, 2)}</b> (en una Poisson son iguales; índice de dispersión ≈ ${fmt(PEB.desv(cnt) ** 2 / PEB.media(cnt), 2)}).</p>`;
    histograma($('#gV'), cnt, { lo: 15, hi: 60, nb: 45, pdf: pois, titulo: 'D1: llegadas por hora (generadas) frente a Poisson(37.5)', xlab: v.xlab });
    return;
  }
  const filas = []; const g3 = new PEB.BBS(1886);
  const datos = []; for (let k = 0; k < 4000; k++) datos.push(v.gen(g));
  for (let k = 0; k < 4; k++) { const antes = g3.n, x = v.gen(g3); filas.push(`<tr><td>${k + 1}</td><td class="r">${g3.n - antes}</td><td class="r">${(g3.x / (PEB.BBS_M - 1)).toFixed(5)}</td><td class="r">${typeof x === 'number' ? fmt(x, 3) : x}</td></tr>`); }
  $('#vpaso').innerHTML = `<table class="t"><tr><th>Valor</th><th class="r">r usados</th><th class="r">último r</th><th class="r">x generado</th></tr>${filas.join('')}</table>
  <p class="n">Media generada = <b>${fmt(PEB.media(datos), 3)}</b> · desviación = <b>${fmt(PEB.desv(datos), 3)}</b></p>`;
  histograma($('#gV'), datos, { lo: v.lo, hi: v.hi, nb: 36, pdf: v.pdf, pmf: v.pmf, discreta: v.discreta, titulo: `${v.id}: valores generados frente a la distribución teórica`, xlab: v.xlab });
}
function lnFact(x) { let s = 0; for (let i = 2; i <= x; i++) s += Math.log(i); return s; }

/* ---- U6 ---- */
const KPI = { lotes: ['Lotes producidos (pallets de 80 cajas)', 'lotes', 1], hl: ['Producción del turno', 'hL', 1], cajas: ['Cajas producidas', 'cajas', 0], oee: ['OEE de la llenadora', '%', 1, 100],
  rhoLlen: ['Utilización ρ de la llenadora', '%', 1], wqLlenadora: ['Espera Wq en la cola de la llenadora', 'min', 2], lqLlenadora: ['Cola Lq de la llenadora', 'cajas', 1],
  esperaCamion: ['Espera media de camiones', 'min', 2], stockFinal: ['Almacén al final del turno', 'cajas', 0] };
let cfg6 = { esc: 'base', r: 15, conf: 0.95, kpi: 'lotes', horas: 72, cal: 2, piloto: 10, e: 150, esc2: 'base', ePct: 4 };
const esperar = () => new Promise((r) => setTimeout(r, 0));
async function correrTerminal() {
  const res = [], pb = $('#prog i');
  for (let j = 0; j < cfg6.r; j++) { res.push(new PEB.Modelo({ replica: j, parametros: conExtra(PEB.parametrosEscenario(cfg6.esc)) }).correr()); if (pb) pb.style.width = (100 * (j + 1) / cfg6.r) + '%'; await esperar(); }
  R6.terminal = { esc: cfg6.esc, r: cfg6.r, conf: cfg6.conf, res, datos: !!extraGlobal().empiricos, semilla: semillaUsuario };
}
async function correrNoTerminal() {
  await esperar();
  const serie = PEB.corridaLarga(cfg6.horas, conExtra(PEB.parametrosEscenario(cfg6.esc2)), 0);
  R6.noterminal = { esc: cfg6.esc2, horas: cfg6.horas, serie };
}
async function correrEscenarios() {
  const out = {}, claves = Object.keys(PEB.ESCENARIOS), pb = $('#prog i'); let k = 0;
  for (const c of claves) { out[c] = []; for (let j = 0; j < cfg6.r; j++) { out[c].push(new PEB.Modelo({ replica: j, parametros: conExtra(PEB.parametrosEscenario(c)) }).correr()); k++; if (pb) pb.style.width = (100 * k / (cfg6.r * claves.length)) + '%'; await esperar(); } }
  R6.escenarios = { r: cfg6.r, conf: cfg6.conf, res: out };
}
function valorKpi(x, k) { return k === 'oee' ? 100 * x.oee : k === 'rhoLlen' ? 100 * x.maquinas[3].rho : x[k]; }
function nombreEscenario() { return escenario === 'propio' ? 'E · Tu escenario' : PEB.ESCENARIOS[escenario].nombre; }
/* ---- U6 · escenario propio: el usuario mueve las palancas y se compara con A (números aleatorios comunes) ---- */
const PALANCAS = [
  ['llenadoraEta', 'Escala de fallas de la llenadora η (Weibull)', 100, 400, 10, 'min', 0, 'Más alto = falla con menos frecuencia (mantenimiento preventivo). A: 150 · B: 270'],
  ['velLlenadora', 'Velocidad nominal de la llenadora', 44, 60, 1, 'cajas/min', 0, 'La máquina cuello de botella. A: 50'],
  ['factorCintas', 'Capacidad de las 8 cintas de acumulación', 0.25, 2, 0.25, '×', 2, 'Multiplica la capacidad de todas las cintas. A: ×1'],
  ['montacargasInternos', 'Montacargas internos (paletizadora → almacén)', 1, 5, 1, '', 0, 'A: 3'],
  ['montacargasDespacho', 'Montacargas de despacho', 6, 12, 1, '', 0, 'A: 9 · C: 10'],
  ['andenes', 'Andenes de carga', 6, 12, 1, '', 0, 'A: 12'],
  ['llegadaCamion', 'Tiempo medio entre llegadas de camiones', 1.2, 2.4, 0.05, 'min', 2, 'Menor = más demanda. A: 1,60 · D: 1,45'],
];
const BASE_P = () => Object.fromEntries(PALANCAS.map(([k]) => [k, k === 'velLlenadora' ? 50 : k === 'factorCintas' ? 1 : PEB.PARAMETROS_BASE[k]]));
const PRESETS = { A: {}, B: { llenadoraEta: 270 }, C: { montacargasDespacho: 10 }, D: { llegadaCamion: 1.45 }, E: { velLlenadora: 55 } };
let cfgP = BASE_P();
function paramsPropios() { const b = BASE_P(), out = {}; for (const k in cfgP) if (Math.abs(cfgP[k] - b[k]) > 1e-9) out[k] = cfgP[k]; return out; }
function textoCambios(x) {
  const b = BASE_P(), ks = Object.keys(x); if (!ks.length) return 'sin cambios (igual a A)';
  return ks.map((k) => { const p = PALANCAS.find((q) => q[0] === k); return `${p[1].replace(/ \(.*\)/, '')}: ${fmt(b[k], p[6])} → <b>${fmt(x[k], p[6])}</b>${p[5] && p[5] !== '×' ? ' ' + p[5] : ''}`; }).join(' · ');
}
const KPI_P = [['lotes', 'Lotes producidos (pallets)', 'lotes', 1, 1], ['hl', 'Producción del turno', 'hL', 1, 1], ['cajas', 'Cajas producidas', 'cajas', 0, 1], ['oee', 'OEE de la llenadora', '%', 1, 1], ['esperaCamion', 'Espera media de los camiones (Wq)', 'min', 2, -1],
  ['colaMax', 'Cola máxima de camiones', 'camiones', 1, -1], ['camionesAtendidos', 'Camiones atendidos', 'camiones', 1, 1], ['stockFinal', 'Almacén al final del turno', 'cajas', 0, 0]];
/* cuello de botella por el método del periodo activo: el recurso con mayor % de tiempo activo
   (máquinas: procesando + en falla; montacargas internos: ocupación media) */
const NOMBRES_CB = ['la despaletizadora', 'la lavadora', 'el inspector de vacías (EBI)', 'la llenadora', 'el pasteurizador', 'la etiquetadora', 'el inspector de llenado (FBI)', 'la encajonadora', 'la paletizadora', 'los montacargas internos'];
function cuelloBotella(res) {
  const act = PEB.ESTACIONES.map((_, i) => PEB.media(res.map((r) => r.maquinas[i].pct[0] + r.maquinas[i].pct[3])));
  act.push(PEB.media(res.map((r) => r.usoMontInt || 0)));
  const i = act.indexOf(Math.max(...act)); return { i, nombre: NOMBRES_CB[i], act, verbo: i === 9 ? 'ocupados' : 'activa' };
}
async function correrPropio() {
  const r = cfg6.r, pb = $('#prog i'), extra = paramsPropios(), base = [], prop = [];
  for (let j = 0; j < r; j++) {
    base.push(new PEB.Modelo({ replica: j, parametros: conExtra({}) }).correr()); prop.push(new PEB.Modelo({ replica: j, parametros: conExtra(extra) }).correr());
    if (pb) pb.style.width = (100 * (j + 1) / r) + '%'; await esperar();
  }
  R6.propio = { r, conf: cfg6.conf, extra, base, prop };
}
function htmlPropio() {
  const filas = PALANCAS.map(([k, nom, lo, hi, st, uni, d, ayuda]) => `<div class="palanca" data-ay="pal:${k}"><label for="pp_${k}">${nom}</label><output id="po_${k}">${fmt(cfgP[k], d)}${uni && uni !== '×' ? ' ' + uni : uni === '×' ? ' ×' : ''}</output>
    <input type="range" id="pp_${k}" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${cfgP[k]}"><small>${ayuda}</small></div>`).join('');
  return `<h3>Tu escenario: ¿qué pasaría si…?</h3><p class="n">Mueve las palancas, presiona «Comparar con A» y el modelo corre r turnos de A y de tu escenario con las <b>mismas semillas</b> (números aleatorios comunes). Así, cualquier diferencia se debe a tu cambio y no al azar.</p>
  <div class="presets">Partir de: ${Object.entries({ A: 'A · Actual', B: 'B · Preventivo', C: 'C · +1 montacargas', D: 'D · Demanda alta', E: 'E · Llenadora 55' }).map(([p, t]) => `<button data-pre="${p}">${t}</button>`).join('')}</div>
  <div class="palancas">${filas}</div><p class="n" id="ppCambios">Cambios respecto de A: ${textoCambios(paramsPropios())}</p>
  <div class="fila"><label>r <input type="number" id="u6r4" value="${cfg6.r}" min="3" max="40"></label><label>Confianza <select id="u6c4">${[0.9, 0.95, 0.99].map((c) => `<option ${c === cfg6.conf ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
  <button class="prim" id="u6run4">Comparar con A</button><button id="u6ver">Ver tu escenario en el 3D</button></div><div class="prog"><i></i></div><div id="u6out"></div>`;
}
function enlazarPropio() {
  const refrescar = () => { $('#ppCambios').innerHTML = 'Cambios respecto de A: ' + textoCambios(paramsPropios()); const P = R6.propio, viejo = $('#ppViejo'); if (viejo) viejo.style.display = P && JSON.stringify(P.extra) !== JSON.stringify(paramsPropios()) ? '' : 'none'; };
  $$('#pcuerpo .palanca input').forEach((inp) => (inp.oninput = () => { const k = inp.dataset.k, p = PALANCAS.find((q) => q[0] === k); cfgP[k] = +inp.value; $('#po_' + k).textContent = fmt(cfgP[k], p[6]) + (p[5] === '×' ? ' ×' : p[5] ? ' ' + p[5] : ''); refrescar(); }));
  $$('#pcuerpo [data-pre]').forEach((b) => (b.onclick = () => { cfgP = Object.assign(BASE_P(), PRESETS[b.dataset.pre]); renderU6(); }));
  $('#u6run4').onclick = async () => { cfg6.r = Math.max(3, Math.min(40, +$('#u6r4').value || 15)); cfg6.conf = +$('#u6c4').value; $('#u6run4').disabled = true; $('#u6out').innerHTML = '<p class="n">Simulando…</p>'; await correrPropio(); salidaPropio(); $('#u6run4').disabled = false; };
  $('#u6ver').onclick = () => aplicarPropio();
  salidaPropio();
}
function aplicarPropio() { escenario = 'propio'; $('#selEsc').value = 'propio'; nuevoModelo(); }
function salidaPropio() {
  const o = $('#u6out'); if (!o) return; const P = R6.propio;
  if (!P) { o.innerHTML = `<p class="n">Presiona «Comparar con A». Con r = ${cfg6.r} son ${2 * cfg6.r} turnos simulados (unos segundos).</p>`; return; }
  const pct = Math.round(P.conf * 100), val = (x, k) => valorKpi(x, k);
  const filas = KPI_P.map(([k, nom, uni, d, dir]) => {
    const a = PEB.media(P.base.map((x) => val(x, k))), b = PEB.media(P.prop.map((x) => val(x, k))), dif = P.prop.map((x, j) => val(x, k) - val(P.base[j], k)), ic = PEB.intervalo(dif, P.conf);
    const cero = dif.every((v) => Math.abs(v) < 1e-9), sig = !cero && (ic.A[0] > 0 || ic.A[1] < 0);
    const ver = cero ? '<span class="n">idéntico</span>' : !sig ? '<span class="n">sin diferencia significativa</span>' : dir === 0 ? (ic.media > 0 ? 'sube' : 'baja') : (ic.media > 0) === (dir > 0) ? '<b class="ok">mejora</b>' : '<b class="mal">empeora</b>';
    return { k, nom, uni, d, dir, a, b, ic, sig, cero, html: `<tr><td>${nom}</td><td class="r">${fmt(a, d)}</td><td class="r">${fmt(b, d)}</td><td class="r ${sig ? (dir === 0 ? '' : (ic.media > 0) === (dir > 0) ? 'ok' : 'mal') : ''}">${ic.media >= 0 ? '+' : ''}${fmt(ic.media, d)} [${fmt(ic.A[0], d)} ; ${fmt(ic.A[1], d)}]</td><td>${ver}</td></tr>` };
  });
  const cbA = cuelloBotella(P.base), cbP = cuelloBotella(P.prop), F = Object.fromEntries(filas.map((f) => [f.k, f]));
  const frases = [];
  const di = (f) => `${f.ic.media >= 0 ? '+' : ''}${fmt(f.ic.media, f.d)} ${f.uni} [${fmt(f.ic.A[0], f.d)} ; ${fmt(f.ic.A[1], f.d)}]`;
  if (F.hl.cero) frases.push('La producción es <b>idéntica</b> a la de A réplica por réplica: tus cambios solo afectan el despacho.');
  else frases.push(`La producción del turno cambia en <b>${di(F.hl)}</b>${F.hl.sig ? ` (significativo al ${pct} %)` : `; el intervalo contiene el 0, así que <b>no hay evidencia</b> de que cambie`}.`);
  if (!F.esperaCamion.cero) frases.push(`La espera de los camiones cambia en <b>${di(F.esperaCamion)}</b>${F.esperaCamion.sig ? '' : ' (no significativo)'}.`);
  if (!F.stockFinal.cero) frases.push(`El almacén termina con ${fmt(Math.abs(F.stockFinal.ic.media))} cajas ${F.stockFinal.ic.media > 0 ? 'más' : 'menos'} que en A.`);
  frases.push(cbA.i === cbP.i ? `El cuello de botella sigue siendo <b>${cbP.nombre}</b> (${cbP.verbo} el ${fmt(100 * cbP.act[cbP.i], 0)} % del turno).` : `<b>El cuello de botella se trasladó</b> de ${cbA.nombre} a <b>${cbP.nombre}</b> (${cbP.verbo} el ${fmt(100 * cbP.act[cbP.i], 0)} % del turno): mejorar más el recurso anterior ya no sirve; ahora hay que atacar el nuevo.`);
  o.innerHTML = `<p class="n" id="ppViejo" style="display:none;color:var(--gold)">Cambiaste las palancas después de correr: los resultados de abajo corresponden a la configuración anterior. Presiona «Comparar con A» otra vez.</p>
  <h4>Resultados: A frente a tu escenario (r = ${P.r}, IC ${pct} %)</h4><p class="n">Tu escenario: ${textoCambios(P.extra)}</p>
  <table class="t"><tr><th>Indicador</th><th class="r">A</th><th class="r">Tu escenario</th><th class="r">Δ [IC ${pct} %]</th><th>Veredicto</th></tr>${filas.map((f) => f.html).join('')}</table>
  <p class="n">Δ = tu escenario − A, réplica por réplica, con su intervalo t de Student. «Mejora» o «empeora» solo cuando el IC no contiene el 0.</p>
  <canvas class="graf" id="gP1"></canvas><canvas class="graf" id="gP2"></canvas>
  <div class="conclusion" data-ay="concl_propio"><b>Lectura para la gerencia.</b> ${frases.join(' ')}</div>`;
  const difGraf = (cv, k, tit, uni, d, dir) => {
    const dif = P.prop.map((x, j) => val(x, k) - val(P.base[j], k)), ic = PEB.intervalo(dif, P.conf), c = lienzo(cv, 210);
    const lo = Math.min(0, ...dif, ic.A[0]), hi = Math.max(0, ...dif, ic.A[1]), pad = (hi - lo) * 0.12 || 1;
    const A = ejes(c, 0.5, P.r + 0.5, lo - pad, hi + pad, { titulo: tit, xlab: 'réplica (mismas semillas en A y en tu escenario)', xt: dif.map((_, j) => j + 1), fy: (v) => fmt(v, d) });
    const g = c.g; g.fillStyle = COL.azul + '30'; g.fillRect(A.L, A.Y(ic.A[1]), c.w - A.L - A.R, Math.max(1, A.Y(ic.A[0]) - A.Y(ic.A[1])));
    linea(g, [0.5, P.r + 0.5], [0, 0], A.X, A.Y, COL.rojo, 1.6, [6, 4]); linea(g, [0.5, P.r + 0.5], [ic.media, ic.media], A.X, A.Y, COL.azul, 2.2);
    dif.forEach((v, j) => { g.fillStyle = Math.abs(v) < 1e-9 ? COL.gris : (v > 0) === (dir > 0) ? COL.menta : COL.naranja; g.beginPath(); g.arc(A.X(j + 1), A.Y(v), 4, 0, 7); g.fill(); });
    leyenda(c, [['Réplica que mejora', COL.menta], ['Réplica que empeora', COL.naranja], ['Media de Δ', COL.azul], [`IC ${pct} % (banda)`, COL.azul + '80'], ['Cero: sin diferencia', COL.rojo, [6, 4]]], 32);
  };
  difGraf($('#gP1'), 'hl', 'Diferencia de producción por réplica: tu escenario − A (hL)', 'hL', 0, 1);
  difGraf($('#gP2'), 'esperaCamion', 'Diferencia de espera de los camiones por réplica (min)', 'min', 1, -1);
}

function renderU6() {
  const sub = `<div class="sub">${[['terminal', 'Réplicas terminales'], ['noterminal', 'Longitud de réplica'], ['escenarios', 'Escenarios'], ['propio', 'Tu escenario']].map(([k, t]) => `<button data-s="${k}" class="${k === subU6 ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const opEsc = (sel) => Object.entries(PEB.ESCENARIOS).map(([k, e]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${e.nombre}</option>`).join('');
  let html = sub;
  if (subU6 === 'terminal') {
    html += `<h3>Simulación terminal: un turno de 8 horas</h3><p class="n">Cada réplica arranca con la línea vacía a las 06:00 y termina a las 14:00, con semillas distintas. Las réplicas son independientes entre sí.</p>
    <div class="fila"><label>Escenario <select id="u6esc">${opEsc(cfg6.esc)}</select></label><label>r <input type="number" id="u6r" value="${cfg6.r}" min="3" max="60"></label>
    <label>Confianza <select id="u6c">${[0.9, 0.95, 0.99].map((c) => `<option ${c === cfg6.conf ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label>Indicador <select id="u6k">${Object.entries(KPI).map(([k, v]) => `<option value="${k}" ${k === cfg6.kpi ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <label>Semilla BBS <input type="number" id="u6sem" value="${semillaUsuario}" min="2" step="1" style="width:84px"></label>
    <label>Datos de entrada <select id="u6fuente"><option value="teorica" ${usarDatos ? '' : 'selected'}>Distribuciones teóricas</option><option value="cargados" ${usarDatos ? 'selected' : ''} ${Object.keys(DATOS).length ? '' : 'disabled'}>Datos cargados (${Object.keys(DATOS).length} de 6)</option></select></label>
    <label>Margen e (% de x̄) <input type="number" id="u6e2" value="${cfg6.ePct}" min="0.5" max="50" step="0.5" style="width:64px"></label>
    <button class="prim" id="u6run">Correr réplicas</button></div><div class="prog"><i></i></div><div id="u6out"></div>`;
  } else if (subU6 === 'noterminal') {
    html += `<h3>Simulación no terminal: longitud de la réplica</h3><p class="n">La línea trabaja sin parar. Se observa la producción de cada hora (cajas/h), se descarta el calentamiento, se toma una muestra piloto y se calcula cuántas horas hace falta simular para estimar la media con una exactitud e.</p>
    <div class="fila"><label>Escenario <select id="u6esc2">${opEsc(cfg6.esc2)}</select></label><label>Horas <input type="number" id="u6h" value="${cfg6.horas}" min="24" max="400"></label>
    <label>Calentamiento (h) <input type="number" id="u6cal" value="${cfg6.cal}" min="0" max="20"></label><label>Piloto n' <input type="number" id="u6pil" value="${cfg6.piloto}" min="5" max="60"></label>
    <label>Exactitud e (cajas/h) <input type="number" id="u6e" value="${cfg6.e}" min="10" step="10"></label><label>Confianza <select id="u6c2">${[0.9, 0.95, 0.99].map((c) => `<option ${c === cfg6.conf ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <button class="prim" id="u6run2">Correr</button></div><div id="u6out"></div>`;
  } else if (subU6 === 'propio') {
    html += htmlPropio();
  } else {
    html += `<h3>Comparación de escenarios con números aleatorios comunes</h3><p class="n">Los cinco escenarios usan las mismas semillas en cada réplica (reducción de varianza, U5). Para cada uno se calcula la diferencia con A réplica por réplica y su intervalo con t de Student.</p>
    <div class="fila"><label>r <input type="number" id="u6r3" value="${cfg6.r}" min="3" max="40"></label><label>Confianza <select id="u6c3">${[0.9, 0.95, 0.99].map((c) => `<option ${c === cfg6.conf ? 'selected' : ''}>${c}</option>`).join('')}</select></label><button class="prim" id="u6run3">Correr los ${Object.keys(PEB.ESCENARIOS).length} escenarios</button></div><div class="prog"><i></i></div><div id="u6out"></div>`;
  }
  $('#pcuerpo').innerHTML = html;
  $$('#pcuerpo .sub button').forEach((b) => (b.onclick = () => { subU6 = b.dataset.s; renderU6(); }));
  if (subU6 === 'terminal') {
    const leer = () => { cfg6.esc = $('#u6esc').value; cfg6.r = Math.max(3, Math.min(60, +$('#u6r').value || 15)); cfg6.conf = +$('#u6c').value; cfg6.kpi = $('#u6k').value; cfg6.ePct = Math.max(0.5, +$('#u6e2').value || 4);
      const sem = Math.max(2, Math.round(+$('#u6sem').value || PEB.SEMILLA_BASE)); const fu = $('#u6fuente').value === 'cargados';
      if (sem !== semillaUsuario || fu !== usarDatos) { semillaUsuario = sem; usarDatos = fu; nuevoModelo(); } };
    $('#u6k').onchange = () => { leer(); salidaTerminal(); }; $('#u6c').onchange = () => { leer(); salidaTerminal(); }; $('#u6e2').onchange = () => { leer(); salidaTerminal(); };
    $('#u6sem').onchange = leer; $('#u6fuente').onchange = leer;
    $('#u6run').onclick = async () => { leer(); $('#u6run').disabled = true; await correrTerminal(); salidaTerminal(); $('#u6run').disabled = false; };
    salidaTerminal();
  } else if (subU6 === 'noterminal') {
    const leer = () => { cfg6.esc2 = $('#u6esc2').value; cfg6.horas = Math.max(24, Math.min(400, +$('#u6h').value || 72)); cfg6.cal = Math.max(0, +$('#u6cal').value || 0); cfg6.piloto = Math.max(5, +$('#u6pil').value || 10); cfg6.e = Math.max(1, +$('#u6e').value || 150); cfg6.conf = +$('#u6c2').value; };
    ['#u6cal', '#u6pil', '#u6e', '#u6c2'].forEach((s) => ($(s).onchange = () => { leer(); salidaNoTerminal(); }));
    $('#u6run2').onclick = async () => { leer(); $('#u6run2').disabled = true; $('#u6out').innerHTML = '<p class="n">Simulando…</p>'; await correrNoTerminal(); salidaNoTerminal(); $('#u6run2').disabled = false; };
    salidaNoTerminal();
  } else if (subU6 === 'propio') {
    enlazarPropio();
  } else {
    $('#u6run3').onclick = async () => { cfg6.r = Math.max(3, Math.min(40, +$('#u6r3').value || 15)); cfg6.conf = +$('#u6c3').value; $('#u6run3').disabled = true; await correrEscenarios(); salidaEscenarios(); $('#u6run3').disabled = false; };
    salidaEscenarios();
  }
}
function salidaTerminal() {
  const o = $('#u6out'); if (!o) return; const T = R6.terminal;
  if (!T) { o.innerHTML = `<p class="n">Presiona «Correr réplicas». Con r = ${cfg6.r} tarda unos segundos.</p>` + (window.PROY ? PROY.htmlValidacion() : ''); if (window.PROY) PROY.enlazarValidacion(); return; }
  const [nom, uni, dec, mul] = KPI[cfg6.kpi], x = T.res.map((r) => valorKpi(r, cfg6.kpi)), ic = PEB.intervalo(x, cfg6.conf);
  const pct = Math.round(cfg6.conf * 100), d = dec;
  const colsT = [['lotes', 'Lotes', 0], ['cajas', 'Cajas', 0], ['hl', 'hL', 1], ['rhoLlen', 'ρ llen. %', 1], ['lqLlenadora', 'Lq llen.', 1], ['wqLlenadora', 'Wq llen. (min)', 2], ['oee', 'OEE %', 1], ['camionesAtendidos', 'Camiones', 0], ['esperaCamion', 'Wq cam. (min)', 2]];
  o.innerHTML = `<h4>Tabla de las ${T.r} réplicas terminales (T = 480 min) · ${PEB.ESCENARIOS[T.esc].nombre}</h4>
  <p class="n">Datos de entrada: <b>${T.datos ? 'datos cargados (remuestreo empírico)' : 'distribuciones teóricas'}</b> · semilla BBS ${T.semilla} · cada réplica arranca con la línea y las colas vacías. Cuello de botella: la llenadora; su cola es la cinta de entrada (Lq = cajas promedio en espera, Wq = Lq/λ por la ley de Little).</p>
  <div class="tabla-ancha"><table class="t"><tr><th>Réplica</th>${colsT.map(([, t]) => `<th class="r">${t}</th>`).join('')}</tr>
  ${T.res.map((r) => `<tr><td>${r.replica}</td>${colsT.map(([k, , dd]) => `<td class="r">${fmt(valorKpi(r, k), dd)}</td>`).join('')}</tr>`).join('')}
  ${['media', 'desv'].map((f) => `<tr class="sum"><td>${f === 'media' ? 'Media x̄' : 'Desv. S'}</td>${colsT.map(([k, , dd]) => `<td class="r">${fmt(PEB[f](T.res.map((r) => valorKpi(r, k))), Math.max(dd, 1))}</td>`).join('')}</tr>`).join('')}</table></div>
  ${window.PROY ? PROY.htmlRhoPorArea(T) : ''}
  <canvas class="graf" id="gT1"></canvas>
  <h4>Intervalo de confianza para «${nom}» (${pct} %)</h4>
  <div class="formula">Fórmula A (t de Student): IC = x̄ ± t<sub>α/2, r−1</sub> · S/√r = ${fmt(ic.media, d)} ± ${fmt(ic.t, 3)} · ${fmt(ic.S, d + 1)}/√${ic.r} = ${fmt(ic.media, d)} ± ${fmt(ic.hA, d + 1)} → <b>[${fmt(ic.A[0], d)} ; ${fmt(ic.A[1], d)}]</b> ${uni}<br>
  Fórmula B (Tchebycheff): IC = x̄ ± S/√(r·α) = ${fmt(ic.media, d)} ± ${fmt(ic.S, d + 1)}/√(${ic.r}·${fmt(ic.alfa, 2)}) = ${fmt(ic.media, d)} ± ${fmt(ic.hB, d + 1)} → <b>[${fmt(ic.B[0], d)} ; ${fmt(ic.B[1], d)}]</b> ${uni}</div>
  <canvas class="graf" id="gT2"></canvas>
  ${window.PROY ? PROY.htmlNormalidadYr(x, ic, nom, uni, d) : ''}
  <div class="conclusion">Con ${pct} % de confianza, ${nom.toLowerCase()} promedio está entre <b>${fmt(ic.A[0], d)}</b> y <b>${fmt(ic.A[1], d)} ${uni}</b> (t de Student). Tchebycheff da [${fmt(ic.B[0], d)} ; ${fmt(ic.B[1], d)}], ${fmt(ic.hB / ic.hA, 1)} veces más ancho, porque no supone normalidad.</div>${window.PROY ? PROY.htmlValidacion() : ''}`;
  if (window.PROY) { PROY.dibujarNormalidad(x, nom); PROY.enlazarValidacion(); }
  // gráfica 1: producción acumulada por hora de cada réplica
  const c = lienzo($('#gT1'), 230), series = T.res.map((r) => { let s = 0; return [0, ...r.serieHora.map((h) => (s += h.hl))]; }), hs = series[0].map((_, k) => k);
  const ymax = Math.max(...series.flat()), A = ejes(c, 0, 8, 0, ymax, { titulo: 'Producción acumulada de cada réplica (hL)', xlab: 'hora del turno', fx: (v) => `${6 + v}:00`, xt: [0, 1, 2, 3, 4, 5, 6, 7, 8] });
  series.forEach((s) => linea(c.g, hs, s, A.X, A.Y, COL.gris + 'aa', 1.2));
  const prom = hs.map((k) => PEB.media(series.map((s) => s[k]))); linea(c.g, hs, prom, A.X, A.Y, COL.azul, 2.6);
  leyenda(c, [['Cada réplica', COL.gris], ['Promedio de las réplicas', COL.azul]], 32);
  // gráfica 2: valores por réplica con IC
  const c2 = lienzo($('#gT2'), 230), lo = Math.min(...x, ic.B[0]), hi = Math.max(...x, ic.B[1]);
  const A2 = ejes(c2, 0.5, T.r + 0.5, lo, hi, { titulo: `${nom} por réplica con los intervalos de confianza`, xlab: 'réplica', xt: x.map((_, k) => k + 1), fy: (v) => fmt(v, dec > 1 ? 1 : 0) });
  const g = c2.g; g.fillStyle = COL.azul + '30'; g.fillRect(A2.L, A2.Y(ic.A[1]), c2.w - A2.L - A2.R, A2.Y(ic.A[0]) - A2.Y(ic.A[1]));
  linea(g, [0.5, T.r + 0.5], [ic.B[0], ic.B[0]], A2.X, A2.Y, COL.naranja, 1.6, [6, 4]); linea(g, [0.5, T.r + 0.5], [ic.B[1], ic.B[1]], A2.X, A2.Y, COL.naranja, 1.6, [6, 4]);
  linea(g, [0.5, T.r + 0.5], [ic.media, ic.media], A2.X, A2.Y, COL.azul, 2.2);
  linea(g, x.map((_, k) => k + 1), x, A2.X, A2.Y, COL.gris, 1.2); g.fillStyle = COL.tinta; x.forEach((v, k) => { g.beginPath(); g.arc(A2.X(k + 1), A2.Y(v), 3.5, 0, 7); g.fill(); });
  leyenda(c2, [['Réplica', COL.tinta], ['Media x̄', COL.azul], ['IC t de Student (banda)', COL.azul + '80'], ['IC Tchebycheff', COL.naranja, [6, 4]]], 32);
}
function salidaNoTerminal() {
  const o = $('#u6out'); if (!o) return; const N = R6.noterminal;
  if (!N) { o.innerHTML = '<p class="n">Presiona «Correr» para simular una corrida larga continua.</p>'; return; }
  const y = N.serie.map((h) => h.cajas), L = Math.min(cfg6.cal, y.length - 2), np = Math.min(cfg6.piloto, y.length - L);
  const piloto = y.slice(L, L + np), S = PEB.desv(piloto), xb = PEB.media(piloto), lr = PEB.longitudReplica(S, cfg6.e, cfg6.conf, np);
  const resto = y.slice(L), w = 5, mm = y.map((_, k) => (k < w - 1 ? null : PEB.media(y.slice(k - w + 1, k + 1))));
  const usados = y.slice(L, L + lr.Nt), icN = usados.length >= 3 ? PEB.intervalo(usados, cfg6.conf) : null;
  o.innerHTML = `<canvas class="graf" id="gN"></canvas>
  <table class="t"><tr><td>Calentamiento descartado</td><td class="r">${L} h</td></tr><tr><td>Muestra piloto n'</td><td class="r">${np} h (horas ${L + 1} a ${L + np})</td></tr>
  <tr><td>Media piloto · S piloto</td><td class="r">${fmt(xb, 1)} · ${fmt(S, 2)} cajas/h</td></tr><tr><td>Exactitud e · α</td><td class="r">${fmt(cfg6.e)} cajas/h · ${fmt(lr.alfa, 2)}</td></tr></table>
  <div class="formula">Con Z (σ ≈ S): n = (S·Z<sub>α/2</sub>/e)² = (${fmt(S, 2)}·${fmt(lr.z, 4)}/${fmt(cfg6.e)})² = ${fmt(lr.nz, 2)} → <b>n = ${lr.Nz} h</b><br>
  Con t (σ estimada con el piloto): n = (S·t<sub>α/2, n'−1</sub>/e)² = (${fmt(S, 2)}·${fmt(lr.t, 4)}/${fmt(cfg6.e)})² = ${fmt(lr.nt, 2)} → <b>n = ${lr.Nt} h</b><br>
  Con Tchebycheff (cualquier distribución): n = (1/α)(S/e)² = (1/${fmt(lr.alfa, 2)})(${fmt(S, 2)}/${fmt(cfg6.e)})² = ${fmt(lr.nc, 2)} → <b>n = ${lr.Nc} h</b><br><small>Siempre se redondea hacia arriba.</small></div>
  <div class="conclusion">Para estimar la producción por hora con un error máximo de ±${fmt(cfg6.e)} cajas/h y ${Math.round(cfg6.conf * 100)} % de confianza hacen falta <b>${lr.Nt} horas</b> de simulación después del calentamiento (t de Student). Tchebycheff pide ${lr.Nc} h porque no supone normalidad.
  ${icN && usados.length === lr.Nt ? `<br>Con esas ${lr.Nt} h, la media es ${fmt(icN.media, 1)} ± ${fmt(icN.hA, 1)} cajas/h.` : lr.Nt > resto.length ? `<br>Aumenta las horas de la corrida a ${L + lr.Nt} o más para verificar el resultado.` : ''}</div>
  <p class="n">Nota: las horas consecutivas no son del todo independientes (una falla larga afecta dos horas seguidas); por eso se usa un margen y se verifica con la corrida completa.</p>`;
  const c = lienzo($('#gN'), 240), A = ejes(c, 1, y.length, 0, Math.max(...y) * 1.05, { titulo: 'Producción por hora en una corrida continua (cajas/h)', xlab: 'hora de simulación' });
  const g = c.g; g.fillStyle = COL.rojo + '30'; g.fillRect(A.X(0.5), A.Tm, A.X(L + 0.5) - A.X(0.5), A.Y(A.y0) - A.Tm);
  g.fillStyle = COL.menta + '22'; g.fillRect(A.X(L + 0.5), A.Tm, A.X(L + np + 0.5) - A.X(L + 0.5), A.Y(A.y0) - A.Tm);
  linea(g, y.map((_, k) => k + 1), y, A.X, A.Y, COL.gris, 1.2);
  const xs = [], ys = []; mm.forEach((v, k) => { if (v !== null) { xs.push(k + 1); ys.push(v); } }); linea(g, xs, ys, A.X, A.Y, COL.azul, 2.4);
  linea(g, [1, y.length], [PEB.media(resto), PEB.media(resto)], A.X, A.Y, COL.oro, 1.5, [5, 4]);
  leyenda(c, [['Producción de cada hora', COL.gris], ['Media móvil de 5 h', COL.azul], ['Media sin calentamiento', COL.oro, [5, 4]], ['Calentamiento', COL.rojo], ['Piloto', COL.menta]], 32);
}
function salidaEscenarios() {
  const o = $('#u6out'); if (!o) return; const Z = R6.escenarios;
  if (!Z) { const ne = Object.keys(PEB.ESCENARIOS).length; o.innerHTML = `<p class="n">Presiona «Correr los ${ne} escenarios». Con r = ${cfg6.r} son ${ne * cfg6.r} turnos simulados (unos segundos).</p>`; return; }
  const claves = Object.keys(Z.res), base = Z.res.base, pct = Math.round(Z.conf * 100);
  const filaIC = (c, k, d) => { const ic = PEB.intervalo(Z.res[c].map((r) => valorKpi(r, k)), Z.conf); return `${fmt(ic.media, d)} ± ${fmt(ic.hA, d)}`; };
  const dif = (c, k) => { const d = Z.res[c].map((r, j) => valorKpi(r, k) - valorKpi(base[j], k)); return PEB.intervalo(d, Z.conf); };
  const sig = (ic) => (ic.A[0] > 0 || ic.A[1] < 0);
  const filasD = claves.filter((c) => c !== 'base').map((c) => { const a = dif(c, 'hl'), b = dif(c, 'esperaCamion'), s = dif(c, 'stockFinal'), l = dif(c, 'lotes');
    return `<tr><td>${PEB.ESCENARIOS[c].nombre.split(' · ')[0]} − A</td><td class="r ${sig(l) ? 'ok' : ''}">${fmt(l.media, 1)} [${fmt(l.A[0], 1)} ; ${fmt(l.A[1], 1)}]</td><td class="r ${sig(a) ? 'ok' : ''}">${fmt(a.media, 1)} [${fmt(a.A[0], 1)} ; ${fmt(a.A[1], 1)}]</td><td class="r ${sig(b) ? 'ok' : ''}">${fmt(b.media, 2)} [${fmt(b.A[0], 2)} ; ${fmt(b.A[1], 2)}]</td><td class="r ${sig(s) ? 'ok' : ''}">${fmt(s.media, 0)}</td></tr>`; }).join('');
  const dB = dif('preventivo', 'hl'), dC = dif('montacargas', 'esperaCamion'), dD = dif('demanda', 'esperaCamion'), lB = dif('preventivo', 'lotes'), lE = dif('velocidad', 'lotes');
  const lEB = PEB.intervalo(Z.res.velocidad.map((r, j) => r.lotes - Z.res.preventivo[j].lotes), Z.conf);
  o.innerHTML = `<table class="t"><tr><th>Escenario</th><th class="r">Lotes del turno</th><th class="r">hL del turno</th><th class="r">Wq camiones (min)</th><th class="r">OEE %</th><th class="r">Almacén final</th></tr>
  ${claves.map((c) => `<tr><td>${PEB.ESCENARIOS[c].nombre}</td><td class="r">${filaIC(c, 'lotes', 1)}</td><td class="r">${filaIC(c, 'hl', 1)}</td><td class="r">${filaIC(c, 'esperaCamion', 2)}</td><td class="r">${fmt(PEB.media(Z.res[c].map((r) => 100 * r.oee)), 1)}</td><td class="r">${fmt(PEB.media(Z.res[c].map((r) => r.stockFinal)))}</td></tr>`).join('')}</table>
  <p class="n">Media ± semiancho del IC t de Student al ${pct} %, r = ${Z.r} réplicas por escenario.</p>
  <h4>Diferencias con el escenario A (réplica por réplica)</h4>
  <table class="t"><tr><th>Comparación</th><th class="r">Δ lotes [IC]</th><th class="r">Δ hL [IC]</th><th class="r">Δ Wq min [IC]</th><th class="r">Δ almacén</th></tr>${filasD}</table>
  <p class="n">En verde: el IC no contiene el 0, la diferencia es estadísticamente significativa. Con números aleatorios comunes, C y D no tocan la línea de envasado: su producción es idéntica a la de A réplica por réplica (Δ = 0 exacto); el cambio solo aparece en el despacho.</p>
  <canvas class="graf" id="gE0"></canvas><canvas class="graf" id="gE1"></canvas><canvas class="graf" id="gE2"></canvas>
  ${window.PROY ? PROY.htmlCostos(Z) : ''}
  <div class="conclusion"><b>Lectura para la gerencia.</b> Las dos mejoras atacan el cuello de botella (la llenadora). B (mantenimiento preventivo) suma ${fmt(lB.media, 1)} lotes por turno [${fmt(lB.A[0], 1)} ; ${fmt(lB.A[1], 1)}]${sig(lB) ? ', significativo' : ', no significativo'}; E (llenadora a 55 cajas/min) suma ${fmt(lE.media, 1)} lotes [${fmt(lE.A[0], 1)} ; ${fmt(lE.A[1], 1)}]${sig(lE) ? ', significativo' : ', no significativo'}. E − B = ${fmt(lEB.media, 1)} lotes [${fmt(lEB.A[0], 1)} ; ${fmt(lEB.A[1], 1)}]${sig(lEB) ? ': E produce más que B con evidencia estadística' : ': no hay evidencia de que uno produzca más que el otro'}. En hL, B cambia la producción en ${fmt(dB.media, 1)} hL [${fmt(dB.A[0], 1)} ; ${fmt(dB.A[1], 1)}]. C (un montacargas más) cambia la espera de los camiones en ${fmt(dC.media, 2)} min${sig(dC) ? ' (significativo)' : ''}. Con demanda alta (D) la espera cambia en ${fmt(dD.media, 2)} min y el almacén termina más bajo: conviene combinar B con C antes de un pico de demanda.</div>`;
  const barras = (cv, k, tit, uni, d) => {
    const c = lienzo(cv, 210), ics = claves.map((cl) => PEB.intervalo(Z.res[cl].map((r) => valorKpi(r, k)), Z.conf));
    const lo = Math.min(...ics.map((i) => i.A[0])), hi = Math.max(...ics.map((i) => i.A[1])), pad = (hi - lo) * 0.4 || 1;
    const A = ejes(c, -0.5, claves.length - 0.5, Math.max(0, lo - pad), hi + pad * 0.3, { titulo: tit, xt: claves.map((_, i) => i), fx: (i) => PEB.ESCENARIOS[claves[i]].nombre.split(' · ')[0], fy: (v) => fmt(v, d) });
    ics.forEach((ic, i) => { const g = c.g; g.fillStyle = (i ? COL.gris : COL.azul) + 'cc'; const x0 = A.X(i - 0.28), x1 = A.X(i + 0.28); g.fillRect(x0, A.Y(ic.media), x1 - x0, A.Y(A.y0) - A.Y(ic.media));
      g.strokeStyle = COL.tinta; g.lineWidth = 1.5; g.beginPath(); g.moveTo(A.X(i), A.Y(ic.A[0])); g.lineTo(A.X(i), A.Y(ic.A[1])); g.moveTo(A.X(i) - 6, A.Y(ic.A[0])); g.lineTo(A.X(i) + 6, A.Y(ic.A[0])); g.moveTo(A.X(i) - 6, A.Y(ic.A[1])); g.lineTo(A.X(i) + 6, A.Y(ic.A[1])); g.stroke();
      g.fillStyle = COL.tinta; g.font = '600 10.5px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText(fmt(ic.media, d) + ' ' + uni, A.X(i), A.Y(ic.A[1]) - 5); });
  };
  barras($('#gE0'), 'lotes', `Lotes producidos por turno con IC ${pct} %`, 'lotes', 1);
  barras($('#gE1'), 'hl', `Producción media del turno con IC ${pct} % (hL)`, 'hL', 0);
  barras($('#gE2'), 'esperaCamion', `Espera media de los camiones con IC ${pct} % (min)`, 'min', 1);
}

/* ---------------- recorrido guiado ---------------- */
let paso = -1, notas = false, tourCalor = false, tParada = 0, tTour = 0, focoActual = { maq: [], ui: [] };
/* términos del texto que apuntan a una máquina: al pasar el mouse se resalta en el 3D */
const TERMINOS = [[/inspector de vacías( \(EBI\))?/gi, 2], [/inspector de llenado( \(FBI\))?/gi, 6], [/despaletizadora/gi, 0], [/lavadora( de botellas)?/gi, 1], [/llenadora(-coronadora)?/gi, 3],
  [/pasteurizador( de túnel)?/gi, 4], [/etiquetadora/gi, 5], [/encajonadora/gi, 7], [/paletizadora/gi, 8], [/montacargas internos?/gi, -1]];
function enlazarTerminos(raiz) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), nodos = []; while (w.nextNode()) nodos.push(w.currentNode);
  for (const n of nodos) {
    let html = n.nodeValue.replace(/&/g, '&amp;').replace(/</g, '&lt;'), cambio = false;
    const marcas = [];
    for (const [re, i] of TERMINOS) html = html.replace(re, (m) => { if (i < 0) return m; cambio = true; marcas.push(`<span class="term" data-maq="${i}" data-ay="maq:${i}">${m}</span>`); return `\u0000${marcas.length - 1}\u0000`; });
    if (!cambio) continue;
    html = html.replace(/\u0000(\d+)\u0000/g, (_, k) => marcas[+k]);
    const sp = document.createElement('span'); sp.innerHTML = html; n.parentNode.replaceChild(sp, n);
  }
  $$('.term', raiz).forEach((t) => { t.onmouseenter = () => Escena.resaltar([+t.dataset.maq]); t.onmouseleave = () => Escena.resaltar(focoActual.maq); });
}
/* foco en la interfaz: anillos dorados que siguen a los elementos aunque se vuelvan a dibujar */
function pintarFocoUI() {
  const cont = $('#focoUI'); if (!cont) return;
  const rects = focoActual.ui.map((sel) => { const el = document.querySelector(sel); if (!el || !el.offsetParent) return null; const r = el.getBoundingClientRect(); return r.width && r.height && r.bottom > 0 && r.top < innerHeight ? r : null; }).filter(Boolean);
  while (cont.children.length < rects.length) cont.appendChild(document.createElement('i'));
  [...cont.children].forEach((d, k) => { const r = rects[k]; d.style.display = r ? '' : 'none'; if (r) { d.style.left = r.left - 5 + 'px'; d.style.top = r.top - 5 + 'px'; d.style.width = r.width + 10 + 'px'; d.style.height = r.height + 10 + 'px'; } });
}
function fundido(fn) { const f = $('#fundido'); f.classList.add('on'); setTimeout(() => { fn(); setTimeout(() => f.classList.remove('on'), 120); }, 330); }
const mmss = (ms) => { const s2 = Math.max(0, Math.round(ms / 1000)); return Math.floor(s2 / 60) + ':' + String(s2 % 60).padStart(2, '0'); };
function relojTour() {
  const el = $('#tReloj'); if (!el || paso < 0) return; const s2 = window.RECORRIDO[paso], usado = performance.now() - tParada, plan = s2.duracion * 1000;
  const previsto = window.RECORRIDO.slice(0, paso).reduce((a, x) => a + x.duracion, 0) * 1000;
  el.innerHTML = `Parada <b class="${usado > plan ? 'tarde' : ''}">${mmss(usado)} / ${mmss(plan)}</b> · total ${mmss(performance.now() - tTour)} (plan ${mmss(previsto + Math.min(usado, plan))})`;
}
function autoCorrer() {
  if (subU6 === 'propio') { const P = R6.propio; if (P && JSON.stringify(P.extra) === JSON.stringify(paramsPropios())) return; }
  else if (R6[subU6]) return;
  const b = $('#u6run, #u6run2, #u6run3, #u6run4'); if (b && !b.disabled) b.click();
}
function irPaso(k) {
  const R = window.RECORRIDO, antes = paso; paso = Math.max(0, Math.min(R.length - 1, k)); const s = R[paso];
  if (antes < 0) tTour = performance.now(); tParada = performance.now();
  document.body.classList.add('en-tour'); $('#tour').classList.add('open');
  const mover = () => {
    if (s.pie !== undefined) { Escena.vistaPie(s.pie); return; }
    if (s.vista === 'fermentacion') Escena.volarA(80, 4, -62, 0.4, 0.45, 120); else Escena.vista(s.vista);
    if (['exterior', 'elaboracion', 'fermentacion', 'despacho', 'servicios', 'aerea'].includes(s.vista)) Escena.techos(paso >= 3 && s.vista === 'aerea' ? false : true);
  };
  const aPie = ['pie', 'paseo'].includes(Escena.modoCamara());
  if (aPie || s.pie !== undefined) fundido(mover); else mover();
  marcarVista(s.pie !== undefined ? 'pie' : s.vista);
  if (window.EXTRAS) { if (s.calor) { EXTRAS.alternarCalor(true, { sinVista: true, metrica: s.calor }); tourCalor = true; } else if (tourCalor) { EXTRAS.alternarCalor(false); tourCalor = false; } }
  if (s.propio) cfgP = Object.assign(BASE_P(), s.propio);
  if (s.panel) { if (s.u6) subU6 = s.u6; abrirPanel(s.panel); } else cerrarPanel();
  if (s.auto) setTimeout(autoCorrer, 450);
  focoActual = { maq: (s.foco && s.foco.maq) || [], ui: (s.foco && s.foco.ui) || [] }; Escena.resaltar(focoActual.maq);
  $('#tour').innerHTML = `<div class="cab"><span class="paso">PARADA ${paso + 1} DE ${R.length} · ${s.unidades.map((u) => `<span class="chip ${u}">${u}</span>`).join('')}${s.pie !== undefined ? ' <span class="chip pieChip">A PIE</span>' : ''}</span><span><button id="tPres" class="${document.body.classList.contains('presentacion') ? 'on' : ''}">Pantalla limpia (M)</button> <button id="tNotas">${notas ? 'Ocultar guion' : 'Guion (N)'}</button> <button id="tSalir">Salir</button></span></div>
  <h2>${s.titulo}</h2><div class="txt">${s.texto}</div><div id="notas" class="${notas ? 'open' : ''}"><div id="tReloj"></div><b>Guion:</b> ${s.notas}</div>
  <div class="nav"><button id="tAnt" ${paso ? '' : 'disabled'}>← Anterior</button><div class="puntos">${R.map((x, i) => `<i data-k="${i}" class="${i === paso ? 'on' : ''}${x.pie !== undefined ? ' pie' : ''}" title="${x.titulo}"></i>`).join('')}</div><button id="tSig" class="prim">${paso === R.length - 1 ? 'Terminar' : 'Siguiente →'}</button></div>`;
  enlazarTerminos($('#tour .txt'));
  $('#tAnt').onclick = () => irPaso(paso - 1); $('#tSig').onclick = () => (paso === R.length - 1 ? salirTour() : irPaso(paso + 1));
  $('#tPres').onclick = () => window.EXTRAS && EXTRAS.alternarPresentacion();
  $('#tSalir').onclick = salirTour; $('#tNotas').onclick = () => { notas = !notas; $('#notas').classList.toggle('open', notas); $('#tNotas').textContent = notas ? 'Ocultar guion' : 'Guion (N)'; };
  $$('#tour .puntos i').forEach((i) => (i.onclick = () => irPaso(+i.dataset.k)));
  $('#bTour').textContent = '■ Salir del recorrido'; relojTour();
}
function salirTour() {
  paso = -1; $('#tour').classList.remove('open'); document.body.classList.remove('en-tour'); $('#bTour').textContent = '▶ Recorrido guiado';
  focoActual = { maq: [], ui: [] }; Escena.resaltar([]); if (tourCalor && window.EXTRAS) { EXTRAS.alternarCalor(false); tourCalor = false; }
}
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (paso >= 0) {   // durante el recorrido las flechas siempre cambian de parada (también en los tramos a pie)
    const k = e.key, fin = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (k === 'ArrowRight' || k === 'PageDown') { irPaso(paso + 1); return fin(); }
    if (k === 'ArrowLeft' || k === 'PageUp') { irPaso(paso - 1); return fin(); }
    if (k === 'Escape' && !$('#ayPanel.open')) { salirTour(); return fin(); }
    if (k.toLowerCase() === 'n') { const b = $('#tNotas'); if (b) b.click(); return fin(); }
  }
  if (Escena.modoCamara() === 'pie') return;
  if (e.key === ' ' && e.target === document.body) { e.preventDefault(); $('#bPausa').click(); }
});

/* ---------------- vistas y controles ---------------- */
function marcarVista(v) { $$('#top [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); }
function enlazar() {
  $$('#top [data-v]').forEach((b) => (b.onclick = () => { const v = b.dataset.v; marcarVista(v); if (v === 'pie') Escena.aPie(); else if (v === 'sigue') Escena.seguirCamion(); else if (v === 'dron') Escena.dron(); else Escena.vista(v); }));
  Escena.onTechos = (v) => ($('#bTecho').textContent = v ? 'Quitar techos' : 'Poner techos');
  $('#bTecho').onclick = () => Escena.techos(!Escena.techosVisibles);
  $('#bEtiq').onclick = () => { $('#bEtiq').classList.toggle('on'); $('#labs').style.display = $('#bEtiq').classList.contains('on') ? '' : 'none'; };
  $('#bTour').onclick = () => (paso >= 0 ? salirTour() : irPaso(0));
  $('#selEsc').innerHTML = Object.entries(PEB.ESCENARIOS).map(([k, e]) => `<option value="${k}">${e.nombre}</option>`).join('') + '<option value="propio">E · Tu escenario (panel U6)</option>';
  $('#selEsc').onchange = () => { escenario = $('#selEsc').value; nuevoModelo(); };
  $('#bPausa').onclick = () => { pausa = !pausa; $('#bPausa').textContent = pausa ? 'Reanudar' : 'Pausa'; $('#bPausa').classList.toggle('on', pausa); };
  $('#selVel').onchange = () => (vel = +$('#selVel').value);
  $('#bReini').onclick = () => nuevoModelo();
  $('#bCal').onclick = () => { const alta = !$('#bCal').classList.contains('on'); $('#bCal').classList.toggle('on', alta); $('#bCal').textContent = alta ? 'Calidad alta' : 'Calidad baja'; Escena.calidad(alta); };
  $('#abrirPanel').onclick = () => abrirPanel(tabActiva); $('#pcerrar').onclick = cerrarPanel;
  $('#tabs').innerHTML = TABS.map(([k, t]) => `<button data-t="${k}">${t}</button>`).join('');
  $$('#tabs button').forEach((b) => (b.onclick = () => mostrarTab(b.dataset.t)));
  $('#bXls').onclick = exportarExcel; $('#rec').onclick = grabar;
  Escena.onClick = (d) => { if (d && d.tipo === 'maquina') { maqSel = d.i; abrirPanel('planta'); } };
  const alto = () => document.documentElement.style.setProperty('--top', $('#top').offsetHeight + 'px');
  addEventListener('resize', () => { Escena.redimensionar(); alto(); }); alto();
}

/* etiquetas HTML sobre el 3D */
const labsEl = {};
const DESTINO = { envasado: 'envasado', despacho: 'despacho', elaboracion: 'elaboracion', servicios: 'servicios', linea: 'llenadora' };
function etiquetas() {
  if ($('#labs').style.display === 'none') return;
  const techos = Escena.techosVisibles;
  for (const e of Escena.etiquetas()) {
    let el = labsEl[e.id];
    if (!el) { el = document.createElement('div'); el.className = 'lab' + (e.area === 'linea' ? ' linea' : ''); el.textContent = e.texto; el.dataset.ay = e.id.startsWith('maq') ? 'maq:' + e.id.slice(3) : 'z_' + e.id; el.onclick = () => { if (e.id.startsWith('maq')) { maqSel = +e.id.slice(3); abrirPanel('planta'); } else Escena.vista(DESTINO[e.area] === 'envasado' ? 'envasado' : DESTINO[e.area]); }; $('#labs').appendChild(el); labsEl[e.id] = el; }
    const ver = e.visible && (e.area === 'linea' ? (!techos && e.d < 140) : e.d < 650) && !['pie', 'paseo'].includes(Escena.modoCamara()) && !(e.area === 'linea' && window.EXTRAS && EXTRAS.calorOn);
    el.style.display = ver ? '' : 'none'; if (ver) { el.style.left = e.x + 'px'; el.style.top = e.y + 'px'; }
  }
}

/* ---------------- grabación de video ---------------- */
let rec = null, recCanvas = null, recCtx = null;
function grabar() {
  if (rec) { rec.stop(); return; }
  if (!window.MediaRecorder) { alert('Este navegador no permite grabar video. Usa Chrome o Edge.'); return; }
  const gl = Escena.canvas(); recCanvas = document.createElement('canvas'); recCanvas.width = gl.width; recCanvas.height = gl.height; recCtx = recCanvas.getContext('2d');
  const stream = recCanvas.captureStream(30), tipo = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const partes = []; rec = new MediaRecorder(stream, tipo ? { mimeType: tipo, videoBitsPerSecond: 8e6 } : {});
  rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
  rec.onstop = () => { const url = URL.createObjectURL(new Blob(partes, { type: 'video/webm' })); const a = document.createElement('a'); a.href = url; a.download = 'PEB_Simulacion_3D.webm'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); rec = null; $('#rec').classList.remove('on'); $('#rec').textContent = '● Grabar'; };
  rec.start(500); $('#rec').classList.add('on'); $('#rec').textContent = '■ Detener y guardar';
}
function cuadroVideo() {
  if (!rec) return; const gl = Escena.canvas(), g = recCtx, W = recCanvas.width, H = recCanvas.height, s = W / 1600;
  if (recCanvas.width !== gl.width || recCanvas.height !== gl.height) return;
  g.drawImage(gl, 0, 0);
  g.fillStyle = 'rgba(7,19,33,0.82)'; g.fillRect(0, 0, W, 54 * s); g.fillStyle = '#f3ba66'; g.font = `700 ${24 * s}px Segoe UI`; g.fillText('PEB · Simulación 3D de planta', 18 * s, 35 * s);
  g.fillStyle = '#eef4f9'; g.font = `600 ${18 * s}px Segoe UI`; const k = kpisVivos();
  g.textAlign = 'right'; g.fillText(`${horaTurno(M.t)} · ${fmt(M.cajasProd)} cajas · OEE ${fmt(100 * k.oee, 1)} % · cola ${M.cola.length} camiones`, W - 18 * s, 34 * s); g.textAlign = 'left';
  if (paso >= 0) { const st = window.RECORRIDO[paso], txt = st.texto.replace(/<[^>]+>/g, ''); g.fillStyle = 'rgba(11,27,44,0.9)'; const bh = 130 * s; g.fillRect(W * 0.12, H - bh - 20 * s, W * 0.76, bh);
    g.fillStyle = '#f3ba66'; g.font = `700 ${22 * s}px Segoe UI`; g.fillText(st.titulo, W * 0.12 + 18 * s, H - bh + 12 * s);
    g.fillStyle = '#e3edf5'; g.font = `${16 * s}px Segoe UI`; let lin = '', y = H - bh + 42 * s;
    for (const w of txt.split(' ')) { if (g.measureText(lin + w).width > W * 0.72) { g.fillText(lin, W * 0.12 + 18 * s, y); lin = ''; y += 22 * s; if (y > H - 26 * s) break; } lin += w + ' '; } g.fillText(lin, W * 0.12 + 18 * s, y); }
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = `600 ${11 * s}px Segoe UI`; g.textAlign = 'right'; g.fillText('ESCENA ILUSTRATIVA · PARÁMETROS SUPUESTOS', W - 14 * s, H - 10 * s); g.textAlign = 'left';
}

/* ---------------- exportar a Excel ---------------- */
async function exportarExcel() {
  const b = $('#bXls'); b.disabled = true; b.textContent = 'Preparando…';
  try {
    if (!R6.terminal) await correrTerminal(); if (!R6.escenarios) await correrEscenarios(); if (!R6.noterminal) await correrNoTerminal();
    const wb = XLSX.utils.book_new(), hoja = (nombre, filas, anchos) => { const ws = XLSX.utils.aoa_to_sheet(filas); if (anchos) ws['!cols'] = anchos.map((w) => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, nombre); };
    const p = PEB.PARAMETROS_BASE;
    hoja('Portada', [['Simulación 3D de la planta PEB (ilustrativa)'], ['Optimización Empresarial III · Universidad Privada del Valle'], ['Autor', window.AUTOR], ['Exportado', new Date().toLocaleString('es-BO')], [], ['Parámetros supuestos con fines didácticos; no son datos reales de la PEB.'], ['Generador: Blum-Blum-Shub, p = 20543, q = 20663, X0 = 1886.']], [44, 60]);
    hoja('Parámetros', [['Estación', 'Velocidad (cajas/min)', 'Tránsito (min)', 'Falla', 'Parámetro 1', 'Parámetro 2', 'Reparación', 'Parámetro 1', 'Parámetro 2', 'Buffer de salida (cajas)'],
      ...PEB.ESTACIONES.map((e, i) => [e.nombre, 1 / e.s, e.T, e.falla[0], e.falla[0] === 'weib' ? p.llenadoraK : e.falla[1], e.falla[0] === 'weib' ? p.llenadoraEta : '', e.rep[0], e.rep[0] === 'llog' ? p.reparacion[0] : e.rep[1], e.rep[0] === 'llog' ? p.reparacion[1] : (e.rep[2] ?? ''), PEB.BUFFERS[i]]),
      [], ['Despacho', 'Valor'], ['Media entre llegadas de camiones C1 (min)', p.llegadaCamion], ['Carga C2 media (min)', p.carga[0]], ['Carga C2 desviación (min)', p.carga[1]], ['Andenes', p.andenes], ['Montacargas de despacho', p.montacargasDespacho], ['Montacargas internos', p.montacargasInternos], ['Cajas por pallet', p.cajasPorPallet], ['Stock inicial (cajas)', p.stockInicial],
      [], ['Escenario', 'Cambios'], ...Object.values(PEB.ESCENARIOS).map((e) => [e.nombre, JSON.stringify(e.cambios)])], [40, 18, 14, 8, 12, 12, 11, 12, 12, 22]);
    hoja('Variables U4-U5', [['Variable', 'Descripción', 'Distribución', 'Validación U4', 'Método U5', 'Uso'], ...VARIABLES.map((v) => [v.id, v.nombre, v.dist, v.prueba, v.metodo, v.uso])], [8, 36, 44, 42, 28, 46]);
    const g = new PEB.BBS(1886), r = []; for (let i = 0; i < 200; i++) r.push(g.r());
    const pr = PEB.pruebasU3(r);
    hoja('Generador BBS U2-U3', [['i', 'r_i'], ...r.map((v, i) => [i + 1, v]), [], ['Prueba', 'Estadístico', 'Límite inferior', 'Límite superior', 'Decisión'], ...pr.map((x) => [x.prueba, x.est, x.lim[0], x.lim[1], x.ok ? 'No se rechaza H0' : 'Se rechaza H0'])], [34, 14, 16, 16, 18]);
    const T = R6.terminal, cols = ['replica', 'lotes', 'lqLlenadora', 'wqLlenadora', 'usoMontInt', 'usoDespacho', 'colaMedia', 'hl', 'cajas', 'botellas', 'oee', 'disponibilidad', 'rendimiento', 'calidad', 'paradasLlenadora', 'minParadaLlenadora', 'rechazoEBI', 'rechazoFBI', 'camionesAtendidos', 'esperaCamion', 'colaMax', 'stockFinal', 'eventos'];
    hoja('Réplicas turno', [[`Escenario: ${PEB.ESCENARIOS[T.esc].nombre} · ${T.r} réplicas de 8 h · ${T.datos ? 'datos cargados' : 'distribuciones teóricas'} · semilla ${T.semilla}`], [...cols, ...PEB.ESTACIONES.map((e) => 'ρ ' + e.nombre)], ...T.res.map((x) => [...cols.map((c) => x[c]), ...x.maquinas.map((m) => m.rho)])], cols.map(() => 13));
    hoja('Producción por hora', [['Hora', ...T.res.map((x) => 'Réplica ' + x.replica)], ...T.res[0].serieHora.map((_, h) => [h + 1, ...T.res.map((x) => x.serieHora[h] ? x.serieHora[h].hl : '')])], [8, ...T.res.map(() => 12)]);
    const icRows = []; for (const k of Object.keys(KPI)) { const ic = PEB.intervalo(T.res.map((x) => valorKpi(x, k)), T.conf); icRows.push([KPI[k][0], KPI[k][1], ic.r, ic.media, ic.S, ic.t, ic.hA, ic.A[0], ic.A[1], ic.hB, ic.B[0], ic.B[1]]); }
    hoja('Intervalos de confianza', [[`Confianza ${T.conf}`], ['Indicador', 'Unidad', 'r', 'Media', 'S', 't(α/2, r−1)', 'Semiancho A', 'IC A inferior', 'IC A superior', 'Semiancho B (Tchebycheff)', 'IC B inferior', 'IC B superior'], ...icRows], [30, 8, 5, 12, 12, 12, 12, 12, 12, 16, 12, 12]);
    const N = R6.noterminal, y = N.serie.map((h) => h.cajas), L = Math.min(cfg6.cal, y.length - 2), np = Math.min(cfg6.piloto, y.length - L), S = PEB.desv(y.slice(L, L + np)), lr = PEB.longitudReplica(S, cfg6.e, cfg6.conf, np);
    hoja('Longitud de réplica', [['Hora', 'Cajas', 'hL', 'Uso'], ...N.serie.map((h, k) => [h.hora, h.cajas, h.hl, k < L ? 'Calentamiento' : k < L + np ? 'Piloto' : '']), [], ['Calentamiento (h)', L], ["Piloto n'", np], ['S piloto', S], ['e', cfg6.e], ['Confianza', cfg6.conf], ['Z', lr.z], ['t', lr.t], ['n con Z', lr.nz, lr.Nz], ['n con t', lr.nt, lr.Nt], ['n con Tchebycheff', lr.nc, lr.Nc]], [18, 10, 10, 14]);
    const Z = R6.escenarios, filasE = [['Escenario', 'Réplica', 'hL', 'Cajas', 'OEE', 'Wq camiones (min)', 'Cola máx.', 'Stock final']];
    for (const [c, rs] of Object.entries(Z.res)) for (const x of rs) filasE.push([PEB.ESCENARIOS[c].nombre, x.replica, x.hl, x.cajas, x.oee, x.esperaCamion, x.colaMax, x.stockFinal]);
    filasE.push([], ['Diferencia con A', 'Indicador', 'Media', 'IC inferior', 'IC superior', 'Significativa']);
    for (const c of Object.keys(Z.res).filter((c) => c !== 'base')) for (const k of ['hl', 'esperaCamion']) { const ic = PEB.intervalo(Z.res[c].map((x, j) => valorKpi(x, k) - valorKpi(Z.res.base[j], k)), Z.conf); filasE.push([PEB.ESCENARIOS[c].nombre + ' − A', KPI[k][0], ic.media, ic.A[0], ic.A[1], ic.A[0] > 0 || ic.A[1] < 0 ? 'Sí' : 'No']); }
    hoja('Escenarios', filasE, [44, 22, 12, 10, 10, 16, 10, 12]);
    const vivo = M.resultados ? null : null; void vivo;
    if (R6.propio) { const P = R6.propio, fP = [['Tu escenario (U6)', JSON.stringify(P.extra)], [`r = ${P.r}, confianza ${P.conf}, números aleatorios comunes`], [], ['Réplica', 'hL A', 'hL propio', 'Δ hL', 'Wq A', 'Wq propio', 'Δ Wq', 'Stock final A', 'Stock final propio'], ...P.base.map((a, j) => { const b2 = P.prop[j]; return [j, a.hl, b2.hl, b2.hl - a.hl, a.esperaCamion, b2.esperaCamion, b2.esperaCamion - a.esperaCamion, a.stockFinal, b2.stockFinal]; }), [], ['Indicador', 'Media A', 'Media propio', 'Δ media', 'IC inferior', 'IC superior', 'Significativa']];
      for (const [k, nom] of KPI_P) { const ic = PEB.intervalo(P.prop.map((x, j) => valorKpi(x, k) - valorKpi(P.base[j], k)), P.conf); fP.push([nom, PEB.media(P.base.map((x) => valorKpi(x, k))), PEB.media(P.prop.map((x) => valorKpi(x, k))), ic.media, ic.A[0], ic.A[1], ic.A[0] > 0 || ic.A[1] < 0 ? 'Sí' : 'No']); }
      hoja('Tu escenario', fP, [34, 12, 12, 12, 12, 12, 12, 14, 16]); }
    hoja('Planta en vivo', [['Reloj (min)', M.t], ['Cajas producidas', M.cajasProd], ['hL conformes', M.mlOK / 1e5], ['Camiones atendidos', M.atendidos], ['Stock (cajas)', M.stock], [], ['Máquina', 'Cajas procesadas', 'Fallas', '% procesando', '% sin cajas', '% bloqueada', '% en falla'], ...M.m.map((mq) => { const pc = pctEstados(mq); return [mq.def.nombre, mq.procesadas, mq.fallas, ...pc.map((x) => 100 * x)]; }), [], ['Bitácora', 'Hora', 'Evento'], ...M.bitacora.map((b2) => ['', horaTurno(b2.t), b2.texto])], [34, 16, 10, 14, 14, 14, 14]);
    if (window.PROY) PROY.hojasExcel(hoja, wb);
    XLSX.writeFile(wb, 'PEB_Simulacion_3D_resultados.xlsx');
  } catch (e) { console.error(e); alert('No se pudo exportar: ' + e.message); }
  b.disabled = false; b.textContent = 'Exportar a Excel';
}

/* ---------------- bucle principal ---------------- */
let tPrev = performance.now(), tHud = 0;
function cuadro(now) {
  const dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now;
  if (!pausa) {
    const lim = turnoMax > 0 ? turnoMax : Infinity;
    if (M.t < lim) M.avanzarHasta(Math.min(M.t + dt * vel, lim));
    if (M.t >= lim - 1e-9 && !finTurnoHecho) { finTurnoHecho = true; hud(); if (window.PROY) PROY.finTurno(); }
    if (window.PROY) PROY.muestrear();
  }
  Escena.tick(dt, M, pausa ? 0 : vel);
  cuadroVideo();
  etiquetas();
  tHud += dt; if (tHud > 0.4) { tHud = 0; hud(); if ($('#panel').classList.contains('open') && VIVOS[tabActiva]) RENDER[tabActiva](); }
  requestAnimationFrame(cuadro);
}
window.addEventListener('DOMContentLoaded', () => {
  Escena.init($('#c3d')); nuevoModelo(); enlazar(); hud(); requestAnimationFrame(cuadro);
  for (const id of ['focoUI', 'fundido']) { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); }
  setInterval(pintarFocoUI, 200); setInterval(relojTour, 1000);
  window.APP = { M: () => M, get pausa() { return pausa; }, set pausa(v) { pausa = v; $('#bPausa').textContent = v ? 'Reanudar' : 'Pausa'; $('#bPausa').classList.toggle('on', v); },
    UI: { fmt, COL, lienzo, ejes, linea, leyenda, marcas }, DATOS, extraGlobal, nuevoModelo, hud, exportarExcel, get enTour() { return paso >= 0; }, get escenario() { return escenario; }, nombreEscenario, renderVariables, renderU6, valorKpi, KPI, get cfg6() { return cfg6; },
    get usarDatos() { return usarDatos; }, set usarDatos(v) { usarDatos = v; }, get semilla() { return semillaUsuario; }, set semilla(v) { semillaUsuario = v; },
    get replicaViva() { return replicaViva; }, set replicaViva(v) { replicaViva = v; }, get turnoMax() { return turnoMax; }, set turnoMax(v) { turnoMax = v; finTurnoHecho = M.t >= v && v > 0; }, get tabActiva() { return tabActiva; }, kpis: kpisVivos, cuelloBotella, aplicarPropio, correrPropio, get cfgP() { return cfgP; }, set cfgP(v) { cfgP = v; }, verMaquina: (i) => { maqSel = i; abrirPanel('planta'); }, irPaso, salirTour, abrirPanel, mostrarTab, R6, correrTerminal, correrEscenarios, correrNoTerminal, renderU6, get sub() { return subU6; }, set sub(v) { subU6 = v; } };
});
})();
