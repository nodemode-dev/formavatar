# Releasing

FormAvatar builds nothing in its repository. formcompiler (nodemode-dev/formcompiler) builds, signs and publishes it from `apps/formavatar.json`.

1. **The release commit.** The last commit of the branch bumps every version site together: `chore(release): version x.y.z (x.y.z)` (the list is in `.docs/BRANCHING.md`). `CHANGELOG.md` gets the release's section, which formcompiler copies into the draft release.
2. **The pull request.** `fpush` (or `formpr`) signs the commits, opens the pull request and merges it with a merge commit when the checks pass.
3. **The build.** `formai-build` offers the app when the version on main is new, creates or moves `compile_vX.Y.Z` to main's head after the owner types `BUILD`, and starts formcompiler's release. Never create or push a `compile_v*` branch by hand.
4. **Publish.** The owner reviews the draft release on GitHub and publishes it.
5. **After.** `fship` writes the release's notes (from a chat's `formai_release_notes_v*.zip`, as `FORMAI-RELEASE-NOTES-GUIDE.md` says), feeds the catalogue, merges `releases.json` and makes the download host serve the app.

formcompiler holds the Apple and Windows signing identities and the updater key; none of them is in this repository.
