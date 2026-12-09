<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { siloContinueWatching, type SiloCard } from '../lib/bridge';
import { t } from '../lib/i18n';
import ContinueRow from './ContinueRow.vue';

const props = defineProps<{ server: string }>();
const emit = defineEmits<{ resume: [card: SiloCard]; apps: []; allApps: [from: HTMLElement] }>();
const row = ref<InstanceType<typeof ContinueRow>>();
const cards = ref<SiloCard[]>([]);
let generation = 0;
let timer: ReturnType<typeof setTimeout>;
let disposed = false;

async function refresh(attempt = 0) {
  clearTimeout(timer);
  const version = ++generation;
  if (!props.server || disposed) return;
  const result = await siloContinueWatching(props.server).catch(() => []);
  if (version !== generation || disposed) return;
  cards.value = result ?? [];
  // A newly created Silo window needs time to restore its session before its first read.
  const retry = result === null && attempt < 5;
  timer = setTimeout(() => {
    if (!document.hidden && document.hasFocus()) void refresh(retry ? attempt + 1 : 0);
  }, retry ? 1000 : 60000);
}
function onFocus() { void refresh(); }
watch(() => props.server, () => { cards.value = []; void refresh(); });
onMounted(() => { window.addEventListener('focus', onFocus); void refresh(); });
onUnmounted(() => { disposed = true; clearTimeout(timer); window.removeEventListener('focus', onFocus); });
defineExpose({ enter: (from?: Element | null) => row.value?.enter(from), navigate: (action: string) => row.value?.navigate(action), refresh });
function episodeLabel(card: SiloCard) {
  if (card.season === null || card.episode === null) return card.title;
  return t('S{0}E{1} · {2}', [String(card.season).padStart(2, '0'), String(card.episode).padStart(2, '0'), card.title]);
}
function cardLabel(card: SiloCard) {
  const title = [card.series, episodeLabel(card)].filter(Boolean).join(' · ');
  return card.percent > 0 ? t('Resume {0} · {1}%', [title, card.percent]) : t('Open {0}', [title]);
}
const items = computed(() => cards.value.map(card => ({
  id: card.id, title: card.series || card.title, detail: card.series ? episodeLabel(card) : '',
  image: card.image || '/art/silo-card.webp', percent: card.percent, label: cardLabel(card),
})));
function resume(id: string) {
  const card = cards.value.find(item => item.id === id);
  if (card) emit('resume', card);
}
</script>

<template>
  <ContinueRow ref="row" service="silo" :heading="t('Continue watching on Silo')" :cards="items"
    @resume="resume" @apps="emit('apps')" @all-apps="emit('allApps', $event)" />
</template>
