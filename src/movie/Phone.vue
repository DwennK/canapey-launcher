<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { t } from '../lib/i18n';
import { avatars, blank, duration, endTime, moods, type Card, type View, type Vote } from './game';

const secret = location.hash.slice(1);
const storage = 'canapey-seat-' + secret;
const key =
  sessionStorage.getItem(storage) ||
  [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');
sessionStorage.setItem(storage, key);
const view = ref<View>();
const deck = ref<Card[]>([]);
const ended = ref(false);
const join = ref(false),
  closed = ref(false),
  connected = ref(false),
  busy = ref(false);
const name = ref(''),
  avatar = ref(avatars[0]),
  prefs = ref(blank());
const index = computed(() => view.value?.index ?? 0);
const film = computed(() => deck.value[index.value]);
const winner = computed(() => deck.value[view.value?.winner ?? -1]);
const expanded = ref(false);
let socket: WebSocket,
  retry: number,
  heartbeat: number,
  last = Date.now();
let attempts = 0;
function send(action: object) {
  if (socket.readyState !== WebSocket.OPEN || busy.value) return;
  busy.value = true;
  socket.send(JSON.stringify(action));
}
function reconnect() {
  closed.value = false;
  attempts = 0;
  connect();
}
function connect() {
  clearTimeout(retry);
  clearInterval(heartbeat);
  if (!/^[a-f0-9]{32}$/.test(secret) || attempts++ > 12) {
    closed.value = true;
    return;
  }
  if (socket) {
    socket.onclose = null;
    socket.close();
  }
  connected.value = false;
  last = Date.now();
  const ws = (socket = new WebSocket('ws://' + location.host + '/room'));
  ws.onopen = () => {
    if (ws !== socket) return;
    last = Date.now();
    ws.send(secret);
    ws.send(JSON.stringify({ type: 'hello', key }));
  };
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    last = Date.now();
    if (e.data === 'pong') return;
    attempts = 0;
    connected.value = true;
    busy.value = false;
    const data = JSON.parse(e.data);
    if (data.error === 'closed') {
      closed.value = true;
      ws.close();
      return;
    }
    join.value = data.error === 'join';
    if (join.value) return;
    if (data.deck) deck.value = data.deck;
    if (!view.value || view.value.ready || view.value.stage !== 'lobby') prefs.value = data.prefs;
    view.value = data;
  };
  heartbeat = window.setInterval(() => {
    if (Date.now() - last > 12000) connect();
    else if (ws.readyState === WebSocket.OPEN) ws.send('ping');
  }, 4000);
  ws.onclose = (event) => {
    if (event.code === 1000) ended.value = true;
    clearInterval(heartbeat);
    connected.value = false;
    if (!ended.value && !closed.value)
      retry = window.setTimeout(connect, Math.min(4000, attempts * 600 + 500));
  };
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !ended.value && !closed.value && (!connected.value || Date.now() - last > 7000))
    reconnect();
});
connect();
function toggleGenre(g: string) {
  const p = prefs.value;
  if (p.likes.includes(g)) {
    p.likes = p.likes.filter((v) => v !== g);
    p.veto.push(g);
  } else if (p.veto.includes(g)) p.veto = p.veto.filter((v) => v !== g);
  else p.likes.push(g);
}
const dx = ref(0),
  dy = ref(0);
let origin: { x: number; y: number } | undefined;
const gesture = computed<Vote | undefined>(() => {
  if (Math.max(Math.abs(dx.value), Math.abs(dy.value)) < 55) return;
  return Math.abs(dx.value) > Math.abs(dy.value)
    ? dx.value > 0
      ? 'yes'
      : 'no'
    : dy.value > 0
      ? 'maybe'
      : 'super';
});
function start(e: PointerEvent) {
  if (!e.isPrimary || busy.value) return;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  origin = { x: e.clientX, y: e.clientY };
}
function move(e: PointerEvent) {
  if (origin && e.isPrimary) {
    dx.value = e.clientX - origin.x;
    dy.value = e.clientY - origin.y;
  }
}
function reset() {
  origin = undefined;
  dx.value = dy.value = 0;
}
function end() {
  if (gesture.value) vote(gesture.value);
  reset();
}
function vote(vote: Vote) {
  if (vote === 'super' && view.value?.boosted) return;
  send({ type: 'vote', vote, index: index.value, round: view.value?.round });
}
const labels = {
  yes: t('Yes'),
  no: t('No'),
  maybe: t('Maybe'),
  super: t('Super like'),
  seen: t('Already seen'),
};
watch(
  () => [view.value?.stage, index.value, view.value?.round].join('/'),
  () => {
    expanded.value = false;
    reset();
    window.scrollTo(0, 0);
  },
);
</script>
<template>
  <main>
    <header>
      <b>canapey<span>.</span></b
      ><small>{{ t('Movie Match') }}</small>
    </header>
    <section v-if="ended" class="center">
      <div class="big">🍿</div>
      <h1>{{ t('Room ended') }}</h1>
      <p>{{ t('You can close this tab.') }}</p>
    </section>
    <section v-else-if="closed" class="center">
      <h1>{{ t('Room unavailable') }}</h1>
      <p>{{ t('Scan the current QR code on the TV to join.') }}</p>
      <button class="main" @click="reconnect">{{ t('Reconnect') }}</button>
    </section>
    <section v-else-if="!connected" class="center">
      <h1>{{ t('Connecting…') }}</h1>
      <p>{{ t('Stay on the same Wi-Fi as the TV.') }}</p>
    </section>
    <form v-else-if="join" @submit.prevent="send({ type: 'hello', key, name, avatar })">
      <div class="big">{{ avatar }}</div>
      <h1>{{ t('Who’s watching?') }}</h1>
      <div class="avatars">
        <button v-for="a in avatars" :key="a" type="button" :aria-pressed="avatar === a" @click="avatar = a">
          {{ a }}
        </button>
      </div>
      <label
        >{{ t('Nickname')
        }}<input
          v-model.trim="name"
          maxlength="16"
          required
          autocomplete="off"
          :placeholder="t('Your name on TV')"
      /></label>
      <button class="main" :disabled="busy || !name">{{ t('Join movie night') }}</button>
    </form>
    <template v-else-if="view">
      <section v-if="view.stage === 'lobby' && !view.ready">
        <h1>{{ t('What’s the mood?') }}</h1>
        <p>{{ t('Everything here is optional.') }}</p>
        <div class="chips">
          <button
            v-for="(_, m) in moods"
            :key="m"
            :aria-pressed="prefs.mood === m"
            @click="prefs.mood = prefs.mood === m ? '' : m"
          >
            {{ t(m) }}
          </button>
        </div>
        <h2 v-if="view.genres.length">{{ t('Genres') }}</h2>
        <p v-if="view.genres.length">{{ t('Tap once to prefer, twice to exclude, again to clear.') }}</p>
        <div class="chips">
          <button
            v-for="g in view.genres"
            :key="g"
            :class="{ veto: prefs.veto.includes(g) }"
            :aria-pressed="prefs.likes.includes(g)"
            @click="toggleGenre(g)"
          >
            {{ prefs.likes.includes(g) ? '✓ ' : prefs.veto.includes(g) ? '× ' : '' }}{{ g }}
          </button>
        </div>
        <div class="times">
          <label
            >{{ t('Max length')
            }}<select v-model="prefs.max">
              <option :value="0">{{ t('Any length') }}</option>
              <option v-for="n in [90, 105, 120, 150, 180]" :key="n" :value="n">{{ duration(n) }}</option>
            </select></label
          >
          <label>{{ t('Finish by') }}<input type="time" v-model="prefs.until" /></label>
        </div>
        <label class="check"
          ><input type="checkbox" v-model="prefs.unseen" />{{
            t('Skip films seen on this Silo profile')
          }}</label
        >
        <footer>
          <button class="main" :disabled="busy" @click="send({ ...prefs, type: 'ready' })">
            {{ t('I’m ready') }}
          </button>
        </footer>
      </section>
      <section v-else-if="view.stage === 'result' && winner" class="center">
        <img v-if="winner.image" class="final" :src="winner.image" alt="" />
        <small>{{ t('Tonight’s pick') }}</small>
        <h1>{{ winner.title }}</h1>
        <p>{{ t('Press play on the TV.') }}</p>
      </section>
      <section v-else-if="view.stage === 'swipe' && film">
        <div class="meta">
          <small>{{ t(view.mode) }}</small
          ><span>{{ index + 1 }} / {{ view.total }}</span>
        </div>
        <article :key="index">
          <div
            class="poster"
            @pointerdown="start"
            @pointermove="move"
            @pointercancel="reset"
            @pointerup="end"
            :style="{ transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + dx / 18 + 'deg)' }"
          >
            <img v-if="film.image" :src="film.image" alt="" draggable="false" /><b v-else>{{ film.title }}</b>
            <strong v-if="gesture">{{
              gesture === 'super' && view.boosted ? t('Super like used') : labels[gesture]
            }}</strong>
          </div>
          <h1>{{ film.title }}</h1>
          <small>{{
            [film.year || '', duration(film.minutes), film.rating ? '★ ' + film.rating.toFixed(1) : '']
              .filter(Boolean)
              .join(' · ')
          }}</small>
          <p>
            {{ film.genres.join(' · ') }}
            {{ film.minutes ? ' · ' + t('Ends at {0}', [endTime(film.minutes)]) : '' }}
          </p>
          <p class="summary" :class="{ expanded }">{{ film.overview || t('No synopsis available.') }}</p>
          <p v-if="expanded && film.cast.length">{{ film.cast.join(' · ') }}</p>
          <div class="links">
            <button @click="expanded = !expanded">{{ expanded ? t('Show less') : t('Details') }}</button>
            <a
              v-if="film.trailer"
              :href="'https://www.youtube.com/watch?v=' + film.trailer"
              target="_blank"
              rel="noopener noreferrer"
              >{{ t('Watch trailer') }} ↗</a
            >
          </div>
        </article>
        <footer>
          <div class="votes">
            <button
              v-for="v in ['no', 'maybe', 'super', 'yes'] as const"
              :key="v"
              :disabled="busy || (v === 'super' && view.boosted)"
              @click="vote(v)"
            >
              <b>{{ { no: '×', maybe: '?', super: '★', yes: '♥' }[v] }}</b
              >{{ labels[v] }}
            </button>
          </div>
          <div class="links">
            <button :disabled="!index || busy" @click="send({ type: 'undo', index, round: view.round })">
              ↶ {{ t('Undo') }}
            </button>
            <button :disabled="busy" @click="vote('seen')">{{ t('Already seen') }}</button>
          </div>
        </footer>
      </section>
      <section v-else-if="['final', 'duel'].includes(view.stage) && !view.waiting">
        <small>{{ view.stage === 'final' ? t('Final vote') : t('Tournament') }}</small>
        <h1>{{ t('Pick your favorite') }}</h1>
        <button
          class="choice"
          v-for="i in view.options"
          :key="i"
          :disabled="busy"
          @click="send({ type: 'pick', pick: i, round: view.round })"
        >
          <img v-if="deck[i].image" :src="deck[i].image" alt="" />
          <div>
            <b>{{ deck[i].title }}</b>
            <p>{{ duration(deck[i].minutes) }}</p>
            <p class="summary">{{ deck[i].overview }}</p>
          </div>
        </button>
      </section>
      <section v-else class="center">
        <div class="big">{{ view.avatar }}</div>
        <small>{{ t(view.mode) }} · {{ view.name }}</small>
        <h1>
          {{
            view.stage === 'empty'
              ? t('No match this time')
              : view.stage === 'loading'
                ? t('Picking movies…')
                : view.stage === 'lobby'
                  ? t('You’re ready!')
                  : t('Vote saved')
          }}
        </h1>
        <p>
          {{
            view.stage === 'lobby'
              ? t('Start on the TV when everyone is ready.')
              : t('Keep this tab open and check the TV.')
          }}
        </p>
        <p v-if="view.stage === 'lobby' && view.mode !== 'Tournament'">
          {{ t('Swipe right for yes, left for no, down for maybe or up for your one super like.') }}
        </p>
        <button v-if="view.stage === 'lobby'" :disabled="busy" @click="send({ type: 'edit' })">
          {{ t('Edit preferences') }}
        </button>
        <button
          v-if="view.stage === 'swipe'"
          :disabled="busy"
          @click="send({ type: 'undo', index, round: view.round })"
        >
          {{ t('Undo') }}
        </button>
      </section>
    </template>
  </main>
</template>
<style>
* {
  box-sizing: border-box;
}
body {
  color-scheme: dark;
  margin: 0;
  background: #11131a;
  color: #f6f5f2;
  font:
    16px/1.45 system-ui,
    sans-serif;
  overflow-x: hidden;
}
main {
  max-width: 510px;
  margin: auto;
  padding: 0 20px max(16px, env(safe-area-inset-bottom));
}
header,
.meta,
.links,
.times,
.avatars,
.votes,
.chips,
.check,
.choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
header {
  padding: 21px 0 25px;
}
header b {
  font-size: 23px;
  letter-spacing: -1.3px;
}
span,
small,
a {
  color: #e2c99e;
}
small {
  font-size: 14px;
  font-weight: 600;
}
h1 {
  font-size: 32px;
  line-height: 1.04;
  letter-spacing: -1.2px;
  margin: 12px 0;
}
h2 {
  font-size: 20px;
  margin: 23px 0 4px;
}
p {
  color: #bcbfc9;
  margin: 6px 0 14px;
  font-size: 15px;
}
button,
input,
select {
  background: #242730;
  font: inherit;
  color: inherit;
  border: 1px solid transparent;
  border-radius: 16px;
  padding: 10px 14px;
  min-height: 44px;
  touch-action: manipulation;
  cursor: pointer;
}
button:disabled {
  opacity: 0.42;
}
input,
select {
  display: block;
  width: 100%;
  margin: 7px 0 16px;
}
label {
  display: block;
  font-weight: 600;
  font-size: 15px;
}
.main {
  width: 100%;
  background: #eed4a7;
  color: #201c17;
  font-weight: 700;
  min-height: 54px;
}
.big {
  font-size: 84px;
  line-height: 1.5;
}
.center,
form {
  text-align: center;
  padding-top: 7svh;
}
form label {
  text-align: left;
}
.avatars {
  margin: 25px 0;
  flex-wrap: wrap;
}
.avatars button {
  width: 22%;
  font-size: 26px;
}
.chips {
  flex-wrap: wrap;
  justify-content: flex-start;
}
.chips button {
  font-size: 15px;
  border-radius: 30px;
}
[aria-pressed='true'] {
  border-color: #e2c99e;
  background: #453929;
  color: #ffdfaa;
}
.veto {
  color: #ffb6ba;
  background: #44272b;
  border-color: #c77076;
}
.times {
  margin: 25px 0 4px;
}
.times label {
  width: 48%;
}
.check {
  justify-content: flex-start;
  padding: 10px 0 18px;
}
.check input {
  width: 21px;
  min-height: 21px;
  accent-color: #e2c99e;
  margin: 0;
}
footer {
  position: sticky;
  bottom: 0;
  background: #11131a;
  padding: 10px 0 max(env(safe-area-inset-bottom), 6px);
  box-shadow: 0 -10px 16px #11131a;
  z-index: 2;
}
article {
  text-align: center;
  animation: arrive 0.22s ease-out;
}
article h1 {
  font-size: 26px;
}
.poster,
.final {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  height: clamp(170px, 35svh, 395px);
  aspect-ratio: 2/3;
  margin: 10px auto 18px;
  border-radius: 14px;
  background: linear-gradient(140deg, #514535, #262835);
  box-shadow: 0 12px 32px #0006;
  touch-action: none;
  user-select: none;
  overflow: hidden;
}
.poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.poster strong {
  position: absolute;
  background: #151515ed;
  padding: 12px;
  border-radius: 12px;
}
.summary {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: #e3e3e6;
}
.expanded {
  display: block;
}
.links button,
.links a {
  background: none;
  font-size: 15px;
  padding: 8px;
  color: #e7d2af;
  text-decoration: none;
}
.votes button {
  flex: 1;
  padding: 8px 0;
  font-size: 12px;
}
.votes button b {
  display: block;
  font-size: 25px;
  color: #eed4a7;
}
.votes button:last-child {
  background: #eed4a7;
  color: #231f1c;
}
.votes button:last-child b {
  color: #231f1c;
}
.choice {
  width: 100%;
  justify-content: start;
  text-align: left;
  margin: 16px 0;
  gap: 15px;
}
.choice img {
  width: 29%;
  border-radius: 8px;
}
.choice p {
  font-size: 14px;
  margin: 5px 0;
}
.choice b {
  font-size: 19px;
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
@media (prefers-reduced-motion: reduce) {
  article {
    animation: none;
  }
}
</style>
