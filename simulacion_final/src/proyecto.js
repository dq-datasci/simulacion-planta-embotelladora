/* =====================================================================
   Proyecto final · funciones pedidas por la guía del docente
   Fase I   «Datos cargados»: archivos .csv/.txt por variable, remuestreo empírico, x̄ y S automáticos,
            histograma frente a la densidad teórica.
   Fase II  Parada automática del turno (T = 480 min) y resumen del turno.
   Fase III Normalidad (Shapiro-Wilk), r necesario para el margen e, validación teórico vs. datos cargados.
   Fase IV  Costos de los escenarios de mejora.
   Mejora 5 Tablero «Resumen global de planta» (ρ, Lq, Wq de todas las áreas, en vivo).
   Mejora 1 Hojas de Excel: Resumen, Tiempos de servicio, Tiempos de espera, Cola por minuto.
   ===================================================================== */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (v, d = 0) => (v === null || v === undefined || !isFinite(v) ? '—' : Number(v).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d }));
const APP = () => window.APP;
const media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const desv = (x) => { if (x.length < 2) return 0; const m = media(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };

/* ---------------- Fase I · variables que admiten datos cargados ---------------- */
const lnG = (z) => { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = z, t = z + 5.5; t -= (z + 0.5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log(2.5066282746310005 * s / z); };
const gam = (z) => Math.exp(lnG(z));
const sLog = Math.log(1 + (6 / 15) ** 2), mLog = Math.log(15) - sLog / 2;
const bLL = Math.PI / 2.71;
const VARS = [
  { k: 'tbfLlen', area: 'Llenadora-coronadora', nombre: 'Tiempo entre fallas (C4)', dist: 'Weibull (k = 1,6; η = 150 min)', metodo: 'Transformada inversa', archivo: 'llenadora_tiempo_entre_fallas',
    media: 150 * gam(1 + 1 / 1.6), sd: 150 * Math.sqrt(gam(1 + 2 / 1.6) - gam(1 + 1 / 1.6) ** 2), pdf: (x) => (x <= 0 ? 0 : (1.6 / 150) * (x / 150) ** 0.6 * Math.exp(-((x / 150) ** 1.6))) },
  { k: 'repLlen', area: 'Llenadora-coronadora', nombre: 'Tiempo de reparación (C3)', dist: 'Log-logística (α = 2,71; β = 10,68 min)', metodo: 'Transformada inversa', archivo: 'llenadora_tiempo_reparacion',
    media: 10.68 * bLL / Math.sin(bLL), sd: 10.68 * Math.sqrt(2 * bLL / Math.sin(2 * bLL) - (bLL / Math.sin(bLL)) ** 2), pdf: (x) => { if (x <= 0) return 0; const a = 2.71, b = 10.68, z = (x / b) ** a; return (a / b) * (x / b) ** (a - 1) / (1 + z) ** 2; } },
  { k: 'repLav', area: 'Lavadora de botellas', nombre: 'Tiempo de reparación', dist: 'Lognormal (media 15; desv. 6 min)', metodo: 'Box-Muller + exponencial', archivo: 'lavadora_tiempo_reparacion',
    media: 15, sd: 6, pdf: (x) => (x <= 0 ? 0 : Math.exp(-((Math.log(x) - mLog) ** 2) / (2 * sLog)) / (x * Math.sqrt(2 * Math.PI * sLog))) },
  { k: 'repPal', area: 'Paletizadora', nombre: 'Despeje manual de atascos', dist: 'Triangular (1; 3; 8 min)', metodo: 'Transformada inversa por tramos', archivo: 'paletizadora_despeje_atascos',
    media: 4, sd: Math.sqrt((1 + 64 + 9 - 8 - 3 - 24) / 18), pdf: (x) => (x < 1 || x > 8 ? 0 : x <= 3 ? 2 * (x - 1) / (7 * 2) : 2 * (8 - x) / (7 * 5)) },
  { k: 'viaje', area: 'Montacargas internos', nombre: 'Viaje paletizadora → almacén', dist: 'Erlang (k = 2; media 1,8 min)', metodo: 'Convolución (suma de 2 exponenciales)', archivo: 'montacargas_tiempo_viaje',
    media: 1.8, sd: 1.8 / Math.SQRT2, pdf: (x) => { const l = 2 / 1.8; return x <= 0 ? 0 : l * l * x * Math.exp(-l * x); } },
  { k: 'carga', area: 'Despacho y andenes', nombre: 'Carga de un camión (C2)', dist: 'Normal (μ = 11,97; σ = 1,01 min)', metodo: 'Box-Muller', archivo: 'despacho_tiempo_carga',
    media: 11.97, sd: 1.01, pdf: (x) => Math.exp(-((x - 11.97) ** 2) / (2 * 1.01 ** 2)) / (1.01 * Math.sqrt(2 * Math.PI)) },
];
function claveArchivo(nombre) {
  const n = nombre.toLowerCase();
  const v = VARS.find((x) => n.includes(x.archivo)) || VARS.find((x) => n.includes(x.k.toLowerCase()));
  if (v) return v.k;
  if (n.includes('falla')) return 'tbfLlen'; if (n.includes('lavad')) return 'repLav'; if (n.includes('palet')) return 'repPal';
  if (n.includes('montac') || n.includes('viaje')) return 'viaje'; if (n.includes('carga') || n.includes('despacho')) return 'carga'; if (n.includes('repar')) return 'repLlen';
  return null;
}
const leerNumeros = (txt) => txt.split(/[\s,;]+/).filter((t) => t.trim() !== '').map((t) => Number(t)).filter((v) => isFinite(v) && v >= 0);
function cargarDatos(k, valores, archivo) {
  if (!valores.length) { aviso(`El archivo ${archivo} no tiene números válidos.`); return false; }
  APP().DATOS[k] = { valores, archivo, n: valores.length, media: media(valores), S: desv(valores), min: Math.min(...valores), max: Math.max(...valores) };
  return true;
}
async function leerArchivos(files, kFijo) {
  let ok = 0; const sin = [];
  for (const f of files) { const k = kFijo || claveArchivo(f.name); if (!k) { sin.push(f.name); continue; } if (cargarDatos(k, leerNumeros(await f.text()), f.name)) ok++; }
  if (sin.length) aviso(`No reconocí a qué variable corresponde: ${sin.join(', ')}. Cárgalo en su fila.`);
  if (ok) { APP().usarDatos = true; APP().nuevoModelo(); aviso(`${ok} archivo(s) cargado(s). La simulación en vivo se reinició usando los datos cargados (remuestreo empírico).`); }
  APP().renderVariables();
}
function seccionDatos() {
  const D = APP().DATOS, n = Object.keys(D).length, usar = APP().usarDatos;
  const filas = VARS.map((v) => { const d = D[v.k];
    return `<tr><td>${v.area}</td><td>${v.nombre}<br><small class="n">${v.dist} · ${v.metodo}</small></td><td class="r">${fmt(v.media, 2)}<br><small class="n">S ${fmt(v.sd, 2)}</small></td>
    <td>${d ? `<span class="ok">${d.archivo}</span>` : '<span class="n">—</span>'}<br><label class="btnArch">Cargar<input type="file" accept=".csv,.txt" data-k="${v.k}"></label></td>
    <td class="r">${d ? fmt(d.n) : '—'}</td><td class="r"><b>${d ? fmt(d.media, 3) : '—'}</b></td><td class="r"><b>${d ? fmt(d.S, 3) : '—'}</b></td></tr>`; }).join('');
  const caja = document.createElement('div'); caja.className = 'caja'; caja.id = 'datosCargados'; caja.dataset.ay = 'datos_cargados';
  caja.innerHTML = `<h3>Fase I · Datos cargados (remuestreo empírico)</h3>
  <p class="n">Carga los archivos .csv o .txt con tiempos de servicio (min) generados fuera del simulador (notebook: transformada inversa, Box-Muller y convolución). Se aceptan números separados por coma, espacio o línea; el encabezado se ignora. Con «Usar los datos cargados», cada vez que el modelo necesita un tiempo de esa variable toma <b>uno de los valores cargados al azar</b> (remuestreo con el generador BBS) en lugar de la distribución teórica. x̄ y S se calculan automáticamente.</p>
  <div class="fila"><label class="btnArch prim">Cargar archivos (puedes elegir los 6 juntos)<input type="file" accept=".csv,.txt" multiple id="dcMulti"></label>
  <label><input type="checkbox" id="dcUsar" ${usar ? 'checked' : ''} ${n ? '' : 'disabled'}> Usar los datos cargados en la simulación</label>${n ? '<button id="dcQuitar">Quitar datos</button>' : ''}</div>
  <div class="tabla-ancha"><table class="t"><tr><th>Área</th><th>Variable · distribución teórica · método</th><th class="r">x̄ teórica</th><th>Archivo</th><th class="r">n</th><th class="r">x̄ cargada</th><th class="r">S cargada</th></tr>${filas}</table></div>
  <p class="n">${n ? `${n} de 6 variables con datos cargados · ${usar ? '<b class="ok">la simulación los está usando</b>' : 'la simulación usa las distribuciones teóricas'}.` : 'Sin datos cargados: la simulación usa las distribuciones teóricas.'}</p>
  <div class="histos">${VARS.filter((v) => D[v.k]).map((v) => `<canvas class="graf" id="hd_${v.k}"></canvas>`).join('')}</div>`;
  $('#pcuerpo').prepend(caja);
  $('#dcMulti').onchange = (e) => leerArchivos([...e.target.files]);
  $$('#datosCargados input[data-k]').forEach((i) => (i.onchange = (e) => leerArchivos([...e.target.files], i.dataset.k)));
  const u = $('#dcUsar'); if (u) u.onchange = () => { APP().usarDatos = u.checked; APP().nuevoModelo(); APP().renderVariables(); };
  const q = $('#dcQuitar'); if (q) q.onclick = () => { for (const k of Object.keys(APP().DATOS)) delete APP().DATOS[k]; APP().usarDatos = false; APP().nuevoModelo(); APP().renderVariables(); };
  for (const v of VARS) if (D[v.k]) histoDatos($('#hd_' + v.k), D[v.k], v);
}
function histoDatos(cv, d, v) {
  const { lienzo, ejes, linea, leyenda, COL } = APP().UI, c = lienzo(cv, 190), x = d.valores;
  const lo = Math.max(0, Math.min(...x)), hi = Math.min(Math.max(...x), v.media + 6 * v.sd), nb = Math.max(8, Math.min(40, Math.round(Math.sqrt(x.length)))), bw = (hi - lo) / nb || 1;
  const ct = new Array(nb).fill(0); let dentro = 0; for (const val of x) { const k = Math.floor((val - lo) / bw); if (k >= 0 && k < nb) { ct[k]++; dentro++; } }
  const dens = ct.map((q) => q / (x.length * bw)), xs = [], ys = []; let pm = 0;
  for (let k = 0; k <= 100; k++) { const xx = lo + (hi - lo) * k / 100; xs.push(xx); const y = v.pdf(xx); ys.push(y); if (isFinite(y)) pm = Math.max(pm, y); }
  const A = ejes(c, lo, hi, 0, Math.max(...dens, pm) * 1.15, { titulo: `${v.area} · ${v.nombre}: n = ${fmt(d.n)}, x̄ = ${fmt(d.media, 2)}, S = ${fmt(d.S, 2)}`, xlab: 'minutos', fy: (y) => (y < 0.01 ? y.toExponential(0) : y.toFixed(2)) });
  c.g.fillStyle = COL.azul + 'b0'; dens.forEach((q, k) => { const a = A.X(lo + k * bw), b = A.X(lo + (k + 1) * bw); c.g.fillRect(a + 0.5, A.Y(q), b - a - 1, A.Y(0) - A.Y(q)); });
  linea(c.g, xs, ys.map((y) => Math.min(y, A.y1)), A.X, A.Y, COL.naranja, 2.2);
  leyenda(c, [['Datos cargados (histograma)', COL.azul], [`Densidad teórica: ${v.dist}`, COL.naranja]], 30);
  if (dentro < x.length) { c.g.fillStyle = COL.suave; c.g.textAlign = 'right'; c.g.fillText(`${x.length - dentro} valores extremos fuera del gráfico`, c.w - 14, 44); }
}

/* ---------------- Fase II · parada automática y fin del turno ---------------- */
let serieMin = [], ultMin = -1;
function alReiniciar() { serieMin = []; ultMin = -1; const m = $('#modalFin'); if (m) m.remove(); }
function muestrear() {
  const M = APP().M(), t = Math.floor(M.t); if (t <= ultMin) return;
  for (let k = ultMin + 1; k <= t && serieMin.length < 20000; k++) serieMin.push([k, M.cola.length, M.b[2].n, M.b[2].cap, Math.floor(M.stock / M.p.cajasPorPallet), M.palletsFormados, ['Procesando', 'Sin cajas', 'Bloqueada', 'En falla'][M.m[3].estado]]);
  ultMin = t;
}
function foto() {
  const M = APP().M(), T = Math.max(M.t, 1e-9), p = M.p;
  const areas = M.m.map((mq, i) => {
    const te = mq.tEstado.slice(); te[mq.estado] += M.t - mq.desde; const pct = te.map((x) => x / T);
    let Lq = 0, Wq = 0; if (i > 0) { const b = M.b[i - 1], a = b.area + b.n * (M.t - b.ult), ent = mq.procesadas + mq.dentro.length - mq.cabeza; Lq = a / T; Wq = ent ? a / ent : 0; }
    return { nombre: `${i + 1}. ${mq.def.nombre}`, estado: mq.estado, rho: pct[0], pct, Lq, Wq, uq: 'cajas', proc: mq.procesadas, fallas: mq.fallas, i };
  });
  const mi = ((M.areaMI || 0) + (p.montacargasInternos - M.montInt.libres) * (M.t - (M.ultMI || 0))) / (p.montacargasInternos * T);
  const de = ((M.areaDes || 0) + (p.montacargasDespacho - M.montDesLibres) * (M.t - (M.ultDes || 0))) / (p.montacargasDespacho * T);
  const lqC = (M.areaCola + M.cola.length * (M.t - M.ultCola)) / T, wqC = M.esperas.length ? media(M.esperas) : 0;
  areas.push({ nombre: `Montacargas internos (${p.montacargasInternos})`, rho: mi, Lq: null, Wq: null, uq: '', proc: M.palletsFormados, i: 9, ocupados: p.montacargasInternos - M.montInt.libres });
  areas.push({ nombre: `Despacho (${p.montacargasDespacho} montacargas, ${p.andenes} andenes)`, rho: de, Lq: lqC, Wq: wqC, uq: 'camiones', proc: M.atendidos, i: 10, ocupados: p.montacargasDespacho - M.montDesLibres });
  return { t: M.t, areas, lotes: M.palletsFormados, cajas: M.cajasProd, hl: M.mlOK / 1e5, k: APP().kpis(), atendidos: M.atendidos, cola: M.cola.length, stock: M.stock };
}
/* cuello de botella de la LÍNEA (máquinas + montacargas internos); el despacho es otro subsistema que depende de la demanda */
function cuello(F) { let iR = 0, iW = 0; F.areas.forEach((a, i) => { if (i < 10 && a.rho > F.areas[iR].rho) iR = i; if (i < 10 && (a.Wq || 0) > (F.areas[iW].Wq || 0)) iW = i; }); return { iR, iW }; }
function finTurno() {
  const F = foto(), r = APP().replicaViva + 1, cb = cuello(F), ll = F.areas[3];
  if (APP().enTour) {   // durante la exposición no se congela la planta: empieza el turno siguiente (nueva réplica)
    aviso(`Fin del turno (réplica ${r}): ${fmt(F.lotes)} lotes · ${fmt(F.cajas)} cajas. Empieza la réplica ${r + 1}.`);
    APP().replicaViva = r; APP().nuevoModelo(); return;
  }
  APP().pausa = true;
  const m = document.createElement('div'); m.id = 'modalFin'; m.className = 'modal';
  m.innerHTML = `<div class="ventana" data-ay="fin_turno"><div class="vcab"><h3>Fin del turno · réplica ${r} · T = ${fmt(APP().turnoMax)} min</h3><button class="cerrar" id="mfX">✕</button></div>
  <p class="n">La simulación se detuvo sola al llegar a T (simulación terminal). Escenario: <b>${APP().nombreEscenario()}</b> · datos de entrada: <b>${APP().usarDatos && Object.keys(APP().DATOS).length ? 'datos cargados' : 'distribuciones teóricas'}</b> · semilla ${APP().semilla}.</p>
  <div class="kgrid">${[['Lotes producidos (pallets)', fmt(F.lotes)], ['Cajas · hL', `${fmt(F.cajas)} · ${fmt(F.hl, 1)}`], ['OEE de la llenadora', fmt(100 * F.k.oee, 1) + ' %'], ['ρ llenadora', fmt(100 * ll.rho, 1) + ' %'],
    ['Lq · Wq llenadora', `${fmt(ll.Lq, 1)} cajas · ${fmt(ll.Wq, 2)} min`], ['Camiones atendidos', fmt(F.atendidos)], ['Lq · Wq camiones', `${fmt(F.areas[10].Lq, 2)} · ${fmt(F.areas[10].Wq, 2)} min`], ['Mayor utilización ρ', `${F.areas[cb.iR].nombre.replace(/^\d+\. /, '')} (${fmt(100 * F.areas[cb.iR].rho, 1)} %)`]]
    .map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>
  <p class="n">Para estimar con rigor se necesitan r réplicas independientes: panel U6 → «Réplicas terminales» las corre todas sin dibujar el 3D.</p>
  <div class="fila"><button class="prim" id="mfSig">Siguiente turno (réplica ${r + 1})</button><button id="mfRep">Repetir este turno</button><button id="mfRes">Resumen global</button><button id="mfXls">Exportar a Excel</button><button id="mfSeg">Seguir sin límite</button></div></div>`;
  document.body.appendChild(m);
  const cerrar = () => m.remove();
  $('#mfX').onclick = cerrar;
  $('#mfSig').onclick = () => { APP().replicaViva = r; APP().nuevoModelo(); APP().pausa = false; };
  $('#mfRep').onclick = () => { APP().nuevoModelo(); APP().pausa = false; };
  $('#mfRes').onclick = () => { cerrar(); abrirResumen(); };
  $('#mfXls').onclick = () => APP().exportarExcel();
  $('#mfSeg').onclick = () => { APP().turnoMax = 0; $('#inTurno').value = 0; cerrar(); APP().pausa = false; };
}

/* ---------------- Mejora 5 · Resumen global de planta ---------------- */
let resTimer = null;
function abrirResumen() {
  let m = $('#resGlobal'); if (m) { m.remove(); clearInterval(resTimer); $('#bResumen').classList.remove('on'); return; }
  m = document.createElement('div'); m.id = 'resGlobal'; m.className = 'modal suave';
  m.innerHTML = `<div class="ventana ancha" data-ay="resumen_global"><div class="vcab"><h3>Resumen global de planta (en vivo)</h3><button class="cerrar" id="rgX">✕</button></div><div id="rgCuerpo"></div></div>`;
  document.body.appendChild(m); $('#bResumen').classList.add('on');
  $('#rgX').onclick = abrirResumen; m.onclick = (e) => { if (e.target === m) abrirResumen(); };
  pintarResumen(); resTimer = setInterval(pintarResumen, 500);
}
function pintarResumen() {
  const c = $('#rgCuerpo'); if (!c) return; const F = foto(), cb = cuello(F), ec = ['#2ecc71', '#f2c230', '#3c8dde', '#e74c3c'], en = ['Procesando', 'Sin cajas', 'Bloqueada', 'En falla'];
  const filas = F.areas.map((a, i) => `<tr class="${i === cb.iR ? 'cb' : ''}"><td>${a.nombre}</td><td style="color:${a.estado !== undefined ? ec[a.estado] : 'var(--mu)'}">${a.estado !== undefined ? en[a.estado] : `${a.ocupados} ocupados`}</td>
    <td class="r ${i === cb.iR ? 'rojo' : ''}"><div class="rbar"><i style="width:${100 * a.rho}%;background:${i === cb.iR ? '#e74c3c' : '#6fb6ff'}"></i></div>${fmt(100 * a.rho, 1)} %</td>
    <td class="r">${a.pct ? fmt(100 * a.pct[2], 1) + ' %' : '—'}</td><td class="r">${a.pct ? fmt(100 * a.pct[1], 1) + ' %' : '—'}</td><td class="r">${a.pct ? fmt(100 * a.pct[3], 1) + ' %' : '—'}</td>
    <td class="r">${a.Lq === null ? '—' : fmt(a.Lq, a.uq === 'camiones' ? 2 : 1) + ' ' + a.uq}</td><td class="r ${i === cb.iW ? 'rojo' : ''}">${a.Wq === null ? '—' : fmt(a.Wq, 2)}</td><td class="r">${fmt(a.proc)}</td></tr>`).join('');
  c.innerHTML = `<p class="n">Reloj t = ${fmt(F.t, 1)} min · réplica ${APP().replicaViva + 1} · ${APP().nombreEscenario()} · ${fmt(F.lotes)} lotes · ${fmt(F.cajas)} cajas · OEE ${fmt(100 * F.k.oee, 1)} %</p>
  <div class="tabla-ancha"><table class="t"><tr><th>Área</th><th>Estado ahora</th><th class="r">Utilización ρ</th><th class="r">Bloqueada</th><th class="r">Sin cajas</th><th class="r">En falla</th><th class="r">Cola Lq</th><th class="r">Espera Wq (min)</th><th class="r">Atendidos</th></tr>${filas}</table></div>
  <div class="conclusion"><b>Cuello de botella ahora:</b> ${F.areas[cb.iR].nombre.replace(/^\d+\. /, '')}, con la mayor utilización (ρ = ${fmt(100 * F.areas[cb.iR].rho, 1)} %)${cb.iW === cb.iR ? ' y la mayor espera en su cola' : `; la mayor espera la tiene ${F.areas[cb.iW].nombre.replace(/^\d+\. /, '')} (Wq = ${fmt(F.areas[cb.iW].Wq, 2)} min)`}. Las máquinas anteriores pasan tiempo <span class="c-bloq">bloqueadas</span> y las posteriores <span class="c-hambre">sin cajas</span>. El despacho (ρ = ${fmt(100 * F.areas[10].rho, 1)} %, Wq camiones ${fmt(F.areas[10].Wq, 2)} min) es otro subsistema: su carga depende de la demanda de camiones y no limita la producción de la línea.</div>
  <p class="n">ρ = fracción del tiempo procesando (máquinas) u ocupación media (montacargas). La cola de cada máquina es su cinta de entrada: Lq = cajas promedio en la cinta (área bajo la curva / t) y Wq = Lq/λ (ley de Little, λ = cajas que entraron / t). En despacho, Lq y Wq son de los camiones. En rojo: mayor ρ y mayor Wq de la línea de producción.</p>`;
}

/* ---------------- Fase III · normalidad (Shapiro-Wilk, Royston 1992) y r necesario ---------------- */
function shapiroWilk(x) {
  const n = x.length; if (n < 3 || n > 5000) return null;
  const s = x.slice().sort((a, b) => a - b), xb = media(s), ss = s.reduce((a, v) => a + (v - xb) ** 2, 0); if (!(ss > 1e-12)) return null;
  const a = new Array(n).fill(0);
  if (n === 3) { a[0] = -Math.SQRT1_2; a[2] = Math.SQRT1_2; }
  else {
    const m = []; for (let i = 1; i <= n; i++) m.push(PEB.normInv((i - 0.375) / (n + 0.25)));
    const mm = m.reduce((q, v) => q + v * v, 0), u = 1 / Math.sqrt(n), rm = Math.sqrt(mm);
    const an = m[n - 1] / rm + 0.221157 * u - 0.147981 * u ** 2 - 2.07119 * u ** 3 + 4.434685 * u ** 4 - 2.706056 * u ** 5;
    if (n > 5) {
      const an1 = m[n - 2] / rm + 0.042981 * u - 0.293762 * u ** 2 - 1.752461 * u ** 3 + 5.682633 * u ** 4 - 3.582633 * u ** 5;
      const phi = (mm - 2 * m[n - 1] ** 2 - 2 * m[n - 2] ** 2) / (1 - 2 * an ** 2 - 2 * an1 ** 2);
      for (let i = 2; i < n - 2; i++) a[i] = m[i] / Math.sqrt(phi);
      a[n - 1] = an; a[n - 2] = an1; a[0] = -an; a[1] = -an1;
    } else {
      const phi = (mm - 2 * m[n - 1] ** 2) / (1 - 2 * an ** 2);
      for (let i = 1; i < n - 1; i++) a[i] = m[i] / Math.sqrt(phi);
      a[n - 1] = an; a[0] = -an;
    }
  }
  const W = Math.min(1, (a.reduce((q, ai, i) => q + ai * s[i], 0)) ** 2 / ss);
  let p;
  if (n === 3) p = Math.max(0, Math.min(1, (6 / Math.PI) * (Math.asin(Math.sqrt(W)) - Math.asin(Math.sqrt(0.75)))));
  else if (n <= 11) { const g = -2.273 + 0.459 * n, mu = 0.544 - 0.39978 * n + 0.025054 * n * n - 0.0006714 * n ** 3, sg = Math.exp(1.3822 - 0.77857 * n + 0.062767 * n * n - 0.0020322 * n ** 3);
    const z = (-Math.log(g - Math.log(1 - W)) - mu) / sg; p = 1 - PEB.normCdf(z); }
  else { const L = Math.log(n), mu = -1.5861 - 0.31082 * L - 0.083751 * L * L + 0.0038915 * L ** 3, sg = Math.exp(-0.4803 - 0.082676 * L + 0.0030302 * L * L);
    const z = (Math.log(1 - W) - mu) / sg; p = 1 - PEB.normCdf(z); }
  return { W, p, n };
}
function htmlNormalidadYr(x, ic, nom, uni, d) {
  const sw = shapiroWilk(x), ePct = APP().cfg6.ePct, e = Math.abs(ic.media) * ePct / 100;
  const rN = e > 0 && ic.S > 0 ? Math.ceil((ic.t * ic.S / e) ** 2 - 1e-9) : null, cumple = rN !== null && rN <= ic.r;
  return `<h4>Normalidad de los ${ic.r} valores y número de réplicas</h4><canvas class="graf" id="gT3"></canvas>
  <div class="formula" data-ay="normalidad">${sw ? `Shapiro-Wilk: W = ${fmt(sw.W, 4)}, p = ${fmt(sw.p, 3)} → ${sw.p > 0.05 ? '<b>no se rechaza</b> la normalidad (α = 0,05): el IC con t de Student es apropiado.' : '<b>se rechaza</b> la normalidad (α = 0,05): conviene apoyarse en el IC de Tchebycheff, que no la supone.'}` : 'Shapiro-Wilk: no aplica (todos los valores son iguales).'}<br>
  Margen de error deseado: e = ${fmt(ePct, 1)} % de x̄ = ${fmt(e, d + 1)} ${uni}. Réplicas necesarias: r* = (t<sub>α/2, r−1</sub>·S/e)² = (${fmt(ic.t, 3)}·${fmt(ic.S, d + 1)}/${fmt(e, d + 1)})² = ${rN === null ? '—' : fmt((ic.t * ic.S / e) ** 2, 2)} → <b>r* = ${rN === null ? '—' : rN}</b><br>
  <small>${rN === null ? '' : cumple ? `Con r = ${ic.r} se cumple el margen: el semiancho del IC es ${fmt(ic.hA, d + 1)} ≤ e = ${fmt(e, d + 1)}.` : `Con r = ${ic.r} NO se cumple el margen (semiancho ${fmt(ic.hA, d + 1)} > e = ${fmt(e, d + 1)}): habría que correr al menos ${rN} réplicas.`}</small></div>`;
}
function dibujarNormalidad(x, nom) {
  const cv = $('#gT3'); if (!cv) return; const { lienzo, ejes, linea, leyenda, COL } = APP().UI, c = lienzo(cv, 200);
  const xb = media(x), S = desv(x), lo = Math.min(...x, xb - 3 * S), hi = Math.max(...x, xb + 3 * S), nb = Math.max(5, Math.round(Math.sqrt(x.length)) + 1), bw = (hi - lo) / nb || 1;
  const ct = new Array(nb).fill(0); for (const v of x) ct[Math.min(nb - 1, Math.max(0, Math.floor((v - lo) / bw)))]++;
  const dens = ct.map((q) => q / (x.length * bw)), xs = [], ys = []; for (let k = 0; k <= 80; k++) { const v = lo + (hi - lo) * k / 80; xs.push(v); ys.push(S > 0 ? Math.exp(-((v - xb) ** 2) / (2 * S * S)) / (S * Math.sqrt(2 * Math.PI)) : 0); }
  const A = ejes(c, lo, hi, 0, Math.max(...dens, ...ys) * 1.15, { titulo: `Histograma de «${nom}» en las réplicas frente a la normal N(x̄, S)`, fy: (y) => (y < 0.01 ? y.toExponential(0) : y.toFixed(3)) });
  c.g.fillStyle = COL.azul + 'b0'; dens.forEach((q, k) => { const a = A.X(lo + k * bw), b = A.X(lo + (k + 1) * bw); c.g.fillRect(a + 0.5, A.Y(q), b - a - 1, A.Y(0) - A.Y(q)); });
  linea(c.g, xs, ys, A.X, A.Y, COL.naranja, 2.2); leyenda(c, [['Réplicas', COL.azul], ['Normal con la x̄ y S de las réplicas', COL.naranja]], 30);
}
function htmlRhoPorArea(T) {
  const cortos = ['Desp.', 'Lav.', 'EBI', 'Llen.', 'Past.', 'Etiq.', 'FBI', 'Enc.', 'Palet.', 'Mont. int.', 'Despacho'];
  const fila = (r) => [...r.maquinas.map((m) => m.rho), r.usoMontInt, r.usoDespacho];
  const med = cortos.map((_, k) => media(T.res.map((r) => fila(r)[k]))), iMax = med.indexOf(Math.max(...med.slice(0, 10)));
  return `<details class="caja" open><summary><b>Utilización ρ (%) por área en cada réplica</b> · en rojo la mayor (cuello de botella)</summary><div class="tabla-ancha"><table class="t"><tr><th>Rép.</th>${cortos.map((c, k) => `<th class="r ${k === iMax ? 'rojo' : ''}">${c}</th>`).join('')}</tr>
  ${T.res.map((r) => `<tr><td>${r.replica}</td>${fila(r).map((v, k) => `<td class="r ${k === iMax ? 'rojo' : ''}">${fmt(100 * v, 1)}</td>`).join('')}</tr>`).join('')}
  <tr class="sum"><td>x̄</td>${med.map((v, k) => `<td class="r ${k === iMax ? 'rojo' : ''}">${fmt(100 * v, 1)}</td>`).join('')}</tr></table></div>
  <p class="n">Máquinas: % del turno procesando. Montacargas internos y despacho: ocupación media de sus servidores. El cuello de botella se busca en la línea (máquinas y montacargas internos); el despacho depende de la demanda de camiones.</p></details>`;
}

/* ---------------- Fase III · validación del modelo base: teórico vs. datos cargados ---------------- */
function htmlValidacion() {
  const n = Object.keys(APP().DATOS).length, V = APP().R6.validacion;
  return `<div class="caja" id="valCaja" data-ay="validacion"><h4>Validación del modelo base (As-Is): distribuciones teóricas vs. datos cargados</h4>
  <p class="n">Corre r réplicas del escenario elegido dos veces: con las distribuciones teóricas y con los archivos cargados (remuestreo empírico). Si los intervalos de confianza se <b>solapan</b>, no hay evidencia de que los datos cargados cambien el comportamiento del modelo: el modelo base queda validado frente a sus datos de entrada.</p>
  <div class="fila"><button class="prim" id="u6val" ${n ? '' : 'disabled'}>Validar: teórico vs. datos cargados</button>${n ? `<span class="n">${n} de 6 variables cargadas</span>` : '<span class="n">Primero carga los archivos en <b>U4·U5 Variables → Datos cargados</b>.</span>'}</div>
  <div class="prog" id="valProg"><i></i></div><div id="valOut">${V ? '' : ''}</div></div>`;
}
function enlazarValidacion() {
  const b = $('#u6val'); if (!b) return;
  b.onclick = async () => {
    b.disabled = true; const cfg = APP().cfg6, r = cfg.r, esc = cfg.esc, teo = [], emp = [], pb = $('#valProg i');
    for (let j = 0; j < r; j++) {
      teo.push(new PEB.Modelo({ replica: j, parametros: Object.assign({}, PEB.parametrosEscenario(esc), APP().extraGlobal('teorica')) }).correr());
      emp.push(new PEB.Modelo({ replica: j, parametros: Object.assign({}, PEB.parametrosEscenario(esc), APP().extraGlobal('cargados')) }).correr());
      if (pb) pb.style.width = (100 * (j + 1) / r) + '%'; await new Promise((ok) => setTimeout(ok, 0));
    }
    APP().R6.validacion = { r, conf: cfg.conf, esc, teo, emp, vars: Object.keys(APP().DATOS) }; b.disabled = false; pintarValidacion();
  };
  pintarValidacion();
}
const KV = [['lotes', 'Lotes producidos', 'lotes', 1], ['wqLlenadora', 'Wq de la llenadora', 'min', 3], ['hl', 'Producción', 'hL', 1], ['esperaCamion', 'Wq de los camiones', 'min', 3]];
function pintarValidacion() {
  const o = $('#valOut'), V = APP().R6.validacion; if (!o || !V) return; const pct = Math.round(V.conf * 100);
  const filas = KV.map(([k, nom, uni, d]) => {
    const a = PEB.intervalo(V.teo.map((x) => x[k]), V.conf), b = PEB.intervalo(V.emp.map((x) => x[k]), V.conf), sol = Math.max(a.A[0], b.A[0]) <= Math.min(a.A[1], b.A[1]);
    return { k, nom, uni, d, a, b, sol };
  });
  o.innerHTML = `<table class="t"><tr><th>Indicador</th><th class="r">Teórico x̄ [IC ${pct} %]</th><th class="r">Datos cargados x̄ [IC ${pct} %]</th><th>¿Se solapan?</th></tr>
  ${filas.map((f) => `<tr><td>${f.nom}</td><td class="r">${fmt(f.a.media, f.d)} [${fmt(f.a.A[0], f.d)} ; ${fmt(f.a.A[1], f.d)}]</td><td class="r">${fmt(f.b.media, f.d)} [${fmt(f.b.A[0], f.d)} ; ${fmt(f.b.A[1], f.d)}]</td><td>${f.sol ? '<b class="ok">Sí</b>' : '<b class="mal">No</b>'}</td></tr>`).join('')}</table>
  <canvas class="graf" id="gVal"></canvas>
  <div class="conclusion">${filas.every((f) => f.sol) ? `Los intervalos de los ${filas.length} indicadores se solapan: con r = ${V.r} réplicas no hay evidencia de diferencia entre el modelo con distribuciones teóricas y el modelo alimentado con los datos cargados (${V.vars.length} variables). <b>El modelo base queda validado</b> frente a sus datos de entrada.` : `Algunos intervalos no se solapan (${filas.filter((f) => !f.sol).map((f) => f.nom).join(', ')}): los datos cargados cambian ese indicador. Revisa el ajuste de esa variable o aumenta r antes de concluir.`}</div>`;
  const { lienzo, COL } = APP().UI, c = lienzo($('#gVal'), 40 + 46 * filas.length), g = c.g; g.font = '11px Segoe UI, sans-serif';
  filas.forEach((f, i) => {
    const lo = Math.min(f.a.A[0], f.b.A[0]), hi = Math.max(f.a.A[1], f.b.A[1]), pad = (hi - lo) * 0.15 || 1, x0 = 150, x1 = c.w - 16, X = (v) => x0 + (v - lo + pad) / (hi - lo + 2 * pad) * (x1 - x0), y = 24 + i * 46;
    g.fillStyle = COL.tinta; g.textAlign = 'left'; g.fillText(`${f.nom} (${f.uni})`, 8, y + 12);
    [[f.a, COL.azul, 'teórico', 0], [f.b, COL.naranja, 'cargados', 16]].forEach(([ic, col, t, dy]) => { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(X(ic.A[0]), y + dy + 4); g.lineTo(X(ic.A[1]), y + dy + 4); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(X(ic.media), y + dy + 4, 4, 0, 7); g.fill(); g.fillStyle = COL.suave; g.textAlign = 'left'; g.fillText(`${t} ${fmt(ic.A[0], f.d)}–${fmt(ic.A[1], f.d)}`, Math.min(X(ic.A[1]) + 6, x1 - 120), y + dy + 8); });
  });
}

/* ---------------- Fase IV · costos de los escenarios ---------------- */
const COSTO = { base: 48000, preventivo: 3600, velocidad: 7200, margen: 1920 };
let ultZ = null;
function htmlCostos(Z) { ultZ = Z; return `<div class="caja" id="costosCaja" data-ay="costos">${cuerpoCostos()}</div>`; }
function cuerpoCostos() {
  const Z = ultZ; if (!Z || !Z.res.preventivo || !Z.res.velocidad) return '';
  const pct = Math.round(Z.conf * 100), A = Z.res.base, lot = (c) => Z.res[c].map((r) => r.lotes);
  const fila = (c, nom, extra) => {
    const ic = PEB.intervalo(lot(c), Z.conf), costo = COSTO.base + extra;
    if (c === 'base') return `<tr><td>${nom}</td><td class="r">${fmt(ic.media, 1)} [${fmt(ic.A[0], 1)} ; ${fmt(ic.A[1], 1)}]</td><td class="r">—</td><td class="r">${fmt(costo)}</td><td class="r">${fmt(costo / ic.media, 1)}</td><td class="r">—</td><td class="r">—</td></tr>`;
    const d = PEB.intervalo(lot(c).map((v, j) => v - A[j].lotes), Z.conf), ben = (x) => x * COSTO.margen - extra;
    return `<tr><td>${nom}</td><td class="r">${fmt(ic.media, 1)} [${fmt(ic.A[0], 1)} ; ${fmt(ic.A[1], 1)}]</td><td class="r">${fmt(d.media, 1)} [${fmt(d.A[0], 1)} ; ${fmt(d.A[1], 1)}]</td><td class="r">${fmt(costo)}</td><td class="r">${fmt(costo / ic.media, 1)}</td>
      <td class="r">${d.media > 0 ? fmt(extra / d.media, 0) : '—'}</td><td class="r"><b>${fmt(ben(d.media))}</b><br><small class="n">[${fmt(ben(d.A[0]))} ; ${fmt(ben(d.A[1]))}]</small></td></tr>`;
  };
  const dB = PEB.intervalo(lot('preventivo').map((v, j) => v - A[j].lotes), Z.conf), dE = PEB.intervalo(lot('velocidad').map((v, j) => v - A[j].lotes), Z.conf);
  const bB = dB.media * COSTO.margen - COSTO.preventivo, bE = dE.media * COSTO.margen - COSTO.velocidad, cB = COSTO.preventivo / dB.media, cE = COSTO.velocidad / dE.media;
  const inp = (k, t) => `<label>${t} <input class="costoIn" data-k="${k}" type="number" value="${COSTO[k]}" step="100" style="width:90px"></label>`;
  return `<h4>Costo operativo y beneficio de las mejoras (supuestos editables, Bs por turno)</h4>
  <div class="fila">${inp('base', 'Costo del turno en A')}${inp('preventivo', 'Costo extra B')}${inp('velocidad', 'Costo extra E')}${inp('margen', 'Margen por lote')}</div>
  <table class="t"><tr><th>Escenario</th><th class="r">Lotes x̄ [IC ${pct} %]</th><th class="r">Δ lotes vs A [IC]</th><th class="r">Costo turno (Bs)</th><th class="r">Costo por lote</th><th class="r">Costo por lote adicional</th><th class="r">Beneficio neto incremental [rango IC]</th></tr>
  ${fila('base', 'A · Operación actual', 0)}${fila('preventivo', 'B · Mantenimiento preventivo', COSTO.preventivo)}${fila('velocidad', 'E · Llenadora a 55 cajas/min', COSTO.velocidad)}</table>
  <p class="n">Beneficio neto incremental = Δlotes × margen por lote − costo extra. El rango usa los extremos del IC de Δ lotes (números aleatorios comunes, diferencia réplica por réplica).</p>
  <div class="conclusion"><b>Decisión.</b> ${dE.media > dB.media ? 'E' : 'B'} maximiza los lotes por turno; ${cB < cE ? 'B' : 'E'} tiene el menor costo por lote adicional (Bs ${fmt(Math.min(cB, cE), 0)} frente a Bs ${fmt(Math.max(cB, cE), 0)}). Con estos supuestos, el mayor beneficio neto lo da <b>${bE > bB ? 'E' : 'B'}</b> (≈ Bs ${fmt(Math.max(bE, bB))} por turno). ${(bE > bB) !== (cB > cE) ? '' : ''}La conclusión depende de los costos supuestos: cámbialos arriba para ver si la decisión se mantiene.</div>`;
}
document.addEventListener('input', (e) => { if (e.target.classList && e.target.classList.contains('costoIn')) { COSTO[e.target.dataset.k] = +e.target.value || 0; const c = $('#costosCaja'), pos = e.target.selectionStart; c.innerHTML = cuerpoCostos(); const i = $(`#costosCaja .costoIn[data-k="${e.target.dataset.k}"]`); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (er) { /* number */ } } } });

/* ---------------- Mejora 1 · hojas de Excel de la guía ---------------- */
function hojasExcel(hoja, wb) {
  const M = APP().M(), F = foto(), cb = cuello(F);
  hoja('Resumen', [['Resumen del turno simulado en vivo'], ['Escenario', APP().nombreEscenario()], ['Réplica', APP().replicaViva + 1], ['Reloj (min)', M.t], ['Turno T (min)', APP().turnoMax || 'sin límite'],
    ['Datos de entrada', APP().usarDatos && Object.keys(APP().DATOS).length ? 'Datos cargados (remuestreo empírico)' : 'Distribuciones teóricas'], ['Semilla BBS', APP().semilla],
    ['Lotes producidos (pallets)', F.lotes], ['Cajas producidas', F.cajas], ['hL conformes', F.hl], ['OEE llenadora', F.k.oee], ['Camiones atendidos', F.atendidos], ['Cola actual de camiones', F.cola], ['Almacén (cajas)', F.stock],
    ['Cuello de botella (mayor ρ)', F.areas[cb.iR].nombre], [],
    ['Área', 'ρ (utilización)', '% bloqueada', '% sin cajas', '% en falla', 'Lq', 'Unidad Lq', 'Wq (min)', 'Atendidos'],
    ...F.areas.map((a) => [a.nombre, a.rho, a.pct ? a.pct[2] : '', a.pct ? a.pct[1] : '', a.pct ? a.pct[3] : '', a.Lq === null ? '' : a.Lq, a.uq, a.Wq === null ? '' : a.Wq, a.proc])], [44, 14, 12, 12, 12, 10, 10, 10, 10]);
  hoja('Tiempos de servicio', [['t (min)', 'Área', 'Servicio', 'Duración (min)'], ...M.servicios], [10, 34, 30, 14]);
  hoja('Tiempos de espera', [['Camión', 'Llegada (min)', 'Inicio de carga (min)', 'Espera Wq (min)', 'Pedido (cajas)'], ...M.regEsperas], [10, 14, 18, 16, 14]);
  hoja('Cola por minuto', [['Minuto', 'Camiones en cola', 'Cola de la llenadora (cajas)', 'Capacidad cinta', 'Almacén (pallets)', 'Lotes acumulados', 'Estado llenadora'], ...serieMin], [8, 16, 24, 14, 16, 16, 16]);
  const D = APP().DATOS, ks = VARS.filter((v) => D[v.k]);
  if (ks.length) {
    const nmax = Math.max(...ks.map((v) => D[v.k].n)), filas = [['Variable', ...ks.map((v) => `${v.area} · ${v.nombre}`)], ['Archivo', ...ks.map((v) => D[v.k].archivo)], ['Distribución teórica', ...ks.map((v) => v.dist)],
      ['n', ...ks.map((v) => D[v.k].n)], ['x̄', ...ks.map((v) => D[v.k].media)], ['S', ...ks.map((v) => D[v.k].S)], ['x̄ teórica', ...ks.map((v) => v.media)], ['S teórica', ...ks.map((v) => v.sd)], []];
    for (let i = 0; i < nmax; i++) filas.push([i + 1, ...ks.map((v) => (i < D[v.k].n ? D[v.k].valores[i] : ''))]);
    hoja('Datos cargados', filas, [22, ...ks.map(() => 26)]);
  }
  const V = APP().R6.validacion;
  if (V) hoja('Validación', [['Validación teórico vs. datos cargados', `r = ${V.r}`, `confianza ${V.conf}`], ['Réplica', 'Lotes teórico', 'Lotes cargados', 'Wq llen. teórico', 'Wq llen. cargados'],
    ...V.teo.map((t, j) => [j + 1, t.lotes, V.emp[j].lotes, t.wqLlenadora, V.emp[j].wqLlenadora])], [10, 14, 14, 16, 16]);
  if (ultZ && ultZ.res.velocidad) {
    const Z = ultZ, f = [['Supuesto', 'Bs'], ['Costo del turno en A', COSTO.base], ['Costo extra B', COSTO.preventivo], ['Costo extra E', COSTO.velocidad], ['Margen por lote', COSTO.margen], [], ['Réplica', 'Lotes A', 'Lotes B', 'Lotes E', 'Δ B − A', 'Δ E − A']];
    Z.res.base.forEach((a, j) => f.push([j + 1, a.lotes, Z.res.preventivo[j].lotes, Z.res.velocidad[j].lotes, Z.res.preventivo[j].lotes - a.lotes, Z.res.velocidad[j].lotes - a.lotes]));
    hoja('Costos escenarios', f, [26, 12, 12, 12, 12, 12]);
  }
  // las cuatro hojas que pide la guía van justo después de la portada
  const orden = ['Resumen', 'Tiempos de servicio', 'Tiempos de espera', 'Cola por minuto'];
  wb.SheetNames = [wb.SheetNames[0], ...orden, ...wb.SheetNames.slice(1).filter((n) => !orden.includes(n))];
}

/* ---------------- avisos ---------------- */
function aviso(t) {
  let d = $('#proyAviso'); if (!d) { d = document.createElement('div'); d.id = 'proyAviso'; document.body.appendChild(d); }
  d.textContent = t; d.classList.add('on'); clearTimeout(d._t); d._t = setTimeout(() => d.classList.remove('on'), 6000);
}

/* ---------------- arranque: controles en la barra superior y ayudas ---------------- */
window.addEventListener('DOMContentLoaded', () => {
  const g = $('#bPausa').parentNode, lab = document.createElement('label'); lab.className = 'turno'; lab.dataset.ay = 'turno';
  lab.innerHTML = 'Turno <input type="number" id="inTurno" value="480" min="0" step="60" aria-label="Duración del turno en minutos"> min'; g.appendChild(lab);
  $('#inTurno').onchange = () => { const v = Math.max(0, Math.round(+$('#inTurno').value || 0)); $('#inTurno').value = v; APP().turnoMax = v; APP().hud(); };
  const b = document.createElement('button'); b.id = 'bResumen'; b.textContent = 'Resumen global'; b.dataset.ay = 'resumen_global'; $('#bXls').parentNode.appendChild(b); b.onclick = abrirResumen;
  const pa = document.createElement('button'); pa.id = 'pAncho'; pa.textContent = '⇔ Ancho'; pa.title = 'Panel ancho: más espacio para las tablas'; pa.dataset.ay = 'panel_ancho';
  $('#tabs').appendChild(pa); pa.onclick = () => { document.body.classList.toggle('panel-ancho'); setTimeout(() => { if (APP().tabActiva) APP().mostrarTab(APP().tabActiva); }, 300); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('#resGlobal')) abrirResumen(); const m = $('#modalFin'); if (m) m.remove(); } });
  if (window.AYUDA && AYUDA.AY) Object.assign(AYUDA.AY, {
    turno: { t: 'Duración del turno (parada automática)', u: ['U6'], c: 'Simulación terminal: al llegar a T minutos (480 = 8 h) la simulación se pausa sola y muestra el resumen del turno. 0 = sin límite.',
      l: '<p>Evita el error humano de pausar a mano: todas las réplicas duran exactamente T. Durante el recorrido guiado, al terminar el turno empieza solo el siguiente (nueva réplica) para que la planta no se congele.</p>' },
    resumen_global: { t: 'Resumen global de planta', u: ['U1', 'U6'], c: 'Tablero en vivo con la utilización ρ, la cola Lq y la espera Wq de las 9 máquinas, los montacargas internos y el despacho. En rojo, la mayor ρ y la mayor Wq.',
      l: '<p>ρ = fracción del tiempo procesando. La cola de cada máquina es la cinta que la alimenta: Lq = cajas promedio en esa cinta y Wq = Lq/λ (ley de Little). El área con mayor ρ es el cuello de botella.</p>' },
    datos_cargados: { t: 'Datos cargados (Fase I)', u: ['U4', 'U5'], c: 'Archivos .csv/.txt con tiempos generados fuera del simulador. El modelo los usa por remuestreo empírico y calcula x̄ y S.',
      l: '<p>Los 6 archivos del proyecto (carpeta datos_entrada) tienen 1000 valores cada uno, generados con transformada inversa (Weibull, log-logística, triangular), Box-Muller (normal, lognormal) y convolución (Erlang). El histograma se compara con la densidad teórica.</p>' },
    validacion: { t: 'Validación del modelo base', u: ['U6'], c: 'Compara los IC de r réplicas con distribuciones teóricas y con datos cargados. Si se solapan, el modelo queda validado frente a sus datos de entrada.' },
    normalidad: { t: 'Normalidad y número de réplicas', u: ['U6'], c: 'Shapiro-Wilk comprueba si los r resultados son normales (condición del IC t). r* = (t·S/e)² dice cuántas réplicas hacen falta para el margen e.' },
    costos: { t: 'Costos de los escenarios', u: ['U6'], c: 'Supuestos editables: costo del turno, costo extra de cada mejora y margen por lote. Calcula costo por lote, costo por lote adicional y beneficio neto con su rango.' },
    panel_ancho: { t: 'Panel ancho', c: 'Ensancha el panel de análisis para ver completas las tablas de réplicas, ρ por área y datos cargados.' },
    fin_turno: { t: 'Fin del turno', u: ['U6'], c: 'Resumen de la réplica que acaba de terminar. «Siguiente turno» corre otra réplica independiente (otra semilla).' },
  });
});
window.PROY = { VARS, alReiniciar, muestrear, finTurno, foto, abrirResumen, seccionDatos, cargarDatos, leerArchivos, shapiroWilk, htmlNormalidadYr, dibujarNormalidad, htmlRhoPorArea,
  htmlValidacion, enlazarValidacion, htmlCostos, hojasExcel, get serieMin() { return serieMin; }, COSTO };
})();
