"""Fase I del proyecto final: genera los archivos de tiempos de servicio de las áreas críticas.

Cada archivo tiene n = 1000 tiempos (min) generados con los métodos de la Unidad 5, a partir del
generador Blum-Blum-Shub validado en la Unidad 3 (simulacion_final/src/modelo_peb.py):

  área                     variable                                   distribución            método
  Llenadora                tiempo entre fallas (C4)                   Weibull(k=1.6, η=150)    transformada inversa
  Llenadora                tiempo de reparación (C3)                  Log-logística(2.71, 10.68) transformada inversa
  Lavadora                 tiempo de reparación                       Lognormal(15, 6)         Box-Muller + exp
  Paletizadora             despeje manual de atascos                  Triangular(1, 3, 8)      transformada inversa por tramos
  Montacargas internos     viaje paletizadora → almacén               Erlang(k=2, media 1.8)   convolución
  Despacho                 carga de un camión (C2)                    Normal(11.97, 1.01)      Box-Muller

Los archivos se cargan en el simulador 3D (panel U4·U5 Variables → «Datos cargados»).
Uso:  uv run python scripts/generar_datos_entrada.py
"""
import csv
import json
import math
import statistics as st
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "simulacion_final" / "src"))
import modelo_peb as C  # noqa: E402

SALIDA = RAIZ / "simulacion_final" / "datos_entrada"
N = 1000
SEMILLA = 2026          # semilla de la Fase I (distinta de la del simulador: los datos vienen "de afuera")

VARIABLES = [
    # clave, archivo, área, variable, distribución, método, parámetros, generador
    ("tbfLlen", "llenadora_tiempo_entre_fallas.csv", "Llenadora-coronadora", "Tiempo entre fallas (C4)",
     "Weibull", "Transformada inversa", dict(k=1.6, eta=150), lambda g: C.Gen.weibull(g, 1.6, 150)),
    ("repLlen", "llenadora_tiempo_reparacion.csv", "Llenadora-coronadora", "Tiempo de reparación (C3)",
     "Log-logística", "Transformada inversa", dict(alfa=2.71, beta=10.68), lambda g: C.Gen.loglogistica(g, 2.71, 10.68)),
    ("repLav", "lavadora_tiempo_reparacion.csv", "Lavadora de botellas", "Tiempo de reparación",
     "Lognormal", "Box-Muller + exponencial", dict(media=15, desv=6), lambda g: C.Gen.lognormal(g, 15, 6)),
    ("repPal", "paletizadora_despeje_atascos.csv", "Paletizadora", "Despeje manual de atascos",
     "Triangular", "Transformada inversa por tramos", dict(a=1, c=3, b=8), lambda g: C.Gen.triangular(g, 1, 3, 8)),
    ("viaje", "montacargas_tiempo_viaje.csv", "Montacargas internos", "Viaje paletizadora → almacén",
     "Erlang", "Convolución (suma de 2 exponenciales)", dict(k=2, media=1.8), lambda g: C.Gen.erlang(g, 2, 1.8)),
    ("carga", "despacho_tiempo_carga.csv", "Despacho y andenes", "Carga de un camión (C2)",
     "Normal", "Box-Muller", dict(mu=11.97, sigma=1.01), lambda g: C.Gen.normal(g, 11.97, 1.01)),
]


def media_teorica(dist, p):
    if dist == "Weibull":
        return p["eta"] * math.gamma(1 + 1 / p["k"]), p["eta"] * math.sqrt(math.gamma(1 + 2 / p["k"]) - math.gamma(1 + 1 / p["k"]) ** 2)
    if dist == "Log-logística":
        b = math.pi / p["alfa"]
        m = p["beta"] * b / math.sin(b)
        return m, p["beta"] * math.sqrt(2 * b / math.sin(2 * b) - (b / math.sin(b)) ** 2)
    if dist == "Lognormal":
        return p["media"], p["desv"]
    if dist == "Triangular":
        a, c, b = p["a"], p["c"], p["b"]
        return (a + b + c) / 3, math.sqrt((a * a + b * b + c * c - a * b - a * c - b * c) / 18)
    if dist == "Erlang":
        return p["media"], p["media"] / math.sqrt(p["k"])
    return p["mu"], p["sigma"]


def generar():
    SALIDA.mkdir(parents=True, exist_ok=True)
    resumen = []
    for j, (clave, archivo, area, var, dist, metodo, par, gen) in enumerate(VARIABLES):
        g = C.BBS(C.semilla_corriente(0, 50 + j, SEMILLA))     # una corriente BBS por archivo
        datos = [round(gen(g), 4) for _ in range(N)]
        with open(SALIDA / archivo, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["tiempo_min"])
            w.writerows([x] for x in datos)
        mt, st_ = media_teorica(dist, par)
        resumen.append(dict(clave=clave, archivo=archivo, area=area, variable=var, distribucion=dist, metodo=metodo,
                            parametros=par, n=N, media=st.mean(datos), desv=st.stdev(datos), minimo=min(datos), maximo=max(datos),
                            media_teorica=mt, desv_teorica=st_))
    (SALIDA / "resumen_datos_entrada.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1), encoding="utf-8")
    return resumen


if __name__ == "__main__":
    for r in generar():
        print(f"{r['archivo']:40s} n={r['n']}  x̄={r['media']:8.3f} (teórica {r['media_teorica']:8.3f})  S={r['desv']:7.3f} (teórica {r['desv_teorica']:7.3f})")
