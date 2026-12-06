@echo off
setlocal
title Actualizar Mundo N Intimos
set "MUNDO_UPDATER=%~dp0actualizador\actualizar.exe"
if not exist "%MUNDO_UPDATER%" (
  echo Falta el actualizador. Extrae todo el ZIP oficial en una carpeta y volve a intentarlo.
  pause
  exit /b 1
)
"%MUNDO_UPDATER%" "%~dp0."
set "MUNDO_UPDATE_RESULT=%ERRORLEVEL%"
echo(
pause
exit /b %MUNDO_UPDATE_RESULT%
