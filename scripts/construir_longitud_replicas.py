"""Unidad 6 · 6.2.2.1 Longitud de las réplicas — notebook de Colab + Excel para la PEB.

Uso:  uv run python scripts/construir_longitud_replicas.py

Escribe en longitud_replicas/:
  - longitud_replicas_PEB.ipynb                 notebook limpio, para ejecutar en Colab
  - longitud_replicas_PEB_con_resultados.ipynb  la misma copia ya ejecutada
  - longitud_replicas_PEB.xlsx                  Excel generado por el notebook (datos + fórmulas)
"""
import shutil
import tempfile
from pathlib import Path

import nbclient
import nbformat as nbf

RAIZ = Path(__file__).resolve().parent.parent
CARPETA = RAIZ / "longitud_replicas"
NOMBRE = "longitud_replicas_PEB"
ARCHIVO_EXCEL = f"{NOMBRE}.xlsx"

# ---------------- Datos de la portada (editar aquí) ----------------
INTEGRANTES = ["David Andres Quintela Saavedra"]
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

# Longitud de las réplicas en la simulación de procesos de la Planta Embotelladora de Bebidas (PEB, caso ficticio)

### Unidad 6: Aplicación de Simulación · 6.2.2 Simulaciones no terminales o de estado estable

<br>

**Materia:** Optimización Empresarial III (OPE3S6)

**Docente:** {DOCENTE}

**{"Integrantes" if len(INTEGRANTES) > 1 else "Estudiante"}:** {"<br>".join(INTEGRANTES)}

**Fecha:** {FECHA}

</div>
''')

md(r'''
## Introducción

**Empresa:** Planta Embotelladora de Bebidas (PEB, caso ficticio), empresa líder del sector de bebidas en Bolivia: elabora, envasa, distribuye y comercializa cervezas, maltas, gaseosas y energizantes.

**¿Por qué simulaciones no terminales?** La planta de envasado de la PEB opera de forma continua: no tiene un evento natural que termine la simulación, como sí lo tiene un banco que cierra a las 4:00 p.m. En una simulación no terminal la pregunta clave es **cuán larga debe ser cada réplica** para que la estimación de la media sea confiable. La Unidad 6 (sección 6.2.2.1) responde así: la longitud de la réplica $n$ debe ser lo bastante grande para que la estimación no difiera de la media verdadera en más de una exactitud $e$, el $100(1-\alpha)\,\%$ de las veces.

Según lo que se sepa de la variable, la Unidad 6 propone tres fórmulas. Este cuaderno aplica cada una a un proceso de la PEB:

| Caso | Proceso de la PEB | Distribución | ¿Qué se conoce? | Método | Réplicas |
|:--|:--|:--|:--|:--|--:|
| 1 | Contenido neto por botella de 620 mL (envasado y calidad) | Normal | $\sigma$ conocida | $Z$ | 6 |
| 2 | Producción diaria de la línea de envasado (hL/día) | Normal | $\sigma$ desconocida: se estima con un piloto | $t$ de Student | 6 |
| 3 | Tiempo entre fallas de un componente de la llenadora (mantenimiento) | Weibull | no es normal | Tchebycheff | 10 |

Los tres procesos corresponden a las variables C5, C1-producción y C4 del trabajo de la Unidad 4 (*Variables aleatorias y pruebas de bondad de ajuste aplicadas a la PEB*).

**Contenido:** 1. Conceptos y fórmulas · 2. Librerías y parámetros · 3. Motor de cálculo · 4. Caso 1 · 5. Caso 2 · 6. Caso 3 · 7. Comparación de métodos y cobertura · 8. Verificaciones automáticas · 9. Interfaz interactiva · 10. Exportar a Excel · 11. Conclusiones

> **Origen de los datos.** Todos los parámetros son **supuestos ilustrativos** para fines académicos; no son mediciones ni capacidades reales de la PEB. Para describir la operación real habría que estimarlos con registros de la planta y validar cada distribución con las pruebas de bondad de ajuste de la Unidad 4.

**Para ejecutarlo en Colab:** menú *Entorno de ejecución → Ejecutar todas*. Los parámetros se cambian en la sección 2 o, sin tocar código, en la **interfaz de la sección 9**. El Excel se descarga en la sección 10.
''')

# ===========================================================================
md(r'''
## 1. Conceptos y fórmulas

- **Longitud de la réplica** $n$: número de observaciones que se simulan en **cada** réplica.
- **Réplicas** $R$: corridas independientes del modelo, cada una con su propia secuencia de números aleatorios. No se deben confundir $n$ y $R$.
- **Corrida piloto** $n'$: corrida preliminar que sirve para estimar una desviación estándar desconocida.
- **Exactitud** $e$: diferencia máxima tolerada entre la media estimada y la media verdadera $\mu$, en las unidades de la variable.
- **Nivel de significancia** $\alpha$: probabilidad aceptada de quedar fuera de $\pm e$. Con 95 % de aceptación, $\alpha = 0.05$.

**Caso 1 · Distribución normal con $\sigma$ conocida** (distribución normal estándar):

$$n = \left(\frac{\sigma \cdot Z_{\alpha/2}}{e}\right)^2$$

**Caso 2 · Distribución normal con $\sigma$ desconocida** (corrida piloto de tamaño $n'$ y distribución $t$ de Student):

$$n = \left(\frac{S \cdot t_{\alpha/2,\,n'-1}}{e}\right)^2$$

**Caso 3 · Distribución desconocida o no normal** (teorema de Tchebycheff):

$$n = \frac{1}{\alpha}\left(\frac{\sigma}{e}\right)^2 \qquad \text{o bien} \qquad n = \frac{1}{\alpha}\left(\frac{S}{e}\right)^2$$

Tchebycheff garantiza $P\left(|\bar{X}_n - \mu| \ge e\right) \le \dfrac{\sigma^2}{n\,e^2}$ para **cualquier** distribución con varianza finita. Al igualar esa cota con $\alpha$ se obtiene la fórmula. Como no supone normalidad, es más conservadora: pide más observaciones.

**Redondeo.** $n$ se redondea siempre **hacia arriba**: redondear hacia abajo deja la réplica más corta de lo necesario y ya no garantiza la exactitud. Por ejemplo, el $9920.83$ del ejemplo del PDF debe llevarse a $9921$.

> **Alcance.** Las observaciones de este cuaderno son independientes, así que el promedio acumulado se estabiliza alrededor de $\mu$. En un modelo de eventos discretos de la planta (con colas e inventarios), las observaciones están correlacionadas y además habría que descartar el periodo de calentamiento (método de Welch) antes de aplicar estas fórmulas.
''')

# ===========================================================================
md(r'''
## 2. Librerías y parámetros

Todos los parámetros se pueden modificar en esta celda. La **semilla** hace que los resultados sean reproducibles: la réplica $j$ del caso $c$ usa la secuencia aleatoria `default_rng([SEMILLA, c, j])`, y la corrida piloto del caso 2 usa $j = 0$. Así las réplicas son independientes entre sí, y agregar una réplica no cambia los datos de las demás.
''')

code(r'''
import math
import os

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from scipy import stats
from scipy.special import gamma as G
from IPython.display import display, Markdown
import ipywidgets as widgets

# ---------------- Parámetros generales ----------------
SEMILLA   = 2026
CONFIANZA = 0.95                    # nivel de aceptación 1 − α

# ---------------- Caso 1 · Contenido neto por botella (Z, σ conocida) ----------------
C1_MU, C1_SIGMA = 622.0, 2.0        # mL: volumen objetivo de la llenadora y su desviación (conocida)
C1_E, C1_R      = 1.0, 6            # exactitud ±e (mL) y número de réplicas

# ---------------- Caso 2 · Producción diaria (t, σ desconocida) ----------------
C2_MU, C2_SIGMA_GEN = 2500.0, 150.0  # hL/día: SOLO para generar los datos; el analista no conoce σ
C2_E, C2_NP, C2_R   = 50.0, 10, 6    # exactitud ±e (hL/día), tamaño del piloto n' y réplicas

# ---------------- Caso 3 · Tiempo entre fallas (Tchebycheff, Weibull) ----------------
C3_K, C3_ETA   = 2.5, 400.0         # Weibull: forma k (desgaste, k > 1) y escala η (horas)
C3_FRAC, C3_R  = 0.25, 10           # exactitud e = 0.25 σ y número de réplicas

SIMULACIONES_COBERTURA = 2000       # réplicas extra para verificar la cobertura (sección 7)
INTEGRANTES = __INTEGRANTES__
DOCENTE, FECHA = __DOCENTE__, __FECHA__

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
pd.set_option("display.float_format", lambda v: f"{v:.4f}")
pd.set_option("display.max_rows", 60)
pd.set_option("display.max_columns", 20)
print(f"Semilla: {SEMILLA} | Confianza: {CONFIANZA:.0%} | α = {1 - CONFIANZA:.2f}")
''')

# ===========================================================================
md(r'''
## 3. Motor de cálculo

Las secciones de los tres casos, la interfaz interactiva y la exportación a Excel usan estas mismas funciones, así que los resultados siempre coinciden.
''')

code(r'''
# ============================ Utilidades ============================
def _alfa(confianza):
    return round(1 - confianza, 6)


def _techo(x):
    """Redondeo hacia arriba, sin que un 320.0000000001 de coma flotante se convierta en 321."""
    return math.ceil(round(x, 9))


def _rng(semilla, caso, j):
    return np.random.default_rng([semilla, caso, j])


def _f(v, d=4):
    return f"{v:.{d}f}"


def tabla_observaciones(reps):
    return pd.DataFrame(reps.T, index=pd.RangeIndex(1, reps.shape[1] + 1, name="Iteración"),
                        columns=[f"Réplica {j}" for j in range(1, len(reps) + 1)])


def resumen_replicas(reps, mu, e):
    medias = reps.mean(axis=1)
    error = np.abs(medias - mu)
    return pd.DataFrame({
        "Media final x̄": medias,
        "Desv. estándar S": reps.std(axis=1, ddof=1),
        "Varianza S²": reps.var(axis=1, ddof=1),
        "Mínimo": reps.min(axis=1), "Máximo": reps.max(axis=1),
        "Error |x̄ − μ|": error,
        "Cumple ±e": np.where(error <= e, "Sí", "No"),
    }, index=pd.RangeIndex(1, len(reps) + 1, name="Réplica"))


def _completar(r):
    r["obs"] = tabla_observaciones(r["reps"])
    r["acum"] = np.cumsum(r["reps"], axis=1) / np.arange(1, r["n"] + 1)
    r["resumen"] = resumen_replicas(r["reps"], r["mu"], r["e"])
    r["cumplen"] = int((r["resumen"]["Cumple ±e"] == "Sí").sum())
    return r


# ============================ Los tres casos ============================
def caso1(mu=C1_MU, sigma=C1_SIGMA, e=C1_E, R=C1_R, confianza=CONFIANZA, semilla=SEMILLA):
    """Normal con σ conocida → Z."""
    if sigma <= 0 or e <= 0 or R < 2:
        raise ValueError("Caso 1: σ y e deben ser positivos y R ≥ 2.")
    alfa = _alfa(confianza)
    z = stats.norm.ppf(1 - alfa / 2)
    n_raw = (sigma * z / e) ** 2
    n = max(2, _techo(n_raw))
    reps = np.round(np.vstack([_rng(semilla, 1, j).normal(mu, sigma, n) for j in range(1, R + 1)]), 2)
    return _completar({"caso": 1, "metodo": "Z", "titulo": "Caso 1 · Contenido neto por botella",
                       "variable": "Contenido neto por botella", "unidad": "mL", "dist": "Normal",
                       "mu": mu, "sigma": sigma, "e": e, "R": R, "confianza": confianza, "alfa": alfa,
                       "semilla": semilla, "crit": z, "n_raw": n_raw, "n": n, "reps": reps})


def caso2(mu=C2_MU, sigma_gen=C2_SIGMA_GEN, e=C2_E, n_piloto=C2_NP, R=C2_R, confianza=CONFIANZA, semilla=SEMILLA):
    """Normal con σ desconocida → corrida piloto + t de Student."""
    if sigma_gen <= 0 or e <= 0 or R < 2 or n_piloto < 2:
        raise ValueError("Caso 2: σ y e deben ser positivos, R ≥ 2 y n' ≥ 2.")
    alfa = _alfa(confianza)
    piloto = np.round(_rng(semilla, 2, 0).normal(mu, sigma_gen, n_piloto), 2)
    S = piloto.std(ddof=1)
    t = stats.t.ppf(1 - alfa / 2, n_piloto - 1)
    n_raw = (S * t / e) ** 2
    n = max(2, _techo(n_raw))
    reps = np.round(np.vstack([_rng(semilla, 2, j).normal(mu, sigma_gen, n) for j in range(1, R + 1)]), 2)
    tabla_piloto = pd.DataFrame({"Producción (hL/día)": piloto,
                                 "Media acumulada": np.cumsum(piloto) / np.arange(1, n_piloto + 1)},
                                index=pd.RangeIndex(1, n_piloto + 1, name="Día piloto"))
    return _completar({"caso": 2, "metodo": "t de Student", "titulo": "Caso 2 · Producción diaria de la línea",
                       "variable": "Producción diaria", "unidad": "hL/día", "dist": "Normal",
                       "mu": mu, "sigma_gen": sigma_gen, "sigma": S, "e": e, "R": R, "n_piloto": n_piloto,
                       "piloto": piloto, "tabla_piloto": tabla_piloto, "media_piloto": piloto.mean(),
                       "sc_piloto": ((piloto - piloto.mean()) ** 2).sum(),
                       "confianza": confianza, "alfa": alfa, "semilla": semilla,
                       "crit": t, "n_raw": n_raw, "n": n, "reps": reps})


def weibull_momentos(k, eta):
    g1, g2 = G(1 + 1 / k), G(1 + 2 / k)
    return eta * g1, eta * math.sqrt(g2 - g1 ** 2), g1, g2


def caso3(k=C3_K, eta=C3_ETA, frac=C3_FRAC, R=C3_R, confianza=CONFIANZA, semilla=SEMILLA):
    """Distribución no normal (Weibull) → Tchebycheff con σ teórica."""
    if k <= 0 or eta <= 0 or frac <= 0 or R < 2:
        raise ValueError("Caso 3: k, η y e/σ deben ser positivos y R ≥ 2.")
    alfa = _alfa(confianza)
    mu, sigma, g1, g2 = weibull_momentos(k, eta)
    e = frac * sigma
    n_raw = (1 / alfa) * (sigma / e) ** 2
    n = max(2, _techo(n_raw))
    reps = np.round(np.vstack([eta * _rng(semilla, 3, j).weibull(k, n) for j in range(1, R + 1)]), 2)
    return _completar({"caso": 3, "metodo": "Tchebycheff", "titulo": "Caso 3 · Tiempo entre fallas de la llenadora",
                       "variable": "Tiempo entre fallas", "unidad": "h", "dist": "Weibull",
                       "k": k, "eta": eta, "frac": frac, "g1": g1, "g2": g2,
                       "mu": mu, "sigma": sigma, "e": e, "R": R, "confianza": confianza, "alfa": alfa,
                       "semilla": semilla, "crit": None, "n_raw": n_raw, "n": n, "reps": reps})


# ============================ Pasos en LaTeX ============================
def pasos_latex(r):
    a, u = r["alfa"], rf"\ \text{{{r['unidad']}}}"
    L = [rf"$$\alpha = 1 - {r['confianza']:g} = {a:g} \qquad \frac{{\alpha}}{{2}} = {a / 2:g}$$", ""]
    if r["caso"] == 1:
        L += [rf"$$Z_{{\alpha/2}} = Z_{{{a / 2:g}}} = {_f(r['crit'])}$$", "",
              rf"$$n = \left(\frac{{\sigma \cdot Z_{{\alpha/2}}}}{{e}}\right)^2 = \left(\frac{{{r['sigma']:g} \cdot {_f(r['crit'])}}}{{{r['e']:g}}}\right)^2 = {_f(r['n_raw'])} \;\Rightarrow\; \boxed{{n = {r['n']}}}$$"]
    elif r["caso"] == 2:
        np_ = r["n_piloto"]
        L += [f"**Corrida piloto** de $n' = {np_}$ días:", "",
              rf"$$\bar{{x}}' = \frac{{\sum_{{i=1}}^{{n'}} x_i}}{{n'}} = \frac{{{r['piloto'].sum():.2f}}}{{{np_}}} = {r['media_piloto']:.2f}{u}$$", "",
              rf"$$S = \sqrt{{\frac{{\sum_{{i=1}}^{{n'}} (x_i - \bar{{x}}')^2}}{{n'-1}}}} = \sqrt{{\frac{{{r['sc_piloto']:.2f}}}{{{np_ - 1}}}}} = {_f(r['sigma'])}{u}$$", "",
              rf"$$t_{{\alpha/2,\,n'-1}} = t_{{{a / 2:g},\,{np_ - 1}}} = {_f(r['crit'])}$$", "",
              rf"$$n = \left(\frac{{S \cdot t_{{\alpha/2,\,n'-1}}}}{{e}}\right)^2 = \left(\frac{{{_f(r['sigma'])} \cdot {_f(r['crit'])}}}{{{r['e']:g}}}\right)^2 = {_f(r['n_raw'])} \;\Rightarrow\; \boxed{{n = {r['n']}}}$$"]
    else:
        k, eta = r["k"], r["eta"]
        L += [rf"$$\mu = \eta\,\Gamma\!\left(1 + \tfrac{{1}}{{k}}\right) = {eta:g}\cdot\Gamma({1 + 1 / k:.4f}) = {eta:g}\cdot{_f(r['g1'])} = {_f(r['mu'])}{u}$$", "",
              rf"$$\sigma = \eta\sqrt{{\Gamma\!\left(1 + \tfrac{{2}}{{k}}\right) - \Gamma^2\!\left(1 + \tfrac{{1}}{{k}}\right)}} = {eta:g}\sqrt{{{_f(r['g2'])} - {_f(r['g1'])}^2}} = {_f(r['sigma'])}{u}$$", "",
              rf"$$e = {r['frac']:g}\,\sigma = {r['frac']:g}\cdot{_f(r['sigma'])} = {_f(r['e'])}{u}$$", "",
              rf"$$n = \frac{{1}}{{\alpha}}\left(\frac{{\sigma}}{{e}}\right)^2 = \frac{{1}}{{{a:g}}}\left(\frac{{{_f(r['sigma'])}}}{{{_f(r['e'])}}}\right)^2 = {_f(r['n_raw'])} \;\Rightarrow\; \boxed{{n = {r['n']}}}$$"]
    L += ["", f"Cada una de las **{r['R']} réplicas** simula **{r['n']} observaciones** ({r['R'] * r['n']} en total)."]
    return "\n".join(L)


def interpretar(r):
    res, u = r["resumen"], r["unidad"]
    medias = res["Media final x̄"]
    base = (f"Las medias finales de las {r['R']} réplicas van de **{medias.min():.2f} a {medias.max():.2f} {u}**; "
            f"**{r['cumplen']} de {r['R']}** quedaron dentro de la banda $\\mu \\pm e$ = "
            f"[{r['mu'] - r['e']:.2f}; {r['mu'] + r['e']:.2f}] {u}, y el error máximo fue "
            f"**{res['Error |x̄ − μ|'].max():.2f} {u}**. ")
    if r["caso"] == 1:
        return base + (f"Con un nivel de aceptación de {r['confianza']:.0%}, se espera que alrededor de "
                       f"{r['alfa'] * 100:g} de cada 100 réplicas queden fuera de ±e, así que alguna réplica fuera de la "
                       "banda es compatible con la teoría. **Para la PEB:** con la σ de la llenadora conocida por su "
                       f"calibración, bastan **{r['n']} botellas** por réplica para estimar el contenido medio con ±{r['e']:g} mL; "
                       "con eso se controla el riesgo de envasar por debajo del contenido declarado y el costo del sobrellenado.")
    if r["caso"] == 2:
        sesgo = ("El piloto **subestimó** la variabilidad, así que la réplica salió más corta de lo que exigiría la σ real. "
                 if r["sigma"] < r["sigma_gen"] else "El piloto sobreestimó la variabilidad, así que la réplica salió algo más larga de lo necesario. ")
        return base + (f"El analista no conocía σ: la estimó con {r['n_piloto']} días piloto (S = {r['sigma']:.2f} {u}; "
                       f"la σ con que se generaron los datos es {r['sigma_gen']:g}). {sesgo}Por eso $n = {r['n']}$ es una "
                       "**planificación aproximada**: otro piloto daría otra S y otra n (ver la sección 7). "
                       f"**Para la PEB:** simular {r['n']} días por réplica permite estimar la producción media diaria de la línea "
                       f"con ±{r['e']:g} hL/día, una base para fijar metas de producción y programar insumos.")
    return base + (f"La Weibull con k = {r['k']:g} es asimétrica a la derecha, así que no se puede suponer normalidad: "
                   f"Tchebycheff exige **n = {r['n']}** tiempos entre fallas por réplica para garantizar ±{r['e']:.2f} h "
                   f"(un cuarto de σ) al menos el {r['confianza']:.0%} de las veces, sin importar la distribución. "
                   "**Para la PEB:** con esa longitud se estima con seguridad el tiempo medio entre fallas (MTBF) del componente, "
                   "dato que define cada cuántas horas conviene el reemplazo preventivo.")


# ============================ Gráficas ============================
def grafica_medias_acumuladas(r):
    """Media acumulada de cada réplica frente a la banda de exactitud μ ± e."""
    n, R, mu, e = r["n"], r["R"], r["mu"], r["e"]
    x = np.arange(1, n + 1)
    acum = r["acum"]
    fig, ax = plt.subplots(figsize=(10.5, 5))
    ax.axhspan(mu - e, mu + e, color=AZUL, alpha=0.15, lw=0)
    for v in (mu - e, mu + e):
        ax.axhline(v, color=AZUL, lw=1.2)
    ax.axhline(mu, color=TINTA, lw=1.4, ls="--")
    for fila in acum:
        ax.plot(x, fila, color=GRIS, lw=1.2, zorder=2)
    dentro = r["resumen"]["Cumple ±e"].to_numpy() == "Sí"
    ax.scatter(np.full(dentro.sum(), n), acum[dentro, -1], s=60, color=AZUL, edgecolor="white", lw=2, zorder=4)
    ax.scatter(np.full((~dentro).sum(), n), acum[~dentro, -1], s=60, color=NARANJA, edgecolor="white", lw=2, zorder=4)
    desde = min(n - 1, max(0, n // 25))
    tramo = acum[:, desde:]
    lo, hi = min(tramo.min(), mu - e), max(tramo.max(), mu + e)
    pad = 0.08 * (hi - lo)
    ax.set_ylim(lo - pad, hi + 3.2 * pad)
    ax.set_xlim(0.5, n + 0.5 + n * 0.01)
    nota = f"   (eje vertical ampliado: no se muestran las primeras {desde} iteraciones)" if desde > 0 else ""
    ax.set_xlabel(f"Iteración (observaciones acumuladas){nota}")
    ax.set_ylabel(f"Media acumulada ({r['unidad']})")
    ax.set_title(f"Caso {r['caso']} · Medias acumuladas de {R} réplicas (n = {n}, método {r['metodo']})")
    ax.legend(handles=[
        Line2D([], [], color=GRIS, lw=1.4, label="Media acumulada de una réplica"),
        Patch(facecolor=AZUL, alpha=0.2, edgecolor=AZUL, label=f"Banda μ ± e: [{mu - e:.2f}; {mu + e:.2f}]"),
        Line2D([], [], color=TINTA, lw=1.4, ls="--", label=f"μ = {mu:.2f}"),
        Line2D([], [], marker="o", ls="", color=AZUL, markersize=8, label="Media final dentro de ±e"),
        Line2D([], [], marker="o", ls="", color=NARANJA, markersize=8, label="Media final fuera de ±e"),
    ], loc="upper right", ncol=2)
    fig.tight_layout()
    plt.show()


def grafica_distribucion(r):
    """Histograma de todas las observaciones simuladas y la densidad teórica del modelo."""
    valores = r["reps"].ravel()
    fig, ax = plt.subplots(figsize=(10.5, 4.8))
    bins = int(min(40, max(8, round(math.sqrt(len(valores))))))
    ax.hist(valores, bins=bins, density=True, color=AZUL, alpha=0.85, edgecolor="white", linewidth=1.5,
            label=f"Observaciones simuladas ({len(valores)})")
    lo, hi = valores.min(), valores.max()
    xx = np.linspace(max(0, lo - 0.1 * (hi - lo)) if r["caso"] == 3 else lo - 0.1 * (hi - lo), hi + 0.1 * (hi - lo), 500)
    if r["caso"] == 3:
        dens = stats.weibull_min.pdf(xx, c=r["k"], scale=r["eta"])
        etiqueta = f"Densidad Weibull(k = {r['k']:g}, η = {r['eta']:g})"
    else:
        sigma = r["sigma"] if r["caso"] == 1 else r["sigma_gen"]
        dens = stats.norm.pdf(xx, r["mu"], sigma)
        etiqueta = f"Densidad normal del modelo (μ = {r['mu']:g}, σ = {sigma:g})"
    ax.plot(xx, dens, color=TINTA, lw=2, label=etiqueta)
    if r["caso"] == 2:
        ax.plot(r["piloto"], np.zeros_like(r["piloto"]), "|", color=NARANJA, markersize=22, mew=2.2,
                label=f"Corrida piloto (n' = {r['n_piloto']})", clip_on=False, zorder=5)
    ax.axvline(r["mu"], color=TINTA_SUAVE, lw=1.2, ls="--", label=f"μ = {r['mu']:.2f}")
    ax.set_xlabel(f"{r['variable']} ({r['unidad']})")
    ax.set_ylabel("Densidad")
    ax.set_title(f"Caso {r['caso']} · Distribución simulada: {r['variable'].lower()} ({r['unidad']})")
    ax.set_ylim(0, ax.get_ylim()[1] * 1.25)
    ax.legend(loc="upper right")
    fig.tight_layout()
    plt.show()


# ============================ Comparación y cobertura ============================
COL_S, COL_SIGMA = "n con S del piloto", "n con σ verdadera"


def comparar_metodos(r2):
    """Producción diaria, misma e y mismo α: n con cada método, con la S del piloto y con la σ verdadera."""
    a, e, S, sg = r2["alfa"], r2["e"], r2["sigma"], r2["sigma_gen"]
    z, t = stats.norm.ppf(1 - a / 2), r2["crit"]
    filas = [("Z (normal, σ conocida)", "(d·Z/e)²", z, lambda d: (d * z / e) ** 2),
             ("t de Student (normal, σ estimada)", "(d·t/e)²", t, lambda d: (d * t / e) ** 2),
             ("Tchebycheff (cualquier distribución)", "(1/α)(d/e)²", np.nan, lambda d: (d / e) ** 2 / a)]
    return pd.DataFrame([{"Método": m, "Fórmula (d = desviación)": fx, "Valor crítico": c,
                          COL_S: _techo(f(S)), COL_SIGMA: _techo(f(sg))} for m, fx, c, f in filas]).set_index("Método")


def grafica_comparacion(comp, r2):
    fig, ax = plt.subplots(figsize=(10.5, 4.4))
    y = np.arange(len(comp))
    alto = 0.36
    for desplaz, columna, color, etiqueta in [(-alto / 2, COL_S, AZUL, f"Con la S del piloto ({r2['sigma']:.2f})"),
                                              (alto / 2, COL_SIGMA, NARANJA, f"Con la σ verdadera ({r2['sigma_gen']:g})")]:
        valores = comp[columna].to_numpy()
        ax.barh(y + desplaz, valores, height=alto - 0.04, color=color, label=etiqueta)
        for yi, v in zip(y + desplaz, valores):
            ax.text(v, yi, f"  {v}", va="center", fontsize=9.5, color=TINTA)
    ax.set_yticks(y, comp.index)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlim(0, comp[[COL_S, COL_SIGMA]].to_numpy().max() * 1.12)
    ax.set_xlabel("Longitud de la réplica n (días simulados)")
    ax.set_title(f"Producción diaria: n para ±{r2['e']:g} {r2['unidad']} con {r2['confianza']:.0%} según el método")
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.2), ncol=2)
    fig.tight_layout()
    plt.show()


def texto_comparacion(comp, r2):
    z, t, a = stats.norm.ppf(1 - r2["alfa"] / 2), r2["crit"], r2["alfa"]
    S, sg = r2["sigma"], r2["sigma_gen"]
    nS, nG = comp[COL_S].to_numpy(), comp[COL_SIGMA].to_numpy()
    sesgo = "subestimó" if S < sg else "sobreestimó"
    return (
        f"- **Efecto del método (cada columna, misma desviación):** $Z$ pide {nS[0]}, $t$ pide {nS[1]} y Tchebycheff "
        rf"{nS[2]} días con la S del piloto. $t$ exige $\left(t/Z\right)^2 = {(t / z) ** 2:.2f}$ veces más que $Z$, por la "
        rf"incertidumbre de estimar σ con solo {r2['n_piloto']} datos. Tchebycheff exige $\frac{{1}}{{\alpha Z^2}} = "
        rf"{1 / (a * z ** 2):.2f}$ veces más que $Z$, porque al no suponer normalidad $\frac{{1}}{{\alpha}} = {1 / a:g}$ reemplaza "
        f"a $Z^2 = {z ** 2:.2f}$.\n"
        f"- **Efecto del piloto (comparando columnas):** el piloto {sesgo} la variabilidad (S = {S:.2f} frente a σ = {sg:g}). "
        f"Con la σ verdadera, $t$ habría pedido **{nG[1]}** días; con la S del piloto pidió **{nS[1]}**. "
        + ("Una réplica más corta de lo necesario explica que alguna media del caso 2 quede fuera de ±e."
           if S < sg else "Una réplica más larga de lo necesario da más seguridad, a costa de más tiempo de simulación.")
        + " Este riesgo se mide en la sección 7.2."
    )


def cobertura_mc(r, sims=SIMULACIONES_COBERTURA):
    """Repite el procedimiento muchas veces y mide qué fracción de medias queda dentro de μ ± e."""
    rng = np.random.default_rng([r["semilla"], 99, r["caso"]])
    mu, e = r["mu"], r["e"]
    if r["caso"] == 1:
        medias = rng.normal(mu, r["sigma"], (sims, r["n"])).mean(axis=1)
        ns = np.full(sims, r["n"])
    elif r["caso"] == 2:
        medias, ns = np.empty(sims), np.empty(sims, dtype=int)
        for i in range(sims):
            piloto = rng.normal(mu, r["sigma_gen"], r["n_piloto"])
            ns[i] = max(2, _techo((piloto.std(ddof=1) * r["crit"] / e) ** 2))
            medias[i] = rng.normal(mu, r["sigma_gen"], ns[i]).mean()
    else:
        medias = (r["eta"] * rng.weibull(r["k"], (sims, r["n"]))).mean(axis=1)
        ns = np.full(sims, r["n"])
    cobertura = float(np.mean(np.abs(medias - mu) <= e))
    texto_n = (f"{r['n']}" if r["caso"] != 2 else
               f"{ns.min()} a {ns.max()} (mediana {int(np.median(ns))})")
    return {"Caso": r["titulo"], "Método": r["metodo"], "Aceptación nominal": r["confianza"],
            "Cobertura simulada": cobertura, "n usada": texto_n, "Simulaciones": sims}


def grafica_cobertura(cob):
    fig, ax = plt.subplots(figsize=(10.5, 3.8))
    y = np.arange(len(cob))
    valores = 100 * cob["Cobertura simulada"].to_numpy()
    ax.barh(y, valores, color=AZUL, height=0.55)
    for yi, v in zip(y, valores):
        ax.text(v, yi, f"  {v:.1f} %", va="center", fontsize=10, color=TINTA)
    nominal = 100 * cob["Aceptación nominal"].iloc[0]
    ax.axvline(nominal, color=TINTA, lw=1.4, ls="--")
    ax.legend(handles=[Line2D([], [], color=TINTA, lw=1.4, ls="--", label=f"Nivel exigido: {nominal:.0f} %")],
              loc="upper center", bbox_to_anchor=(0.5, -0.26))
    ax.set_yticks(y, [f"{c} ({m})" for c, m in zip(cob.index, cob["Método"])])
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlim(min(80, valores.min() - 5), 104)
    ax.set_xlabel("% de réplicas cuya media quedó dentro de μ ± e")
    ax.set_title("Cobertura real de cada método (verificación Monte Carlo)")
    fig.tight_layout()
    plt.show()


def correr_todo(semilla=SEMILLA, confianza=CONFIANZA):
    r1 = caso1(confianza=confianza, semilla=semilla)
    r2 = caso2(confianza=confianza, semilla=semilla)
    r3 = caso3(confianza=confianza, semilla=semilla)
    return r1, r2, r3


print("Motor de cálculo listo.")
''')

# ===========================================================================
md(r'''
## 4. Caso 1 · Contenido neto por botella (normal, σ conocida → $Z$)

**Proceso de la PEB.** $X$ = mililitros de cerveza en una botella de 620 mL a la salida de la llenadora (variable C5 de la Unidad 4). La llenadora apunta a un volumen objetivo y las desviaciones vienen de muchas causas pequeñas que se suman (presión del tanque, temperatura, espuma, ajuste de cada válvula). Por el Teorema Central del Límite, $X$ es **normal**.

**¿Por qué σ conocida?** La precisión de la llenadora ($\sigma$) se conoce por su calibración y por los registros del control estadístico de procesos. Se quiere estimar el contenido medio $\mu$ con una exactitud de $\pm 1$ mL.

$$X \sim N(\mu = 622\ \text{mL},\ \sigma = 2\ \text{mL}), \qquad e = 1\ \text{mL}, \qquad 1 - \alpha = 0.95, \qquad R = 6$$

Es el mismo planteamiento del ejemplo del PDF ($\sigma = 4$, $e = 2$, $n = 16$): aquí también $\sigma/e = 2$.
''')

code(r'''
r1, r2, r3 = correr_todo()
display(Markdown(pasos_latex(r1)))
''')

md(r'''
**Observaciones de las 6 réplicas** (cada columna es una réplica y cada fila una botella simulada) y **estadísticas de cada réplica**:
''')

code(r'''
display(r1["obs"])
display(r1["resumen"])
''')

md(r'''
**Gráfico 1. Medias acumuladas de las réplicas.** Cada línea gris es la media acumulada $\bar{x}_i = \frac{1}{i}\sum_{m=1}^{i} x_m$ de una réplica. La banda azul es la **exactitud objetivo** $\mu \pm e$ (no es un intervalo de confianza). El punto al final de cada línea es la media final: azul si quedó dentro de la banda y naranja si quedó fuera.
''')

code(r'''
grafica_medias_acumuladas(r1)
''')

md(r'''
**Gráfico 2. Distribución del contenido neto simulado** frente a la densidad normal del modelo.
''')

code(r'''
grafica_distribucion(r1)
display(Markdown(interpretar(r1)))
''')

# ===========================================================================
md(r'''
## 5. Caso 2 · Producción diaria de la línea (normal, σ desconocida → piloto y $t$)

**Proceso de la PEB.** $X$ = hectolitros de cerveza envasados por la línea en un día. Es la misma variable del trabajo de simulación terminal. La producción de un día es la suma de muchas horas y turnos afectados por causas pequeñas (velocidad real de la llenadora, microparadas, rechazos, cambios de formato), por eso se modela como **normal**.

**¿Por qué σ desconocida?** En una línea nueva o recién modificada, el analista no conoce la variabilidad de la producción. Por eso primero hace una **corrida piloto** de $n' = 10$ días, estima $S$ y con la $t$ de Student calcula la longitud de la réplica para estimar la producción media con $\pm 50$ hL/día.

$$X \sim N(\mu = 2500,\ \sigma = ?)\ \text{hL/día}, \qquad n' = 10, \qquad e = 50\ \text{hL/día}, \qquad 1 - \alpha = 0.95, \qquad R = 6$$

> La σ = 150 hL/día se usa **solo para generar** los datos simulados. Para calcular $n$ se usa únicamente la $S$ de la corrida piloto, como haría el analista.
''')

code(r'''
display(r2["tabla_piloto"])
display(Markdown(pasos_latex(r2)))
''')

md(r'''
**Observaciones de las 6 réplicas** (la corrida piloto es independiente de las réplicas) y **estadísticas de cada réplica**:
''')

code(r'''
display(r2["obs"])
display(r2["resumen"])
''')

md(r'''
**Gráfico 3. Medias acumuladas de la producción diaria.**
''')

code(r'''
grafica_medias_acumuladas(r2)
''')

md(r'''
**Gráfico 4. Distribución de la producción simulada.** Las marcas naranjas sobre el eje son los 10 días de la corrida piloto con los que se estimó $S$.
''')

code(r'''
grafica_distribucion(r2)
display(Markdown(interpretar(r2)))
''')

# ===========================================================================
md(r'''
## 6. Caso 3 · Tiempo entre fallas de la llenadora (Weibull → Tchebycheff)

**Proceso de la PEB.** $T$ = horas de operación entre dos fallas de un componente crítico de la llenadora, como una válvula de llenado o un rodamiento (variable C4 de la Unidad 4). Un componente falla cuando cede su punto más débil, y la **Weibull** es la distribución de ese "eslabón más débil". Con forma $k = 2.5 > 1$ describe **desgaste**: el riesgo de falla crece con el uso.

**¿Por qué Tchebycheff?** La Weibull no es normal (es asimétrica a la derecha), así que no se pueden usar $Z$ ni $t$. Como en el Ejemplo 4.7 del PDF, se exige que la media estimada no difiera en más de **un cuarto de la desviación estándar** ($e = 0.25\,\sigma$), con un nivel de rechazo de 5 %.

$$T \sim \text{Weibull}(k = 2.5,\ \eta = 400\ \text{h})$$

$$\mu = \eta\,\Gamma\!\left(1 + \frac{1}{k}\right), \qquad \sigma = \eta\sqrt{\Gamma\!\left(1 + \frac{2}{k}\right) - \Gamma^2\!\left(1 + \frac{1}{k}\right)}, \qquad n = \frac{1}{\alpha}\left(\frac{\sigma}{e}\right)^2$$
''')

code(r'''
display(Markdown(pasos_latex(r3)))
''')

md(r'''
**Observaciones de las 10 réplicas** (la tabla muestra el inicio y el final; las 320 filas completas están en el Excel) y **estadísticas de cada réplica**:
''')

code(r'''
display(r3["obs"])
display(r3["resumen"])
''')

md(r'''
**Gráfico 5. Medias acumuladas del tiempo entre fallas.**
''')

code(r'''
grafica_medias_acumuladas(r3)
''')

md(r'''
**Gráfico 6. Distribución de los tiempos entre fallas simulados** frente a la densidad Weibull: se nota la asimetría a la derecha.
''')

code(r'''
grafica_distribucion(r3)
display(Markdown(interpretar(r3)))
''')

# ===========================================================================
md(r'''
## 7. Comparación de métodos y cobertura

**7.1 La misma variable con los tres métodos.** Los tres casos tienen unidades, exactitudes y niveles de variabilidad distintos, así que sus $n$ **no se pueden comparar directamente**. Para aislar el efecto del método, se calcula $n$ para la **producción diaria** (caso 2), con la misma exactitud $e = 50$ hL/día y el mismo $\alpha$, con cada fórmula. Cada fórmula se evalúa con dos desviaciones: la $S$ del piloto (lo que conoce el analista) y la $\sigma$ verdadera con que se generaron los datos. Es la idea del PDF: para el mismo rango deseado, los requerimientos de simulación cambian según lo que se sabe de la distribución (9 920 con $t$ frente a 19 390 con Tchebycheff).
''')

code(r'''
comp = comparar_metodos(r2)
display(comp)
grafica_comparacion(comp, r2)
display(Markdown(texto_comparacion(comp, r2)))
''')

md(r'''
**7.2 ¿Se cumple realmente el $100(1-\alpha)\,\%$?** Con solo 6 o 10 réplicas, el conteo de "Cumple ±e" de cada caso es muy variable. Para verificar cada método, se repite el procedimiento completo **2 000 veces** y se cuenta qué fracción de medias cae dentro de $\mu \pm e$. En el caso 2 cada repetición hace **su propia corrida piloto**, así que también cambia su $n$.
''')

code(r'''
cob = pd.DataFrame([cobertura_mc(r) for r in (r1, r2, r3)]).set_index("Caso")
display(cob)
grafica_cobertura(cob)
''')

code(r'''
def texto_cobertura(cob):
    c = cob["Cobertura simulada"].to_numpy() * 100
    return (f"- **Z (caso 1):** {c[0]:.1f} %, prácticamente el {CONFIANZA:.0%} exigido. Con σ conocida y datos normales la fórmula es exacta.\n"
            f"- **t con piloto (caso 2):** {c[1]:.1f} %. La n depende de la S del piloto ({cob['n usada'].iloc[1]}): "
            "con un piloto de S baja la réplica sale corta y la exactitud se puede perder. Por eso la fórmula es una aproximación "
            "de planificación, y conviene un piloto más largo cuando sea posible.\n"
            f"- **Tchebycheff (caso 3):** {c[2]:.1f} %, muy por encima del {CONFIANZA:.0%}. La cota vale para cualquier distribución, "
            "y por eso es tan conservadora: garantiza la exactitud, pero con muchas más observaciones de las necesarias.")


display(Markdown(texto_cobertura(cob)))
''')

# ===========================================================================
md(r'''
## 8. Verificaciones automáticas

Se comprueban los tamaños de las tablas, los valores finitos y positivos, el redondeo hacia arriba de $n$, los cálculos de medias y desviaciones, y que la corrida piloto sea independiente de las réplicas. Estas pruebas validan el **código**; no validan el modelo contra datos reales de la PEB.
''')

code(r'''
for r in (r1, r2, r3):
    assert r["reps"].shape == (r["R"], r["n"]), f"Tamaño incorrecto en {r['titulo']}"
    assert np.isfinite(r["reps"]).all()
    assert r["n"] >= r["n_raw"] - 1e-9 and r["n"] < r["n_raw"] + 1, "n no está redondeada hacia arriba"
    assert np.allclose(r["acum"][:, -1], r["reps"].mean(axis=1))
    assert np.allclose(r["resumen"]["Media final x̄"], r["obs"].mean().to_numpy())
    assert np.allclose(r["resumen"]["Desv. estándar S"], r["obs"].std(ddof=1).to_numpy())
assert (r3["reps"] > 0).all(), "La Weibull solo toma valores positivos"
assert np.isclose(r2["sigma"], r2["piloto"].std(ddof=1))
assert not np.array_equal(r2["piloto"], r2["reps"][0, :r2["n_piloto"]]), "El piloto debe ser independiente"
assert r1["n"] == 16 or (C1_SIGMA, C1_E) != (2.0, 1.0)
assert r3["n"] == 320 or (C3_FRAC, CONFIANZA) != (0.25, 0.95)
print("✓ Verificaciones superadas.")
print(f"✓ Observaciones: caso 1 = {r1['R']}×{r1['n']}; caso 2 = piloto {r2['n_piloto']} + {r2['R']}×{r2['n']}; caso 3 = {r3['R']}×{r3['n']}.")
''')

# ===========================================================================
md(r'''
## 9. Interfaz interactiva

Elige el **caso**, cambia sus parámetros y presiona **Calcular**. Se recalculan $n$ (con los pasos en LaTeX), las tablas, las gráficas y la cobertura. **Exportar a Excel** genera el archivo con los tres casos y los parámetros que estén cargados en la interfaz.

> En Colab, la interfaz aparece al ejecutar la celda. Si ves texto en lugar de los controles, vuelve a ejecutarla.
''')

code(r'''
_est, _anc = {"description_width": "150px"}, widgets.Layout(width="360px")
w_caso = widgets.ToggleButtons(options=[("Caso 1 · Z", 1), ("Caso 2 · t + piloto", 2), ("Caso 3 · Tchebycheff", 3)], value=1)
w_conf = widgets.Dropdown(options=[("90 %", 0.90), ("95 %", 0.95), ("99 %", 0.99)], value=CONFIANZA,
                          description="Aceptación 1 − α:", style=_est, layout=_anc)
w_seed = widgets.IntText(value=SEMILLA, description="Semilla:", style=_est, layout=_anc)

w1 = {"mu": widgets.FloatText(value=C1_MU, description="μ (mL):", style=_est, layout=_anc),
      "sigma": widgets.FloatText(value=C1_SIGMA, description="σ conocida (mL):", style=_est, layout=_anc),
      "e": widgets.FloatText(value=C1_E, description="Exactitud e (mL):", style=_est, layout=_anc),
      "R": widgets.IntSlider(value=C1_R, min=2, max=30, description="Réplicas R:", style=_est, layout=_anc)}
w2 = {"mu": widgets.FloatText(value=C2_MU, description="μ (hL/día):", style=_est, layout=_anc),
      "sigma_gen": widgets.FloatText(value=C2_SIGMA_GEN, description="σ generadora (hL/día):", style=_est, layout=_anc),
      "e": widgets.FloatText(value=C2_E, description="Exactitud e (hL/día):", style=_est, layout=_anc),
      "n_piloto": widgets.IntSlider(value=C2_NP, min=3, max=60, description="Piloto n':", style=_est, layout=_anc),
      "R": widgets.IntSlider(value=C2_R, min=2, max=30, description="Réplicas R:", style=_est, layout=_anc)}
w3 = {"k": widgets.FloatText(value=C3_K, description="Forma k:", style=_est, layout=_anc),
      "eta": widgets.FloatText(value=C3_ETA, description="Escala η (h):", style=_est, layout=_anc),
      "frac": widgets.FloatSlider(value=C3_FRAC, min=0.05, max=1.0, step=0.05, description="Exactitud e / σ:",
                                  style=_est, layout=_anc),
      "R": widgets.IntSlider(value=C3_R, min=2, max=30, description="Réplicas R:", style=_est, layout=_anc)}
grupos = {1: widgets.VBox(list(w1.values())), 2: widgets.VBox(list(w2.values())), 3: widgets.VBox(list(w3.values()))}
caja = widgets.VBox([grupos[1]])
w_caso.observe(lambda cambio: setattr(caja, "children", [grupos[cambio["new"]]]), names="value")

b_calc = widgets.Button(description="Calcular", button_style="primary", icon="play")
b_xls = widgets.Button(description="Exportar a Excel", button_style="success", icon="download")
mensaje = widgets.Output()
nombres = ["Cálculo de n", "Observaciones", "Resumen", "Gráficas", "Cobertura"]
salidas = [widgets.Output() for _ in nombres]
pestanas = widgets.Tab(children=salidas)
for i, nombre in enumerate(nombres):
    pestanas.set_title(i, nombre)
FUNCIONES = {1: (caso1, w1), 2: (caso2, w2), 3: (caso3, w3)}


def correr_desde_interfaz(c):
    funcion, controles = FUNCIONES[c]
    return funcion(**{k: w.value for k, w in controles.items()}, confianza=w_conf.value, semilla=w_seed.value)


def calcular(_=None):
    mensaje.clear_output()
    for o in salidas:
        o.clear_output()
    try:
        r = correr_desde_interfaz(w_caso.value)
    except ValueError as err:
        with mensaje:
            print(f"⚠ {err}")
        return
    o_n, o_obs, o_res, o_graf, o_cob = salidas
    with o_n:
        if r["caso"] == 2:
            display(r["tabla_piloto"])
        display(Markdown(pasos_latex(r)))
    with o_obs:
        display(r["obs"])
    with o_res:
        display(r["resumen"])
        display(Markdown(interpretar(r)))
    with o_graf:
        grafica_medias_acumuladas(r)
        grafica_distribucion(r)
    with o_cob:
        display(pd.DataFrame([cobertura_mc(r)]).set_index("Caso"))
        if r["caso"] == 2:
            comp_w = comparar_metodos(r)
            display(comp_w)
            grafica_comparacion(comp_w, r)
            display(Markdown(texto_comparacion(comp_w, r)))
    with mensaje:
        print(f"✔ {r['titulo']}: n = {r['n']} por réplica, {r['R']} réplicas, {r['cumplen']} de {r['R']} dentro de ±e.")


def exportar(_=None):
    mensaje.clear_output()
    with mensaje:
        try:
            rr = [correr_desde_interfaz(c) for c in (1, 2, 3)]
        except ValueError as err:
            print(f"⚠ {err}")
            return
        print("Generando el Excel con los tres casos ...")
        descargar(exportar_excel(*rr))


b_calc.on_click(calcular)
b_xls.on_click(exportar)
display(widgets.VBox([
    widgets.HTML("<h3 style='margin:0'>Longitud de las réplicas · PEB</h3>"),
    w_caso, widgets.HBox([caja, widgets.VBox([w_conf, w_seed])]),
    widgets.HBox([b_calc, b_xls]), mensaje, pestanas]))
calcular()
''')

# ===========================================================================
md(r'''
## 10. Exportar a Excel

El archivo reproduce **los mismos datos** del cuaderno y **recalcula todo con fórmulas de Excel**:

| Hoja | Contenido |
|:--|:--|
| Portada | Datos del trabajo e índice de hojas |
| Parámetros | Todos los supuestos, cada uno con un **nombre** (`BOT_SIGMA`, `PROD_E`, `TBF_K`, ...) que usan las fórmulas |
| Cálculo de n | Paso a paso de las tres fórmulas: valor de Python, la misma operación en Excel (`NORM.S.INV`, `T.INV.2T`, `GAMMALN`, `ROUNDUP`) y una columna que comprueba que coinciden |
| Caso1_Datos, Caso2_Piloto, Caso2_Datos, Caso3_Datos | Observaciones de cada réplica; debajo, media, desviación, varianza, mínimo, máximo, error y "Cumple ±e" con fórmulas |
| Caso1_Medias, Caso2_Medias, Caso3_Medias | Medias acumuladas con fórmulas (`AVERAGE` con rango creciente) y el gráfico de convergencia con la banda $\mu \pm e$ |
| Resumen | Una fila por caso: método, $n$, $R$, réplicas dentro de $\pm e$ y cobertura Monte Carlo |
| Comparación de métodos | $n$ de la producción diaria con $Z$, $t$ y Tchebycheff, con fórmulas y gráfico de barras |

Si se cambia un parámetro en la hoja *Parámetros* (por ejemplo $e$), Excel recalcula $n$ y la columna "Cumple ±e". Los datos simulados no cambian, porque son los del cuaderno.
''')

code(r'''
def exportar_excel(r1, r2, r3, ruta=None):
    """Excel con datos, parámetros con nombre, fórmulas de verificación y gráficos nativos."""
    from openpyxl import Workbook
    from openpyxl.chart import BarChart, LineChart, Reference
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter as col
    from openpyxl.workbook.defined_name import DefinedName
    from openpyxl.chart.shapes import GraphicalProperties
    from openpyxl.drawing.line import LineProperties

    cache = {}  # (hoja, celda) -> valor ya calculado en Python, para guardarlo junto a la fórmula

    def fx(ws, fila, columna, formula, valor):
        """Escribe una fórmula y registra su resultado (para que se vea aunque Excel no recalcule)."""
        celda = ws.cell(fila, columna, formula)
        cache[(ws.title, celda.coordinate)] = valor
        return celda

    def escala(lo, hi, marcas=8):
        """Mínimo, máximo y paso 'redondos' para un eje."""
        bruto = (hi - lo) / marcas
        pot = 10 ** math.floor(math.log10(bruto))
        paso = next(m * pot for m in (1, 2, 2.5, 5, 10) if m * pot >= bruto)
        return math.floor(lo / paso) * paso, math.ceil(hi / paso) * paso, paso

    def pulir(ch):
        """Título, leyenda y ejes fuera del área de trazado, y cuadrícula tenue."""
        ch.title.overlay = False
        for eje in (ch.x_axis, ch.y_axis):
            eje.delete = False
            if eje.title is not None:
                eje.title.overlay = False
        if ch.legend is not None:
            ch.legend.overlay = False
        ch.y_axis.majorGridlines.spPr = GraphicalProperties(ln=LineProperties(solidFill="E3E3E3"))

    ruta = ruta or __ARCHIVO_EXCEL__
    wb = Workbook()
    AZ, BLANCO = "257DE0", "FFFFFF"
    cab_font, cab_fill = Font(bold=True, color=BLANCO), PatternFill("solid", fgColor=AZ)
    sec_font, sec_fill = Font(bold=True, color="191919"), PatternFill("solid", fgColor="DCE9FA")
    est_fill = PatternFill("solid", fgColor="F2F2F2")

    def cabecera(ws, fila, valores, c0=1):
        for j, v in enumerate(valores):
            celda = ws.cell(fila, c0 + j, v)
            celda.font, celda.fill = cab_font, cab_fill
            celda.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    def nombrar(nombre, ws, fila, columna):
        wb.defined_names[nombre] = DefinedName(nombre, attr_text=f"'{ws.title}'!${col(columna)}${fila}")

    def anchos(ws, anchos_col):
        for j, a in enumerate(anchos_col, start=1):
            ws.column_dimensions[col(j)].width = a

    # ---------------- Portada ----------------
    ws = wb.active
    ws.title = "Portada"
    lineas = [("Universidad Privada del Valle", True), ("Ingeniería en Ciencia de Datos e Inteligencia de Negocios", False),
              ("Optimización Empresarial III (OPE3S6)", False), ("", False),
              ("Longitud de las réplicas en la simulación de procesos de la PEB", True),
              ("Unidad 6 · 6.2.2 Simulaciones no terminales o de estado estable", False), ("", False),
              (f"Docente: {DOCENTE}", False), (("Integrantes: " if len(INTEGRANTES) > 1 else "Estudiante: ") + ", ".join(INTEGRANTES), False),
              (f"Fecha: {FECHA}", False), ("", False),
              ("Todos los parámetros son supuestos ilustrativos; no son mediciones de la PEB.", False), ("", False),
              ("Hojas", True)]
    hojas_indice = ["Parámetros: supuestos con nombre, usados por las fórmulas",
                    "Cálculo de n: las tres fórmulas paso a paso (Python vs Excel)",
                    "Caso1_Datos / Caso1_Medias: contenido neto por botella (Z)",
                    "Caso2_Piloto / Caso2_Datos / Caso2_Medias: producción diaria (t + piloto)",
                    "Caso3_Datos / Caso3_Medias: tiempo entre fallas (Tchebycheff)",
                    "Resumen: resultados por caso", "Comparación de métodos: n con Z, t y Tchebycheff"]
    for i, (texto, negrita) in enumerate(lineas + [(h, False) for h in hojas_indice], start=2):
        ws.cell(i, 2, texto).font = Font(bold=negrita, size=14 if i == 6 else 11)
    ws.column_dimensions["B"].width = 95

    # ---------------- Parámetros ----------------
    wp = wb.create_sheet("Parámetros")
    cabecera(wp, 1, ["Caso", "Parámetro", "Símbolo", "Valor", "Unidad", "Nombre en fórmulas", "Nota"])
    parametros = [
        ("General", "Nivel de aceptación", "1 − α", r1["confianza"], "proporción", "CONFIANZA", "Supuesto"),
        ("General", "Nivel de significancia", "α", "=1-CONFIANZA", "proporción", "ALFA", "Calculado"),
        ("General", "Semilla", "", r1["semilla"], "", "SEMILLA", "Reproducibilidad"),
        ("Caso 1", "Contenido medio objetivo", "μ", r1["mu"], "mL", "BOT_MU", "Supuesto ilustrativo"),
        ("Caso 1", "Desviación estándar conocida", "σ", r1["sigma"], "mL", "BOT_SIGMA", "Conocida por calibración"),
        ("Caso 1", "Exactitud", "e", r1["e"], "mL", "BOT_E", "Supuesto"),
        ("Caso 1", "Réplicas", "R", r1["R"], "réplicas", "BOT_R", "Configuración"),
        ("Caso 2", "Producción media (solo para generar datos)", "μ", r2["mu"], "hL/día", "PROD_MU", "Supuesto ilustrativo"),
        ("Caso 2", "σ generadora (no la conoce el analista)", "σ", r2["sigma_gen"], "hL/día", "PROD_SIGMA_GEN", "No se usa para calcular n"),
        ("Caso 2", "Exactitud", "e", r2["e"], "hL/día", "PROD_E", "Supuesto"),
        ("Caso 2", "Tamaño de la corrida piloto", "n'", r2["n_piloto"], "días", "PROD_NP", "Configuración"),
        ("Caso 2", "Réplicas", "R", r2["R"], "réplicas", "PROD_R", "Configuración"),
        ("Caso 3", "Weibull: forma", "k", r3["k"], "", "TBF_K", "k > 1: desgaste"),
        ("Caso 3", "Weibull: escala", "η", r3["eta"], "h", "TBF_ETA", "Supuesto ilustrativo"),
        ("Caso 3", "Exactitud como fracción de σ", "e / σ", r3["frac"], "", "TBF_FRAC", "Como el Ejemplo 4.7"),
        ("Caso 3", "Réplicas", "R", r3["R"], "réplicas", "TBF_R", "Configuración"),
    ]
    for i, fila in enumerate(parametros, start=2):
        for j, v in enumerate(fila, start=1):
            wp.cell(i, j, v)
        nombrar(fila[5], wp, i, 4)
    cache[("Parámetros", "D3")] = r1["alfa"]
    anchos(wp, [10, 42, 9, 12, 12, 20, 28])
    wp.freeze_panes = "A2"

    # ---------------- Hojas de datos y medias acumuladas ----------------
    ETIQ = ["Media", "Desviación estándar", "Varianza", "Mínimo", "Máximo", "Error |x̄ − μ|", "Cumple ±e"]

    def hoja_datos(nombre, r, mu_n, e_n):
        ws = wb.create_sheet(nombre)
        n, R = r["n"], r["R"]
        cabecera(ws, 1, ["Iteración"] + [f"Réplica {j}" for j in range(1, R + 1)])
        for i in range(n):
            ws.cell(i + 2, 1, i + 1)
            for j in range(R):
                ws.cell(i + 2, j + 2, float(r["reps"][j, i])).number_format = "0.00"
        f0 = n + 3
        for k, etiqueta in enumerate(ETIQ):
            c = ws.cell(f0 + k, 1, etiqueta)
            c.font, c.fill = Font(bold=True), est_fill
        for j in range(R):
            L = col(j + 2)
            rango = f"{L}2:{L}{n + 1}"
            x = r["reps"][j]
            error = abs(x.mean() - r["mu"])
            formulas = [(f"=AVERAGE({rango})", x.mean()), (f"=_xlfn.STDEV.S({rango})", x.std(ddof=1)),
                        (f"=_xlfn.VAR.S({rango})", x.var(ddof=1)), (f"=MIN({rango})", x.min()), (f"=MAX({rango})", x.max()),
                        (f"=ABS({L}{f0}-{mu_n})", error), (f'=IF({L}{f0 + 5}<={e_n},"Sí","No")', "Sí" if error <= r["e"] else "No")]
            for k, (formula, valor) in enumerate(formulas):
                c = fx(ws, f0 + k, j + 2, formula, valor)
                c.fill = est_fill
                c.number_format = "0.0000"
        anchos(ws, [20] + [12] * R)
        ws.freeze_panes = "B2"
        return ws, f0

    def hoja_medias(nombre, r, ws_datos, mu_n, e_n, titulo):
        ws = wb.create_sheet(nombre)
        n, R = r["n"], r["R"]
        cabecera(ws, 1, ["Iteración"] + [f"Réplica {j}" for j in range(1, R + 1)] + ["μ", "μ − e", "μ + e"])
        for i in range(n):
            f = i + 2
            ws.cell(f, 1, i + 1)
            for j in range(R):
                L = col(j + 2)
                fx(ws, f, j + 2, f"=AVERAGE('{ws_datos.title}'!{L}$2:{L}{f})", r["acum"][j, i]).number_format = "0.00"
            fx(ws, f, R + 2, f"={mu_n}", r["mu"]).number_format = "0.00"
            fx(ws, f, R + 3, f"={mu_n}-{e_n}", r["mu"] - r["e"]).number_format = "0.00"
            fx(ws, f, R + 4, f"={mu_n}+{e_n}", r["mu"] + r["e"]).number_format = "0.00"
        anchos(ws, [11] + [11] * (R + 3))
        ws.freeze_panes = "B2"
        ch = LineChart()
        ch.title = f"{titulo}\nGris: media acumulada de cada réplica · Negra discontinua: μ · Azul: μ − e y μ + e"
        ch.height, ch.width = 11, 24
        ch.y_axis.title, ch.x_axis.title = f"Media acumulada ({r['unidad']})", "Iteración"
        ch.add_data(Reference(ws, min_col=2, min_row=1, max_col=R + 4, max_row=n + 1), titles_from_data=True)
        ch.set_categories(Reference(ws, min_col=1, min_row=2, max_row=n + 1))
        for k, s in enumerate(ch.series):
            s.smooth = False
            s.marker.symbol = "none"
            lp = s.graphicalProperties.line
            if k < R:
                lp.solidFill, lp.width = "A3A3A3", 12700
            elif k == R:
                lp.solidFill, lp.width, lp.dashStyle = "191919", 19050, "dash"
            else:
                lp.solidFill, lp.width = AZ, 19050
        desde = min(n - 1, max(0, n // 25))
        tramo = r["acum"][:, desde:]
        lo, hi = min(tramo.min(), r["mu"] - r["e"]), max(tramo.max(), r["mu"] + r["e"])
        y_min, y_max, paso = escala(lo, hi)
        ch.y_axis.scaling.min, ch.y_axis.scaling.max, ch.y_axis.majorUnit = y_min, y_max, paso
        ch.y_axis.number_format = "0" if paso >= 1 else "0.0"
        ch.x_axis.tickLblSkip = max(1, math.ceil(n / 16))
        ch.x_axis.tickMarkSkip = ch.x_axis.tickLblSkip
        ch.legend = None  # Excel ignora legendEntry/delete en archivos de openpyxl: la clave va en el título
        pulir(ch)
        ws.add_chart(ch, f"{col(R + 6)}2")

    ws1, f1 = hoja_datos("Caso1_Datos", r1, "BOT_MU", "BOT_E")
    hoja_medias("Caso1_Medias", r1, ws1, "BOT_MU", "BOT_E", "Caso 1 · Contenido neto por botella: medias acumuladas")

    wpil = wb.create_sheet("Caso2_Piloto")
    cabecera(wpil, 1, ["Día piloto", "Producción (hL/día)"])
    npil = r2["n_piloto"]
    for i, v in enumerate(r2["piloto"], start=2):
        wpil.cell(i, 1, i - 1)
        wpil.cell(i, 2, float(v)).number_format = "0.00"
    fp = npil + 3
    pil = r2["piloto"]
    for k, (etiqueta, formula, valor) in enumerate([
            ("n' (conteo)", f"=COUNT(B2:B{npil + 1})", npil), ("Media piloto", f"=AVERAGE(B2:B{npil + 1})", pil.mean()),
            ("S piloto", f"=_xlfn.STDEV.S(B2:B{npil + 1})", pil.std(ddof=1)), ("Varianza piloto", f"=_xlfn.VAR.S(B2:B{npil + 1})", pil.var(ddof=1))]):
        wpil.cell(fp + k, 1, etiqueta).font = Font(bold=True)
        fx(wpil, fp + k, 2, formula, valor).number_format = "0.0000"
    nombrar("PROD_S_PILOTO", wpil, fp + 2, 2)
    anchos(wpil, [18, 20])
    ws2, f2 = hoja_datos("Caso2_Datos", r2, "PROD_MU", "PROD_E")
    hoja_medias("Caso2_Medias", r2, ws2, "PROD_MU", "PROD_E", "Caso 2 · Producción diaria: medias acumuladas")
    ws3, f3 = hoja_datos("Caso3_Datos", r3, "TBF_MU", "TBF_E")
    hoja_medias("Caso3_Medias", r3, ws3, "TBF_MU", "TBF_E", "Caso 3 · Tiempo entre fallas: medias acumuladas")

    # ---------------- Cálculo de n ----------------
    wn = wb.create_sheet("Cálculo de n", 2)
    cabecera(wn, 1, ["Concepto", "Símbolo", "Valor (Python)", "Fórmula de Excel", "¿Coincide?"])
    a = r1["alfa"]
    bloques = [
        ("Caso 1 · Contenido neto por botella · Z (σ conocida)", [
            ("Valor crítico Z", "Z(α/2)", r1["crit"], "=_xlfn.NORM.S.INV(1-ALFA/2)", "BOT_Z"),
            ("n sin redondear", "(σ·Z/e)²", r1["n_raw"], "=(BOT_SIGMA*BOT_Z/BOT_E)^2", "BOT_NRAW"),
            ("Longitud de la réplica", "n", r1["n"], "=ROUNDUP(ROUND(BOT_NRAW,9),0)", "BOT_N")]),
        ("Caso 2 · Producción diaria · t de Student (σ desconocida, piloto)", [
            ("Desviación del piloto", "S", r2["sigma"], "=PROD_S_PILOTO", "PROD_S"),
            ("Valor crítico t", "t(α/2, n'−1)", r2["crit"], "=_xlfn.T.INV.2T(ALFA,PROD_NP-1)", "PROD_T"),
            ("n sin redondear", "(S·t/e)²", r2["n_raw"], "=(PROD_S*PROD_T/PROD_E)^2", "PROD_NRAW"),
            ("Longitud de la réplica", "n", r2["n"], "=ROUNDUP(ROUND(PROD_NRAW,9),0)", "PROD_N")]),
        ("Caso 3 · Tiempo entre fallas · Tchebycheff (Weibull)", [
            ("Media Weibull", "μ = η·Γ(1+1/k)", r3["mu"], "=TBF_ETA*EXP(GAMMALN(1+1/TBF_K))", "TBF_MU"),
            ("Desviación Weibull", "σ", r3["sigma"], "=TBF_ETA*SQRT(EXP(GAMMALN(1+2/TBF_K))-EXP(GAMMALN(1+1/TBF_K))^2)", "TBF_SIGMA"),
            ("Exactitud", "e = (e/σ)·σ", r3["e"], "=TBF_FRAC*TBF_SIGMA", "TBF_E"),
            ("n sin redondear", "(1/α)(σ/e)²", r3["n_raw"], "=(1/ALFA)*(TBF_SIGMA/TBF_E)^2", "TBF_NRAW"),
            ("Longitud de la réplica", "n", r3["n"], "=ROUNDUP(ROUND(TBF_NRAW,9),0)", "TBF_N")]),
    ]
    f = 2
    for titulo, filas in bloques:
        for j in range(1, 6):
            wn.cell(f, j).fill = sec_fill
        wn.cell(f, 1, titulo).font = sec_font
        f += 1
        for concepto, simbolo, valor, formula, nombre in filas:
            wn.cell(f, 1, concepto)
            wn.cell(f, 2, simbolo)
            wn.cell(f, 3, float(valor)).number_format = "0.0000"
            fx(wn, f, 4, formula, float(valor)).number_format = "0.0000"
            fx(wn, f, 5, f'=IF(ABS(D{f}-C{f})<=1E-6*MAX(1,ABS(C{f})),"✓","✗")', "✓").alignment = Alignment(horizontal="center")
            nombrar(nombre, wn, f, 4)
            f += 1
        f += 1
    anchos(wn, [30, 16, 16, 16, 12])
    wn.freeze_panes = "A2"

    # ---------------- Resumen ----------------
    wr = wb.create_sheet("Resumen")
    cabecera(wr, 1, ["Caso", "Variable", "Distribución", "Método", "n por réplica", "Réplicas R", "Observaciones",
                     "Media de las medias", "μ", "Réplicas dentro de ±e", "Cobertura Monte Carlo"])
    for i, (r, ws_d, f0, prefijo) in enumerate([(r1, ws1, f1, "BOT"), (r2, ws2, f2, "PROD"), (r3, ws3, f3, "TBF")], start=2):
        ultima = col(r["R"] + 1)
        cob_r = cobertura_mc(r)["Cobertura simulada"]
        valores = [r["titulo"].split(" · ")[0], r["variable"] + f" ({r['unidad']})", r["dist"], r["metodo"],
                   f"={prefijo}_N", f"={prefijo}_R", f"=COUNT('{ws_d.title}'!B2:{ultima}{r['n'] + 1})",
                   f"=AVERAGE('{ws_d.title}'!B{f0}:{ultima}{f0})", f"={prefijo}_MU",
                   f"=COUNTIF('{ws_d.title}'!B{f0 + 6}:{ultima}{f0 + 6},\"Sí\")", cob_r]
        calculados = {5: r["n"], 6: r["R"], 7: r["R"] * r["n"], 8: r["resumen"]["Media final x̄"].mean(), 9: r["mu"], 10: r["cumplen"]}
        for j, v in enumerate(valores, start=1):
            c = fx(wr, i, j, v, calculados[j]) if j in calculados else wr.cell(i, j, v)
            c.number_format = "0.00%" if j == 11 else ("0.00" if j in (8, 9) else "0")
    wr.cell(6, 1, "La cobertura Monte Carlo se calculó en el cuaderno con "
                  f"{SIMULACIONES_COBERTURA} repeticiones de cada procedimiento.").font = Font(italic=True, color="666666")
    anchos(wr, [10, 30, 13, 14, 13, 11, 14, 18, 11, 18, 20])

    # ---------------- Comparación de métodos ----------------
    wc = wb.create_sheet("Comparación de métodos")
    wc.cell(1, 1, f"Producción diaria: n necesaria para ±e = {r2['e']:g} hL/día según el método").font = Font(bold=True, size=12)
    wc.cell(2, 1, "Desviaciones: S del piloto =").font = Font(italic=True)
    fx(wc, 2, 2, "=PROD_S", r2["sigma"]).number_format = "0.00"
    wc.cell(2, 3, "σ verdadera =").font = Font(italic=True)
    fx(wc, 2, 4, "=PROD_SIGMA_GEN", r2["sigma_gen"]).number_format = "0.00"
    cabecera(wc, 4, ["Método", "Valor crítico", "n sin redondear (S piloto)", "n con S del piloto",
                     "n sin redondear (σ verdadera)", "n con σ verdadera"])
    filas_c = [
        ("Z (normal, σ conocida)", "=_xlfn.NORM.S.INV(1-ALFA/2)", "=(PROD_S*B{f}/PROD_E)^2", "=(PROD_SIGMA_GEN*B{f}/PROD_E)^2"),
        ("t de Student (normal, σ estimada)", "=PROD_T", "=(PROD_S*B{f}/PROD_E)^2", "=(PROD_SIGMA_GEN*B{f}/PROD_E)^2"),
        ("Tchebycheff (cualquier distribución)", "—", "=(1/ALFA)*(PROD_S/PROD_E)^2", "=(1/ALFA)*(PROD_SIGMA_GEN/PROD_E)^2"),
    ]
    a2, e2, S2, G2 = r2["alfa"], r2["e"], r2["sigma"], r2["sigma_gen"]
    z2 = stats.norm.ppf(1 - a2 / 2)
    crudos = [(z2, (S2 * z2 / e2) ** 2, (G2 * z2 / e2) ** 2), (r2["crit"], (S2 * r2["crit"] / e2) ** 2, (G2 * r2["crit"] / e2) ** 2),
              (None, (S2 / e2) ** 2 / a2, (G2 / e2) ** 2 / a2)]
    for i, ((m, cr, n_s, n_g), (vc, vs, vg)) in enumerate(zip(filas_c, crudos), start=5):
        wc.cell(i, 1, m)
        (fx(wc, i, 2, cr, vc) if vc is not None else wc.cell(i, 2, cr)).number_format = "0.0000"
        fx(wc, i, 3, n_s.format(f=i), vs).number_format = "0.00"
        fx(wc, i, 4, f"=ROUNDUP(ROUND(C{i},9),0)", _techo(vs)).number_format = "0"
        fx(wc, i, 5, n_g.format(f=i), vg).number_format = "0.00"
        fx(wc, i, 6, f"=ROUNDUP(ROUND(E{i},9),0)", _techo(vg)).number_format = "0"
    anchos(wc, [36, 14, 18, 14, 20, 16])
    bc = BarChart()
    bc.type, bc.title, bc.height, bc.width = "bar", "Longitud de la réplica n según el método", 8, 22
    bc.add_data(Reference(wc, min_col=4, min_row=4, max_row=7), titles_from_data=True)
    bc.add_data(Reference(wc, min_col=6, min_row=4, max_row=7), titles_from_data=True)
    bc.set_categories(Reference(wc, min_col=1, min_row=5, max_row=7))
    for serie, color in zip(bc.series, (AZ, "F47230")):
        serie.graphicalProperties.solidFill = color
        serie.graphicalProperties.line.solidFill = color
    bc.x_axis.scaling.orientation = "maxMin"
    bc.y_axis.crosses = "max"
    bc.y_axis.title = "Longitud de la réplica n (días)"
    bc.legend.position = "b"
    pulir(bc)
    wc.add_chart(bc, "A10")

    wb.save(ruta)
    faltan = incrustar_valores(ruta, cache)
    if faltan:
        print(f"⚠ {faltan} fórmula(s) quedaron sin valor guardado; se verán al habilitar la edición en Excel.")
    return ruta


# Celda con fórmula y sin resultado. openpyxl la escribe como <v/>, <v /> o <v></v> según tenga
# o no instalada la librería lxml (Colab sí la tiene), o puede omitir <v>: se aceptan todas.
FORMULA_SIN_VALOR = r'<c r="([A-Z]+[0-9]+)"([^>]*)><f([^>]*)>([^<]*)</f>(?:<v\s*/>|<v>\s*</v>)?</c>'


def incrustar_valores(ruta, cache):
    """Guarda en el .xlsx el resultado de cada fórmula, como hace Excel al guardar.

    openpyxl escribe las fórmulas sin resultado. Excel las recalcula al abrir, pero en la
    Vista protegida (archivos descargados de internet o de un correo), en Google Drive y en
    otros visores no se recalcula nada, y las celdas se verían vacías. Devuelve cuántas
    fórmulas quedaron sin valor.
    """
    import html
    import re
    import zipfile
    from xml.sax.saxutils import escape

    with zipfile.ZipFile(ruta) as z:
        partes = [(info, z.read(info.filename)) for info in z.infolist()]
    contenido = {info.filename: datos for info, datos in partes}
    atributos = lambda etiqueta: dict(re.findall(r'([\w:]+)="([^"]*)"', etiqueta))
    destinos = {a["Id"]: html.unescape(a["Target"]).lstrip("/") for a in map(atributos, re.findall(
        r"<Relationship [^>]*>", contenido["xl/_rels/workbook.xml.rels"].decode()))}
    hojas = {html.unescape(a["name"]): destinos[a["r:id"]] for a in map(atributos, re.findall(
        r"<sheet [^>]*>", contenido["xl/workbook.xml"].decode()))}
    por_hoja = {}
    for (hoja, celda), valor in cache.items():
        por_hoja.setdefault(hojas[hoja], {})[celda] = valor

    def con_valor(valores):
        def reemplazar(m):
            celda, attrs, f_attrs, formula = m.groups()
            attrs = re.sub(r'\s+t="[^"]*"', "", attrs)  # el tipo lo define el valor que se guarda
            if celda not in valores:
                return m.group(0)
            v = valores[celda]
            if isinstance(v, str):
                return f'<c r="{celda}"{attrs} t="str"><f{f_attrs}>{formula}</f><v>{escape(v)}</v></c>'
            return f'<c r="{celda}"{attrs}><f{f_attrs}>{formula}</f><v>{float(v)!r}</v></c>'
        return reemplazar

    faltan = 0
    for camino, valores in por_hoja.items():
        xml = re.sub(FORMULA_SIN_VALOR, con_valor(valores),
                     contenido[camino].decode("utf-8"))
        faltan += len(re.findall(FORMULA_SIN_VALOR, xml))
        contenido[camino] = xml.encode("utf-8")
    with zipfile.ZipFile(ruta, "w", zipfile.ZIP_DEFLATED) as z:
        for info, _ in partes:
            z.writestr(info, contenido[info.filename])
    return faltan


def descargar(ruta):
    """En Colab descarga el archivo; fuera de Colab indica su nombre."""
    try:
        from google.colab import files
        files.download(ruta)
        print(f"Descargando {ruta} ...")
    except ImportError:
        print(f"Archivo guardado como: {ruta}")


descargar(exportar_excel(r1, r2, r3))
''')

# ===========================================================================
md(r'''
## 11. Conclusiones

1. **La longitud de la réplica depende de lo que se sabe de la variable.** Con la misma exactitud, la producción diaria necesita pocos días con $Z$ (σ conocida), algunos más con $t$ (σ estimada con un piloto) y muchos más con Tchebycheff (sin suponer normalidad). Conocer la distribución y la variabilidad de un proceso **ahorra tiempo de simulación**.
2. **La exactitud manda.** $n$ crece con el cuadrado de $\sigma/e$: pedir el doble de exactitud cuadruplica la longitud de la réplica.
3. **La $t$ con piloto es una aproximación de planificación.** Su $n$ depende de la $S$ del piloto. La verificación Monte Carlo muestra que, con pilotos de $S$ baja, la réplica queda corta; un piloto más largo reduce ese riesgo.
4. **Tchebycheff es la opción segura cuando la variable no es normal,** como el tiempo entre fallas de la llenadora, pero es muy conservadora: garantiza mucho más que el $100(1-\alpha)\,\%$ pedido.
5. **Para la PEB:** el procedimiento permite dimensionar simulaciones del contenido neto (control del llenado), de la producción diaria (metas y programación) y de la confiabilidad de la llenadora (mantenimiento preventivo). Antes de usar los resultados para decidir, hay que reemplazar los supuestos ilustrativos por parámetros estimados con registros reales y validar cada distribución con pruebas de bondad de ajuste.

**Fuentes:** presentación de la Unidad 6 (6.2.2.1 Longitud de las réplicas), Optimización Empresarial III, Univalle; García Dunna, E., García Reyes, H. y Cárdenas Barrón, L. E. (2013). *Simulación y análisis de sistemas con ProModel* (2.ª ed.). Pearson. Desarrollo numérico y gráficos: elaboración propia con datos simulados.
''')

# ===========================================================================
reemplazos = {"__INTEGRANTES__": repr(INTEGRANTES), "__DOCENTE__": repr(DOCENTE),
              "__FECHA__": repr(FECHA), "__ARCHIVO_EXCEL__": repr(ARCHIVO_EXCEL)}
for c in celdas:
    for k, v in reemplazos.items():
        c.source = c.source.replace(k, v)

nb = nbf.v4.new_notebook(cells=celdas)
nb.metadata = {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
               "language_info": {"name": "python"}, "colab": {"provenance": [], "toc_visible": True}}
CARPETA.mkdir(exist_ok=True)
nbf.write(nb, CARPETA / f"{NOMBRE}.ipynb")
print(f"Notebook escrito en {CARPETA / f'{NOMBRE}.ipynb'}")

# Copia ejecutada; el Excel que produce el notebook se copia como entregable
ejecutado = nbf.reads(nbf.writes(nb), as_version=4)
tmp = Path(tempfile.mkdtemp(prefix="nb_peb_"))
try:
    nbclient.NotebookClient(ejecutado, timeout=900, kernel_name="python3",
                            resources={"metadata": {"path": str(tmp)}}).execute()
    errores = [o for c in ejecutado.cells for o in c.get("outputs", []) if o.get("output_type") == "error"]
    if errores:
        raise SystemExit(f"La ejecución produjo {len(errores)} error(es): {errores[0]['ename']}: {errores[0]['evalue']}")
    import re
    import zipfile
    with zipfile.ZipFile(tmp / ARCHIVO_EXCEL) as z:
        hojas_xml = [z.read(n).decode() for n in z.namelist() if n.startswith("xl/worksheets/sheet")]
    vacias = sum(len(re.findall(r"<f[^>]*>[^<]*</f>(?:<v\s*/>|<v>\s*</v>)?</c>", x)) for x in hojas_xml)
    formulas = sum(x.count("</f>") for x in hojas_xml)
    if vacias or not formulas:
        raise SystemExit(f"El Excel tiene {vacias} fórmula(s) sin valor guardado (de {formulas}).")
    print(f"Excel: {formulas} fórmulas, todas con su valor guardado.")
    shutil.copy(tmp / ARCHIVO_EXCEL, CARPETA / ARCHIVO_EXCEL)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
nbf.write(ejecutado, CARPETA / f"{NOMBRE}_con_resultados.ipynb")
print(f"Copia con resultados escrita en {CARPETA / f'{NOMBRE}_con_resultados.ipynb'}")
print(f"Excel escrito en {CARPETA / ARCHIVO_EXCEL}")
