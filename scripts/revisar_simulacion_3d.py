"""Abre la simulación 3D en Chrome sin interfaz, recorre vistas y paneles y guarda capturas.

Uso:  uv run python scripts/revisar_simulacion_3d.py [carpeta_salida] [acciones...]

Informa los errores de la consola de JavaScript. Usa el Chrome instalado en el sistema
(no descarga navegadores). Las capturas quedan en la carpeta de salida.
"""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[1]
HTML = RAIZ / "simulacion_final" / "PEB_Simulacion_3D.html"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "simulacion_final" / ".revision"
ACCIONES = sys.argv[2:] or ["inicio", "aerea", "envasado", "llenadora", "despacho", "elaboracion", "planta", "u1", "numeros",
                            "variables", "terminal", "noterminal", "escenarios", "tour3", "tour9"]
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    nav = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True,
                            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pag = nav.new_page(viewport={"width": int(os.environ.get("ANCHO", 1600)), "height": int(os.environ.get("ALTO", 900))})
    errores = []
    pag.on("console", lambda m: errores.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    pag.on("pageerror", lambda e: errores.append(f"[pageerror] {e}"))
    pag.goto(HTML.as_uri())
    pag.wait_for_timeout(2500)
    if "intro" in ACCIONES:
        pag.wait_for_timeout(2500)
        pag.screenshot(path=str(OUT / "00_intro.png"))
        print("captura 00_intro")
    pag.evaluate("EXTRAS.cerrarIntro('explorar')")
    pag.evaluate("document.querySelector('#selVel').value='20'; document.querySelector('#selVel').dispatchEvent(new Event('change'))")
    pag.evaluate("Escena.calidad(false)")
    pag.wait_for_timeout(4000)

    def foto(nombre, espera=3500):
        pag.wait_for_timeout(espera)
        pag.screenshot(path=str(OUT / f"{nombre}.png"))
        print("captura", nombre)

    for a in ACCIONES:
        if a == "inicio":
            foto("01_inicio", 500)
        elif a in ("aerea", "envasado", "llenadora", "despacho", "elaboracion", "servicios", "almacen"):
            pag.evaluate(f"APP.salirTour(); Escena.vista('{a}'); Escena.terminarVuelo()")
            foto(f"vista_{a}")
            pag.evaluate("Escena.techos(true)")
        elif a in ("planta", "u1", "numeros", "variables"):
            pag.evaluate(f"APP.abrirPanel('{a}')")
            foto(f"panel_{a}", 1500)
        elif a in ("terminal", "noterminal", "escenarios"):
            pag.evaluate(f"APP.sub = '{a}'; APP.abrirPanel('u6')")
            boton = {"terminal": "#u6run", "noterminal": "#u6run2", "escenarios": "#u6run3"}[a]
            pag.click(boton)
            pag.wait_for_timeout(15000 if a == "escenarios" else 6000)
            foto(f"u6_{a}", 500)
            pag.evaluate("document.querySelector('#pcuerpo').scrollTop = 99999")
            foto(f"u6_{a}_abajo", 600)
        elif a.startswith("tour"):
            k = int(a[4:])
            pag.evaluate(f"APP.irPaso({k}); Escena.terminarVuelo()")
            foto(f"tour_{k:02d}", 3500)
        elif a == "pie":
            pag.evaluate("Escena.aPie()")
            foto("vista_pie")
        elif a == "sigue":
            pag.evaluate("APP.salirTour(); Escena.seguirCamion()")
            foto("vista_sigue", 5000)
    pag.evaluate("APP.salirTour()")
    print("M:", pag.evaluate("(() => { const m = APP.M(); return {t: m.t, cajas: m.cajasProd, eventos: m.eventos, cola: m.cola.length} })()"))
    print("ERRORES:" if errores else "Sin errores en la consola.")
    for e in errores[:30]:
        print("  ", e[:400])
    nav.close()
