<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { closestInRow, focusElement } from '../lib/navigation';

export interface ContinueCard {
  id: string;
  title: string;
  detail?: string;
  label: string;
  image: string;
  percent: number;
}
const props = defineProps<{ service: string; heading: string; cards: ContinueCard[] }>();
const emit = defineEmits<{ resume: [id: string]; apps: []; allApps: [from: HTMLElement] }>();
const row = ref<HTMLElement>();
const buttons = () => Array.from(row.value?.querySelectorAll<HTMLButtonElement>('button') ?? []);
function enter(from?: Element | null) {
  const targets = buttons();
  if (!targets.length) return false;
  focusElement(closestInRow(targets, from));
  return true;
}
function navigate(action: string) {
  const targets = buttons();
  const index = targets.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return false;
  if (action === 'up') emit('apps');
  else if (action === 'down') emit('allApps', targets[index]!);
  else if (action === 'left' || action === 'right') focusElement(targets[index + (action === 'left' ? -1 : 1)]);
  else return false;
  return true;
}
watch(() => props.cards, async () => {
  const focused = document.activeElement as HTMLButtonElement;
  const index = buttons().indexOf(focused);
  if (index < 0) return;
  await nextTick();
  if (!focused.isConnected && document.activeElement === document.body) {
    if (props.cards.length) focusElement(buttons()[Math.min(index, props.cards.length - 1)]);
    else emit('apps');
  }
});
defineExpose({ enter, navigate });
</script>

<template>
  <section v-if="cards.length" ref="row" class="silo-row" :aria-labelledby="service + '-continue-heading'">
    <h2 :id="service + '-continue-heading'" class="library-heading section-label">{{ heading }}</h2>
    <div class="cards carousel">
      <button v-for="card in cards" :key="card.id" class="app-card silo-episode"
        :data-focus-key="service + ':' + card.id" :aria-label="card.label" @click="emit('resume', card.id)">
        <span class="card-visual">
          <img class="card-image" :src="card.image" alt="" draggable="false" referrerpolicy="no-referrer" />
          <span v-if="card.percent > 0" class="silo-progress" aria-hidden="true"><i :style="{ width: card.percent + '%' }" /></span>
        </span>
        <span class="card-caption"><span>{{ card.title }}</span></span>
        <small v-if="card.detail" class="silo-episode-detail">{{ card.detail }}</small>
      </button>
    </div>
  </section>
</template>
