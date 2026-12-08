# Verification

A change is checked by running it, and the check is stated as one of three: verified under throttling, verified without throttling and why, or not verified. "Looks fine" is not one of them.

## What CI runs

```sh
(cd frontend && npm ci && npm run typecheck && npm run build)
(cd backend && python -m compileall -q app formavatar_engine.py && python formavatar_engine.py --selfcheck)
./formavatar agents check
```

CI also builds the character module, draws a frame on Mesa's lavapipe, runs `cargo fmt --check` and `cargo clippy -D warnings` over the character module and the desktop shell, boots the engine and probes `/api/health`, runs `bash -n` over the shell scripts, and fails on a long dash in tracked markdown or a pictograph in tracked text.

## The throttled browser procedure

Every change to the window passes this in Chromium and in WebKit (the engine the desktop app draws with):

1. Throttle the CPU 4x and the network to 150 ms and 200 kB/s, with the cache off.
2. Hard-reload, then exercise every path the change touched: open and close what it opens, switch workspaces, play and pause, open each dialog twice.
3. Watch the moment of change, not the end state: a layout-shift observer must stay at 0 (a ruler tick is the most it allows), and there must be no page error.
4. Check at 1100x700, 1440x900 and 1920x1080.

A throttled network also slows loopback, so a large character takes a minute to reach the Stage there; that is a property of the test, and Play then waits for the Stage and says so.

## By hand

Some things need a person and a real machine: the macOS menu bar and system dialogs, the Dock icon, video export on a GPU, and the local voice's Install then Speak.
