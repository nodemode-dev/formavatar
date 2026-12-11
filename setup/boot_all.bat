@echo off
setlocal
cd /d "%~dp0.."
if not defined FORMAVATAR_PORT set "FORMAVATAR_PORT=8420"
if "%FORMAVATAR_PORT%"=="6320" goto :clash
if "%FORMAVATAR_PORT%"=="6321" goto :clash
for /f %%i in ('powershell -NoProfile -Command "[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')"') do set "FORMAVATAR_WINDOW_CLAIM=%%i"
start "FormAvatar engine" cmd /k "cd /d %cd% && setup\boot_backend.bat"
set "CLAIM_SHOWN=%FORMAVATAR_WINDOW_CLAIM%"
set "FORMAVATAR_WINDOW_CLAIM="
start "FormAvatar frontend" cmd /k "cd /d %cd% && setup\boot_frontend.bat"
echo [formavatar] open the window at http://localhost:6320/#claim=%CLAIM_SHOWN% (once; it keeps its key on reload) and engine http://127.0.0.1:%FORMAVATAR_PORT%
exit /b 0
:clash
echo [formavatar] error: FORMAVATAR_PORT is %FORMAVATAR_PORT%, a port the window takes: 6320 for the window, 6321 for its preview. Unset FORMAVATAR_PORT to use 8420, or set it to another free port.
exit /b 1
