import { computed, onMounted, onUnmounted, ref } from 'vue';
import { youtubeCards, type YouTubeHistoryCard } from './youtube';

export type YouTubeHistoryRead =
  | { state: 'ready'; cards: YouTubeHistoryCard[] }
  | { state: 'signed-out' | 'consent-required' | 'unavailable' | 'busy' };

const cacheKey = 'canapey-youtube-history-v1';
const enabledKey = 'canapey-youtube-history-enabled';
const refreshInterval = 5 * 60_000;

export function useYouTubeHistory(read: () => Promise<YouTubeHistoryRead>) {
  const enabled = ref(localStorage.getItem(enabledKey) === 'true');
  const history = ref<YouTubeHistoryCard[]>([]);
  const updated = ref(0);
  const state = ref<YouTubeHistoryRead['state'] | 'idle' | 'loading'>('idle');
  if (enabled.value) {
    try {
      const cache = JSON.parse(localStorage.getItem(cacheKey) ?? 'null');
      if (cache && Number.isSafeInteger(cache.updated) && cache.updated > 0 && cache.updated <= Date.now()) {
        history.value = youtubeCards(cache.cards);
        updated.value = cache.updated;
      }
    } catch { /* Refresh an unreadable cache. */ }
  }
  let generation = 0;
  let running = false;
  let lastAttempt = 0;
  let timer: ReturnType<typeof setInterval>;
  let retry: ReturnType<typeof setTimeout>;
  async function refresh(force = false) {
    if (!enabled.value || running || document.hidden || (!force && Date.now() - lastAttempt < (state.value === 'busy' ? 3000 : refreshInterval))) return;
    const current = generation;
    running = true;
    lastAttempt = Date.now();
    state.value = 'loading';
    try {
      const result = await read();
      if (current !== generation) return;
      state.value = result.state;
      if (result.state === 'ready') {
        history.value = youtubeCards(result.cards);
        updated.value = Date.now();
        localStorage.setItem(cacheKey, JSON.stringify({ updated: updated.value, cards: history.value }));
      } else if (result.state === 'busy') {
        clearTimeout(retry);
        retry = setTimeout(onFocus, 3500);
      } else if (result.state === 'signed-out' || result.state === 'consent-required') {
        clear();
      }
    } catch {
      if (current === generation) state.value = 'unavailable';
    } finally {
      running = false;
      if (current !== generation && enabled.value) void refresh(true);
    }
  }
  function clear() {
    history.value = [];
    updated.value = 0;
    localStorage.removeItem(cacheKey);
  }
  function enable(value: boolean) {
    generation++;
    enabled.value = value;
    localStorage.setItem(enabledKey, String(value));
    clear();
    state.value = 'idle';
    lastAttempt = 0;
    if (value) void refresh(true);
  }
  function onFocus() { if (!document.hidden) void refresh(); }
  onMounted(() => {
    onFocus();
    timer = setInterval(onFocus, refreshInterval);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
  });
  onUnmounted(() => {
    generation++;
    enabled.value = false;
    clearInterval(timer);
    clearTimeout(retry);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onFocus);
  });
  return { enabled, history, updated, state, loading: computed(() => state.value === 'loading'), enable, refresh };
}
