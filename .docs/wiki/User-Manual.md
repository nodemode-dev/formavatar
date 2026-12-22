# User Manual

This manual is for the person making a character move and speak with FormAvatar. It uses the labels as the app shows them. Developer pages start at [[Architecture]].

FormAvatar takes a character drawn layer by layer (in FormVis, as a layered PSD or as a folder of layers), rigs it, and lets you pose it, animate it in clips, give it a voice with lip sync, and export it. Everything runs on your own computer, with no account. Every change can be undone with Edit > Undo.

## Home

FormAvatar opens on Home: **Recent avatars** (pin one to the top, Remove from Recent, or move it to the **Trash**, which never deletes a file; Restore and Empty Trash are there), **Demo characters** (Lan, Han Chuan and Tang Yue), **Start from FormVis** (Rig a FormVis document), Open project..., Agents and Preferences. The FormAvatar mark in the title bar, or View > Home (Mod+Shift+H), comes back here; Back to the Stage (Alt+Left) returns.

## The window

| Part | What it does |
| --- | --- |
| Title bar | The FormAvatar mark, the menus, undo and redo, and Search Commands (Mod+K). On macOS the menus are in the system menu bar; on Windows and Linux FormAvatar draws its own titlebar |
| Tabs | One per open character, each with its own undo. Next Character (Mod+Alt+Right), Previous Character (Mod+Alt+Left) |
| Tool rail | Pick a part (V), Move the view (H), and the Stage toggles: Eyes follow the pointer (L), Blinking (B), hair and cloth sway (M), Show the hit zones (Z), Show the selected part's mesh (W) |
| Stage | The character, drawn by catchlight's player. Wheel, trackpad pinch, touch, Space or H to pan; Mod+0 Fit on Screen, Mod+1 Zoom to 100% |
| Dock | Panels in four workspaces: **Animate**, **Layers and Mesh**, **Character**, **Voice** (Alt+1 to Alt+4). Panels include Pose, Faces, Timeline, Layers, Mesh, Properties, Looks, Movement, Physics and Voice. They move between columns and fold to icons; Window > Reset the Workspace puts them back |
| Status bar | The engine link, the undo count and the version |

View > Maximize the Stage (Mod+\\) hides the panels; View > Switch Theme (Mod+Shift+T) swaps between FORM-DARK and Light; Preferences offers the other appearances: the family's 26 first, then FormAvatar's own under More looks. The gear at the right of the title bar opens Preferences; Agents in it has **Show agent dock tour again**, since the tour shows only the first time you open the agent dock.

Home's side panel hides and shows with the arrow on its edge. Drag the edge to resize it, or double-click it for the usual width.

## Menus

| Menu | Items |
| --- | --- |
| File | Home, Back to the Stage, Open Project (Mod+O), Open Character (Mod+Shift+O), Rig a Character... (Mod+Shift+N), Import a Take (Mod+Shift+I), Save Project (Mod+S), Save Character (Mod+Alt+S), Export... (Mod+E), Export Again (Mod+Shift+E), Close Character (Mod+Shift+W), Preferences... (Mod+,) |
| Edit | Undo (Mod+Z), Redo (Mod+Shift+Z), Reset Pose, Check Character (Mod+Shift+K) |
| View | Zoom In (Mod+=), Zoom Out (Mod+-), Fit on Screen (Mod+0), Zoom to 100% (Mod+1), the Stage tools and toggles, Maximize the Stage, Switch Theme, Interface Zoom In, Interface Zoom Out, Interface Actual Size |
| Character | Play or Pause the Clip (Space), Back to the Clip's Start (Home), Key the Pose (K), Arm Recording (R), Ease Keys In, Ease Keys Out, Ease Keys In and Out, Ease Keys with Overshoot, Clear Key Ease, New Clip (Mod+Alt+N), Duplicate Clip (Mod+D), Add Arm Movement, Add a Motion (Mod+Shift+M), Apply a Look (Mod+Shift+L), Say a Line (S), Add Standard Visemes, Rig Again from the Source, Open in FormVis |
| Commands | Every engine command, by name |
| Window | Minimise, Maximise or Restore, the four workspaces, Reset the Workspace, Next Character, Previous Character, Agent Dock, New Terminal Tab, Assistant, Search Commands |
| Help | Keyboard Shortcuts (Mod+/), Search Commands, Check the Character, About FormAvatar |

Search Commands (Mod+K) finds any command by name. [[Keyboard-Shortcuts]] lists every key and how to change them.

## Pages of this manual

| Page | Covers |
| --- | --- |
| [[Manual-Characters-and-Rigging]] | Rigging a drawing, parts and layers, meshes, arms, looks, swapping parts, checking a character |
| [[Manual-Posing-and-Animation]] | Pose, Faces, clips, keys, eases, playback, recording, motions, physics |
| [[Manual-Voice]] | Speaking a line, takes, lip sync and Bake |
| [[Manual-Projects-and-Export]] | Projects and character files, and every export |
| [[Manual-Settings]] | Every Preferences section |
| [[Manual-AI-and-Agents]] | The Assistant, providers, the agent dock, outside agents |
| [[Manual-Android]] | FormAvatar on an Android tablet or phone |
| [[Keyboard-Shortcuts]] | Every key |

## Common tasks

**Make a talking character from a FormVis drawing**

1. Home > Rig a FormVis document, or File > Rig a Character... (Mod+Shift+N). Choose the FormVis document; add a Mouth sheet and a Closed eyes drawing if you have them. Press Preview, then Rig.
2. In the Animate workspace, move the Pose sliders; press K to key the pose at the playhead.
3. In the Voice workspace, type a line and press Speak (S). Drag the take onto the clip, then press Bake to key the mouth.
4. File > Export... (Mod+E): choose the destination (FormVFX, FormCut, a video or frames) and export.
5. File > Save Project (Mod+S).

## Related

[[Keyboard-Shortcuts]] · [[Troubleshooting]]
