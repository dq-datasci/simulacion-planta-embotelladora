"""Proyecto final · notebook de Colab con el análisis de la simulación 3D de la PEB.

Uso:  uv run python scripts/construir_notebook_simulacion_final.py

Escribe en simulacion_final/:
  - PEB_Simulacion_Final_Analisis.ipynb                 notebook limpio, para Colab
  - PEB_Simulacion_Final_Analisis_con_resultados.ipynb  la misma copia ya ejecutada
  - PEB_Simulacion_Final_Analisis.xlsx                  Excel que genera el notebook
El motor (simulacion_final/src/modelo_peb.py) es la traducción exacta del modelo del 3D.
"""
import shutil
import tempfile
from pathlib import Path

import nbclient
import nbformat as nbf

RAIZ = Path(__file__).resolve().parent.parent
CARPETA = RAIZ / "simulacion_final"
NOMBRE = "PEB_Simulacion_Final_Analisis"
ARCHIVO_EXCEL = f"{NOMBRE}.xlsx"
MODELO = (CARPETA / "src" / "modelo_peb.py").read_text(encoding="utf-8")

INTEGRANTES = ["David Andrés Quintela Saavedra"]
DOCENTE = "Ing. Eddy Vega Escobar"
FECHA = "9 de diciembre de 2026"

celdas = []


def md(texto):
    celdas.append(nbf.v4.new_markdown_cell(texto.strip("\n")))


def code(texto):
    celdas.append(nbf.v4.new_code_cell(texto.strip("\n")))


# ===========================================================================
md(f'''
<div align="center">

**UNIVERSIDAD PRIVADA DEL VALLE**

Facultad de Ciencias Empresariales y Sociales

Ingeniería en Ciencia de Datos e Inteligencia de Negocios

<br>

# Simulación de eventos discretos de la planta de la Planta Embotelladora de Bebidas (PEB, caso ficticio)

### Proyecto final · Análisis de resultados de la simulación 3D (Unidades 1 a 6)

<br>

**Materia:** Optimización Empresarial III (OPE3S6)

**Docente:** {DOCENTE}

**Estudiante:** {"<br>".join(INTEGRANTES)}

**Fecha:** {FECHA}

</div>
''')

md(r'''
## Introducción

Este cuaderno acompaña a la **simulación 3D de la planta PEB** (`PEB_Simulacion_3D.html`). Contiene **el mismo modelo de eventos discretos**, traducido de JavaScript a Python, con **el mismo generador y las mismas semillas**: cada réplica da exactamente los mismos números que la pestaña *U6 Análisis* del 3D. Aquí se documenta el análisis paso a paso, con fórmulas, tablas y gráficas.

**El sistema** es la línea de embotellado y el despacho de una planta cervecera ilustrativa de la PEB:

despaletizadora → lavadora → inspector de vacías (EBI) → **llenadora-coronadora** → pasteurizador → etiquetadora → inspector de llenado (FBI) → encajonadora → paletizadora → montacargas → almacén → andenes → camiones.

**Cómo entra cada unidad del semestre:**

| Unidad | En este proyecto |
|:--|:--|
| U1 Principios de simulación | Modelo de eventos discretos: entidades, atributos, recursos, eventos, lista de eventos futuros y reloj; los 10 pasos del estudio. |
| U2 Números pseudoaleatorios | Generador **Blum, Blum y Shub** de la tarea de la U3: $p = 20\,543$, $q = 20\,663$, $X_0 = 1886$. |
| U3 Pruebas estadísticas | Medias, varianza, Chi-cuadrada, Kolmogorov-Smirnov y corridas sobre los $r_i$ del generador. |
| U4 Variables aleatorias | Variables C1–C5, D1, D2 y D8 del trabajo de la U4, con sus parámetros ajustados. |
| U5 Simulación de variables | Transformada inversa, Box-Muller, convolución (Erlang), Bernoulli, empírica y números aleatorios comunes. |
| **U6 Aplicación de la simulación** | **Réplicas terminales e intervalos de confianza, longitud de réplica no terminal y comparación de escenarios.** |

> **Origen de los datos.** La planta es genérica y todos los parámetros son **supuestos didácticos**; no son mediciones ni capacidades reales de la PEB. Para describir la operación real habría que estimarlos con registros de la planta y validar el modelo (paso 6 de la U1).

**Para ejecutarlo en Colab:** *Entorno de ejecución → Ejecutar todas* (unos 2–3 minutos: Python es más lento que el navegador). La **interfaz** de la sección 8 permite cambiar el escenario, el número de réplicas y el nivel de confianza sin tocar código; el Excel se descarga en la sección 9.
''')

# ===========================================================================
md(r'''
## 1. Librerías y estilo de las gráficas
''')
code(r'''
import math
import time

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from scipy import stats
from IPython.display import Markdown, display

AZUL, NARANJA, VERDE, ROJO = "#257de0", "#f47230", "#2e9f5a", "#d93c2f"
TINTA, TINTA_SUAVE, GRIS, GRIS_CLARO = "#191919", "#666666", "#a3a3a3", "#e3e3e3"
plt.rcParams.update({
    "figure.dpi": 110, "font.size": 10, "axes.titlesize": 11.5, "axes.titleweight": "bold",
    "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": GRIS, "axes.labelcolor": TINTA_SUAVE,
    "xtick.color": TINTA_SUAVE, "ytick.color": TINTA_SUAVE, "axes.grid": True, "grid.color": GRIS_CLARO, "grid.linewidth": 0.8,
    "legend.frameon": False, "axes.axisbelow": True,
})
pd.options.display.float_format = "{:,.4f}".format
CONFIANZA = 0.95          # nivel de confianza de los intervalos
R = 15                    # réplicas por escenario (mínimo de la guía del proyecto)
''')

# ===========================================================================
md(r'''
## 2. Motor de simulación (U1, U2, U5)

La celda siguiente es el modelo completo. Sus piezas, con los nombres de la Unidad 1:

- **Entidades:** cajas de 12 botellas de 620 mL, pallets de 80 cajas y camiones.
- **Atributos de la caja:** botellas buenas, contenido en mL de cada botella, hora de ingreso.
- **Localizaciones:** 9 máquinas, 8 cintas de acumulación con capacidad finita, zona de pallets, almacén, patio y 12 andenes.
- **Recursos:** 3 montacargas internos, 9 montacargas de despacho y 12 andenes.
- **Estado de cada máquina:** procesando, sin cajas (hambrienta), bloqueada (su salida está llena) o en falla.
- **Eventos:** entrada y salida de una caja de cada máquina, falla, fin de reparación, llegada de camión, fin de carga, pallet al almacén y registro horario.
- **Lista de eventos futuros (FEL):** un montículo ordenado por tiempo (`heapq`). El **reloj** salta de un evento al siguiente.

Cada máquina tiene un tiempo de ciclo $s$ (minutos entre cajas), un tiempo de tránsito $T$ y una capacidad $K=\lceil T/s\rceil+1$. Cuando falla, todo lo que tiene dentro se congela hasta la reparación. Cuando su cinta de salida está llena, se bloquea, y el bloqueo se propaga hacia atrás. **Cada fuente aleatoria tiene su propia corriente BBS** (llegadas, cargas, pedidos, contenido, inspección, montacargas y la falla y la reparación de cada máquina).
''')
code("__MODELO__")

# ===========================================================================
md(r'''
## 3. Generador BBS y pruebas de los números pseudoaleatorios (U2 y U3)

$$X_{i+1} = X_i^2 \bmod m, \qquad r_i = \frac{X_i}{m-1}, \qquad m = p\cdot q = 20\,543 \times 20\,663 = 424\,480\,009$$

$p$ y $q$ son primos con $p \equiv q \equiv 3 \pmod 4$ (condición de Blum), la semilla es primo relativo con $m$ y se descartan los 10 primeros valores. Antes de usar el generador, se aplican las pruebas de la Unidad 3 con $\alpha = 0.05$ a $n = 200$ números.
''')
code(r'''
def pruebas_u3(r, alfa=0.05):
    r = np.asarray(r); n = len(r); z = stats.norm.ppf(1 - alfa / 2); filas = []
    rb = r.mean(); h = z / math.sqrt(12 * n)
    filas.append(["Medias", f"r̄ = {rb:.5f}", f"[{0.5 - h:.5f}, {0.5 + h:.5f}]", abs(rb - 0.5) <= h])
    V = r.var(ddof=1); li = stats.chi2.ppf(alfa / 2, n - 1) / (12 * (n - 1)); ls = stats.chi2.ppf(1 - alfa / 2, n - 1) / (12 * (n - 1))
    filas.append(["Varianza", f"V(r) = {V:.5f}", f"[{li:.5f}, {ls:.5f}]", li <= V <= ls])
    m = round(math.sqrt(n)); O = np.bincount(np.minimum((r * m).astype(int), m - 1), minlength=m); E = n / m
    X2 = ((O - E) ** 2 / E).sum(); c2 = stats.chi2.ppf(1 - alfa, m - 1)
    filas.append(["Uniformidad · Chi-cuadrada", f"χ² = {X2:.3f} (m = {m})", f"< {c2:.4f}", X2 < c2])
    s = np.sort(r); i = np.arange(1, n + 1); D = max((i / n - s).max(), (s - (i - 1) / n).max()); dc = 1.36 / math.sqrt(n)
    filas.append(["Uniformidad · Kolmogorov-Smirnov", f"D = {D:.5f}", f"< {dc:.4f}", D < dc])
    sube = r[1:] > r[:-1]; C = 1 + int((sube[1:] != sube[:-1]).sum())
    Z1 = (C - (2 * n - 1) / 3) / math.sqrt((16 * n - 29) / 90)
    filas.append(["Independencia · Corridas arriba y abajo", f"C₀ = {C}, Z₀ = {Z1:.3f}", f"|Z₀| ≤ {z:.3f}", abs(Z1) <= z])
    S = (r >= 0.5).astype(int); n1 = S.sum(); n0 = n - n1; Cm = 1 + int((S[1:] != S[:-1]).sum())
    mu = 2 * n0 * n1 / n + 0.5; sg = math.sqrt(2 * n0 * n1 * (2 * n0 * n1 - n) / (n * n * (n - 1))); Z2 = (Cm - mu) / sg
    filas.append(["Independencia · Corridas de la media", f"C₀ = {Cm}, Z₀ = {Z2:.3f}", f"|Z₀| ≤ {z:.3f}", abs(Z2) <= z])
    t = pd.DataFrame(filas, columns=["Prueba", "Estadístico", "Aceptación", "No se rechaza H₀"])
    return t

g = BBS(SEMILLA_BASE)
r_u3 = np.array([g.r() for _ in range(200)])
print(f"m = {BBS_M:,}   p mod 4 = {BBS_P % 4}   q mod 4 = {BBS_Q % 4}   X0 = {SEMILLA_BASE}")
display(pd.DataFrame({"i": range(1, 9), "r_i": r_u3[:8]}).set_index("i").T)
tabla_u3 = pruebas_u3(r_u3)
display(tabla_u3)
print("El generador pasa las seis pruebas." if tabla_u3["No se rechaza H₀"].all() else "Alguna prueba rechaza H₀: revisar la semilla.")

fig, ax = plt.subplots(1, 2, figsize=(10.5, 3.6))
ax[0].hist(r_u3, bins=14, range=(0, 1), color=AZUL, alpha=0.85, edgecolor="white")
ax[0].axhline(200 / 14, color=NARANJA, lw=2, label="Frecuencia esperada (uniforme)")
ax[0].set(title="Uniformidad de los $r_i$", xlabel="$r_i$", ylabel="frecuencia"); ax[0].legend(loc="lower center", bbox_to_anchor=(0.5, -0.38))
ax[1].scatter(r_u3[:-1], r_u3[1:], s=10, color=AZUL, alpha=0.7)
ax[1].set(title="Independencia: pares $(r_i, r_{i+1})$", xlabel="$r_i$", ylabel="$r_{i+1}$", xlim=(0, 1), ylim=(0, 1))
plt.tight_layout(); plt.show()
''')

# ===========================================================================
md(r'''
## 4. Variables aleatorias de la PEB y su generación (U4 y U5)

| Var. | Proceso | Distribución (U4) | Validación en la U4 | Método de generación (U5) |
|:--|:--|:--|:--|:--|
| C1 | Tiempo entre llegadas de camiones | Exponencial, $\theta = 1.60$ min | Chi-cuadrada, $\chi^2 = 0.83 < 9.49$ | Inversa: $x = -\theta\ln(1-r)$ |
| D1 | Camiones por hora | Poisson, $\lambda = 60/\theta = 37.5$ | Consecuencia de C1 | Conteo de las llegadas de C1 |
| C2 | Tiempo de carga de un camión | Normal, $\mu = 11.97$, $\sigma = 1.01$ min | Anderson-Darling, $A^2 = 0.41 < 0.75$ | Box-Muller |
| C3 | Reparación de la llenadora | Log-logística, $\alpha = 2.71$, $\beta = 10.68$ min | K-S, $D = 0.035 < 0.136$ | Inversa: $x = \beta\,(r/(1-r))^{1/\alpha}$ |
| C4 | Tiempo entre fallas de la llenadora | Weibull, $k = 1.6$ (desgaste), $\eta = 150$ min | Forma $k>1$ de la U4; escala supuesta | Inversa: $x = \eta\,(-\ln(1-r))^{1/k}$ |
| C5 | Contenido neto por botella | Normal, $\mu = 622$, $\sigma = 2$ mL | Especificación 617–627 mL | Box-Muller |
| D2 | Inspección de una botella vacía | Bernoulli, $p = 0.005$ | Variable 0–1 | $x = 1$ si $r < p$ |
| D8 | Tamaño del pedido | Empírica (40, 60, 80, 120, 160 cajas) | $\sum P(x) = 1$ | Inversa sobre la acumulada |
| — | Viaje del montacargas interno | Erlang, $k = 2$, media 1.8 min | Supuesto | Convolución de 2 exponenciales |

**Box-Muller:** $z_1 = \sqrt{-2\ln r_1}\cos(2\pi r_2)$, $z_2 = \sqrt{-2\ln r_1}\sin(2\pi r_2)$ y $x = \mu + \sigma z$. Se aprovechan los dos valores.

Cada gráfica compara 4 000 valores generados con el BBS contra la distribución teórica.
''')
code(r'''
g = BBS(SEMILLA_BASE); N = 4000
P = PARAMETROS_BASE
casos = [
    ("C1 · Exponencial (θ = 1.60 min)", [Gen.exponencial(g, P["llegadaCamion"]) for _ in range(N)], stats.expon(scale=P["llegadaCamion"]), (0, 9)),
    ("C2 · Normal (11.97; 1.01) min", [Gen.normal(g, *P["carga"]) for _ in range(N)], stats.norm(*P["carga"]), (8, 16)),
    ("C3 · Log-logística (α = 2.71; β = 10.68)", [Gen.loglogistica(g, *P["reparacion"]) for _ in range(N)], stats.fisk(P["reparacion"][0], scale=P["reparacion"][1]), (0, 45)),
    ("C4 · Weibull (k = 1.6; η = 150 min)", [Gen.weibull(g, P["llenadoraK"], P["llenadoraEta"]) for _ in range(N)], stats.weibull_min(P["llenadoraK"], scale=P["llenadoraEta"]), (0, 450)),
    ("C5 · Normal (622; 2) mL", [Gen.normal(g, *P["contenido"]) for _ in range(N)], stats.norm(*P["contenido"]), (614, 630)),
    ("Erlang (k = 2; media 1.8 min)", [Gen.erlang(g, *P["viajeInterno"]) for _ in range(N)], stats.gamma(2, scale=P["viajeInterno"][1] / 2), (0, 8)),
]
fig, axs = plt.subplots(2, 4, figsize=(14, 6.2)); axs = axs.ravel()
resumen = []
for ax, (tit, datos, dist, (lo, hi)) in zip(axs, casos):
    ax.hist(datos, bins=36, range=(lo, hi), density=True, color=AZUL, alpha=0.75, edgecolor="white")
    xs = np.linspace(lo, hi, 300); ax.plot(xs, dist.pdf(xs), color=NARANJA, lw=2)
    ax.set_title(tit, fontsize=9.5); ax.set_yticks([])
    resumen.append([tit, np.mean(datos), dist.mean(), np.std(datos, ddof=1), dist.std()])
# D8 empírica y D1 Poisson
d8 = [Gen.empirica(g, P["pedido"]) for _ in range(N)]; vals = [x for x, _ in P["pedido"]]
axs[6].bar(range(5), [d8.count(v) / N for v in vals], color=AZUL, alpha=0.75, label="generada")
axs[6].plot(range(5), [p for _, p in P["pedido"]], "o", color=NARANJA, label="teórica"); axs[6].set_xticks(range(5), vals)
axs[6].set_title("D8 · Empírica (cajas por pedido)", fontsize=9.5)
g2 = BBS(semilla_corriente(3, FUENTE["camion"])); cnt = np.zeros(300); t = 0.0
while True:
    t += Gen.exponencial(g2, P["llegadaCamion"])
    if t >= 300 * 60: break
    cnt[int(t // 60)] += 1
k = np.arange(15, 61); axs[7].hist(cnt, bins=np.arange(14.5, 61.5), density=True, color=AZUL, alpha=0.75)
axs[7].plot(k, stats.poisson(60 / P["llegadaCamion"]).pmf(k), "o-", ms=3, color=NARANJA)
axs[7].set_title("D1 · Llegadas por hora vs. Poisson(37.5)", fontsize=9.5); axs[7].set_yticks([])
fig.legend(handles=[plt.Rectangle((0, 0), 1, 1, color=AZUL, alpha=0.75), plt.Line2D([], [], color=NARANJA, lw=2)],
           labels=["Valores generados con el BBS", "Distribución teórica"], loc="lower center", ncol=2, bbox_to_anchor=(0.5, -0.02))
plt.tight_layout(rect=(0, 0.05, 1, 1)); plt.show()
display(pd.DataFrame(resumen, columns=["Variable", "Media generada", "Media teórica", "Desv. generada", "Desv. teórica"]).set_index("Variable"))
print(f"D1: media del conteo = {cnt.mean():.2f}, varianza = {cnt.var(ddof=1):.2f} (en una Poisson son iguales).")
''')

# ===========================================================================
md(r'''
## 5. Una réplica del turno: cómo se comporta la línea (U1)

Un **turno** empieza a las 06:00 con la línea vacía y termina a las 14:00 (480 min). Así se ve una réplica: el tiempo de cada máquina en cada estado y la producción por hora. La **llenadora** es el cuello de botella intencional: las máquinas anteriores pasan buena parte del turno **bloqueadas** y las posteriores **esperando cajas**.

**OEE de la llenadora** = disponibilidad × rendimiento × calidad, donde la disponibilidad es la fracción del turno sin falla, el rendimiento compara las cajas procesadas con la velocidad nominal (50 cajas/min) y la calidad es la fracción de botellas dentro de 617–627 mL.
''')
code(r'''
t0 = time.time()
uno = Modelo(replica=0).correr()
print(f"Réplica 1 del escenario A ({time.time() - t0:.1f} s, {uno['eventos']:,} eventos procesados)")
print(f"  Cajas: {uno['cajas']:,}  ·  botellas conformes: {uno['botellas']:,}  ·  volumen: {uno['hl']:.2f} hL")
print(f"  OEE llenadora: {uno['disponibilidad']:.1%} × {uno['rendimiento']:.1%} × {uno['calidad']:.2%} = {uno['oee']:.1%}")
print(f"  Paradas de la llenadora: {uno['paradasLlenadora']} ({uno['minParadaLlenadora']:.1f} min)  ·  camiones atendidos: {uno['camionesAtendidos']}  ·  espera media: {uno['esperaCamion']:.2f} min")

est = pd.DataFrame([m["pct"] for m in uno["maquinas"]], index=[m["nombre"] for m in uno["maquinas"]], columns=NOMBRE_ESTADO) * 100
fig, ax = plt.subplots(1, 2, figsize=(13, 4), gridspec_kw={"width_ratios": [1.5, 1]})
izq = np.zeros(len(est))
for col, c in zip(est.columns, ["#2ecc71", "#f2c230", "#3c8dde", "#e74c3c"]):
    ax[0].barh(est.index[::-1], est[col][::-1], left=izq[::-1], color=c, label=col); izq += est[col].values
ax[0].set(title="Tiempo de cada máquina por estado (% del turno)", xlabel="% del turno", xlim=(0, 100)); ax[0].grid(axis="y", visible=False)
ax[0].legend(ncol=4, loc="lower center", bbox_to_anchor=(0.45, -0.32))
h = pd.DataFrame(uno["serieHora"])
ax[1].bar([f"{6 + k:02d}–{7 + k:02d}" for k in range(len(h))], h["cajas"], color=AZUL)
ax[1].axhline(3000, color=NARANJA, ls="--", lw=1.5, label="Velocidad nominal (3 000 cajas/h)")
ax[1].set(title="Producción por hora (cajas)", ylabel="cajas"); ax[1].legend(loc="lower center", bbox_to_anchor=(0.5, -0.32)); ax[1].tick_params(axis="x", rotation=45)
plt.tight_layout(); plt.show()
''')

# ===========================================================================
md(r'''
## 6. Unidad 6 · Simulación terminal: réplicas e intervalos de confianza

El turno de 8 horas es una **simulación terminal**: tiene un inicio y un fin naturales. Se corren $r$ réplicas independientes y para cada una se registra la producción del turno $X_j$ (hL). Con ellas:

$$\bar X = \frac{1}{r}\sum_{j=1}^{r} X_j \qquad S = \sqrt{\frac{\sum_{j=1}^{r}(X_j-\bar X)^2}{r-1}}$$

La Unidad 6 da dos intervalos de confianza para la media:

$$\text{Fórmula A (t de Student):}\quad IC = \bar X \pm t_{\alpha/2,\,r-1}\,\frac{S}{\sqrt r} \qquad\qquad \text{Fórmula B (Tchebycheff):}\quad IC = \bar X \pm \frac{S}{\sqrt{r\,\alpha}}$$

La fórmula A supone que $X_j$ es aproximadamente normal. Eso es razonable porque la producción del turno es la suma de miles de cajas. La fórmula B no supone ninguna distribución y por eso es más ancha.
''')
code(r'''
def intervalo(x, confianza=CONFIANZA):
    x = np.asarray(x, float); r = len(x); xb = x.mean(); S = x.std(ddof=1); alfa = 1 - confianza
    t = stats.t.ppf(1 - alfa / 2, r - 1); hA = t * S / math.sqrt(r); hB = S / math.sqrt(r * alfa)
    return dict(r=r, media=xb, S=S, alfa=alfa, t=t, hA=hA, hB=hB, A=(xb - hA, xb + hA), B=(xb - hB, xb + hB))

def tabla_replicas(res):
    t = pd.DataFrame([{ "Réplica": x["replica"], "Producción (hL)": x["hl"], "Cajas": x["cajas"], "OEE llenadora (%)": 100 * x["oee"],
                        "Paradas llenadora": x["paradasLlenadora"], "Camiones atendidos": x["camionesAtendidos"],
                        "Espera camiones (min)": x["esperaCamion"], "Almacén final (cajas)": x["stockFinal"]} for x in res]).set_index("Réplica")
    return t

def pasos_ic(ic, nombre="la producción del turno", uni="hL"):
    pct = round(100 * (1 - ic["alfa"]))
    return (rf"**Paso 1.** $r = {ic['r']}$, $\bar X = {ic['media']:.2f}$ {uni}, $S = {ic['S']:.3f}$ {uni}, $\alpha = {ic['alfa']:.2f}$" "\n\n"
            rf"**Paso 2.** $t_{{\alpha/2,\,r-1}} = t_{{{ic['alfa']/2:.3f},\,{ic['r']-1}}} = {ic['t']:.4f}$" "\n\n"
            rf"**Paso 3 (A).** $IC = {ic['media']:.2f} \pm {ic['t']:.4f}\cdot\dfrac{{{ic['S']:.3f}}}{{\sqrt{{{ic['r']}}}}} = {ic['media']:.2f} \pm {ic['hA']:.2f} = [{ic['A'][0]:.2f};\ {ic['A'][1]:.2f}]$ {uni}" "\n\n"
            rf"**Paso 4 (B).** $IC = {ic['media']:.2f} \pm \dfrac{{{ic['S']:.3f}}}{{\sqrt{{{ic['r']}\cdot{ic['alfa']:.2f}}}}} = {ic['media']:.2f} \pm {ic['hB']:.2f} = [{ic['B'][0]:.2f};\ {ic['B'][1]:.2f}]$ {uni}" "\n\n"
            rf"**Conclusión.** Con {pct} % de confianza, el valor medio de {nombre} está entre **{ic['A'][0]:.2f}** y **{ic['A'][1]:.2f} {uni}** (t de Student). "
            rf"Tchebycheff da un intervalo {ic['hB']/ic['hA']:.1f} veces más ancho porque no supone normalidad.")

def graficas_terminal(res, ic, titulo="Producción del turno (hL)"):
    fig, ax = plt.subplots(1, 2, figsize=(13, 4.2))
    horas = np.arange(0, 9)
    acum = [np.concatenate([[0], np.cumsum([h["hl"] for h in x["serieHora"]])]) for x in res]
    for a in acum: ax[0].plot(horas, a, color=GRIS, lw=1)
    ax[0].plot(horas, np.mean(acum, axis=0), color=AZUL, lw=2.6)
    ax[0].set(title="Producción acumulada de cada réplica (hL)", xlabel="hora del turno"); ax[0].set_xticks(horas, [f"{6 + k}:00" for k in horas])
    ax[0].legend(handles=[plt.Line2D([], [], color=GRIS), plt.Line2D([], [], color=AZUL, lw=2.6)], labels=["Cada réplica", "Promedio"], loc="upper left")
    x = np.array([v["hl"] for v in res]); j = np.arange(1, len(x) + 1)
    ax[1].axhspan(*ic["A"], color=AZUL, alpha=0.15, label=f"IC t de Student [{ic['A'][0]:.1f}; {ic['A'][1]:.1f}]")
    for b in ic["B"]: ax[1].axhline(b, color=NARANJA, ls="--", lw=1.6)
    ax[1].plot([], [], color=NARANJA, ls="--", label=f"IC Tchebycheff [{ic['B'][0]:.1f}; {ic['B'][1]:.1f}]")
    ax[1].axhline(ic["media"], color=AZUL, lw=2, label=f"Media x̄ = {ic['media']:.1f}")
    ax[1].plot(j, x, "-o", color=TINTA, ms=5, lw=1)
    ax[1].set(title=f"{titulo} por réplica con sus IC", xlabel="réplica", xticks=j)
    ax[1].legend(loc="lower center", bbox_to_anchor=(0.5, -0.42), ncol=2)
    plt.tight_layout(); plt.show()

t0 = time.time()
res_A = correr_replicas("base", R)
print(f"{R} réplicas del escenario A en {time.time() - t0:.1f} s")
tA = tabla_replicas(res_A)
display(pd.concat([tA, tA.agg(["mean", "std"]).rename(index={"mean": "Media x̄", "std": "Desv. S"})]).style.format("{:,.2f}"))
ic_A = intervalo(tA["Producción (hL)"])
display(Markdown(pasos_ic(ic_A)))
graficas_terminal(res_A, ic_A)
''')

md(r'''
**Promedios de las réplicas e intervalos para todos los indicadores.** El mismo procedimiento se aplica a cada indicador del turno.
''')
code(r'''
filas = []
for col in tA.columns:
    ic = intervalo(tA[col])
    filas.append([col, ic["media"], ic["S"], ic["A"][0], ic["A"][1], ic["B"][0], ic["B"][1]])
display(pd.DataFrame(filas, columns=["Indicador", "Media x̄", "S", "IC A inf.", "IC A sup.", "IC B inf.", "IC B sup."]).set_index("Indicador").style.format("{:,.2f}"))
''')

# ===========================================================================
md(r'''
## 7. Unidad 6 · Simulación no terminal: calentamiento y longitud de la réplica

Si la planta trabaja sin parar, no hay un fin natural: es una **simulación no terminal** (de estado estable). La línea arranca vacía y el pasteurizador tarda 45 min en entregar la primera caja, así que las primeras horas **no representan** la operación normal. Ese periodo de **calentamiento** se descarta.

Después se toma una **muestra piloto** de $n'$ horas, se calcula $S$ y se obtiene la longitud de la réplica $n$ (en horas) para que la producción media por hora se estime con una exactitud $\pm e$:

$$n = \left(\frac{S\, Z_{\alpha/2}}{e}\right)^2 \qquad n = \left(\frac{S\, t_{\alpha/2,\,n'-1}}{e}\right)^2 \qquad n = \frac{1}{\alpha}\left(\frac{S}{e}\right)^2$$

Siempre se redondea hacia arriba.
''')
code(r'''
HORAS, CALENTAMIENTO, PILOTO, EXACTITUD = 72, 2, 10, 150      # horas, horas, horas, cajas/h
t0 = time.time()
serie = corrida_larga(HORAS)
y = np.array([h["cajas"] for h in serie])
print(f"Corrida continua de {HORAS} h en {time.time() - t0:.1f} s")

def techo(v): return math.ceil(round(v, 9))
piloto = y[CALENTAMIENTO:CALENTAMIENTO + PILOTO]
S, xb, alfa = piloto.std(ddof=1), piloto.mean(), 1 - CONFIANZA
z, t = stats.norm.ppf(1 - alfa / 2), stats.t.ppf(1 - alfa / 2, PILOTO - 1)
nz, nt, nc = (S * z / EXACTITUD) ** 2, (S * t / EXACTITUD) ** 2, (S / EXACTITUD) ** 2 / alfa
display(Markdown(
    rf"**Piloto:** horas {CALENTAMIENTO + 1} a {CALENTAMIENTO + PILOTO} ($n' = {PILOTO}$): $\bar x = {xb:.1f}$ cajas/h, $S = {S:.2f}$ cajas/h; $e = {EXACTITUD}$ cajas/h, $\alpha = {alfa:.2f}$" "\n\n"
    rf"- Con $Z$: $n = \left(\dfrac{{{S:.2f}\cdot{z:.4f}}}{{{EXACTITUD}}}\right)^2 = {nz:.2f} \Rightarrow$ **{techo(nz)} h**" "\n"
    rf"- Con $t$: $n = \left(\dfrac{{{S:.2f}\cdot{t:.4f}}}{{{EXACTITUD}}}\right)^2 = {nt:.2f} \Rightarrow$ **{techo(nt)} h**" "\n"
    rf"- Con Tchebycheff: $n = \dfrac{{1}}{{{alfa:.2f}}}\left(\dfrac{{{S:.2f}}}{{{EXACTITUD}}}\right)^2 = {nc:.2f} \Rightarrow$ **{techo(nc)} h**" "\n\n"
    rf"**Conclusión.** Para estimar la producción por hora con ±{EXACTITUD} cajas/h y {CONFIANZA:.0%} de confianza hacen falta **{techo(nt)} horas** "
    rf"después del calentamiento (t de Student, porque σ se estimó con el piloto). Tchebycheff pide {techo(nc)} h porque no supone normalidad."))
usadas = y[CALENTAMIENTO:CALENTAMIENTO + techo(nt)]
if len(usadas) == techo(nt):
    icn = intervalo(usadas)
    print(f"Verificación con las {techo(nt)} h simuladas: media = {icn['media']:.1f} ± {icn['hA']:.1f} cajas/h")

fig, ax = plt.subplots(figsize=(12.5, 4))
hh = np.arange(1, len(y) + 1)
ax.axvspan(0.5, CALENTAMIENTO + 0.5, color=ROJO, alpha=0.12, label="Calentamiento descartado")
ax.axvspan(CALENTAMIENTO + 0.5, CALENTAMIENTO + PILOTO + 0.5, color=VERDE, alpha=0.12, label="Muestra piloto")
ax.plot(hh, y, color=GRIS, lw=1, label="Producción de cada hora")
mm = pd.Series(y).rolling(5).mean(); ax.plot(hh, mm, color=AZUL, lw=2.4, label="Media móvil de 5 h (Welch)")
ax.axhline(y[CALENTAMIENTO:].mean(), color=NARANJA, ls="--", lw=1.5, label="Media sin calentamiento")
ax.set(title="Producción por hora en una corrida continua (cajas/h)", xlabel="hora de simulación", ylabel="cajas/h", xlim=(0.5, len(y) + 0.5))
ax.legend(ncol=5, loc="lower center", bbox_to_anchor=(0.5, -0.32), fontsize=8.5)
plt.tight_layout(); plt.show()
''')

# ===========================================================================
md(r'''
## 8. Unidad 6 · Comparación de escenarios con números aleatorios comunes

| Escenario | Cambio respecto de A |
|:--|:--|
| A · Operación actual | — |
| B · Mantenimiento preventivo de la llenadora | La escala Weibull del tiempo entre fallas sube de 150 a 270 min (menos paradas) |
| C · Un montacargas más en despacho | 10 montacargas de despacho en lugar de 9 |
| D · Demanda alta de camiones | Tiempo medio entre llegadas de 1.60 a 1.45 min |
| E · Llenadora más rápida | Velocidad nominal de la llenadora de 50 a 55 cajas/min |

La réplica $j$ de **todos** los escenarios usa las mismas corrientes de números aleatorios. Es la técnica de **números aleatorios comunes** (reducción de varianza, U5): así la diferencia entre escenarios se debe al cambio y no al azar. Para cada escenario se calcula la diferencia con A réplica por réplica, $d_j = X_{j}^{(s)} - X_{j}^{(A)}$, y su intervalo con $t$ de Student. **Si el intervalo no contiene el cero, la diferencia es significativa.**
''')
code(r'''
t0 = time.time()
res_esc = {"base": res_A}
for clave in ["preventivo", "montacargas", "demanda", "velocidad"]:
    res_esc[clave] = correr_replicas(clave, R)
print(f"Escenarios B, C, D y E ({4 * R} turnos) en {time.time() - t0:.1f} s")

def kpi(res, k): return np.array([100 * x["oee"] if k == "oee" else x[k] for x in res])
filas, difs = [], []
for c, res in res_esc.items():
    a, w = intervalo(kpi(res, "hl")), intervalo(kpi(res, "esperaCamion"))
    filas.append([ESCENARIOS[c]["nombre"], a["media"], a["hA"], w["media"], w["hA"], kpi(res, "oee").mean(), kpi(res, "stockFinal").mean()])
    if c != "base":
        for k, nom in [("hl", "Producción (hL)"), ("esperaCamion", "Espera camiones (min)"), ("stockFinal", "Almacén final (cajas)")]:
            d = intervalo(kpi(res, k) - kpi(res_A, k))
            difs.append([ESCENARIOS[c]["nombre"].split(" · ")[0] + " − A", nom, d["media"], d["A"][0], d["A"][1],
                         "Sí" if (d["A"][0] > 0 or d["A"][1] < 0) else ("No (Δ = 0 exacto)" if d["S"] == 0 else "No")])
tabla_esc = pd.DataFrame(filas, columns=["Escenario", "hL (media)", "± IC", "Wq camiones (min)", "± IC ", "OEE (%)", "Almacén final"]).set_index("Escenario")
tabla_dif = pd.DataFrame(difs, columns=["Comparación", "Indicador", "Δ media", "IC inf.", "IC sup.", "¿Significativa?"])
display(tabla_esc.style.format("{:,.2f}")); display(tabla_dif.style.format({"Δ media": "{:,.2f}", "IC inf.": "{:,.2f}", "IC sup.": "{:,.2f}"}))

fig, ax = plt.subplots(1, 2, figsize=(13, 4))
nombres = [ESCENARIOS[c]["nombre"].split(" · ")[0] for c in res_esc]
for a_, k, tit in [(ax[0], "hl", "Producción media del turno (hL)"), (ax[1], "esperaCamion", "Espera media de los camiones (min)")]:
    ics = [intervalo(kpi(r, k)) for r in res_esc.values()]
    a_.bar(nombres, [i["media"] for i in ics], yerr=[i["hA"] for i in ics], capsize=6, color=[AZUL] + [GRIS] * 3, error_kw=dict(ecolor=TINTA, lw=1.4))
    for xi, i in enumerate(ics): a_.text(xi, i["A"][1], f"{i['media']:.1f}", ha="center", va="bottom", fontsize=9, color=TINTA)
    a_.set_title(tit + f" · IC {CONFIANZA:.0%}"); a_.grid(axis="x", visible=False)
ax[0].set_ylim(min(i for i in [intervalo(kpi(r, 'hl'))['A'][0] for r in res_esc.values()]) * 0.97, None)
plt.tight_layout(); plt.show()

dB = intervalo(kpi(res_esc["preventivo"], "hl") - kpi(res_A, "hl"))
dC = intervalo(kpi(res_esc["montacargas"], "esperaCamion") - kpi(res_A, "esperaCamion"))
dD = intervalo(kpi(res_esc["demanda"], "esperaCamion") - kpi(res_A, "esperaCamion"))
display(Markdown(
    f"**Lectura para la gerencia.** El mantenimiento preventivo (B) cambia la producción del turno en **{dB['media']:+.1f} hL** "
    f"(IC [{dB['A'][0]:.1f}; {dB['A'][1]:.1f}]). Un montacargas más (C) cambia la espera de los camiones en **{dC['media']:+.2f} min** "
    f"(IC [{dC['A'][0]:.2f}; {dC['A'][1]:.2f}]). Con demanda alta (D) la espera cambia en **{dD['media']:+.2f} min** y el almacén termina más bajo. "
    "C y D no tocan la línea de envasado: con números comunes su producción es idéntica a la de A (Δ = 0 exacto). "
    "Recomendación: aplicar B y preparar C antes de una temporada de demanda alta."))
''')

# ===========================================================================
md(r'''
## 9. Interfaz interactiva

Elige el escenario, el número de réplicas, el nivel de confianza y el indicador, y presiona **Simular**. Cada réplica tarda unos segundos en Python. Con **Exportar a Excel** se descarga la última corrida.
''')
code(r'''
import ipywidgets as w

INDICADORES = {"Producción (hL)": "hl", "Cajas": "cajas", "OEE llenadora (%)": "oee", "Espera camiones (min)": "esperaCamion", "Almacén final (cajas)": "stockFinal"}
w_esc = w.Dropdown(options=[(e["nombre"], k) for k, e in ESCENARIOS.items()], value="base", description="Escenario", layout=w.Layout(width="420px"))
w_r = w.IntSlider(value=R, min=3, max=30, description="Réplicas r")
w_conf = w.Dropdown(options=[0.90, 0.95, 0.99], value=CONFIANZA, description="Confianza")
w_ind = w.Dropdown(options=list(INDICADORES), value="Producción (hL)", description="Indicador", layout=w.Layout(width="320px"))
b_sim, b_xls = w.Button(description="Simular", button_style="primary", icon="play"), w.Button(description="Exportar a Excel", icon="download")
salida = w.Output(); ultima = {"esc": "base", "res": res_A}

def simular(_=None):
    with salida:
        salida.clear_output(); print("Simulando…")
        res = correr_replicas(w_esc.value, w_r.value); ultima.update(esc=w_esc.value, res=res)
        salida.clear_output(); k = INDICADORES[w_ind.value]
        t = tabla_replicas(res); display(t.style.format("{:,.2f}"))
        ic = intervalo(kpi(res, k), w_conf.value)
        uni = w_ind.value.split("(")[-1].rstrip(")") if "(" in w_ind.value else "cajas"
        display(Markdown(pasos_ic(ic, nombre=w_ind.value.split(" (")[0].lower(), uni=uni)))
        graficas_terminal(res, intervalo(kpi(res, "hl"), w_conf.value))

def exportar_boton(_=None):
    with salida: descargar(exportar_excel(ultima["res"], res_esc, serie, ruta=__ARCHIVO_EXCEL__))

b_sim.on_click(simular); b_xls.on_click(exportar_boton)
display(w.VBox([w.HBox([w_esc, w_r]), w.HBox([w_conf, w_ind, b_sim, b_xls]), salida]))
''')

# ===========================================================================
md(r'''
## 10. Exportar a Excel

El libro contiene los parámetros, las réplicas del turno, la producción por hora, los intervalos de confianza, la corrida no terminal y la comparación de escenarios.
''')
code(r'''
def exportar_excel(res, res_esc, serie, ruta=__ARCHIVO_EXCEL__):
    with pd.ExcelWriter(ruta, engine="openpyxl") as xw:
        pd.DataFrame([["Simulación de eventos discretos de la planta PEB (ilustrativa)"], ["Optimización Empresarial III · Univalle"],
                      ["Estudiante: " + ", ".join(__INTEGRANTES__)], ["Docente: " + __DOCENTE__], ["Fecha: " + __FECHA__],
                      ["Parámetros supuestos con fines didácticos; no son datos reales de la PEB."],
                      ["Generador BBS: p = 20543, q = 20663, X0 = 1886. Mismo modelo y semillas que PEB_Simulacion_3D.html."]]
                     ).to_excel(xw, sheet_name="Portada", index=False, header=False)
        pd.DataFrame([dict(Estación=e["nombre"], **{"Cajas/min": 1 / e["s"], "Tránsito (min)": e["T"], "Falla": str(e["falla"]), "Reparación": str(e["rep"]), "Buffer de salida": BUFFERS[i]})
                      for i, e in enumerate(ESTACIONES)]).to_excel(xw, sheet_name="Parámetros", index=False)
        pd.Series({k: str(v) for k, v in PARAMETROS_BASE.items()}, name="Valor").to_excel(xw, sheet_name="Parámetros", startrow=12)
        tabla_u3.to_excel(xw, sheet_name="Generador BBS", index=False)
        pd.DataFrame({"r_i": r_u3}).to_excel(xw, sheet_name="Generador BBS", startrow=9, index_label="i")
        t = tabla_replicas(res); t.to_excel(xw, sheet_name="Réplicas turno")
        pd.DataFrame({f"Réplica {x['replica']}": [h["hl"] for h in x["serieHora"]] for x in res}, index=pd.Index(range(1, 9), name="Hora")).to_excel(xw, sheet_name="Producción por hora")
        filas = []
        for col in t.columns:
            ic = intervalo(t[col]); filas.append([col, ic["r"], ic["media"], ic["S"], ic["t"], ic["hA"], ic["A"][0], ic["A"][1], ic["hB"], ic["B"][0], ic["B"][1]])
        pd.DataFrame(filas, columns=["Indicador", "r", "Media", "S", "t", "Semiancho A", "IC A inf.", "IC A sup.", "Semiancho B", "IC B inf.", "IC B sup."]).to_excel(xw, sheet_name="Intervalos", index=False)
        pd.DataFrame(serie).to_excel(xw, sheet_name="No terminal", index=False)
        pd.concat({ESCENARIOS[c]["nombre"]: tabla_replicas(r) for c, r in res_esc.items()}).to_excel(xw, sheet_name="Escenarios")
        tabla_dif.to_excel(xw, sheet_name="Diferencias con A", index=False)
        for ws in xw.book.worksheets:
            for colcells in ws.columns:
                ws.column_dimensions[colcells[0].column_letter].width = min(48, max(10, max(len(str(c.value or "")) for c in colcells) + 2))
    return ruta


def descargar(ruta):
    """En Colab descarga el archivo; fuera de Colab indica su nombre."""
    try:
        from google.colab import files
        files.download(ruta)
        print(f"Descargando {ruta} ...")
    except ImportError:
        print(f"Archivo guardado como: {ruta}")


descargar(exportar_excel(res_A, res_esc, serie))
''')

# ===========================================================================
md(r'''
## 11. Verificación del modelo y conclusiones

**Verificación (paso 5 de la U1).** El modelo se revisó así:

- **Conservación de cajas:** toda caja que sale de la línea entró antes.
- **Estados coherentes:** las máquinas antes de la llenadora se bloquean y las de después esperan cajas, como corresponde a un cuello de botella.
- **Estadística de las entradas:** la media y la desviación generadas coinciden con las teóricas (sección 4).
- **Equivalencia exacta con el 3D:** las mismas réplicas dan los mismos resultados en el navegador y en Python.

**Conclusiones**

1. **La variabilidad cambia el resultado.** Con promedios, la línea produciría 50 cajas/min durante 8 h, es decir, 24 000 cajas. La simulación muestra cerca de 18 000, porque las fallas, las reparaciones y el arranque en vacío tienen efecto. Un cálculo determinista sobrestima la capacidad.
2. **Los intervalos de confianza dicen cuánto confiar.** Con 15 réplicas la producción media del turno queda acotada con un semiancho de alrededor del 3 % de la media con la fórmula A. Tchebycheff, sin suponer normalidad, da el doble de ancho.
3. **La longitud de la réplica depende de la variabilidad.** La producción horaria varía mucho por las paradas, y por eso una estimación en estado estable necesita varias decenas de horas después del calentamiento.
4. **Los números aleatorios comunes permiten decidir con pocas réplicas.** El mantenimiento preventivo (B) y la llenadora más rápida (E) mejoran la producción de forma significativa, porque atacan el cuello de botella. Un montacargas más (C) reduce la espera de los camiones. Con demanda alta (D) la espera crece y el almacén baja.
5. **Limitaciones y siguiente paso.** Los parámetros son supuestos. Antes de usar el modelo para decidir hay que estimarlos con registros reales de la PEB, validar el modelo contra la producción histórica (paso 6 de la U1) y repetir el análisis.

**Fuentes:** presentaciones de las Unidades 1 a 6 de Optimización Empresarial III (Univalle); tareas del semestre aplicadas a la PEB (U1 Simulación de eventos discretos en PEB, U3 Validación estadística con BBS, U4 Variables aleatorias de la PEB); García Dunna, E., García Reyes, H. y Cárdenas Barrón, L. E. (2013). *Simulación y análisis de sistemas con ProModel* (2.ª ed.). Pearson. Elaboración propia con datos simulados.
''')

# ===========================================================================
reemplazos = {"__MODELO__": MODELO.strip("\n"), "__INTEGRANTES__": repr(INTEGRANTES), "__DOCENTE__": repr(DOCENTE),
              "__FECHA__": repr(FECHA), "__ARCHIVO_EXCEL__": repr(ARCHIVO_EXCEL)}
for c in celdas:
    for k, v in reemplazos.items():
        c.source = c.source.replace(k, v)

nb = nbf.v4.new_notebook(cells=celdas)
nb.metadata = {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
               "language_info": {"name": "python"}, "colab": {"provenance": [], "toc_visible": True}}
nbf.write(nb, CARPETA / f"{NOMBRE}.ipynb")
print(f"Notebook escrito en {CARPETA / f'{NOMBRE}.ipynb'}")

ejecutado = nbf.reads(nbf.writes(nb), as_version=4)
tmp = Path(tempfile.mkdtemp(prefix="nb_peb_final_"))
try:
    nbclient.NotebookClient(ejecutado, timeout=1800, kernel_name="python3",
                            resources={"metadata": {"path": str(tmp)}}).execute()
    errores = [o for c in ejecutado.cells for o in c.get("outputs", []) if o.get("output_type") == "error"]
    if errores:
        raise SystemExit(f"La ejecución produjo {len(errores)} error(es): {errores[0]['ename']}: {errores[0]['evalue']}")
    shutil.copy(tmp / ARCHIVO_EXCEL, CARPETA / ARCHIVO_EXCEL)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
nbf.write(ejecutado, CARPETA / f"{NOMBRE}_con_resultados.ipynb")
print(f"Copia con resultados escrita en {CARPETA / f'{NOMBRE}_con_resultados.ipynb'}")
print(f"Excel escrito en {CARPETA / ARCHIVO_EXCEL}")
