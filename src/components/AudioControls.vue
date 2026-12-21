<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { t } from '../lib/i18n';
import { focusElement } from '../lib/navigation';
import type { AudioState } from '../lib/types';
import Icon from './Icon.vue';

const props = defineProps<{
  state: AudioState | null;
  volume: number;
  busy: boolean;
  switching: boolean;
  error: string;
  native: boolean;
  collapsible?: boolean;
}>();
const emit = defineEmits<{
  volume: [value: number];
  mute: [];
  output: [id: string];
  refresh: [];
}>();
const output = computed(() => props.state?.outputs.find(item => item.id === props.state?.defaultId));
const unavailable = computed(() => props.state?.volume == null || props.switching);
const expanded = ref(false);
const trigger = ref<HTMLButtonElement>();
const choices = ref<HTMLElement>();

function collapse() {
  if (!expanded.value) return false;
  expanded.value = false;
  focusElement(trigger.value);
  return true;
}
async function toggleOutputs() {
  if (collapse()) return;
  expanded.value = true;
  await nextTick();
  focusElement(choices.value?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    ?? choices.value?.querySelector<HTMLButtonElement>('button') ?? undefined);
}
function select(id: string) {
  if (props.busy) return;
  if (id !== output.value?.id) emit('output', id);
  collapse();
}
defineExpose({ collapse });
</script>

<template>
  <div class="audio-controls" :aria-busy="busy">
    <p v-if="!native" class="note">{{ t('Audio controls are available in Canapey on Windows.') }}</p>
    <template v-else>
      <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
      <p v-if="!state && busy" class="note" role="status">{{ t('Finding audio outputs…') }}</p>
      <div class="audio-volume">
        <div class="volume-heading">
          <label for="quick-volume">{{ t('Master volume') }}</label>
          <output for="quick-volume">{{ state?.volume == null ? '—' : volume + '%' }}</output>
        </div>
        <div class="volume-controls">
          <button class="audio-mute" :aria-label="t('Mute')" :aria-pressed="state?.muted ?? false"
            :title="t(state?.muted ? 'Sound is muted' : 'Mute sound')" :aria-disabled="unavailable"
            @click="!unavailable && emit('mute')">
            <Icon :name="state?.muted ? 'muted' : 'volume'" :size="26" />
          </button>
          <input id="quick-volume" data-audio-volume type="range" min="0" max="100" step="1"
            :value="volume" :disabled="unavailable" :style="{ '--volume': volume + '%' }"
            :aria-valuetext="volume + '%' + (state?.muted ? t(', muted') : '')"
            @input="emit('volume', Number(($event.target as HTMLInputElement).value))" />
        </div>
      </div>
      <div class="audio-outputs">
        <button v-if="collapsible" ref="trigger" class="outputs-toggle" :aria-expanded="expanded"
          :aria-controls="expanded ? 'audio-choices' : undefined" @click="toggleOutputs">
          <Icon name="output" :size="27" />
          <span><small>{{ t('Audio output') }}</small>{{ output?.name ?? t('Choose an output') }}</span>
          <Icon :name="expanded ? 'up' : 'down'" :size="19" />
        </button>
        <h3 v-else>{{ t('Audio output') }}</h3>
        <p v-if="state && !state.outputs.length" class="note">{{ t('No output connected. Turn on your TV or connect your headphones.') }}</p>
        <p v-else-if="state && !state.defaultId" class="note">{{ t('Choose an output to enable sound.') }}</p>
        <div v-if="!collapsible || expanded" id="audio-choices" ref="choices" class="audio-output-list"
          role="group" :aria-label="t('Audio output')">
          <p class="audio-caption">{{ t('Your PC’s default output.') }}</p>
          <button v-for="item in state?.outputs" :key="item.id" :data-focus-key="'audio:' + item.id"
            :aria-pressed="item.id === state?.defaultId" :aria-disabled="busy" @click="select(item.id)">
            <Icon name="volume" :size="21" /><span>{{ item.name }}</span>
            <Icon v-if="item.id === state?.defaultId" name="check" :size="22" />
          </button>
          <button class="audio-refresh" :aria-disabled="busy" @click="!busy && emit('refresh')">
            <Icon name="refresh" :size="18" />{{ t('Refresh outputs') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
