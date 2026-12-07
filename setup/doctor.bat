@echo off
setlocal
cd /d "%~dp0.."
set "FAIL=0"
if not defined FORMAVATAR_PORT set "FORMAVATAR_PORT=8320"
where node >nul 2>nul && ( echo   ok     node ) || ( echo   FAIL   node, Node 22.12 or newer is required & set "FAIL=1" )
where npm >nul 2>nul && ( echo   ok     npm ) || ( echo   FAIL   npm & set "FAIL=1" )
where py >nul 2>nul && ( echo   ok     python launcher ) || ( where python >nul 2>nul && ( echo   ok     python ) || ( echo   FAIL   Python 3.12 or newer is required & set "FAIL=1" ) )
if exist backend\venv\Scripts\activate.bat ( echo   ok     engine venv ) else ( echo   warn   engine venv, run formavatar.bat install )
if exist frontend\node_modules ( echo   ok     frontend node_modules ) else ( echo   warn   frontend deps, run formavatar.bat install )
where cargo >nul 2>nul && ( echo   ok     rust for desktop builds ) || ( echo   warn   rust, desktop builds need https://rustup.rs )
if exist frontend\node_modules\.bin\tauri.cmd ( echo   ok     tauri command line ) else ( echo   warn   tauri command line, desktop builds need formavatar.bat install-desktop )
if exist backend\venv\Scripts\python.exe ( "backend\venv\Scripts\python.exe" -c "import favatar_core" >nul 2>nul && ( echo   ok     character module ) || ( echo   FAIL   character module, the engine cannot start without it: run formavatar.bat install-native, which needs Rust from https://rustup.rs & set "FAIL=1" ) )
if exist backend\venv\Scripts\python.exe ( "backend\venv\Scripts\python.exe" -c "import sys, favatar_core as c; sys.exit(0 if c.gpu()['ok'] else 1)" >nul 2>nul && ( echo   ok     gpu for export ) || ( echo   warn   gpu for export, no GPU adapter answered, or the character module predates rendering: run formavatar.bat install-native ) )
set "FF=%FORMAVATAR_FFMPEG%"
if not defined FF ( where ffmpeg >nul 2>nul && set "FF=ffmpeg" )
set "VOICE=missing"
if exist backend\venv\Scripts\python.exe for /f %%v in ('cd backend ^& venv\Scripts\python.exe -c "from app.voice import local; print('ready' if local.status()['ready'] else 'missing')" 2^>nul') do set "VOICE=%%v"
if "%VOICE%"=="ready" ( echo   ok     local voice ^(Kokoro and its runtime^) ) else ( echo   warn   local voice, Speak needs it or a voice server on this computer: formavatar.bat install-voice downloads Kokoro once ^(about 350 MB^) )
if defined FF ( echo   ok     ffmpeg for video export ) else ( echo   warn   ffmpeg, video export uses an FFmpeg already on this computer or FORMAVATAR_FFMPEG; frames, stills, .clm and web pages need none )
if not exist backend\venv\Scripts\python.exe ( echo   warn   pyinstaller, freezing the engine needs formavatar.bat install-desktop ) else ( "backend\venv\Scripts\python.exe" -m PyInstaller --version >nul 2>nul && ( echo   ok     pyinstaller in the engine venv ) || ( echo   warn   pyinstaller, freezing the engine needs formavatar.bat install-desktop ) )
if exist src-tauri\icons\icon.ico ( echo   ok     desktop icons ) else ( echo   warn   desktop icons, src-tauri\icons has no icon.ico )
for %%p in (6320 6321 %FORMAVATAR_PORT%) do (
  netstat -an | findstr /r /c:"127.0.0.1:%%p .*LISTENING" >nul && ( echo   warn   port %%p already in use ) || ( echo   ok     port %%p free )
)
set "SAID="
if exist backend\venv\Scripts\python.exe for /f "usebackq delims=" %%s in (`"backend\venv\Scripts\python.exe" -I -c "import json,urllib.request as u;h=json.load(u.urlopen('http://127.0.0.1:%FORMAVATAR_PORT%/api/health',timeout=2));print('restart' if h.get('app')=='formavatar' and h.get('restart') else 'current')" 2^>nul`) do set "SAID=%%s"
if "%SAID%"=="restart" echo   warn   running engine, it started before its code last changed, so it runs the old code: restart it to use the new code
if "%SAID%"=="current" echo   ok     running engine runs the code on disk
if "%FORMAVATAR_PORT%"=="6320" set "FAIL=1"
if "%FORMAVATAR_PORT%"=="6321" set "FAIL=1"
if "%FORMAVATAR_PORT%"=="6320" echo   FAIL   engine port, FORMAVATAR_PORT is 6320, a port the window takes; unset it to use 8320, or set it to another free port
if "%FORMAVATAR_PORT%"=="6321" echo   FAIL   engine port, FORMAVATAR_PORT is 6321, a port the window takes; unset it to use 8320, or set it to another free port
if "%FAIL%"=="0" ( echo [formavatar] ready ) else ( echo [formavatar] fix the FAIL lines above )
exit /b %FAIL%
