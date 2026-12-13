"""Guion de exposición del proyecto final (HTML imprimible + PDF).

Uso:  uv run python scripts/construir_guion_exposicion.py

Lee simulacion_final/src/recorrido.json (las mismas paradas del recorrido guiado del 3D),
corre el modelo JS con Node para obtener las cifras clave y escribe:
  - simulacion_final/Guion_Exposicion_PEB.html
  - simulacion_final/Guion_Exposicion_PEB.pdf
"""
import html
import json
import math
import re
import subprocess
from pathlib import Path

import numpy as np
from scipy import stats

RAIZ = Path(__file__).resolve().parent.parent
CARPETA = RAIZ / "simulacion_final"
NODE = next((RAIZ / ".venv").glob("lib/python*/site-packages/nodejs_wheel/bin/node"))
AUTOR, DOCENTE, FECHA = "David Andrés Quintela Saavedra", "Ing. Eddy Vega Escobar", "9 de diciembre de 2026"
CONF = 0.95

# ---------------- Cifras clave (mismo modelo y semillas que el 3D) ----------------
js = r"""
const C = require(process.argv[1]); const o = {};
for (const s of Object.keys(C.ESCENARIOS)) o[s] = C.correrReplicas(s, 15).map(r => ({lotes: r.lotes, hl: r.hl, cajas: r.cajas, oee: r.oee, wq: r.esperaCamion, stock: r.stockFinal, paradas: r.paradasLlenadora}));
o.larga = C.corridaLarga(72).map(h => h.cajas);
process.stdout.write(JSON.stringify(o));
"""
datos = json.loads(subprocess.run([str(NODE), "-e", js, str(CARPETA / "src" / "modelo.js")], capture_output=True, text=True, check=True).stdout)


def ic(x):
    x = np.asarray(x, float); r = len(x); S = x.std(ddof=1); a = 1 - CONF
    t = stats.t.ppf(1 - a / 2, r - 1)
    return dict(m=x.mean(), S=S, t=t, hA=t * S / math.sqrt(r), hB=S / math.sqrt(r * a), r=r)


def col(esc, k):
    return np.array([d[k] for d in datos[esc]])


def mil(v, d=0):
    """Formato boliviano: punto de miles y coma decimal."""
    s = f"{v:,.{d}f}"
    return s.replace(",", "§").replace(".", ",").replace("§", ".")


A = ic(col("base", "hl")); WA = ic(col("base", "wq")); OEE = ic(100 * col("base", "oee")); CAJ = ic(col("base", "cajas"))
dB = ic(col("preventivo", "hl") - col("base", "hl"))
LA = ic(col("base", "lotes")); lB = ic(col("preventivo", "lotes") - col("base", "lotes")); lE = ic(col("velocidad", "lotes") - col("base", "lotes"))
benB, benE = lB["m"] * 1920 - 3600, lE["m"] * 1920 - 7200
rEst = math.ceil((LA["t"] * LA["S"] / (0.04 * LA["m"])) ** 2)
dC = ic(col("montacargas", "wq") - col("base", "wq"))
dD = ic(col("demanda", "wq") - col("base", "wq"))
dDs = ic(col("demanda", "stock") - col("base", "stock"))
y = np.array(datos["larga"]); piloto = y[2:12]; Sp = piloto.std(ddof=1)
z, tp = stats.norm.ppf(0.975), stats.t.ppf(0.975, 9)
techo = lambda v: math.ceil(round(v, 9))
nZ, nT, nC = techo((Sp * z / 150) ** 2), techo((Sp * tp / 150) ** 2), techo((Sp / 150) ** 2 / 0.05)
# réplicas necesarias para ±20 hL (iterando con t)
r20 = 15
while stats.t.ppf(0.975, r20 - 1) * A["S"] / math.sqrt(r20) > 20:
    r20 += 1

CIFRAS = [
    ("Lotes por turno (A)", f"{mil(LA['m'], 1)} lotes", f"IC 95 % t: [{mil(LA['m'] - LA['hA'], 1)} ; {mil(LA['m'] + LA['hA'], 1)}] · Tchebycheff: ±{mil(LA['hB'], 1)} · r* para e = 4 %: {rEst} ≤ 15"),
    ("Producción media del turno (A)", f"{mil(A['m'], 1)} hL", f"IC 95 % t: [{mil(A['m'] - A['hA'], 1)} ; {mil(A['m'] + A['hA'], 1)}] · Tchebycheff: ±{mil(A['hB'], 1)}"),
    ("Cajas por turno", f"{mil(CAJ['m'])}", f"paradas de la llenadora: {mil(np.mean(col('base', 'paradas')), 1)} por turno · frente a 24.000 con un cálculo de promedios (50 cajas/min × 480 min)"),
    ("OEE de la llenadora", f"{mil(OEE['m'], 1)} %", "disponibilidad × rendimiento × calidad"),
    ("Espera media de los camiones (A)", f"{mil(WA['m'], 2)} min", "12 andenes, 9 montacargas de despacho"),
    ("Longitud de réplica no terminal", f"{nT} h (t)", f"Z: {nZ} h · Tchebycheff: {nC} h · piloto n' = 10 h, S = {mil(Sp, 1)} cajas/h, e = 150"),
    ("B · Mantenimiento preventivo", f"{dB['m']:+.1f} hL".replace(".", ","), f"IC [{mil(dB['m'] - dB['hA'], 1)} ; {mil(dB['m'] + dB['hA'], 1)}] → significativo"),
    ("C · Un montacargas más", f"{dC['m']:+.2f} min".replace(".", ","), f"IC [{mil(dC['m'] - dC['hA'], 2)} ; {mil(dC['m'] + dC['hA'], 2)}] en la espera → significativo"),
    ("E · Llenadora a 55 cajas/min", f"{lE['m']:+.1f} lotes".replace(".", ","), f"IC [{mil(lE['m'] - lE['hA'], 1)} ; {mil(lE['m'] + lE['hA'], 1)}] · beneficio neto ≈ Bs {mil(benE)} por turno (B: +{mil(lB['m'], 1)} lotes, Bs {mil(benB)})".replace("+", "+")),
    ("D · Demanda alta", f"{dD['m']:+.2f} min".replace(".", ","), f"en la espera; el almacén termina {mil(-dDs['m'])} cajas más bajo que en A"),
]

PREGUNTAS = [
    ("¿Qué variables usa la simulación de la línea de envasado?",
     "Variables aleatorias de entrada (U4–U5): en la llenadora, el tiempo entre fallas Weibull k = 1,6, η = 150 min (C4), la reparación log-logística α = 2,71, β = 10,68 min (C3) y el contenido neto por botella Normal(622; 2) mL (C5); en el inspector de vacías, el rechazo de cada botella Bernoulli p = 0,005 (D2); fallas exponenciales y reparaciones del resto de máquinas (lavadora lognormal 15 ± 6 min, paletizadora triangular 1–3–8 min); el viaje del montacargas interno Erlang k = 2, media 1,8 min; en despacho, la llegada de camiones exponencial θ = 1,6 min (C1, que da Poisson λ = 37,5 por hora, D1), la carga Normal(11,97; 1,01) min (C2) y el pedido empírico de 40 a 160 cajas (D8). Variables de estado: el estado de cada máquina, las cajas en cada cinta, los montacargas y andenes libres, la cola de camiones, el stock del almacén y el reloj. Variables de decisión: velocidad de la llenadora, η del mantenimiento, número de montacargas y andenes. Variables de respuesta: lotes, cajas, hL, OEE, ρ por área, Lq y Wq de la llenadora y Wq de los camiones."),
    ("¿Por qué usar BBS y no el generador del navegador (Math.random)?",
     "Porque es el generador que validamos en la U3 con las seis pruebas, y porque con semilla fija los resultados son reproducibles: el notebook en Python da exactamente los mismos números que el 3D. Además, cada fuente aleatoria tiene su propia corriente, lo que permite usar números aleatorios comunes."),
    ("¿Por qué la producción es cercana a 18.000 cajas y no 24.000?",
     "Porque la línea no trabaja siempre a velocidad nominal: arranca vacía (el pasteurizador tarda 45 min), la llenadora falla unas 3 veces por turno y cada reparación dura en promedio ~13 min, y las fallas de otras máquinas la dejan sin cajas o bloqueada. Un cálculo con promedios ignora todo eso: esa es la razón de simular."),
    ("¿Por qué 15 réplicas? ¿Alcanzan?",
     f"La guía pide al menos 15. Con un margen de error e = 4 % de la media (≈ {mil(0.04 * LA['m'], 1)} lotes), r* = (t·S/e)² = {rEst} réplicas, así que 15 cumplen: el semiancho real es ±{mil(LA['hA'], 1)} lotes. En hL, con 15 réplicas el semiancho del IC es ±{mil(A['hA'], 1)} hL (cerca de {100 * A['hA'] / A['m']:.0f} % de la media). Para ±20 hL harían falta unas {r20} réplicas: se despeja r de t·S/√r ≤ e iterando, porque t depende de r."),
    ("¿Cómo validaron el modelo base (As-Is)?",
     "Con los archivos de la Fase I: se cargaron en el simulador (U4·U5 Variables → Datos cargados) y se corrieron 15 réplicas con las distribuciones teóricas y 15 con los datos cargados (remuestreo). Los intervalos de confianza de los lotes, la producción y las esperas se solapan: no hay evidencia de diferencia, el modelo queda validado frente a sus datos de entrada. Además, Shapiro-Wilk no rechaza la normalidad de los lotes (condición del IC t)."),
    ("¿Qué escenario recomiendan y por qué?",
     f"E (llenadora a 55 cajas/min) maximiza los lotes: {lE['m']:+.1f} por turno frente a A, y supera a B con evidencia estadística. B (mantenimiento preventivo) es la mejora más barata por lote adicional. Con los costos supuestos (B: Bs 3.600, E: Bs 7.200 por turno; margen Bs 1.920 por lote), E deja el mayor beneficio neto. La decisión depende de esos supuestos: se pueden cambiar en vivo en la tabla de costos del panel U6 · Escenarios."),
    ("¿Cuál es la diferencia entre simulación terminal y no terminal?",
     "La terminal tiene un evento natural de fin (el turno de 8 h) y sus condiciones iniciales son reales (la línea empieza vacía), por eso no se descarta nada y se usan réplicas. La no terminal no tiene fin natural (operación continua): se descarta el calentamiento y se calcula cuánto debe durar la corrida."),
    ("¿Por qué el intervalo de Tchebycheff es más ancho?",
     "Porque no supone ninguna distribución: vale para cualquier variable con varianza finita. Ese costo se paga con un intervalo más ancho (aquí unas 2 veces el de t). La t se justifica porque la producción del turno es la suma de miles de cajas (teorema central del límite)."),
    ("¿Qué son los números aleatorios comunes y por qué C y D tienen Δ = 0 en producción?",
     "Es una técnica de reducción de varianza: la réplica j de todos los escenarios usa las mismas corrientes de números aleatorios, así la diferencia se debe al cambio y no al azar. C y D solo cambian el despacho; como la línea usa sus propias corrientes, su producción es idéntica a la de A réplica por réplica."),
    ("¿Por qué Weibull para el tiempo entre fallas?",
     "Porque modela el 'eslabón más débil' y con forma k > 1 representa desgaste: la tasa de falla crece con el uso. Por eso el mantenimiento preventivo (escenario B) se modela subiendo la escala η: la máquina tarda más en llegar al desgaste."),
    ("¿Cómo maneja el modelo dos eventos en el mismo instante?",
     "La lista de eventos futuros está ordenada por tiempo y, a igual tiempo, por orden de creación (primero en entrar, primero en salir). Así el resultado es determinista y reproducible."),
    ("¿Cómo se verificó que el modelo está bien construido?",
     "Conservación de cajas (toda caja que sale entró), estados coherentes con el cuello de botella, medias y desviaciones generadas iguales a las teóricas, y equivalencia exacta entre la versión JavaScript y la de Python, réplica por réplica."),
    ("¿Cómo se validaría con la planta real?",
     "Paso 6 de la U1: levantar registros reales (tiempos entre fallas, reparaciones, llegadas de camiones), ajustar las distribuciones con pruebas de bondad de ajuste (U4), correr el modelo con esos parámetros y comparar la producción simulada con la histórica mediante un intervalo de confianza de la diferencia."),
    ("¿El cocimiento y la fermentación están simulados?",
     "No: son procesos químicos continuos y quedaron fuera de la frontera del sistema definida en la U1. Se muestran como contexto. El modelo de eventos discretos cubre la línea de envasado, el almacén y el despacho."),
    ("¿Cuál es el cuello de botella y cómo lo saben?",
     "La llenadora: con el método del periodo activo es el recurso que pasa más tiempo activo (procesando o en falla), alrededor del 85 % del turno. Se ve en vivo con el botón Mapa de calor: la llenadora tiene la barra roja y el anillo que pulsa; las máquinas anteriores pasan tiempo bloqueadas y las posteriores sin cajas."),
    ("¿Qué pasa si mejoramos la llenadora todavía más?",
     "Lo probamos en U6 · Tu escenario: subir la velocidad o reducir sus fallas aumenta la producción solo hasta que otro recurso pasa a limitar. Por ejemplo, si además hay un solo montacargas interno, el cuello de botella se traslada a los montacargas y la producción cae a la mitad. El panel lo detecta y lo dice en la conclusión."),
]

# ---------------- HTML ----------------
paradas = json.loads((CARPETA / "src" / "recorrido.json").read_text(encoding="utf-8"))
VISTAS = {"exterior": "Exterior", "aerea": "Aérea", "envasado": "Envasado", "llenadora": "Llenadora", "elaboracion": "Elaboración",
          "despacho": "Despacho", "almacen": "Almacén", "servicios": "Servicios", "fermentacion": "Fermentación"}
PANELES = {"planta": "Planta en vivo", "u1": "U1 Modelo", "numeros": "U2·U3 Números", "variables": "U4·U5 Variables", "u6": "U6 Análisis"}
SUB = {"terminal": "Réplicas terminales", "noterminal": "Longitud de réplica", "escenarios": "Escenarios", "propio": "Tu escenario"}
NOM_MAQ = ["despaletizadora", "lavadora", "inspector de vacías", "llenadora", "pasteurizador", "etiquetadora", "inspector de llenado", "encajonadora", "paletizadora"]
CALOR = {"activo": "Tiempo activo", "bloq": "Tiempo bloqueada", "hambre": "Tiempo sin cajas", "falla": "Tiempo en falla"}


def mmss(s):
    return f"{s // 60}:{s % 60:02d}"


def limpio(t):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", t)).strip()


filas_tiempo, bloques, acum = [], [], 0
for k, p in enumerate(paradas, 1):
    ini, acum = acum, acum + p["duracion"]
    chips = "".join(f'<span class="chip {u}">{u}</span>' for u in p["unidades"])
    filas_tiempo.append(f"<tr><td>{k}</td><td>{html.escape(p['titulo'])}</td><td>{chips}</td><td class='n'>{mmss(p['duracion'])}</td><td class='n'>{mmss(ini)}–{mmss(acum)}</td></tr>")
    if "pie" in p:
        accion = ["La cámara <b>baja a la vista a pie</b> (altura de una persona) con un fundido."]
    else:
        accion = [f"La cámara va a la vista <b>{VISTAS.get(p['vista'], p['vista'])}</b>."]
    if p.get("calor"):
        accion.append(f"Se enciende el <b>mapa de calor</b> con la métrica «{CALOR[p['calor']]}»; se apaga solo al cambiar de parada.")
    if p.get("foco", {}).get("maq"):
        accion.append("La flecha dorada señala: " + ", ".join(f"<b>{NOM_MAQ[i]}</b>" for i in p["foco"]["maq"]) + ".")
    if p.get("panel"):
        corre = "; el análisis <b>se corre solo</b> al llegar (unos segundos)" if p.get("auto") else ""
        accion.append(f"Se abre el panel <b>{PANELES[p['panel']]}</b>" + (f", pestaña <b>{SUB[p['u6']]}</b>{corre}." if p.get("u6") else "."))
    if p.get("propio"):
        accion.append("Las palancas se cargan con el ejemplo: velocidad de la llenadora 58 cajas/min, η = 300 min y 1 montacargas interno.")
    bloques.append(f"""
<section class="parada">
  <div class="cab"><span class="num">{k}</span><h3>{html.escape(p['titulo'])}</h3><span class="t">{mmss(ini)}–{mmss(acum)} · {mmss(p['duracion'])}</span></div>
  <div class="chips">{chips}</div>
  <p class="accion">▶ {' '.join(accion)}</p>
  <div class="dos">
    <div><h4>En pantalla</h4><p>{p['texto']}</p></div>
    <div><h4>Qué decir</h4><p>{html.escape(p['notas'])}</p></div>
  </div>
</section>""")

cifras_html = "".join(f"<tr><td>{html.escape(a)}</td><td class='n'><b>{html.escape(b)}</b></td><td>{html.escape(c)}</td></tr>" for a, b, c in CIFRAS)
preg_html = "".join(f"<div class='qa'><p class='q'>{k}. {html.escape(q)}</p><p>{html.escape(r)}</p></div>" for k, (q, r) in enumerate(PREGUNTAS, 1))

doc = f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Guion de exposición · Simulación 3D de la planta PEB</title>
<style>
@page {{ size: A4; margin: 16mm 15mm 16mm 15mm; }}
* {{ box-sizing: border-box; }}
body {{ font: 10.5pt/1.45 "Segoe UI", "DejaVu Sans", Arial, sans-serif; color: #1d2330; margin: 0 auto; max-width: 820px; padding: 16px; }}
h1 {{ font-size: 21pt; margin: 0 0 4px; color: #0f2744; }} h2 {{ font-size: 13.5pt; color: #0f2744; border-bottom: 2px solid #e8a33c; padding-bottom: 3px; margin: 22px 0 10px; }}
h3 {{ margin: 0; font-size: 12pt; color: #0f2744; flex: 1; }} h4 {{ margin: 0 0 3px; font-size: 9pt; text-transform: uppercase; letter-spacing: .06em; color: #6b7385; }}
.portada {{ border-left: 6px solid #e8a33c; padding: 6px 0 6px 16px; margin-bottom: 12px; }} .portada p {{ margin: 2px 0; color: #4a5263; }}
table {{ border-collapse: collapse; width: 100%; font-size: 9.6pt; }} th, td {{ border-bottom: 1px solid #e1e5ec; padding: 4px 6px; text-align: left; vertical-align: top; }}
th {{ background: #f2f4f8; font-weight: 600; }} td.n {{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }}
.chip {{ display: inline-block; font-size: 7.5pt; font-weight: 700; padding: 1px 6px; border-radius: 8px; margin-right: 3px; color: #fff; }}
.U1 {{ background: #6a4fb3; }} .U2 {{ background: #2a7fbf; }} .U3 {{ background: #1f9a8a; }} .U4 {{ background: #b9771c; }} .U5 {{ background: #a8532c; }} .U6 {{ background: #c0392b; }}
.parada {{ border: 1px solid #dfe3ea; border-radius: 8px; padding: 10px 12px; margin: 0 0 10px; break-inside: avoid; }}
.cab {{ display: flex; align-items: center; gap: 10px; }} .num {{ background: #0f2744; color: #fff; font-weight: 700; border-radius: 50%; width: 26px; height: 26px; display: grid; place-items: center; flex: none; }}
.t {{ font-size: 9pt; color: #6b7385; white-space: nowrap; font-variant-numeric: tabular-nums; }} .chips {{ margin: 5px 0 4px 36px; }}
.accion {{ margin: 0 0 6px 36px; font-size: 9.4pt; color: #0f5f3a; }} .dos {{ display: grid; grid-template-columns: 1fr 1.25fr; gap: 14px; margin-left: 36px; }} .dos p {{ margin: 0; }}
.dos > div:first-child p {{ color: #4a5263; font-size: 9.6pt; }}
ul {{ margin: 4px 0; padding-left: 20px; }} li {{ margin: 2px 0; }} kbd {{ border: 1px solid #b9c0cc; border-bottom-width: 2px; border-radius: 3px; padding: 0 4px; font-size: 8.8pt; background: #f7f8fa; }}
.qa {{ margin: 0 0 8px; break-inside: avoid; }} .qa p {{ margin: 0; }} .q {{ font-weight: 700; color: #0f2744; }}
.nota {{ background: #fff6e6; border: 1px solid #f0d29a; border-radius: 6px; padding: 7px 10px; font-size: 9.6pt; }}
.salto {{ break-before: page; }}
</style></head><body>
<div class="portada">
  <h1>Guion de exposición · Simulación 3D de la planta PEB</h1>
  <p><b>Optimización Empresarial III</b> · Universidad Privada del Valle · Proyecto final (Unidades 1 a 6, énfasis en la Unidad 6)</p>
  <p>Estudiante: {AUTOR} · Docente: {DOCENTE} · {FECHA}</p>
  <p>Duración del recorrido guiado: <b>{mmss(acum)} min</b> en {len(paradas)} paradas, más preguntas.</p>
</div>

<h2>Antes de empezar (5 minutos antes)</h2>
<ul>
  <li>Abrir <b>PEB_Simulacion_3D.html</b> en Chrome o Edge (funciona sin internet). Pantalla completa con <kbd>F11</kbd>. Aparece la <b>portada</b> con el título, autor y docente: dejarla en pantalla mientras se presenta el tema, y con <kbd>Enter</kbd> (o «Comenzar el recorrido guiado») empieza la parada 1.</li>
  <li>Si el equipo es lento, presionar <b>Calidad alta</b> para pasar a calidad normal. Dejar la velocidad en <b>5 min/s</b>.</li>
  <li>Tener abiertos como respaldo: el <b>video</b> grabado con el botón <b>Grabar</b>, el notebook <b>PEB_Simulacion_Final_Analisis_con_resultados.ipynb</b> y el Excel exportado.</li>
  <li>Durante el recorrido: <kbd>→</kbd> siguiente parada, <kbd>←</kbd> anterior, <kbd>N</kbd> muestra u oculta el guion en pantalla (con un <b>cronómetro</b> de la parada y del total frente a lo planificado), <kbd>M</kbd> <b>pantalla limpia</b> (oculta la barra superior y agranda el texto para el proyector), <kbd>Esc</kbd> sale del recorrido. Con el ratón se puede girar, acercar y hacer clic en las máquinas.</li>
  <li>La <b>flecha dorada</b> del 3D señala la máquina de la que se habla y un <b>marco dorado</b> el indicador o la conclusión a mirar. Al pasar el mouse por un nombre de máquina subrayado en el texto, la flecha la ubica.</li>
  <li>La parada 5 <b>baja a la vista a pie</b> frente a la llenadora (marcada «A PIE»); la siguiente vuelve sola a la vista aérea. Las paradas de la U6 <b>corren el análisis solas</b>: no hay que presionar «Correr».</li>
  <li>El <b>narrador</b> muestra arriba, en subtítulos, cada falla con su causa y consecuencia (qué cinta se llena, qué máquina queda bloqueada o sin cajas), las colas de camiones y el cierre de cada hora. Si una falla aparece mientras se habla, se puede usar para explicar la propagación de paradas. Se apaga con «Narrador» en Capas.</li>
  <li>El análisis de la U6 corre en el navegador en pocos segundos; los resultados son los mismos de este guion porque usan las mismas semillas.</li>
</ul>

<h2>Plan de tiempos</h2>
<table><tr><th>#</th><th>Parada</th><th>Unidades</th><th class="n">Duración</th><th class="n">Minuto</th></tr>{''.join(filas_tiempo)}
<tr><td></td><td><b>Total</b></td><td></td><td class="n"><b>{mmss(acum)}</b></td><td></td></tr></table>
<p class="nota">Si el tiempo apremia, acortar las paradas 2, 3 y 8 (contexto de la planta) y no las de la Unidad 6 (10, 11 y 12).</p>

<h2>Cifras clave para tener a mano</h2>
<table><tr><th>Indicador</th><th class="n">Valor</th><th>Detalle</th></tr>{cifras_html}</table>
<p style="font-size:9pt;color:#6b7385">15 réplicas por escenario, 95 % de confianza, números aleatorios comunes. Parámetros supuestos con fines didácticos; no son datos reales de la PEB.</p>

<h2>Funciones para mostrar si sobra tiempo o si preguntan</h2>
<ul>
  <li><b>Ayuda contextual:</b> pasar el mouse sobre cualquier máquina, indicador o gráfica muestra qué es; con clic se abre la explicación completa. El botón <b>? Ayuda</b> reúne todo como glosario.</li>
  <li><b>Narrador de eventos:</b> clic en un mensaje de una máquina abre su explicación. Permite contar, con un caso real de la corrida, por qué existen las cintas de acumulación: absorben las paradas cortas.</li>
  <li><b>Mapa de calor</b> (barra superior, Capas; se enciende solo en la parada del cuello de botella): colorea cada máquina por su % de tiempo activo y marca el <b>cuello de botella</b> con un anillo rojo (método del periodo activo). Con «Tiempo bloqueada» se encienden las máquinas anteriores a la llenadora; con «Tiempo sin cajas», las posteriores.</li>
  <li><b>Gráficas en vivo:</b> tarjeta abajo a la derecha con la producción por hora frente a la capacidad de la llenadora y la cola de camiones. Muestra el calentamiento de la primera hora.</li>
  <li><b>U6 · Tu escenario:</b> mover palancas (fallas y velocidad de la llenadora, capacidad de cintas, montacargas, andenes, demanda), «Comparar con A» y leer el veredicto. Demostración sugerida: velocidad 58, η = 300 y 1 montacargas interno; la conclusión dice que el cuello de botella se trasladó a los montacargas. Luego «Ver tu escenario en el 3D» con el mapa de calor encendido.</li>
  <li><b>Vista a pie y paseo automático</b> (tecla <kbd>P</kbd>): camina por el pasillo y se detiene en cada máquina con su explicación. Con <b>Sonido</b> encendido, cada máquina suena al trabajar y hay una alarma cuando falla.</li>
</ul>

<h2 class="salto">Recorrido parada por parada</h2>
{''.join(bloques)}

<h2 class="salto">Preguntas probables y respuestas cortas</h2>
{preg_html}

<h2>Si algo falla</h2>
<ul>
  <li><b>La animación va lenta:</b> bajar a calidad normal, cerrar otras pestañas o quitar techos (menos geometría visible).</li>
  <li><b>La parada a pie desorienta o va lenta:</b> pasar a la siguiente con <kbd>→</kbd>; la vista aérea vuelve sola. El paseo libre (botón <b>A pie</b>) queda para el final si piden ver la planta por dentro.</li>
  <li><b>El narrador distrae:</b> apagarlo con «Narrador» en Capas, o usar <kbd>M</kbd> para la pantalla limpia.</li>
  <li><b>El navegador no abre el archivo:</b> reproducir el video de respaldo y mostrar el análisis desde el notebook con resultados.</li>
  <li><b>Piden cambiar un parámetro en vivo:</b> usar <b>U6 · Tu escenario</b>: se mueve la palanca pedida, se compara con A en unos segundos y se puede ver en el 3D. En las otras pestañas de U6 se cambian réplicas, confianza, horas y exactitud.</li>
</ul>
</body></html>"""

(CARPETA / "Guion_Exposicion_PEB.html").write_text(doc, encoding="utf-8")
print("HTML:", CARPETA / "Guion_Exposicion_PEB.html")

from playwright.sync_api import sync_playwright  # noqa: E402

with sync_playwright() as pw:
    nav = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pag = nav.new_page()
    pag.goto((CARPETA / "Guion_Exposicion_PEB.html").as_uri())
    pag.pdf(path=str(CARPETA / "Guion_Exposicion_PEB.pdf"), format="A4", print_background=True, prefer_css_page_size=True)
    nav.close()
print("PDF:", CARPETA / "Guion_Exposicion_PEB.pdf")
for a, b, c in CIFRAS:
    print(f"  {a}: {b} · {c}")
