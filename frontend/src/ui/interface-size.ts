import { commands } from './commands';
import { noticeError } from './notice';
import { syncScale, zoomIn, zoomOut, zoomReset } from './ui-scale';

const quietly = (step: () => Promise<number>): void => { step().catch(noticeError); };

commands.add(
  { id: 'view.ui_zoom_in', title: 'Interface Zoom In', summary: 'Make the whole interface larger by 10%, up to 200%. Preferences, Appearance has the sizes. The Stage keeps its own zoom.', icon: 'zoomIn', group: 'View', run: () => quietly(zoomIn) },
  { id: 'view.ui_zoom_out', title: 'Interface Zoom Out', summary: 'Make the whole interface smaller by 10%, down to 50%. Preferences, Appearance has the sizes.', icon: 'zoomOut', group: 'View', run: () => quietly(zoomOut) },
  { id: 'view.ui_actual', title: 'Interface Actual Size', summary: 'Put the interface back to 100%.', icon: 'fit', group: 'View', run: () => quietly(zoomReset) },
);

void syncScale();
