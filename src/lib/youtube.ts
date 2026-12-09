import { t } from './i18n';
import { targetKey, type AppEntry, type Config } from './types';

export const isVacuumTube = (app: AppEntry) => app.target.kind === 'executable' && /(?:^|[\\/])vacuumtube\.exe$/i.test(app.target.value);
export function registerYouTube(config: Config, detected: AppEntry): { config: Config; app: AppEntry } {
  if (!isVacuumTube(detected)) throw new Error(t('Unexpected detected app.'));
  const existing = config.apps.find(isVacuumTube) ?? config.apps.find(app => targetKey(app.target) === targetKey(detected.target));
  if (!existing && config.apps.length >= 250) throw new Error(t('The library is full. Remove a card and try again.'));
  const app: AppEntry = {
    ...detected, ...existing, name: existing?.name === 'VacuumTube' ? 'YouTube' : existing?.name ?? 'YouTube',
    id: existing?.id ?? (config.apps.some(app => app.id === detected.id) ? crypto.randomUUID() : detected.id),
    target: { ...detected.target, args: [...new Set([...(existing?.target.args ?? detected.target.args), '--fullscreen'])] },
    theme: existing?.theme === 'home' ? 'youtube' : existing?.theme ?? 'youtube',
    icon: null, source: t('Windows app'),
  };
  const apps = existing ? config.apps.map(value => value.id === existing.id ? app : value) : [...config.apps, app];
  return {config: {...config, apps, selectedId: app.id}, app};
}

export interface YouTubeHistoryCard {
  id: string;
  title: string;
  percent: number;
}

export function youtubeCards(value: unknown): YouTubeHistoryCard[] {
  if (!Array.isArray(value)) return [];
  const cards = new Map<string, YouTubeHistoryCard>();
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || !/^[\w-]{11}$/.test(item.id) ||
        typeof item.title !== 'string' || !item.title.trim() || !Number.isFinite(item.percent) ||
        item.percent <= 0 || item.percent >= 100 || cards.has(item.id)) continue;
    cards.set(item.id, { id: item.id, title: item.title.trim().slice(0, 300), percent: item.percent });
    if (cards.size === 5) break;
  }
  return [...cards.values()];
}
