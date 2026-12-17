# Releasing

FormAvatar builds nothing in its repository. formcompiler (nodemode-dev/formcompiler) builds, signs and publishes it from `apps/formavatar.json`.

1. **The release commit.** The last commit of the branch bumps every version site together: `chore(release): version x.y.z (x.y.z)` (the list is in `.docs/BRANCHING.md`). `CHANGELOG.md` gets the release's section, which formcompiler copies into the draft release.
2. **The pull request.** `fpush` (or `formpr`) signs the commits, opens the pull request and merges it with a merge commit when the checks pass.
3. **The build.** `formai-build` offers the app when the version on main is new, creates or moves `compile_vX.Y.Z` to main's head after the owner types `BUILD`, and starts formcompiler's release. Never create or push a `compile_v*` branch by hand.
4. **Publish.** The owner reviews the draft release on GitHub and publishes it.
5. **After.** `fship` writes the release's notes (from a chat's `formai_release_notes_v*.zip`, as the FORMAI-RELEASE-NOTES-GUIDE says), feeds the catalogue, merges formcompiler's releases.json and makes the download host serve the app.

formcompiler holds the Apple and Windows signing identities and the updater key; none of them is in this repository.

## How formcompiler builds it

The registry entry is in `contract` mode: formcompiler runs the app's own launcher, `./formavatar install --lite`, `./formavatar install-desktop` and `./formavatar desktop build`, on macos-arm64, macos-x64, linux-x64 and windows-x64 (a portable Windows build too), and gates the release on `ci.yml` passing on the release commit and the version in `src-tauri/tauri.conf.json` matching the branch. The experimental Android extra runs `setup/build_android "$FORMCOMPILER_VERSION"` on Ubuntu 24.04 with Python 3.13, Java 17 and the `aarch64-linux-android` Rust target and attaches `release-dist/formavatar-<version>-android-arm64.apk`; its failure does not block the desktop release ([[Android]]).

## Version sites

The v0.17.1 release commit (`git show --stat 9930e98`) changed these, and every release changes the same set by hand:

| File | What changes |
| --- | --- |
| `frontend/package.json`, `frontend/package-lock.json` | `version` (the lockfile in two places) |
| `frontend/src/version.ts` | `VERSION` |
| `backend/app/__init__.py` | the engine version |
| `src-tauri/tauri.conf.json` | `version` (formcompiler and the Android build read it here) |
| `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | the shell crate's version |
| `skills/formavatar-driving/SKILL.md`, `skills/formavatar-harness/SKILL.md` | the skills' version line, and their mirrors in `.claude/skills/` |
| `README.md` | the version badge and the Live status badge |
| `CHANGELOG.md` | the release's section |

## The CHANGELOG

Newest first. Each section is headed with the version and is the release notes formcompiler publishes: one sentence, then what changed for the person using the app (Added, Changed, Fixed, Known limits), then what changed for developers.

## Related

[[Development-Workflow]] · [[Desktop]] · [[Android]]
