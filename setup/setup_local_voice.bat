@echo off
setlocal
cd /d "%~dp0..\backend"
if not exist venv\Scripts\activate.bat ( echo [formavatar] engine venv missing, run formavatar.bat install 1>&2 & exit /b 1 )
call venv\Scripts\activate.bat
python -c "from app.voice import local; s = local.install(background=False); print('[formavatar] local voice ready: Kokoro in %%s, runtime %%s' %% (s['models_folder'], s['runs_in']))" || exit /b 1
exit /b 0
