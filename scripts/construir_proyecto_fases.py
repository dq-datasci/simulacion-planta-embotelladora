"""Proyecto final PEB · Fases I a IV de la guía del docente (rúbrica del proyecto de simulación).

Uso:  uv run python scripts/construir_proyecto_fases.py [--sin-notebook] [--sin-pdf]

Corre todo el análisis una vez (con caché de réplicas en simulacion_final/proyecto/cache/, que se
invalida sola si cambia el modelo) y construye en simulacion_final/proyecto/:
  - resultados_proyecto.json y figuras/*.png
  - PEB_Proyecto_Fases_I_a_IV.xlsx          (fórmulas que recalculan + valor guardado)
  - PEB_Informe_Proyecto_Final.docx (+ .pdf si se puede convertir)
  - PEB_Proyecto_Fases_I_a_IV.ipynb y su copia ejecutada _con_resultados.ipynb
Solo LEE simulacion_final/src/modelo_peb.py y simulacion_final/datos_entrada/.
"""
import csv
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
SF = RAIZ / "simulacion_final"
SRC = SF / "src" / "modelo_peb.py"
DATOS = SF / "datos_entrada"
PROY = SF / "proyecto"
FIG = PROY / "figuras"
CACHE = PROY / "cache"
for d in (PROY, FIG, CACHE):
    d.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(SF / "src"))
import modelo_peb as C  # noqa: E402

ESTUDIANTE = "David Andrés Quintela Saavedra"
DOCENTE = "Ing. Eddy Vega Escobar"
MATERIA = "Optimización Empresarial III (OPE3S6)"
FECHA = "9 de diciembre de 2026"
R = 15

# ===========================================================================================
# NÚCLEO: el mismo código se ejecuta aquí y se incrusta en el notebook (resultados idénticos)
# ===========================================================================================
NUCLEO = r'''
import math
import numpy as np
from scipy import stats

ALFA = 0.05                 # nivel de significancia (confianza 95 %)
SEMILLA_FASE1 = 2026        # semilla de la Fase I (distinta de la del simulador)
N_DATOS = 1000              # tiempos por archivo
CLAVES = ["tbfLlen", "repLlen", "repLav", "repPal", "viaje", "carga"]
ARCHIVOS = {"tbfLlen": "llenadora_tiempo_entre_fallas.csv", "repLlen": "llenadora_tiempo_reparacion.csv",
            "repLav": "lavadora_tiempo_reparacion.csv", "repPal": "paletizadora_despeje_atascos.csv",
            "viaje": "montacargas_tiempo_viaje.csv", "carga": "despacho_tiempo_carga.csv"}
CORTOS = ["Despaletizadora", "Lavadora", "Inspector EBI", "Llenadora", "Pasteurizador",
          "Etiquetadora", "Inspector FBI", "Encajonadora", "Paletizadora"]
COSTOS = dict(costo_A=48000.0, extra_B=3600.0, extra_E=7200.0, margen_caja=24.0, cajas_lote=80)


def generadores(C):
    """Métodos de la U5 sobre el generador BBS (igual que scripts/generar_datos_entrada.py)."""
    return {"tbfLlen": lambda g: C.Gen.weibull(g, 1.6, 150),          # transformada inversa
            "repLlen": lambda g: C.Gen.loglogistica(g, 2.71, 10.68),  # transformada inversa
            "repLav": lambda g: C.Gen.lognormal(g, 15, 6),            # Box-Muller + exp
            "repPal": lambda g: C.Gen.triangular(g, 1, 3, 8),         # inversa por tramos
            "viaje": lambda g: C.Gen.erlang(g, 2, 1.8),               # convolución
            "carga": lambda g: C.Gen.normal(g, 11.97, 1.01)}          # Box-Muller


def generar_datos(C, semilla=SEMILLA_FASE1, n=N_DATOS):
    gen, datos = generadores(C), {}
    for j, k in enumerate(CLAVES):
        g = C.BBS(C.semilla_corriente(0, 50 + j, semilla))     # una corriente BBS por archivo
        datos[k] = [round(gen[k](g), 4) for _ in range(n)]
    return datos


def dist_teorica(k):
    """La distribución teórica de cada archivo, como objeto de scipy."""
    if k == "tbfLlen":
        return stats.weibull_min(c=1.6, scale=150)
    if k == "repLlen":
        return stats.fisk(c=2.71, scale=10.68)                  # log-logística
    if k == "repLav":
        s2 = math.log(1 + (6 / 15) ** 2)
        return stats.lognorm(s=math.sqrt(s2), scale=math.exp(math.log(15) - s2 / 2))
    if k == "repPal":
        return stats.triang(c=(3 - 1) / (8 - 1), loc=1, scale=7)
    if k == "viaje":
        return stats.gamma(a=2, scale=0.9)                       # Erlang k = 2, media 1,8
    return stats.norm(11.97, 1.01)


def bondad_ajuste(x, dist, k=20, alfa=ALFA):
    """Kolmogorov-Smirnov y Chi-cuadrada con k clases equiprobables (parámetros conocidos: gl = k − 1)."""
    x = np.asarray(x, float)
    n = len(x)
    D, p_ks = stats.kstest(x, dist.cdf)
    D_crit = 1.36 / math.sqrt(n)
    bordes = dist.ppf(np.linspace(0, 1, k + 1))
    obs = np.bincount(np.searchsorted(bordes[1:-1], x, side="right"), minlength=k)
    esp = n / k
    chi2 = float(((obs - esp) ** 2 / esp).sum())
    gl = k - 1
    chi2_crit = float(stats.chi2.ppf(1 - alfa, gl))
    p_chi = float(stats.chi2.sf(chi2, gl))
    return dict(D=float(D), D_crit=D_crit, p_ks=float(p_ks), ks_ok=bool(D < D_crit),
                k=k, gl=gl, esperada=esp, chi2=chi2, chi2_crit=chi2_crit, p_chi=p_chi, chi_ok=bool(chi2 < chi2_crit),
                observadas=obs.tolist())


def ic(x, alfa=ALFA):
    """IC t-Student y de Tchebycheff para la media de r réplicas independientes."""
    x = np.asarray(x, float)
    r = len(x)
    m, S = float(x.mean()), float(x.std(ddof=1))
    t = float(stats.t.ppf(1 - alfa / 2, r - 1))
    ht, hc = t * S / math.sqrt(r), S / math.sqrt(r * alfa)
    return dict(r=r, media=m, S=S, t=t, h_t=ht, lo_t=m - ht, hi_t=m + ht, h_tch=hc, lo_tch=m - hc, hi_tch=m + hc)


def r_necesario(S, e, r, alfa=ALFA):
    """r* = (t·S/e)² con la t de r − 1 gl; Tchebycheff: r* = S²/(α·e²)."""
    t = float(stats.t.ppf(1 - alfa / 2, r - 1))
    rt, rc = (t * S / e) ** 2, S ** 2 / (alfa * e ** 2)
    return dict(e=e, t=t, r_t=rt, r_t_entero=math.ceil(round(rt, 9)), r_tch=rc, r_tch_entero=math.ceil(round(rc, 9)),
                cumple=bool(math.ceil(round(rt, 9)) <= r))


def shapiro(x, alfa=ALFA):
    W, p = stats.shapiro(x)
    return dict(W=float(W), p=float(p), normal=bool(p > alfa))


def solapan(a, b):
    return bool(a["lo_t"] <= b["hi_t"] and b["lo_t"] <= a["hi_t"])


def welch(a, b):
    t, p = stats.ttest_ind(a, b, equal_var=False)
    return dict(t=float(t), p=float(p), difiere=bool(p < ALFA))


def pareada(a, b, alfa=ALFA):
    """Diferencia pareada b − a (números aleatorios comunes): IC t de la media de d_j."""
    d = np.asarray(b, float) - np.asarray(a, float)
    res = ic(d, alfa)
    res["d"] = d.tolist()
    res["significativa"] = bool(res["lo_t"] > 0 or res["hi_t"] < 0)
    return res


def fila(x):
    """Una réplica como fila plana para las tablas."""
    f = dict(replica=x["replica"], lotes=x["lotes"], cajas=x["cajas"], hl=x["hl"], oee=x["oee"],
             paradas=x["paradasLlenadora"], minParada=x["minParadaLlenadora"])
    for n, m in zip(CORTOS, x["maquinas"]):
        f["rho_" + n] = m["rho"]
    f["rho_Montacargas internos"] = x["usoMontInt"]
    f["rho_Despacho"] = x["usoDespacho"]
    f.update(Lq_llen=x["lqLlenadora"], Wq_llen=x["wqLlenadora"], Lq_cam=x["colaMedia"], Wq_cam=x["esperaCamion"],
             colaMax=x["colaMax"], camiones=x["camionesAtendidos"])
    return f


def tabla_areas(res):
    """Promedio de las r réplicas por área: ρ, % sin cajas, % bloqueada, % en falla, Lq y Wq de su cola de entrada."""
    filas = []
    for i, n in enumerate(CORTOS):
        ms = [x["maquinas"][i] for x in res]
        filas.append(dict(area=n, rho=np.mean([m["rho"] for m in ms]),
                          sin_cajas=np.mean([m["pct"][1] for m in ms]), bloqueada=np.mean([m["pct"][2] for m in ms]),
                          falla=np.mean([m["pct"][3] for m in ms]),
                          Lq=np.mean([m["Lq"] for m in ms]), Wq=np.mean([m["Wq"] for m in ms]),
                          unidad="cajas"))
    filas.append(dict(area="Montacargas internos", rho=np.mean([x["usoMontInt"] for x in res]),
                      sin_cajas=None, bloqueada=None, falla=None, Lq=None, Wq=None, unidad="pallets"))
    filas.append(dict(area="Despacho (andenes)", rho=np.mean([x["usoDespacho"] for x in res]),
                      sin_cajas=None, bloqueada=None, falla=None, Lq=np.mean([x["colaMedia"] for x in res]),
                      Wq=np.mean([x["esperaCamion"] for x in res]), unidad="camiones"))
    for f in filas:
        for k in ("rho", "sin_cajas", "bloqueada", "falla", "Lq", "Wq"):
            if f[k] is not None:
                f[k] = float(f[k])
    return filas


def costos(ic_lotes, difs, c=COSTOS):
    """Costo por lote, costo por lote adicional y beneficio neto incremental (con el rango del IC pareado)."""
    ml = c["margen_caja"] * c["cajas_lote"]
    extra = dict(A=0.0, B=c["extra_B"], E=c["extra_E"], BE=c["extra_B"] + c["extra_E"])
    out = {}
    for k, ick in ic_lotes.items():
        costo = c["costo_A"] + extra[k]
        f = dict(costo_turno=costo, extra=extra[k], lotes=ick["media"], costo_por_lote=costo / ick["media"])
        if k != "A":
            d = difs[k + "-A"]
            f.update(delta=d["media"], delta_lo=d["lo_t"], delta_hi=d["hi_t"],
                     costo_lote_adicional=extra[k] / d["media"],
                     beneficio=d["media"] * ml - extra[k], beneficio_lo=d["lo_t"] * ml - extra[k],
                     beneficio_hi=d["hi_t"] * ml - extra[k])
        out[k] = f
    return out
'''
exec(NUCLEO, globals())

ESCENARIOS = {  # nombre interno: (etiqueta, clave del modelo, extra)
    "A": ("A · Operación actual", "base", None),
    "B": ("B · Mantenimiento preventivo de la llenadora", "preventivo", None),
    "E": ("E · Llenadora a 55 cajas/min", "velocidad", None),
    "BE": ("B+E · Ambas mejoras (análisis adicional)", "base", {"velLlenadora": 55, "llenadoraEta": 270}),
}
HASH_MODELO = hashlib.sha1(SRC.read_bytes()).hexdigest()[:12]


def bo(x, d=2):
    """Número en formato boliviano: punto de miles y coma decimal."""
    if x is None:
        return "—"
    s = f"{x:,.{d}f}"
    return s.replace(",", "§").replace(".", ",").replace("§", ".")


def pct(x, d=1):
    return bo(100 * x, d) + " %"


# ----------------------------------------------------------------------------- simulación con caché
def simular(nombre, clave, r, extra=None, desde=0):
    """Réplicas desde..r−1 del escenario; se guardan en disco una por una (el equipo puede apagarse)."""
    ident = hashlib.sha1(json.dumps([clave, extra and {k: (len(v) if isinstance(v, list) else v)
                                                        for k, v in extra.items()}], sort_keys=True, default=str)
                         .encode()).hexdigest()[:8]
    if extra and "empiricos" in extra:
        ident += hashlib.sha1(json.dumps(extra["empiricos"], sort_keys=True).encode()).hexdigest()[:6]
    ruta = CACHE / f"{nombre}_{clave}_{ident}_{HASH_MODELO}.json"
    guardadas = json.loads(ruta.read_text()) if ruta.exists() else {}
    res = []
    for j in range(desde, r):
        if str(j) not in guardadas:
            x = C.Modelo(replica=j, parametros=C.parametros_escenario(clave, extra)).correr()
            x.pop("serieHora", None)
            guardadas[str(j)] = x
            ruta.write_text(json.dumps(guardadas))
            print(f"    {nombre}: réplica {j + 1}/{r}", flush=True)
        res.append(guardadas[str(j)])
    return res


def leer_csv(archivo):
    with open(DATOS / archivo, encoding="utf-8") as f:
        return [float(row["tiempo_min"]) for row in csv.DictReader(f)]


# ----------------------------------------------------------------------------- análisis
def analizar():
    print("Fase I · datos de entrada")
    resumen_json = json.loads((DATOS / "resumen_datos_entrada.json").read_text(encoding="utf-8"))
    meta = {d["clave"]: d for d in resumen_json}
    regenerados = generar_datos(C)
    cargados = {k: leer_csv(ARCHIVOS[k]) for k in CLAVES}
    for k in CLAVES:
        assert regenerados[k] == cargados[k], f"Los datos regenerados de {k} no coinciden con el CSV"
        assert abs(np.mean(cargados[k]) - meta[k]["media"]) < 1e-9
    fase1 = []
    for k in CLAVES:
        x = np.array(cargados[k])
        m = meta[k]
        dist = dist_teorica(k)
        fase1.append(dict(clave=k, archivo=m["archivo"], area=m["area"], variable=m["variable"],
                          distribucion=m["distribucion"], metodo=m["metodo"], parametros=m["parametros"],
                          n=len(x), media=float(x.mean()), desv=float(x.std(ddof=1)), minimo=float(x.min()),
                          maximo=float(x.max()), media_teorica=m["media_teorica"], desv_teorica=m["desv_teorica"],
                          media_scipy=float(dist.mean()), desv_scipy=float(dist.std()),
                          bondad=bondad_ajuste(x, dist)))

    print("Fase II · réplicas terminales (T = 480 min)")
    res = {}
    for k, (_, clave, extra) in ESCENARIOS.items():
        res[k] = simular(k, clave, R, extra)
    res["A_datos"] = simular("A_datos", "base", R, {"empiricos": cargados})

    print("Fase III · intervalos, r necesario y validación")
    A = res["A"]
    lotes_A = [x["lotes"] for x in A]
    wq_A = [x["wqLlenadora"] for x in A]
    ic_A = dict(lotes=ic(lotes_A), wq=ic(wq_A))
    sw_A = dict(lotes=shapiro(lotes_A), wq=shapiro(wq_A))
    rnec = dict(lotes=r_necesario(ic_A["lotes"]["S"], 0.04 * ic_A["lotes"]["media"], R),
                wq=r_necesario(ic_A["wq"]["S"], 0.05 * ic_A["wq"]["media"], R))
    rnec["lotes"]["e_pct"], rnec["wq"]["e_pct"] = 0.04, 0.05
    ampliacion = None
    r_max = max(rnec["lotes"]["r_t_entero"], rnec["wq"]["r_t_entero"])
    if r_max > R:                                   # r = 15 no alcanza: se corren las réplicas que faltan
        extra_A = A + simular("A", "base", r_max, None, desde=R)
        ampliacion = dict(r=r_max, lotes=ic([x["lotes"] for x in extra_A]), wq=ic([x["wqLlenadora"] for x in extra_A]))
    Ad = res["A_datos"]
    lotes_Ad, wq_Ad = [x["lotes"] for x in Ad], [x["wqLlenadora"] for x in Ad]
    ic_Ad = dict(lotes=ic(lotes_Ad), wq=ic(wq_Ad))
    validacion = dict(ic_teorico=ic_A, ic_datos=ic_Ad, sw_datos=dict(lotes=shapiro(lotes_Ad), wq=shapiro(wq_Ad)),
                      solapa=dict(lotes=solapan(ic_A["lotes"], ic_Ad["lotes"]), wq=solapan(ic_A["wq"], ic_Ad["wq"])),
                      welch=dict(lotes=welch(lotes_A, lotes_Ad), wq=welch(wq_A, wq_Ad)))

    print("Fase IV · escenarios, cuello de botella y costos")
    ics = {k: dict(lotes=ic([x["lotes"] for x in res[k]]), wq=ic([x["wqLlenadora"] for x in res[k]]),
                   lq=ic([x["lqLlenadora"] for x in res[k]]), oee=ic([x["oee"] for x in res[k]]))
           for k in ESCENARIOS}
    sws = {k: dict(lotes=shapiro([x["lotes"] for x in res[k]]), wq=shapiro([x["wqLlenadora"] for x in res[k]]))
           for k in ESCENARIOS}
    L = {k: [x["lotes"] for x in res[k]] for k in ESCENARIOS}
    W = {k: [x["wqLlenadora"] for x in res[k]] for k in ESCENARIOS}
    difs = {"B-A": pareada(L["A"], L["B"]), "E-A": pareada(L["A"], L["E"]), "E-B": pareada(L["B"], L["E"]),
            "BE-A": pareada(L["A"], L["BE"]), "BE-E": pareada(L["E"], L["BE"])}
    difs_wq = {"B-A": pareada(W["A"], W["B"]), "E-A": pareada(W["A"], W["E"]), "E-B": pareada(W["B"], W["E"])}
    areas = {k: tabla_areas(res[k]) for k in ("A", "B", "E", "BE")}
    cost = costos({k: ics[k]["lotes"] for k in ESCENARIOS}, difs)

    R_ = dict(meta=dict(estudiante=ESTUDIANTE, docente=DOCENTE, materia=MATERIA, fecha=FECHA, r=R, alfa=ALFA,
                        T=480, hash_modelo=HASH_MODELO, costos=COSTOS,
                        escenarios={k: v[0] for k, v in ESCENARIOS.items()}),
              fase1=fase1, datos=cargados,
              replicas={k: [fila(x) for x in v] for k, v in res.items()},
              ic_A=ic_A, shapiro_A=sw_A, r_necesario=rnec, ampliacion=ampliacion, validacion=validacion,
              ic=ics, shapiro=sws, diferencias=difs, diferencias_wq=difs_wq, areas=areas, costos=cost)
    datos = R_.pop("datos")
    (PROY / "resultados_proyecto.json").write_text(json.dumps(R_, ensure_ascii=False, indent=1), encoding="utf-8")
    R_["datos"] = datos
    return R_


# ----------------------------------------------------------------------------- figuras
import matplotlib  # noqa: E402
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402
from scipy import stats  # noqa: E402

AZUL, NARANJA, AQUA, AMARILLO, VIOLETA, ROJO = "#257de0", "#f47230", "#00b894", "#f2a600", "#6a4ce2", "#ec4647"
TINTA, TINTA2, GRIS, GRIS_CLARO = "#191919", "#666666", "#a3a3a3", "#e3e3e3"
COLOR_ESC = {"A": AZUL, "B": NARANJA, "E": AQUA, "BE": VIOLETA}
plt.rcParams.update({
    "figure.dpi": 150, "savefig.dpi": 150, "font.size": 9.5, "axes.titlesize": 10.5, "axes.titleweight": "bold",
    "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": GRIS, "axes.labelcolor": TINTA2,
    "xtick.color": TINTA2, "ytick.color": TINTA2, "axes.grid": True, "grid.color": GRIS_CLARO, "grid.linewidth": 0.7,
    "legend.frameon": False, "axes.axisbelow": True, "axes.formatter.use_locale": False,
})
FMT_COMA = FuncFormatter(lambda v, _: bo(v, 0) if abs(v - round(v)) < 1e-9 else bo(v, 2))


def guardar(fig, nombre):
    fig.savefig(FIG / nombre, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return str(FIG / nombre)


def dibujar_ic(ax, filas, unidad, titulo, dd=2):
    """filas: (etiqueta, ic, color). Punto = media, barra = IC t 95 %, línea fina = Tchebycheff si se pide."""
    for i, (et, c, col, tch) in enumerate(filas):
        y = len(filas) - 1 - i
        if tch:
            ax.plot([c["lo_tch"], c["hi_tch"]], [y, y], color=col, lw=1, alpha=0.45, solid_capstyle="round")
        ax.plot([c["lo_t"], c["hi_t"]], [y, y], color=col, lw=4, solid_capstyle="round")
        ax.plot(c["media"], y, "o", ms=8, color="white", mec=col, mew=2)
        ax.annotate(f"{bo(c['media'], dd)}  [{bo(c['lo_t'], dd)} ; {bo(c['hi_t'], dd)}]", (c["hi_t"], y),
                    xytext=(8, 0), textcoords="offset points", va="center", fontsize=8.5, color=TINTA)
    ax.set_yticks(range(len(filas)), [f[0] for f in reversed(filas)])
    ax.set_xlabel(unidad)
    ax.set_title(titulo, loc="left")
    ax.xaxis.set_major_formatter(FMT_COMA)
    ax.grid(axis="y", visible=False)
    lo = min(min(f[1]["lo_tch"] if f[3] else f[1]["lo_t"] for f in filas), 1e18)
    hi = max(max(f[1]["hi_tch"] if f[3] else f[1]["hi_t"] for f in filas), -1e18)
    ax.set_xlim(lo - 0.05 * (hi - lo), hi + 0.55 * (hi - lo))
    ax.set_ylim(-0.6, len(filas) - 0.4)


def figuras(R_):
    figs = {}
    # 1 · histogramas de entrada con la densidad teórica
    fig, axs = plt.subplots(2, 3, figsize=(11, 6))
    for ax, f in zip(axs.flat, R_["fase1"]):
        x = np.array(R_["datos"][f["clave"]])
        dist = dist_teorica(f["clave"])
        tope = np.quantile(x, 0.995) if f["clave"] == "repLlen" else x.max()
        ax.hist(x[x <= tope], bins=30, density=True, color=AZUL, alpha=0.35, edgecolor="white", linewidth=0.8)
        xs = np.linspace(max(0, x.min() * 0.9), tope, 300)
        ax.plot(xs, dist.pdf(xs), color=NARANJA, lw=2)
        ax.set_title(f"{f['area']}\n{f['variable']}", loc="left", fontsize=9)
        ax.set_xlabel("minutos")
        ax.text(0.98, 0.95, f"{f['distribucion']}\nn = {bo(f['n'], 0)}\nx̄ = {bo(f['media'], 2)}\nS = {bo(f['desv'], 2)}\n"
                f"K-S p = {bo(f['bondad']['p_ks'], 3)}", transform=ax.transAxes, ha="right", va="top", fontsize=8,
                color=TINTA, bbox=dict(boxstyle="round,pad=0.3", fc="white", ec=GRIS_CLARO))
        ax.xaxis.set_major_formatter(FMT_COMA)
        ax.yaxis.set_major_formatter(FuncFormatter(lambda v, _: bo(v, 3)))
    fig.suptitle("Fase I · Histograma de los 1.000 tiempos de cada archivo y densidad teórica (línea naranja)",
                 x=0.01, ha="left", fontweight="bold")
    fig.tight_layout()
    figs["histogramas"] = guardar(fig, "fig01_histogramas_entrada.png")

    # 2 · réplicas de A
    A = R_["replicas"]["A"]
    r_ = np.arange(1, len(A) + 1)
    fig, axs = plt.subplots(1, 2, figsize=(11, 3.6))
    for ax, k, c, tit, uni in ((axs[0], "lotes", R_["ic_A"]["lotes"], "Lotes (pallets de 80 cajas) por réplica", "lotes"),
                               (axs[1], "Wq_llen", R_["ic_A"]["wq"], "Wq de la llenadora por réplica", "min")):
        v = [x[k] for x in A]
        ax.bar(r_, v, color=AZUL, width=0.7)
        ax.axhspan(c["lo_t"], c["hi_t"], color=NARANJA, alpha=0.18, lw=0)
        ax.axhline(c["media"], color=NARANJA, lw=1.5)
        ax.text(len(A) + 0.6, c["media"], f"x̄ = {bo(c['media'], 2)}\nIC 95 %", va="center", fontsize=8, color=TINTA)
        lo, hi = min(v), max(v)
        ax.set_ylim(lo - 0.25 * (hi - lo), hi + 0.15 * (hi - lo))
        ax.set_xticks(r_)
        ax.set_xlabel("réplica")
        ax.set_ylabel(uni)
        ax.set_title(tit, loc="left")
        ax.yaxis.set_major_formatter(FMT_COMA)
        ax.set_xlim(0.3, len(A) + 2.6)
    fig.tight_layout()
    figs["replicas"] = guardar(fig, "fig02_replicas_A.png")

    # 3 · normalidad (Q-Q) de lotes y Wq
    fig, axs = plt.subplots(1, 2, figsize=(9, 3.6))
    for ax, k, sw, tit in ((axs[0], "lotes", R_["shapiro_A"]["lotes"], "Lotes del turno"),
                           (axs[1], "Wq_llen", R_["shapiro_A"]["wq"], "Wq de la llenadora (min)")):
        v = np.sort([x[k] for x in A])
        (osm, osr), (pend, inter, _) = stats.probplot(v, dist="norm")
        ax.plot(osm, osr, "o", color=AZUL, ms=6)
        ax.plot(osm, pend * osm + inter, color=NARANJA, lw=1.5)
        ax.set_title(f"Q-Q normal · {tit}", loc="left")
        ax.set_xlabel("cuantil normal teórico")
        ax.set_ylabel("valor observado")
        ax.text(0.03, 0.95, f"Shapiro-Wilk\nW = {bo(sw['W'], 4)}\np = {bo(sw['p'], 4)}", transform=ax.transAxes,
                va="top", fontsize=8.5, bbox=dict(boxstyle="round,pad=0.3", fc="white", ec=GRIS_CLARO))
        ax.yaxis.set_major_formatter(FMT_COMA)
        ax.xaxis.set_major_formatter(FMT_COMA)
    fig.tight_layout()
    figs["normalidad"] = guardar(fig, "fig03_normalidad_QQ.png")

    # 4 · IC t vs Tchebycheff
    fig, axs = plt.subplots(1, 2, figsize=(11, 2.6))
    for ax, k, uni, tit in ((axs[0], "lotes", "lotes por turno", "Lotes · escenario A"),
                            (axs[1], "wq", "min", "Wq de la llenadora · escenario A")):
        c = R_["ic_A"][k]
        filas = [("t-Student", c, AZUL, False),
                 ("Tchebycheff", dict(c, lo_t=c["lo_tch"], hi_t=c["hi_tch"]), NARANJA, False)]
        dibujar_ic(ax, filas, uni, tit)
    fig.tight_layout()
    figs["ic_t_tch"] = guardar(fig, "fig04_ic_t_vs_tchebycheff.png")

    # 5 · validación teórico vs datos cargados
    v = R_["validacion"]
    fig, axs = plt.subplots(1, 2, figsize=(11, 2.6))
    for ax, k, uni, tit in ((axs[0], "lotes", "lotes por turno", "Lotes · IC t 95 %"),
                            (axs[1], "wq", "min", "Wq de la llenadora · IC t 95 %")):
        dibujar_ic(ax, [("A · teórico", v["ic_teorico"][k], AZUL, False),
                        ("A · datos cargados", v["ic_datos"][k], NARANJA, False)], uni, tit)
    fig.tight_layout()
    figs["validacion"] = guardar(fig, "fig05_validacion_teorico_vs_datos.png")

    # 6 · cuello de botella
    areas = R_["areas"]["A"]
    maq = areas[:9]
    fig, axs = plt.subplots(1, 3, figsize=(12, 3.9), gridspec_kw=dict(width_ratios=[1.5, 1, 1]))
    y = np.arange(len(maq))[::-1]
    izq = np.zeros(len(maq))
    for k, et, col in (("rho", "Procesando (ρ)", AZUL), ("sin_cajas", "Sin cajas", AMARILLO),
                       ("bloqueada", "Bloqueada", GRIS), ("falla", "En falla", ROJO)):
        val = np.array([100 * a[k] for a in maq])
        axs[0].barh(y, val, left=izq, color=col, label=et, height=0.7, edgecolor="white", linewidth=1)
        izq += val
    axs[0].set_yticks(y, [a["area"] for a in maq])
    axs[0].set_xlim(0, 100)
    axs[0].set_xlabel("% del turno")
    axs[0].set_title("Estado de cada máquina (promedio de 15 réplicas)", loc="left")
    axs[0].legend(ncol=4, loc="lower left", bbox_to_anchor=(0, -0.32), fontsize=8)
    for yy, a in zip(y, maq):
        axs[0].text(1.5, yy, pct(a["rho"], 0), va="center", fontsize=7.5, color="white", fontweight="bold")
    for ax, k, tit in ((axs[1], "Lq", "Lq · cola de entrada (cajas)"), (axs[2], "Wq", "Wq · espera en la cola (min)")):
        val = [a[k] for a in maq]
        cols = [NARANJA if a["area"] == "Llenadora" else AZUL for a in maq]
        ax.barh(y, val, color=cols, height=0.7)
        ax.set_yticks(y, [""] * len(maq))
        ax.set_title(tit, loc="left")
        for yy, vv in zip(y, val):
            ax.text(vv, yy, " " + bo(vv, 1 if k == "Lq" else 2), va="center", fontsize=7.5, color=TINTA)
        ax.set_xlim(0, max(val) * 1.25)
        ax.xaxis.set_major_formatter(FMT_COMA)
    fig.tight_layout()
    figs["cuello"] = guardar(fig, "fig06_cuello_de_botella.png")

    # 7 · IC de escenarios
    ics = R_["ic"]
    et = {"A": "A · actual", "B": "B · preventivo", "E": "E · 55 cajas/min", "BE": "B+E (adicional)"}
    fig, axs = plt.subplots(1, 2, figsize=(11.5, 3.0))
    for ax, k, uni, tit in ((axs[0], "lotes", "lotes por turno", "Lotes por turno · IC t 95 % (r = 15)"),
                            (axs[1], "wq", "min", "Wq de la llenadora · IC t 95 % (r = 15)")):
        dibujar_ic(ax, [(et[s], ics[s][k], COLOR_ESC[s], False) for s in ("A", "B", "E", "BE")], uni, tit)
    fig.tight_layout()
    figs["ic_escenarios"] = guardar(fig, "fig07_ic_escenarios.png")

    # 8 · diferencias pareadas
    d = R_["diferencias"]
    fig, ax = plt.subplots(figsize=(8.5, 2.9))
    filas = [("B − A", d["B-A"], NARANJA, False), ("E − A", d["E-A"], AQUA, False), ("E − B", d["E-B"], AZUL, False),
             ("(B+E) − E  (adicional)", d["BE-E"], VIOLETA, False)]
    dibujar_ic(ax, filas, "diferencia de lotes por turno", "Diferencias pareadas (números aleatorios comunes) · IC t 95 %")
    ax.axvline(0, color=TINTA2, lw=1, ls="--")
    ax.set_xlim(min(-2, ax.get_xlim()[0]), ax.get_xlim()[1])
    fig.tight_layout()
    figs["pareadas"] = guardar(fig, "fig08_diferencias_pareadas.png")

    # 9 · beneficio neto incremental
    co = R_["costos"]
    fig, ax = plt.subplots(figsize=(8.5, 2.6))
    filas = [(et[s], dict(media=co[s]["beneficio"], lo_t=co[s]["beneficio_lo"], hi_t=co[s]["beneficio_hi"],
                          lo_tch=co[s]["beneficio_lo"], hi_tch=co[s]["beneficio_hi"]), COLOR_ESC[s], False)
             for s in ("B", "E", "BE")]
    dibujar_ic(ax, filas, "Bs por turno", "Beneficio neto incremental frente a A (rango del IC 95 % de Δlotes)", dd=0)
    ax.axvline(0, color=TINTA2, lw=1, ls="--")
    fig.tight_layout()
    figs["beneficio"] = guardar(fig, "fig09_beneficio_incremental.png")

    # 10 · media acumulada e IC según r (justificación de r)
    v = np.array([x["lotes"] for x in A], float)
    rs = np.arange(2, len(v) + 1)
    med = np.array([v[:n].mean() for n in rs])
    h = np.array([stats.t.ppf(1 - ALFA / 2, n - 1) * v[:n].std(ddof=1) / math.sqrt(n) for n in rs])
    e = R_["r_necesario"]["lotes"]["e"]
    fig, axs = plt.subplots(1, 2, figsize=(11, 3.3))
    axs[0].fill_between(rs, med - h, med + h, color=AZUL, alpha=0.18, lw=0)
    axs[0].plot(rs, med, color=AZUL, lw=2, marker="o", ms=4)
    axs[0].set_title("Media acumulada de lotes e IC t 95 %", loc="left")
    axs[0].set_xlabel("número de réplicas r")
    axs[0].set_ylabel("lotes")
    axs[1].plot(rs, h, color=AZUL, lw=2, marker="o", ms=4)
    axs[1].axhline(e, color=NARANJA, lw=1.5, ls="--")
    axs[1].text(rs[-1], e, f" e = 4 % de x̄ = {bo(e, 2)}", va="bottom", ha="right", fontsize=8.5, color=TINTA)
    axs[1].set_title("Semiancho del IC t frente al margen e", loc="left")
    axs[1].set_xlabel("número de réplicas r")
    axs[1].set_ylabel("lotes")
    for ax in axs:
        ax.yaxis.set_major_formatter(FMT_COMA)
        ax.set_xticks(rs)
    fig.tight_layout()
    figs["r_necesario"] = guardar(fig, "fig10_convergencia_r.png")
    return figs


# ===========================================================================================
# PARTES SIGUIENTES (Excel, Word, notebook) se agregan debajo
# ===========================================================================================


# ===========================================================================================
# PARTE 2 · EXCEL (fórmulas que recalculan + valor guardado en caché)
# ===========================================================================================
from openpyxl import Workbook  # noqa: E402
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side  # noqa: E402
from openpyxl.utils import get_column_letter as COL  # noqa: E402

AZUL_OSC, AZUL_CLARO, CREMA, VERDE_CL, ROJO_CL = "1F4E79", "DDEBF7", "FFF2CC", "E2EFDA", "FCE4D6"
F_CAB = PatternFill("solid", fgColor=AZUL_OSC)
F_SUB = PatternFill("solid", fgColor=AZUL_CLARO)
F_IN = PatternFill("solid", fgColor=CREMA)
F_OK = PatternFill("solid", fgColor=VERDE_CL)
F_RES = PatternFill("solid", fgColor=ROJO_CL)
BORDE = Border(*(Side(style="thin", color="BFBFBF"),) * 4)
NUM2, NUM3, NUM4, PCT1, ENT, BS = "0.00", "0.000", "0.0000", "0.0%", "#,##0", '"Bs" #,##0'
ARCHIVO_XLSX = PROY / "PEB_Proyecto_Fases_I_a_IV.xlsx"


class Libro:
    """openpyxl + un espejo de valores: cada fórmula se escribe junto con su resultado calculado en Python."""

    def __init__(self):
        self.wb = Workbook()
        self.wb.remove(self.wb.active)
        self.cache = {}

    def hoja(self, nombre, titulo, nota=None):
        ws = self.wb.create_sheet(nombre)
        ws["A1"] = titulo
        ws["A1"].font = Font(bold=True, size=14, color=AZUL_OSC)
        if nota:
            ws["A2"] = nota
            ws["A2"].font = Font(italic=True, size=9, color="666666")
        ws.sheet_view.showGridLines = False
        return ws

    def v(self, ws, ref, valor, fmt=None, bold=False, fill=None, borde=True, wrap=False):
        c = ws[ref]
        c.value = valor
        if fmt:
            c.number_format = fmt
        if bold:
            c.font = Font(bold=True)
        if fill:
            c.fill = fill
        if borde:
            c.border = BORDE
        if wrap:
            c.alignment = Alignment(wrap_text=True, vertical="top")
        return c

    def f(self, ws, ref, formula, valor, fmt=None, bold=False, fill=None):
        c = self.v(ws, ref, formula, fmt, bold, fill)
        if isinstance(valor, (bool, np.bool_)):
            valor = "VERDADERO" if valor else "FALSO"
        self.cache[(ws.title, ref)] = valor if isinstance(valor, str) else float(valor)
        return c

    def cab(self, ws, fila, textos, c0=1, fill=F_CAB, alto=30):
        for j, t in enumerate(textos):
            c = ws.cell(fila, c0 + j, t)
            c.fill = fill
            c.font = Font(bold=True, color="FFFFFF" if fill is F_CAB else "000000")
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            c.border = BORDE
        ws.row_dimensions[fila].height = alto

    @staticmethod
    def anchos(ws, lista, c0=1):
        for j, a in enumerate(lista):
            ws.column_dimensions[COL(c0 + j)].width = a

    def guardar(self, ruta):
        self.wb.save(ruta)
        faltan = incrustar_valores(ruta, self.cache)
        return faltan


# Celda con fórmula y sin resultado (openpyxl la escribe sin <v> o con <v/> / <v></v>).
FORMULA_SIN_VALOR = r'<c r="([A-Z]+[0-9]+)"([^>]*)><f([^>]*)>([^<]*)</f>(?:<v\s*/>|<v>\s*</v>)?</c>'


def incrustar_valores(ruta, cache):
    """Guarda en el .xlsx el resultado de cada fórmula, como hace Excel al guardar (patrón de
    scripts/construir_longitud_replicas.py). Así la Vista protegida, Drive y Colab ven los valores."""
    import html
    import re
    import zipfile
    from xml.sax.saxutils import escape
    with zipfile.ZipFile(ruta) as z:
        partes = [(info, z.read(info.filename)) for info in z.infolist()]
    contenido = {info.filename: datos for info, datos in partes}
    atributos = lambda etiqueta: dict(re.findall(r'([\w:]+)="([^"]*)"', etiqueta))  # noqa: E731
    destinos = {a["Id"]: html.unescape(a["Target"]).lstrip("/") for a in map(atributos, re.findall(
        r"<Relationship [^>]*>", contenido["xl/_rels/workbook.xml.rels"].decode()))}
    hojas = {html.unescape(a["name"]): destinos[a["r:id"]] for a in map(atributos, re.findall(
        r"<sheet [^>]*>", contenido["xl/workbook.xml"].decode()))}
    hojas = {k: (v if v.startswith("xl/") else "xl/" + v) for k, v in hojas.items()}
    por_hoja = {}
    for (hoja, celda), valor in cache.items():
        por_hoja.setdefault(hojas[hoja], {})[celda] = valor

    def con_valor(valores):
        def reemplazar(m):
            celda, attrs, f_attrs, formula = m.groups()
            attrs = re.sub(r'\s+t="[^"]*"', "", attrs)
            if celda not in valores:
                return m.group(0)
            v = valores[celda]
            if isinstance(v, str):
                return f'<c r="{celda}"{attrs} t="str"><f{f_attrs}>{formula}</f><v>{escape(v)}</v></c>'
            return f'<c r="{celda}"{attrs}><f{f_attrs}>{formula}</f><v>{float(v)!r}</v></c>'
        return reemplazar

    faltan = 0
    for camino in [n for n in contenido if n.startswith("xl/worksheets/sheet")]:
        xml = contenido[camino].decode("utf-8")
        if camino in por_hoja:
            xml = re.sub(FORMULA_SIN_VALOR, con_valor(por_hoja[camino]), xml)
        faltan += len(re.findall(FORMULA_SIN_VALOR, xml))
        contenido[camino] = xml.encode("utf-8")
    with zipfile.ZipFile(ruta, "w", zipfile.ZIP_DEFLATED) as z:
        for info, _ in partes:
            z.writestr(info, contenido[info.filename])
    return faltan


def _stats_bloque(L, ws, col, f0, valores, alfa_ref, nombre_rango=None, fmt=NUM2):
    """Escribe media, S, r, gl, t, semiancho, LI, LS (IC t) bajo una columna de réplicas. Devuelve dict de refs."""
    c = COL(col)
    rng = f"{c}{f0}:{c}{f0 + len(valores) - 1}"
    x = np.asarray(valores, float)
    r = len(x)
    m, S = x.mean(), x.std(ddof=1)
    t = float(stats.t.ppf(1 - ALFA / 2, r - 1))
    h = t * S / math.sqrt(r)
    fb = f0 + len(valores) + 1
    refs = {}
    for i, (clave, formula, val, fm) in enumerate([
            ("media", f"=AVERAGE({rng})", m, fmt), ("S", f"=_xlfn.STDEV.S({rng})", S, fmt),
            ("r", f"=COUNT({rng})", r, ENT), ("t", f"=_xlfn.T.INV.2T({alfa_ref},{c}{fb + 2}-1)", t, NUM4),
            ("h", f"={c}{fb + 3}*{c}{fb + 1}/SQRT({c}{fb + 2})", h, fmt),
            ("LI", f"={c}{fb}-{c}{fb + 4}", m - h, fmt), ("LS", f"={c}{fb}+{c}{fb + 4}", m + h, fmt)]):
        L.f(ws, f"{c}{fb + i}", formula, val, fm, fill=F_SUB if clave in ("LI", "LS") else None)
        refs[clave] = f"{c}{fb + i}"
        refs[clave + "_v"] = val
    return refs


def construir_excel(R_, figs=None):
    print("Excel ...")
    L = Libro()
    A = R_["replicas"]["A"]

    # ---------------- Portada
    ws = L.hoja("Portada", "PEB · Proyecto de simulación de la línea de envasado · Fases I a IV")
    for i, (k, v) in enumerate([("Materia", MATERIA), ("Universidad", "Universidad Privada del Valle (Univalle), Bolivia"),
                                ("Estudiante", ESTUDIANTE), ("Docente", DOCENTE), ("Fecha", FECHA),
                                ("Horizonte", "Simulación terminal, T = 480 min (un turno), r = 15 réplicas por escenario"),
                                ("Nota", "Planta ilustrativa de la PEB: todos los parámetros y costos son SUPUESTOS didácticos.")]):
        L.v(ws, f"A{3 + i}", k, bold=True, fill=F_SUB)
        L.v(ws, f"B{3 + i}", v)
    L.cab(ws, 11, ["Hoja", "Contenido"])
    for i, (h, d) in enumerate([
            ("Fase I", "Resumen de los 6 archivos de tiempos (n, x̄, S con fórmulas) y bondad de ajuste K-S y χ²"),
            ("Datos Fase I", "Los 6 × 1.000 tiempos generados con métodos de la U5 (datos crudos)"),
            ("Réplicas A", "Tabla completa de las 15 réplicas del escenario A (lotes, ρ por área, Wq/Lq)"),
            ("IC y r", "Media, S, t, IC t-Student, IC Tchebycheff y r necesario (lotes y Wq de la llenadora)"),
            ("Validación", "A con distribuciones teóricas vs A con datos cargados (IC, solapamiento, Welch)"),
            ("Escenarios", "Réplicas de A, B, E (y B+E adicional), IC y diferencias pareadas"),
            ("Costos", "Supuestos editables (celdas amarillas), costo por lote y beneficio neto incremental"),
            ("Cuello de botella", "ρ, % de estados, Lq y Wq por área; identificación del cuello de botella")]):
        L.v(ws, f"A{12 + i}", h, bold=True)
        L.v(ws, f"B{12 + i}", d)
    L.v(ws, "A21", "Celdas amarillas = supuestos editables; celdas celestes = límites de los intervalos.", borde=False)
    ws["A21"].font = Font(italic=True, color="666666")
    L.anchos(ws, [18, 100])

    # ---------------- Datos Fase I
    wd = L.hoja("Datos Fase I", "Fase I · Datos crudos (minutos) · n = 1.000 por archivo")
    L.cab(wd, 3, [f["archivo"] for f in R_["fase1"]])
    for j, f in enumerate(R_["fase1"]):
        for i, x in enumerate(R_["datos"][f["clave"]]):
            wd.cell(4 + i, 1 + j, x).number_format = NUM4
    L.anchos(wd, [34] * 6)
    wd.freeze_panes = "A4"

    # ---------------- Fase I
    ws = L.hoja("Fase I", "Fase I · Archivos de datos de entrada (U5) y bondad de ajuste",
                "n, x̄, S, mín. y máx. se calculan con fórmulas sobre la hoja «Datos Fase I». D, χ² y p vienen de Python (scipy).")
    L.v(ws, "A3", "α", bold=True, fill=F_SUB)
    L.v(ws, "B3", ALFA, NUM2, fill=F_IN)
    cab = ["Archivo", "Área", "Variable", "Distribución", "Método U5", "Parámetros", "n", "x̄ (min)", "S (min)", "Mín.",
           "Máx.", "μ teórica", "σ teórica", "Error rel. x̄", "K-S D", "D crítico 1,36/√n", "p K-S", "Decisión K-S",
           "χ² (20 clases)", "gl", "χ² crítico", "p χ²", "Decisión χ²"]
    L.cab(ws, 5, cab, alto=42)
    for i, f in enumerate(R_["fase1"]):
        r_ = 6 + i
        c = COL(1 + i)
        rng = f"'Datos Fase I'!{c}4:{c}1003"
        x = np.array(R_["datos"][f["clave"]])
        b = f["bondad"]
        par = ", ".join(f"{k} = {bo(v, 2) if isinstance(v, float) else v}" for k, v in f["parametros"].items())
        for j, v in enumerate([f["archivo"], f["area"], f["variable"], f["distribucion"], f["metodo"], par]):
            L.v(ws, f"{COL(1 + j)}{r_}", v)
        L.f(ws, f"G{r_}", f"=COUNT({rng})", len(x), ENT)
        L.f(ws, f"H{r_}", f"=AVERAGE({rng})", x.mean(), NUM3)
        L.f(ws, f"I{r_}", f"=_xlfn.STDEV.S({rng})", x.std(ddof=1), NUM3)
        L.f(ws, f"J{r_}", f"=MIN({rng})", x.min(), NUM3)
        L.f(ws, f"K{r_}", f"=MAX({rng})", x.max(), NUM3)
        L.v(ws, f"L{r_}", f["media_teorica"], NUM3)
        L.v(ws, f"M{r_}", f["desv_teorica"], NUM3)
        L.f(ws, f"N{r_}", f"=(H{r_}-L{r_})/L{r_}", (x.mean() - f["media_teorica"]) / f["media_teorica"], PCT1)
        L.v(ws, f"O{r_}", b["D"], NUM4)
        L.f(ws, f"P{r_}", f"=1.36/SQRT(G{r_})", 1.36 / math.sqrt(len(x)), NUM4)
        L.v(ws, f"Q{r_}", b["p_ks"], NUM4)
        L.f(ws, f"R{r_}", f'=IF(O{r_}<P{r_},"No se rechaza H0","Se rechaza H0")',
            "No se rechaza H0" if b["D"] < b["D_crit"] else "Se rechaza H0", fill=F_OK)
        L.v(ws, f"S{r_}", b["chi2"], NUM3)
        L.v(ws, f"T{r_}", b["gl"], ENT)
        L.f(ws, f"U{r_}", f"=_xlfn.CHISQ.INV.RT($B$3,T{r_})", b["chi2_crit"], NUM3)
        L.v(ws, f"V{r_}", b["p_chi"], NUM4)
        L.f(ws, f"W{r_}", f'=IF(S{r_}<U{r_},"No se rechaza H0","Se rechaza H0")',
            "No se rechaza H0" if b["chi2"] < b["chi2_crit"] else "Se rechaza H0", fill=F_OK)
    L.v(ws, "A13", "H0: los datos siguen la distribución teórica indicada (parámetros conocidos, gl = k − 1). "
        "La log-logística (α = 2,71) tiene cola pesada: su momento de orden 4 es infinito y por eso S converge lento "
        "a σ teórica.", borde=False, wrap=True)
    ws.merge_cells("A13:W14")
    ws.row_dimensions[13].height = 30
    L.anchos(ws, [33, 20, 24, 13, 22, 24, 7, 10, 10, 9, 9, 10, 10, 10, 9, 10, 9, 17, 11, 5, 10, 9, 17])
    ws.freeze_panes = "B6"

    # ---------------- Réplicas A
    ws = L.hoja("Réplicas A", "Fase II · Escenario A (operación actual) · 15 réplicas terminales de T = 480 min",
                "Lotes = pallets de 80 cajas terminados y enviados al almacén. ρ = fracción del turno procesando. "
                "Wq de la llenadora por la ley de Little (Wq = Lq/λ).")
    claves = (["replica", "lotes", "cajas", "hl", "oee", "paradas"] + ["rho_" + n for n in CORTOS] +
              ["rho_Montacargas internos", "rho_Despacho", "Lq_llen", "Wq_llen", "Lq_cam", "Wq_cam", "colaMax"])
    titulos = (["Réplica", "Lotes", "Cajas", "hL", "OEE llenadora", "Paradas llenadora"] + [f"ρ {n}" for n in CORTOS] +
               ["ρ Montacargas internos", "ρ Despacho", "Lq llenadora (cajas)", "Wq llenadora (min)",
                "Lq camiones", "Wq camiones (min)", "Cola máx. camiones"])
    fmts = ([ENT, ENT, ENT, "0.0", PCT1, ENT] + [PCT1] * 11 + [NUM2, NUM3, NUM3, NUM3, ENT])
    L.cab(ws, 4, titulos, alto=45)
    for i, x in enumerate(A):
        for j, k in enumerate(claves):
            L.v(ws, f"{COL(1 + j)}{5 + i}", x[k], fmts[j])
    fm, fs = 5 + len(A), 6 + len(A)
    L.v(ws, f"A{fm}", "Media", bold=True, fill=F_SUB)
    L.v(ws, f"A{fs}", "S", bold=True, fill=F_SUB)
    for j, k in enumerate(claves[1:], start=2):
        c = COL(j)
        v = np.array([x[k] for x in A], float)
        L.f(ws, f"{c}{fm}", f"=AVERAGE({c}5:{c}{4 + len(A)})", v.mean(), fmts[j - 1] if fmts[j - 1] != ENT else NUM2, bold=True)
        L.f(ws, f"{c}{fs}", f"=_xlfn.STDEV.S({c}5:{c}{4 + len(A)})", v.std(ddof=1), fmts[j - 1] if fmts[j - 1] != ENT else NUM2)
    L.anchos(ws, [8, 8, 11, 8, 9, 9] + [11] * 11 + [11, 11, 10, 10, 10])
    ws.freeze_panes = "B5"
    colA = {k: COL(1 + j) for j, k in enumerate(claves)}

    # ---------------- IC y r
    ws = L.hoja("IC y r", "Fase III · Intervalos de confianza al 95 % y número de réplicas necesario",
                "IC t: x̄ ± t(α/2, r−1)·S/√r.  IC Tchebycheff: x̄ ± S/√(r·α).  r* = (t·S/e)².")
    L.v(ws, "A3", "α", bold=True, fill=F_SUB)
    L.v(ws, "B3", ALFA, NUM2, fill=F_IN)
    L.cab(ws, 5, ["Concepto", "Lotes por turno", "Wq llenadora (min)", "Fórmula Excel"])
    filas_ic = {}
    for col, k, var in ((2, "lotes", "lotes"), (3, "wq", "Wq_llen")):
        c = COL(col)
        rng = f"'Réplicas A'!{colA[var]}5:{colA[var]}{4 + len(A)}"
        ic_ = R_["ic_A"][k]
        rn = R_["r_necesario"][k]
        sw = R_["shapiro_A"][k]
        fmt = NUM2 if k == "lotes" else NUM4
        filas = [("Media x̄", f"=AVERAGE({rng})", ic_["media"], fmt),
                 ("Desviación estándar S", f"=_xlfn.STDEV.S({rng})", ic_["S"], fmt),
                 ("Réplicas r", f"=COUNT({rng})", ic_["r"], ENT),
                 ("Grados de libertad r − 1", f"={c}8-1", ic_["r"] - 1, ENT),
                 ("t(α/2, r−1)", f"=_xlfn.T.INV.2T($B$3,{c}9)", ic_["t"], NUM4),
                 ("Error estándar S/√r", f"={c}7/SQRT({c}8)", ic_["S"] / math.sqrt(ic_["r"]), fmt),
                 ("Semiancho t·S/√r", f"={c}10*{c}11", ic_["h_t"], fmt),
                 ("IC t · límite inferior", f"={c}6-{c}12", ic_["lo_t"], fmt),
                 ("IC t · límite superior", f"={c}6+{c}12", ic_["hi_t"], fmt),
                 ("Semiancho Tchebycheff S/√(r·α)", f"={c}7/SQRT({c}8*$B$3)", ic_["h_tch"], fmt),
                 ("IC Tchebycheff · límite inferior", f"={c}6-{c}15", ic_["lo_tch"], fmt),
                 ("IC Tchebycheff · límite superior", f"={c}6+{c}15", ic_["hi_tch"], fmt),
                 ("Margen de error e (% de x̄)", None, rn["e_pct"], PCT1),
                 ("Margen de error e", f"={c}18*{c}6", rn["e"], fmt),
                 ("r* = (t·S/e)²", f"=({c}10*{c}7/{c}19)^2", rn["r_t"], NUM2),
                 ("r* redondeado hacia arriba", f"=ROUNDUP({c}20,0)", rn["r_t_entero"], ENT),
                 ("¿r = 15 cumple el margen e?", f'=IF({c}21<={c}8,"Sí cumple","No cumple: faltan réplicas")',
                  "Sí cumple" if rn["cumple"] else "No cumple: faltan réplicas", None),
                 ("r* Tchebycheff = S²/(α·e²) (referencia)", f"={c}7^2/($B$3*{c}19^2)", rn["r_tch"], NUM2),
                 ("Shapiro-Wilk W (Python)", None, sw["W"], NUM4),
                 ("Shapiro-Wilk p (Python)", None, sw["p"], NUM4),
                 ("¿Normal al 5 %?", f'=IF({c}25>$B$3,"Sí: se usa el IC t","No: usar Tchebycheff")',
                  "Sí: se usa el IC t" if sw["normal"] else "No: usar Tchebycheff", None)]
        for i, (et, formula, val, fm_) in enumerate(filas):
            r_ = 6 + i
            L.v(ws, f"A{r_}", et, bold=True)
            if formula is None:
                L.v(ws, f"{c}{r_}", val, fm_, fill=F_IN if "Margen" in et else None)
            else:
                L.f(ws, f"{c}{r_}", formula, val, fm_,
                    fill=F_SUB if "límite" in et else (F_OK if isinstance(val, str) else None))
                if col == 2:
                    txt = L.v(ws, f"D{r_}", formula.replace(rng, "rango").replace("_xlfn.", ""))
                    txt.data_type = "s"          # texto, no fórmula
            filas_ic[(k, et)] = f"{c}{r_}"
    if R_.get("ampliacion"):
        a = R_["ampliacion"]
        L.v(ws, "A30", f"Ampliación a r = {a['r']} réplicas (valores de Python)", bold=True, fill=F_RES)
        for i, k in enumerate(("lotes", "wq")):
            L.v(ws, f"A{31 + i}", k)
            L.v(ws, f"B{31 + i}", f"x̄ = {a[k]['media']:.4f}; IC t [{a[k]['lo_t']:.4f}; {a[k]['hi_t']:.4f}]")
    L.anchos(ws, [40, 18, 20, 40])
    ws.freeze_panes = "B6"

    # ---------------- Validación
    ws = L.hoja("Validación", "Fase III · Validación del modelo base: distribuciones teóricas vs datos cargados (remuestreo)",
                "Si los IC al 95 % se solapan, no hay evidencia de que el modelo con datos cargados difiera del teórico.")
    L.v(ws, "A3", "α", bold=True, fill=F_SUB)
    L.v(ws, "B3", ALFA, NUM2, fill=F_IN)
    Ad = R_["replicas"]["A_datos"]
    L.cab(ws, 5, ["Réplica", "Lotes · teórico", "Lotes · datos cargados", "Wq llen. · teórico (min)", "Wq llen. · datos cargados (min)"])
    for i in range(len(A)):
        L.v(ws, f"A{6 + i}", i + 1, ENT)
        L.f(ws, f"B{6 + i}", f"='Réplicas A'!{colA['lotes']}{5 + i}", A[i]["lotes"], ENT)
        L.v(ws, f"C{6 + i}", Ad[i]["lotes"], ENT)
        L.f(ws, f"D{6 + i}", f"='Réplicas A'!{colA['Wq_llen']}{5 + i}", A[i]["Wq_llen"], NUM4)
        L.v(ws, f"E{6 + i}", Ad[i]["Wq_llen"], NUM4)
    fb = 6 + len(A) + 1
    for et_i, et in enumerate(["Media", "S", "r", "t", "Semiancho", "IC t · LI", "IC t · LS"]):
        L.v(ws, f"A{fb + et_i}", et, bold=True, fill=F_SUB)
    bl = {}
    for col, vals, fmt in ((2, [x["lotes"] for x in A], NUM2), (3, [x["lotes"] for x in Ad], NUM2),
                           (4, [x["Wq_llen"] for x in A], NUM4), (5, [x["Wq_llen"] for x in Ad], NUM4)):
        bl[col] = _stats_bloque(L, ws, col, 6, vals, "$B$3", fmt=fmt)
    fz = fb + 8
    va = R_["validacion"]
    for i, (k, c1, c2) in enumerate((("lotes", 2, 3), ("wq", 4, 5))):
        r_ = fz + i
        L.v(ws, f"A{r_}", f"¿Se solapan los IC de {'lotes' if k == 'lotes' else 'Wq'}?", bold=True)
        ws.merge_cells(f"A{r_}:B{r_}")
        a, b = bl[c1], bl[c2]
        L.f(ws, f"C{r_}", f'=IF(AND({a["LI"]}<={b["LS"]},{b["LI"]}<={a["LS"]}),"Sí se solapan","No se solapan")',
            "Sí se solapan" if va["solapa"][k] else "No se solapan", fill=F_OK)
        L.v(ws, f"D{r_}", "p Welch (T.TEST tipo 3)", bold=True)
        rng1 = f"{COL(c1)}6:{COL(c1)}{5 + len(A)}"
        rng2 = f"{COL(c2)}6:{COL(c2)}{5 + len(A)}"
        L.f(ws, f"E{r_}", f"=_xlfn.T.TEST({rng1},{rng2},2,3)", va["welch"][k]["p"], NUM4)
    L.v(ws, f"A{fz + 3}", "Welch supone muestras independientes; con números aleatorios comunes las réplicas están "
        "correlacionadas, por eso se usa solo como complemento del solapamiento de los IC.", borde=False)
    L.anchos(ws, [22, 16, 20, 20, 24])
    ws.freeze_panes = "B6"

    # ---------------- Escenarios
    ws = L.hoja("Escenarios", "Fase IV · Escenarios A, B, E (y B+E adicional) · r = 15 · números aleatorios comunes",
                "Diferencias pareadas d_j = (escenario) − (referencia) en la misma réplica j; IC t de la media de d.")
    L.v(ws, "A3", "α", bold=True, fill=F_SUB)
    L.v(ws, "B3", ALFA, NUM2, fill=F_IN)
    esc = ["A", "B", "E", "BE"]
    nom = {"A": "A", "B": "B", "E": "E", "BE": "B+E"}
    cabe = (["Réplica"] + [f"Lotes {nom[s]}" for s in esc] + [f"Wq llen. {nom[s]} (min)" for s in esc] +
            ["d lotes B − A", "d lotes E − A", "d lotes E − B", "d lotes (B+E) − A", "d lotes (B+E) − E"])
    L.cab(ws, 5, cabe, alto=36)
    Rr = R_["replicas"]
    pares = [("B", "A"), ("E", "A"), ("E", "B"), ("BE", "A"), ("BE", "E")]
    colL = {s: COL(2 + i) for i, s in enumerate(esc)}
    for i in range(R):
        r_ = 6 + i
        L.v(ws, f"A{r_}", i + 1, ENT)
        for j, s in enumerate(esc):
            if s == "A":
                L.f(ws, f"B{r_}", f"='Réplicas A'!{colA['lotes']}{5 + i}", Rr["A"][i]["lotes"], ENT)
                L.f(ws, f"F{r_}", f"='Réplicas A'!{colA['Wq_llen']}{5 + i}", Rr["A"][i]["Wq_llen"], NUM4)
            else:
                L.v(ws, f"{COL(2 + j)}{r_}", Rr[s][i]["lotes"], ENT)
                L.v(ws, f"{COL(6 + j)}{r_}", Rr[s][i]["Wq_llen"], NUM4)
        for j, (s1, s0) in enumerate(pares):
            L.f(ws, f"{COL(10 + j)}{r_}", f"={colL[s1]}{r_}-{colL[s0]}{r_}", Rr[s1][i]["lotes"] - Rr[s0][i]["lotes"], ENT)
    fb = 6 + R + 1
    for et_i, et in enumerate(["Media", "S", "r", "t", "Semiancho", "IC t · LI", "IC t · LS", "¿Significativa?"]):
        L.v(ws, f"A{fb + et_i}", et, bold=True, fill=F_SUB)
    blE = {}
    for j in range(13):
        col = 2 + j
        if j < 4:
            vals, fmt = [x["lotes"] for x in Rr[esc[j]]], NUM2
        elif j < 8:
            vals, fmt = [x["Wq_llen"] for x in Rr[esc[j - 4]]], NUM4
        else:
            s1, s0 = pares[j - 8]
            vals, fmt = [a["lotes"] - b["lotes"] for a, b in zip(Rr[s1], Rr[s0])], NUM2
        blE[col] = _stats_bloque(L, ws, col, 6, vals, "$B$3", fmt=fmt)
        if j >= 8:
            b = blE[col]
            sig = b["LI_v"] > 0 or b["LS_v"] < 0
            L.f(ws, f"{COL(col)}{fb + 7}", f'=IF(OR({b["LI"]}>0,{b["LS"]}<0),"Sí (IC sin 0)","No (IC contiene 0)")',
                "Sí (IC sin 0)" if sig else "No (IC contiene 0)", fill=F_OK)
    L.anchos(ws, [16] + [10] * 4 + [12] * 4 + [13] * 5)
    ws.freeze_panes = "B6"
    ref_dif = {f"{s1}-{s0}": blE[10 + j] for j, (s1, s0) in enumerate(pares)}
    ref_lotes = {s: blE[2 + i] for i, s in enumerate(esc)}

    # ---------------- Costos
    ws = L.hoja("Costos", "Fase IV · Análisis de costos (supuestos ilustrativos, editables)",
                "Cambie las celdas amarillas: todo se recalcula. Los Δlotes y sus IC vienen de la hoja «Escenarios».")
    co = COSTOS
    entradas = [("Costo operativo del turno en A (Bs)", co["costo_A"], BS), ("Costo extra B · preventivo (Bs/turno)", co["extra_B"], BS),
                ("Costo extra E · servomotores 55 cajas/min (Bs/turno)", co["extra_E"], BS),
                ("Margen de contribución por caja (Bs)", co["margen_caja"], '"Bs" #,##0.00'), ("Cajas por lote", co["cajas_lote"], ENT)]
    for i, (et, val, fm_) in enumerate(entradas):
        L.v(ws, f"A{4 + i}", et, bold=True)
        L.v(ws, f"B{4 + i}", val, fm_, fill=F_IN)
    L.v(ws, "A9", "Margen de contribución por lote (Bs)", bold=True)
    ml = co["margen_caja"] * co["cajas_lote"]
    L.f(ws, "B9", "=B7*B8", ml, BS)
    L.cab(ws, 11, ["Escenario", "Costo extra (Bs/turno)", "Costo del turno (Bs)", "Lotes x̄", "Costo por lote (Bs)",
                   "Δ lotes vs A (x̄)", "Δ IC · LI", "Δ IC · LS", "Costo por lote adicional (Bs)",
                   "Beneficio neto incremental (Bs/turno)", "Beneficio · LI", "Beneficio · LS"], alto=45)
    extra_ref = {"A": "0", "B": "$B$5", "E": "$B$6", "BE": "$B$5+$B$6"}
    C_ = R_["costos"]
    for i, s in enumerate(esc):
        r_ = 12 + i
        c = C_[s]
        L.v(ws, f"A{r_}", R_["meta"]["escenarios"][s], bold=True)
        L.f(ws, f"B{r_}", f"={extra_ref[s]}", c["extra"], BS)
        L.f(ws, f"C{r_}", f"=$B$4+B{r_}", c["costo_turno"], BS)
        L.f(ws, f"D{r_}", f"=Escenarios!{ref_lotes[s]['media']}", c["lotes"], NUM2)
        L.f(ws, f"E{r_}", f"=C{r_}/D{r_}", c["costo_por_lote"], '"Bs" #,##0.00')
        if s == "A":
            continue
        d = ref_dif[f"{s}-A"]
        L.f(ws, f"F{r_}", f"=Escenarios!{d['media']}", c["delta"], NUM2)
        L.f(ws, f"G{r_}", f"=Escenarios!{d['LI']}", c["delta_lo"], NUM2, fill=F_SUB)
        L.f(ws, f"H{r_}", f"=Escenarios!{d['LS']}", c["delta_hi"], NUM2, fill=F_SUB)
        L.f(ws, f"I{r_}", f"=B{r_}/F{r_}", c["costo_lote_adicional"], '"Bs" #,##0.00', fill=F_OK)
        L.f(ws, f"J{r_}", f"=F{r_}*$B$9-B{r_}", c["beneficio"], BS, bold=True, fill=F_OK)
        L.f(ws, f"K{r_}", f"=G{r_}*$B$9-B{r_}", c["beneficio_lo"], BS)
        L.f(ws, f"L{r_}", f"=H{r_}*$B$9-B{r_}", c["beneficio_hi"], BS)
    mejor_b = max(("B", "E"), key=lambda s: C_[s]["beneficio"])
    mas_barato = min(("B", "E"), key=lambda s: C_[s]["costo_lote_adicional"])
    L.v(ws, "A17", "Mayor beneficio neto (entre B y E)", bold=True)
    L.f(ws, "B17", '=IF(J13>J14,"B","E")', mejor_b, fill=F_OK)
    L.v(ws, "A18", "Menor costo por lote adicional (entre B y E)", bold=True)
    L.f(ws, "B18", '=IF(I13<I14,"B","E")', mas_barato, fill=F_OK)
    L.v(ws, "A20", "B+E es un análisis adicional: la rúbrica pide dos escenarios de mejora (B y E). Beneficio neto = "
        "Δlotes × margen por lote − costo extra; su rango usa los límites del IC 95 % de la diferencia pareada.",
        borde=False)
    L.anchos(ws, [52, 14, 14, 10, 13, 12, 10, 10, 15, 17, 13, 13])
    ws.freeze_panes = "B12"

    # ---------------- Cuello de botella
    ws = L.hoja("Cuello de botella", "Fase IV · Identificación del cuello de botella (escenario A, promedio de 15 réplicas)",
                "ρ = fracción del turno procesando. Lq y Wq: cola de entrada (cinta) de cada máquina; en despacho, cola de camiones.")
    L.cab(ws, 4, ["Área", "ρ (procesando)", "Sin cajas", "Bloqueada", "En falla", "Lq", "Wq (min)", "Unidad de Lq"])
    ar = R_["areas"]["A"]
    rho_cols = [colA["rho_" + n] for n in CORTOS] + [colA["rho_Montacargas internos"], colA["rho_Despacho"]]
    for i, a in enumerate(ar):
        r_ = 5 + i
        L.v(ws, f"A{r_}", a["area"], bold=a["area"] == "Llenadora")
        c = rho_cols[i]
        L.f(ws, f"B{r_}", f"=AVERAGE('Réplicas A'!{c}5:{c}{4 + R})", a["rho"], PCT1,
            fill=F_RES if a["area"] == "Llenadora" else None)
        for j, k in enumerate(("sin_cajas", "bloqueada", "falla")):
            L.v(ws, f"{COL(3 + j)}{r_}", a[k], PCT1)
        L.v(ws, f"F{r_}", a["Lq"], NUM2)
        L.v(ws, f"G{r_}", a["Wq"], NUM3)
        L.v(ws, f"H{r_}", a["unidad"])
    n = len(ar)
    imax = int(np.argmax([a["rho"] for a in ar]))
    L.v(ws, f"A{6 + n}", "Área con mayor ρ", bold=True, fill=F_SUB)
    L.f(ws, f"B{6 + n}", f"=INDEX(A5:A{4 + n},MATCH(MAX(B5:B{4 + n}),B5:B{4 + n},0))", ar[imax]["area"], fill=F_RES)
    L.v(ws, f"A{7 + n}", "Máquina con mayor Lq (cajas)", bold=True, fill=F_SUB)
    iq = int(np.argmax([a["Lq"] for a in ar[:9]]))
    L.f(ws, f"B{7 + n}", f"=INDEX(A5:A13,MATCH(MAX(F5:F13),F5:F13,0))", ar[iq]["area"], fill=F_RES)
    L.v(ws, f"A{8 + n}", "Máquina con mayor Wq (min)", bold=True, fill=F_SUB)
    iw = int(np.argmax([a["Wq"] for a in ar[:9]]))
    L.f(ws, f"B{8 + n}", f"=INDEX(A5:A13,MATCH(MAX(G5:G13),G5:G13,0))", ar[iw]["area"], fill=F_RES)
    f0 = 11 + n
    L.v(ws, f"A{f0 - 1}", "La llenadora en cada escenario (promedio de 15 réplicas)", bold=True, borde=False)
    L.cab(ws, f0, ["Escenario", "ρ llenadora", "Sin cajas", "Bloqueada", "En falla", "Lq (cajas)", "Wq (min)", "Lotes x̄"])
    for i, s in enumerate(esc):
        a = R_["areas"][s][3]
        r_ = f0 + 1 + i
        L.v(ws, f"A{r_}", R_["meta"]["escenarios"][s])
        for j, (k, fm_) in enumerate((("rho", PCT1), ("sin_cajas", PCT1), ("bloqueada", PCT1), ("falla", PCT1),
                                      ("Lq", NUM2), ("Wq", NUM3))):
            L.v(ws, f"{COL(2 + j)}{r_}", a[k], fm_)
        L.v(ws, f"H{r_}", R_["ic"][s]["lotes"]["media"], NUM2)
    L.anchos(ws, [46, 14, 11, 11, 11, 11, 11, 12])
    ws.freeze_panes = "B5"

    faltan = L.guardar(ARCHIVO_XLSX)
    print(f"  Excel: {len(L.cache)} fórmulas con valor guardado; sin valor: {faltan} → {ARCHIVO_XLSX.name}")
    return ARCHIVO_XLSX


# ===========================================================================================
# PARTE 3 · INFORME WORD (+ PDF)
# ===========================================================================================
from docx import Document  # noqa: E402
from docx.enum.section import WD_ORIENT  # noqa: E402
from docx.enum.table import WD_TABLE_ALIGNMENT  # noqa: E402
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK  # noqa: E402
from docx.oxml import OxmlElement  # noqa: E402
from docx.oxml.ns import qn  # noqa: E402
from docx.shared import Cm, Pt, RGBColor  # noqa: E402

ARCHIVO_DOCX = PROY / "PEB_Informe_Proyecto_Final.docx"
CAPTURAS = [("captura_datos_cargados.png", "Simulador 3D · panel U4·U5 con «Datos cargados»: archivo .csv cargado por variable, con n, x̄ y S."),
            ("captura_resumen_global.png", "Simulador 3D · «Resumen global de planta»: ρ, Lq y Wq de las 9 máquinas, montacargas y despacho; en rojo el área con mayor ρ y mayor Wq."),
            ("captura_replicas_u6.png", "Simulador 3D · panel U6 «Réplicas terminales»: r réplicas, x̄, S, IC t, Tchebycheff, Shapiro-Wilk y r necesario."),
            ("captura_validacion.png", "Simulador 3D · validación del modelo base: distribuciones teóricas frente a datos cargados."),
            ("captura_fin_turno.png", "Simulador 3D · parada automática al llegar a T = 480 min y resumen del turno."),
            ("captura_costos.png", "Simulador 3D · comparación de escenarios con costos: costo por lote adicional y beneficio neto incremental.")]
PIE = dict(CAPTURAS)
SECCION1 = ["captura_datos_cargados.png", "captura_resumen_global.png", "captura_fin_turno.png"]
MEJORAS = [
    ("1", "Descarga directa a Excel", "Botón «Exportar a Excel» con XLSX.writeFile: funciona en cualquier navegador. Hojas Resumen, Tiempos de servicio, Tiempos de espera, Cola por minuto, Réplicas, Escenarios, etc."),
    ("2", "Parada automática del turno", "Campo «Turno (min)» (480 por defecto) en la barra superior. Al llegar a T la simulación se pausa sola y muestra el resumen del turno."),
    ("3", "Ejecutor de r réplicas", "Panel U6 «Réplicas terminales»: corre r réplicas sin dibujar el 3D, calcula x̄, S, IC t y Tchebycheff, Shapiro-Wilk y r necesario, y exporta la tabla."),
    ("4", "Weibull y control de semilla", "Weibull (fallas de la llenadora), log-logística, lognormal, triangular, Erlang, normal, exponencial y remuestreo empírico. Generador Blum-Blum-Shub con semilla editable y números aleatorios comunes (CRN)."),
    ("5", "Tablero global de KPIs", "«Resumen global de planta» compara en vivo las 9 máquinas + montacargas + despacho (ρ %, Lq, Wq, % bloqueada, sin cajas, en falla) y resalta en rojo el área con mayor ρ y mayor Wq; además, mapa de calor 3D."),
]
JUSTIFICACION = {
    "tbfLlen": "Weibull con k = 1,6 > 1: la tasa de fallas crece con el tiempo de operación (desgaste de válvulas, juntas y cabezales). Es la distribución típica de confiabilidad de equipos que envejecen; con k = 1 sería exponencial (sin memoria).",
    "repLlen": "Log-logística: tiempo positivo, asimétrico a la derecha y de cola pesada. La mayoría de las reparaciones son cortas, pero algunas fallas (cambio de pieza, espera de repuesto) duran mucho más. Su tasa de terminación primero sube y luego baja, como en reparaciones reales.",
    "repLav": "Lognormal: la reparación es producto de varios factores multiplicativos (diagnóstico × acceso × ajuste). Por el teorema central del límite sobre el logaritmo, el tiempo es lognormal: positivo y sesgado a la derecha.",
    "repPal": "Triangular (1; 3; 8): no hay registros, pero el supervisor puede dar un mínimo, un valor más probable y un máximo. Es la distribución estándar cuando solo se tiene juicio experto.",
    "viaje": "Erlang (k = 2): el viaje tiene dos etapas aproximadamente exponenciales (ida con carga y maniobra de descarga). La suma de k exponenciales es Erlang, y se genera por convolución.",
    "carga": "Normal: la carga de un camión suma muchas tareas pequeñas e independientes (pallets, verificación, amarre). Por el teorema central del límite el total es aproximadamente normal; con μ/σ ≈ 12 la probabilidad de un valor negativo es despreciable.",
}


def _sombrear(celda, color):
    tcPr = celda._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    tcPr.append(shd)


class Informe:
    def __init__(self):
        self.doc = Document()
        self.nt = self.nf = 0
        st = self.doc.styles
        st["Normal"].font.name = "Calibri"
        st["Normal"].font.size = Pt(11)
        st["Normal"].paragraph_format.space_after = Pt(6)
        st["Normal"].paragraph_format.line_spacing = 1.12
        for n, tam in (("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 11.5)):
            st[n].font.name = "Calibri"
            st[n].font.size = Pt(tam)
            st[n].font.color.rgb = RGBColor(0x1F, 0x4E, 0x79)
        sec = self.doc.sections[0]
        sec.page_width, sec.page_height = Cm(21.59), Cm(27.94)
        for m in ("left_margin", "right_margin"):
            setattr(sec, m, Cm(2.3))
        sec.top_margin = sec.bottom_margin = Cm(2.2)

    def p(self, texto="", bold=False, italic=False, size=None, align=None, color=None, after=None):
        par = self.doc.add_paragraph()
        self._runs(par, texto, bold, italic, size, color)
        if align == "c":
            par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        elif align == "j":
            par.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        if after is not None:
            par.paragraph_format.space_after = Pt(after)
        return par

    @staticmethod
    def _runs(par, texto, bold=False, italic=False, size=None, color=None):
        """**negrita** dentro del texto."""
        for i, trozo in enumerate(texto.split("**")):
            if not trozo:
                continue
            r = par.add_run(trozo)
            r.bold = bold or (i % 2 == 1)
            r.italic = italic
            if size:
                r.font.size = Pt(size)
            if color:
                r.font.color.rgb = RGBColor.from_string(color)

    def h(self, texto, nivel=1):
        return self.doc.add_heading(texto, nivel)

    def viñeta(self, texto, numerada=False):
        par = self.doc.add_paragraph(style="List Number" if numerada else "List Bullet")
        self._runs(par, texto)
        par.paragraph_format.space_after = Pt(3)
        return par

    def formula(self, texto):
        par = self.doc.add_paragraph()
        par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = par.add_run(texto)
        r.font.name = "Cambria Math"
        r.font.size = Pt(11)
        par.paragraph_format.space_after = Pt(4)
        return par

    def tabla(self, titulo, cab, filas, anchos=None, tam=9, resaltar=None, nota=None):
        self.nt += 1
        cap = self.p(f"Tabla {self.nt}. {titulo}", bold=True, size=9.5, color="1F4E79", after=2)
        cap.paragraph_format.keep_with_next = True
        t = self.doc.add_table(rows=1, cols=len(cab))
        t.style = "Table Grid"
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for j, c in enumerate(cab):
            cel = t.rows[0].cells[j]
            cel.text = ""
            self._runs(cel.paragraphs[0], c, bold=True, size=tam, color="FFFFFF")
            cel.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
            _sombrear(cel, "1F4E79")
        for i, fila in enumerate(filas):
            cells = t.add_row().cells
            for j, v in enumerate(fila):
                cells[j].text = ""
                self._runs(cells[j].paragraphs[0], str(v), size=tam)
                cells[j].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.LEFT if j == 0 else WD_ALIGN_PARAGRAPH.CENTER
                if resaltar and resaltar(i, fila):
                    _sombrear(cells[j], "FCE4D6")
                elif i % 2 == 1:
                    _sombrear(cells[j], "F2F6FB")
        if anchos:
            for fila in t.rows:
                for j, a in enumerate(anchos):
                    fila.cells[j].width = Cm(a)
        if nota:
            self.p(nota, italic=True, size=8.5, after=8)
        else:
            self.p("", after=2)
        return t

    def figura(self, ruta, pie, ancho=16.5):
        if not Path(ruta).exists():
            return False
        self.nf += 1
        par = self.doc.add_paragraph()
        par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        par.add_run().add_picture(str(ruta), width=Cm(ancho))
        par.paragraph_format.keep_with_next = True
        self.p(f"Figura {self.nf}. {pie}", italic=True, size=9, align="c", after=10)
        return True

    def salto(self):
        self.doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def construir_word(R_, figs):
    print("Word ...")
    I = Informe()
    ic_, d, co, va, rn = R_["ic"], R_["diferencias"], R_["costos"], R_["validacion"], R_["r_necesario"]
    A = R_["replicas"]["A"]
    icA, swA = R_["ic_A"], R_["shapiro_A"]
    ml = COSTOS["margen_caja"] * COSTOS["cajas_lote"]

    def ivl(c, dd=2, lo="lo_t", hi="hi_t"):
        return f"[{bo(c[lo], dd)} ; {bo(c[hi], dd)}]"

    # ---------------- portada
    for t, kw in [("UNIVERSIDAD PRIVADA DEL VALLE", dict(bold=True, size=14)),
                  ("Facultad de Ciencias Empresariales y Sociales", dict(size=11)),
                  ("Ingeniería en Ciencia de Datos e Inteligencia de Negocios", dict(size=11)), ("", {}), ("", {}),
                  ("PROYECTO FINAL DE SIMULACIÓN", dict(bold=True, size=13, color="666666")),
                  ("Simulación de eventos discretos de la línea de envasado y despacho de la Planta Embotelladora de Bebidas (PEB, caso ficticio)",
                   dict(bold=True, size=20, color="1F4E79")),
                  ("Fases I a IV: datos de entrada, réplicas terminales, intervalos de confianza, validación y comparación de escenarios",
                   dict(italic=True, size=12)), ("", {}), ("", {})]:
        I.p(t, align="c", **kw)
    for k, v in (("Materia", MATERIA), ("Docente", DOCENTE), ("Estudiante", ESTUDIANTE), ("Fecha", FECHA)):
        I.p(f"**{k}:** {v}", align="c", size=12, after=4)
    I.p("")
    I.p("Planta ilustrativa: todos los parámetros y costos son supuestos didácticos, no datos reales de la PEB.",
        italic=True, size=9, align="c", color="666666")
    I.salto()

    # ---------------- resumen ejecutivo
    I.h("Resumen ejecutivo", 1)
    I.p(f"Se simuló un turno de **480 min** de una línea de envasado de cerveza (9 máquinas en serie, montacargas y despacho) "
        f"con **15 réplicas independientes** por escenario y números aleatorios comunes. En la operación actual (A) la línea "
        f"termina en promedio **{bo(ic_['A']['lotes']['media'], 1)} lotes** de 80 cajas por turno, con IC 95 % "
        f"{ivl(ic_['A']['lotes'], 1)}. El cuello de botella es la **llenadora-coronadora**: ρ = {pct(R_['areas']['A'][3]['rho'])}, "
        f"Lq = {bo(R_['areas']['A'][3]['Lq'], 1)} cajas y Wq = {bo(ic_['A']['wq']['media'], 2)} min.", align="j")
    I.p(f"Las dos mejoras sobre la llenadora aumentan la producción de forma estadísticamente significativa. "
        f"**E (55 cajas/min)** da {bo(ic_['E']['lotes']['media'], 1)} lotes {ivl(ic_['E']['lotes'], 1)}: "
        f"+{bo(d['E-A']['media'], 1)} lotes por turno frente a A (IC pareado {ivl(d['E-A'], 1)}). "
        f"**B (preventivo)** da {bo(ic_['B']['lotes']['media'], 1)} lotes {ivl(ic_['B']['lotes'], 1)}: "
        f"+{bo(d['B-A']['media'], 1)} lotes {ivl(d['B-A'], 1)}. E supera a B en {bo(d['E-B']['media'], 1)} lotes {ivl(d['E-B'], 1)}.", align="j")
    I.p(f"Con los costos supuestos, **E maximiza los lotes y el beneficio neto incremental** "
        f"(≈ Bs {bo(co['E']['beneficio'], 0)} por turno, rango Bs {bo(co['E']['beneficio_lo'], 0)} – {bo(co['E']['beneficio_hi'], 0)}), "
        f"mientras que **B es la mejora más barata por lote adicional** (Bs {bo(co['B']['costo_lote_adicional'], 0)} frente a "
        f"Bs {bo(co['E']['costo_lote_adicional'], 0)} de E). Se recomienda E y evaluar B como complemento: "
        f"juntas (análisis adicional) suman {bo(d['BE-A']['media'], 1)} lotes {ivl(d['BE-A'], 1)}. "
        f"Son estimaciones con incertidumbre, no valores exactos: cada turno real puede quedar fuera de la media.", align="j")

    # ---------------- 1 archivos y simulador
    I.h("1. Archivos de datos y simulador mejorado", 1)
    I.p("**Fase I.** Se eligieron seis variables de cinco áreas críticas (llenadora, lavadora, paletizadora, montacargas internos "
        "y despacho). Para cada una se generaron n = 1.000 tiempos con los métodos de la Unidad 5 sobre el generador "
        "Blum-Blum-Shub (semilla 2026, una corriente por archivo). Los archivos están en simulacion_final/datos_entrada/ "
        "y se cargan en el simulador con la opción «Datos cargados» (remuestreo empírico).", align="j")
    I.tabla("Archivos de datos de entrada (columna única tiempo_min, en minutos)",
            ["Archivo .csv", "Área", "Variable", "Distribución", "Método U5", "n", "x̄", "S"],
            [[f["archivo"], f["area"], f["variable"], f["distribucion"], f["metodo"], bo(f["n"], 0), bo(f["media"], 2), bo(f["desv"], 2)]
             for f in R_["fase1"]], anchos=[4.2, 2.6, 2.8, 1.9, 2.8, 1.1, 1.2, 1.2], tam=8)
    I.p("**Simulador.** La guía sugiere cinco mejoras técnicas sobre el simulador HTML del docente. El equipo las implementó en "
        "su propio simulador 3D de la planta PEB (PEB_Simulacion_3D.html), cuyo motor de eventos discretos es idéntico al "
        "modelo de Python usado en este informe (misma semilla, mismos números).", align="j")
    I.tabla("Mejoras técnicas implementadas en el simulador 3D", ["N.º", "Mejora", "Qué hace en el simulador PEB"],
            MEJORAS, anchos=[1.0, 4.0, 11.5], tam=8.5,
            nota="Además: opción «Datos cargados» por variable en el panel U4·U5 (carga de .csv/.txt, muestra n, x̄ y S) "
                 "y botón de validación teórico vs datos cargados en U6.")
    for archivo in SECCION1:
        I.figura(FIG / archivo, PIE[archivo], ancho=15.5)

    # ---------------- 2 datos de entrada
    I.h("2. Análisis de los datos de entrada", 1)
    I.h("2.1 Justificación de cada distribución", 2)
    for f in R_["fase1"]:
        I.viñeta(f"**{f['area']} · {f['variable']}.** {JUSTIFICACION[f['clave']]}")
    I.h("2.2 Parámetros iniciales y estadísticos de los archivos", 2)

    def par_txt(pp):
        return "; ".join(f"{k} = {bo(v, 2) if isinstance(v, float) else v}" for k, v in pp.items())
    I.tabla("Parámetros iniciales y comparación de x̄ y S con los valores teóricos",
            ["Variable", "Distribución", "Parámetros", "μ teórica", "x̄", "Error x̄", "σ teórica", "S", "Error S"],
            [[f"{f['area']} · {f['variable']}", f["distribucion"], par_txt(f["parametros"]), bo(f["media_teorica"], 2), bo(f["media"], 2),
              pct((f["media"] - f["media_teorica"]) / f["media_teorica"]), bo(f["desv_teorica"], 2), bo(f["desv"], 2),
              pct((f["desv"] - f["desv_teorica"]) / f["desv_teorica"])] for f in R_["fase1"]],
            anchos=[4.0, 1.9, 3.0, 1.4, 1.3, 1.3, 1.4, 1.3, 1.3], tam=8)
    ll = next(f for f in R_["fase1"] if f["clave"] == "repLlen")
    I.p(f"Las medias muestrales quedan cerca de las teóricas. La excepción es la **S de la log-logística** de la reparación "
        f"de la llenadora: S = {bo(ll['desv'], 2)} frente a σ = {bo(ll['desv_teorica'], 2)}. No es un error del generador. "
        f"Con α = 2,71 la distribución tiene **cola pesada**: el momento de orden k existe solo si k < α, así que el momento de "
        f"orden 4 es infinito. Entonces la varianza de S² también es infinita y S converge muy lento: unos pocos valores "
        f"extremos, raros en 1.000 datos, cargan gran parte de σ. Por eso la bondad de ajuste se juzga con la forma de la "
        f"distribución (K-S y χ²), no solo con S.", align="j")
    I.figura(figs["histogramas"], "Histogramas de los seis archivos (n = 1.000) con la densidad teórica superpuesta. "
             "En la log-logística se omite el 0,5 % superior para que se vea la forma.")
    I.h("2.3 Pruebas de bondad de ajuste", 2)
    I.p("Hipótesis: H₀: los datos siguen la distribución teórica indicada; H₁: no la siguen. Nivel α = 0,05. "
        "Los parámetros se conocen de antemano (no se estiman de los datos), por lo que los grados de libertad son k − 1.", align="j")
    I.formula("Kolmogorov-Smirnov:  D = máx | Fₙ(x) − F₀(x) |,   D crítico ≈ 1,36/√n = 1,36/√1000 = 0,0430")
    I.formula("Chi-cuadrada (k = 20 clases equiprobables, Eᵢ = 1000/20 = 50):  χ² = Σ (Oᵢ − Eᵢ)²/Eᵢ,   χ²₀,₀₅;₁₉ = 30,14")
    I.tabla("Resultados de las pruebas de bondad de ajuste (α = 0,05)",
            ["Variable", "Distribución", "D", "p K-S", "Decisión K-S", "χ²", "p χ²", "Decisión χ²"],
            [[f"{f['area']} · {f['variable']}", f["distribucion"], bo(f["bondad"]["D"], 4), bo(f["bondad"]["p_ks"], 3),
              "No se rechaza H₀" if f["bondad"]["ks_ok"] else "Se rechaza H₀", bo(f["bondad"]["chi2"], 2),
              bo(f["bondad"]["p_chi"], 3), "No se rechaza H₀" if f["bondad"]["chi_ok"] else "Se rechaza H₀"]
             for f in R_["fase1"]], anchos=[4.2, 2.0, 1.3, 1.3, 2.4, 1.3, 1.3, 2.4], tam=8,
            resaltar=lambda i, fila: "Se rechaza" in fila[4] or "Se rechaza" in fila[7])
    n_ok = sum(f["bondad"]["ks_ok"] and f["bondad"]["chi_ok"] for f in R_["fase1"])
    I.p(f"En {n_ok} de 6 archivos ninguna de las dos pruebas rechaza H₀ al 5 %. Es lo esperado: los datos se generaron con esas "
        f"distribuciones, y las pruebas confirman que los métodos de la U5 (transformada inversa, Box-Muller y convolución) "
        f"reproducen la forma correcta.", align="j")
    for f in R_["fase1"]:
        b = f["bondad"]
        if not (b["ks_ok"] and b["chi_ok"]):
            prueba, otra = ("χ²", f"K-S no rechaza (p = {bo(b['p_ks'], 3)})") if b["ks_ok"] else ("K-S", f"χ² da p = {bo(b['p_chi'], 3)}")
            I.p(f"**Caso a explicar: {f['area']} · {f['variable']}.** La prueba {prueba} rechaza H₀ por poco "
                f"(χ² = {bo(b['chi2'], 2)} > {bo(b['chi2_crit'], 2)}, p = {bo(b['p_chi'], 3)}), mientras que {otra}. "
                f"El rechazo se debe sobre todo a una clase con pocas observaciones (mín. {min(b['observadas'])} frente a 50 esperadas). "
                f"Con 6 archivos × 2 pruebas = 12 pruebas al 5 %, se espera en promedio 0,6 rechazos falsos aunque todas las "
                f"distribuciones sean correctas, y el dato sí proviene de una normal (Box-Muller). La decisión es mantener la "
                f"normal: K-S, que usa los datos sin agrupar, no la rechaza y la media y la desviación coinciden con las teóricas. "
                f"No se cambió el número de clases para «aprobar» la prueba.", align="j")

    # ---------------- 3 réplicas y validación
    I.h("3. Réplicas, intervalos de confianza y validación del modelo base", 1)
    I.h("3.1 Diseño de la corrida", 2)
    I.p("La simulación es **terminal**: cada réplica es un turno de T = 480 min que empieza con la línea vacía, así que no hay "
        "periodo de calentamiento que eliminar. Cada réplica j usa corrientes BBS propias, por lo que las r réplicas son "
        "**independientes** entre sí. La réplica j usa las mismas corrientes en todos los escenarios (números aleatorios "
        "comunes), lo que permite compararlos por pares. KPI principal: **lotes** = pallets de 80 cajas terminados y enviados "
        "al almacén en el turno.", align="j")
    I.h("3.2 Tabla de réplicas del escenario A", 2)
    I.tabla("Escenario A · resultados por réplica (T = 480 min)",
            ["Rép.", "Lotes", "Cajas", "OEE", "ρ llenad.", "ρ mont. int.", "ρ despacho", "Lq llen. (cajas)", "Wq llen. (min)",
             "Lq camiones", "Wq camiones (min)"],
            [[x["replica"], x["lotes"], bo(x["cajas"], 0), pct(x["oee"]), pct(x["rho_Llenadora"]), pct(x["rho_Montacargas internos"]),
              pct(x["rho_Despacho"]), bo(x["Lq_llen"], 1), bo(x["Wq_llen"], 3), bo(x["Lq_cam"], 2), bo(x["Wq_cam"], 2)] for x in A]
            + [["x̄", bo(icA["lotes"]["media"], 2), bo(np.mean([x["cajas"] for x in A]), 0), pct(np.mean([x["oee"] for x in A])),
                pct(np.mean([x["rho_Llenadora"] for x in A])), pct(np.mean([x["rho_Montacargas internos"] for x in A])),
                pct(np.mean([x["rho_Despacho"] for x in A])), bo(np.mean([x["Lq_llen"] for x in A]), 1), bo(icA["wq"]["media"], 3),
                bo(np.mean([x["Lq_cam"] for x in A]), 2), bo(np.mean([x["Wq_cam"] for x in A]), 2)]],
            tam=7.5, resaltar=lambda i, fila: fila[0] == "x̄")
    I.tabla("Escenario A · utilización ρ (fracción del turno procesando) por área y réplica",
            ["Rép."] + ["Despal.", "Lavad.", "EBI", "Llenad.", "Paste.", "Etiq.", "FBI", "Encaj.", "Paletiz.", "Mont. int.", "Desp."],
            [[x["replica"]] + [bo(100 * x["rho_" + n], 1) for n in CORTOS + ["Montacargas internos", "Despacho"]] for x in A],
            tam=7.5, nota="Valores en %. Las máquinas antes de la llenadora pasan la mayor parte del turno bloqueadas (su cinta "
                          "de salida está llena) y las de después, sin cajas: por eso su ρ es menor (sección 4.1).")
    I.figura(figs["replicas"], "Lotes y Wq de la llenadora en cada réplica del escenario A, con la media y la banda del IC t 95 %.")

    I.h("3.3 Cálculo paso a paso de los intervalos de confianza", 2)
    for k, nombre, uni, dd in (("lotes", "Lotes por turno", "lotes", 2), ("wq", "Wq de la llenadora", "min", 4)):
        c = icA[k]
        v = [x["lotes"] if k == "lotes" else x["Wq_llen"] for x in A]
        ss = sum((xi - c["media"]) ** 2 for xi in v)
        I.p(f"**{nombre}** (r = {c['r']}, α = 0,05):", after=2)
        I.formula(f"x̄ = Σxⱼ / r = {bo(sum(v), dd)} / {c['r']} = {bo(c['media'], dd)} {uni}")
        I.formula(f"S = √[ Σ(xⱼ − x̄)² / (r − 1) ] = √( {bo(ss, dd)} / {c['r'] - 1} ) = {bo(c['S'], dd)} {uni}")
        I.formula(f"t(α/2, r−1) = t(0,025; {c['r'] - 1}) = {bo(c['t'], 4)}")
        I.formula(f"IC t:  x̄ ± t·S/√r = {bo(c['media'], dd)} ± {bo(c['t'], 4)} · {bo(c['S'], dd)}/√{c['r']} = "
                  f"{bo(c['media'], dd)} ± {bo(c['h_t'], dd)}  →  {ivl(c, dd)}")
        I.formula(f"IC Tchebycheff:  x̄ ± S/√(r·α) = {bo(c['media'], dd)} ± {bo(c['S'], dd)}/√({c['r']}·0,05) = "
                  f"{bo(c['media'], dd)} ± {bo(c['h_tch'], dd)}  →  {ivl(c, dd, 'lo_tch', 'hi_tch')}")
    I.p(f"El IC de Tchebycheff no supone normalidad y por eso es más ancho: su semiancho es "
        f"{bo(icA['lotes']['h_tch'] / icA['lotes']['h_t'], 2)} veces el del IC t. Garantiza al menos 95 % de confianza "
        f"para cualquier distribución, a cambio de menos precisión.", align="j")
    I.figura(figs["ic_t_tch"], "IC 95 % t-Student frente a IC de Tchebycheff, escenario A.")

    I.h("3.4 Normalidad de las réplicas (Shapiro-Wilk)", 2)
    I.p(f"H₀: los r = 15 valores provienen de una normal. Lotes: W = {bo(swA['lotes']['W'], 4)}, p = {bo(swA['lotes']['p'], 4)}. "
        f"Wq de la llenadora: W = {bo(swA['wq']['W'], 4)}, p = {bo(swA['wq']['p'], 4)}. "
        + ("En ambos casos p > 0,05: no se rechaza la normalidad, y el IC t es el adecuado. "
           if swA["lotes"]["normal"] and swA["wq"]["normal"] else "Se rechaza la normalidad en algún caso: se reporta Tchebycheff. ")
        + "Esto es razonable: los lotes de un turno son la suma de muchos ciclos, y por el teorema central del límite su "
          "distribución se aproxima a la normal. Para Wq el p está más cerca de 0,05, así que el IC de Tchebycheff se presenta "
          "como respaldo conservador.", align="j")
    I.figura(figs["normalidad"], "Gráficos Q-Q normales de lotes y Wq de la llenadora (escenario A, r = 15).", ancho=14)

    I.h("3.5 ¿Alcanzan r = 15 réplicas? (margen de error e al 95 %)", 2)
    for k, nombre, dd in (("lotes", "Lotes", 2), ("wq", "Wq de la llenadora", 4)):
        c, q = icA[k], rn[k]
        I.formula(f"{nombre}: e = {bo(100 * q['e_pct'], 0)} % · x̄ = {bo(q['e'], dd)};   r* = (t·S/e)² = "
                  f"({bo(q['t'], 4)} · {bo(c['S'], dd)} / {bo(q['e'], dd)})² = {bo(q['r_t'], 2)}  →  {q['r_t_entero']} réplicas")
    if rn["lotes"]["cumple"] and rn["wq"]["cumple"]:
        I.p(f"Las dos variables necesitan menos réplicas de las que se corrieron ({rn['lotes']['r_t_entero']} y "
            f"{rn['wq']['r_t_entero']} ≤ 15). Con r = 15 el semiancho real del IC t es {bo(icA['lotes']['h_t'], 2)} lotes "
            f"(< e = {bo(rn['lotes']['e'], 2)}) y {bo(icA['wq']['h_t'], 4)} min (< e = {bo(rn['wq']['e'], 4)}). "
            f"**r = 15 cumple el margen de error.** Como contraste, si no se pudiera suponer normalidad, Tchebycheff pediría "
            f"r* = S²/(α·e²) = {bo(rn['lotes']['r_tch'], 1)} réplicas para lotes y {bo(rn['wq']['r_tch'], 1)} para Wq: "
            f"esa es la razón para verificar la normalidad antes de elegir el método.", align="j")
    else:
        a = R_["ampliacion"]
        I.p(f"r = 15 no alcanza: se necesitan {a['r']} réplicas. Se corrieron las que faltaban. Nuevo IC t de lotes: "
            f"{bo(a['lotes']['media'], 2)} {ivl(a['lotes'])}; de Wq: {bo(a['wq']['media'], 4)} {ivl(a['wq'], 4)}.", align="j")
    I.figura(FIG / "captura_replicas_u6.png", PIE["captura_replicas_u6.png"] + " Coincide con Python: x̄ = 224,8 lotes, "
             "W = 0,9251, p = 0,230 y r* = 9.", ancho=15.5)
    I.figura(figs["r_necesario"], "Media acumulada de lotes con su IC t y semiancho del IC frente al margen e = 4 % de x̄, según r.")

    I.h("3.6 Validación del modelo base: distribuciones teóricas frente a datos cargados", 2)
    I.p("Se corrió el escenario A dos veces con las mismas 15 réplicas: (1) con las distribuciones teóricas y (2) en modo "
        "«datos cargados», donde las seis variables se remuestrean de los archivos .csv de la Fase I. Si el modelo y los datos "
        "son coherentes, los IC deben solaparse.", align="j")
    vt, vd = va["ic_teorico"], va["ic_datos"]
    I.tabla("Validación del modelo base (IC t 95 %, r = 15)",
            ["Indicador", "A · teórico x̄", "IC 95 %", "A · datos cargados x̄", "IC 95 %", "¿Se solapan?", "p Welch"],
            [["Lotes por turno", bo(vt["lotes"]["media"], 2), ivl(vt["lotes"]), bo(vd["lotes"]["media"], 2), ivl(vd["lotes"]),
              "Sí" if va["solapa"]["lotes"] else "No", bo(va["welch"]["lotes"]["p"], 3)],
             ["Wq llenadora (min)", bo(vt["wq"]["media"], 4), ivl(vt["wq"], 4), bo(vd["wq"]["media"], 4), ivl(vd["wq"], 4),
              "Sí" if va["solapa"]["wq"] else "No", bo(va["welch"]["wq"]["p"], 3)]],
            anchos=[3.2, 2.0, 3.0, 2.6, 3.0, 1.6, 1.4], tam=8.5)
    ok = va["solapa"]["lotes"] and va["solapa"]["wq"]
    I.p(("Los IC **se solapan** para los lotes y para Wq, y la prueba t de Welch no rechaza la igualdad de medias "
         f"(p = {bo(va['welch']['lotes']['p'], 3)} y {bo(va['welch']['wq']['p'], 3)} > 0,05). "
         "**No hay evidencia de que el modelo con datos cargados difiera del modelo teórico: el modelo base se considera válido** "
         "para los fines de este estudio. " if ok else
         "Algún par de IC no se solapa: hay diferencia entre el modelo teórico y los datos cargados; se debe revisar. ")
        + "Nota: Welch supone muestras independientes; con números aleatorios comunes ambas corridas están correlacionadas, por "
          "eso es solo un complemento. La validación es interna (datos generados); con registros reales de la planta "
          "se repetiría la misma prueba.", align="j")
    I.figura(figs["validacion"], "IC 95 % de lotes y Wq de la llenadora: modelo con distribuciones teóricas frente a datos cargados.")
    I.figura(FIG / "captura_validacion.png", PIE["captura_validacion.png"], ancho=15.5)

    # ---------------- 4 escenarios
    I.h("4. Cuello de botella y comparación de escenarios", 1)
    I.h("4.1 Identificación del cuello de botella", 2)
    ar = R_["areas"]["A"]
    I.tabla("Escenario A · indicadores por área (promedio de 15 réplicas)",
            ["Área", "ρ (procesando)", "Sin cajas", "Bloqueada", "En falla", "Lq", "Wq (min)", "Unidad Lq"],
            [[a["area"], pct(a["rho"]), pct(a["sin_cajas"]) if a["sin_cajas"] is not None else "—",
              pct(a["bloqueada"]) if a["bloqueada"] is not None else "—", pct(a["falla"]) if a["falla"] is not None else "—",
              bo(a["Lq"], 1) if a["Lq"] is not None else "—", bo(a["Wq"], 2) if a["Wq"] is not None else "—", a["unidad"]]
             for a in ar], anchos=[3.8, 2.0, 1.8, 1.8, 1.6, 1.4, 1.5, 1.8], tam=8.5,
            resaltar=lambda i, fila: fila[0] == "Llenadora",
            nota="Lq y Wq de cada máquina se refieren a su cinta de entrada; en despacho, a la cola de camiones. "
                 "Wq = Lq/λ (ley de Little).")
    lla = ar[3]
    I.p(f"La **llenadora-coronadora** es el cuello de botella por los tres criterios: tiene la mayor utilización "
        f"(ρ = {pct(lla['rho'])}), la cola de entrada más larga (Lq = {bo(lla['Lq'], 1)} cajas) y la mayor espera "
        f"(Wq = {bo(lla['Wq'], 2)} min). Además, su patrón confirma el diagnóstico: las máquinas **antes** de ella pasan "
        f"la mayor parte del turno **bloqueadas** (su cinta de salida está llena porque la llenadora no da abasto) y las "
        f"**después** pasan una parte importante **sin cajas** (esperan a la llenadora). La llenadora es la más lenta "
        f"(50 cajas/min frente a 56–62 del resto) y la que más falla (Weibull, η = 150 min). Por eso las dos mejoras atacan "
        f"esa máquina.", align="j")
    I.figura(figs["cuello"], "Estado de cada máquina, Lq y Wq de su cola de entrada (escenario A). En naranja, la llenadora.")

    I.h("4.2 Escenarios de mejora", 2)
    I.viñeta("**B · Mantenimiento preventivo de la llenadora:** cambio planificado de piezas de desgaste fuera del turno. "
             "La vida característica de la Weibull sube de η = 150 a 270 min (menos fallas por turno).")
    I.viñeta("**E · Llenadora más rápida:** servomotores y ajuste de la llenadora de 50 a 55 cajas/min.")
    I.viñeta("**B+E (análisis adicional):** ambas mejoras juntas. La rúbrica pide dos escenarios; este se muestra como extensión.")
    I.tabla("Resultados por escenario (r = 15, IC t 95 %)",
            ["Escenario", "Lotes x̄", "IC 95 % lotes", "S lotes", "Wq llen. x̄ (min)", "IC 95 % Wq", "Lq llen. (cajas)", "ρ llenad.", "SW p lotes"],
            [[R_["meta"]["escenarios"][s], bo(ic_[s]["lotes"]["media"], 2), ivl(ic_[s]["lotes"]), bo(ic_[s]["lotes"]["S"], 2),
              bo(ic_[s]["wq"]["media"], 3), ivl(ic_[s]["wq"], 3), bo(ic_[s]["lq"]["media"], 1), pct(R_["areas"][s][3]["rho"]),
              bo(R_["shapiro"][s]["lotes"]["p"], 3)] for s in ("A", "B", "E", "BE")],
            anchos=[4.4, 1.4, 2.6, 1.2, 1.6, 2.3, 1.5, 1.4, 1.3], tam=8)
    sol_AB = ic_["A"]["lotes"]["hi_t"] >= ic_["B"]["lotes"]["lo_t"]
    sol_BE = ic_["B"]["lotes"]["hi_t"] >= ic_["E"]["lotes"]["lo_t"]
    sol_AE = ic_["A"]["lotes"]["hi_t"] >= ic_["E"]["lotes"]["lo_t"]
    I.p(f"Comparando solo los IC: el de E {'se solapa' if sol_AE else 'no se solapa'} con el de A, así que E es mejor que A "
        f"{'' if sol_AE else 'con 95 % de confianza'}; en cambio, el IC de B {'se solapa' if sol_AB else 'no se solapa'} con el de A y "
        f"el de E {'se solapa' if sol_BE else 'no se solapa'} con el de B. El solapamiento de dos IC no prueba que las medias sean "
        f"iguales: es un criterio conservador. Para decidir se usa la comparación pareada (4.3), que aprovecha los números "
        f"aleatorios comunes.", align="j")
    I.figura(figs["ic_escenarios"], "IC 95 % de lotes por turno y de Wq de la llenadora para A, B, E y B+E.")

    I.h("4.3 Comparación estadística: diferencias pareadas", 2)
    I.p("Como la réplica j usa los mismos números aleatorios en todos los escenarios, se calcula la diferencia dⱼ = Xⱼ − Yⱼ "
        "en cada réplica y se construye el IC t de su media. Los CRN eliminan el ruido común, y el IC de la diferencia es "
        "mucho más angosto que el de cada escenario por separado.", align="j")
    I.formula("d̄ ± t(0,025; r−1) · S_d / √r;   si el IC no contiene 0, la diferencia es significativa al 5 %")
    nom = {"B-A": "B − A", "E-A": "E − A", "E-B": "E − B", "BE-A": "(B+E) − A (adicional)", "BE-E": "(B+E) − E (adicional)"}
    I.tabla("Diferencias pareadas de lotes por turno (r = 15)",
            ["Comparación", "d̄", "S_d", "t", "Semiancho", "IC 95 %", "¿Significativa?"],
            [[nom[k], bo(d[k]["media"], 2), bo(d[k]["S"], 2), bo(d[k]["t"], 4), bo(d[k]["h_t"], 2), ivl(d[k]),
              "Sí (IC sin 0)" if d[k]["significativa"] else "No (IC con 0)"] for k in nom],
            anchos=[4.4, 1.4, 1.4, 1.4, 1.7, 2.8, 2.6], tam=8.5)
    dea = d["E-A"]
    I.p(f"Ejemplo (E − A): d̄ = {bo(dea['media'], 2)}, S_d = {bo(dea['S'], 2)}; IC = {bo(dea['media'], 2)} ± "
        f"{bo(dea['t'], 4)} · {bo(dea['S'], 2)}/√15 = {bo(dea['media'], 2)} ± {bo(dea['h_t'], 2)} → {ivl(dea)}. "
        f"Los tres IC (B − A, E − A y E − B) excluyen el 0: **con 95 % de confianza, B y E aumentan la producción frente a A, "
        f"y E produce más que B.** La reducción de Wq también es significativa "
        f"(E − A: {bo(R_['diferencias_wq']['E-A']['media'], 3)} min {ivl(R_['diferencias_wq']['E-A'], 3)}).", align="j")
    I.figura(figs["pareadas"], "IC 95 % de las diferencias pareadas de lotes. La línea discontinua marca el 0.", ancho=14)

    I.h("4.4 Análisis de costos", 2)
    I.p(f"Supuestos ilustrativos (editables en la hoja «Costos» del Excel): costo operativo del turno en A = Bs {bo(COSTOS['costo_A'], 0)}; "
        f"B agrega Bs {bo(COSTOS['extra_B'], 0)} por turno (técnicos, repuestos y parada planificada fuera del turno); "
        f"E agrega Bs {bo(COSTOS['extra_E'], 0)} por turno (amortización de servomotores y energía); margen de contribución "
        f"Bs {bo(COSTOS['margen_caja'], 0)} por caja, es decir Bs {bo(ml, 0)} por lote de 80 cajas.", align="j")
    I.formula("Costo por lote adicional = costo extra / Δlotes;   Beneficio neto = Δlotes · 1.920 − costo extra")
    I.tabla("Costos por escenario (Bs por turno)",
            ["Escenario", "Costo del turno", "Lotes x̄", "Costo por lote", "Δ lotes vs A [IC 95 %]", "Costo por lote adicional",
             "Beneficio neto incremental", "Rango del beneficio"],
            [[R_["meta"]["escenarios"][s], bo(co[s]["costo_turno"], 0), bo(co[s]["lotes"], 2), bo(co[s]["costo_por_lote"], 2),
              "—" if s == "A" else f"{bo(co[s]['delta'], 2)} {ivl(dict(lo_t=co[s]['delta_lo'], hi_t=co[s]['delta_hi']))}",
              "—" if s == "A" else bo(co[s]["costo_lote_adicional"], 2), "—" if s == "A" else bo(co[s]["beneficio"], 0),
              "—" if s == "A" else f"{bo(co[s]['beneficio_lo'], 0)} a {bo(co[s]['beneficio_hi'], 0)}"] for s in ("A", "B", "E", "BE")],
            anchos=[3.9, 1.6, 1.3, 1.5, 2.9, 1.7, 1.9, 2.3], tam=8)
    I.p(f"Ejemplo (E): costo por lote adicional = {bo(COSTOS['extra_E'], 0)} / {bo(co['E']['delta'], 2)} = Bs "
        f"{bo(co['E']['costo_lote_adicional'], 2)}; beneficio = {bo(co['E']['delta'], 2)} · 1.920 − {bo(COSTOS['extra_E'], 0)} = "
        f"Bs {bo(co['E']['beneficio'], 0)} por turno. Con los límites del IC pareado, el beneficio de E está entre "
        f"Bs {bo(co['E']['beneficio_lo'], 0)} y {bo(co['E']['beneficio_hi'], 0)}; el de B, entre Bs {bo(co['B']['beneficio_lo'], 0)} "
        f"y {bo(co['B']['beneficio_hi'], 0)}. Ambos rangos son positivos: las dos mejoras se pagan con los supuestos dados. "
        f"El costo por lote del turno también baja: de Bs {bo(co['A']['costo_por_lote'], 2)} (A) a Bs {bo(co['B']['costo_por_lote'], 2)} (B) "
        f"y Bs {bo(co['E']['costo_por_lote'], 2)} (E).", align="j")
    I.figura(figs["beneficio"], "Beneficio neto incremental por turno frente a A, con el rango que da el IC 95 % de Δlotes.", ancho=14)
    I.figura(FIG / "captura_costos.png", PIE["captura_costos.png"], ancho=15.5)

    # ---------------- 5 conclusiones
    I.h("5. Conclusiones ejecutivas y limitaciones", 1)
    concl = [
        f"**El cuello de botella es la llenadora-coronadora** (ρ = {pct(lla['rho'])}, Lq = {bo(lla['Lq'], 1)} cajas, Wq = "
        f"{bo(lla['Wq'], 2)} min). Las máquinas anteriores pasan bloqueadas y las posteriores sin cajas.",
        f"**Producción actual:** con 95 % de confianza, la media de lotes por turno de A está entre {bo(ic_['A']['lotes']['lo_t'], 1)} "
        f"y {bo(ic_['A']['lotes']['hi_t'], 1)}. Es un intervalo para la media, no para un turno individual: un turno concreto "
        f"puede variar bastante más (S = {bo(ic_['A']['lotes']['S'], 1)} lotes).",
        f"**r = 15 es suficiente:** las réplicas son normales según Shapiro-Wilk (p = {bo(swA['lotes']['p'], 3)} y "
        f"{bo(swA['wq']['p'], 3)}) y r* = {rn['lotes']['r_t_entero']} (lotes) y {rn['wq']['r_t_entero']} (Wq) ≤ 15.",
        "**El modelo base es válido** frente a los datos cargados: los IC se solapan y Welch no detecta diferencias.",
        f"**E maximiza la producción:** +{bo(d['E-A']['media'], 1)} lotes por turno {ivl(d['E-A'], 1)} frente a A y "
        f"+{bo(d['E-B']['media'], 1)} {ivl(d['E-B'], 1)} frente a B; también da el mayor beneficio neto "
        f"(≈ Bs {bo(co['E']['beneficio'], 0)} por turno, rango Bs {bo(co['E']['beneficio_lo'], 0)} – {bo(co['E']['beneficio_hi'], 0)}).",
        f"**B es la mejora más barata por lote adicional** (Bs {bo(co['B']['costo_lote_adicional'], 0)} frente a "
        f"Bs {bo(co['E']['costo_lote_adicional'], 0)}) y requiere menos inversión, pero su ganancia es menor y más incierta "
        f"(IC {ivl(d['B-A'], 1)}).",
        f"**Recomendación:** implementar E si se busca el mayor número de lotes y el mayor beneficio; si el presupuesto es "
        f"limitado, empezar por B. Como extensión, B+E juntas suman +{bo(d['BE-A']['media'], 1)} lotes {ivl(d['BE-A'], 1)} "
        f"y conviene evaluarlas con más detalle (costos reales, r mayor).",
    ]
    for c in concl:
        I.viñeta(c, numerada=True)
    I.h("Limitaciones", 2)
    for c in ["Planta ilustrativa: los parámetros de las distribuciones y los costos son supuestos didácticos, no mediciones "
              "de la PEB. Antes de decidir, hay que estimarlos con registros reales y repetir la validación.",
              "Los datos de la Fase I se generaron por simulación; la validación es interna. Con datos de planta, las pruebas "
              "de bondad de ajuste podrían rechazar alguna distribución y habría que ajustar otra.",
              "El beneficio supone que todo lote adicional se vende (la demanda absorbe la producción). Si la demanda o el "
              "despacho limitan, el beneficio real será menor; el modelo de despacho usa un stock inicial alto.",
              "Se simuló un turno con la línea vacía al inicio (terminal). Efectos de varios turnos seguidos (stock entre turnos, "
              "desgaste acumulado) requieren una simulación no terminal.",
              "Los resultados son estimaciones con incertidumbre: los IC acotan la media con 95 % de confianza; no garantizan "
              "la producción de un turno particular."]:
        I.viñeta(c)
    I.h("Referencias", 2)
    for c in ["García Dunna, E., García Reyes, H. y Cárdenas Barrón, L. E. (2013). Simulación y análisis de sistemas con ProModel (2.ª ed.). Pearson.",
              "Presentaciones de las Unidades 1 a 6 de Optimización Empresarial III, Univalle; guía del proyecto de simulación de planta (Ing. Eddy Vega Escobar).",
              "Archivos de soporte: PEB_Proyecto_Fases_I_a_IV.xlsx (cálculos con fórmulas), PEB_Proyecto_Fases_I_a_IV.ipynb (Colab) y PEB_Simulacion_3D.html."]:
        I.viñeta(c)

    # pie de página con número de página
    sec = I.doc.sections[0]
    par = sec.footer.paragraphs[0]
    par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = par.add_run(f"PEB · Proyecto final de simulación · {ESTUDIANTE} · página ")
    r.font.size = Pt(8)
    for tipo, txt in (("begin", None), (None, "PAGE"), ("end", None)):
        run = par.add_run()
        run.font.size = Pt(8)
        if tipo:
            e = OxmlElement("w:fldChar")
            e.set(qn("w:fldCharType"), tipo)
        else:
            e = OxmlElement("w:instrText")
            e.set(qn("xml:space"), "preserve")
            e.text = txt
        run._r.append(e)
    I.doc.save(ARCHIVO_DOCX)
    print(f"  Word: {I.nt} tablas, {I.nf} figuras → {ARCHIVO_DOCX.name}")
    if "--sin-pdf" not in sys.argv:
        convertir_pdf(ARCHIVO_DOCX)
    return ARCHIVO_DOCX


def convertir_pdf(docx):
    """PDF con LibreOffice si existe; si no, con Word de Windows (WSL + PowerShell). Si nada funciona, se omite."""
    import shutil
    import subprocess
    pdf = docx.with_suffix(".pdf")
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    try:
        if soffice:
            subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", str(docx.parent), str(docx)],
                           check=True, capture_output=True, timeout=300)
        elif shutil.which("powershell.exe"):
            w = lambda q: subprocess.run(["wslpath", "-w", str(q)], capture_output=True, text=True).stdout.strip()  # noqa: E731
            ps = (f"$w = New-Object -ComObject Word.Application; $w.Visible = $false; "
                  f"try {{ $d = $w.Documents.Open('{w(docx)}', $false, $true); $d.ExportAsFixedFormat('{w(pdf)}', 17); "
                  f"$d.Close($false) }} finally {{ $w.Quit() }}")
            subprocess.run(["powershell.exe", "-NoProfile", "-Command", ps], check=True, capture_output=True, timeout=300)
        else:
            print("  PDF omitido: no hay LibreOffice ni Word.")
            return None
    except Exception as e:  # noqa: BLE001
        print(f"  PDF omitido: la conversión falló ({type(e).__name__}).")
        return None
    if pdf.exists():
        print(f"  PDF → {pdf.name} ({'LibreOffice' if soffice else 'Word de Windows'})")
        return pdf
    print("  PDF omitido: no se generó el archivo.")
    return None


# ===========================================================================================
# PARTE 4 · NOTEBOOK DE COLAB (+ copia ejecutada)
# ===========================================================================================
NB = PROY / "PEB_Proyecto_Fases_I_a_IV.ipynb"
NB_EJEC = PROY / "PEB_Proyecto_Fases_I_a_IV_con_resultados.ipynb"


def construir_notebook(R_, figs=None):
    import shutil
    import tempfile
    import nbclient
    import nbformat as nbf
    print("Notebook ...")
    celdas = []
    md = lambda t: celdas.append(nbf.v4.new_markdown_cell(t.strip("\n")))  # noqa: E731
    code = lambda t: celdas.append(nbf.v4.new_code_cell(t.strip("\n")))  # noqa: E731
    ic_, d, co, va, rn = R_["ic"], R_["diferencias"], R_["costos"], R_["validacion"], R_["r_necesario"]
    md5 = {k: hashlib.md5((DATOS / ARCHIVOS[k]).read_bytes()).hexdigest() for k in CLAVES}
    esperado_json = {f["clave"]: [f["media"], f["desv"]] for f in R_["fase1"]}
    esperado_res = {k: [ic_[k]["lotes"]["media"], ic_[k]["wq"]["media"]] for k in ic_}
    ivl = lambda c, dd=1: f"[{bo(c['lo_t'], dd)} ; {bo(c['hi_t'], dd)}]"  # noqa: E731

    md(f"""
<div align="center">

**UNIVERSIDAD PRIVADA DEL VALLE**

Facultad de Ciencias Empresariales y Sociales · Ingeniería en Ciencia de Datos e Inteligencia de Negocios

<br>

# Simulación de la línea de envasado y despacho de la PEB

### Proyecto final · Fases I a IV: datos de entrada, réplicas, intervalos de confianza, validación y escenarios

<br>

**Materia:** {MATERIA}

**Docente:** {DOCENTE}

**Estudiante:** {ESTUDIANTE}

**Fecha:** {FECHA}

</div>

> Planta ilustrativa de la Planta Embotelladora de Bebidas (PEB, caso ficticio). Todos los parámetros y costos son **supuestos didácticos**.
""")
    md(r"""
## Índice

0. [Preparación: librerías, modelo y funciones](#prep)
1. [Fase I · Archivos de datos de entrada](#f1)
2. [Fase II · Réplicas terminales del escenario A](#f2)
3. [Fase III · Intervalos de confianza, r necesario y validación](#f3)
4. [Fase IV · Cuello de botella, escenarios y costos](#f4)
5. [Conclusiones](#concl)

**Cómo usarlo en Colab:** *Entorno de ejecución → Ejecutar todas*. No necesita archivos externos: el modelo se escribe desde una celda y los `.csv` de la Fase I se regeneran con la misma semilla (también se pueden subir). Tarda unos 5–10 minutos (75 réplicas de un turno).

**Qué se simula.** Una línea de 9 máquinas en serie con cintas de acumulación: despaletizadora → lavadora → inspector de vacías (EBI) → **llenadora-coronadora** → pasteurizador → etiquetadora → inspector de llenado (FBI) → encajonadora → paletizadora. Los pallets de 80 cajas van al almacén en montacargas internos y desde ahí se despachan camiones.

**KPI principal:** **lotes** = pallets de 80 cajas terminados y enviados al almacén en un turno de $T = 480$ min.
""")
    md(r"""
<a id="prep"></a>
## 0. Preparación

### 0.1 Librerías y estilo
""")
    code(r"""
import csv, hashlib, io, math, os, time
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from scipy import stats
from IPython.display import Markdown, display

AZUL, NARANJA, AQUA, AMARILLO, VIOLETA, ROJO = "#257de0", "#f47230", "#00b894", "#f2a600", "#6a4ce2", "#ec4647"
GRIS, GRIS_CLARO = "#a3a3a3", "#e3e3e3"
plt.rcParams.update({"figure.dpi": 110, "font.size": 9.5, "axes.titlesize": 10.5, "axes.titleweight": "bold",
                     "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
                     "grid.color": GRIS_CLARO, "axes.axisbelow": True, "legend.frameon": False})
pd.options.display.float_format = "{:,.4f}".format
R = 15            # réplicas por escenario (la rúbrica pide r ≥ 15)


def bo(x, d=2):
    # Formato boliviano: punto de miles y coma decimal
    return f"{x:,.{d}f}".replace(",", "§").replace(".", ",").replace("§", ".")


def L(x, d=2):
    # Número para LaTeX con coma decimal
    return f"{x:,.{d}f}".replace(",", "§").replace(".", "{,}").replace("§", ".")


def tex(plantilla, **v):
    # Muestra Markdown/LaTeX reemplazando <<clave>> por su valor
    for k, val in v.items():
        plantilla = plantilla.replace("<<" + k + ">>", str(val))
    display(Markdown(plantilla))
""")
    md(r"""
### 0.2 Motor de simulación (se escribe `modelo_peb.py` desde esta celda)

Es el mismo modelo de eventos discretos del simulador 3D (`PEB_Simulacion_3D.html`), traducido a Python: generador **Blum-Blum-Shub**, una corriente aleatoria por fuente y por réplica (**números aleatorios comunes**), lista de eventos futuros con `heapq`, fallas Weibull de la llenadora y opción de **datos cargados** (`extra={'empiricos': {...}}`), que remuestrea un archivo en lugar de usar la distribución teórica.
""")
    code("%%writefile modelo_peb.py\n" + SRC.read_text(encoding="utf-8").strip("\n"))
    code(r"""
import importlib, sys
sys.path.insert(0, ".")
import modelo_peb as C
importlib.reload(C)
print("Escenarios del modelo:", {k: v["nombre"] for k, v in C.ESCENARIOS.items()})
""")
    md(r"""
### 0.3 Funciones de análisis

Generación de los datos de la Fase I, bondad de ajuste, intervalos de confianza (t-Student y Tchebycheff), $r$ necesario, Shapiro-Wilk, Welch, diferencias pareadas y costos. **Es el mismo código que usan el Excel y el informe Word**, por eso los números coinciden.
""")
    code(NUCLEO.strip("\n"))
    code(r"""
def correr(clave, r=R, extra=None, etiqueta=""):
    t0 = time.time()
    res = []
    for j in range(r):
        x = C.Modelo(replica=j, parametros=C.parametros_escenario(clave, extra)).correr()
        x.pop("serieHora", None)
        res.append(x)
    print(f"{etiqueta or clave}: {r} réplicas en {time.time() - t0:.0f} s")
    return res
""")

    # ------------------------------------------------------------------ Fase I
    md(r"""
<a id="f1"></a>
## 1. Fase I · Archivos de datos de entrada

La rúbrica pide **al menos 4 áreas críticas** con un archivo `.csv` de 500–1000 tiempos generados con los métodos de la Unidad 5. Elegimos 6 variables de 5 áreas:

| Área | Variable | Distribución | Método U5 |
|:--|:--|:--|:--|
| Llenadora-coronadora | Tiempo entre fallas (C4) | Weibull $(k=1{,}6;\ \eta=150)$ | Transformada inversa |
| Llenadora-coronadora | Tiempo de reparación (C3) | Log-logística $(\alpha=2{,}71;\ \beta=10{,}68)$ | Transformada inversa |
| Lavadora de botellas | Tiempo de reparación | Lognormal $(\mu=15;\ \sigma=6)$ | Box-Muller + exponencial |
| Paletizadora | Despeje manual de atascos | Triangular $(1;\ 3;\ 8)$ | Transformada inversa por tramos |
| Montacargas internos | Viaje paletizadora → almacén | Erlang $(k=2;\ \text{media}=1{,}8)$ | Convolución |
| Despacho y andenes | Carga de un camión (C2) | Normal $(11{,}97;\ 1{,}01)$ | Box-Muller |

**Fórmulas de generación** (con $r \sim U(0,1)$ del generador BBS):

- Weibull: $x = \eta\,[-\ln(1-r)]^{1/k}$
- Log-logística: $x = \beta\,\left(\dfrac{r}{1-r}\right)^{1/\alpha}$
- Box-Muller: $z = \sqrt{-2\ln r_1}\,\cos(2\pi r_2)$, $x = \mu + \sigma z$; lognormal: $x = e^{\mu_N + \sigma_N z}$
- Triangular: $x = a + \sqrt{r(b-a)(c-a)}$ si $r < \frac{c-a}{b-a}$; si no, $x = b - \sqrt{(1-r)(b-a)(b-c)}$
- Erlang (convolución): $x = \sum_{i=1}^{k} -\frac{\text{media}}{k}\ln(1-r_i)$

### 1.1 Generar los 6 archivos (misma semilla ⇒ archivos idénticos a los entregados)
""")
    code(f"""
datos = generar_datos(C)                       # semilla 2026, una corriente BBS por archivo
os.makedirs("datos_entrada", exist_ok=True)
for k in CLAVES:
    with open(os.path.join("datos_entrada", ARCHIVOS[k]), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["tiempo_min"])
        w.writerows([x] for x in datos[k])

# Verificación: los archivos regenerados son idénticos a los entregados (resumen_datos_entrada.json y MD5 de cada .csv)
ESPERADO_JSON = {esperado_json!r}
MD5_ENTREGADOS = {md5!r}
for k in CLAVES:
    assert abs(np.mean(datos[k]) - ESPERADO_JSON[k][0]) < 1e-9, k
    assert abs(np.std(datos[k], ddof=1) - ESPERADO_JSON[k][1]) < 1e-9, k
    with open(os.path.join("datos_entrada", ARCHIVOS[k]), "rb") as f:
        assert hashlib.md5(f.read()).hexdigest() == MD5_ENTREGADOS[k], k
print("✔ Los 6 archivos regenerados son idénticos a los entregados (x̄, S y MD5).")
""")
    code(r"""
# Opcional: subir los .csv propios en Colab y usarlos en lugar de los regenerados
SUBIR_CSV = False
if SUBIR_CSV:
    from google.colab import files
    subidos = files.upload()
    for k, a in ARCHIVOS.items():
        if a in subidos:
            datos[k] = pd.read_csv(io.BytesIO(subidos[a]))["tiempo_min"].tolist()
            print(f"{a}: cargados {len(datos[k])} datos")
""")
    md(r"""
### 1.2 Estadísticos de cada archivo frente a los valores teóricos

$$\bar x = \frac{1}{n}\sum_{i=1}^{n} x_i \qquad S = \sqrt{\frac{\sum_{i=1}^{n}(x_i-\bar x)^2}{n-1}}$$
""")
    code(r"""
tabla_f1 = pd.DataFrame([dict(archivo=ARCHIVOS[k], n=len(datos[k]), media=np.mean(datos[k]), media_teorica=dist_teorica(k).mean(),
                              S=np.std(datos[k], ddof=1), S_teorica=dist_teorica(k).std(),
                              minimo=min(datos[k]), maximo=max(datos[k])) for k in CLAVES])
tabla_f1["error_media_%"] = 100 * (tabla_f1.media - tabla_f1.media_teorica) / tabla_f1.media_teorica
tabla_f1["error_S_%"] = 100 * (tabla_f1.S - tabla_f1.S_teorica) / tabla_f1.S_teorica
tabla_f1
""")
    md(r"""
**¿Por qué cada distribución?**

- **Weibull** (tiempo entre fallas de la llenadora): $k = 1{,}6 > 1$ ⇒ la tasa de fallas crece con el uso (desgaste). Es la distribución típica de confiabilidad.
- **Log-logística** (reparación de la llenadora): positiva, sesgada y de **cola pesada**: casi todas las reparaciones son cortas, pero algunas son muy largas.
- **Lognormal** (reparación de la lavadora): el tiempo es producto de varios factores (diagnóstico × acceso × ajuste).
- **Triangular** (atascos de la paletizadora): solo hay juicio experto (mínimo, más probable, máximo).
- **Erlang** (viaje del montacargas): suma de dos etapas exponenciales (ida y maniobra).
- **Normal** (carga de un camión): suma de muchas tareas pequeñas (teorema central del límite).

**Ojo con la log-logística.** Con $\alpha = 2{,}71$, el momento de orden $k$ existe solo si $k < \alpha$. El de orden 4 es infinito, así que la varianza de $S^2$ también lo es: **$S$ converge muy lento** a $\sigma$. Por eso su $S$ muestral sale bastante menor que la teórica, sin que haya error en el generador.
""")
    code(r"""
fig, axs = plt.subplots(2, 3, figsize=(12, 6.5))
for ax, k in zip(axs.flat, CLAVES):
    x = np.array(datos[k]); dist = dist_teorica(k)
    tope = np.quantile(x, 0.995) if k == "repLlen" else x.max()
    ax.hist(x[x <= tope], bins=30, density=True, color=AZUL, alpha=0.35, edgecolor="white")
    xs = np.linspace(max(0, x.min() * 0.9), tope, 300)
    ax.plot(xs, dist.pdf(xs), color=NARANJA, lw=2)
    ax.set_title(ARCHIVOS[k].replace(".csv", ""), loc="left", fontsize=9)
    ax.set_xlabel("minutos")
fig.suptitle("Histogramas (n = 1.000) y densidad teórica (naranja)", x=0.01, ha="left", fontweight="bold")
fig.tight_layout(); plt.show()
""")
    md(r"""
### 1.3 Pruebas de bondad de ajuste (α = 0,05)

$H_0$: los datos siguen la distribución teórica. Los parámetros se conocen de antemano, así que los grados de libertad de la χ² son $k-1$.

- **Kolmogorov-Smirnov:** $D = \max_x |F_n(x) - F_0(x)|$; se rechaza $H_0$ si $D > D_{crit} \approx \dfrac{1{,}36}{\sqrt n} = \dfrac{1{,}36}{\sqrt{1000}} = 0{,}0430$.
- **Chi-cuadrada** con $k = 20$ clases equiprobables ($E_i = 1000/20 = 50$): $\chi^2 = \sum_{i=1}^{k}\dfrac{(O_i - E_i)^2}{E_i}$; se rechaza si $\chi^2 > \chi^2_{0{,}05;\,19} = 30{,}14$.
""")
    code(r"""
filas = []
for k in CLAVES:
    b = bondad_ajuste(datos[k], dist_teorica(k))
    filas.append(dict(archivo=ARCHIVOS[k], D=b["D"], D_crit=b["D_crit"], p_KS=b["p_ks"],
                      KS="No se rechaza H0" if b["ks_ok"] else "Se rechaza H0",
                      chi2=b["chi2"], chi2_crit=b["chi2_crit"], p_chi2=b["p_chi"],
                      Chi2="No se rechaza H0" if b["chi_ok"] else "Se rechaza H0"))
pd.DataFrame(filas)
""")
    carga = next(f for f in R_["fase1"] if f["clave"] == "carga")["bondad"]
    md(f"""
**Lectura.** K-S no rechaza ninguna distribución. La χ² rechaza por poco la **normal de la carga de camiones** (χ² = {bo(carga['chi2'], 2)}, p = {bo(carga['p_chi'], 3)}), sobre todo por una clase con {min(carga['observadas'])} observaciones frente a 50 esperadas. Con 12 pruebas al 5 % se esperan en promedio 0,6 rechazos falsos aunque todo esté bien, y el dato sí viene de una normal (Box-Muller). Se mantiene la normal: K-S (sin agrupar) no la rechaza y $\\bar x$ y $S$ coinciden con los teóricos. **No se cambió el número de clases para «aprobar» la prueba.**
""")

    # ------------------------------------------------------------------ Fase II
    md(r"""
<a id="f2"></a>
## 2. Fase II · Réplicas terminales del escenario A

- **Horizonte terminal:** $T = 480$ min (un turno). Cada réplica empieza con la línea vacía: no hay calentamiento que descartar.
- **Réplicas independientes:** la réplica $j$ usa corrientes BBS propias.
- **Por réplica se registra:** lotes, utilización $\rho$ de cada área, $L_q$ y $W_q$ en el cuello de botella (llenadora; $W_q = L_q/\lambda$ por la ley de Little) y la cola de camiones.
""")
    code(r"""
A = correr("base", etiqueta="A · Operación actual")
tabla_A = pd.DataFrame([fila(x) for x in A]).set_index("replica")
cols = ["lotes", "cajas", "oee", "rho_Llenadora", "rho_Montacargas internos", "rho_Despacho", "Lq_llen", "Wq_llen", "Lq_cam", "Wq_cam"]
tabla_A[cols]
""")
    code(r"""
# Utilización ρ (%) de las 9 máquinas, montacargas internos y despacho en cada réplica
(100 * tabla_A[[c for c in tabla_A.columns if c.startswith("rho_")]]).round(1)
""")

    # ------------------------------------------------------------------ Fase III
    md(r"""
<a id="f3"></a>
## 3. Fase III · Intervalos de confianza, r necesario y validación

### 3.1 Cálculo paso a paso

$$\text{IC t: } \bar x \pm t_{\alpha/2,\,r-1}\frac{S}{\sqrt r} \qquad\qquad \text{IC Tchebycheff (sin suponer normalidad): } \bar x \pm \frac{S}{\sqrt{r\,\alpha}}$$
""")
    code(r"""
def pasos_ic(x, nombre, uni, d=2):
    c = ic(x); r = c["r"]; ss = sum((xi - c["media"]) ** 2 for xi in x)
    plantilla = "\n\n".join([
        r"**<<nombre>>** ($r = <<r>>$, $\alpha = 0{,}05$)",
        r"$$\bar x = \frac{\sum x_j}{r} = \frac{<<suma>>}{<<r>>} = <<m>>\ \text{<<uni>>}$$",
        r"$$S = \sqrt{\frac{\sum (x_j-\bar x)^2}{r-1}} = \sqrt{\frac{<<ss>>}{<<gl>>}} = <<S>>$$",
        r"$$t_{0{,}025;\,<<gl>>} = <<t>>$$",
        r"$$\text{IC t: } <<m>> \pm <<t>>\cdot\frac{<<S>>}{\sqrt{<<r>>}} = <<m>> \pm <<ht>> \;\Rightarrow\; [<<lo>>\ ;\ <<hi>>]$$",
        r"$$\text{IC Tchebycheff: } <<m>> \pm \frac{<<S>>}{\sqrt{<<r>>\cdot 0{,}05}} = <<m>> \pm <<hc>> \;\Rightarrow\; [<<loc>>\ ;\ <<hic>>]$$"])
    tex(plantilla, nombre=nombre, r=r, suma=L(sum(x), d), m=L(c["media"], d), uni=uni, ss=L(ss, d), gl=r - 1, S=L(c["S"], d),
        t=L(c["t"], 4), ht=L(c["h_t"], d), lo=L(c["lo_t"], d), hi=L(c["hi_t"], d), hc=L(c["h_tch"], d),
        loc=L(c["lo_tch"], d), hic=L(c["hi_tch"], d))
    return c

lotes_A = [x["lotes"] for x in A]
wq_A = [x["wqLlenadora"] for x in A]
ic_lotes_A = pasos_ic(lotes_A, "Lotes por turno", "lotes", 2)
ic_wq_A = pasos_ic(wq_A, "Wq de la llenadora", "min", 4)
""")
    code(r"""
fig, axs = plt.subplots(1, 2, figsize=(11, 3.4))
for ax, v, c, tit in ((axs[0], lotes_A, ic_lotes_A, "Lotes por réplica"), (axs[1], wq_A, ic_wq_A, "Wq de la llenadora por réplica (min)")):
    ax.bar(range(1, R + 1), v, color=AZUL, width=0.7)
    ax.axhspan(c["lo_t"], c["hi_t"], color=NARANJA, alpha=0.2, lw=0)
    ax.axhline(c["media"], color=NARANJA, lw=1.5)
    ax.set_ylim(min(v) - 0.25 * (max(v) - min(v)), max(v) + 0.15 * (max(v) - min(v)))
    ax.set_title(tit + " · media e IC t 95 %", loc="left"); ax.set_xlabel("réplica")
fig.tight_layout(); plt.show()
""")
    md(r"""
### 3.2 Normalidad de las réplicas (Shapiro-Wilk)

$H_0$: los $r$ valores provienen de una normal. Si $p > 0{,}05$ no se rechaza y se usa el IC t; si se rechaza, se reporta el IC de Tchebycheff.
""")
    code(r"""
sw_lotes, sw_wq = shapiro(lotes_A), shapiro(wq_A)
print(f"Lotes: W = {sw_lotes['W']:.4f}, p = {sw_lotes['p']:.4f} → {'normal (IC t)' if sw_lotes['normal'] else 'no normal (Tchebycheff)'}")
print(f"Wq   : W = {sw_wq['W']:.4f}, p = {sw_wq['p']:.4f} → {'normal (IC t)' if sw_wq['normal'] else 'no normal (Tchebycheff)'}")
fig, axs = plt.subplots(1, 2, figsize=(9, 3.3))
for ax, v, tit in ((axs[0], lotes_A, "Q-Q lotes"), (axs[1], wq_A, "Q-Q Wq llenadora")):
    stats.probplot(v, dist="norm", plot=ax); ax.set_title(tit, loc="left")
    ax.get_lines()[0].set_color(AZUL); ax.get_lines()[1].set_color(NARANJA)
fig.tight_layout(); plt.show()
""")
    md(r"""
### 3.3 ¿Alcanzan $r = 15$ réplicas?

Margen de error al 95 %: $e = 4\,\%$ de $\bar x$ para lotes y $e = 5\,\%$ de $\bar x$ para $W_q$.

$$r^* = \left(\frac{t_{\alpha/2,\,r-1}\,S}{e}\right)^2 \qquad\qquad r^*_{Tchebycheff} = \frac{S^2}{\alpha\,e^2}$$
""")
    code(r"""
rn_lotes = r_necesario(ic_lotes_A["S"], 0.04 * ic_lotes_A["media"], R)
rn_wq = r_necesario(ic_wq_A["S"], 0.05 * ic_wq_A["media"], R)
for nombre, c, q, d in (("Lotes", ic_lotes_A, rn_lotes, 2), ("Wq", ic_wq_A, rn_wq, 4)):
    tex(r"**<<n>>:** $e = <<e>>$; $\;r^* = \left(\dfrac{<<t>>\cdot <<S>>}{<<e>>}\right)^2 = <<r>> \Rightarrow <<re>>$ réplicas "
        r"(Tchebycheff: $<<rc>>$). **<<ok>>**",
        n=nombre, e=L(q["e"], d), t=L(q["t"], 4), S=L(c["S"], d), r=L(q["r_t"], 2), re=q["r_t_entero"], rc=L(q["r_tch"], 1),
        ok="r = 15 cumple" if q["cumple"] else "r = 15 NO alcanza")
r_max = max(rn_lotes["r_t_entero"], rn_wq["r_t_entero"])
if r_max > R:   # si faltaran réplicas, se corren y se recalcula el IC
    A_ext = A + [C.Modelo(replica=j, parametros=C.parametros_escenario("base")).correr() for j in range(R, r_max)]
    print("IC lotes con r =", r_max, ic([x["lotes"] for x in A_ext]))
""")
    md(r"""
### 3.4 Validación del modelo base: distribuciones teóricas vs datos cargados

Se corre A otra vez, pero las 6 variables se **remuestrean de los archivos de la Fase I** («datos cargados»). Si los IC al 95 % de lotes y de $W_q$ se solapan, no hay evidencia de que el modelo difiera de los datos. La prueba t de Welch es un complemento (supone independencia; con números aleatorios comunes hay correlación).
""")
    code(r"""
A_datos = correr("base", extra={"empiricos": datos}, etiqueta="A · datos cargados")
lotes_Ad = [x["lotes"] for x in A_datos]; wq_Ad = [x["wqLlenadora"] for x in A_datos]
val = []
for nombre, a, b in (("Lotes", lotes_A, lotes_Ad), ("Wq llenadora (min)", wq_A, wq_Ad)):
    ca, cb, w = ic(a), ic(b), welch(a, b)
    val.append(dict(indicador=nombre, teorico=ca["media"], IC_teorico=f"[{ca['lo_t']:.3f}; {ca['hi_t']:.3f}]",
                    datos_cargados=cb["media"], IC_datos=f"[{cb['lo_t']:.3f}; {cb['hi_t']:.3f}]",
                    se_solapan="Sí" if solapan(ca, cb) else "No", p_Welch=w["p"]))
pd.DataFrame(val)
""")
    md(f"""
**Resultado:** los IC {'se solapan' if va['solapa']['lotes'] and va['solapa']['wq'] else 'NO se solapan en algún caso'} (lotes y $W_q$) y Welch da p = {bo(va['welch']['lotes']['p'], 3)} y {bo(va['welch']['wq']['p'], 3)} (> 0,05). **El modelo base se considera válido** frente a los datos cargados.
""")

    # ------------------------------------------------------------------ Fase IV
    md(r"""
<a id="f4"></a>
## 4. Fase IV · Cuello de botella, escenarios y costos

### 4.1 Cuello de botella

Se comparan $\rho$ (fracción del turno procesando), el reparto del tiempo de cada máquina y la cola de entrada ($L_q$, $W_q$).
""")
    code(r"""
areas_A = pd.DataFrame(tabla_areas(A)).set_index("area")
num = ["rho", "sin_cajas", "bloqueada", "falla", "Lq", "Wq"]
areas_A[num] = areas_A[num].astype(float)
display(areas_A.style.format({"rho": "{:.1%}", "sin_cajas": "{:.1%}", "bloqueada": "{:.1%}", "falla": "{:.1%}",
                              "Lq": "{:.2f}", "Wq": "{:.3f}"}, na_rep="—").highlight_max(subset=["rho", "Lq", "Wq"], color="#fce4d6"))
maq = areas_A.iloc[:9]
fig, axs = plt.subplots(1, 3, figsize=(12, 3.8), gridspec_kw=dict(width_ratios=[1.5, 1, 1]))
izq = np.zeros(9); y = np.arange(9)[::-1]
for k, et, col in (("rho", "Procesando", AZUL), ("sin_cajas", "Sin cajas", AMARILLO), ("bloqueada", "Bloqueada", GRIS), ("falla", "En falla", ROJO)):
    axs[0].barh(y, 100 * maq[k].astype(float), left=izq, color=col, label=et, edgecolor="white"); izq += 100 * maq[k].astype(float).values
axs[0].set_yticks(y, maq.index); axs[0].legend(ncol=4, loc="lower left", bbox_to_anchor=(0, -0.3)); axs[0].set_title("% del turno por estado", loc="left")
for ax, k in ((axs[1], "Lq"), (axs[2], "Wq")):
    ax.barh(y, maq[k].astype(float), color=[NARANJA if n == "Llenadora" else AZUL for n in maq.index]); ax.set_yticks(y, [""] * 9); ax.set_title(k, loc="left")
fig.tight_layout(); plt.show()
""")
    lla = R_["areas"]["A"][3]
    md(f"""
**La llenadora-coronadora es el cuello de botella:** mayor $\\rho$ ({pct(lla['rho'])}), mayor $L_q$ ({bo(lla['Lq'], 1)} cajas) y mayor $W_q$ ({bo(lla['Wq'], 2)} min). Las máquinas anteriores pasan casi todo el turno **bloqueadas** (su cinta de salida está llena) y las posteriores pasan buena parte **sin cajas**. Es la más lenta (50 cajas/min) y la que más falla. Las dos mejoras atacan esa máquina:

- **B · Mantenimiento preventivo:** la vida característica Weibull sube de $\\eta = 150$ a $270$ min.
- **E · Llenadora más rápida:** de 50 a 55 cajas/min (servomotores).
- **B+E** se corre como análisis adicional (la rúbrica pide dos escenarios).

### 4.2 Escenarios B y E (r = 15, mismos números aleatorios)
""")
    code(r"""
B = correr("preventivo", etiqueta="B · preventivo")
E = correr("velocidad", etiqueta="E · 55 cajas/min")
BE = correr("base", extra={"velLlenadora": 55, "llenadoraEta": 270}, etiqueta="B+E (adicional)")
ESC = {"A": A, "B": B, "E": E, "B+E": BE}
res_esc = []
for k, v in ESC.items():
    cl, cw = ic([x["lotes"] for x in v]), ic([x["wqLlenadora"] for x in v])
    res_esc.append(dict(escenario=k, lotes=cl["media"], S=cl["S"], LI=cl["lo_t"], LS=cl["hi_t"],
                        Wq=cw["media"], Wq_LI=cw["lo_t"], Wq_LS=cw["hi_t"],
                        rho_llen=np.mean([x["maquinas"][3]["rho"] for x in v]), SW_p=shapiro([x["lotes"] for x in v])["p"]))
res_esc = pd.DataFrame(res_esc).set_index("escenario")
res_esc
""")
    code(r"""
fig, axs = plt.subplots(1, 2, figsize=(11, 3))
colores = [AZUL, NARANJA, AQUA, VIOLETA]
for ax, (m, li, ls, tit) in zip(axs, (("lotes", "LI", "LS", "Lotes por turno · IC t 95 %"), ("Wq", "Wq_LI", "Wq_LS", "Wq llenadora (min) · IC t 95 %"))):
    for i, (k, f) in enumerate(res_esc.iterrows()):
        yy = len(res_esc) - 1 - i
        ax.plot([f[li], f[ls]], [yy, yy], color=colores[i], lw=4, solid_capstyle="round")
        ax.plot(f[m], yy, "o", color="white", mec=colores[i], mew=2, ms=8)
    ax.set_yticks(range(len(res_esc)), res_esc.index[::-1]); ax.set_title(tit, loc="left"); ax.grid(axis="y", visible=False)
fig.tight_layout(); plt.show()
""")
    md(r"""
### 4.3 Comparación estadística: diferencias pareadas

Como la réplica $j$ usa los mismos números aleatorios en todos los escenarios, se calcula $d_j = X_j - Y_j$ y su IC:

$$\bar d \pm t_{0{,}025;\,r-1}\,\frac{S_d}{\sqrt r}\qquad \text{si el IC no contiene 0, la diferencia es significativa al 5 \%}$$
""")
    code(r"""
L_ = {k: [x["lotes"] for x in v] for k, v in ESC.items()}
pares = {"B − A": ("A", "B"), "E − A": ("A", "E"), "E − B": ("B", "E"), "(B+E) − A": ("A", "B+E"), "(B+E) − E": ("E", "B+E")}
difs = {k: pareada(L_[a], L_[b]) for k, (a, b) in pares.items()}
pd.DataFrame([dict(comparacion=k, d_media=v["media"], S_d=v["S"], t=v["t"], semiancho=v["h_t"], LI=v["lo_t"], LS=v["hi_t"],
                   significativa="Sí (IC sin 0)" if v["significativa"] else "No") for k, v in difs.items()]).set_index("comparacion")
""")
    code(r"""
v = difs["E − A"]
tex(r"**Ejemplo E − A:** $\bar d = <<m>>$, $S_d = <<S>>$ ⇒ $<<m>> \pm <<t>>\cdot\dfrac{<<S>>}{\sqrt{15}} = <<m>> \pm <<h>> \Rightarrow [<<lo>>\ ;\ <<hi>>]$",
    m=L(v["media"]), S=L(v["S"]), t=L(v["t"], 4), h=L(v["h_t"]), lo=L(v["lo_t"]), hi=L(v["hi_t"]))
fig, ax = plt.subplots(figsize=(8, 2.8))
for i, (k, v) in enumerate(difs.items()):
    yy = len(difs) - 1 - i
    ax.plot([v["lo_t"], v["hi_t"]], [yy, yy], color=AZUL if "B+E" not in k else VIOLETA, lw=4, solid_capstyle="round")
    ax.plot(v["media"], yy, "o", color="white", mec=AZUL, mew=2, ms=8)
ax.axvline(0, color="#666", ls="--", lw=1); ax.set_yticks(range(len(difs)), list(difs)[::-1])
ax.set_title("Diferencias pareadas de lotes · IC t 95 %", loc="left"); ax.grid(axis="y", visible=False)
fig.tight_layout(); plt.show()
""")
    md(r"""
### 4.4 Costos (supuestos ilustrativos; cámbielos en `COSTOS` y vuelva a ejecutar)

$$\text{Costo por lote adicional} = \frac{\text{costo extra}}{\Delta\text{lotes}} \qquad \text{Beneficio neto} = \Delta\text{lotes}\cdot(24 \cdot 80) - \text{costo extra}$$

El rango del beneficio usa los límites del IC 95 % de la diferencia pareada.
""")
    code(r"""
COSTOS = dict(costo_A=48000.0, extra_B=3600.0, extra_E=7200.0, margen_caja=24.0, cajas_lote=80)
ics_l = {"A": ic(L_["A"]), "B": ic(L_["B"]), "E": ic(L_["E"]), "BE": ic(L_["B+E"])}
dif_c = {"B-A": difs["B − A"], "E-A": difs["E − A"], "BE-A": difs["(B+E) − A"]}
tabla_costos = pd.DataFrame(costos(ics_l, dif_c, COSTOS)).T
tabla_costos.style.format("{:,.2f}", na_rep="—")
""")
    code(r"""
fig, ax = plt.subplots(figsize=(8, 2.4))
for i, k in enumerate(["B", "E", "BE"]):
    f = tabla_costos.loc[k]; yy = 2 - i
    ax.plot([f["beneficio_lo"], f["beneficio_hi"]], [yy, yy], color=[NARANJA, AQUA, VIOLETA][i], lw=4, solid_capstyle="round")
    ax.plot(f["beneficio"], yy, "o", color="white", mec=[NARANJA, AQUA, VIOLETA][i], mew=2, ms=8)
    ax.text(f["beneficio_hi"], yy, f"  Bs {bo(f['beneficio'], 0)}", va="center", fontsize=8.5)
ax.axvline(0, color="#666", ls="--", lw=1); ax.set_yticks([2, 1, 0], ["B", "E", "B+E"])
ax.set_title("Beneficio neto incremental por turno (Bs) y su rango", loc="left"); ax.grid(axis="y", visible=False)
fig.tight_layout(); plt.show()
""")
    code(f"""
# Verificación: este notebook reproduce exactamente los números del informe Word y del Excel
ESPERADO = {esperado_res!r}
for k, v in {{"A": A, "B": B, "E": E, "BE": BE}}.items():
    assert abs(np.mean([x["lotes"] for x in v]) - ESPERADO[k][0]) < 1e-9, k
    assert abs(np.mean([x["wqLlenadora"] for x in v]) - ESPERADO[k][1]) < 1e-9, k
print("✔ Resultados idénticos a los del informe y del Excel.")
""")

    # ------------------------------------------------------------------ conclusiones
    md(f"""
<a id="concl"></a>
## 5. Conclusiones

1. **Cuello de botella: la llenadora-coronadora** (ρ = {pct(lla['rho'])}, $L_q$ = {bo(lla['Lq'], 1)} cajas, $W_q$ = {bo(lla['Wq'], 2)} min). Antes de ella las máquinas se bloquean; después, se quedan sin cajas.
2. **Producción actual (A):** con 95 % de confianza, la **media** de lotes por turno está en {ivl(ic_['A']['lotes'])} (x̄ = {bo(ic_['A']['lotes']['media'], 1)}). Es un intervalo para la media, no para un turno particular (S = {bo(ic_['A']['lotes']['S'], 1)} lotes).
3. **r = 15 es suficiente:** Shapiro-Wilk no rechaza la normalidad (p = {bo(R_['shapiro_A']['lotes']['p'], 3)} y {bo(R_['shapiro_A']['wq']['p'], 3)}) y $r^*$ = {rn['lotes']['r_t_entero']} (lotes) y {rn['wq']['r_t_entero']} ($W_q$). Tchebycheff, más conservador, pediría {rn['lotes']['r_tch_entero']} y {rn['wq']['r_tch_entero']}.
4. **El modelo base es válido** frente a los datos cargados: los IC se solapan.
5. **E maximiza los lotes:** +{bo(d['E-A']['media'], 1)} lotes por turno {ivl(d['E-A'])} frente a A y +{bo(d['E-B']['media'], 1)} {ivl(d['E-B'])} frente a B; y el mayor beneficio neto (≈ Bs {bo(co['E']['beneficio'], 0)} por turno, rango Bs {bo(co['E']['beneficio_lo'], 0)} – {bo(co['E']['beneficio_hi'], 0)}).
6. **B es la mejora más barata por lote adicional** (Bs {bo(co['B']['costo_lote_adicional'], 0)} frente a Bs {bo(co['E']['costo_lote_adicional'], 0)}), con ganancia menor y más incierta: +{bo(d['B-A']['media'], 1)} {ivl(d['B-A'])}.
7. **Recomendación:** implementar E; si el presupuesto es limitado, empezar por B. B+E juntas (+{bo(d['BE-A']['media'], 1)} lotes {ivl(d['BE-A'])}) merecen evaluarse con costos reales.

**Limitaciones:** planta ilustrativa con parámetros y costos supuestos; validación interna con datos generados; el beneficio supone que la demanda absorbe toda la producción. Los resultados son estimaciones con incertidumbre, no valores exactos.

**Fuente:** García Dunna, E., García Reyes, H. y Cárdenas Barrón, L. E. (2013). *Simulación y análisis de sistemas con ProModel* (2.ª ed.). Pearson. Presentaciones U1–U6, Optimización Empresarial III, Univalle. Elaboración propia con datos simulados.
""")

    nb = nbf.v4.new_notebook(cells=celdas)
    nb.metadata = {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
                   "language_info": {"name": "python"}, "colab": {"provenance": [], "toc_visible": True}}
    nbf.write(nb, NB)
    print(f"  Notebook → {NB.name}; ejecutando la copia ...")
    ejecutado = nbf.reads(nbf.writes(nb), as_version=4)
    tmp = Path(tempfile.mkdtemp(prefix="nb_fases_", dir="/home/dq-datasci/.claude/jobs/db7121bc/tmp"))
    try:
        nbclient.NotebookClient(ejecutado, timeout=2400, kernel_name="python3",
                                resources={"metadata": {"path": str(tmp)}}).execute()
        errores = [o for c in ejecutado.cells for o in c.get("outputs", []) if o.get("output_type") == "error"]
        if errores:
            raise SystemExit(f"El notebook produjo {len(errores)} error(es): {errores[0]['ename']}: {errores[0]['evalue']}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    nbf.write(ejecutado, NB_EJEC)
    print(f"  Copia ejecutada sin errores → {NB_EJEC.name}")


# ===========================================================================================
# MAIN
# ===========================================================================================
def main():
    R_ = analizar()
    figs = figuras(R_)
    print(f"JSON y {len(figs)} figuras listos en {PROY}")
    for nombre in ("excel", "word", "notebook"):
        f = globals().get("construir_" + nombre)
        if f and not (nombre == "notebook" and "--sin-notebook" in sys.argv):
            f(R_, figs)
    resumen(R_)


def resumen(R_):
    ic_, d, co, v = R_["ic"], R_["diferencias"], R_["costos"], R_["validacion"]
    print("\n================ RESUMEN ================")
    for k in ("A", "B", "E", "BE"):
        print(f"{k:3s} lotes {ic_[k]['lotes']['media']:7.2f} IC[{ic_[k]['lotes']['lo_t']:.2f}; {ic_[k]['lotes']['hi_t']:.2f}]"
              f"  S={ic_[k]['lotes']['S']:.2f} | Wq {ic_[k]['wq']['media']:.3f} IC[{ic_[k]['wq']['lo_t']:.3f}; {ic_[k]['wq']['hi_t']:.3f}]")
    print("Shapiro A: lotes p=%.4f, Wq p=%.4f" % (R_["shapiro_A"]["lotes"]["p"], R_["shapiro_A"]["wq"]["p"]))
    rn = R_["r_necesario"]
    print("r* lotes=%.2f, Wq=%.2f (Tcheb %.1f / %.1f)" % (rn["lotes"]["r_t"], rn["wq"]["r_t"], rn["lotes"]["r_tch"], rn["wq"]["r_tch"]))
    print("Validación solapa lotes=%s Wq=%s; Welch p lotes=%.3f Wq=%.3f" % (
        v["solapa"]["lotes"], v["solapa"]["wq"], v["welch"]["lotes"]["p"], v["welch"]["wq"]["p"]))
    for k in ("B-A", "E-A", "E-B", "BE-A", "BE-E"):
        print(f"{k:5s} Δ={d[k]['media']:6.2f} IC[{d[k]['lo_t']:.2f}; {d[k]['hi_t']:.2f}] sig={d[k]['significativa']}")
    for k in ("B", "E", "BE"):
        print(f"{k:3s} costo/lote adic={co[k]['costo_lote_adicional']:.0f} beneficio={co[k]['beneficio']:.0f} "
              f"[{co[k]['beneficio_lo']:.0f}; {co[k]['beneficio_hi']:.0f}]")


if __name__ == "__main__":
    main()
