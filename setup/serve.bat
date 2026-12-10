@echo off
setlocal
cd /d "%~dp0.."
if not exist frontend\dist\index.html ( call setup\build_frontend.bat || exit /b 1 )
set "FORMAVATAR_DIST=%cd%\frontend\dist"
cd backend
if not exist venv\Scripts\activate.bat ( echo [formavatar] engine venv missing, run formavatar.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if not defined FORMAVATAR_PORT set "FORMAVATAR_PORT=8320"
python -c "import socket; socket.socket().bind(('127.0.0.1', int('%FORMAVATAR_PORT%')))" 2>nul || goto :taken
for /f %%i in ('python -c "import secrets; print(secrets.token_hex(24))"') do set "FORMAVATAR_WINDOW_CLAIM=%%i"
echo [formavatar] open the window at http://127.0.0.1:%FORMAVATAR_PORT%/#claim=%FORMAVATAR_WINDOW_CLAIM% (once; it keeps its key on reload)
python -m uvicorn app.main:app --host 127.0.0.1 --port %FORMAVATAR_PORT%
exit /b %ERRORLEVEL%
:taken
echo [formavatar] error: port %FORMAVATAR_PORT%, the engine's, is taken by another program or is not a port number. Stop that program, or set FORMAVATAR_PORT to a free port.
exit /b 1
