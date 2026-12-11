---
name: family-look
description: "Keeping FormAvatar's window in the Form family's look (FormVis's Studio Dark): tokens, appearances and the theme boot, the rail, groups, controls, menus and dialogs, posing panels without DOM churn, and the audit that proves it."
---

# The Form family's look

FormAvatar looks like FormVis, FormDeck and the other Form apps. The language is FormVis's Studio Dark; read `frontend/HASHOUT_LOG.md` (the 0.6.0 entries) before changing any sheet.

## The rules

- Colour from a token, never a literal. The Studio Dark layer is in `frontend/src/styles/tokens.css`: `--surface-0/1/2`, `--surface-raised`, `--surface-field`, `--group-head`, `--line-0..3`, `--cta-bg/text`, `--glass-*`, and the accent tints `--accent-soft/line/glow/ink/wash`, scaled by `--accent-intensity`. The accent never floods: an active chip is `--accent-soft` with an `--accent-line` border and `--accent-ink` text; the primary button is white (`.ui-btn-primary`).
- Depth from surfaces and hairlines; shadows only for what floats (`--menu-shadow`, `--dialog-shadow`, `--glass-shadow`).
- Every z-index is a `var(--z-*)` band. No scrollbar is drawn (`scrollbars.css` loads last).
- No control is left to the engine's own drawing, which differs between Chromium and the desktop's WebKit: every select is shown as the glass list by `ui/dropdown.ts` (a new select needs nothing; `data-native` opts out), number fields are restyled in `controls.css`, and a `details` takes `.ui-disclosure`, which draws its triangle from `currentColor`.
- A notice is `notice(text, tone)` from `ui/notice.ts`; it shows as a toast over the Stage (`ui/toast.ts`), never in the status bar, which keeps status only. A shortcut shown in a menu is `keyCaps()` from `ui/commands.ts`.
- Panels live in FormVFX's dock (`ui/panel-dock.ts`): a new panel registers itself and is placed in `WORKSPACES`; see `sub-skills/window-views/SUB-SKILL.md`. Its body is `.ui-group-body`, its section heads `.ui-move-head`.
- Icons are FormDeck's (`ui/deck-icons.ts`, verbatim, B19), reached through `icon(name)` in `ui/icons.ts`; a name of ours that FormDeck spells differently goes in `FROM_DECK`. Never draw a new glyph: the owner draws any the set lacks.
- Open characters are document tabs (`ui/doc-tabs.ts`) fed by `state.tabs` on every `character` event; a view that keeps per-character state must reload on `opened`, which a switch also sends.
- Appearances live in `frontend/src/ui/profiles.ts` (the family's set: 26 in the picker, `PICKER`, FORM-DARK the default, plus older ones that still apply for whoever saved them) and the boot in `frontend/index.html` (`script#theme-boot`); keep the two tables the same. Text on a full accent background uses `--accent-contrast` (black or white by contrast); `--accent-ink` is accent-tinted text on a soft accent. Light appearances set `data-theme="light"` on the root; AMOLED sets `data-oled`, answered in `tokens.css` with true black. Change the appearance only through `setProfile`, `setAccent` and `setIntensity` in `themes.ts`.

## The recipes

| Part | Where |
| --- | --- |
| Title bar, brand mark, status bar | `styles/topbar.css`, `styles/status.css` |
| Tool rail (Pick, Pan, Stage toggles) | `ui/tool-rail.ts`, `ui/stage-tools.ts`, `styles/rail.css` |
| Panel groups: black head, tab chips, body; splitter | `styles/groups.css`, `ui/character-view.ts` |
| Buttons, segmented bar, slider (`.ui-range`, set `--fill`), numeric field (`.ui-num`) | `styles/controls.css` |
| Menus (glass), dialogs (blurred scrim, radius 14) | `styles/menu.css`, `styles/dialogs.css` |
| Stage pasteboard, glass tool pill, zones | `styles/character.css`, `ui/stage.ts` |
| Pose, Faces and Motion panels | `ui/pose-panel.ts`, `ui/faces-panel.ts`, `ui/motion-panel.ts`, `styles/pose.css` |
| Layers' bar, locks and drop line | `ui/layer-tools.ts`, `styles/character.css` |
| Timeline (after FormVFX): head, lanes, keys, playhead | `ui/timeline.ts`, `ui/tl-*.ts`, `styles/timeline.css` |
| Voice tab: script field, white Speak, take rows; the mouth chart | `ui/voice-panel.ts`, `ui/mouth-chart.ts`, `styles/pose.css` |
| Voice rows (waveform in accent ink) and the graph editor over the lanes | `ui/tl-audio.ts`, `ui/tl-graph.ts`, `styles/timeline.css` |
| Export dialog: family cards first, format rows, an options well, white primary in the foot | `ui/export-dialog.ts`, `styles/export.css` |
| Export progress chip in the status bar; the Stage's mesh overlay (accent edges, white points) and still button | `ui/export-progress.ts`, `styles/status.css`, `ui/stage.ts`, `styles/character.css` |

## Posing without churn

A slider moves the Stage live (`stage.liveControl`, `stage.liveParam`) and commits once on `change`; rows are keyed with `patchList` and a row being dragged is not repainted. After any committed or undone pose the Stage holds the mapped controls as live values (`holdControls`), because the player's gaze eases every free control to the front.

## Prove it

```bash
python3 [formai-design-lang]/scripts/audit_design_lang.py frontend
```

Zero FAIL. The warnings left are the dock's own tokens (hash-locked kit files) and its shadows. Then the throttled check from `sub-skills/verify/SUB-SKILL.md`: a reload into another appearance under 6x CPU must show no frame in the default colours.
