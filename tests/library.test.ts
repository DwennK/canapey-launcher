import { describe, expect, it } from 'vitest';
import { categoryFor, defaultLibrary, normalizeLibrary, sortApps } from '../src/lib/library';
import type { AppEntry } from '../src/lib/types';

const app = (id: string, name: string): AppEntry => ({ id, name, target: { kind: 'uri', value: `https://example.com/${id}`, args: [], workingDir: null }, theme: 'home', card: null, background: null, icon: null, source: 'test' });
const apps = [app('music', 'Spotify'), app('game', 'Steam'), app('video', 'Netflix'), app('other', 'Éditeur')];

describe('living-room library', () => {
  it('recovers malformed browser preferences and does not inherit category keys', () => {
    expect(normalizeLibrary(null)).toEqual(defaultLibrary());
    expect(normalizeLibrary({ siloHomePosition: 0 }).siloHomePosition).toBe(0);
    expect(normalizeLibrary({ siloHomePosition: -1 })).toEqual(defaultLibrary());
    expect(normalizeLibrary({ favorites: ['a', 'a', 7], categories: { a: 'bad', b: 'music' }, sort: 'bad' })).toEqual({categories:{b:'music'},sort:'custom'});
    expect(categoryFor(app('constructor', 'Unknown'), defaultLibrary())).toBe('other');
  });
  it('uses the saved ordering without moving entries in storage', () => {
    expect(sortApps(apps, defaultLibrary())).toEqual(apps);
    expect(sortApps(apps, { ...defaultLibrary(), sort: 'name' }).map(app => app.id)).toEqual(['other', 'video', 'music', 'game']);
    expect(sortApps(apps, { ...defaultLibrary(), sort: 'category' }).map(app => app.id)).toEqual(['game', 'music', 'other', 'video']);
    expect(apps.map(app => app.id)).toEqual(['music', 'game', 'video', 'other']);
  });
  it('honors category overrides without using decorative artwork as identity', () => {
    const preferences = defaultLibrary();
    const renamed = { ...apps[3]!, theme: 'steam' as const };
    expect(categoryFor(renamed, preferences)).toBe('other');
    preferences.categories.other = 'games';
    expect(categoryFor(renamed, preferences)).toBe('games');
    expect(categoryFor(apps[3]!, preferences)).toBe('games');
  });
});
