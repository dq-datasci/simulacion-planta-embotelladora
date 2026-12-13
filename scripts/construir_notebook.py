"""Construye el notebook de Colab de la Unidad 6 (simulación terminal de producción, PEB).

Uso:  uv run python scripts/construir_notebook.py
Escribe dos archivos: el notebook limpio (para ejecutar en Colab) y una copia
ya ejecutada, con todos los resultados visibles.
"""
import shutil
import tempfile
from pathlib import Path

import nbclient
import nbformat as nbf

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "simulacion_terminal_produccion_PEB.ipynb"
SALIDA_EJECUTADA = RAIZ / "simulacion_terminal_produccion_PEB_con_resultados.ipynb"

# ---------------- Datos de la portada (editar aquí) ----------------
INTEGRANTES = ["David Andres Quintela Saavedra"]
DOCENTE = "Ing. Eddy Vega Escobar"
FECHA = "30 de noviembre de 2026"

celdas = []


def md(texto):
    celdas.append(nbf.v4.new_markdown_cell(texto.strip("\n")))


def code(texto):
    celdas.append(nbf.v4.new_code_cell(texto.strip("\n")))


# ---------------------------------------------------------------------------
md(f'''
<div align="center">

**UNIVERSIDAD PRIVADA DEL VALLE**

Facultad de Ciencias Empresariales y Sociales

Ingeniería en Ciencia de Datos e Inteligencia de Negocios

<br>

# Simulación terminal de la producción diaria de cerveza en la Planta Embotelladora de Bebidas (PEB, caso ficticio)

### Unidad 6: Aplicación de Simulación · 6.2 Análisis de Resultados de Simulación

<br>

**Materia:** Optimización Empresarial III (OPE3S6)

**Docente:** {DOCENTE}

**{"Integrantes" if len(INTEGRANTES) > 1 else "Estudiante"}:** {"<br>".join(INTEGRANTES)}

**Fecha:** {FECHA}

</div>
''')

md(r'''
## Introducción

**Empresa:** Planta Embotelladora de Bebidas (PEB, caso ficticio) · **Área:** Producción (línea de envasado de botella retornable de 620 mL)

**Situación.** La cantidad de cerveza que envasa una línea en un día no es constante: cambian la velocidad efectiva de la llenadora, las microparadas, los cambios de formato, la disponibilidad de botellas retornables limpias y el rendimiento de cada turno. Por eso la producción diaria se modela como una **variable aleatoria**:

$$X = \text{hectolitros (hL) de cerveza envasados por la línea en un día}$$

**¿Por qué es una simulación terminal?** Cada réplica simula un periodo de operación con un inicio y un final naturales: arranca el día 1 y **termina al cerrar el día $n = 100$**. Como la salida de una simulación estocástica también es aleatoria, una sola corrida no basta: se ejecutan **$r = 10$ réplicas independientes**, cada una con su propia semilla, y con el resultado resumen de cada réplica (su producción media diaria $\bar{x}_j$) se construye un **intervalo de confianza** con las fórmulas de la Unidad 6.

**Contenido del cuaderno**

1. Librerías y parámetros
2. Modelo de la variable de producción
3. Motor de cálculo (funciones)
4. Tabla de las 10 réplicas
5. Gráfica de todas las réplicas
6. Tabla de promedios de las réplicas (media y desviación estándar)
7. Intervalo de confianza paso a paso (fórmulas A y B)
8. Gráficas con el intervalo de confianza
9. Comparaciones
10. Interfaz interactiva (distribución y parámetros)
11. Exportar a Excel
12. Conclusiones

> **Origen de los datos.** Los parámetros $\mu$ y $\sigma$ son **ilustrativos**: se derivan de una capacidad típica de una línea de envasado (sección 2) y no son mediciones de la PEB. Para describir la operación real, basta con reemplazarlos por los valores que se estimen con los registros de producción de la planta.

**Para ejecutarlo en Colab:** menú *Entorno de ejecución → Ejecutar todas*. Los parámetros de la sección 1 se pueden cambiar, y la **interfaz de la sección 10** permite elegir la distribución y los demás parámetros sin tocar el código.
''')

# ---------------------------------------------------------------------------
md(r'''
## 1. Librerías y parámetros de la simulación

Se fijan $n = 100$ días por réplica y $r = 10$ réplicas, con un nivel de confianza de 95 % ($\alpha = 0.05$), el mismo del Ejemplo 4.1 de la unidad.

**Semilla:** la réplica $j$ usa la semilla $\text{SEMILLA} + j - 1$. Así cada réplica es **independiente** de las demás (otra secuencia de números aleatorios), y cualquiera que ejecute el cuaderno obtiene exactamente los mismos resultados.
''')

code(r'''
import math
import os

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from scipy import stats, optimize, special
from IPython.display import display, Markdown
import ipywidgets as widgets

# ---------------- Parámetros de la simulación (se pueden modificar) ----------------
N_DIAS       = 100        # n: días de producción simulados en cada réplica
R_REPLICAS   = 10         # r: número de réplicas independientes
MU           = 2500.0     # μ: producción media diaria de la línea (hL/día)
SIGMA        = 150.0      # σ: desviación estándar de la producción diaria (hL/día)
DISTRIBUCION = "Normal"   # distribución de la producción diaria
CONFIANZA    = 0.95       # nivel de confianza 1 − α
SEMILLA      = 2026       # semilla base: la réplica j usa la semilla SEMILLA + j − 1
UNIDAD       = "hL/día"

# ---------------- Estilo de los gráficos ----------------
AZUL, NARANJA = "#257de0", "#f47230"
TINTA, TINTA_SUAVE, GRIS, GRILLA = "#191919", "#666666", "#a3a3a3", "#e8e8e8"
plt.rcParams.update({
    "figure.dpi": 110, "font.size": 10.5,
    "axes.titlesize": 12.5, "axes.titleweight": "bold", "axes.titlelocation": "left",
    "axes.edgecolor": GRIS, "axes.labelcolor": TINTA_SUAVE,
    "xtick.color": TINTA_SUAVE, "ytick.color": TINTA_SUAVE,
    "axes.spines.top": False, "axes.spines.right": False,
    "axes.grid": True, "grid.color": GRILLA, "grid.linewidth": 0.8,
    "legend.frameon": False, "legend.fontsize": 9.5,
})
pd.set_option("display.float_format", lambda v: f"{v:.2f}")
pd.set_option("display.max_rows", 1100)
print("Librerías cargadas correctamente.")
''')

# ---------------------------------------------------------------------------
md(r'''
## 2. Modelo de la variable de producción

**Supuesto del modelo:** la producción diaria sigue una distribución normal, $X \sim N(\mu = 2500,\ \sigma = 150)$ hL/día.

**¿Por qué normal?** La producción de un día es la **suma** de la producción de muchas horas y turnos, cada una afectada por muchas causas pequeñas e independientes (velocidad real de la llenadora, microparadas, rechazos del inspector de botellas, cambios de formato, temperatura y espuma). Por el **Teorema Central del Límite**, la suma de muchos efectos pequeños tiende a una distribución normal. Es el mismo razonamiento del ejemplo de producción diaria de cemento visto en clase.

**¿De dónde salen $\mu$ y $\sigma$?** (valores ilustrativos)

| Concepto | Valor |
|---|---|
| Formato | Botella retornable de 620 mL |
| Velocidad nominal de la llenadora | 24 000 botellas/h |
| Volumen por hora | $24\,000 \times 0.62\ \text{L} = 14\,880\ \text{L} = 148.8\ \text{hL/h}$ |
| Horas efectivas por día | ≈ 17 h (3 turnos de 8 h con una eficiencia ≈ 70 %) |
| Producción media diaria $\mu$ | $148.8 \times 17 \approx 2\,530 \Rightarrow$ **2 500 hL/día** |
| Desviación estándar $\sigma$ | **150 hL/día** (coeficiente de variación de 6 %) |

Con estos valores, la probabilidad de un valor negativo es nula en la práctica ($z = -2500/150 = -16.7$), así que la normal es un modelo adecuado.

**Otras distribuciones (para la interfaz).** La interfaz permite cambiar la distribución. Para que las comparaciones sean justas, **todas se ajustan para tener la misma media $\mu$ y la misma desviación $\sigma$**:

| Distribución | Parámetros calculados a partir de $\mu$ y $\sigma$ |
|---|---|
| Normal | $N(\mu, \sigma)$ |
| Uniforme | $a = \mu - \sqrt{3}\,\sigma,\quad b = \mu + \sqrt{3}\,\sigma$ |
| Triangular (simétrica) | $a = \mu - \sqrt{6}\,\sigma,\quad c = \mu,\quad b = \mu + \sqrt{6}\,\sigma$ |
| Lognormal | $s^2 = \ln\!\left(1 + \sigma^2/\mu^2\right),\quad m = \ln \mu - s^2/2$ |
| Gamma | $k = (\mu/\sigma)^2,\quad \theta = \sigma^2/\mu$ |
| Weibull | $k$ tal que $\dfrac{\Gamma(1+2/k)}{\Gamma(1+1/k)^2} - 1 = (\sigma/\mu)^2,\quad \lambda = \dfrac{\mu}{\Gamma(1+1/k)}$ |
| Exponencial (desplazada) | $X = (\mu - \sigma) + \text{Exp}(\beta = \sigma)$ |
''')

# ---------------------------------------------------------------------------
md(r'''
## 3. Motor de cálculo

Todas las secciones del cuaderno y la interfaz interactiva usan estas mismas funciones, así que los resultados siempre coinciden. La función principal, `correr_todo`, genera las réplicas, calcula la media y la desviación de cada una, el intervalo de confianza con las fórmulas A y B y las comparaciones.
''')

code(r'''
DISTRIBUCIONES = ["Normal", "Uniforme", "Triangular", "Lognormal", "Gamma", "Weibull", "Exponencial"]
COL_MEDIA, COL_DESV = "Media (x̄ⱼ)", "Desv. estándar (Sⱼ)"


# ============================ Generación ============================
def _forma_weibull(cv):
    """Parámetro de forma k de una Weibull cuyo coeficiente de variación es cv."""
    f = lambda k: special.gamma(1 + 2 / k) / special.gamma(1 + 1 / k) ** 2 - 1 - cv ** 2
    return optimize.brentq(f, 0.1, 500)


def definir_distribucion(dist, mu, sigma):
    """Devuelve (modelo en LaTeX, generador) de una distribución con media mu y desviación sigma."""
    if sigma <= 0:
        raise ValueError("σ debe ser mayor que 0.")
    if dist in ("Lognormal", "Gamma", "Weibull") and mu <= 0:
        raise ValueError(f"La distribución {dist} requiere μ > 0.")
    if dist == "Normal":
        return (rf"X \sim N(\mu = {mu:.2f},\ \sigma = {sigma:.2f})",
                lambda rng, n: rng.normal(mu, sigma, n))
    if dist == "Uniforme":
        a, b = mu - math.sqrt(3) * sigma, mu + math.sqrt(3) * sigma
        return (rf"X \sim U(a = {a:.2f},\ b = {b:.2f})",
                lambda rng, n: rng.uniform(a, b, n))
    if dist == "Triangular":
        a, b = mu - math.sqrt(6) * sigma, mu + math.sqrt(6) * sigma
        return (rf"X \sim \text{{Triangular}}(a = {a:.2f},\ c = {mu:.2f},\ b = {b:.2f})",
                lambda rng, n: rng.triangular(a, mu, b, n))
    if dist == "Lognormal":
        s2 = math.log(1 + (sigma / mu) ** 2)
        m, s = math.log(mu) - s2 / 2, math.sqrt(s2)
        return (rf"\ln X \sim N(m = {m:.4f},\ s = {s:.4f})",
                lambda rng, n: rng.lognormal(m, s, n))
    if dist == "Gamma":
        k, th = (mu / sigma) ** 2, sigma ** 2 / mu
        return (rf"X \sim \text{{Gamma}}(k = {k:.2f},\ \theta = {th:.4f})",
                lambda rng, n: rng.gamma(k, th, n))
    if dist == "Weibull":
        k = _forma_weibull(sigma / mu)
        lam = mu / special.gamma(1 + 1 / k)
        return (rf"X \sim \text{{Weibull}}(k = {k:.3f},\ \lambda = {lam:.2f})",
                lambda rng, n: lam * rng.weibull(k, n))
    if dist == "Exponencial":
        loc = mu - sigma
        return (rf"X = {loc:.2f} + \text{{Exp}}(\beta = {sigma:.2f})",
                lambda rng, n: loc + rng.exponential(sigma, n))
    raise ValueError(f"Distribución desconocida: {dist}")


def simular(dist, mu, sigma, n, r, semilla):
    """Tabla de n días × r réplicas. La réplica j usa la semilla semilla + j − 1."""
    modelo, generar = definir_distribucion(dist, mu, sigma)
    columnas = {}
    for j in range(1, r + 1):
        rng = np.random.default_rng(semilla + j - 1)
        columnas[f"Réplica {j}"] = np.round(generar(rng, n), 2)
    tabla = pd.DataFrame(columnas, index=pd.RangeIndex(1, n + 1, name="Día"))
    return tabla, modelo


# ============================ Cálculos ============================
def resumir_replicas(tabla, semilla):
    """Tabla de promedios: media, desviación estándar, CV, mínimo y máximo de cada réplica."""
    filas = []
    for j, col in enumerate(tabla.columns, start=1):
        x = tabla[col]
        filas.append({"Réplica": j, "Semilla": semilla + j - 1,
                      COL_MEDIA: x.mean(), COL_DESV: x.std(ddof=1),
                      "CV (%)": 100 * x.std(ddof=1) / x.mean(),
                      "Mínimo": x.min(), "Máximo": x.max()})
    return pd.DataFrame(filas).set_index("Réplica")


def intervalo_confianza(medias, confianza):
    """Fórmulas A (t de Student) y B (caso general / conservador) de la Unidad 6."""
    medias = np.asarray(medias, dtype=float)
    r, alpha = len(medias), round(1 - confianza, 6)
    xbar, S = medias.mean(), medias.std(ddof=1)
    t = stats.t.ppf(1 - alpha / 2, r - 1)
    eA = t * S / math.sqrt(r)
    eB = S / math.sqrt(r * alpha)
    return {"r": r, "alpha": alpha, "confianza": confianza, "xbar": xbar, "S": S, "t": t,
            "suma": medias.sum(), "sc": ((medias - xbar) ** 2).sum(),
            "eA": eA, "LI_A": xbar - eA, "LS_A": xbar + eA,
            "eB": eB, "LI_B": xbar - eB, "LS_B": xbar + eB}


def formula_que_corresponde(dist):
    """Según la Unidad 6: fórmula A si la variable es normal; fórmula B en cualquier otro caso."""
    return "A" if dist == "Normal" else "B"


def ic_individuales(tabla, confianza):
    """IC de cada réplica con sus propios n datos (t de Student con n − 1 grados de libertad)."""
    n, alpha = len(tabla), round(1 - confianza, 6)
    t = stats.t.ppf(1 - alpha / 2, n - 1)
    m, s = tabla.mean().to_numpy(), tabla.std(ddof=1).to_numpy()
    e = t * s / math.sqrt(n)
    df = pd.DataFrame({COL_MEDIA: m, COL_DESV: s, "Margen t·Sⱼ/√n": e,
                       "Límite inferior": m - e, "Límite superior": m + e},
                      index=pd.RangeIndex(1, tabla.shape[1] + 1, name="Réplica"))
    return df, t


def _si_no(cond):
    return "Sí" if cond else "No"


def comparaciones(tabla, resumen, ic, ind, mu, sigma, dist):
    """Tablas para comparar fórmulas, variabilidad y réplicas."""
    medias = resumen[COL_MEDIA].to_numpy()
    r, n = len(medias), len(tabla)
    dentro = lambda li, ls: int(((medias >= li) & (medias <= ls)).sum())
    ab = pd.DataFrame({
        "Margen de error": [ic["eA"], ic["eB"]],
        "Límite inferior": [ic["LI_A"], ic["LI_B"]],
        "Límite superior": [ic["LS_A"], ic["LS_B"]],
        "Amplitud": [2 * ic["eA"], 2 * ic["eB"]],
        "¿Contiene μ teórica?": [_si_no(ic["LI_A"] <= mu <= ic["LS_A"]), _si_no(ic["LI_B"] <= mu <= ic["LS_B"])],
        "Medias de réplicas dentro": [f"{dentro(ic['LI_A'], ic['LS_A'])} de {r}", f"{dentro(ic['LI_B'], ic['LS_B'])} de {r}"],
    }, index=pd.Index(["A · t de Student (Normal)", "B · conservadora (otra distribución)"], name="Fórmula"))
    variabilidad = pd.DataFrame({"Valor (hL/día)": [
        sigma, resumen[COL_DESV].mean(), sigma / math.sqrt(n), ic["S"]]},
        index=pd.Index(["σ teórica de la producción diaria",
                        "Promedio de las Sⱼ (variabilidad DENTRO de cada réplica)",
                        "σ/√n: desviación teórica de una media de n días",
                        "S de las medias (variabilidad ENTRE réplicas)"], name="Medida"))
    contienen = int(((ind["Límite inferior"] <= mu) & (ind["Límite superior"] >= mu)).sum())
    shapiro = stats.shapiro(medias) if r >= 3 else None
    return {"ab": ab, "variabilidad": variabilidad, "ind_contienen": contienen, "shapiro": shapiro}


def comparar_distribuciones(mu, sigma, n, r, semilla, confianza):
    """Misma μ, σ, n, r y semillas (números aleatorios comunes) para cada distribución."""
    filas = []
    for d in DISTRIBUCIONES:
        tabla, _ = simular(d, mu, sigma, n, r, semilla)
        datos = tabla.to_numpy().ravel()
        ic = intervalo_confianza(tabla.mean().to_numpy(), confianza)
        f = formula_que_corresponde(d)
        li, ls = ic[f"LI_{f}"], ic[f"LS_{f}"]
        filas.append({"Distribución": d,
                      "Asimetría (datos diarios)": stats.skew(datos),
                      "Mínimo diario": datos.min(), "Máximo diario": datos.max(),
                      "x̄ (media de medias)": ic["xbar"], "S de las medias": ic["S"],
                      "Amplitud IC A": 2 * ic["eA"], "Amplitud IC B": 2 * ic["eB"],
                      "Fórmula que corresponde": f,
                      "IC que corresponde": f"[{li:.2f}; {ls:.2f}]",
                      "¿Contiene μ?": _si_no(li <= mu <= ls)})
    return pd.DataFrame(filas).set_index("Distribución")


def correr_todo(dist=DISTRIBUCION, mu=MU, sigma=SIGMA, n=N_DIAS, r=R_REPLICAS,
                confianza=CONFIANZA, semilla=SEMILLA):
    """Ejecuta la simulación completa y devuelve todos los resultados en un diccionario."""
    if n < 2 or r < 2:
        raise ValueError("n y r deben ser al menos 2.")
    tabla, modelo = simular(dist, mu, sigma, n, r, semilla)
    resumen = resumir_replicas(tabla, semilla)
    ic = intervalo_confianza(resumen[COL_MEDIA], confianza)
    ind, t_ind = ic_individuales(tabla, confianza)
    comp = comparaciones(tabla, resumen, ic, ind, mu, sigma, dist)
    param = {"dist": dist, "mu": mu, "sigma": sigma, "n": n, "r": r,
             "confianza": confianza, "semilla": semilla}
    return {"param": param, "modelo": modelo, "tabla": tabla, "resumen": resumen,
            "ic": ic, "ind": ind, "t_ind": t_ind, "comp": comp}


# ============================ Pasos en LaTeX ============================
def _f(v, d=2):
    return f"{v:.{d}f}"


def _suma_txt(valores):
    v = [_f(x) for x in valores]
    return " + ".join(v) if len(v) <= 4 else " + ".join(v[:3]) + r" + \cdots + " + v[-1]


def pasos_replica_latex(tabla, j=1):
    """Cálculo de la media y la desviación estándar de la réplica j, con números."""
    x = tabla.iloc[:, j - 1]
    n, m, s = len(x), x.mean(), x.std(ddof=1)
    sc = ((x - m) ** 2).sum()
    u = rf"\ \text{{{UNIDAD}}}"
    return "\n".join([
        f"**Ejemplo con la réplica {j}** ($n = {n}$ días). Lo mismo se hace con cada réplica:",
        "",
        rf"$$\bar{{x}}_{{{j}}} = \frac{{1}}{{n}}\sum_{{i=1}}^{{n}} x_{{i,{j}}} = \frac{{{_suma_txt(x)}}}{{{n}}} = \frac{{{_f(x.sum())}}}{{{n}}} = {_f(m)}{u}$$",
        "",
        rf"$$S_{{{j}}} = \sqrt{{\frac{{\sum_{{i=1}}^{{n}} \left(x_{{i,{j}}} - \bar{{x}}_{{{j}}}\right)^2}}{{n-1}}}} = \sqrt{{\frac{{{_f(sc)}}}{{{n - 1}}}}} = {_f(s)}{u}$$",
    ])


def pasos_ic_latex(res):
    """Desarrollo del intervalo de confianza (fórmulas A y B), con los números sustituidos."""
    ic, dist = res["ic"], res["param"]["dist"]
    medias = res["resumen"][COL_MEDIA].to_numpy()
    r, a, conf = ic["r"], ic["alpha"], ic["confianza"]
    u = rf"\ \text{{{UNIDAD}}}"
    xb, S, t = _f(ic["xbar"]), _f(ic["S"], 4), f"{ic['t']:.4f}"
    tsub = rf"t_{{\alpha/2,\,r-1}}"
    rec = formula_que_corresponde(dist)
    L = [
        "#### Paso 1 · Media de las medias de las réplicas", "",
        rf"$$\bar{{x}} = \frac{{1}}{{r}}\sum_{{j=1}}^{{r}} \bar{{x}}_j = \frac{{{_suma_txt(medias)}}}{{{r}}} = \frac{{{_f(ic['suma'])}}}{{{r}}} = {xb}{u}$$", "",
        "#### Paso 2 · Desviación estándar de las medias", "",
        rf"$$S = \sqrt{{\frac{{\sum_{{j=1}}^{{r}} \left(\bar{{x}}_j - \bar{{x}}\right)^2}}{{r-1}}}} = \sqrt{{\frac{{{_f(ic['sc'], 4)}}}{{{r - 1}}}}} = {S}{u}$$", "",
        "#### Paso 3 · Nivel de significancia y valor crítico de t", "",
        rf"$$\alpha = 1 - {conf:g} = {a:g} \qquad \frac{{\alpha}}{{2}} = {a / 2:g} \qquad \text{{grados de libertad}} = r - 1 = {r - 1}$$", "",
        rf"$${tsub} = t_{{{a / 2:g},\,{r - 1}}} = {t}$$", "",
        "(valor de la tabla t de Student; en Python, `stats.t.ppf(1 - α/2, r - 1)`)", "",
        "#### Paso 4 · Fórmula A: la variable sigue una distribución normal", "",
        rf"$$IC = \left[\bar{{x}} - {tsub}\cdot\frac{{S}}{{\sqrt{{r}}}};\ \ \bar{{x}} + {tsub}\cdot\frac{{S}}{{\sqrt{{r}}}}\right]$$", "",
        rf"$$IC = \left[{xb} - {t}\cdot\frac{{{S}}}{{\sqrt{{{r}}}}};\ \ {xb} + {t}\cdot\frac{{{S}}}{{\sqrt{{{r}}}}}\right] = \left[{xb} - {_f(ic['eA'])};\ \ {xb} + {_f(ic['eA'])}\right]$$", "",
        rf"$$\boxed{{IC_A = \left[{_f(ic['LI_A'])};\ \ {_f(ic['LS_A'])}\right]{u}}}$$", "",
        "#### Paso 5 · Fórmula B: la variable sigue otra distribución (caso general, conservador)", "",
        rf"$$IC = \left[\bar{{x}} - \frac{{S}}{{\sqrt{{r\cdot\alpha}}}};\ \ \bar{{x}} + \frac{{S}}{{\sqrt{{r\cdot\alpha}}}}\right]$$", "",
        rf"$$IC = \left[{xb} - \frac{{{S}}}{{\sqrt{{{r}\cdot{a:g}}}}};\ \ {xb} + \frac{{{S}}}{{\sqrt{{{r}\cdot{a:g}}}}}\right] = \left[{xb} - {_f(ic['eB'])};\ \ {xb} + {_f(ic['eB'])}\right]$$", "",
        rf"$$\boxed{{IC_B = \left[{_f(ic['LI_B'])};\ \ {_f(ic['LS_B'])}\right]{u}}}$$", "",
        "#### Paso 6 · ¿Qué fórmula corresponde?", "",
        (f"La producción diaria se simuló con una distribución **{dist}**, por lo que según la Unidad 6 corresponde la "
         f"**fórmula {rec}**" + (" (t de Student)." if rec == "A" else " (caso general / conservador).")
         + " La otra se calcula solo para compararlas."),
    ]
    return "\n".join(L)


def interpretar(res):
    """Lectura de los resultados en términos de la operación de la PEB."""
    ic, p, tabla = res["ic"], res["param"], res["tabla"]
    rec = formula_que_corresponde(p["dist"])
    li, ls = ic[f"LI_{rec}"], ic[f"LS_{rec}"]
    n, conf = p["n"], round(100 * p["confianza"])
    p025, p975 = np.percentile(tabla.to_numpy(), [2.5, 97.5])
    return (
        f"**Interpretación para la PEB.** Con un nivel de confianza del {conf} %, la **producción media diaria** de la línea "
        f"de envasado está entre **{li:.2f} y {ls:.2f} {UNIDAD}** (fórmula {rec}). Para un periodo de {n} días, eso equivale "
        f"a planificar entre **{n * li:.0f} y {n * ls:.0f} hL** envasados en total.\n\n"
        f"Ese intervalo describe el **promedio**, no un día cualquiera: en los días simulados, el 95 % de los días estuvo "
        f"entre **{p025:.2f} y {p975:.2f} {UNIDAD}**. Para programar la producción diaria (turnos, insumos, botellas "
        f"retornables) hay que considerar esa variación diaria, y para metas de periodo, el intervalo de la media."
    )


def texto_comparaciones(res):
    ic, p, comp, ind = res["ic"], res["param"], res["comp"], res["ind"]
    r, n, mu, sigma = p["r"], p["n"], p["mu"], p["sigma"]
    razon = ic["eB"] / ic["eA"]
    rec = formula_que_corresponde(p["dist"])
    L = [
        f"- **Fórmula A frente a fórmula B.** El intervalo B es **{razon:.2f} veces más ancho** que el A "
        f"(amplitud {2 * ic['eB']:.2f} frente a {2 * ic['eA']:.2f} {UNIDAD}). Es lo que anticipa la Unidad 6: suponer "
        f"normalidad, cuando se cumple, da una estimación más exacta; el caso general exige un rango más amplio por seguridad.",
        f"- **Dentro frente a entre réplicas.** Dentro de cada réplica los días varían con una desviación promedio de "
        f"{res['resumen'][COL_DESV].mean():.2f} {UNIDAD} (cerca de σ = {sigma:.2f}). Las medias de las réplicas varían mucho "
        f"menos: S = {ic['S']:.2f}, del mismo orden que σ/√n = {sigma / math.sqrt(n):.2f} (con solo r = {r} medias, S también "
        f"varía bastante de una simulación a otra). Promediar {n} días cancela buena parte del azar; por eso el IC de la media es angosto.",
        f"- **¿Por qué no todas las medias de las réplicas caen dentro del IC?** El IC estima dónde está la media verdadera μ, "
        f"no dónde caerá cada réplica. Su ancho depende de S/√r, mientras que cada $\\bar{{x}}_j$ varía con S. Por eso solo "
        f"{comp['ab'].iloc[0, -1]} medias quedan dentro del IC A y {comp['ab'].iloc[1, -1]} dentro del IC B, más amplio.",
        f"- **IC individual de cada réplica** (con sus {n} días, t = {res['t_ind']:.4f}): **{comp['ind_contienen']} de {r}** "
        f"contienen la μ teórica ({mu:.2f}). Con {round(100 * p['confianza'])} % de confianza se espera que alrededor de "
        f"{p['confianza'] * r:.1f} de {r} la contengan.",
        f"- **μ teórica en el IC global.** El IC que corresponde (fórmula {rec}) "
        + ("**sí** contiene" if ic[f"LI_{rec}"] <= mu <= ic[f"LS_{rec}"] else "**no** contiene")
        + f" la media verdadera μ = {mu:.2f} {UNIDAD}.",
    ]
    if comp["shapiro"] is not None:
        pv = comp["shapiro"].pvalue
        L.append(
            f"- **Normalidad de las {r} medias** (prueba de Shapiro-Wilk): p-valor = {pv:.4f}. "
            + ("Como p > 0.05, no se rechaza la normalidad de las medias, lo que respalda usar la t de Student (fórmula A)."
               if pv > 0.05 else "Como p ≤ 0.05, se rechaza la normalidad de las medias; conviene la fórmula B."))
    return "\n".join(L)


# ============================ Gráficas ============================
def grafica_replicas(res):
    """Gráfica lineal de las r réplicas (una por panel, mismo eje vertical para compararlas)."""
    tabla, mu = res["tabla"], res["param"]["mu"]
    r = tabla.shape[1]
    ncol = min(5, r)
    nfil = math.ceil(r / ncol)
    fig, axes = plt.subplots(nfil, ncol, figsize=(3.1 * ncol, 2.35 * nfil + 1.1),
                             sharex=True, sharey=True, squeeze=False)
    dias = tabla.index.to_numpy()
    for k, ax in enumerate(axes.flat):
        if k >= r:
            ax.set_visible(False)
            continue
        y = tabla.iloc[:, k]
        ax.plot(dias, y, color=AZUL, lw=1.2)
        ax.axhline(mu, color=TINTA_SUAVE, lw=1, ls="--")
        ax.axhline(y.mean(), color=NARANJA, lw=1.6)
        ax.set_title(f"Réplica {k + 1} · x̄ = {y.mean():.1f}", fontsize=9.5, fontweight="normal", color=TINTA)
    fig.suptitle(f"Producción diaria simulada: {r} réplicas de {len(tabla)} días ({res['param']['dist']})",
                 x=0.01, ha="left", fontsize=12.5, fontweight="bold", color=TINTA)
    fig.legend(handles=[Line2D([], [], color=AZUL, lw=1.6, label="Producción diaria"),
                        Line2D([], [], color=NARANJA, lw=1.6, label="Media de la réplica (x̄ⱼ)"),
                        Line2D([], [], color=TINTA_SUAVE, lw=1, ls="--", label=f"μ teórica = {mu:.0f}")],
               loc="upper left", bbox_to_anchor=(0.01, 1 - 0.55 / fig.get_figheight()), ncol=3)
    fig.supxlabel("Día", fontsize=10, color=TINTA_SUAVE)
    fig.supylabel(f"Producción ({UNIDAD})", fontsize=10, color=TINTA_SUAVE)
    fig.tight_layout(rect=[0, 0, 1, 1 - 0.72 / fig.get_figheight()])
    plt.show()


def _leyenda_ic(ic, mu, extra=()):
    return list(extra) + [
        Patch(facecolor=AZUL, alpha=0.18, edgecolor=AZUL, label=f"IC fórmula A: [{ic['LI_A']:.2f}; {ic['LS_A']:.2f}]"),
        Line2D([], [], color=NARANJA, lw=1.6, ls="--", label=f"IC fórmula B: [{ic['LI_B']:.2f}; {ic['LS_B']:.2f}]"),
        Line2D([], [], color=TINTA, lw=1.4, label=f"x̄ (media de medias) = {ic['xbar']:.2f}"),
        Line2D([], [], color=TINTA_SUAVE, lw=1.2, ls=":", label=f"μ teórica = {mu:.2f}"),
    ]


def _dibujar_ic(ax, ic, mu, horizontal=True):
    span, linea = (ax.axhspan, ax.axhline) if horizontal else (ax.axvspan, ax.axvline)
    span(ic["LI_A"], ic["LS_A"], color=AZUL, alpha=0.18, lw=0)
    for v in (ic["LI_A"], ic["LS_A"]):
        linea(v, color=AZUL, lw=1.2)
    for v in (ic["LI_B"], ic["LS_B"]):
        linea(v, color=NARANJA, lw=1.6, ls="--")
    linea(ic["xbar"], color=TINTA, lw=1.4)
    linea(mu, color=TINTA_SUAVE, lw=1.2, ls=":")


def grafica_medias_ic(res):
    """Media de cada réplica frente a los intervalos de confianza A y B."""
    resumen, ic, mu = res["resumen"], res["ic"], res["param"]["mu"]
    j = resumen.index.to_numpy()
    m = resumen[COL_MEDIA].to_numpy()
    fig, ax = plt.subplots(figsize=(10, 4.8))
    _dibujar_ic(ax, ic, mu)
    ax.scatter(j, m, s=70, color=AZUL, edgecolor="white", linewidth=2, zorder=4)
    ax.set_xticks(j)
    ax.set_xlabel("Réplica")
    ax.set_ylabel(f"Producción media diaria ({UNIDAD})")
    ax.set_title(f"Media de cada réplica e intervalo de confianza al {round(100 * ic['confianza'])} %")
    lo = min(m.min(), ic["LI_B"], mu)
    hi = max(m.max(), ic["LS_B"], mu)
    pad = 0.12 * (hi - lo)
    ax.set_ylim(lo - pad, hi + 2.2 * pad)
    ax.legend(handles=_leyenda_ic(ic, mu, [Line2D([], [], marker="o", ls="", color=AZUL, markersize=8,
                                                  label="Media de la réplica (x̄ⱼ)")]),
              loc="upper left", ncol=3)
    fig.tight_layout()
    plt.show()


def grafica_acumulada_ic(res):
    """Promedio acumulado de cada réplica, día a día, con los extremos del intervalo de confianza."""
    tabla, ic, mu = res["tabla"], res["ic"], res["param"]["mu"]
    n = len(tabla)
    dias = tabla.index.to_numpy()
    acum = tabla.cumsum().div(dias, axis=0)
    fig, ax = plt.subplots(figsize=(10, 4.8))
    _dibujar_ic(ax, ic, mu)
    for col in acum:
        ax.plot(dias, acum[col], color=GRIS, lw=1.1, zorder=2)
    desde = min(9, n - 1)
    mitad = max(3 * ic["eB"], (acum.iloc[desde:] - ic["xbar"]).abs().to_numpy().max() * 1.05)
    ax.set_ylim(ic["xbar"] - mitad, ic["xbar"] + 1.9 * mitad)
    ax.set_xlim(1, n)
    ax.set_xlabel(f"Día   (eje vertical ampliado: los primeros {desde} días quedan fuera del rango)")
    ax.set_ylabel(f"Promedio acumulado ({UNIDAD})")
    ax.set_title("Convergencia del promedio acumulado de las réplicas hacia el intervalo de confianza")
    ax.legend(handles=_leyenda_ic(ic, mu, [Line2D([], [], color=GRIS, lw=1.4,
                                                  label="Promedio acumulado de una réplica")]),
              loc="upper right", ncol=2)
    fig.tight_layout()
    plt.show()


def grafica_ic_individuales(res):
    """IC de cada réplica (con sus n días) frente a μ y al IC global de la fórmula A."""
    ind, ic, mu = res["ind"], res["ic"], res["param"]["mu"]
    r = len(ind)
    fig, ax = plt.subplots(figsize=(10, 0.42 * r + 1.9))
    ax.axvspan(ic["LI_A"], ic["LS_A"], color=AZUL, alpha=0.18, lw=0)
    ax.axvline(mu, color=TINTA_SUAVE, lw=1.2, ls=":")
    y = ind.index.to_numpy()
    ax.hlines(y, ind["Límite inferior"], ind["Límite superior"], color=TINTA_SUAVE, lw=2.2)
    ax.scatter(ind[COL_MEDIA], y, s=60, color=TINTA, edgecolor="white", linewidth=2, zorder=3)
    ax.set_yticks(y, [f"Réplica {k}" for k in y])
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel(f"Producción media diaria ({UNIDAD})")
    ax.set_title(f"IC individual de cada réplica ({len(res['tabla'])} días, t de Student) frente al IC global")
    ax.legend(handles=[Line2D([], [], color=TINTA_SUAVE, lw=2.2, marker="o", markerfacecolor=TINTA,
                              label="IC de la réplica"),
                       Patch(facecolor=AZUL, alpha=0.18, label=f"IC global fórmula A: [{ic['LI_A']:.2f}; {ic['LS_A']:.2f}]"),
                       Line2D([], [], color=TINTA_SUAVE, lw=1.2, ls=":", label=f"μ teórica = {mu:.2f}")],
              loc="upper center", bbox_to_anchor=(0.5, -0.13), ncol=3)
    fig.tight_layout()
    plt.show()


# ============================ Exportar a Excel ============================
def exportar_excel(res, ruta=None):
    """Excel con parámetros, réplicas, promedios, cálculo del IC (con fórmulas de Excel) y comparaciones."""
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    p, tabla, resumen, ic, ind, comp = (res[k] for k in ("param", "tabla", "resumen", "ic", "ind", "comp"))
    n, r = p["n"], p["r"]
    ruta = ruta or f"simulacion_produccion_PEB_{p['dist']}_n{n}_r{r}.xlsx"
    rec = formula_que_corresponde(p["dist"])
    parametros = pd.DataFrame({"Parámetro": [
        "Empresa", "Área", "Variable", "Distribución", "Modelo", "μ (hL/día)", "σ (hL/día)",
        "n (días por réplica)", "r (réplicas)", "Nivel de confianza (1 − α)", "Semilla base", "Fórmula que corresponde"],
        "Valor": ["Planta Embotelladora de Bebidas (PEB, caso ficticio)", "Producción · línea de envasado 620 mL",
                  "X = hL de cerveza envasados por día", p["dist"], res["modelo"], p["mu"], p["sigma"],
                  n, r, p["confianza"], p["semilla"], rec]})

    with pd.ExcelWriter(ruta, engine="openpyxl") as xw:
        parametros.to_excel(xw, sheet_name="Parámetros", index=False)
        tabla.to_excel(xw, sheet_name="Réplicas")
        resumen.to_excel(xw, sheet_name="Promedios")
        comp["ab"].to_excel(xw, sheet_name="Comparaciones")
        ind.to_excel(xw, sheet_name="Comparaciones", startrow=5)
        wb = xw.book

        # Promedios: verificación con fórmulas de Excel sobre la hoja Réplicas
        ws = wb["Promedios"]
        ws["I1"], ws["J1"] = "Media (fórmula Excel)", "Desv. (fórmula Excel)"
        for j in range(1, r + 1):
            col = get_column_letter(j + 1)
            ws[f"I{j + 1}"] = f"=AVERAGE('Réplicas'!{col}2:{col}{n + 1})"
            ws[f"J{j + 1}"] = f"=_xlfn.STDEV.S('Réplicas'!{col}2:{col}{n + 1})"

        # Intervalo de confianza: valores de Python + fórmulas de Excel que los recalculan
        ws = wb.create_sheet("Intervalo de confianza", 3)
        rango = f"Promedios!C2:C{r + 1}"
        filas = [
            ("Número de réplicas", "r", r, f"=COUNT({rango})"),
            ("Nivel de significancia", "α", ic["alpha"], ic["alpha"]),
            ("Nivel de confianza", "1 − α", ic["confianza"], "=1-D3"),
            ("Media de las medias", "x̄", ic["xbar"], f"=AVERAGE({rango})"),
            ("Desviación estándar de las medias", "S", ic["S"], f"=_xlfn.STDEV.S({rango})"),
            ("Valor crítico t de Student", "t(α/2, r−1)", ic["t"], "=_xlfn.T.INV.2T(D3,D2-1)"),
            ("Fórmula A · margen de error", "t·S/√r", ic["eA"], "=D7*D6/SQRT(D2)"),
            ("Fórmula A · límite inferior", "LI A", ic["LI_A"], "=D5-D8"),
            ("Fórmula A · límite superior", "LS A", ic["LS_A"], "=D5+D8"),
            ("Fórmula B · margen de error", "S/√(r·α)", ic["eB"], "=D6/SQRT(D2*D3)"),
            ("Fórmula B · límite inferior", "LI B", ic["LI_B"], "=D5-D11"),
            ("Fórmula B · límite superior", "LS B", ic["LS_B"], "=D5+D11"),
            ("Amplitud del IC A", "LS A − LI A", 2 * ic["eA"], "=D10-D9"),
            ("Amplitud del IC B", "LS B − LI B", 2 * ic["eB"], "=D13-D12"),
            ("Fórmula que corresponde", "", rec, rec),
        ]
        ws.append(["Concepto", "Símbolo", "Valor (Python)", "Recalculado en Excel"])
        for fila in filas:
            ws.append(list(fila))

        # Formato de todas las hojas
        relleno = PatternFill("solid", fgColor="257DE0")
        for hoja in wb.worksheets:
            for celda in hoja[1]:
                if celda.value is not None:
                    celda.font = Font(bold=True, color="FFFFFF")
                    celda.fill = relleno
                    celda.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            for fila in hoja.iter_rows(min_row=2):
                for celda in fila:
                    if isinstance(celda.value, float) or (isinstance(celda.value, str) and celda.value.startswith("=")):
                        celda.number_format = "0.0000" if hoja.title == "Intervalo de confianza" else "0.00"
            for k, columna in enumerate(hoja.columns, start=1):
                largo = max(len(str(c.value)) if c.value is not None and not str(c.value).startswith("=") else 10
                            for c in columna)
                hoja.column_dimensions[get_column_letter(k)].width = min(max(11, largo + 2), 48)
            hoja.freeze_panes = "B2" if hoja.title in ("Réplicas", "Promedios") else None
        for celda in wb["Comparaciones"][6]:
            if celda.value is not None:
                celda.font = Font(bold=True, color="FFFFFF")
                celda.fill = relleno
    return ruta


def descargar(ruta):
    """En Colab descarga el archivo; fuera de Colab indica dónde se guardó."""
    try:
        from google.colab import files
        files.download(ruta)
        print(f"Descargando {ruta} ...")
    except ImportError:
        print(f"Archivo guardado como: {ruta}")


print("Motor de cálculo listo.")
''')

# ---------------------------------------------------------------------------
md(r'''
## 4. Generación de las réplicas: tabla de las 10 réplicas

$X$ es una variable aleatoria **continua** (los hectolitros pueden tomar cualquier valor dentro de un intervalo). En cada réplica se generan $n = 100$ valores, uno por día, con `rng.normal(...)` y se redondean a 2 decimales.

Cada **columna** es una réplica (un periodo independiente de 100 días) y cada **fila** es un día de producción.
''')

code(r'''
res = correr_todo(DISTRIBUCION, MU, SIGMA, N_DIAS, R_REPLICAS, CONFIANZA, SEMILLA)
display(Markdown(f"**Modelo simulado:** $${res['modelo']}$$ "
                 f"Se generaron {N_DIAS} días × {R_REPLICAS} réplicas = {N_DIAS * R_REPLICAS} valores."))
display(res["tabla"])
''')

# ---------------------------------------------------------------------------
md(r'''
## 5. Gráfica de todas las réplicas

Cada panel muestra la producción de los 100 días de una réplica (gráfica lineal). Todos los paneles comparten el mismo eje vertical, así se comparan directamente. La línea naranja es la media de la réplica y la línea discontinua es la media teórica $\mu$.
''')

code(r'''
grafica_replicas(res)
''')

md(r'''
Como el modelo no incluye tendencia ni estacionalidad, la producción de cada día fluctúa alrededor de $\mu$ sin un patrón. Cada réplica tiene una media $\bar{x}_j$ distinta: **es la razón por la que una sola réplica no basta** y hay que construir un intervalo de confianza con varias.
''')

# ---------------------------------------------------------------------------
md(r'''
## 6. Tabla de promedios de las réplicas

De cada réplica $j$ se calcula su **media** (el resultado resumen de la réplica) y su **desviación estándar muestral**:

$$\bar{x}_j = \frac{1}{n}\sum_{i=1}^{n} x_{i,j} \qquad\qquad S_j = \sqrt{\frac{\sum_{i=1}^{n}\left(x_{i,j} - \bar{x}_j\right)^2}{n-1}}$$
''')

code(r'''
display(res["resumen"])
display(Markdown(pasos_replica_latex(res["tabla"], j=1)))
''')

# ---------------------------------------------------------------------------
md(r'''
## 7. Intervalo de confianza paso a paso

Los $r$ valores $\bar{x}_1, \dots, \bar{x}_r$ de la tabla anterior son los **resultados de las réplicas**. Con ellos se calcula el intervalo de confianza para la media, con nivel de confianza $1-\alpha$, usando las dos fórmulas de la Unidad 6:

**A. Si la variable aleatoria sigue una distribución normal** (t de Student):

$$IC = \left[\bar{x} - t_{\alpha/2,\,r-1}\cdot\frac{S}{\sqrt{r}};\ \ \bar{x} + t_{\alpha/2,\,r-1}\cdot\frac{S}{\sqrt{r}}\right]$$

**B. Si la variable aleatoria sigue otro tipo de distribución** (caso general / conservador):

$$IC = \left[\bar{x} - \frac{S}{\sqrt{r\cdot\alpha}};\ \ \bar{x} + \frac{S}{\sqrt{r\cdot\alpha}}\right]$$

donde $\bar{x}$ es la media muestral de los resultados de las réplicas, $S$ su desviación estándar muestral, $r$ el número de réplicas, $\alpha$ el nivel de significancia y $t_{\alpha/2,\,r-1}$ el valor crítico de la t de Student con $r-1$ grados de libertad.

> El nivel de confianza $1-\alpha$ **no se calcula**: lo elige el analista antes de construir el intervalo. Se usa 95 % ($\alpha = 0.05$).
''')

code(r'''
display(Markdown(pasos_ic_latex(res)))
''')

# ---------------------------------------------------------------------------
md(r'''
## 8. Gráficas con el intervalo de confianza

**8.1 Media de cada réplica frente al IC.** Cada punto es el resultado resumen $\bar{x}_j$ de una réplica. La banda azul es el IC de la fórmula A y las líneas naranjas discontinuas son los extremos del IC de la fórmula B.
''')

code(r'''
grafica_medias_ic(res)
''')

md(r'''
**8.2 Las 10 réplicas y los extremos del IC.** Cada línea gris es el **promedio acumulado** de una réplica: el promedio de la producción desde el día 1 hasta el día $i$. Al principio las réplicas están muy dispersas y, a medida que se acumulan días, se acercan a la zona del intervalo de confianza. Es el mismo tipo de gráfica de estabilización de la Unidad 6.
''')

code(r'''
grafica_acumulada_ic(res)
display(Markdown(interpretar(res)))
''')

# ---------------------------------------------------------------------------
md(r'''
## 9. Comparaciones

**9.1 Fórmula A frente a fórmula B, y variabilidad dentro y entre réplicas.**
''')

code(r'''
display(res["comp"]["ab"])
display(res["comp"]["variabilidad"])
''')

md(r'''
**9.2 Intervalo de confianza individual de cada réplica.** Además del IC global (con las $r$ medias), cada réplica permite construir su propio IC con sus $n = 100$ días, con la fórmula A y $n - 1$ grados de libertad. Sirve para ver cuántas réplicas, por sí solas, capturan la media verdadera $\mu$.
''')

code(r'''
display(res["ind"])
grafica_ic_individuales(res)
display(Markdown(texto_comparaciones(res)))
''')

md(r'''
**9.3 Comparación entre distribuciones.** Se repite la simulación con cada distribución, con la **misma** $\mu$, $\sigma$, $n$, $r$ y las **mismas semillas** (números aleatorios comunes, CRN, como recomienda la Unidad 6 para comparar escenarios en igualdad de condiciones). Así se aísla el efecto de la forma de la distribución.
''')

code(r'''
display(comparar_distribuciones(MU, SIGMA, N_DIAS, R_REPLICAS, SEMILLA, CONFIANZA))
''')

md(r'''
Las medias $\bar{x}$ y las amplitudes de los intervalos son parecidas en todas las distribuciones: como cada réplica promedia 100 días, el Teorema Central del Límite hace que las **medias** de las réplicas se comporten casi como normales, aunque los datos diarios no lo sean. Lo que sí cambia es la forma de los **datos diarios** (asimetría, mínimos y máximos), y con ella la fórmula que corresponde según la Unidad 6: para cualquier distribución distinta de la normal se usa la fórmula B, más amplia y conservadora.
''')

# ---------------------------------------------------------------------------
md(r'''
## 10. Interfaz interactiva

Elige la **distribución** y los **parámetros** y presiona **Simular**. Los resultados se organizan en pestañas: réplicas, promedios, gráficas, IC paso a paso y comparaciones. **Exportar a Excel** descarga la última simulación.

> En Colab, la interfaz aparece al ejecutar la celda. Si ves el texto de un widget en lugar de los controles, vuelve a ejecutar la celda.
''')

code(r'''
estado = {}
estilo, ancho = {"description_width": "120px"}, widgets.Layout(width="330px")
w_dist  = widgets.Dropdown(options=DISTRIBUCIONES, value=DISTRIBUCION, description="Distribución:", style=estilo, layout=ancho)
w_mu    = widgets.FloatText(value=MU, description="μ (hL/día):", style=estilo, layout=ancho)
w_sigma = widgets.FloatText(value=SIGMA, description="σ (hL/día):", style=estilo, layout=ancho)
w_conf  = widgets.Dropdown(options=[("90 %", 0.90), ("95 %", 0.95), ("99 %", 0.99)], value=CONFIANZA,
                           description="Confianza 1 − α:", style=estilo, layout=ancho)
w_n     = widgets.IntSlider(value=N_DIAS, min=10, max=1000, step=10, description="n (días):", style=estilo, layout=ancho)
w_r     = widgets.IntSlider(value=R_REPLICAS, min=3, max=30, step=1, description="r (réplicas):", style=estilo, layout=ancho)
w_seed  = widgets.IntText(value=SEMILLA, description="Semilla base:", style=estilo, layout=ancho)
b_sim   = widgets.Button(description="Simular", button_style="primary", icon="play")
b_xls   = widgets.Button(description="Exportar a Excel", button_style="success", icon="download")
mensaje = widgets.Output()

nombres = ["Réplicas", "Promedios", "Gráficas", "IC paso a paso", "Comparaciones"]
salidas = [widgets.Output() for _ in nombres]
pestanas = widgets.Tab(children=salidas)
for k, nombre in enumerate(nombres):
    pestanas.set_title(k, nombre)


def ejecutar(_=None):
    mensaje.clear_output()
    for o in salidas:
        o.clear_output()
    try:
        res_w = correr_todo(w_dist.value, w_mu.value, w_sigma.value, w_n.value, w_r.value, w_conf.value, w_seed.value)
    except ValueError as e:
        with mensaje:
            print(f"⚠ {e}")
        return
    estado["res"] = res_w
    o_rep, o_prom, o_graf, o_ic, o_comp = salidas
    with o_rep:
        display(Markdown(f"**Modelo simulado:** $${res_w['modelo']}$$"))
        display(res_w["tabla"])
    with o_prom:
        display(res_w["resumen"])
        display(Markdown(pasos_replica_latex(res_w["tabla"], j=1)))
    with o_graf:
        grafica_replicas(res_w)
        grafica_medias_ic(res_w)
        grafica_acumulada_ic(res_w)
    with o_ic:
        display(Markdown(pasos_ic_latex(res_w)))
        display(Markdown(interpretar(res_w)))
    with o_comp:
        display(res_w["comp"]["ab"])
        display(res_w["comp"]["variabilidad"])
        display(res_w["ind"])
        grafica_ic_individuales(res_w)
        display(Markdown(texto_comparaciones(res_w)))
    with mensaje:
        p = res_w["param"]
        print(f"✔ Simulación lista: {p['dist']}, μ = {p['mu']}, σ = {p['sigma']}, n = {p['n']}, r = {p['r']}, "
              f"confianza = {p['confianza']:.0%}, semilla = {p['semilla']}.")


def exportar(_=None):
    if "res" not in estado:
        ejecutar()
    with mensaje:
        descargar(exportar_excel(estado["res"]))


b_sim.on_click(ejecutar)
b_xls.on_click(exportar)
panel = widgets.VBox([
    widgets.HTML("<h3 style='margin:0'>Simulación terminal · producción diaria PEB</h3>"),
    widgets.HBox([widgets.VBox([w_dist, w_mu, w_sigma, w_conf]), widgets.VBox([w_n, w_r, w_seed])]),
    widgets.HBox([b_sim, b_xls]), mensaje, pestanas])
display(panel)
ejecutar()
''')

# ---------------------------------------------------------------------------
md(r'''
## 11. Exportar a Excel

El archivo contiene las hojas:

- **Parámetros**: empresa, variable, distribución, $\mu$, $\sigma$, $n$, $r$, confianza y semilla.
- **Réplicas**: la tabla de los 100 días × 10 réplicas.
- **Promedios**: media, desviación, CV, mínimo y máximo de cada réplica, con columnas que recalculan la media y la desviación con fórmulas de Excel (`AVERAGE`, `STDEV.S`) sobre la hoja *Réplicas*.
- **Intervalo de confianza**: cada paso de las fórmulas A y B, con el valor calculado en Python y la misma operación como **fórmula de Excel** (`T.INV.2T`, `SQRT`, ...), para verificar el cálculo.
- **Comparaciones**: fórmula A frente a B y el IC individual de cada réplica.

En Colab el archivo se descarga automáticamente.
''')

code(r'''
ruta_excel = exportar_excel(res)
descargar(ruta_excel)
''')

# ---------------------------------------------------------------------------
md(r'''
## 12. Conclusiones

1. **Una sola corrida no es suficiente.** Cada réplica de 100 días produjo una media distinta. La simulación de un sistema estocástico entrega variables aleatorias, por lo que el resultado se reporta como un **intervalo de confianza** construido con $r$ réplicas independientes, no como un valor único.
2. **La fórmula depende de la distribución.** Con la producción modelada como normal corresponde la **fórmula A** (t de Student). La fórmula B, válida para cualquier distribución, da un intervalo aproximadamente el doble de ancho: es más segura, pero mucho menos exacta.
3. **El IC es de la media, no de un día.** La producción de un día cualquiera varía con $\sigma = 150$ hL/día, pero la media de un periodo de 100 días varía unas $\sqrt{100} = 10$ veces menos. Para metas de periodo se usa el IC de la media, y para programar cada día (turnos, insumos, botellas retornables) hay que considerar la variación diaria.
4. **Uso en la PEB.** Con registros reales de producción de la línea se pueden estimar $\mu$ y $\sigma$ (y validar la distribución con las pruebas de bondad de ajuste de la Unidad 4), reemplazarlos en la sección 1 y usar el mismo cuaderno para comparar escenarios, por ejemplo una llenadora más rápida o un turno adicional, con números aleatorios comunes.
''')

nb = nbf.v4.new_notebook(cells=celdas)
nb.metadata = {
    "kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
    "language_info": {"name": "python"},
    "colab": {"provenance": [], "toc_visible": True},
}
nbf.write(nb, SALIDA)
print(f"Notebook escrito en {SALIDA}")

# Copia ejecutada: se corre en una carpeta temporal para que el Excel de prueba no quede en el proyecto
ejecutado = nbf.reads(nbf.writes(nb), as_version=4)
carpeta = tempfile.mkdtemp(prefix="nb_peb_")
try:
    nbclient.NotebookClient(ejecutado, timeout=600, kernel_name="python3",
                            resources={"metadata": {"path": carpeta}}).execute()
finally:
    shutil.rmtree(carpeta, ignore_errors=True)
errores = [o for c in ejecutado.cells for o in c.get("outputs", []) if o.get("output_type") == "error"]
if errores:
    raise SystemExit(f"La ejecución produjo {len(errores)} error(es): {errores[0]['ename']}: {errores[0]['evalue']}")
nbf.write(ejecutado, SALIDA_EJECUTADA)
print(f"Copia con resultados escrita en {SALIDA_EJECUTADA}")
