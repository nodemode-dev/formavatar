@echo off
setlocal
cd /d "%~dp0.."
set "WANT_BINDGEN=0.2.130"
where cargo >nul 2>nul || ( echo [formavatar] Rust is required to rebuild the web player: install it from https://rustup.rs & exit /b 1 )
where wasm-bindgen >nul 2>nul || ( echo [formavatar] wasm-bindgen %WANT_BINDGEN% is required: cargo install wasm-bindgen-cli --version =%WANT_BINDGEN% --locked & exit /b 1 )
for /f "tokens=2" %%V in ('wasm-bindgen --version') do set "HAVE=%%V"
if not "%HAVE%"=="%WANT_BINDGEN%" ( echo [formavatar] wasm-bindgen is %HAVE%; the player needs %WANT_BINDGEN%: cargo install wasm-bindgen-cli --version =%WANT_BINDGEN% --locked & exit /b 1 )
if not exist frontend\node_modules\.bin\tsc.cmd ( echo [formavatar] the window's packages are missing: run formavatar.bat install first & exit /b 1 )
pushd native\player-wasm
where rustup >nul 2>nul && ( rustup toolchain install --no-self-update >nul && rustup target add wasm32-unknown-unknown >nul || ( popd & exit /b 1 ) )
cargo build --locked --target wasm32-unknown-unknown --profile wasm-release || ( popd & exit /b 1 )
if exist npm\dist rmdir /s /q npm\dist
call ..\..\frontend\node_modules\.bin\tsc.cmd -p npm\tsconfig.json || ( popd & exit /b 1 )
wasm-bindgen --target web --remove-name-section --out-dir npm\dist\wasm --out-name player target\wasm32-unknown-unknown\wasm-release\formavatar_player_wasm.wasm || ( popd & exit /b 1 )
popd
echo [formavatar] web player built in native\player-wasm\npm\dist
exit /b 0
