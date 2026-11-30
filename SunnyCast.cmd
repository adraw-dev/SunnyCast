@echo off
rem Abre SunnyCast sin ventana de consola.
if not exist "%~dp0node_modules\electron\dist\electron.exe" (
  echo Falta instalar dependencias. Ejecuta: npm install
  pause
  exit /b 1
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
