"""Revisa un .xlsx con el Excel real de Windows (desde WSL, vía PowerShell + COM).

Uso:  uv run python scripts/revisar_excel.py longitud_replicas/longitud_replicas_PEB.xlsx [carpeta_salida]

Abre una COPIA del archivo en Excel (oculto y de solo lectura). Primero en Vista protegida, como lo ve
quien lo descarga, y cuenta las fórmulas que se ven vacías; luego lo recalcula e informa:
  - hojas y su tamaño,
  - celdas con error (#¡VALOR!, #NOMBRE?, #DIV/0!, ...),
  - celdas de verificación que muestran ✗,
y exporta cada gráfico como PNG. Cierra sin guardar: el archivo original no se toca.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

PS1 = r'''
param([string]$Archivo, [string]$Salida)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"
$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false; $xl.DisplayAlerts = $false
try {
  # 1) Como lo ve quien lo descarga (Vista protegida): Excel NO recalcula; solo muestra los valores guardados.
  $pv = $xl.ProtectedViewWindows.Open($Archivo)
  $vacias = 0
  foreach ($ws in $pv.Workbook.Worksheets) {
    foreach ($c in $ws.UsedRange.Cells) {
      if ($c.HasFormula -and $c.Text -eq "") { $vacias++; if ($vacias -le 5) { "    VACÍA en Vista protegida: " + $ws.Name + "!" + $c.Address(0,0) + "  " + $c.Formula } }
    }
  }
  "Vista protegida: fórmulas que se ven vacías = $vacias"
  [void]$pv.Close()
  # 2) Abierto normalmente y recalculado.
  $wb = $xl.Workbooks.Open($Archivo, 0, $true)
  $xl.CalculateFull()
  "Excel " + $xl.Version + " · " + $wb.Worksheets.Count + " hojas"
  $errores = 0; $cruces = 0
  foreach ($ws in $wb.Worksheets) {
    $u = $ws.UsedRange
    "  hoja '" + $ws.Name + "': " + $u.Rows.Count + " filas x " + $u.Columns.Count + " columnas, " + $ws.ChartObjects().Count + " gráfico(s)"
    foreach ($c in $u.Cells) {
      $t = $c.Text
      if ($t -like "#*") { $errores++; if ($errores -le 10) { "    ERROR " + $ws.Name + "!" + $c.Address(0,0) + " = " + $t + "   " + $c.Formula } }
      if ($t -eq [string][char]0x2717) { $cruces++; "    NO COINCIDE " + $ws.Name + "!" + $c.Address(0,0) }
    }
    $k = 0
    foreach ($co in $ws.ChartObjects()) {
      $k++; $png = Join-Path $Salida ("{0}_{1}.png" -f $ws.Name, $k); [void]$co.Chart.Export($png)
    }
  }
  "Celdas con error: $errores · Verificaciones que no coinciden: $cruces"
  $wb.Close($false)
} finally { $xl.Quit(); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($xl) }
'''


def wslpath(p: Path) -> str:
    return subprocess.run(["wslpath", "-w", str(p)], capture_output=True, text=True, check=True).stdout.strip()


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    original = Path(sys.argv[1]).resolve()
    salida = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(tempfile.mkdtemp(prefix="revision_excel_"))
    salida.mkdir(parents=True, exist_ok=True)
    copia = salida / f"copia_{original.name}"
    shutil.copy(original, copia)
    script = salida / "revisar.ps1"
    script.write_bytes(b"\xef\xbb\xbf" + PS1.strip().encode("utf-8"))  # PowerShell 5 necesita BOM para leer UTF-8
    r = subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", wslpath(script),
                        wslpath(copia), wslpath(salida)], capture_output=True, text=True, timeout=600)
    print(r.stdout)
    if r.returncode != 0 or r.stderr.strip():
        print(r.stderr, file=sys.stderr)
        sys.exit(1)
    print(f"Gráficos exportados en: {salida}")


if __name__ == "__main__":
    main()
