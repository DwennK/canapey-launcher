<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { appLogoCandidates } from '../lib/app-identity';
import { imageUrl } from '../lib/bridge';
import type { AppEntry } from '../lib/types';

const props = defineProps<{ app: AppEntry }>();
const sources = computed(() => appLogoCandidates(props.app.name, props.app.target, imageUrl(props.app.icon)));
const failed = ref(new Set<string>());
watch(sources, () => failed.value.clear());
const image = computed(() => sources.value.find(src => !failed.value.has(src)));
const initials = computed(() => {
  const words = props.app.name.trim().split(/\s+/u, 2);
  return words.map(word => Array.from(word)[0]).join('').toLocaleUpperCase();
});

function skipImage(event: Event) {
  const src = (event.currentTarget as HTMLImageElement).getAttribute('src');
  if (src) failed.value.add(src);
}
</script>

<template>
  <span class="settings-app-icon" aria-hidden="true">
    <img v-if="image" :key="image" :src="image" alt="" @error="skipImage" />
    <template v-else>{{ initials }}</template>
  </span>
</template>

<style scoped>
.settings-app-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: calc(50px * var(--ui-scale));
  height: calc(50px * var(--ui-scale));
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  border-radius: 11px;
  background: #30353d;
  color: #e1e6ed;
  font-size: calc(19px * var(--ui-scale));
  font-weight: 600;
}
.settings-app-icon img { width: 74%; height: 74%; object-fit: contain; }
.settings-app-icon img:is([src="/brands/steam.svg"], [src="/brands/spotify.png"]) { object-fit: cover; object-position: left; }
</style>
