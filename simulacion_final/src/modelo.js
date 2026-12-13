/* =====================================================================
   PEB · Modelo de simulación de eventos discretos (SED)
   Línea de embotellado y despacho (planta ilustrativa, parámetros supuestos)

   U1  Reloj, lista de eventos futuros (FEL), entidades, recursos, estado.
   U2  Generador Blum-Blum-Shub (el validado en la tarea de la Unidad 3).
   U3  Pruebas estadísticas de los r_i.
   U4  Variables C1–C5 del trabajo de la Unidad 4.
   U5  Transformada inversa, Box-Muller, convolución (Erlang), Bernoulli,
       números aleatorios comunes (reducción de varianza).
   U6  Réplicas terminales, IC, longitud de réplica, escenarios.
   Este archivo no usa nada del navegador: corre igual en Node.
   ===================================================================== */
(function (raiz) {
'use strict';

/* ---------------------------------------------------------------------
   U2 · Generador Blum, Blum y Shub:  X_{i+1} = X_i² mod m,  r_i = X_i/(m−1)
   p = 20543, q = 20663 (primos seguros, p ≡ q ≡ 3 mod 4), X0 = 1886.
   --------------------------------------------------------------------- */
const BBS_P = 20543, BBS_Q = 20663, BBS_M = BBS_P * BBS_Q;   // m = 424 480 009 < 2^29
const SEMILLA_BASE = 1886;                                   // año de fundación de la PEB
const DESCARTE = 10;                                         // calentamiento, como en la U3

function cuadradoMod(x) {          // x² mod m sin perder precisión (x < 2^29)
  const xh = Math.floor(x / 32768), xl = x % 32768;
  return ((x * xh % BBS_M) * 32768 + x * xl) % BBS_M;
}
function mcd(a, b) { while (b) { const t = a % b; a = b; b = t; } return a; }

class BBS {
  constructor(x0) {
    let x = ((x0 % BBS_M) + BBS_M) % BBS_M;
    while (x < 2 || mcd(x, BBS_M) !== 1) x++;
    this.x0 = x; this.x = x;
    for (let i = 0; i < DESCARTE; i++) this.x = cuadradoMod(this.x);
    this.n = 0;
  }
  r() { this.x = cuadradoMod(this.x); this.n++; return this.x / (BBS_M - 1); }
}
/* Semilla de cada corriente: una corriente por fuente aleatoria y por réplica.
   Misma réplica ⇒ mismas corrientes en todos los escenarios (números aleatorios comunes). */
function semillaCorriente(replica, fuente, base = SEMILLA_BASE) { return base + 7919 * fuente + 104729 * replica; }

/* ---------------------------------------------------------------------
   U5 · Generación de variables aleatorias
   --------------------------------------------------------------------- */
const Gen = {
  exponencial: (g, media) => -media * Math.log(1 - g.r()),                       // inversa
  weibull: (g, k, eta) => eta * Math.pow(-Math.log(1 - g.r()), 1 / k),           // inversa
  loglogistica: (g, alfa, beta) => { const r = g.r(); return beta * Math.pow(r / (1 - r), 1 / alfa); }, // inversa
  normal(g, mu, sigma) {                                                          // Box-Muller
    if (g.z2 !== undefined) { const z = g.z2; g.z2 = undefined; return mu + sigma * z; }
    const r1 = g.r(), r2 = g.r(), rad = Math.sqrt(-2 * Math.log(r1)), ang = 2 * Math.PI * r2;
    g.z2 = rad * Math.sin(ang);
    return mu + sigma * rad * Math.cos(ang);
  },
  lognormal(g, media, desv) {                     // ln X ~ N(μ, σ); parámetros desde media y desviación de X
    const s2 = Math.log(1 + (desv / media) ** 2);
    return Math.exp(Math.log(media) - s2 / 2 + Math.sqrt(s2) * Gen.normal(g, 0, 1));
  },
  erlang(g, k, media) { let s = 0; for (let i = 0; i < k; i++) s += Gen.exponencial(g, media / k); return s; }, // convolución
  triangular(g, a, c, b) {                                                        // inversa por tramos
    const r = g.r(), F = (c - a) / (b - a);
    return r < F ? a + Math.sqrt(r * (b - a) * (c - a)) : b - Math.sqrt((1 - r) * (b - a) * (b - c));
  },
  bernoulli: (g, p) => (g.r() < p ? 1 : 0),
  empirica(g, tabla) {                                                            // inversa sobre la acumulada empírica
    const r = g.r(); let F = 0;
    for (const [x, p] of tabla) { F += p; if (r < F) return x; }
    return tabla[tabla.length - 1][0];
  },
  uniformeDiscreta: (g, a, b) => a + Math.floor(g.r() * (b - a + 1)),
  remuestreo: (g, datos) => datos[Math.min(datos.length - 1, Math.floor(g.r() * datos.length))],   // «Datos cargados»: remuestreo empírico
};

/* ---------------------------------------------------------------------
   Parámetros del modelo (supuestos didácticos editables)
   Tiempo en minutos. Entidad de la línea: caja de 12 botellas de 620 mL.
   s = tiempo de ciclo (min entre cajas que entran), T = tiempo de tránsito, K = cajas dentro.
   --------------------------------------------------------------------- */
const ESTACIONES = [
  { id: 'despal', nombre: 'Despaletizadora', s: 1 / 62, T: 0.5, falla: ['exp', 120], rep: ['exp', 2] },
  { id: 'lavad', nombre: 'Lavadora de botellas', s: 1 / 60, T: 12, falla: ['exp', 480], rep: ['logn', 15, 6] },
  { id: 'ebi', nombre: 'Inspector de vacías (EBI)', s: 1 / 62, T: 0.2, falla: ['exp', 300], rep: ['exp', 2] },
  { id: 'llen', nombre: 'Llenadora-coronadora', s: 1 / 50, T: 1.5, falla: ['weib', 1.6, 150], rep: ['llog', 2.71, 10.68] },
  { id: 'paste', nombre: 'Pasteurizador de túnel', s: 1 / 58, T: 45, falla: ['exp', 600], rep: ['logn', 20, 8] },
  { id: 'etiq', nombre: 'Etiquetadora', s: 1 / 56, T: 0.5, falla: ['exp', 20], rep: ['logn', 1.5, 1] },
  { id: 'fbi', nombre: 'Inspector de llenado (FBI)', s: 1 / 62, T: 0.2, falla: ['exp', 300], rep: ['exp', 2] },
  { id: 'empac', nombre: 'Encajonadora', s: 1 / 58, T: 0.5, falla: ['exp', 90], rep: ['exp', 3] },
  { id: 'palet', nombre: 'Paletizadora', s: 1 / 60, T: 0.5, falla: ['exp', 240], rep: ['tri', 1, 3, 8] },   // despeje manual de atascos: triangular (mín, moda, máx)
];
const BUFFERS = [40, 60, 120, 60, 80, 60, 60, 40, 180];   // cajas tras cada estación (el último: zona de pallets)

const PARAMETROS_BASE = {
  duracion: 480,                 // turno de 8 h (simulación terminal)
  cajasPorPallet: 80, botellasPorCaja: 12,
  pEBI: 0.005,                   // D2: botella vacía rechazada (Bernoulli)
  contenido: [622, 2],           // C5: contenido neto N(622, 2) mL
  limites: [617, 627],           // especificación de llenado (mL)
  llegadaCamion: 1.60,           // C1: exponencial, media 1.60 min
  carga: [11.97, 1.01],          // C2: normal (min por camión)
  pedido: [[40, 0.25], [60, 0.30], [80, 0.25], [120, 0.15], [160, 0.05]],   // D8: cajas por pedido, empírica
  andenes: 12, montacargasDespacho: 9, montacargasInternos: 3,
  viajeInterno: [2, 1.8],        // Erlang k = 2, media 1.8 min (paletizadora → almacén)
  stockInicial: 8000,            // cajas en el almacén al iniciar el turno (100 pallets)
  llenadoraK: 1.6, llenadoraEta: 150,          // C4 (forma) · Weibull de paradas de la llenadora
  reparacion: [2.71, 10.68],                    // C3: log-logística
};

const ESCENARIOS = {
  base: { nombre: 'A · Operación actual', cambios: {} },
  preventivo: { nombre: 'B · Mantenimiento preventivo de la llenadora', cambios: { llenadoraEta: 270 } },
  montacargas: { nombre: 'C · Un montacargas más en despacho', cambios: { montacargasDespacho: 10 } },
  velocidad: { nombre: 'E · Llenadora más rápida (55 cajas/min)', cambios: { velLlenadora: 55 } },
  demanda: { nombre: 'D · Demanda alta de camiones', cambios: { llegadaCamion: 1.45 } },
};

const FUENTE = { camion: 0, carga: 1, pedido: 2, contenido: 3, ebi: 4, interno: 5, falla: 10, rep: 30 };

/* ---------------------------------------------------------------------
   U1 · Lista de eventos futuros: montículo binario ordenado por (t, secuencia)
   --------------------------------------------------------------------- */
class FEL {
  constructor() { this.h = []; this.seq = 0; }
  get size() { return this.h.length; }
  push(t, tipo, a, b) {
    const e = { t, s: this.seq++, tipo, a, b }, h = this.h; h.push(e);
    let i = h.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (menor(h[p], e)) break; h[i] = h[p]; i = p; }
    h[i] = e; return e;
  }
  peek() { return this.h[0]; }
  pop() {
    const h = this.h, top = h[0], last = h.pop();
    if (h.length) {
      let i = 0; const n = h.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && menor(h[c + 1], h[c])) c++;
        if (menor(last, h[c])) break;
        h[i] = h[c]; i = c;
      }
      h[i] = last;
    }
    return top;
  }
}
function menor(x, y) { return x.t < y.t || (x.t === y.t && x.s < y.s); }

const EV = { ENTRADA: 1, SALIDA: 2, FALLA: 3, REPARA: 4, CAMION: 5, FIN_CARGA: 6, LLEGA_PALLET: 7, VUELVE_MONT: 8, MUESTRA: 9 };
const NOMBRE_EV = ['', 'Entrada a máquina', 'Salida de máquina', 'Falla', 'Fin de reparación', 'Llegada de camión',
  'Fin de carga', 'Pallet al almacén', 'Montacargas libre', 'Registro horario'];
const ESTADO = { PROC: 0, HAMBRE: 1, BLOQ: 2, FALLA: 3 };
const NOMBRE_ESTADO = ['Procesando', 'Sin cajas (hambrienta)', 'Bloqueada (salida llena)', 'En falla'];

/* ---------------------------------------------------------------------
   Modelo
   --------------------------------------------------------------------- */
class Modelo {
  constructor(opciones = {}) {
    this.p = Object.assign({}, PARAMETROS_BASE, opciones.parametros || {});
    this.replica = opciones.replica || 0;
    this.registrar = !!opciones.registrar;          // guarda bitácora de eventos (para la vista 3D)
    this.horizonte = opciones.horizonte || this.p.duracion;
    const p = this.p, rep = this.replica;
    this.g = {};
    const corriente = (f) => new BBS(semillaCorriente(rep, f, p.semilla || SEMILLA_BASE));
    this.E = p.empiricos || {};                        // datos cargados por variable (remuestreo)
    for (const k of Object.keys(FUENTE)) if (FUENTE[k] < 10) this.g[k] = corriente(FUENTE[k]);
    this.t = 0; this.fel = new FEL(); this.eventos = 0;
    this.bitacora = []; this.servicios = []; this.regEsperas = [];   // solo en la corrida en vivo (registrar): hojas de Excel
    const ciclo = (e, i) => (i === 3 && p.velLlenadora ? 1 / p.velLlenadora : e.s);   // escenario propio: velocidad de la llenadora
    this.m = ESTACIONES.map((e, i) => ({
      i, def: e, s: ciclo(e, i), K: Math.ceil(e.T / ciclo(e, i)) + 1, dentro: [], cabeza: 0, arriba: true, epoca: 0,
      proximaEntrada: 0, entradaProg: false, bloqueada: false, inicioFalla: 0,
      estado: ESTADO.HAMBRE, desde: 0, tEstado: [0, 0, 0, 0], fallas: 0, tFalla: 0, procesadas: 0,
      gFalla: corriente(FUENTE.falla + i), gRep: corriente(FUENTE.rep + i),
    }));
    const capCinta = (cap, i) => (i < 8 && p.factorCintas && p.factorCintas !== 1 ? Math.max(5, Math.round(cap * p.factorCintas)) : cap);
    this.b = BUFFERS.map((c, i) => ({ cap: capCinta(c, i), n: 0, cajas: [], max: 0, area: 0, ult: 0 }));
    // línea
    this.cajaId = 0; this.cajasProd = 0; this.botellasOK = 0; this.mlOK = 0;
    this.rechEBI = 0; this.rechFBI = 0; this.botellasLlenadas = 0;
    // pallets y despacho
    this.palletsFormados = 0; this.stock = p.stockInicial; this.stockMin = p.stockInicial;
    this.montInt = { libres: p.montacargasInternos, viajes: [] };
    this.andenesLibres = p.andenes; this.montDesLibres = p.montacargasDespacho;
    this.cola = []; this.camiones = []; this.camionId = 0; this.cargando = [];
    this.esperas = []; this.atendidos = 0; this.colaMax = 0; this.areaCola = 0; this.ultCola = 0;
    this.palletsDespachados = 0; this.areaDes = 0; this.ultDes = 0;
    // series horarias
    this.serieHora = []; this._prodHora = 0; this._mlHora = 0;
    // arranque
    for (const mq of this.m) this.programarFalla(mq);
    this.fel.push(Gen.exponencial(this.g.camion, p.llegadaCamion), EV.CAMION);
    this.fel.push(60, EV.MUESTRA);
    this.intentarEntrada(0);
  }

  log(texto, tipo) { if (this.registrar) { this.bitacora.push({ t: this.t, texto, tipo }); if (this.bitacora.length > 400) this.bitacora.splice(0, 100); } }

  /* ---- estado de cada máquina, ponderado por tiempo ---- */
  actualizarEstado(mq) {
    let e;
    if (!mq.arriba) e = ESTADO.FALLA;
    else if (mq.bloqueada) e = ESTADO.BLOQ;
    else if (mq.i > 0 && this.b[mq.i - 1].n === 0 && mq.dentro.length - mq.cabeza === 0) e = ESTADO.HAMBRE;
    else e = ESTADO.PROC;
    if (e !== mq.estado) { mq.tEstado[mq.estado] += this.t - mq.desde; mq.estado = e; mq.desde = this.t; }
  }
  usoMI() { this.areaMI = (this.areaMI || 0) + (this.p.montacargasInternos - this.montInt.libres) * (this.t - (this.ultMI || 0)); this.ultMI = this.t; }   // ocupación de montacargas internos
  bufferCambio(b) { b.area += b.n * (this.t - b.ult); b.ult = this.t; }
  usoDes() { this.areaDes += (this.p.montacargasDespacho - this.montDesLibres) * (this.t - this.ultDes); this.ultDes = this.t; }   // ocupación del despacho
  emp(k, g, teorica) { const d = this.E[k]; return d && d.length ? Gen.remuestreo(g, d) : teorica(); }

  /* ---- fallas: tiempo entre fallas (tiempo calendario) y reparación ---- */
  programarFalla(mq) {
    const f = mq.def.falla, p = this.p;
    let tbf;
    if (f[0] === 'exp') tbf = Gen.exponencial(mq.gFalla, f[1]);
    else tbf = this.emp('tbfLlen', mq.gFalla, () => Gen.weibull(mq.gFalla, p.llenadoraK, p.llenadoraEta));
    this.fel.push(this.t + tbf, EV.FALLA, mq.i);
  }
  duracionReparacion(mq) {
    const r = mq.def.rep;
    if (mq.def.id === 'lavad') return this.emp('repLav', mq.gRep, () => Gen.lognormal(mq.gRep, r[1], r[2]));
    if (mq.def.id === 'palet') return this.emp('repPal', mq.gRep, () => Gen.triangular(mq.gRep, r[1], r[2], r[3]));
    if (r[0] === 'exp') return Gen.exponencial(mq.gRep, r[1]);
    if (r[0] === 'logn') return Gen.lognormal(mq.gRep, r[1], r[2]);
    return this.emp('repLlen', mq.gRep, () => Gen.loglogistica(mq.gRep, this.p.reparacion[0], this.p.reparacion[1]));
  }
  fallar(mq) {
    mq.arriba = false; mq.epoca++; mq.inicioFalla = this.t; mq.fallas++; mq.entradaProg = false;
    const d = this.duracionReparacion(mq);
    mq.finFalla = this.t + d;
    if (this.registrar && this.servicios.length < 50000) this.servicios.push([this.t, mq.def.nombre, 'Reparación', d]);
    this.fel.push(this.t + d, EV.REPARA, mq.i);
    this.actualizarEstado(mq);
    this.log(`${mq.def.nombre}: falla (reparación ${d.toFixed(1)} min)`, 'falla');
  }
  reparar(mq) {
    const D = this.t - mq.inicioFalla;
    mq.tFalla += D; mq.arriba = true; mq.epoca++;
    for (let k = mq.cabeza; k < mq.dentro.length; k++) mq.dentro[k].sale += D;   // la máquina estuvo congelada
    mq.proximaEntrada += D;
    this.actualizarEstado(mq);
    this.log(`${mq.def.nombre}: vuelve a producir tras ${D.toFixed(1)} min`, 'repara');
    this.programarFalla(mq);
    this.programarSalida(mq);
    this.intentarEntrada(mq.i);
  }

  /* ---- entrada de una caja a la estación i ---- */
  intentarEntrada(i) {
    const mq = this.m[i];
    if (!mq.arriba || mq.entradaProg) return;
    if (mq.dentro.length - mq.cabeza >= mq.K) return;
    if (i > 0 && this.b[i - 1].n === 0) { this.actualizarEstado(mq); return; }
    if (this.t < mq.proximaEntrada) { mq.entradaProg = true; this.fel.push(mq.proximaEntrada, EV.ENTRADA, i, mq.epoca); return; }
    let caja;
    if (i === 0) caja = { id: ++this.cajaId, bot: this.p.botellasPorCaja, ml: 0, t0: this.t };
    else {
      const b = this.b[i - 1]; this.bufferCambio(b); caja = b.cajas.shift(); b.n--;
      this.reintentarSalida(i - 1);                          // la estación anterior pudo quedar desbloqueada
    }
    this.procesarAtributos(i, caja);
    mq.dentro.push({ caja, sale: this.t + mq.def.T });
    if (mq.dentro.length - mq.cabeza === 1) this.programarSalida(mq);
    mq.proximaEntrada = this.t + mq.s;
    this.actualizarEstado(mq);
    mq.entradaProg = true; this.fel.push(mq.proximaEntrada, EV.ENTRADA, i, mq.epoca);
  }
  procesarAtributos(i, caja) {
    const p = this.p, id = ESTACIONES[i].id;
    if (id === 'ebi') {                                       // D2: Bernoulli por botella
      for (let k = 0; k < p.botellasPorCaja; k++) if (Gen.bernoulli(this.g.ebi, p.pEBI)) { caja.bot--; this.rechEBI++; }
    } else if (id === 'llen') {                               // C5: contenido neto N(622, 2)
      caja.cont = [];
      for (let k = 0; k < caja.bot; k++) caja.cont.push(Gen.normal(this.g.contenido, p.contenido[0], p.contenido[1]));
      this.botellasLlenadas += caja.bot;
    } else if (id === 'fbi') {                                // inspección de llenado
      let ok = 0, ml = 0;
      for (const v of caja.cont) { if (v >= p.limites[0] && v <= p.limites[1]) { ok++; ml += v; } else this.rechFBI++; }
      caja.bot = ok; caja.ml = ml; caja.cont = null;
    }
  }

  /* ---- salida de la cabeza de la estación ---- */
  programarSalida(mq) {
    if (mq.dentro.length - mq.cabeza === 0 || !mq.arriba) return;
    this.fel.push(Math.max(this.t, mq.dentro[mq.cabeza].sale), EV.SALIDA, mq.i, mq.epoca);
  }
  reintentarSalida(i) {
    const mq = this.m[i];
    if (mq.bloqueada && mq.arriba) { mq.bloqueada = false; this.salida(mq); }
  }
  salida(mq) {
    const i = mq.i, b = this.b[i];
    if (b.n >= b.cap) { mq.bloqueada = true; this.actualizarEstado(mq); return; }
    const item = mq.dentro[mq.cabeza++];
    if (mq.cabeza > 512) { mq.dentro.splice(0, mq.cabeza); mq.cabeza = 0; }
    mq.procesadas++;
    this.bufferCambio(b); b.cajas.push(item.caja); b.n++; if (b.n > b.max) b.max = b.n;
    mq.bloqueada = false;
    this.actualizarEstado(mq);
    this.programarSalida(mq);
    if (i < this.m.length - 1) this.intentarEntrada(i + 1);
    else this.paletizar();
    this.intentarEntrada(i);
    if (i < this.m.length - 1) this.actualizarEstado(this.m[i + 1]);
  }

  /* ---- pallets: paletizadora → montacargas interno → almacén ---- */
  paletizar() {
    const b = this.b[this.b.length - 1], p = this.p;
    while (b.n >= p.cajasPorPallet && this.montInt.libres > 0) {
      this.bufferCambio(b);
      const cajas = b.cajas.splice(0, p.cajasPorPallet); b.n -= p.cajasPorPallet;
      let bot = 0, ml = 0; for (const c of cajas) { bot += c.bot; ml += c.ml; }
      this.cajasProd += p.cajasPorPallet; this.botellasOK += bot; this.mlOK += ml;
      this._prodHora += p.cajasPorPallet; this._mlHora += ml;
      this.palletsFormados++; this.usoMI(); this.montInt.libres--;
      const ida = this.emp('viaje', this.g.interno, () => Gen.erlang(this.g.interno, p.viajeInterno[0], p.viajeInterno[1]));
      const viaje = { id: this.palletsFormados, t0: this.t, t1: this.t + ida, t2: this.t + 2 * ida };
      if (this.registrar && this.servicios.length < 50000) this.servicios.push([this.t, 'Montacargas internos', 'Viaje paletizadora → almacén', ida]);
      this.montInt.viajes.push(viaje);
      this.fel.push(viaje.t1, EV.LLEGA_PALLET, viaje.id);
      this.fel.push(viaje.t2, EV.VUELVE_MONT, viaje.id);
      this.reintentarSalida(this.m.length - 1);
    }
  }

  /* ---- despacho: camiones (C1), carga (C2) ---- */
  registrarCola() { this.areaCola += this.cola.length * (this.t - this.ultCola); this.ultCola = this.t; }
  llegaCamion() {
    const p = this.p;
    const c = { id: ++this.camionId, llega: this.t, pedido: Gen.empirica(this.g.pedido, p.pedido), estado: 'cola', anden: -1 };
    this.registrarCola(); this.cola.push(c); this.camiones.push(c);
    if (this.cola.length > this.colaMax) this.colaMax = this.cola.length;
    this.fel.push(this.t + Gen.exponencial(this.g.camion, p.llegadaCamion), EV.CAMION);
    this.cargar();
  }
  cargar() {
    const p = this.p;
    while (this.cola.length && this.andenesLibres > 0 && this.montDesLibres > 0 && this.stock >= this.cola[0].pedido) {
      this.registrarCola();
      const c = this.cola.shift();
      this.usoDes(); this.andenesLibres--; this.montDesLibres--; this.stock -= c.pedido;
      if (this.stock < this.stockMin) this.stockMin = this.stock;
      let d = this.emp('carga', this.g.carga, () => Gen.normal(this.g.carga, p.carga[0], p.carga[1])); if (d < 0.5) d = 0.5;
      c.estado = 'carga'; c.inicio = this.t; c.fin = this.t + d; c.anden = this.tomarAnden();
      this.esperas.push(this.t - c.llega);
      if (this.registrar && this.servicios.length < 50000) { this.servicios.push([this.t, 'Despacho y andenes', 'Carga de camión', d]); this.regEsperas.push([c.id, c.llega, this.t, this.t - c.llega, c.pedido]); }
      this.fel.push(c.fin, EV.FIN_CARGA, c.id);
    }
  }
  tomarAnden() { if (!this.andenUso) this.andenUso = new Array(this.p.andenes).fill(false); const k = this.andenUso.indexOf(false); this.andenUso[k] = true; return k; }
  finCarga(id) {
    const c = this.camiones.find((x) => x.id === id);
    c.estado = 'sale'; c.sale = this.t; this.andenUso[c.anden] = false;
    this.usoDes(); this.andenesLibres++; this.montDesLibres++; this.atendidos++; this.palletsDespachados += c.pedido;
    this.camiones = this.camiones.filter((x) => x.estado !== 'sale' || this.t - x.sale < 3);
    this.cargar();
  }

  /* ---- motor: avanzar el reloj de evento en evento ---- */
  avanzarHasta(tFin) {
    const fel = this.fel;
    while (fel.size && fel.peek().t <= tFin) {
      const e = fel.pop(); this.t = e.t; this.eventos++;
      switch (e.tipo) {
        case EV.ENTRADA: { const mq = this.m[e.a]; if (e.b !== mq.epoca) break; mq.entradaProg = false; this.intentarEntrada(e.a); break; }
        case EV.SALIDA: { const mq = this.m[e.a]; if (e.b !== mq.epoca || !mq.arriba) break;
          if (mq.dentro.length - mq.cabeza && mq.dentro[mq.cabeza].sale <= this.t + 1e-12) this.salida(mq); break; }
        case EV.FALLA: this.fallar(this.m[e.a]); break;
        case EV.REPARA: this.reparar(this.m[e.a]); break;
        case EV.CAMION: this.llegaCamion(); break;
        case EV.FIN_CARGA: this.finCarga(e.a); break;
        case EV.LLEGA_PALLET: this.stock += this.p.cajasPorPallet; this.cargar(); break;
        case EV.VUELVE_MONT:
          this.usoMI(); this.montInt.libres++; this.montInt.viajes = this.montInt.viajes.filter((v) => v.id !== e.a); this.paletizar(); break;
        case EV.MUESTRA:
          this.serieHora.push({ hora: this.serieHora.length + 1, cajas: this._prodHora, hl: this._mlHora / 1e5, stock: this.stock, cola: this.cola.length });
          this._prodHora = 0; this._mlHora = 0; this.fel.push(this.t + 60, EV.MUESTRA); break;
      }
    }
    this.t = Math.max(this.t, tFin);
  }
  correr() { this.avanzarHasta(this.horizonte); return this.resultados(); }

  /* ---- indicadores ---- */
  resultados() {
    const T = this.t, p = this.p;
    for (const mq of this.m) { mq.tEstado[mq.estado] += T - mq.desde; mq.desde = T; }
    this.registrarCola();
    this.usoMI(); const usoMontInt = T > 0 ? this.areaMI / (p.montacargasInternos * T) : 0;
    this.usoDes(); const usoDespacho = T > 0 ? this.areaDes / (p.montacargasDespacho * T) : 0;
    for (const b of this.b) this.bufferCambio(b);
    // cola de entrada de cada máquina = cinta anterior; Lq = área/T y Wq por la ley de Little (Wq = Lq/λ, λ = cajas que entraron/T)
    const colaEntrada = (i) => { if (i === 0) return { Lq: 0, Wq: 0 }; const mq = this.m[i], ent = mq.procesadas + mq.dentro.length - mq.cabeza, a = this.b[i - 1].area;
      return { Lq: a / T, Wq: ent ? a / ent : 0 }; };
    const ll = this.m[3], nominal = 1 / ll.s;
    const disp = 1 - ll.tEstado[ESTADO.FALLA] / T;
    const operando = T - ll.tEstado[ESTADO.FALLA];
    const rend = operando > 0 ? ll.procesadas / (nominal * operando) : 0;
    const calidad = this.botellasLlenadas ? 1 - this.rechFBI / this.botellasLlenadas : 1;
    const esp = this.esperas, wq = esp.length ? esp.reduce((a, b) => a + b, 0) / esp.length : 0;
    return {
      replica: this.replica + 1,
      cajas: this.cajasProd, botellas: this.botellasOK, hl: this.mlOK / 1e5,
      oee: disp * rend * calidad, disponibilidad: disp, rendimiento: rend, calidad,
      paradasLlenadora: ll.fallas, minParadaLlenadora: ll.tEstado[ESTADO.FALLA],
      rechazoEBI: this.rechEBI, rechazoFBI: this.rechFBI,
      camionesAtendidos: this.atendidos, esperaCamion: wq, colaMax: this.colaMax, colaMedia: this.areaCola / T,
      stockFinal: this.stock, stockMin: this.stockMin, eventos: this.eventos,
      maquinas: this.m.map((mq) => Object.assign({ nombre: mq.def.nombre, procesadas: mq.procesadas, fallas: mq.fallas,
        pct: mq.tEstado.map((x) => x / T), rho: mq.tEstado[ESTADO.PROC] / T }, colaEntrada(mq.i))),
      serieHora: this.serieHora.slice(), usoMontInt, usoDespacho,
      lotes: this.palletsFormados, lqLlenadora: colaEntrada(3).Lq, wqLlenadora: colaEntrada(3).Wq, cajasDespachadas: this.palletsDespachados,
    };
  }
}

/* ---------------------------------------------------------------------
   U3 / U6 · Estadística
   --------------------------------------------------------------------- */
function normInv(p) {               // Acklam
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
function normCdf(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }
function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
function lnGamma(x) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += g[j] / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function betacf(a, b, x) {
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-14) break;
  }
  return h;
}
function betaInc(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
function tCdf(t, v) { const x = v / (v + t * t), p = 0.5 * betaInc(v / 2, 0.5, x); return t >= 0 ? 1 - p : p; }
function tInv(p, v) { let lo = -60, hi = 60; for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (tCdf(mid, v) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; }
function gammaP(a, x) {            // gamma incompleta regularizada
  if (x <= 0) return 0;
  const gln = lnGamma(a);
  if (x < a + 1) { let ap = a, sum = 1 / a, del = sum; for (let n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-14) break; } return sum * Math.exp(-x + a * Math.log(x) - gln); }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-14) break; }
  return 1 - Math.exp(-x + a * Math.log(x) - gln) * h;
}
function chi2Inv(p, v) { let lo = 0, hi = Math.max(10, v * 6 + 100); for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (gammaP(v / 2, mid / 2) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; }

const media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const desv = (x) => { const m = media(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };

/* U6 · intervalos de confianza de la presentación */
function intervalo(x, confianza = 0.95) {
  const r = x.length, xb = media(x), S = desv(x), alfa = 1 - confianza;
  const t = tInv(1 - alfa / 2, r - 1);
  const hA = t * S / Math.sqrt(r);                 // fórmula A: t de Student
  const hB = S / Math.sqrt(r * alfa);               // fórmula B: Tchebycheff
  return { r, media: xb, S, alfa, t, hA, hB, A: [xb - hA, xb + hA], B: [xb - hB, xb + hB] };
}
/* U6 · longitud de réplica (simulación no terminal) */
function longitudReplica(S, e, confianza, nPiloto) {
  const alfa = 1 - confianza, z = normInv(1 - alfa / 2), t = tInv(1 - alfa / 2, nPiloto - 1);
  const techo = (v) => Math.ceil(Math.round(v * 1e9) / 1e9);
  const nz = (S * z / e) ** 2, nt = (S * t / e) ** 2, nc = (1 / alfa) * (S / e) ** 2;
  return { alfa, z, t, nz, nt, nc, Nz: techo(nz), Nt: techo(nt), Nc: techo(nc) };
}

/* U3 · pruebas sobre los r_i (α = 0.05) */
function pruebasU3(r, alfa = 0.05) {
  const n = r.length, z = normInv(1 - alfa / 2), out = [];
  const rb = media(r);
  const hM = z / Math.sqrt(12 * n);
  out.push({ prueba: 'Medias', est: rb, lim: [0.5 - hM, 0.5 + hM], ok: Math.abs(rb - 0.5) <= hM, texto: `r̄ = ${rb.toFixed(5)}` });
  const V = r.reduce((a, b) => a + (b - rb) ** 2, 0) / (n - 1);
  const li = chi2Inv(alfa / 2, n - 1) / (12 * (n - 1)), ls = chi2Inv(1 - alfa / 2, n - 1) / (12 * (n - 1));
  out.push({ prueba: 'Varianza', est: V, lim: [li, ls], ok: V >= li && V <= ls, texto: `V(r) = ${V.toFixed(5)}` });
  const m = Math.round(Math.sqrt(n)), O = new Array(m).fill(0); for (const v of r) O[Math.min(m - 1, Math.floor(v * m))]++;
  const E = n / m, X2 = O.reduce((a, o) => a + (o - E) ** 2 / E, 0), c2 = chi2Inv(1 - alfa, m - 1);
  out.push({ prueba: 'Uniformidad · Chi-cuadrada', est: X2, lim: [0, c2], ok: X2 < c2, texto: `χ² = ${X2.toFixed(3)} (m = ${m})`, O, E });
  const s = r.slice().sort((a, b) => a - b); let D = 0; s.forEach((v, i) => { D = Math.max(D, (i + 1) / n - v, v - i / n); });
  const dc = 1.36 / Math.sqrt(n);
  out.push({ prueba: 'Uniformidad · Kolmogorov-Smirnov', est: D, lim: [0, dc], ok: D < dc, texto: `D = ${D.toFixed(5)}` });
  let C = 1; for (let i = 2; i < n; i++) if ((r[i] > r[i - 1]) !== (r[i - 1] > r[i - 2])) C++;
  const mu = (2 * n - 1) / 3, sg = Math.sqrt((16 * n - 29) / 90), Z1 = (C - mu) / sg;
  out.push({ prueba: 'Independencia · Corridas arriba y abajo', est: Z1, lim: [-z, z], ok: Math.abs(Z1) <= z, texto: `C₀ = ${C}, Z₀ = ${Z1.toFixed(3)}` });
  const S = r.map((v) => (v >= 0.5 ? 1 : 0)), n1 = S.reduce((a, b) => a + b, 0), n0 = n - n1;
  let Cm = 1; for (let i = 1; i < n; i++) if (S[i] !== S[i - 1]) Cm++;
  const mu2 = 2 * n0 * n1 / n + 0.5, sg2 = Math.sqrt(2 * n0 * n1 * (2 * n0 * n1 - n) / (n * n * (n - 1))), Z2 = (Cm - mu2) / sg2;
  out.push({ prueba: 'Independencia · Corridas de la media', est: Z2, lim: [-z, z], ok: Math.abs(Z2) <= z, texto: `C₀ = ${Cm}, Z₀ = ${Z2.toFixed(3)}` });
  return out;
}

/* ---------------------------------------------------------------------
   U6 · Experimentos
   --------------------------------------------------------------------- */
function parametrosEscenario(clave, extra) { return Object.assign({}, ESCENARIOS[clave].cambios, extra || {}); }
function correrReplicas(clave, r, extra) {
  const res = [];
  for (let j = 0; j < r; j++) res.push(new Modelo({ replica: j, parametros: parametrosEscenario(clave, extra) }).correr());
  return res;
}
/* Corrida larga (no terminal) con observaciones horarias */
function corridaLarga(horas, extra, replica = 0) {
  const m = new Modelo({ replica, parametros: Object.assign({}, extra || {}), horizonte: horas * 60 });
  m.correr(); return m.serieHora;
}

const API = { BBS, BBS_P, BBS_Q, BBS_M, SEMILLA_BASE, DESCARTE, semillaCorriente, Gen, ESTACIONES, BUFFERS, PARAMETROS_BASE, ESCENARIOS,
  FUENTE, FEL, EV, NOMBRE_EV, ESTADO, NOMBRE_ESTADO, Modelo, normInv, normCdf, tInv, tCdf, chi2Inv, media, desv, intervalo,
  longitudReplica, pruebasU3, correrReplicas, corridaLarga, parametrosEscenario };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.PEB = API;
})(typeof window !== 'undefined' ? window : globalThis);
