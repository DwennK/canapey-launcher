import { t, locale } from './i18n';
import type { AppEntry } from './types';

export const categories = { get games() { return t('Games'); }, get video() { return t('Video'); }, get music() { return t('Music'); }, get other() { return t('Other'); } } as const;
export type AppCategory = keyof typeof categories;
export type LibrarySort = 'custom' | 'name' | 'category';
export interface LibraryPreferences {
  categories: Record<string, AppCategory>;
  sort: LibrarySort;
  siloHomePosition?: number;
  rommHomePosition?: number;
}
export const defaultLibrary = (): LibraryPreferences => ({ categories: {}, sort: 'custom' });
export function normalizeLibrary(value: unknown): LibraryPreferences {
  const result = defaultLibrary();
  if (!value || typeof value !== 'object') return result;
  const input = value as Partial<LibraryPreferences>;
  if (input.categories && typeof input.categories === 'object' && !Array.isArray(input.categories)) {
    result.categories = Object.fromEntries(Object.entries(input.categories).filter(([id, category]) => id.length > 0 && id.length <= 100 && Object.hasOwn(categories, category)).slice(0, 250));
  }
  if (typeof input.siloHomePosition === 'number' && Number.isSafeInteger(input.siloHomePosition) && input.siloHomePosition >= 0) result.siloHomePosition = input.siloHomePosition;
  if (typeof input.rommHomePosition === 'number' && Number.isSafeInteger(input.rommHomePosition) && input.rommHomePosition >= 0) result.rommHomePosition = input.rommHomePosition;
  if (input.sort && ['custom', 'name', 'category'].includes(input.sort)) result.sort = input.sort;
  return result;
}

export function categoryFor(app: AppEntry, preferences: LibraryPreferences): AppCategory {
  if (Object.hasOwn(preferences.categories, app.id)) return preferences.categories[app.id]!;
  // Artwork is a personal choice, not the application's identity.
  const identity = `${app.name} ${app.target.value}`.toLowerCase();
  if (/\b(launchbox|big\s?box|steam|xbox|epic games|gog|battle\.net)\b/.test(identity)) return 'games';
  if (/\b(netflix|youtube|plezy|silo|plex|vlc|disney|prime video)\b/.test(identity)) return 'video';
  if (/\b(spotify|deezer|tidal|apple music|qobuz)\b/.test(identity)) return 'music';
  return 'other';
}

export function sortApps(apps: AppEntry[], preferences: LibraryPreferences) {
  const byName = (a: AppEntry, b: AppEntry) => a.name.localeCompare(b.name, locale.value, { numeric: true, sensitivity: 'base' });
  if (preferences.sort === 'name') return [...apps].sort(byName);
  if (preferences.sort === 'category') return [...apps].sort((a, b) =>
    categories[categoryFor(a, preferences)].localeCompare(categories[categoryFor(b, preferences)], locale.value) || byName(a, b));
  return apps;
}
