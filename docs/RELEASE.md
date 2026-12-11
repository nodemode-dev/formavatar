# Releasing FormAvatar

Nothing in this repository pushes, signs or publishes a release. The family's compiler, formcompiler, builds every release from the registry entry; an owner publishes it.

## The pieces

| Piece | Where | Who runs it |
| --- | --- | --- |
| Application release (macOS app and disk image, Windows installers, AppImage, deb, rpm, `SHA256SUMS.txt`) | formcompiler, from `apps/formavatar.json` | formcompiler, after `ci.yml` passed on a `compile_vX.Y.Z` branch |
| `form-app.json` and `formavatar-skills-vX.Y.Z.zip` | formcompiler, from this checkout at the release commit | formcompiler, beside the installers |
| Registry entry and portal row | `apps/formavatar.json`, `apps/products-row.json` | copied by an owner into formcompiler and the portal on approval |

## A release, step by step

1. Bump the version by hand at every site in one commit: `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` (the shell's own package), `frontend/package.json`, `frontend/package-lock.json` (both fields), `frontend/src/version.ts`, `backend/app/__init__.py`, the README's version badge and its Live status badge (`status-Live%20--%20vX.Y.Z`), and a new `## X.Y.Z` section at the top of `CHANGELOG.md`. A version is three numbers `x.yy.z`: the first and last one digit, the middle 0 to 99; after 0.9.9 comes 0.10.0.
2. Write the changelog section plainly: what changed for the person, then what changed for developers. formcompiler publishes it as the release notes.
3. Land it on `main` through a pull request; `ci.yml` must pass.
4. An owner starts the build. formcompiler creates `compile_vX.Y.Z` at that commit, checks that the version file names the version and that `ci.yml` passed, and runs on each runner, from the root of a fresh checkout:

   ```
   ./formavatar install --lite
   ./formavatar install-desktop
   ./formavatar desktop build --config <file>
   ```

   (On Windows the same in Git Bash; `windows_shell: "cmd"` in the entry switches to `formavatar.bat`.) These three run with no question asked and fail with a non-zero exit when they fail.
5. formcompiler signs the installers, makes a draft release tagged `vX.Y.Z` on this repository, and an owner publishes it.

## Secrets

This repository holds no signing key, certificate or release token, and its workflows must never be given one. `setup/freeze_backend` signs the frozen engine on macOS with `APPLE_SIGNING_IDENTITY` when formcompiler sets it, and ad hoc otherwise; that is the only signing step here.

## Before the first release

- `src-tauri/icons` is made from the owners' icon (`docs/brand/formavatar-icon-dark.png`, from 0.14.0): 32, 128 and 256 px PNGs, a 512 px `icon.png`, `icon.icns` (16 to 1024 px) and `icon.ico` (16 to 256 px).
- The app installs and starts on macOS, Windows and Linux from the installers of the family's candidate build.

## Building the desktop app here

On Linux, as run for 0.10.0:

```
sudo apt install libwebkit2gtk-4.1-dev libdbus-1-dev patchelf librsvg2-dev
./formavatar install --lite
./formavatar install-desktop
./build_app --no-install
```

`./build_app` builds the window, freezes the engine with the character module (and its GPU renderer) into `src-tauri/engine`, and bundles a `.deb`, an `.rpm` and an AppImage under `src-tauri/target/release/bundle`. Check the frozen engine with `src-tauri/engine/formavatar-engine --selfcheck` (exit 0, `window` and `packs` ok, `web_player` ok). Export renders through Vulkan: on a machine without a GPU, Mesa's `mesa-vulkan-drivers` answer.

To check a bundle before handing it on: start it with a `.fav` as its argument and see the project open, start it again with another while it runs and see the first window take it, export a still, and use it with the network off (`unshare -rn` on Linux) to see that nothing waits on it. `src-tauri/HASHOUT_LOG.md` records each of these as run for 0.10.0.

On macOS (`./build_app`, which copies the app to Applications) and Windows (`build_app.bat`) the same steps apply with Xcode's command line tools or Visual Studio's C++ build tools. Neither has been run for this version; formcompiler's runners are the first.
