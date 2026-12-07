---
name: window-views
description: "Changing FormAvatar's window layout: the home and character views, Home's pages and cards, holding the first paint, Preferences, and the menu rules every menu must keep (cap, floor, more-below hint)."
---

# Window views and menus

## Two views

The app root carries `data-view`, `home` or `character` (`frontend/src/ui/views.ts`). Home (`ui/home.ts`) covers the panel and main area of the grid; the character view keeps its place hidden, so its rows survive a trip to Home. The view follows the engine's state: opening a character shows it, closing returns Home. To go Home with a character still open, call `showView('home')`; the brand button and Mod+Shift+H do that. Back is `view.stage` (Alt+Left, in File), enabled on Home while a character is open; Home's Back to the character row, above every page and never removed, does the same and shows the reason when it is disabled.

## The title bar (FormDeck's)

- The brand (`button.ui-brand`, `data-cmd="view.home"`) opens Home and carries `aria-current` there. Then the menu bar, then the title tools.
- The document's name is centred in the bar (`.ui-topbar-title`, painted by `ui/topbar.ts`), as FormDeck and FormVis draw it; it hides under 1100 px.
- On macOS in the desktop app, `ui/native-menu.ts` builds the global menu bar from the same `MENUS` through `@tauri-apps/api/menu` and sets `has-native-menus`, which hides the in-window bar; it rebuilds on catalogue, character and clip changes. Never build a second menu list for it: add to `MENUS`.
- The menu bar is `MENUS` in `ui/menu.ts`: File, Edit, View, Character, Window, Commands, Help. An entry is `w:[id]` for a window command, `e:[name]` for an engine command, `-` for a separator. Add an item there, never a new top button or a separate menu; its keycap and disabled reason come from the command's own registration. One `.ui-menu` popup is moved under the open `.ui-menubar-item`; hover and Left/Right move between menus.
- The title tools are `.ui-topbar-tools`: undo, redo and a separator (put there by `character-view.ts`), the palette, Export (`.ui-topbar-export`, last of the document's tools), the dock, Preferences (`.ui-topbar-prefs`). The theme is in View, not a button.
- Under 900 px the brand shows only its mark, the menu names tighten and Export shows its icon only. Check at 1280, 1024 and 720 px that nothing overlaps.

## The dock and its workspaces

The character view is FormVFX's dock (`ui/panel-dock.ts`, `styles/panel-dock.css`, B19). A panel registers once with `dock.register(id, title, factory)` in its own module's `onCharacterView` hook and is moved between groups, never rebuilt; `shown()` in the factory's result is called when its tab becomes visible, so load there, not at import. `WORKSPACES` lists each workspace's left, right, centre and bottom groups by panel id: Animate, Layers and Mesh, Character, Voice. A new panel is added to the workspaces that need it; a workspace switch keeps each panel's element. The layout is saved under `formavatar.dock`; `workspace.reset` puts one back.

## Choosing files

Never ask for a typed path. `ui/file-dialog.ts` (`pickFile`, `pickFiles`) opens the system dialog in the app (`@tauri-apps/plugin-dialog`, allowed by `dialog:allow-open` and `dialog:allow-save`) and the in-window browser over `/api/fs/*` in a browser. A command's path params are picked before it runs through the `PICKS` map in `ui/run.ts`; a form field gets a Choose button in `ui/param-form.ts`; a file dropped on the window goes through `openDropped` in `ui/open-files.ts`.

## The first paint

`index.html` keeps `#app` invisible until `revealApp()`. `startApp()` reveals once the fonts are in and every promise given to `holdReveal()` has settled, capped at 2.5 seconds. A view whose first data would change its layout (cards arriving, a list growing) calls `holdReveal(store.ready)` in its `onShellMounted` hook, so the person never sees it move. A store's `ready` resolves after its first successful load. Never reveal early to look faster.

## Home

- Pages are switched by `hidden`, never rebuilt. Cards are `.ui-card` containers holding two sibling buttons (`.ui-card-open`, `.ui-card-more`), keyed by path or `sample:[name]` and patched with `patchList`.
- Something that does not exist yet (rigging from FormVis before 0.5.0) is shown with `aria-disabled` and a title saying when it arrives, not hidden.
- The nav's width and hidden state are kept in the window's storage and read before Home is added to the page.

## Menus (FORM-MENU-OVERLAP-FIX 1.2.0)

Every menu keeps three rules, from `ui/menu-fit.ts`:

1. Its top is never above the topbar's bottom edge (`barFloor()`). A dropdown takes its top from it; a menu opened at a point (`PointMenu.openAt`) opens at the pointer, flipped when there is no room, and is then held under it.
2. Its `max-height` is `menuCap(top)` (75% of the window, never past its bottom), set inline before it is measured or shown.
3. Its rows scroll in a `.ui-menu-list` inside a card that does not scroll, with the `MORE_PILL` after it; call `moreHint(panel, list, true)` on opening and `moreHint(panel, list)` on the list's scroll and after rows change.

A new right-click or point menu is a `PointMenu`; never place one with your own clamp to the window's top. Do not raise z-index or move the topbar to dodge a menu. Check at 1280x800, 1000x480 and 800x320 with the CPU slowed 4 times: top at or under the bar, height at most three quarters, the hint present on opening and gone at the last row.

## Preferences

`ui/preferences.ts` shows what the engine reports through `prefs.read` (renderer, data folder, network) and the window's own theme. A setting the engine acts on belongs in `backend/app/prefs/service.py` and its commands; a setting the first paint needs (the theme) stays in the window's storage, read by the boot script in `index.html`.
