<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { t } from '../lib/i18n';
import { focusDirection, focusElement, focusableItems } from '../lib/navigation';
import { selectorColors, type SelectorColor } from '../lib/selector-colors';
import { createAudioControls } from '../lib/audio';
import { audioState, changeAudio } from '../lib/bridge';
import type { Action } from '../lib/types';
import AudioControls from './AudioControls.vue';
import OnScreenKeyboard from './OnScreenKeyboard.vue';
import Icon from './Icon.vue';

interface View {
  title: string | null;
  windows: string[];
  keyboard: boolean;
  canType: boolean;
  editable: boolean;
  resizable: boolean;
  dialog: boolean;
  external: boolean;
  restart: boolean;
  accent: SelectorColor;
  motion: boolean;
  scale: number;
}
type Screen = 'menu' | 'keyboard' | 'windows' | 'audio' | 'layout' | 'close' | 'restart';
const view = ref<View>();
const screen = ref<Screen>('menu');
const root = ref<HTMLElement>();
const board = ref<InstanceType<typeof OnScreenKeyboard>>();
const error = ref('');
const busy = ref(false);
const audio = createAudioControls({ audioState, changeAudio });
const stops: UnlistenFn[] = [];
let timer: ReturnType<typeof setInterval>;
let last = '';

async function run(action: string, index?: number, text?: string) {
  if (busy.value) return;
  busy.value = true;
  try {
    await invoke('assist_action', { action, index, text });
  } catch (e) {
    error.value = String(e);
    busy.value = false;
    await show('menu');
  }
}
async function show(page: Screen) {
  if (screen.value === 'menu') last = (document.activeElement as HTMLElement)?.dataset.item ?? '';
  screen.value = page;
  if (page === 'audio') await audio.refresh(true);
  await nextTick();
  if (!root.value || page === 'keyboard' || page !== screen.value) return;
  const items = focusableItems(root.value);
  const initial = page === 'audio' ? items.find(el => el.hasAttribute('data-audio-volume'))
    : page === 'menu' && last ? items.find(el => el.dataset.item === last) : undefined;
  focusElement(initial ?? items[0]);
}
function back() {
  if (screen.value === 'menu' || (screen.value === 'keyboard' && view.value?.keyboard)) void run('resume');
  else void show('menu');
}
function handle(action: Action) {
  if (busy.value || !root.value) return;
  if (action === 'back') return back();
  if (screen.value === 'keyboard') return board.value?.handle(action);
  const el = document.activeElement;
  if (action === 'accept' || action === 'accept-down') {
    if (el instanceof HTMLInputElement && el.type === 'range' && screen.value === 'audio') audio.toggleMute();
    else if (el instanceof HTMLButtonElement && root.value.contains(el)) el.click();
  } else if (['up', 'down', 'left', 'right'].includes(action)) {
    if (el instanceof HTMLInputElement && el.type === 'range' && ['left', 'right'].includes(action)) {
      audio.setVolume(audio.volume.value + (action === 'left' ? -2 : 2));
    } else focusDirection(root.value, action);
  }
}
function key(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing) return;
  const map: Record<string, Action> = {
    ArrowDown: 'down', ArrowUp: 'up', ArrowLeft: 'left', ArrowRight: 'right',
    Escape: 'back', Backspace: 'back', Enter: 'accept',
  };
  const action = map[event.key];
  if (!action) return;
  event.preventDefault();
  if (!event.repeat || event.key.startsWith('Arrow')) handle(action);
}
async function load() {
  const snapshot = await invoke<View | null>('assist_view');
  if (!snapshot || view.value) return;
  view.value = snapshot;
  document.documentElement.style.setProperty('--accent', selectorColors[snapshot.accent].color);
  await show(snapshot.keyboard ? 'keyboard' : 'menu');
}
onMounted(async () => {
  document.documentElement.dataset.inputMode = 'directional';
  window.addEventListener('keydown', key);
  try {
    stops.push(await listen<Action>('input', e => handle(e.payload), { target:'assist' }));
    stops.push(await listen('assist-ready', load));
    await load();
    timer = setInterval(() => { if (screen.value === 'audio') void audio.refresh(); }, 2000);
  } catch (e) { error.value = String(e); }
});
onUnmounted(() => {
  stops.forEach(stop => stop());
  clearInterval(timer);
  window.removeEventListener('keydown', key);
});
</script>

<template>
  <div ref="root" class="assist" :class="{ still: !view?.motion }" :style="{ '--assist-scale': view?.scale }" @click.self="back">
    <OnScreenKeyboard v-if="screen === 'keyboard' && view" ref="board" private-entry
      :label="view.title || t('Active window')" value="" :start="0" :end="0" :max-length="1024" :multiline="false"
      @cancel="back" @done="value => run('type', undefined, value)" />
    <section v-else-if="view || error" role="dialog" aria-modal="true" :aria-label="t('Canapey Assist')" class="panel assist-panel">
      <header><img src="/brand/canapey-mark.svg" width="28" alt="" />{{ t('Canapey Assist') }}</header>
      <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
      <template v-if="view">
        <h1>{{ screen === 'windows' ? t('Switch window') : screen === 'audio' ? t('Audio') :
          screen === 'layout' ? t('Window controls') : view.title || t('Windows') }}</h1>
        <div :key="screen" class="assist-actions">
          <template v-if="screen === 'menu'">
            <p v-if="view.dialog || view.editable" class="context">{{ view.editable ? t('Text field selected') : t('Dialog open') }}</p>
            <button v-if="view.title !== null" @click="run('resume')"><Icon name="play"/>{{ t('Resume') }}</button>
            <button v-if="view.canType" data-item="keyboard" @click="show('keyboard')"><Icon name="keyboard"/>{{ t('Keyboard') }}<Icon name="right"/></button>
            <button v-if="view.windows.length" data-item="windows" @click="show('windows')"><Icon name="grid"/>{{ t('Switch window') }}<Icon name="right"/></button>
            <button v-if="view.title !== null" data-item="layout" @click="show('layout')"><Icon name="monitor"/>{{ t('Window controls') }}<Icon name="right"/></button>
            <button data-item="audio" @click="show('audio')"><Icon name="volume"/>{{ t('Audio output') }}<Icon name="right"/></button>
            <hr>
            <button v-if="view.restart" data-item="restart" @click="show('restart')"><Icon name="restart"/>{{ t('Restart app') }}</button>
            <button v-if="view.external" data-item="close" @click="show('close')"><Icon name="close"/>{{ t('Close window') }}</button>
            <button @click="run('home')"><Icon name="home"/>{{ t('Return Home') }}</button>
          </template>
          <template v-else-if="screen === 'layout'">
            <button v-if="view.resizable" @click="run('maximize')">{{ t('Maximize') }}</button>
            <button v-if="view.resizable" @click="run('move')">{{ t('Move to Canapey display') }}</button>
            <button v-if="view.external && !view.dialog" @click="run('altEnter')">{{ t('Toggle fullscreen') }}<small>Alt + Enter</small></button>
            <button v-if="view.external && !view.dialog" @click="run('f11')">{{ t('Toggle fullscreen') }}<small>F11</small></button>
            <button @click="run('next')">{{ t('Next field') }}<small>Tab</small></button>
            <button @click="run('previous')">{{ t('Previous field') }}<small>Shift + Tab</small></button>
            <button v-if="view.editable" @click="run('erase')">{{ t('Delete previous character') }}</button>
          </template>
          <template v-else-if="screen === 'windows'">
            <button v-for="(name,i) in view.windows" :key="i" @click="run('switch',i)"><Icon name="monitor"/><span>{{ name || t('Untitled window') }}</span></button>
          </template>
          <AudioControls v-else-if="screen === 'audio'" native :state="audio.state.value" :volume="audio.volume.value"
            :busy="audio.busy.value" :switching="audio.switching.value" :error="audio.error.value"
            @volume="audio.setVolume" @mute="audio.toggleMute" @output="audio.setOutput" @refresh="audio.refresh(true)" />
          <template v-else>
            <p>{{ screen === 'restart' ? t('Close this app and reopen it after it exits?') : t('Ask this window to close?') }}</p>
            <button @click="back">{{ t('Cancel') }}</button>
            <button @click="run(screen)">{{ screen === 'restart' ? t('Restart app') : t('Close window') }}</button>
          </template>
          <button v-if="!['menu','close','restart'].includes(screen)" @click="back"><Icon name="back"/>{{ t('Back') }}</button>
        </div>
      </template>
      <button v-else @click="run('home')">{{ t('Return Home') }}</button>
    </section>
  </div>
</template>

<style scoped>
.assist { position:fixed; inset:0; display:flex; justify-content:flex-end; align-items:center; padding:clamp(12px,3vw,60px); background:linear-gradient(90deg,#05081119,#0508119c); font-size:clamp(16px,calc(1.34vw * var(--assist-scale,1)),28px) }
.assist-panel { width:min(24em,100%); background:#1c1c1ffb; border-radius:1.45em; padding:1.55em; max-height:calc(100dvh - 7vw); }
header { display:flex; align-items:center; gap:0.65em; color:var(--accent); font-weight:700; font-size:.94em }
h1 { margin:.6em 0 .85em; font-size:1.55em; line-height:1.28; letter-spacing:-.03em; overflow-wrap:anywhere; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden }
.assist-actions { display:grid; grid-template-columns:minmax(0,1fr); gap:.18em }
.assist-actions > button { display:flex; align-items:center; gap:.9em; text-align:left; font-weight:550; min-height:3em; padding:.7em .8em; border-radius:.72em; transition:background .14s }
.assist-actions > button:hover { background:#ffffff12 }
.assist .assist-actions > button:focus { background:var(--focus-surface); outline-offset:-2px; outline:2px solid var(--focus-ring) }
svg { flex-shrink:0; width:1.16em;height:1.16em }
button span { overflow-wrap:anywhere }
button svg + :last-child:is(svg), small { margin-left:auto; color:var(--muted) }
hr { width:100%; margin:.5em 0; border:none; border-top:1px solid #ffffff20 }
p { color:#c3c8d0; margin:.1em 0 1em }
.context { font-size:.88em; color:var(--accent) }
@media(prefers-reduced-motion:no-preference) {
 .assist:not(.still) .assist-panel { animation:enter .2s ease-out }
 .assist:not(.still) .assist-actions { animation:enter .13s ease-out }
}
@keyframes enter { from {opacity:0;transform:translateX(12px)} }
@media(max-width:540px){.assist-panel{padding:1.15em}}
</style>
