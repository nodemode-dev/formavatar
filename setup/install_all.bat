@echo off
setlocal
cd /d "%~dp0.."
set "OPT=%~1"
if defined OPT if /i not "%OPT%"=="--lite" ( echo [formavatar] error: the only option of install is --lite, not %OPT% 1>&2 & exit /b 1 )
echo [formavatar] installing engine
call setup\install_backend.bat || exit /b 1
echo [formavatar] building the character module
call setup\build_native.bat || ( echo [formavatar] error: the character module did not build; run formavatar.bat doctor 1>&2 & exit /b 1 )
echo [formavatar] installing frontend
call setup\install_frontend.bat || exit /b 1
if /i not "%OPT%"=="--lite" (
  echo [formavatar] installing the local voice ^(Kokoro, about 350 MB, once^)
  call setup\setup_local_voice.bat || echo [formavatar] the local voice was not installed; everything else works. Install it later in Preferences, Voice, or with setup\setup_local_voice.bat
)
echo [formavatar] done. Boot with formavatar.bat
exit /b 0
