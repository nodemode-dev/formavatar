import { commands } from './commands';
import { FAMILY_THEMES, MORE_LOOKS, THEMES, applyTheme, clampIntensity, readChoice, saveChoice, type ThemeChoice } from './profiles';

export type Theme = 'dark' | 'light';
export { FAMILY_THEMES, MORE_LOOKS, THEMES };

const listeners = new Set<(theme: Theme) => void>();

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function currentChoice(): ThemeChoice {
  return readChoice();
}

export function onTheme(fn: (theme: Theme) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function choose(change: Partial<ThemeChoice>): void {
  const choice = { ...readChoice(), ...change };
  saveChoice(choice);
  applyTheme(choice);
  const theme = currentTheme();
  for (const fn of listeners) fn(theme);
}

export function setProfile(profile: string): void {
  if (THEMES[profile]) choose({ theme: profile });
}

export function setAccent(accentColor: string): void {
  if (/^#[0-9a-f]{6}$/i.test(accentColor)) choose({ accentColor });
}

export function setIntensity(intensity: number): void {
  choose({ intensity: clampIntensity(intensity) });
}

export function setTheme(theme: Theme): void {
  if (currentTheme() !== theme) setProfile(theme === 'light' ? 'light' : 'form-dark');
}

applyTheme();

commands.add({
  id: 'theme.toggle',
  title: 'Switch Theme',
  summary: 'Switch the window between FORM-DARK and Light. Preferences offers the other appearances. The choice is kept for the next start.',
  icon: 'sun',
  group: 'Window',
  run: () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'),
});
