import { ICONS as DECK } from './deck-icons';

const s = (body: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS: Record<string, string> = {
  menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  search: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
  command: s('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 10l2.5 2-2.5 2M12 14h4.5"/>'),
  undo: s('<path d="M9 5L4 10l5 5"/><path d="M4 10h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: s('<path d="M15 5l5 5-5 5"/><path d="M20 10H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  add: s('<path d="M12 5v14M5 12h14"/>'),
  delete: s('<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5"/>'),
  clear: s('<path d="M4.4 14.6l9.9-9.9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12.4 18.6 7 20l-2.6-2.6a2 2 0 0 1 0-2.8z"/><path d="M7 20h13"/><path d="M9.2 9.8l6 6"/>'),
  close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
  minimize: s('<path d="M6 12.5h12"/>'),
  winMax: s('<rect x="6" y="6" width="12" height="12" rx="1"/>'),
  restore: s('<rect x="5" y="8.5" width="10.5" height="10.5" rx="1"/><path d="M8.5 8.5V5h10.5v10.5h-3.5"/>'),
  note: s('<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8.5h5"/><path d="M9 12.5h7M9 16h5"/>'),
  sun: s('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
  moon: s('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  terminal: s('<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5"/>'),
  info: s('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.01"/>'),
  shown: s('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  hidden: s('<path d="M4 4l16 16"/><path d="M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.4 7.4A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 4.3-1"/><path d="M10 10.2a3 3 0 0 0 4 4"/>'),
  character: s('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  home: s('<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/>'),
  recent: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  trash: s('<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>'),
  agent: s('<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3.5V7M9 12.5v1.5M15 12.5v1.5"/>'),
  settings: s('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  folder: s('<path d="M3.5 6.5h6l2 2.5h9v9.5h-17z"/>'),
  export: s('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 13v6.5h14V13"/>'),
  film: s('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/>'),
  image: s('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17.5l5-4.5 3.5 3 3-2.5 4.5 4"/>'),
  mesh: s('<path d="M4 19.5L12 4.5l8 15z"/><path d="M8 12h8M12 19.5L8 12M12 19.5l4-7.5"/>'),
  globe: s('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>'),
  file: s('<path d="M6.5 3.5h7.5l4 4v13h-11.5z"/><path d="M14 3.5V8h4"/>'),
  offline: s('<path d="M4 4l16 16"/><path d="M7.5 18.5H17a3.5 3.5 0 0 0 1.3-6.75M15.6 7.4A5.5 5.5 0 0 0 7 9.5 4.5 4.5 0 0 0 5.2 17.6"/>'),
  layers: s('<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/>'),
  pin: s('<path d="M9 3.5h6l-1 5 3.5 3.5h-11L10 8.5z"/><path d="M12 12v8.5"/>'),
  chevronLeft: s('<path d="M14.5 6l-6 6 6 6"/>'),
  chevronRight: s('<path d="M9.5 6l6 6-6 6"/>'),
  chevronDown: s('<path d="M6 9.5l6 6 6-6"/>'),
  check: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  grip: s('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>'),
  voice: s('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'),
  more: s('<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>'),
  zoomIn: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5M10.5 8v5"/>'),
  zoomOut: s('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5"/>'),
  fit: s('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  eye: s('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>'),
  blink: s('<path d="M3 11c2.5 3 5.5 4.5 9 4.5s6.5-1.5 9-4.5"/><path d="M6.5 14.5L5 17M12 15.5V18M17.5 14.5L19 17"/>'),
  wind: s('<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 15h15a3 3 0 1 1-3 3"/><path d="M3 12h7"/>'),
  target: s('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  pose: s('<circle cx="12" cy="5" r="2.2"/><path d="M12 7.5v6M12 13.5l-3.5 7M12 13.5l3.5 7M6 9.5l6 1.5 6-1.5"/>'),
  smile: s('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>'),
  reset: s('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>'),
  play: s('<path d="M8 5.5v13l10.5-6.5z"/>'),
  pause: s('<path d="M8.5 5.5v13M15.5 5.5v13"/>'),
  stop: s('<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>'),
  record: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="6"/></svg>',
  loop: s('<path d="M17 3.5l3 3-3 3"/><path d="M4 11.5v-1a4 4 0 0 1 4-4h12"/><path d="M7 20.5l-3-3 3-3"/><path d="M20 12.5v1a4 4 0 0 1-4 4H4"/>'),
  key: s('<path d="M12 4l7 8-7 8-7-8z"/>'),
  curve: s('<path d="M4 19.5c7 0 9-15 16-15"/><circle cx="4" cy="19.5" r="1.2"/><circle cx="20" cy="4.5" r="1.2"/>'),
  magnet: s('<path d="M6 4v8a6 6 0 0 0 12 0V4"/><path d="M6 8h3M15 8h3M9 4v8a3 3 0 0 0 6 0V4"/>'),
  lock: s('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  unlock: s('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2"/>'),
  copy: s('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M5.5 15.5h-1V4.5h11v1"/>'),
  edit: s('<path d="M14.5 5.5l4 4L8 20H4v-4z"/>'),
  hand: s('<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5a1.5 1.5 0 0 1 3 0v6M14 10.5V6.5a1.5 1.5 0 0 1 3 0v6.5c0 4-2.5 7-6 7-2.5 0-4-1.2-5.5-3.5L4 13.5a1.5 1.5 0 0 1 2.5-1.6L8 13.5"/>'),
};

/** FormAvatar's names onto FormDeck's glyphs, so every shared control draws the family's icon; the character's own
 *  glyphs (character, pose, blink, mesh and the rest) have no FormDeck counterpart and stay as drawn here. */
const FROM_DECK: Record<string, string> = {
  menu: 'menu', search: 'search', command: 'commandPalette', undo: 'undo', redo: 'redo', add: 'add', delete: 'delete', clear: 'eraser',
  close: 'close', note: 'notes', sun: 'sun', moon: 'moon', terminal: 'terminal', info: 'info', shown: 'eye', hidden: 'eyeOff',
  recent: 'history', trash: 'delete', agent: 'agentDock', settings: 'prefsGear', folder: 'folder', export: 'upload', film: 'film',
  image: 'image', file: 'newFile', offline: 'cloudOff', layers: 'layers', pin: 'pin', chevronLeft: 'chevronLeft', chevronRight: 'chevronRight',
  chevronDown: 'chevronDown', check: 'check', grip: 'grip', voice: 'mic', more: 'dots', zoomIn: 'zoomIn', zoomOut: 'zoomOut', fit: 'fitView',
  eye: 'eye', play: 'play', pause: 'pause', stop: 'stop', record: 'record', loop: 'refresh', lock: 'lock', unlock: 'unlock', copy: 'copy',
  edit: 'pen', reset: 'refresh', globe: 'language', open: 'folderOpen', save: 'save', duplicate: 'duplicate', maximize: 'maximize',
};
for (const [ours, deck] of Object.entries(FROM_DECK)) if (DECK[deck]) ICONS[ours] = DECK[deck];
for (const [name, svg] of Object.entries(DECK)) if (!(name in ICONS)) ICONS[name] = svg;

export function icon(name: string): string {
  const svg = ICONS[name] ?? ICONS.info;
  return `<span class="ui-icon" aria-hidden="true">${svg}</span>`;
}
