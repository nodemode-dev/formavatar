@echo off
setlocal
cd /d "%~dp0"
if not exist venv\Scripts\activate.bat ( echo [formavatar] backend venv missing, run formavatar.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMAVATAR_HOST set "FORMAVATAR_HOST=127.0.0.1"
if not defined FORMAVATAR_PORT set "FORMAVATAR_PORT=8320"
if "%FORMAVATAR_PORT%"=="6320" goto :clash
if "%FORMAVATAR_PORT%"=="6321" goto :clash
python -c "import socket; socket.socket().bind(('127.0.0.1', int('%FORMAVATAR_PORT%')))" 2>nul || goto :taken
set "WATCH="
if "%FORMAVATAR_RELOAD%"=="1" set "WATCH=--reload --reload-dir app"
if /i "%~1"=="--reload" set "WATCH=--reload --reload-dir app"
uvicorn app.main:app %WATCH% --host %FORMAVATAR_HOST% --port %FORMAVATAR_PORT%
exit /b %ERRORLEVEL%
:clash
echo [formavatar] error: FORMAVATAR_PORT is %FORMAVATAR_PORT%, a port the window takes: 6320 for the window, 6321 for its preview. Unset FORMAVATAR_PORT to use 8320, or set it to another free port.
exit /b 1
:taken
echo [formavatar] error: port %FORMAVATAR_PORT%, the engine's, is taken by another program or is not a port number. Stop that program, or set FORMAVATAR_PORT to a free port.
exit /b 1
