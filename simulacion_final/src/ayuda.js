/* =====================================================================
   PEB · Ayuda contextual: ventanas emergentes al pasar el mouse y
   explicaciones completas al hacer clic (o clic derecho en botones),
   sobre la interfaz y sobre los objetos del 3D. Incluye la ayuda de la
   vista a pie y del paseo automático por la línea.
   ===================================================================== */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (v, d = 0) => Number(v).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 1) => fmt(100 * v, d) + ' %';
const NEST = ['Procesando', 'Sin cajas', 'Bloqueada', 'En falla'], CEST = ['#2ecc71', '#f2c230', '#3c8dde', '#e74c3c'];
const est = (e) => `<b style="color:${CEST[e]}">${NEST[e]}</b>`;
const M = () => window.APP.M();
const hora = (t) => { const m = 360 + t, d = Math.floor(m / 1440); return (d ? `día ${d + 1}, ` : '') + String(Math.floor((m % 1440) / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); };
const P = PEB.PARAMETROS_BASE;

/* ---------------- textos compartidos ---------------- */
const UNIDADES = {
  U1: ['Unidad 1 · Principios de simulación', 'Sistemas, modelos y simulación de eventos discretos: entidades, atributos, recursos, eventos, reloj y lista de eventos futuros; los 10 pasos de un estudio de simulación.'],
  U2: ['Unidad 2 · Números pseudoaleatorios', 'Cómo una computadora fabrica números que parecen aleatorios. Aquí se usa el generador Blum, Blum y Shub (BBS).'],
  U3: ['Unidad 3 · Pruebas estadísticas', 'Antes de usar un generador se prueba que sus números sean uniformes e independientes: medias, varianza, Chi-cuadrada, Kolmogorov-Smirnov y corridas.'],
  U4: ['Unidad 4 · Variables aleatorias', 'Cada proceso incierto de la planta (llegadas, cargas, fallas, reparaciones, contenido) se describe con una distribución de probabilidad validada con pruebas de bondad de ajuste.'],
  U5: ['Unidad 5 · Simulación de variables aleatorias', 'Métodos para generar valores de cada distribución a partir de los números r del generador: transformada inversa, Box-Muller, convolución y comparación directa.'],
  U6: ['Unidad 6 · Aplicación de la simulación', 'Cómo usar el modelo para decidir: réplicas, intervalos de confianza, longitud de la réplica y comparación de escenarios.'],
};
const L_ESTADOS = `<p>Cada máquina está siempre en uno de cuatro estados. La luz sobre la máquina (andon) y la barra del panel muestran cuál:</p>
<ul><li>${est(0)}: tiene cajas adentro y trabaja.</li>
<li>${est(1)} (hambrienta): está lista, pero la cinta de entrada está vacía. Espera a la máquina anterior.</li>
<li>${est(2)}: terminó una caja, pero la cinta de salida está llena. No puede soltarla y se detiene.</li>
<li>${est(3)}: se descompuso. Todo lo que tiene adentro se congela hasta que termina la reparación.</li></ul>
<p><b>Cómo se propagan las paradas.</b> Si la llenadora falla, su cinta de entrada se llena y las máquinas anteriores pasan a <i>bloqueada</i>, una tras otra. Al mismo tiempo, su cinta de salida se vacía y las máquinas siguientes pasan a <i>sin cajas</i>. Las cintas de acumulación existen justamente para amortiguar ese efecto.</p>
<p><b>Cuello de botella.</b> La llenadora es la máquina más lenta (50 cajas/min frente a 56–62 de las demás). Por eso, aun sin fallas, las máquinas anteriores pasan parte del turno bloqueadas y las posteriores esperando cajas. Es el diseño habitual en "V" de una línea de embotellado.</p>`;
const L_BUFFER = `<p>Una <b>cinta de acumulación</b> (buffer) une dos máquinas y guarda cajas o botellas entre ellas. Su capacidad es finita (de ${Math.min(...PEB.BUFFERS)} a ${Math.max(...PEB.BUFFERS.slice(0, 8))} cajas).</p>
<p><b>Para qué sirve.</b> Desacopla las máquinas. Si la siguiente se detiene un momento, la anterior sigue trabajando mientras la cinta tenga espacio. Si la anterior se detiene, la siguiente consume lo acumulado. Así, una microparada no detiene toda la línea.</p>
<p><b>En el modelo (U1).</b> Es una <i>localización</i> con capacidad: cuando está llena, la máquina anterior queda <i>bloqueada</i>; cuando está vacía, la siguiente queda <i>sin cajas</i>. En el 3D se ve cómo se llena y se vacía, y la cinta se mueve cuando alguna de sus dos máquinas está procesando.</p>
<p><b>Qué se ve encima.</b> Entre la lavadora y la encajonadora, las botellas viajan sueltas: verdosas y vacías antes de la llenadora, ámbar con tapa corona después, y con etiqueta después de la etiquetadora. Cada grupo de 6 botellas del 3D representa una caja de 12. Antes de la lavadora y después de la encajonadora viajan cajas.</p>`;
const dist = (f, llen) => f[0] === 'exp' ? `exponencial, media ${fmt(f[1], f[1] % 1 ? 1 : 0)} min` : f[0] === 'weib' ? `Weibull, k = ${fmt(M().p.llenadoraK, 1)}, η = ${fmt(M().p.llenadoraEta)} min (C4)` : f[0] === 'logn' ? `lognormal, media ${fmt(f[1], 1)} min y desviación ${fmt(f[2], 1)} min` : `log-logística, α = ${fmt(M().p.reparacion[0], 2)}, β = ${fmt(M().p.reparacion[1], 2)} min (C3)`;
const MAQ_INFO = {
  despal: ['Recibe los pallets con cajas de botellas retornables vacías que vuelven del mercado y los descarga caja por caja sobre la cinta.', 'Es la <b>entrada del sistema</b>. Se supone que siempre hay pallets de envases vacíos, así que solo se detiene cuando falla o cuando su cinta de salida está llena.'],
  lavad: ['Lava cada botella retornable con soda cáustica caliente y la enjuaga con agua tratada. Las botellas pasan unos 12 minutos adentro.', 'Por ese tránsito largo puede tener cientos de cajas adentro a la vez. Sus reparaciones son largas (lognormal, media 15 min): cuando falla, la llenadora consume la cinta intermedia y después se queda sin botellas.'],
  ebi: ['Inspector electrónico de botellas vacías (EBI): una cámara revisa cada botella (fisuras, suciedad u objetos extraños) y expulsa las defectuosas.', `Cada botella se rechaza con probabilidad p = ${P.pEBI} (variable <b>D2</b>, Bernoulli). Se genera un r y, si r &lt; p, la botella sale de la línea (U5: comparación directa). La caja sigue con menos botellas.`],
  llen: ['Llenadora rotativa con coronadora: llena las botellas con cerveza a contrapresión de CO₂ y les pone la tapa corona. Es la máquina más cara y la más lenta de la línea.', 'Su velocidad nominal de 50 cajas/min (600 botellas/min) es menor que la de las demás: es el <b>cuello de botella</b> y por eso su OEE es el indicador principal. Sus fallas siguen una <b>Weibull</b> con forma k &gt; 1, es decir, desgaste (C4), y sus reparaciones una <b>log-logística</b> (C3). Las dos se generan por transformada inversa. Cada botella recibe un contenido <b>N(622; 2) mL</b> (C5), generado con Box-Muller.'],
  paste: ['Pasteurizador de túnel: las botellas cerradas avanzan bajo duchas de agua a temperaturas crecientes y luego decrecientes para estabilizar la cerveza.', 'Su tránsito de 45 minutos es la razón principal de que la primera caja tarde casi una hora en salir. Ese arranque es el <b>calentamiento</b> que se descarta en la simulación no terminal (U6).'],
  etiq: ['Coloca las etiquetas de cuerpo y de cuello.', 'Tiene <b>microparadas</b> frecuentes (una falla cada 20 min en promedio) pero cortas (media 1,5 min). La cinta de 80 cajas que la precede amortigua esas paradas para que no frenen a la llenadora.'],
  fbi: ['Inspector de botellas llenas (FBI): mide el nivel de llenado y detecta tapas mal puestas.', `Rechaza las botellas con contenido fuera de ${P.limites[0]}–${P.limites[1]} mL (C5). Con N(622; 2), P(fuera) = 2·P(Z &gt; 2,5) ≈ 1,24 %. De aquí sale la <b>calidad</b> del OEE.`],
  empac: ['Encajonadora: agrupa 12 botellas y las coloca en una caja plástica.', 'Desde aquí la entidad vuelve a viajar como caja llena.'],
  palet: ['Paletizadora robotizada dentro de una celda con cerco de seguridad: apila 80 cajas por pallet.', `Cuando hay ${P.cajasPorPallet} cajas en la zona de pallets y un montacargas interno libre (hay ${P.montacargasInternos}), sale un viaje al almacén. El viaje dura una <b>Erlang</b> (k = 2, media 1,8 min), generada por <b>convolución</b> (U5). Si los montacargas no dan abasto, la cinta se llena y la paletizadora se bloquea.`],
};
function vivoMaquina(i) {
  const m = M(), mq = m.m[i], te = mq.tEstado.slice(); te[mq.estado] += m.t - mq.desde; const s = te.reduce((a, b) => a + b, 0) || 1;
  const ent = i > 0 ? m.b[i - 1] : null, sal = m.b[i];
  return `Ahora: ${est(mq.estado)} · ${fmt(mq.procesadas)} cajas procesadas · ${mq.fallas} falla(s)<br>Tiempo del turno: ${te.map((x, k) => `<span style="color:${CEST[k]}">${NEST[k].toLowerCase()} ${pct(x / s, 0)}</span>`).join(' · ')}<br>Cinta de entrada ${ent ? ent.n + '/' + ent.cap : '— (entrada del sistema)'} · cinta de salida ${sal.n}/${sal.cap} cajas`;
}
function largoMaquina(i) {
  const d = PEB.ESTACIONES[i], [real, modelo] = MAQ_INFO[d.id], mq = M().m[i];
  return `<p><b>Qué hace en una planta real.</b> ${real}</p><p><b>Cómo está en el modelo.</b> ${modelo}</p>
  <table class="t"><tr><td>Velocidad nominal</td><td class="r">${fmt(1 / d.s)} cajas/min (${fmt(12 / d.s)} botellas/min)</td></tr>
  <tr><td>Tiempo de tránsito adentro</td><td class="r">${fmt(d.T, 1)} min</td></tr>
  <tr><td>Capacidad interna K = ⌈T/s⌉ + 1</td><td class="r">${fmt(mq.K)} cajas</td></tr>
  <tr><td>Tiempo entre fallas</td><td class="r">${dist(d.falla)}</td></tr>
  <tr><td>Tiempo de reparación</td><td class="r">${dist(d.rep)}</td></tr></table>
  <p class="n">La luz sobre la máquina y la pantalla del operador muestran su estado en vivo. Cuando falla aparece un halo rojo y el operario se acerca.</p>`;
}

/* ---------------- diccionario: t título, u unidades, c corto, l largo, v vivo ---------------- */
const AY = {
  /* barra superior */
  marca: { t: 'Simulación 3D de la planta PEB', u: ['U1', 'U6'], c: 'Simulación de eventos discretos de una planta cervecera ilustrativa: el proyecto final de Optimización Empresarial III.',
    l: `<p>Todo lo que se mueve en esta planta lo decide un <b>modelo de simulación de eventos discretos</b> que corre en vivo en el navegador: la línea de embotellado (9 máquinas y 8 cintas), los montacargas, el almacén y el despacho a camiones.</p>
    <p>Las zonas de elaboración (silos, cocimiento, fermentación, filtración) y los servicios se muestran como <b>contexto</b>: son procesos continuos y quedan fuera de la frontera del modelo (U1).</p>
    <p><b>Cómo recorrerla:</b> elige una vista arriba, gira con el mouse (clic izquierdo y arrastrar), acerca con la rueda y mueve con clic derecho o Shift. El botón <b>Recorrido guiado</b> presenta todo en ${window.RECORRIDO.length} paradas, y el <b>Panel de análisis</b> muestra los números de cada unidad del curso.</p>
    <p class="n">Los parámetros son supuestos con fines didácticos; no son datos reales de la PEB.</p>` },
  v_exterior: { t: 'Vista exterior', c: 'Vista general de toda la planta desde afuera.' },
  v_aerea: { t: 'Vista aérea', c: 'Vista desde arriba, como un plano. Sirve para ver la distribución de las zonas.' },
  v_envasado: { t: 'Vista de envasado', c: 'Quita el techo de la nave de envasado y muestra la línea en forma de U con sus 9 máquinas, las cintas y las botellas.' },
  v_llenadora: { t: 'Vista de la llenadora', c: 'Acerca la cámara a la llenadora-coronadora, el cuello de botella de la línea.' },
  v_elaboracion: { t: 'Vista de elaboración', c: 'Silos, cocimiento, fermentación y filtración: el contexto del proceso cervecero, fuera del modelo de eventos discretos.' },
  v_despacho: { t: 'Vista de despacho', c: 'Patio de camiones, cola, andenes y montacargas de despacho: el sistema de colas del modelo.' },
  v_pie: { t: 'Vista a pie', u: ['U1'], c: 'Camina dentro de la nave de envasado a la altura de una persona. Incluye un paseo automático que se detiene en cada máquina.',
    l: `<p><b>Controles:</b></p><ul><li><b>W A S D</b> o flechas ↑ ↓: caminar. Las flechas ← → giran. <b>Shift</b>: caminar más rápido.</li>
    <li><b>Clic sobre la escena:</b> captura el mouse para mirar alrededor. Con el mouse capturado, apunta con la mira a una máquina y haz clic para ver su explicación. <b>Esc</b> suelta el mouse.</li>
    <li><b>P</b> o el botón <b>Paseo automático</b>: la cámara camina sola por el pasillo peatonal y se detiene frente a cada estación con su explicación. Durante el paseo, → avanza, ← retrocede y Esc termina.</li></ul>
    <p>En la nave hay pantallas del operador en cada máquina y un tablero de producción en la pared norte, con datos en vivo del modelo.</p>` },
  v_sigue: { t: 'Seguir camión', c: 'La cámara acompaña a un camión desde la portería: espera en la cola, entra al andén, se carga y sale.' },
  v_dron: { t: 'Vista de dron', c: 'Vuelo automático alrededor de la planta. Ideal como fondo mientras se explica o para el video de respaldo.' },
  techos: { t: 'Quitar o poner techos', c: 'Oculta los techos de las naves para ver el interior desde arriba.' },
  etiquetas: { t: 'Etiquetas', c: 'Muestra u oculta los nombres de las zonas y máquinas. Clic en una etiqueta: lleva a esa zona.' },
  tour: { t: 'Recorrido guiado', u: ['U1', 'U2', 'U3', 'U4', 'U5', 'U6'], c: () => `Presentación de ${window.RECORRIDO.length} paradas que recorre la planta y explica cada unidad del curso. Unos ${Math.round(window.RECORRIDO.reduce((a, x) => a + x.duracion, 0) / 60)} minutos.`,
    l: `<p>El recorrido mueve la cámara, abre el panel correcto y muestra un texto para cada parada. Es la guía de la exposición.</p><ul><li><b>→ / ←</b>: siguiente o anterior parada.</li><li><b>N</b>: muestra el guion del expositor dentro del cuadro.</li><li><b>Esc</b>: sale del recorrido.</li></ul>
    <ul><li><b>M</b> o «Pantalla limpia»: oculta todo lo secundario y agranda el texto para el proyector.</li></ul>
    <p>Algunas paradas <b>bajan a la vista a pie</b> (marcadas «A PIE» y con un punto verde en la barra de paradas). Las paradas de la Unidad 6 corren el análisis solas. Una flecha dorada señala en el 3D la máquina de la que se habla, y un marco dorado, el indicador o la conclusión que hay que mirar. Los nombres de máquinas del texto se pueden señalar con el mouse para ubicarlas.</p>` },
  escenario: { t: 'Escenario', u: ['U6'], c: 'Cambia los parámetros de la planta en vivo. Los mismos escenarios se comparan estadísticamente en el panel U6.',
    l: `<ul><li><b>A · Operación actual:</b> los parámetros base.</li>
    <li><b>B · Mantenimiento preventivo de la llenadora:</b> la escala de la Weibull de fallas sube de 150 a 270 min, así que la llenadora falla menos.</li>
    <li><b>C · Un montacargas más en despacho:</b> 10 en lugar de 9. Atiende más camiones a la vez.</li>
    <li><b>D · Demanda alta de camiones:</b> el tiempo medio entre llegadas baja de 1,60 a 1,45 min (de 37,5 a 41,4 camiones por hora).</li></ul>
    <p>Al cambiar de escenario la corrida en vivo vuelve a empezar desde las 06:00. Todos los escenarios usan las mismas semillas (<b>números aleatorios comunes</b>), así que las diferencias se deben al cambio y no al azar.</p>` },
  pausa: { t: 'Pausa', c: 'Detiene el reloj de la simulación (también con la barra espaciadora). La cámara se puede seguir moviendo.' },
  velocidad: { t: 'Velocidad de la simulación', u: ['U1'], c: 'Cuántos minutos simulados pasan por cada segundo real. A 5 min/s, un turno de 8 h se ve en 96 segundos.',
    l: `<p>El modelo no avanza segundo a segundo: es <b>de eventos discretos</b>. El reloj salta de un evento al siguiente (una caja entra a una máquina, una máquina falla, llega un camión) y entre dos eventos el estado no cambia.</p>
    <p>Para dibujar el 3D, en cada cuadro se procesan todos los eventos hasta el tiempo t + Δt·velocidad. La velocidad cambia el ritmo de la animación, pero <b>no los resultados</b>: el turno da lo mismo a 0,25 min/s que a 60 min/s.</p>` },
  reiniciar: { t: 'Reiniciar', u: ['U2'], c: 'Vuelve a empezar el turno a las 06:00 con la misma semilla, así que se repite exactamente la misma historia.',
    l: `<p>Los números aleatorios del modelo salen del generador BBS con una semilla fija. Por eso la simulación es <b>reproducible</b>: al reiniciar se repiten las mismas fallas, las mismas llegadas de camiones y el mismo resultado. Es lo que permite verificar el modelo y que el notebook de Python dé exactamente los mismos números.</p>` },
  calidad: { t: 'Calidad gráfica', c: 'Activa o desactiva las sombras y el suavizado. Si la computadora va lenta, pásala a calidad baja.' },
  grabar: { t: 'Grabar video', c: 'Graba lo que se ve en el 3D, con los indicadores, en un video .webm. Se descarga al presionar otra vez. Sirve como respaldo para la exposición.' },
  excel: { t: 'Exportar a Excel', u: ['U6'], c: 'Descarga un libro de Excel con parámetros, generador, réplicas, intervalos de confianza, longitud de réplica y escenarios.',
    l: `<p>Si algún análisis de la Unidad 6 todavía no se corrió, primero se ejecuta (tarda unos segundos). El libro tiene estas hojas: Portada, Parámetros, Variables U4-U5, Generador BBS U2-U3, Réplicas turno, Producción por hora, Intervalos de confianza, Longitud de réplica, Escenarios y Planta en vivo.</p>` },
  ayuda: { t: 'Ayuda y glosario', c: 'Explica cómo usar la simulación y reúne todas las explicaciones en un solo lugar.' },
  abrirPanel: { t: 'Panel de análisis', u: ['U1', 'U2', 'U3', 'U4', 'U5', 'U6'], c: 'Abre el panel con los números de la planta en vivo y una pestaña por cada unidad del curso.' },
  pcerrar: { t: 'Cerrar el panel', c: 'Oculta el panel de análisis para ver toda la planta.' },
  paseo: { t: 'Paseo automático a pie', u: ['U1'], c: 'La cámara camina sola por el pasillo y se detiene frente a cada estación con su explicación.' },

  /* leyenda */
  est_proc: { t: 'Procesando', u: ['U1'], c: 'La máquina tiene cajas adentro y trabaja.', l: L_ESTADOS },
  est_hambre: { t: 'Sin cajas (hambrienta)', u: ['U1'], c: 'La máquina está lista, pero no le llegan cajas porque la cinta de entrada está vacía.', l: L_ESTADOS },
  est_bloq: { t: 'Bloqueada', u: ['U1'], c: 'La máquina no puede soltar su caja porque la cinta de salida está llena.', l: L_ESTADOS },
  est_falla: { t: 'En falla', u: ['U1', 'U4'], c: 'La máquina está descompuesta y en reparación. Su duración es una variable aleatoria.', l: L_ESTADOS },
  ley_cajav: { t: 'Caja de envases vacíos', c: 'Cajas con botellas retornables vacías que entran a la línea, antes de la lavadora.' },
  ley_botv: { t: 'Botellas vacías limpias', c: 'Botellas sueltas, ya lavadas, que van hacia la llenadora. Cada grupo de 6 del 3D representa una caja de 12.', l: L_BUFFER },
  ley_botll: { t: 'Botellas llenas', c: 'Botellas ámbar con tapa corona, después de la llenadora. Después de la etiquetadora llevan etiqueta.', l: L_BUFFER },
  ley_cajall: { t: 'Caja llena', c: 'Cajas de 12 botellas llenas, después de la encajonadora, que van a formar pallets.' },

  /* HUD */
  hud_reloj: { t: 'Reloj de la simulación', u: ['U1'], c: 'Hora simulada del turno, que empieza a las 06:00. Avanza de evento en evento, no al ritmo del reloj real.',
    v: () => `t = ${fmt(M().t, 2)} min desde el inicio · ${fmt(M().eventos)} eventos procesados`,
    l: `<p>El <b>reloj de simulación</b> es la variable t del modelo, en minutos desde el inicio del turno. Se avanza con el método <b>de avance al próximo evento</b> (U1):</p>
    <ol><li>Se toma de la lista de eventos futuros el evento con menor tiempo.</li><li>El reloj salta a ese tiempo.</li><li>Se ejecuta el evento (cambia el estado y puede programar eventos nuevos).</li><li>Se repite.</li></ol>
    <p>El turno dura 480 min (06:00 a 14:00). La corrida en vivo sigue después y muestra los días siguientes; el análisis terminal del panel U6 usa exactamente 480 min por réplica.</p>` },
  hud_cajas: { t: 'Producción', u: ['U1', 'U6'], c: 'Cajas que ya salieron paletizadas y su volumen en hectolitros (hL).',
    v: () => `${fmt(M().cajasProd)} cajas · ${fmt(M().botellasOK)} botellas conformes · ${fmt(M().mlOK / 1e5, 2)} hL`,
    l: `<p><b>Cajas producidas:</b> cajas que completaron la línea y se paletizaron.</p>
    <p><b>Hectolitros (hL):</b> la suma del contenido real de cada botella conforme, dividida por 100 000 (1 hL = 100 L = 100 000 mL). Es un <b>atributo</b> de cada caja que el modelo arrastra desde la llenadora.</p>
    <p><b>¿Por qué no 24 000 cajas por turno?</b> A 50 cajas/min durante 480 min serían 24 000. La simulación da unas 17 800 porque la línea arranca vacía (el pasteurizador tarda 45 min), la llenadora falla unas 3 veces por turno y las otras máquinas a veces la dejan sin cajas. Ese efecto de la variabilidad es lo que un cálculo con promedios no ve.</p>` },
  hud_oee: { t: 'OEE de la llenadora', u: ['U6'], c: 'Eficiencia global del equipo: disponibilidad × rendimiento × calidad. Un valor de 85 % se considera de clase mundial.',
    v: () => { const k = window.APP.kpis(); return `${pct(k.disp)} × ${pct(k.rend)} × ${pct(k.cal, 2)} = <b>${pct(k.oee)}</b>`; },
    l: `<p>El OEE (<i>Overall Equipment Effectiveness</i>) se calcula para la llenadora porque es el cuello de botella: lo que ella pierde, lo pierde toda la línea.</p>
    <ul><li><b>Disponibilidad (A)</b> = 1 − tiempo en falla / tiempo transcurrido.</li>
    <li><b>Rendimiento (R)</b> = cajas procesadas / (50 cajas/min × tiempo sin fallas). Baja cuando la llenadora está sin cajas o bloqueada.</li>
    <li><b>Calidad (C)</b> = 1 − botellas rechazadas por el FBI / botellas llenadas.</li></ul>
    <p>Al inicio del turno el OEE es bajo porque la línea arranca vacía. Después se estabiliza alrededor del 83 %.</p>` },
  hud_camiones: { t: 'Camiones', u: ['U4', 'U6'], c: 'Camiones que esperan en el patio y su espera media antes de entrar a un andén (Wq).',
    v: () => { const m = M(); return `${m.cola.length} en cola · ${m.p.andenes - m.andenesLibres} cargando · ${m.atendidos} atendidos · Wq = ${fmt(window.APP.kpis().wq, 2)} min`; },
    l: `<p>El despacho es un <b>sistema de colas</b>:</p>
    <ul><li><b>Llegadas:</b> el tiempo entre camiones es exponencial con media 1,60 min (C1), es decir, unos 37,5 camiones por hora, que siguen una Poisson (D1).</li>
    <li><b>Servidores:</b> un camión necesita un andén libre (hay 12), un montacargas de despacho libre (hay 9) y stock suficiente en el almacén.</li>
    <li><b>Servicio:</b> la carga dura una normal N(11,97; 1,01) min (C2). El pedido sale de una distribución empírica de 40 a 160 cajas (D8).</li>
    <li><b>Disciplina:</b> FIFO, el primero que llega es el primero en cargar.</li></ul>
    <p><b>Wq</b> es la espera media en el patio de los camiones que ya entraron a un andén. Con 9 montacargas se pueden atender unos 45 camiones por hora, así que la utilización es cercana al 83 %. Por eso a veces se forma cola.</p>` },
  motor: { t: 'Motor de eventos discretos', u: ['U1'], c: 'Estado interno del modelo: reloj, eventos procesados y eventos pendientes en la lista de eventos futuros.', l: () => AY.h_fel.l },

  /* pestañas */
  tab_planta: { t: 'Planta en vivo', u: ['U1'], c: 'Indicadores del turno, estado de cada máquina y nivel de cada cinta, actualizados en vivo.' },
  tab_u1: { t: 'U1 · Modelo', u: ['U1'], c: 'Los elementos del sistema en vivo, la lista de eventos futuros, la bitácora de fallas y los 10 pasos del estudio.' },
  tab_numeros: { t: 'U2·U3 · Números', u: ['U2', 'U3'], c: 'El generador BBS y las seis pruebas estadísticas de sus números. Puedes probar otra semilla.' },
  tab_variables: { t: 'U4·U5 · Variables', u: ['U4', 'U5'], c: 'Las variables aleatorias de la PEB, su distribución, su validación y cómo se generan.' },
  tab_u6: { t: 'U6 · Análisis', u: ['U6'], c: 'Réplicas e intervalos de confianza, longitud de la réplica y comparación de escenarios.' },
  sub_terminal: { t: 'Réplicas terminales', u: ['U6'], c: 'Simulación terminal: muchos turnos de 8 h independientes y un intervalo de confianza para la media.', l: () => AY.h_terminal.l },
  sub_noterminal: { t: 'Longitud de réplica', u: ['U6'], c: 'Simulación no terminal: operación continua, calentamiento y cuántas horas simular.', l: () => AY.h_noterminal.l },
  sub_escenarios: { t: 'Escenarios', u: ['U6'], c: 'Comparación de A, B, C y D con números aleatorios comunes y diferencias pareadas.', l: () => AY.h_escenarios.l },

  /* panel planta */
  h_kpis: { t: 'Indicadores de la corrida en vivo', u: ['U1', 'U6'], c: 'Resumen del turno que se está simulando en el 3D.',
    l: `<ul><li><b>Reloj:</b> hora del turno y t en minutos.</li><li><b>Cajas y botellas conformes:</b> producción terminada.</li><li><b>Volumen conforme:</b> la suma de los mL de cada botella buena, en hL.</li>
    <li><b>OEE:</b> disponibilidad × rendimiento × calidad de la llenadora.</li><li><b>Rechazos:</b> botellas vacías defectuosas en el EBI (D2) y botellas fuera de especificación en el FBI (C5).</li>
    <li><b>Camiones:</b> atendidos, en cola y cargando, y la espera media en el patio (Wq).</li><li><b>Almacén:</b> stock de producto terminado. Sube con cada pallet y baja con cada pedido.</li></ul>
    <p>Son los mismos indicadores que el análisis de la Unidad 6 mide en cada réplica.</p>` },
  h_estados: { t: 'Estado de cada máquina', u: ['U1'], c: 'Estado actual, cajas procesadas, fallas y el % del tiempo que cada máquina pasó en cada estado.', l: L_ESTADOS + `<p><b>Cómo leer la barra:</b> el verde es el tiempo útil. Las máquinas antes de la llenadora tienen mucho azul (bloqueadas) y las de después mucho amarillo (sin cajas): la llenadora marca el ritmo.</p>` },
  h_buffers: { t: 'Cintas de acumulación', u: ['U1'], c: 'Cuántas cajas hay en cada cinta frente a su capacidad.', l: L_BUFFER },
  th_barras: { t: 'Tiempo por estado', u: ['U1'], c: 'Proporción del tiempo transcurrido que la máquina pasó procesando (verde), sin cajas (amarillo), bloqueada (azul) y en falla (rojo).', v: (c) => c.el && c.el.dataset.pct ? c.el.dataset.pct : '', l: L_ESTADOS },
  th_cajas: { t: 'Cajas procesadas', c: 'Cajas que ya salieron de la máquina desde el inicio de la corrida.' },
  th_fallas: { t: 'Fallas', u: ['U4'], c: 'Cuántas veces falló la máquina. El tiempo entre fallas y la duración de cada reparación son variables aleatorias.' },
  th_estado: { t: 'Estado actual', u: ['U1'], c: 'Procesando, sin cajas, bloqueada o en falla.', l: L_ESTADOS },
  fila_maq: { t: (c) => `${+c.arg + 1}. ${PEB.ESTACIONES[c.arg].nombre}`, c: 'Clic en la fila: ver sus parámetros abajo. Clic derecho: explicación completa.', v: (c) => vivoMaquina(+c.arg), l: (c) => largoMaquina(+c.arg) },
  h_ficha: { t: 'Ficha de la máquina', u: ['U4'], c: 'Parámetros de la máquina elegida: velocidad, tránsito, capacidad y distribuciones de falla y reparación.', l: (c) => largoMaquina(+c.arg) },
  k_volumen: { t: 'Volumen conforme', c: 'Suma de los mililitros reales de cada botella que pasó el inspector de llenado, expresada en hectolitros.' },
  k_rechazos: { t: 'Botellas rechazadas', u: ['U4', 'U5'], c: `EBI: botellas vacías defectuosas (Bernoulli, p = ${P.pEBI}). FBI: botellas con contenido fuera de ${P.limites[0]}–${P.limites[1]} mL (normal C5).` },
  k_camiones: { t: 'Camiones', c: 'Atendidos en el turno, esperando en el patio y cargando en un andén.', l: () => AY.hud_camiones.l },
  k_wq: { t: 'Espera media en el patio (Wq)', u: ['U6'], c: 'Promedio del tiempo que esperó cada camión entre su llegada y su entrada al andén.', l: () => AY.hud_camiones.l },
  k_almacen: { t: 'Almacén de producto terminado', c: `Stock en cajas. Empieza con ${fmt(P.stockInicial)} cajas (${P.stockInicial / P.cajasPorPallet} pallets), sube con cada pallet que llega y baja con cada pedido cargado.` },

  /* panel U1 */
  h_elementos: { t: 'Elementos del sistema', u: ['U1'], c: 'Los componentes de un modelo de eventos discretos, con sus valores en este momento.',
    l: `<ul><li><b>Entidades:</b> lo que fluye por el sistema y se transforma: cajas, pallets y camiones.</li><li><b>Atributos:</b> características de cada entidad: botellas buenas, mL de cada botella, hora de ingreso; en el camión, el tamaño del pedido.</li>
    <li><b>Localizaciones:</b> lugares donde las entidades esperan o se procesan: máquinas, cintas, zona de pallets, almacén, patio y andenes.</li><li><b>Recursos:</b> lo que se necesita para hacer una actividad y es limitado: montacargas y andenes.</li>
    <li><b>Estado del sistema:</b> las variables que describen todo en un instante (estado de cada máquina, cajas en cada cinta, cola).</li><li><b>Eventos:</b> los instantes en que el estado cambia.</li><li><b>Reloj:</b> el tiempo simulado.</li></ul>` },
  e_entidades: { t: 'Entidades', u: ['U1'], c: 'Lo que fluye y se transforma en el sistema: cajas, pallets y camiones.' },
  e_atributos: { t: 'Atributos', u: ['U1'], c: 'Características propias de cada entidad, como las botellas buenas y los mL de una caja o el pedido de un camión.' },
  e_localizaciones: { t: 'Localizaciones', u: ['U1'], c: 'Lugares donde las entidades esperan o se procesan.' },
  e_recursos: { t: 'Recursos', u: ['U1'], c: 'Medios limitados que hacen falta para una actividad: montacargas y andenes.' },
  e_estado: { t: 'Estado del sistema', u: ['U1'], c: 'Conjunto de variables que describen el sistema en un instante.' },
  e_eventos: { t: 'Eventos', u: ['U1'], c: 'Instantes en que cambia el estado. Entre dos eventos no pasa nada, por eso el reloj salta.' },
  h_fel: { t: 'Lista de eventos futuros (FEL)', u: ['U1'], c: 'La agenda del modelo: los eventos ya programados, ordenados por tiempo. El primero es el próximo en ocurrir.',
    l: `<p>Cuando ocurre un evento, el modelo programa los que se derivan de él. Por ejemplo, al entrar una caja a la llenadora se programa su salida 1,5 min después; al llegar un camión se programa la llegada del siguiente con un tiempo exponencial (C1); al fallar una máquina se programa el fin de su reparación.</p>
    <p>La lista es un <b>montículo binario</b> ordenado por tiempo. Si dos eventos tienen el mismo tiempo, se respeta el orden en que se crearon, y por eso la simulación es determinista y reproducible.</p>
    <p>Tipos de evento: entrada y salida de una caja, falla, reparación, llegada de camión, fin de carga, llegada de un pallet al almacén, regreso del montacargas y registro horario.</p>` },
  h_bitacora: { t: 'Bitácora de fallas y reparaciones', u: ['U4'], c: 'Historial de las fallas del turno con su hora y la duración de la reparación.' },
  h_pasos: { t: 'Los 10 pasos de un estudio de simulación', u: ['U1'], c: 'La metodología de la Unidad 1 aplicada a este proyecto, de la definición del sistema a la documentación.',
    l: `<p>Los pasos son: definición del sistema, modelo base, recolección y análisis de datos, modelo preliminar, verificación, validación, modelo final, escenarios, análisis y documentación.</p><p>El paso que queda <b>pendiente</b> es la validación con datos reales: los parámetros son supuestos. Habría que comparar la producción simulada con la histórica de la planta antes de usar el modelo para decidir.</p>` },

  /* panel U2·U3 */
  h_bbs: { t: 'Generador Blum, Blum y Shub', u: ['U2'], c: 'Generador de números pseudoaleatorios: X(i+1) = X(i)² mod m, con m = p·q y p, q primos.',
    l: `<p><b>Cómo funciona.</b> Se parte de una semilla X₀. Cada número se obtiene elevando al cuadrado el anterior y tomando el residuo de dividir por m = p·q = 20 543 × 20 663 = 424 480 009. El número entre 0 y 1 es r = X/(m − 1).</p>
    <p><b>Condiciones:</b> p y q son primos con p ≡ q ≡ 3 (mod 4) (primos de Blum; además son primos seguros), y la semilla debe ser primo relativo con m. Se descartan los 10 primeros valores.</p>
    <p><b>En el modelo:</b> cada fuente aleatoria tiene su propia corriente, con semilla 1886 + 7919·fuente + 104 729·réplica. 1886 es el año de fundación de la PEB.</p>` },
  f_bbs: { t: 'Fórmula del generador', u: ['U2'], c: 'X(i+1) = X(i)² mod m y r(i) = X(i)/(m − 1). La fila de abajo muestra m = p·q y las condiciones de Blum.', l: () => AY.h_bbs.l },
  th_i: { t: 'Valores del generador', u: ['U2'], c: 'i es la posición, X(i) el entero generado y r(i) el número entre 0 y 1 que usa la simulación.' },
  h_pruebas: { t: 'Pruebas estadísticas', u: ['U3'], c: 'Seis pruebas con α = 0,05 para verificar que los r(i) se comportan como uniformes e independientes.',
    l: `<p>Para cada prueba, la hipótesis nula H₀ dice que los números son aleatorios (uniformes en (0, 1) o independientes, según la prueba). Si el estadístico cae en la zona de aceptación, <b>no se rechaza H₀</b>.</p>
    <p>Un generador solo se usa si pasa todas las pruebas. Escribe otra semilla y presiona <b>Generar y probar</b> para repetirlas.</p>` },
  p_medias: { t: 'Prueba de medias', u: ['U3'], c: 'Verifica que el promedio de los r(i) sea compatible con 0,5: el intervalo es 0,5 ± Z(α/2)/√(12n).' },
  p_varianza: { t: 'Prueba de varianza', u: ['U3'], c: 'Verifica que la varianza sea compatible con 1/12, usando los límites de la Chi-cuadrada con n − 1 grados de libertad.' },
  p_chi: { t: 'Uniformidad · Chi-cuadrada', u: ['U3'], c: 'Divide (0, 1) en m = √n intervalos y compara la frecuencia observada de cada uno con la esperada n/m.' },
  p_ks: { t: 'Uniformidad · Kolmogorov-Smirnov', u: ['U3'], c: 'Compara la distribución acumulada de los datos con la de la uniforme. D es la máxima diferencia; el límite es 1,36/√n.' },
  p_corridas: { t: 'Independencia · Corridas arriba y abajo', u: ['U3'], c: 'Cuenta las rachas de subidas y bajadas consecutivas. Demasiadas o muy pocas indican dependencia.' },
  p_media: { t: 'Independencia · Corridas de la media', u: ['U3'], c: 'Cuenta las rachas de valores por encima y por debajo de 0,5.' },
  g_gU: { t: 'Histograma de los r(i)', u: ['U3'], c: 'Las barras deben quedar cerca de la línea de la uniforme, sin intervalos muy cargados o vacíos.',
    l: `<p>Cada barra es la frecuencia de los r(i) en un intervalo, convertida a densidad. Si el generador es uniforme, todas las barras se acercan a la línea horizontal de densidad 1. Es la versión gráfica de las pruebas Chi-cuadrada y Kolmogorov-Smirnov.</p>` },
  g_gS: { t: 'Gráfico de pares (r(i), r(i+1))', u: ['U3'], c: 'Cada punto une un número con el siguiente. Si son independientes, los puntos llenan el cuadrado sin patrones.',
    l: `<p>Si hubiera dependencia (por ejemplo, que a un número grande siempre le siga uno pequeño), los puntos formarían líneas o zonas vacías. Un generador congruencial malo muestra los puntos en pocas rectas paralelas.</p>` },

  /* panel U4·U5 */
  h_variables: { t: 'Variables aleatorias de la PEB', u: ['U4', 'U5'], c: 'Cada variable del trabajo de la Unidad 4, la distribución ajustada y el método de la Unidad 5 que la genera.',
    l: `<p><b>U4:</b> con datos de cada proceso se propuso una distribución y se validó con una prueba de bondad de ajuste (Chi-cuadrada, Kolmogorov-Smirnov o Anderson-Darling).</p>
    <p><b>U5:</b> para simular, cada distribución necesita un método para convertir los r del generador en valores x:</p>
    <ul><li><b>Transformada inversa:</b> se despeja x de F(x) = r. Sirve para la exponencial, Weibull, log-logística y empírica.</li>
    <li><b>Box-Muller:</b> con dos r se obtienen dos normales estándar; sirve para la normal y la lognormal.</li>
    <li><b>Convolución:</b> la Erlang es la suma de k exponenciales.</li>
    <li><b>Comparación directa:</b> para la Bernoulli, x = 1 si r &lt; p.</li></ul>
    <p>Clic en una fila para ver la fórmula, los primeros valores paso a paso y el histograma.</p>` },
  fila_var: { t: 'Variable aleatoria', u: ['U4', 'U5'], c: 'Clic para ver su fórmula, los primeros valores generados paso a paso y el histograma frente a la distribución teórica.' },
  th_dist: { t: 'Distribución', u: ['U4'], c: 'Distribución de probabilidad ajustada en la Unidad 4, con sus parámetros.' },
  th_metodo: { t: 'Método de generación', u: ['U5'], c: 'Cómo se convierte un número r uniforme en un valor de esta distribución.', l: () => AY.h_variables.l },
  h_var: { t: 'Detalle de la variable', u: ['U4', 'U5'], c: 'Distribución, prueba de bondad de ajuste de la U4, uso en el modelo, fórmula de generación y los primeros valores paso a paso.' },
  f_var: { t: 'Fórmula de generación', u: ['U5'], c: 'Cómo se obtiene x a partir de uno o más números r del generador BBS.', l: () => AY.h_variables.l },
  th_gen: { t: 'Generación paso a paso', u: ['U5'], c: 'Para los primeros valores: cuántos r se usaron, el último r y el valor x obtenido.' },
  g_gV: { t: 'Valores generados frente a la teoría', u: ['U4', 'U5'], c: 'Histograma de 4 000 valores generados (azul) frente a la densidad teórica (naranja). Si coinciden, el método de generación es correcto.' },

  /* panel U6 */
  h_terminal: { t: 'Simulación terminal', u: ['U6'], c: 'El turno tiene un inicio (06:00, línea vacía) y un fin natural (14:00). Se corren r turnos independientes.',
    l: `<p>Una <b>simulación terminal</b> tiene un evento natural de fin y condiciones iniciales reales, así que no se descarta nada. Para estimar la producción media de un turno:</p>
    <ol><li>Se corren <b>r réplicas</b>, cada una con semillas distintas (independientes).</li><li>Cada réplica da un valor X(j), por ejemplo los hL del turno.</li>
    <li>Se calculan la media x̄ y la desviación S de los r valores.</li><li>Se construye el intervalo de confianza para la media verdadera μ.</li></ol>
    <p><b>Fórmula A (t de Student):</b> x̄ ± t(α/2, r−1)·S/√r. Supone que X es aproximadamente normal, lo cual es razonable porque la producción del turno es la suma de miles de cajas.</p>
    <p><b>Fórmula B (Tchebycheff):</b> x̄ ± S/√(r·α). No supone ninguna distribución, por eso es más ancha.</p>` },
  h_tablarep: { t: 'Tabla de réplicas', u: ['U6'], c: 'Cada fila es un turno completo simulado con otras semillas. La última fila resume la media y la desviación.' },
  h_ic: { t: 'Intervalo de confianza', u: ['U6'], c: 'Rango donde está la media verdadera del indicador con la confianza elegida.', l: () => AY.h_terminal.l },
  f_ic: { t: 'Cálculo del intervalo', u: ['U6'], c: 'Fórmula A con t de Student y fórmula B con Tchebycheff, con los números de esta corrida.', l: () => AY.h_terminal.l },
  concl_terminal: { t: 'Conclusión', u: ['U6'], c: 'Interpretación del intervalo para la gerencia.',
    l: `<p>"Con 95 % de confianza, la producción media del turno está entre A y B" significa que, si se repitiera muchas veces el procedimiento completo (correr r réplicas y calcular el intervalo), el 95 % de los intervalos contendría la media verdadera.</p><p>No significa que el 95 % de los turnos caiga en ese rango: el intervalo es para la <b>media</b>, no para un turno individual. Para un intervalo más angosto hay que correr más réplicas: el ancho baja con √r.</p>` },
  g_gT1: { t: 'Producción acumulada por réplica', u: ['U6'], c: 'Cada línea gris es un turno simulado; la azul es el promedio. La dispersión al final del turno es la variabilidad entre réplicas.',
    l: `<p>Todas las líneas empiezan planas: durante la primera hora casi no sale producción porque la línea arranca vacía. Después suben con pendientes distintas según las fallas de cada turno. La separación entre las líneas a las 14:00 es justamente lo que mide S.</p>` },
  g_gT2: { t: 'Valores por réplica e intervalos', u: ['U6'], c: 'Puntos: el valor de cada réplica. Banda azul: IC con t de Student. Líneas punteadas: IC de Tchebycheff.',
    l: `<p>Es normal que varios puntos queden fuera de la banda: el intervalo es para la <b>media</b>, no para cada turno. La banda de Tchebycheff es más ancha porque no supone normalidad.</p>` },
  th_replica: { t: 'Réplica', u: ['U6'], c: 'Número de la corrida independiente. La réplica j usa la misma semilla en todos los escenarios.' },
  h_noterminal: { t: 'Simulación no terminal', u: ['U6'], c: 'Operación continua sin un fin natural: se descarta el calentamiento y se calcula cuántas horas simular.',
    l: `<p>Si la línea trabaja sin parar, la pregunta es <b>cuánto debe durar la corrida</b> para estimar la producción media por hora en estado estable.</p>
    <ol><li><b>Calentamiento:</b> la línea arranca vacía y las primeras horas no representan la operación normal (sesgo inicial). Se descartan.</li>
    <li><b>Piloto:</b> se toman n' horas y se calcula su desviación S.</li>
    <li><b>Longitud n</b> para una exactitud ±e con confianza 1 − α:<br>con Z (σ conocida): n = (S·Z(α/2)/e)²<br>con t (σ estimada con el piloto): n = (S·t(α/2, n'−1)/e)²<br>con Tchebycheff (sin suponer normalidad): n = (1/α)(S/e)²</li></ol>
    <p>Siempre se redondea hacia arriba. Tchebycheff da el n más grande porque es el más conservador.</p>` },
  f_lr: { t: 'Longitud de la réplica', u: ['U6'], c: 'Las tres fórmulas con los números del piloto. n se redondea hacia arriba.', l: () => AY.h_noterminal.l },
  concl_noterminal: { t: 'Conclusión', u: ['U6'], c: 'Cuántas horas hay que simular después del calentamiento para lograr la exactitud pedida.', l: () => AY.h_noterminal.l },
  g_gN: { t: 'Producción por hora en una corrida continua', u: ['U6'], c: 'Rojo: calentamiento descartado. Verde: piloto. Línea azul: media móvil (método de Welch). Punteada: media sin calentamiento.',
    l: `<p>La primera hora sale casi en cero (sesgo inicial): por eso se descarta el calentamiento. Después, la producción por hora oscila mucho por las fallas. Esa variabilidad hace que se necesiten decenas de horas para estimar la media con precisión.</p>` },
  h_escenarios: { t: 'Comparación de escenarios', u: ['U6', 'U5'], c: 'Se corren A, B, C y D con las mismas semillas y se compara cada uno con A réplica por réplica.',
    l: `<p><b>Números aleatorios comunes</b> (reducción de varianza, U5): la réplica j de todos los escenarios usa las mismas corrientes de números aleatorios. Así, en la réplica 3 la llenadora "intenta" fallar en los mismos momentos en A y en B, y la diferencia se debe al cambio y no al azar.</p>
    <p>Para cada escenario s se calcula la diferencia pareada d(j) = X(j) del escenario s − X(j) de A, y su intervalo con t de Student. <b>Si el intervalo no contiene el 0, la diferencia es estadísticamente significativa.</b></p>
    <p>C y D solo cambian el despacho. Como la línea usa sus propias corrientes, su producción es idéntica a la de A (Δ = 0 exacto).</p>` },
  h_diferencias: { t: 'Diferencias con el escenario A', u: ['U6'], c: 'Δ e intervalo de confianza de la diferencia pareada. En verde: el IC no contiene el 0, la diferencia es significativa.', l: () => AY.h_escenarios.l },
  concl_escenarios: { t: 'Lectura para la gerencia', u: ['U6'], c: 'La recomendación que sale de la comparación de escenarios.', l: () => AY.h_escenarios.l },
  g_gE1: { t: 'Producción media por escenario', u: ['U6'], c: 'Barras: media de las réplicas. Líneas: IC del 95 %. Para decidir se usa la tabla de diferencias pareadas, no el traslape de las barras.',
    l: `<p>Dos intervalos que se traslapan no prueban que no haya diferencia: con números aleatorios comunes, la diferencia pareada tiene mucha menos varianza que cada escenario por separado. Por eso la conclusión sale de la tabla de diferencias.</p>` },
  g_gE2: { t: 'Espera media de los camiones por escenario', u: ['U6'], c: 'C (un montacargas más) reduce la espera; D (demanda alta) la aumenta mucho.', l: () => AY.g_gE1.l },
  in_esc: { t: 'Escenario a analizar', u: ['U6'], c: 'Qué conjunto de parámetros se simula en las réplicas.', l: () => AY.escenario.l },
  in_r: { t: 'Número de réplicas r', u: ['U6'], c: 'Cuántos turnos independientes se simulan. Más réplicas dan un intervalo más angosto (el ancho baja con √r).' },
  in_conf: { t: 'Nivel de confianza', u: ['U6'], c: '1 − α. A mayor confianza, intervalo más ancho.' },
  in_kpi: { t: 'Indicador', u: ['U6'], c: 'Qué resultado del turno se analiza: producción, cajas, OEE, espera de camiones o almacén final.' },
  in_horas: { t: 'Horas de la corrida', u: ['U6'], c: 'Duración de la corrida continua que se observa hora por hora.' },
  in_cal: { t: 'Calentamiento', u: ['U6'], c: 'Horas iniciales que se descartan porque la línea arranca vacía.' },
  in_pil: { t: 'Piloto n′', u: ['U6'], c: 'Horas que se usan para estimar la desviación S antes de calcular n.' },
  in_e: { t: 'Exactitud e', u: ['U6'], c: 'Error máximo tolerado en la media, en cajas/h. Pedir la mitad de error cuadruplica las horas necesarias.' },
  in_correr: { t: 'Correr', u: ['U6'], c: 'Ejecuta el análisis en el navegador con el mismo modelo del 3D. Tarda unos segundos.' },
  in_sem: { t: 'Semilla X₀', u: ['U2'], c: 'Valor inicial del generador. La PEB usa 1886, su año de fundación.' },
  in_n: { t: 'Cantidad de números n', u: ['U3'], c: 'Cuántos r(i) se generan para las pruebas.' },
  in_probar: { t: 'Generar y probar', u: ['U2', 'U3'], c: 'Genera n números con la semilla indicada y les aplica las seis pruebas.' },
  concl_bbs: { t: 'Conclusión de las pruebas', u: ['U3'], c: 'Si el generador pasa las seis pruebas, sus números se pueden usar en la simulación.' },

  /* tu escenario (U6) */
  sub_propio: { t: 'Tu escenario', u: ['U6'], c: 'Arma tu propio escenario con palancas y compáralo con A usando números aleatorios comunes.', l: () => AY.h_propio.l },
  h_propio: { t: 'Tu escenario: ¿qué pasaría si…?', u: ['U6', 'U5'], c: 'Experimento propio: cambias parámetros de la planta y el modelo dice si el cambio mejora, empeora o no hace diferencia.',
    l: `<p>Es el paso 8 de un estudio de simulación (escenarios) hecho a medida. Para cada réplica j se simula un turno de A y otro de tu escenario con <b>las mismas semillas</b> (números aleatorios comunes). Se calcula la diferencia d(j) = tu escenario − A y su intervalo con t de Student.</p>
    <ul><li>Si el intervalo <b>no contiene el 0</b>, el cambio tiene un efecto real: «mejora» o «empeora».</li><li>Si lo contiene, con esas réplicas no se puede afirmar que haya diferencia. Se puede aumentar r.</li></ul>
    <p>El panel también aplica el <b>método del periodo activo</b> para detectar el cuello de botella: la estación que pasa más tiempo activa (procesando o en falla). Si al mejorar una máquina el cuello de botella se traslada a otra, invertir más en la primera ya no aumenta la producción.</p>
    <p>Con «Ver tu escenario en el 3D» la planta en vivo corre con tus parámetros.</p>` },
  pal: { t: (c) => PAL_TXT[c.arg][0], u: ['U6'], c: (c) => PAL_TXT[c.arg][1] },
  in_comparar: { t: 'Comparar con A', u: ['U6'], c: 'Corre r turnos de A y r de tu escenario con las mismas semillas y calcula las diferencias.' },
  in_ver: { t: 'Ver tu escenario en el 3D', c: 'Reinicia la planta en vivo con tus parámetros (escenario «E · Tu escenario» del selector de arriba).' },
  h_resprop: { t: 'A frente a tu escenario', u: ['U6'], c: 'Media de cada indicador en A y en tu escenario, la diferencia pareada con su IC y el veredicto.', l: () => AY.h_propio.l },
  concl_propio: { t: 'Lectura para la gerencia', u: ['U6'], c: 'Conclusión automática: qué cambió de forma significativa y dónde quedó el cuello de botella.', l: () => AY.h_propio.l },
  g_gP1: { t: 'Diferencia de producción réplica por réplica', u: ['U6', 'U5'], c: 'Cada punto es tu escenario − A en una réplica. Si la banda azul (IC) queda toda de un lado de la línea roja (cero), la diferencia es significativa.', l: () => AY.h_propio.l },
  g_gP2: { t: 'Diferencia de espera de los camiones', u: ['U6'], c: 'Igual que la gráfica anterior, para Wq. Valores negativos significan que los camiones esperan menos.', l: () => AY.h_propio.l },
  /* gráficas en vivo */
  capa_tend: { t: 'Gráficas en vivo', c: 'Muestra u oculta la tarjeta con la producción por hora y la cola de camiones de la corrida en vivo.' },
  tend_prod: { t: 'Producción por hora', u: ['U6'], c: 'Cajas paletizadas en cada hora del turno. La barra punteada es la hora en curso; la línea dorada, la capacidad nominal de la llenadora (3 000 cajas/h).',
    l: `<p>La primera hora sale casi vacía porque la línea arranca sin cajas: el pasteurizador tarda 45 min. Es el <b>calentamiento</b> que se descarta en la simulación no terminal (U6).</p><p>Después, las horas con una falla larga de la llenadora caen claramente. La distancia entre las barras y la línea dorada es la capacidad que se pierde: lo que mide el OEE.</p>` },
  tend_cola: { t: 'Cola de camiones', u: ['U6'], c: 'Camiones esperando en el patio a lo largo del turno, con su media (línea verde).',
    l: `<p>La cola sube y baja por la llegada aleatoria de camiones (exponencial, C1) y por la duración de las cargas (normal, C2). Con una utilización cercana al 83 % se forman colas cortas que se vacían. Si el almacén se queda sin stock suficiente, los camiones esperan aunque haya montacargas libres.</p>` },
  g_gVivoP: { t: 'Producción por hora', u: ['U6'], c: 'Cajas por hora de la corrida en vivo, frente a la capacidad nominal de la llenadora.', l: () => AY.tend_prod.l },
  g_gVivoC: { t: 'Cola de camiones', u: ['U6'], c: 'Camiones esperando en el patio a lo largo del turno.', l: () => AY.tend_cola.l },

  /* mapa de calor y sonido */
  capa_calor: { t: 'Mapa de calor del cuello de botella', u: ['U1', 'U6'], c: 'Colorea cada máquina según el % del tiempo en el estado elegido y marca el cuello de botella con un anillo rojo que pulsa.', l: () => AY.calor_panel.l },
  calor_panel: { t: 'Mapa de calor · cuello de botella', u: ['U1', 'U6'], c: 'Cada máquina tiene una mancha en el piso y una barra flotante cuya altura y color indican el porcentaje elegido.',
    l: `<p>El <b>cuello de botella</b> es el recurso que limita la producción de toda la línea: mejorar cualquier otra máquina no aumenta la producción. Para encontrarlo se usa el <b>método del periodo activo</b>: el recurso que pasa la mayor parte del tiempo activo (procesando o en falla, es decir, que no espera a nadie) es el cuello de botella.</p>
    <p>Cómo leer el mapa:</p><ul><li><b>Tiempo activo:</b> la barra más alta y roja es el cuello de botella.</li><li><b>Tiempo bloqueada:</b> se encienden las máquinas <i>anteriores</i> al cuello de botella.</li><li><b>Tiempo sin cajas:</b> se encienden las <i>posteriores</i>.</li><li><b>Tiempo en falla:</b> dónde se pierde tiempo por fallas.</li></ul>
    <p>También se miden los montacargas internos: si son pocos, ellos pasan a ser el cuello de botella. Pruébalo en U6 · Tu escenario con 1 montacargas y «Ver tu escenario en el 3D».</p>` },
  calor_metrica: { t: 'Qué se colorea', c: 'Elige el porcentaje del tiempo que muestra el mapa: activo, bloqueada, sin cajas o en falla.', l: () => AY.calor_panel.l },
  calor_escala: { t: 'Escala de color', c: 'Azul: 0 % del tiempo. Amarillo: 50 %. Rojo: 100 %. Acumulado desde el inicio de la corrida.' },
  calor_cb: { t: 'Cuello de botella detectado', u: ['U6'], c: 'El recurso con mayor % de tiempo activo, calculado en vivo desde el inicio del turno, y el que le sigue.', l: () => AY.calor_panel.l },
  capa_narr: { t: 'Narrador de eventos', u: ['U1'], c: 'Subtítulos que cuentan lo que pasa en la línea y por qué: fallas, sus consecuencias, bloqueos, colas y el cierre de cada hora.',
    l: `<p>El narrador lee el estado del modelo en vivo. Cuando una máquina falla calcula, con el nivel actual de las cintas y la velocidad de las máquinas vecinas, en cuántos minutos se llenará la cinta de entrada (y la máquina anterior quedará bloqueada) y en cuántos se vaciará la de salida (y la siguiente quedará sin cajas). Así se ve la <b>propagación de las paradas</b> y para qué sirven las cintas de acumulación.</p><p>Clic en un mensaje de una máquina: abre su explicación.</p>` },
  presentacion: { t: 'Pantalla limpia (modo presentación)', c: 'Oculta la barra superior, la leyenda y las tarjetas, y agranda el texto del recorrido para el proyector. Tecla M para entrar o salir.' },
  capa_sonido: { t: 'Sonido ambiente', c: 'Sonido generado en el navegador: cada máquina zumba con su propio timbre solo cuando procesa, más fuerte cuanto más cerca está la cámara, y suena una alarma cuando falla. Ideal en la vista a pie.' },

  /* objetos 3D */
  maq: { t: (c) => `${+c.arg + 1}. ${PEB.ESTACIONES[c.arg].nombre}`, u: ['U1', 'U4'], c: (c) => MAQ_INFO[PEB.ESTACIONES[c.arg].id][0], v: (c) => vivoMaquina(+c.arg), l: (c) => largoMaquina(+c.arg), accion: 'maquina' },
  hmi: { t: (c) => `Pantalla del operador · ${PEB.ESTACIONES[c.arg].nombre}`, u: ['U1'], c: 'Muestra en vivo el estado de la máquina, las cajas procesadas, las fallas y el nivel de sus cintas.', v: (c) => vivoMaquina(+c.arg), l: (c) => largoMaquina(+c.arg), accion: 'maquina' },
  buffer: { t: (c) => `Cinta: ${PEB.ESTACIONES[c.arg].nombre} → ${PEB.ESTACIONES[+c.arg + 1].nombre}`, u: ['U1'], c: 'Cinta de acumulación con capacidad finita entre dos máquinas.',
    v: (c) => { const b = M().b[c.arg]; return `${b.n} de ${b.cap} cajas (${pct(b.n / b.cap, 0)} llena) · máximo del turno ${b.max}`; }, l: L_BUFFER },
  camion: { t: 'Camión de distribución', u: ['U4', 'U5', 'U6'], c: 'Llega por la portería, espera en el patio, carga en un andén y sale con su pedido.',
    v: (c) => { const m = M(), x = m.camiones.find((y) => y.id === c.arg); if (!x) return 'Ya salió de la planta.'; return `Camión #${x.id} · pedido ${x.pedido} cajas · llegó a las ${hora(x.llega)} · ${x.estado === 'cola' ? `en cola (puesto ${m.cola.indexOf(x) + 1})` : x.estado === 'carga' ? `cargando en el andén ${x.anden + 1}, termina a las ${hora(x.fin)}` : 'saliendo'}`; },
    l: () => AY.hud_camiones.l },
  mont_int: { t: 'Montacargas interno', u: ['U1', 'U5'], c: `Lleva cada pallet de ${P.cajasPorPallet} cajas de la paletizadora al almacén. Es un recurso: hay ${P.montacargasInternos}.`,
    v: () => `Libres ahora: ${M().montInt.libres} de ${M().p.montacargasInternos}`, l: () => MAQ_INFO.palet[1] },
  mont_des: { t: 'Montacargas de despacho', u: ['U1'], c: `Carga los camiones en los andenes. Es el servidor del sistema de colas: hay ${P.montacargasDespacho} (10 en el escenario C).`,
    v: () => `Libres ahora: ${M().montDesLibres} de ${M().p.montacargasDespacho}`, l: () => AY.hud_camiones.l },
  operario: { t: 'Operario', c: 'Personal de la planta. El operario de cada máquina se acerca a ella cuando falla para repararla.' },

  /* zonas */
  z_envasado: { t: 'Nave de envasado', u: ['U1'], c: 'Contiene la línea de embotellado en forma de U: el sistema que se simula con eventos discretos.', accion: 'envasado',
    l: `<p>Recorrido de una caja: <b>despaletizadora → lavadora → inspector de vacías (EBI) → llenadora-coronadora → pasteurizador → etiquetadora → inspector de llenado (FBI) → encajonadora → paletizadora</b>. Luego sigue a la zona de pallets y, en montacargas, al almacén.</p>
    <p>La forma de U (propuesta de distribución de la U1) deja un pasillo peatonal central y acerca la entrada de vacíos y la salida de producto al almacén.</p>` },
  z_almacen: { t: 'Almacén de producto terminado', u: ['U1'], c: 'Recibe los pallets de la línea y abastece a los camiones. Su stock une la producción con el despacho.', accion: 'despacho',
    v: () => `${fmt(M().stock)} cajas (${Math.floor(M().stock / M().p.cajasPorPallet)} pallets) · mínimo del turno ${fmt(M().stockMin)} cajas`,
    l: `<p>Empieza el turno con ${fmt(P.stockInicial)} cajas. Cada pallet que llega suma ${P.cajasPorPallet} cajas y cada camión resta su pedido. Si el stock no alcanza para el pedido del primer camión de la cola, la carga espera. Así se conectan la línea y el despacho.</p><p>La demanda media (unos 37,5 camiones por hora × 74 cajas) es mayor que la producción, por eso el stock baja durante el turno.</p>` },
  z_racks: { t: 'Racks del almacén', c: 'Estanterías con los pallets en stock. La cantidad de pallets visibles sigue al inventario del modelo.', v: () => AY.z_almacen.v() },
  z_andenes: { t: 'Andenes de carga', u: ['U1'], c: `Hay ${P.andenes} andenes. Un camión entra cuando hay un andén y un montacargas libres y stock suficiente.`, v: () => `Andenes libres: ${M().andenesLibres} de ${M().p.andenes}`, l: () => AY.hud_camiones.l },
  z_patio: { t: 'Patio de camiones', u: ['U6'], c: 'Aquí esperan los camiones en cola FIFO hasta que se libera un andén.', v: () => `${M().cola.length} en cola · cola máxima del turno ${M().colaMax}`, l: () => AY.hud_camiones.l },
  z_porteria: { t: 'Portería', u: ['U4'], c: 'Entrada de los camiones. Cada llegada es un evento; el tiempo hasta la siguiente es exponencial con media 1,60 min (C1).', v: () => `${M().camionId} camiones llegaron desde las 06:00`, l: () => AY.hud_camiones.l },
  z_zonapallets: { t: 'Zona de formación de pallets', u: ['U1', 'U5'], c: 'Las cajas de la paletizadora se acumulan aquí hasta completar pallets de 80, que un montacargas lleva al almacén.',
    v: () => `${M().b[8].n} cajas acumuladas · montacargas internos libres ${M().montInt.libres}`, l: () => MAQ_INFO.palet[1] },
  z_sala: { t: 'Sala de control', c: 'Desde aquí se supervisa la línea con un sistema SCADA: estados, velocidades y alarmas de cada máquina.' },
  z_cip: { t: 'Sistema CIP', c: 'Limpieza en sitio (Clean In Place): tanques de soda, ácido y agua caliente para limpiar la llenadora y las tuberías sin desarmarlas. No forma parte del modelo.' },
  z_envases: { t: 'Envases retornables', c: 'Pallets de cajas con botellas vacías que vuelven del mercado. Alimentan la despaletizadora; el modelo supone que nunca faltan.' },
  z_tableros: { t: 'Tableros eléctricos', c: 'Centro de control de motores de la línea.' },
  z_tablero: { t: 'Tablero de producción (andon)', u: ['U6'], c: 'Pantalla en la pared con los indicadores del turno en vivo: cajas, hL, OEE, cola de camiones, almacén y el estado de las 9 máquinas.', l: () => AY.hud_oee.l },
  z_cocimiento: { t: 'Sala de cocimiento', c: 'Macerador, filtro lauter, olla de hervor y whirlpool: aquí se produce el mosto con malta, agua y lúpulo.', accion: 'elaboracion',
    l: `<p>El cocimiento es un proceso por lotes, con temperaturas y tiempos controlados. Queda <b>fuera del modelo</b> de eventos discretos (frontera definida en la U1): se muestra como contexto del proceso cervecero completo.</p>` },
  z_silos: { t: 'Silos de malta y adjuntos', c: 'Almacenan la malta y los cereales adjuntos. Un elevador de cangilones los lleva al molino del cocimiento.', accion: 'elaboracion' },
  z_fermentacion: { t: 'Fermentación y maduración', c: 'Tanques cilindrocónicos donde la levadura convierte el azúcar del mosto en alcohol y CO₂; luego la cerveza madura en frío.', accion: 'elaboracion',
    l: `<p>Es un proceso continuo que dura días o semanas, así que no se modela con eventos discretos en este proyecto. El CO₂ que se libera se recupera en la planta de CO₂.</p>` },
  z_filtracion: { t: 'Filtración', c: 'Elimina la levadura y las partículas para dejar la cerveza brillante.', accion: 'elaboracion' },
  z_bbt: { t: 'Tanques de cerveza filtrada (BBT)', u: ['U1'], c: 'Cerveza lista para envasar. Es el límite inicial del sistema: el modelo supone que la cerveza nunca falta en la llenadora.' },
  z_tuberias: { t: 'Rack de tuberías', c: 'Lleva la cerveza filtrada, el CO₂ y el agua desde los BBT hasta la llenadora.' },
  z_calderas: { t: 'Sala de calderas', c: 'Producen vapor para el cocimiento, la lavadora de botellas y el pasteurizador.' },
  z_co2: { t: 'Planta de CO₂', c: 'Recupera y purifica el CO₂ de la fermentación. Se usa para contrapresión en la llenadora y para carbonatar.' },
  z_agua: { t: 'Tratamiento de agua', c: 'Prepara el agua cervecera, que es más del 90 % de la cerveza, y el agua de servicios.' },
  z_ptar: { t: 'Planta de tratamiento de aguas residuales', c: 'Trata los efluentes de la planta antes de devolverlos al ambiente.' },
  z_lab: { t: 'Laboratorio de calidad y oficinas', u: ['U4'], c: 'El laboratorio analiza muestras de cada lote. Sus registros serían la fuente de datos para validar las distribuciones con datos reales.' },
  z_parqueo: { t: 'Parqueo', c: 'Estacionamiento del personal.' },
};
const PAL_TXT = {
  llenadoraEta: ['Escala de fallas de la llenadora (η)', 'Parámetro de escala de la Weibull del tiempo entre fallas (C4). Con k = 1,6, el tiempo medio entre fallas es ≈ 0,9·η: con η = 150 la llenadora falla cada ~134 min; con 270 (escenario B), cada ~242 min.'],
  velLlenadora: ['Velocidad de la llenadora', 'Cajas por minuto que entran a la llenadora. Es el cuello de botella: si la subes mucho, otra máquina pasa a limitar la línea.'],
  factorCintas: ['Capacidad de las cintas', 'Multiplica la capacidad de las 8 cintas de acumulación. Cintas más largas amortiguan mejor las microparadas, pero ocupan espacio y cuestan.'],
  montacargasInternos: ['Montacargas internos', 'Llevan los pallets al almacén. Si son pocos, la zona de pallets se llena y la paletizadora se bloquea, y el bloqueo sube por la línea.'],
  montacargasDespacho: ['Montacargas de despacho', 'Servidores de la cola de camiones. Más montacargas reducen la espera (Wq), pero no la producción.'],
  andenes: ['Andenes', 'Puertas de carga. Un camión necesita un andén y un montacargas libres a la vez.'],
  llegadaCamion: ['Tiempo entre llegadas de camiones', 'Media de la exponencial C1. Bajarla equivale a más demanda: más camiones por hora, más cola y menos stock al final.'],
};
for (const [k, [t, c]] of Object.entries(UNIDADES)) AY[k] = { t, u: [k], c };

/* ---------------- qué clave corresponde a un elemento ---------------- */
const TITULOS = [[/^Indicadores de la corrida/, 'h_kpis'], [/^Estado de cada máquina/, 'h_estados'], [/^Cintas de acumulación/, 'h_buffers'], [/^Elementos del sistema/, 'h_elementos'], [/^Próximos eventos/, 'h_fel'],
  [/^Bitácora/, 'h_bitacora'], [/^Los 10 pasos/, 'h_pasos'], [/^Generador Blum/, 'h_bbs'], [/^Pruebas estadísticas/, 'h_pruebas'], [/^Variables aleatorias/, 'h_variables'], [/^Simulación terminal/, 'h_terminal'],
  [/^Intervalo de confianza/, 'h_ic'], [/^Tabla de las/, 'h_tablarep'], [/^Simulación no terminal/, 'h_noterminal'], [/^Comparación de escenarios/, 'h_escenarios'], [/^Diferencias con el escenario/, 'h_diferencias'],
  [/^(C\d|D\d|Erl|Logn) · /, 'h_var'], [/^Tu escenario/, 'h_propio'], [/^Resultados: A frente/, 'h_resprop'], [/^Tendencia del turno/, 'tend_prod']];
const CELDAS = [[/^Reloj$/, 'hud_reloj'], [/^Cajas producidas/, 'hud_cajas'], [/^Volumen conforme/, 'k_volumen'], [/^OEE llenadora/, 'hud_oee'], [/^Botellas rechazadas/, 'k_rechazos'], [/^Camiones atendidos/, 'k_camiones'],
  [/^Espera media en el patio/, 'k_wq'], [/^Almacén de producto/, 'k_almacen'], [/^Entidades$/, 'e_entidades'], [/^Atributos$/, 'e_atributos'], [/^Localizaciones$/, 'e_localizaciones'], [/^Recursos$/, 'e_recursos'],
  [/^Estado del sistema$/, 'e_estado'], [/^Eventos$/, 'e_eventos'], [/^Medias$/, 'p_medias'], [/^Varianza$/, 'p_varianza'], [/Chi-cuadrada$/, 'p_chi'], [/Kolmogorov/, 'p_ks'], [/Corridas arriba/, 'p_corridas'], [/Corridas de la media/, 'p_media']];
const ENCAB = { 'Estado': 'th_estado', 'Tiempo por estado': 'th_barras', 'Cajas': 'th_cajas', 'Fallas': 'th_fallas', 't (min)': 'h_fel', 'Evento': 'h_fel', 'Dónde': 'h_fel', 'Distribución': 'th_dist', 'Método (U5)': 'th_metodo',
  'Prueba': 'h_pruebas', 'Estadístico': 'h_pruebas', 'Aceptación': 'h_pruebas', 'Resultado': 'h_pruebas', 'Réplica': 'th_replica', 'Comparación': 'h_diferencias', 'Escenario': 'escenario', 'i': 'th_i', 'Valor': 'th_gen', 'r usados': 'th_gen', 'último r': 'th_gen', 'x generado': 'th_gen', 'Var.': 'h_variables', 'Qué representa': 'h_variables' };
const ENTRADAS = { u6esc: 'in_esc', u6esc2: 'in_esc', u6r: 'in_r', u6r3: 'in_r', u6c: 'in_conf', u6c2: 'in_conf', u6c3: 'in_conf', u6k: 'in_kpi', u6h: 'in_horas', u6cal: 'in_cal', u6pil: 'in_pil', u6e: 'in_e',
  u6run: 'in_correr', u6run2: 'in_correr', u6run3: 'in_correr', u6r4: 'in_r', u6c4: 'in_conf', u6run4: 'in_comparar', u6ver: 'in_ver', nsem: 'in_sem', nn: 'in_n', nprobar: 'in_probar' };
const LEY = ['est_proc', 'est_hambre', 'est_bloq', 'est_falla', 'ley_cajav', 'ley_botv', 'ley_botll', 'ley_cajall'];
const BOTONES = { bTecho: 'techos', bEtiq: 'etiquetas', bTour: 'tour', selEsc: 'escenario', bPausa: 'pausa', selVel: 'velocidad', bReini: 'reiniciar', bCal: 'calidad', rec: 'grabar', bXls: 'excel', bAyuda: 'ayuda', bTend: 'capa_tend', bCalor: 'capa_calor', bSonido: 'capa_sonido', bNarr: 'capa_narr', tPres: 'presentacion', abrirPanel: 'abrirPanel', pcerrar: 'pcerrar', bPaseo: 'paseo' };
const texto = (el) => el.textContent.trim().replace(/\s+/g, ' ');
function claveElemento(el) {
  if (el.dataset && el.dataset.ay) return el.dataset.ay;
  if (el.id && BOTONES[el.id]) return BOTONES[el.id];
  if (el.id === 'marca') return 'marca';
  if (el.id === 'motor') return 'motor';
  if (el.matches('#top [data-v]')) return 'v_' + el.dataset.v;
  if (el.matches('#leyenda > span')) return LEY[[...el.parentNode.children].indexOf(el)];
  if (el.matches('#hud > .k')) return ['hud_reloj', 'hud_cajas', 'hud_oee', 'hud_camiones'][[...el.parentNode.querySelectorAll(':scope > .k')].indexOf(el)];
  if (el.matches('#tabs button')) return 'tab_' + el.dataset.t;
  if (el.classList.contains('chip')) { const u = (el.className.match(/U[1-6]/) || [])[0]; return u || null; }
  if (!el.closest('#pcuerpo')) return null;
  if (el.matches('.sub button')) return 'sub_' + el.dataset.s;
  if (el.id && ENTRADAS[el.id]) return ENTRADAS[el.id];
  if (el.tagName === 'LABEL') { const i = el.querySelector('input,select'); if (i && ENTRADAS[i.id]) return ENTRADAS[i.id]; }
  if (el.matches('canvas.graf')) return 'g_' + el.id;
  if (el.classList.contains('formula')) { const t = texto(el); return /^X/.test(t) ? 'f_bbs' : /Fórmula A/.test(t) ? 'f_ic' : /^Con Z/.test(t) ? 'f_lr' : 'f_var'; }
  if (el.classList.contains('conclusion')) { const t = texto(el); return /Lectura para la gerencia/.test(t) ? 'concl_escenarios' : /^Para estimar/.test(t) ? 'concl_noterminal' : /seis pruebas/.test(t) ? 'concl_bbs' : 'concl_terminal'; }
  if (/^H[34]$/.test(el.tagName)) { const t = texto(el); const m = t.match(/^(\d+)\. /); if (m) return 'h_ficha:' + (m[1] - 1); for (const [re, k] of TITULOS) if (re.test(t)) return k; return null; }
  if (el.tagName === 'TH') return ENCAB[texto(el)] || null;
  if (el.tagName === 'TD') { const t = texto(el); for (const [re, k] of CELDAS) if (re.test(t)) return k; return null; }
  if (el.matches('tr[data-i]')) return 'fila_maq:' + el.dataset.i;
  if (el.matches('tr[data-v]')) return 'fila_var';
  if (el.classList.contains('barra')) return el.closest('tr[data-i]') ? 'th_barras' : 'h_buffers';
  return null;
}
function buscar(el) {
  for (let k = 0; el && el !== document.body && k < 8; k++, el = el.parentElement) { const c = claveElemento(el); if (c) return { clave: c, el }; }
  return null;
}
function clave3D(d) {
  if (!d) return null;
  if (d.tipo === 'maquina') return 'maq:' + d.i;
  if (d.tipo === 'hmi') return 'hmi:' + d.i;
  if (d.tipo === 'buffer') return 'buffer:' + d.b;
  if (d.tipo === 'camion') return d.id ? 'camion:' + d.id : null;
  if (d.tipo === 'montacargas') return d.interno ? 'mont_int' : 'mont_des';
  if (d.tipo === 'operario') return 'operario';
  if (d.tipo === 'zona') return 'z_' + d.id;
  return null;
}
function resolver(clave, el) {
  const [base, arg] = clave.split(':'), e = AY[base]; if (!e) return null;
  const ctx = { arg, el }, val = (x) => (typeof x === 'function' ? x(ctx) : x);
  let vivo = ''; try { vivo = e.v ? val(e.v) : ''; } catch (_) { vivo = ''; }
  return { base, arg, e, t: val(e.t), c: val(e.c), l: e.l ? val(e.l) : '', vivo, u: e.u || [] };
}
const interactivo = (el) => !!(el && el.closest('button,select,input,a,label,tr[data-i],tr[data-v],.lab,.puntos'));

/* ---------------- ventana emergente ---------------- */
let activo = true, tip, panel, ultimo = null, tVis = 0, posX = 0, posY = 0;
const chips = (u) => u.map((x) => `<span class="chip ${x}">${x}</span>`).join('');
function mostrarTip(clave, el, x, y, en3D) {
  if (!activo || !clave) { ocultarTip(); return; }
  const r = resolver(clave, el); if (!r) { ocultarTip(); return; }
  const pista = r.l ? (en3D ? 'Clic: explicación completa' : interactivo(el) ? 'Clic derecho: explicación completa' : 'Clic: explicación completa') : (en3D ? '' : '');
  const html = `<b class="t">${r.t}</b>${r.u.length ? `<div class="u">${chips(r.u)}</div>` : ''}<div>${r.c}</div>${r.vivo ? `<div class="vivo">${r.vivo}</div>` : ''}${pista ? `<div class="mas"><i class="ii">i</i> ${pista}</div>` : ''}`;
  if (tip.dataset.c !== html) { tip.innerHTML = html; tip.dataset.c = html; }
  if (ultimo !== clave) { ultimo = clave; tVis = performance.now(); tip.style.display = 'none'; }
  posX = x; posY = y;
  if (performance.now() - tVis > 280) colocar();
}
function colocar() {
  tip.style.display = 'block'; const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = posX + 16, y = posY + 18; if (x + w > innerWidth - 8) x = posX - w - 14; if (y + h > innerHeight - 8) y = posY - h - 12;
  tip.style.left = Math.max(6, x) + 'px'; tip.style.top = Math.max(6, y) + 'px';
}
function ocultarTip() { ultimo = null; if (tip) tip.style.display = 'none'; }

/* ---------------- explicación completa ---------------- */
let abierta = null, cuerpoExtra = '';
function abrir(clave, el, extra) {
  const r = resolver(clave, el); if (!r) return;
  abierta = { clave, el }; cuerpoExtra = extra || '';
  const acc = [];
  if (r.e.accion === 'maquina') acc.push(`<button data-acc="panel" data-i="${r.arg}">Ver sus números en el panel</button>`);
  else if (r.e.accion) acc.push(`<button data-acc="vista" data-v="${r.e.accion}">Ir a esta vista</button>`);
  panel.innerHTML = `<button class="cerrar" aria-label="Cerrar">✕</button>${cuerpoExtra}<h2>${r.t}</h2>${r.u.length ? `<div class="u">${chips(r.u)}</div>` : ''}
    <p class="corto">${r.c}</p>${r.vivo ? `<div class="vivo" id="ayVivo">${r.vivo}</div>` : ''}<div class="cuerpo">${r.l || ''}</div>${acc.length ? `<div class="acciones">${acc.join('')}</div>` : ''}`;
  panel.classList.add('open'); panel.scrollTop = 0; ocultarTip();
  panel.querySelector('.cerrar').onclick = cerrar;
  $$('[data-acc]', panel).forEach((b) => (b.onclick = () => { if (b.dataset.acc === 'panel') window.APP.verMaquina(+b.dataset.i); else Escena.vista(b.dataset.v); }));
  $$('[data-paseo]', panel).forEach((b) => (b.onclick = () => accionPaseo(b.dataset.paseo)));
}
function cerrar() { panel.classList.remove('open'); abierta = null; }
function refrescarVivo() {
  if (!abierta) return; const v = $('#ayVivo', panel); if (!v) return;
  const r = resolver(abierta.clave, abierta.el); if (r && r.vivo && v.innerHTML !== r.vivo) v.innerHTML = r.vivo;
}

/* ---------------- guía y glosario ---------------- */
const GRUPOS = [['Cómo usar la simulación', ['marca', 'tour', 'v_pie', 'paseo', 'escenario', 'velocidad', 'reiniciar', 'excel', 'grabar']],
  ['La planta y la línea', ['z_envasado', 'maq:0', 'maq:1', 'maq:2', 'maq:3', 'maq:4', 'maq:5', 'maq:6', 'maq:7', 'maq:8', 'buffer:3', 'z_zonapallets', 'z_almacen', 'z_patio', 'z_andenes']],
  ['Capas y modos', ['capa_narr', 'capa_calor', 'capa_tend', 'capa_sonido', 'presentacion']],
  ['Indicadores', ['hud_reloj', 'hud_cajas', 'hud_oee', 'hud_camiones', 'est_bloq', 'z_tablero']],
  ['Simulación de eventos discretos (U1)', ['h_elementos', 'h_fel', 'h_pasos']],
  ['Números y variables (U2 a U5)', ['h_bbs', 'h_pruebas', 'h_variables']],
  ['Análisis de resultados (U6)', ['h_terminal', 'concl_terminal', 'h_noterminal', 'h_escenarios', 'g_gE1']],
  ['Unidades del curso', ['U1', 'U2', 'U3', 'U4', 'U5', 'U6']]];
function guia() {
  const lista = GRUPOS.map(([g, ks]) => `<h3>${g}</h3><div class="glos">${ks.map((k) => { const r = resolver(k); return r ? `<button data-k="${k}">${r.t}</button>` : ''; }).join('')}</div>`).join('');
  panel.innerHTML = `<button class="cerrar" aria-label="Cerrar">✕</button><h2>Ayuda y glosario</h2>
  <div class="cuerpo"><p><b>Pasa el mouse</b> sobre cualquier botón, indicador, gráfica, tabla o sobre los objetos del 3D (máquinas, cintas, camiones, montacargas, edificios) para ver qué es. Si la ventana dice <b><i class="ii">i</i> Clic</b>, al hacer clic se abre la explicación completa; en los botones es con <b>clic derecho</b>.</p>
  <label class="chk"><input type="checkbox" id="ayActiva" ${activo ? 'checked' : ''}> Mostrar ventanas de ayuda al pasar el mouse</label>
  <p class="n">Teclas: ← → recorrido o paseo · N guion · M pantalla limpia · Esc salir · barra espaciadora pausa · en la vista a pie, W A S D caminar y P paseo automático.</p></div>${lista}`;
  panel.classList.add('open'); panel.scrollTop = 0; abierta = null;
  panel.querySelector('.cerrar').onclick = cerrar;
  $('#ayActiva').onchange = (e) => { activo = e.target.checked; ocultarTip(); };
  $$('.glos button', panel).forEach((b) => (b.onclick = () => abrir(b.dataset.k, null, '<button class="volver">← Glosario</button>')));
}
document.addEventListener('click', (e) => { if (e.target.classList && e.target.classList.contains('volver')) guia(); });

/* ---------------- vista a pie y paseo automático ---------------- */
function accionPaseo(a) {
  if (a === 'sig') Escena.paseoSiguiente(1); else if (a === 'ant') Escena.paseoSiguiente(-1); else if (a === 'salir') Escena.paseoSalir();
  else if (a === 'auto') { const on = Escena.paseoAuto(); const b = $('[data-paseo="auto"]', panel); if (b) b.textContent = on ? 'Pausar paseo' : 'Continuar paseo'; }
}
function onParada(s, k) {
  const bar = $('#paseoBar'), N = Escena.PASEO.length;
  if (k === -1 || k === undefined) { bar.style.display = 'none'; if (abierta && abierta.paseo) cerrar(); return; }
  const destino = Escena.PASEO[k], nombre = destino.m !== undefined ? PEB.ESTACIONES[destino.m].nombre : AY['z_' + destino.z].t;
  bar.style.display = 'flex';
  bar.innerHTML = `<b>Paseo a pie · ${k + 1} de ${N}</b><span>${s ? 'Frente a' : 'Caminando hacia'}: ${nombre}</span><button data-p="ant">←</button><button data-p="sig">→</button><button data-p="salir">Salir (Esc)</button>`;
  $$('[data-p]', bar).forEach((b) => (b.onclick = () => accionPaseo(b.dataset.p)));
  if (s) {
    const clave = s.m !== undefined ? 'maq:' + s.m : 'z_' + s.z;
    abrir(clave, null, `<div class="paseo"><span>Parada ${k + 1} de ${N}</span><button data-paseo="ant">← Anterior</button><button data-paseo="auto">Pausar paseo</button><button data-paseo="sig">Siguiente →</button><button data-paseo="salir">Salir</button></div>`);
    abierta.paseo = true;
  }
}
function interfazPie() {
  const modo = Escena.modoCamara(), aPie = modo === 'pie' || modo === 'paseo', capt = document.pointerLockElement === Escena.canvas();
  $('#pieAyuda').style.display = modo === 'pie' ? 'flex' : 'none';
  $('#pieAyuda').classList.toggle('capt', capt);
  $('#mira').style.display = aPie && (capt || modo === 'paseo') ? 'block' : 'none';
  if (capt) { const c = clave3D(Escena.pickCentro()); if (c) mostrarTip(c, null, innerWidth / 2 + 6, innerHeight / 2 + 10, true); else ocultarTip(); }
}

/* ---------------- arranque ---------------- */
window.addEventListener('DOMContentLoaded', () => {
  tip = document.createElement('div'); tip.id = 'ayTip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  panel = document.createElement('aside'); panel.id = 'ayPanel'; panel.setAttribute('aria-label', 'Explicación'); document.body.appendChild(panel);
  // barra superior: botón de ayuda
  const g = document.createElement('div'); g.className = 'grp'; g.innerHTML = '<button id="bAyuda">? Ayuda</button>'; $('#top').appendChild(g);
  $('#bAyuda').onclick = () => (panel.classList.contains('open') && !abierta ? cerrar() : guia());
  // vista a pie
  const pie = document.createElement('div'); pie.id = 'pieAyuda';
  pie.innerHTML = `<span class="libre"><b>Vista a pie</b> · W A S D caminar · Shift correr · <b>clic</b> en la escena para mirar con el mouse</span><span class="captura"><b>Mira</b> una máquina y haz clic para su explicación · Esc suelta el mouse</span><button id="bPaseo" class="prim">▶ Paseo automático (P)</button>`;
  document.body.appendChild(pie); $('#bPaseo').onclick = () => Escena.paseo();
  const mira = document.createElement('div'); mira.id = 'mira'; document.body.appendChild(mira);
  const bar = document.createElement('div'); bar.id = 'paseoBar'; document.body.appendChild(bar);
  Escena.onParada = onParada;
  // clic en un objeto del 3D: explicación completa
  Escena.onClick = (d) => { const c = clave3D(d); if (c) abrir(c, null); };
  // mouse sobre la interfaz
  document.addEventListener('mousemove', (e) => {
    if (e.target === Escena.canvas()) {
      if (document.pointerLockElement || (Escena.arrastrando && Escena.arrastrando())) { if (!document.pointerLockElement) ocultarTip(); return; }
      const ahora = performance.now(); if (ahora - (mostrarTip.t3 || 0) < 90) { posX = e.clientX; posY = e.clientY; if (ultimo && performance.now() - tVis > 280) colocar(); return; }
      mostrarTip.t3 = ahora; const c = clave3D(Escena.pick(e.clientX, e.clientY)); if (c) mostrarTip(c, null, e.clientX, e.clientY, true); else ocultarTip(); return;
    }
    if (e.target.closest && e.target.closest('#ayTip')) return;
    const h = buscar(e.target); if (h) mostrarTip(h.clave, h.el, e.clientX, e.clientY, false); else ocultarTip();
  }, { passive: true });
  document.addEventListener('mouseleave', ocultarTip);
  document.addEventListener('pointerdown', () => { if (tip.style.display === 'block' && !document.pointerLockElement) ocultarTip(); });
  // clic en elementos no interactivos y clic derecho en cualquiera: explicación completa
  document.addEventListener('click', (e) => {
    if (e.target === Escena.canvas() || e.target.closest('#ayPanel')) return;
    const h = buscar(e.target); if (!h || interactivo(e.target)) return;
    const r = resolver(h.clave, h.el); if (r && r.l) abrir(h.clave, h.el);
  });
  document.addEventListener('contextmenu', (e) => {
    if (e.target === Escena.canvas() || e.target.closest('#ayPanel')) return;
    const h = buscar(e.target); if (!h) return; const r = resolver(h.clave, h.el); if (r && r.l) { e.preventDefault(); abrir(h.clave, h.el); }
  });
  // marcar con <i class="ii">i</i> los títulos del panel que tienen explicación completa
  const marcar = () => $$('#pcuerpo h3, #pcuerpo h4, #pcuerpo .conclusion, #pcuerpo canvas.graf').forEach((el) => { const c = claveElemento(el); const r = c && resolver(c, el); el.classList.toggle('ay-l', !!(r && r.l)); });
  new MutationObserver(marcar).observe($('#pcuerpo'), { childList: true, subtree: true }); marcar();
  // teclas
  addEventListener('keydown', (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const modo = Escena.modoCamara();
    if (modo === 'paseo') { if (e.key === 'ArrowRight') { accionPaseo('sig'); e.preventDefault(); } else if (e.key === 'ArrowLeft') { accionPaseo('ant'); e.preventDefault(); } else if (e.key === 'Escape') accionPaseo('salir'); return; }
    if (modo === 'pie' && e.key.toLowerCase() === 'p') { Escena.paseo(); return; }
    if (e.key === 'Escape' && panel.classList.contains('open')) cerrar();
  });
  setInterval(() => { interfazPie(); refrescarVivo(); }, 150);
  // aviso inicial
  const t = document.createElement('div'); t.id = 'ayToast';
  t.innerHTML = '<b>Nuevo:</b> pasa el mouse sobre cualquier elemento o máquina para saber qué es. Haz clic en los que muestran <i class="ii">i</i> para la explicación completa. Todo está en <b>? Ayuda</b>.';
  t.classList.add('fuera'); document.body.appendChild(t); t.onclick = () => t.classList.add('fuera');
  const mostrarAviso = () => { t.classList.remove('fuera'); setTimeout(() => t.classList.add('fuera'), 9000); };
  if (document.getElementById('intro')) document.addEventListener('intro-cerrada', () => setTimeout(mostrarAviso, 900), { once: true }); else mostrarAviso();
});
window.AYUDA = { AY, abrir, guia, cerrar, clave3D, resolver, buscar };
})();
