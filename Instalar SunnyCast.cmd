@echo off
rem Instalador de SunnyCast: comprueba Node.js, instala lo necesario y crea el acceso directo del escritorio.
setlocal
cd /d "%~dp0"
title Instalar SunnyCast

echo.
echo  ==== Instalar SunnyCast ====
echo.

rem 1) Node.js 20 o superior
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo  Falta Node.js 20 o superior.
  echo  Se abrira la web de Node.js: instala la version LTS, cierra esta ventana
  echo  y vuelve a ejecutar este archivo.
  start "" "https://nodejs.org/"
  pause
  exit /b 1
)

rem 2) Dependencias (tambien compila el motor del gato)
echo  [1/2] Instalando dependencias. La primera vez puede tardar unos minutos...
echo.
call npm install
if errorlevel 1 (
  echo.
  echo  La instalacion ha fallado. Revisa el mensaje de arriba y vuelve a intentarlo.
  pause
  exit /b 1
)

rem 3) Acceso directo en el escritorio
echo.
echo  [2/2] Creando el acceso directo en el escritorio...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\crear-acceso-directo.ps1"
if errorlevel 1 (
  echo  No se pudo crear el acceso directo. SunnyCast sigue instalado: abrelo con SunnyCast.cmd
  pause
  exit /b 1
)

echo.
echo  Listo. Abriendo SunnyCast...
call "%~dp0SunnyCast.cmd"
echo  A partir de ahora abre SunnyCast con el acceso directo del escritorio.
echo.
pause
