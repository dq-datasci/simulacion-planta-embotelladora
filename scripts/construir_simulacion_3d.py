"""Arma la simulación 3D de la PEB en un único HTML que funciona sin internet.

Uso:  uv run python scripts/construir_simulacion_3d.py

Junta simulacion_final/src/{plantilla.html, estilos.css, modelo.js, escena.js, ui.js, recorrido.json}
con three.js y SheetJS (simulacion_final/vendor/) en simulacion_final/PEB_Simulacion_3D.html.
"""
import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
SF = RAIZ / "simulacion_final"
SRC, VENDOR = SF / "src", SF / "vendor"
SALIDA = SF / "PEB_Simulacion_3D.html"
AUTOR = "David Andrés Quintela Saavedra"


def js(texto: str) -> str:
    """Evita que un '</script>' dentro del código cierre la etiqueta."""
    return texto.replace("</script", "<\\/script")


def construir() -> Path:
    plantilla = (SRC / "plantilla.html").read_text(encoding="utf-8")
    recorrido = json.loads((SRC / "recorrido.json").read_text(encoding="utf-8"))
    piezas = {
        "CSS": (SRC / "estilos.css").read_text(encoding="utf-8"),
        "THREE": js((VENDOR / "three.min.js").read_text(encoding="utf-8")),
        "XLSX": js((VENDOR / "xlsx.full.min.js").read_text(encoding="utf-8")),
        "MODELO": js((SRC / "modelo.js").read_text(encoding="utf-8")),
        "ESCENA": js((SRC / "escena.js").read_text(encoding="utf-8")),
        "UI": js((SRC / "ui.js").read_text(encoding="utf-8")),
        "AYUDA": js((SRC / "ayuda.js").read_text(encoding="utf-8")),
        "EXTRAS": js((SRC / "extras.js").read_text(encoding="utf-8")),
        "PROYECTO": js((SRC / "proyecto.js").read_text(encoding="utf-8")),
        "RECORRIDO": js(json.dumps(recorrido, ensure_ascii=False)),
        "AUTOR": AUTOR,
        "AUTOR_JSON": json.dumps(AUTOR, ensure_ascii=False),
        "DOCENTE": "Ing. Eddy Vega Escobar",
        "FECHA": "9 de diciembre de 2026",
    }
    # una sola pasada: el contenido insertado no se vuelve a examinar
    html = re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: piezas[m.group(1)], plantilla)
    SALIDA.write_text(html, encoding="utf-8")
    return SALIDA


if __name__ == "__main__":
    ruta = construir()
    print(f"Simulación escrita en {ruta} ({ruta.stat().st_size / 1e6:.2f} MB)")
