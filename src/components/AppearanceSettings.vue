<script setup lang="ts">
import { computed } from 'vue';
import { t, languageOptions, setLocale } from '../lib/i18n';
import { generalAmbiances } from '../lib/ambiance';
import { selectorColors, type SelectorColor } from '../lib/selector-colors';
import type { Monitor, Settings } from '../lib/types';
import Icon from './Icon.vue';

const props = defineProps<{
  page: 'display' | 'ambience';
  settings: Settings;
  monitors: Monitor[];
  reducedMotion: boolean;
}>();
const emit = defineEmits<{
  save: [];
  room: [id: Settings['generalAmbiance']];
  color: [color: SelectorColor];
  choose: [element: HTMLSelectElement];
}>();
const preferred = computed(() => props.monitors.find(m => m.id === props.settings.monitor));
const missing = computed(() => props.settings.monitor && !preferred.value);
function select(event: MouseEvent) {
  if (event.button === 0 && event.target instanceof HTMLSelectElement) {
    event.preventDefault();
    emit('choose', event.target);
  }
}
function changeLanguage() {
  if (props.settings.locale) setLocale(props.settings.locale);
  emit('save');
}
</script>

<template>
  <template v-if="page === 'display'">
    <label class="display-preview">
      <span class="monitor-art" aria-hidden="true">
        <img :src="'/art/' + settings.generalAmbiance + '.webp'" alt="" />
      </span>
      <span class="display-caption">
        <span>{{ t('Preferred display') }}</span>
        <strong>{{ preferred?.name ?? t('Primary display') }}</strong>
        <small>{{ missing ? t('Saved display unavailable') : t('Uses the primary display when the TV is unavailable.') }}</small>
        <span class="display-change">{{ t('Change') }}<Icon name="down" :size="17" /></span>
      </span>
      <select v-model="settings.monitor" :aria-label="t('Preferred display')" @mousedown="select" @change="emit('save')">
        <option :value="null">{{ t('Primary display') }}</option>
        <option v-if="missing" :value="settings.monitor">{{ t('Saved display unavailable') }}</option>
        <option v-for="m in monitors" :key="m.id" :value="m.id">{{ m.name }}</option>
      </select>
    </label>
    <div class="preference-list">
      <label class="setting-row">
        <Icon name="grid" /><span>{{ t('Interface size') }}</span>
        <input v-model.number="settings.scale" :aria-label="t('Interface size')" type="range"
          min="0.8" max="1.4" step="0.1" :style="{ '--fill': (settings.scale - 0.8) / 0.6 * 100 + '%' }" @change="emit('save')" />
        <output>{{ Math.round(settings.scale * 100) }}%</output>
      </label>
      <label class="setting-row">
        <Icon name="globe" /><span>{{ t('Language') }}</span>
        <select v-model="settings.locale" :aria-label="t('Language')" @mousedown="select" @change="changeLanguage">
          <option v-for="language in languageOptions" :key="language.value" :value="language.value">{{ language.label }}</option>
        </select>
      </label>
    </div>
  </template>
  <template v-else>
    <section class="room-section">
      <h4 id="ambience-title">{{ t('General ambiences') }}</h4>
      <div class="ambiance-gallery" role="group" aria-labelledby="ambience-title">
        <button v-for="room in generalAmbiances" :key="room.id" class="ambiance-choice"
          :aria-label="room.name" :title="room.description"
          :aria-pressed="settings.generalAmbiance === room.id" @click="emit('room', room.id)">
          <img :src="'/art/' + room.id + '-card.webp'" alt="" />
          <span>{{ room.name }}<small v-if="settings.generalAmbiance === room.id">{{ room.description }}</small></span>
          <Icon v-if="settings.generalAmbiance === room.id" name="check" :size="25" />
        </button>
      </div>
      <p class="ambiance-choice-hint">{{ t('Choose an ambience to use everywhere, or enable per-app backgrounds below.') }}</p>
    </section>
    <section class="selector-palette">
      <h4 id="selector-color-title">{{ t('Selector color') }}<span>{{ t(selectorColors[settings.selectorColor].label) }}</span></h4>
      <div class="selector-presets" role="group" aria-labelledby="selector-color-title">
        <button v-for="(preset, id) in selectorColors" :key="id" :aria-label="t(preset.label)" :title="t(preset.label)"
          :aria-pressed="settings.selectorColor === id" @click="emit('color', id)">
          <span class="selector-swatch" :style="{ '--swatch': preset.color }">
            <Icon v-if="settings.selectorColor === id" name="check" :size="21" />
          </span>
        </button>
      </div>
    </section>
    <div class="preference-list">
      <label class="setting-row">
        <Icon name="images" />
        <span>{{ t('Per-app background') }}<small>{{ t('Each app has its own atmosphere. Home keeps your general ambience.') }}</small></span>
        <input v-model="settings.dynamicBackground" type="checkbox" role="switch" @change="emit('save')" />
      </label>
      <label class="setting-row">
        <Icon name="ambiance" /><span>{{ t('Background brightness') }}</span>
        <input v-model.number="settings.backgroundBrightness" :aria-label="t('Background brightness')" type="range"
          min="0.3" max="1" step="0.05" :style="{ '--fill': (settings.backgroundBrightness - 0.3) / 0.7 * 100 + '%' }" @change="emit('save')" />
        <output>{{ Math.round(settings.backgroundBrightness * 100) }}%</output>
      </label>
      <label class="setting-row">
        <Icon name="adjust" /><span>{{ t('Background blur') }}</span>
        <input v-model.number="settings.backgroundBlur" :aria-label="t('Background blur')" type="range"
          min="0" max="12" step="1" :style="{ '--fill': settings.backgroundBlur / 12 * 100 + '%' }" @change="emit('save')" />
        <output>{{ settings.backgroundBlur ? settings.backgroundBlur + ' px' : t('None') }}</output>
      </label>
      <label class="setting-row">
        <Icon name="play" />
        <span>{{ t('Animations') }}<small>{{ reducedMotion ? t('Reduced according to your system preferences.') : t('Transitions between cards and backgrounds.') }}</small></span>
        <input v-model="settings.motion" type="checkbox" role="switch" @change="emit('save')" />
      </label>
    </div>
  </template>
</template>
