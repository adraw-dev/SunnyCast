# Crea el icono (src\assets\icon.ico) si falta y el acceso directo "SunnyCast" en el escritorio.
# Lo llama "Instalar SunnyCast.cmd". Tambien puedes ejecutarlo solo con clic derecho > Ejecutar con PowerShell.
param(
  [string]$Escritorio = [Environment]::GetFolderPath('Desktop')
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$png  = Join-Path $raiz 'src\assets\icon.png'
$ico  = Join-Path $raiz 'src\assets\icon.ico'
$exe  = Join-Path $raiz 'node_modules\electron\dist\electron.exe'

if (-not (Test-Path $exe)) {
  throw "No encuentro Electron en '$exe'. Ejecuta primero 'Instalar SunnyCast.cmd'."
}

# Un .ico de Windows puede contener el PNG tal cual (Windows Vista en adelante).
if (-not (Test-Path $ico)) {
  $datos = [System.IO.File]::ReadAllBytes($png)
  # Ancho del PNG: bytes 16-19 de la cabecera IHDR, big-endian.
  $ancho = ($datos[16] -shl 24) -bor ($datos[17] -shl 16) -bor ($datos[18] -shl 8) -bor $datos[19]
  $dim = if ($ancho -ge 256) { 0 } else { $ancho }   # 0 significa 256 en el formato ICO

  $ms = New-Object System.IO.MemoryStream
  $bw = New-Object System.IO.BinaryWriter($ms)
  $bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]1)     # cabecera: 1 imagen
  $bw.Write([byte]$dim); $bw.Write([byte]$dim); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32)                         # plano y 32 bits
  $bw.Write([uint32]$datos.Length); $bw.Write([uint32]22)             # tamano y desplazamiento
  $bw.Write([byte[]]$datos)
  $bw.Flush()
  [System.IO.File]::WriteAllBytes($ico, $ms.ToArray())
  $bw.Dispose()
  Write-Host "Icono creado: $ico"
}

$wsh = New-Object -ComObject WScript.Shell
$lnk = $wsh.CreateShortcut((Join-Path $Escritorio 'SunnyCast.lnk'))
$lnk.TargetPath       = $exe
$lnk.Arguments        = '.'
$lnk.WorkingDirectory = $raiz
$lnk.IconLocation     = "$ico,0"
$lnk.Description      = 'SunnyCast: tu gato de escritorio'
$lnk.Save()

Write-Host "Acceso directo creado: $($lnk.FullName)"
