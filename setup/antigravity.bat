@echo off
setlocal EnableExtensions DisableDelayedExpansion
if not defined FORMAVATAR_CALLER_DIR set "FORMAVATAR_CALLER_DIR=%CD%"
cd /d "%~dp0.."
if not exist backend\venv\Scripts\python.exe ( echo [formavatar] error: engine venv missing, run formavatar.bat install 1>&2 & exit /b 1 )
"backend\venv\Scripts\python.exe" setup\agent_launch.py antigravity %*
exit /b %ERRORLEVEL%
