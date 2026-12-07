@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0..\backend"
if not exist venv\Scripts\python.exe ( echo [formavatar] engine venv missing, run formavatar.bat install 1>&2 & exit /b 1 )
"venv\Scripts\python.exe" formavatar_engine.py mcp %*
exit /b %ERRORLEVEL%
