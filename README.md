# Simulación de eventos discretos de una planta embotelladora

> **EN —** Discrete-event simulation of a bottling line (depalletizer → washer → filler →
> palletizer → forklifts → truck dispatch), written twice: in JavaScript for an interactive
> **3D browser simulation** and in Python for the statistical analysis, with the same pseudo-random
> generator so both give identical results. It covers random-number generation and testing
> (Blum Blum Shub), random-variate generation, terminal-simulation replications, confidence
> intervals and paired comparisons of improvement scenarios with costs.
>
> 🔗 **Live:** https://dq-datasci.github.io/simulacion-planta-embotelladora/
> (3D simulation, presentation script and final report)
>
> *Fictitious case: the plant, parameters and costs are invented for teaching purposes.*

## Qué contiene

| Parte | Archivos | Qué hace |
|---|---|---|
| Simulación terminal de producción | `simulacion_terminal_produccion_PEB*.ipynb` | Producción diaria ~ N(2500, 150) hL. 10 réplicas de 100 días, IC con dos fórmulas y comparación entre distribuciones con números aleatorios comunes |
| Longitud de las réplicas | `longitud_replicas/` | Cuántas réplicas hacen falta para una precisión dada; Excel con 4 773 fórmulas |
| Simulación 3D | `simulacion_final/PEB_Simulacion_3D.html` (fuente en `simulacion_final/src/`) | Modelo de eventos discretos en JavaScript con Three.js: entidades, colas, fallas y reparaciones, montacargas y camiones |
| Análisis del modelo | `simulacion_final/PEB_Simulacion_Final_Analisis*.ipynb` | El mismo modelo en Python: generador BBS con pruebas, variables aleatorias, réplicas del turno de 8 h |
| Proyecto final | `simulacion_final/proyecto/` | Fases I a IV: datos de entrada, validación, cuello de botella, escenarios y costos. Notebook, Excel, informe Word/PDF y figuras |
| Datos de entrada | `simulacion_final/datos_entrada/` | 1 000 tiempos por área crítica generados con los métodos de la unidad 5 |

## Resultados principales

15 réplicas de un turno de 480 min, α = 0.05, con números aleatorios comunes entre escenarios:

- **Operación actual (A):** 224.8 lotes por turno, IC 95 % [217.9 ; 231.7].
- **B, mantenimiento preventivo de la llenadora:** +10.5 lotes (significativo); beneficio neto ≈ Bs 16 624 por turno.
- **E, llenadora a 55 cajas/min:** +17.7 lotes, IC [16.0 ; 19.5]; beneficio neto ≈ Bs 26 848 por turno.
- **B+E:** beneficio ≈ Bs 39 376 por turno, IC [30 881 ; 47 871].
- **Diferencia B+E − E:** +8.4 lotes, IC [4.2 ; 12.6]: el mantenimiento suma aun con la llenadora rápida.

## Reproducir

Requisito: [uv](https://docs.astral.sh/uv/). Cada script regenera sus notebooks, Excel y HTML:

```bash
uv sync
uv run python scripts/generar_datos_entrada.py
uv run python scripts/construir_notebook.py
uv run python scripts/construir_longitud_replicas.py
uv run python scripts/construir_simulacion_3d.py
uv run python scripts/construir_notebook_simulacion_final.py
uv run python scripts/construir_proyecto_fases.py        # PDF con LibreOffice o Word si existen
uv run python scripts/construir_guion_exposicion.py      # PDF con Chrome vía Playwright
```

## Créditos y licencia

- Proyecto de la materia **Optimización Empresarial III** (Universidad Privada del Valle),
  docente Ing. Eddy Vega Escobar. Caso, parámetros y datos inventados; la empresa es ficticia.
- Código, notebooks, simulación 3D e informes: [David Quintela](https://dq-datasci.github.io),
  bajo licencia [MIT](LICENSE). `simulacion_final/vendor/` incluye Three.js (MIT) y SheetJS
  Community Edition (Apache 2.0), con sus propias licencias.
