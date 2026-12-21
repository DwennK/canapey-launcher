<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import phone from 'virtual:movie-phone';
import { t } from '../lib/i18n';
import type { Action } from '../lib/types';
import { focusDirection, focusElement, focusableItems } from '../lib/navigation';
import { openSilo } from '../lib/bridge';
import { Game, type Film, duration, endTime, modes, movieFilter, parseFilms, selectMovies } from './game';

const props = defineProps<{ server: string }>();
const emit = defineEmits<{ close: []; setup: [] }>();
interface Invite {
  id: string;
  qr: string;
  url: string;
}
interface Event {
  id: string;
  action?: Record<string, unknown>;
}
const dialog = ref<HTMLDialogElement>();
const invite = ref<Invite>();
const roomHost = computed(() => (invite.value ? new URL(invite.value.url).host : ''));
const error = ref(''),
  notice = ref(''),
  loading = ref(false),
  playing = ref(false),
  confirmExit = ref(false);
const game = reactive(new Game([]));
const pool = shallowRef<Film[]>([]);
const covers = computed(() => game.deck.filter((f) => f.image).slice(0, 3));
const winner = computed(() => game.deck[game.winner]);
const others = computed(() => game.matches.filter((i) => i !== game.winner).map((i) => game.deck[i]));
const savedKey = 'canapey-movie-night-' + props.server;
function savedIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(savedKey) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}
const saved = ref(savedIds());
const later = computed(() =>
  saved.value.map((id) => pool.value.find((f) => f.id === id)).filter((f): f is Film => !!f),
);
const savedAll = computed(() => others.value.every((f) => saved.value.includes(f.id)));
const instructions = computed(
  () =>
    ({
      Classic: t('Swipe privately, then vote on up to three shared picks.'),
      'Quick Match': t('The first film everyone likes wins immediately.'),
      Tournament: t('Pick between two films at a time. The majority winner advances.'),
    })[game.mode],
);
let token = '',
  disposed = false,
  timer = 0,
  generation = 0;
let outgoing: Record<string, string> = {};
const pendingDeck = new Set<string>();
const sent = new Map<string, Film[]>();
function publish() {
  for (const p of game.guests) {
    if (!p.socket) continue;
    if (sent.get(p.socket) !== game.deck) pendingDeck.add(p.socket);
    // Keep an unsent deck in the mailbox if more than one vote arrives per tick.
    const view = game.view(p.socket, pendingDeck.has(p.socket));
    outgoing[p.socket] = JSON.stringify(view);
    sent.set(p.socket, game.deck);
  }
}
function stop() {
  generation++;
  clearTimeout(timer);
  if (invite.value) void invoke('stop_movie_room', { id: invite.value.id }).catch(() => {});
  invite.value = undefined;
  sent.clear();
  pendingDeck.clear();
  outgoing = {};
}
async function exchange(room: Invite) {
  if (disposed || room.id !== invite.value?.id) return;
  try {
    const messages = outgoing;
    outgoing = {};
    pendingDeck.clear();
    const events = await invoke<Event[]>('movie_exchange', { id: room.id, messages });
    if (disposed || room.id !== invite.value?.id) return;
    for (const { id, action } of events) {
      if (!action) {
        game.disconnect(id);
        sent.delete(id);
        continue;
      }
      const error = game.receive(id, action);
      if (error) outgoing[id] = JSON.stringify({ error });
    }
    if (events.length) publish();
    timer = window.setTimeout(() => exchange(room), events.length ? 10 : 140);
  } catch {
    stop();
    error.value = t('Room disconnected. Start a new room to reconnect.');
  }
}
async function enter() {
  if (!props.server || loading.value) return;
  loading.value = true;
  error.value = '';
  notice.value = '';
  game.guests = [];
  game.reset();
  try {
    let result;
    for (let i = 0; i < 10 && !disposed; i++) {
      result = await invoke<{ token: string; movies: unknown } | { error: string } | null>('silo_movies', {
        server: props.server,
      });
      if (result) break;
      await new Promise((resolve) => setTimeout(resolve, 650));
    }
    if (disposed) return;
    if (!result || ('error' in result && result.error === 'sign-in')) {
      error.value = t('Sign in to Silo, choose a profile, then press Home to retry automatically.');
      return;
    }
    if ('error' in result) {
      error.value = result.error === 'timeout'
        ? t('Silo took too long to load the catalog. Try again.')
        : t('Could not read the Silo catalog. Check the server and your profile.');
      return;
    }
    token = result.token;
    pool.value = parseFilms(result.movies);
    if (!pool.value.length) {
      error.value = t('No movies found on this Silo profile.');
      return;
    }
    game.genres = [...new Set(pool.value.flatMap((f) => f.genres))].sort().slice(0, 50);
    try {
      const room = await invoke<Invite>('start_movie_room', { ...phone });
      if (disposed) {
        await invoke('stop_movie_room', { id: room.id });
        return;
      }
      invite.value = room;
      void exchange(room);
    } catch {
      error.value = t('Use a private Windows network and allow Canapey through the private firewall.');
    }
  } catch {
    error.value = t('Could not read the Silo catalog. Check the server and your profile.');
  } finally {
    loading.value = false;
    void focusMain();
  }
}
async function begin() {
  if (!game.ready || game.stage !== 'lobby') return;
  const task = ++generation;
  const prefs = game.guests.map((g) => g.prefs);
  const startTime = new Date();
  const films = selectMovies(pool.value, prefs, startTime);
  notice.value = '';
  if (!films.length) {
    notice.value = t('No films fit everyone’s limits. Edit preferences on your phones.');
    return;
  }
  game.stage = 'loading';
  publish();
  try {
    const ids = films.map((f) => f.id);
    const raw = await invoke<unknown>('silo_movies', { server: props.server, token, ids });
    if (task !== generation || disposed) return;
    const deck = parseFilms(raw)
      .filter((f) => ids.includes(f.id))
      .filter(movieFilter(prefs, startTime));
    if (!deck.length) throw Error();
    game.start(deck);
  } catch {
    if (task !== generation) return;
    game.stage = 'lobby';
    notice.value = t('No playable editions found. Check the active Silo profile and retry.');
  }
  publish();
}
function reset() {
  generation++;
  game.reset();
  publish();
  notice.value = '';
}
function remove(key: string, socket: string) {
  if (socket) outgoing[socket] = JSON.stringify({ error: 'closed' });
  generation++;
  game.remove(key);
  publish();
  void focusMain();
}
function save() {
  try {
    const ids = [...new Set([...others.value.map((f) => f.id), ...saved.value])].slice(0, 50);
    localStorage.setItem(savedKey, JSON.stringify(ids));
    saved.value = ids;
  } catch {
    notice.value = t('Could not save your picks on this PC.');
  }
}
async function play(f: Film) {
  if (playing.value) return;
  playing.value = true;
  try {
    await openSilo(props.server, { id: f.id, type: 'movie' });
    emit('close');
  } catch {
    notice.value = t('Could not open your Silo server.');
  } finally {
    playing.value = false;
  }
}
function back() {
  if (!game.guests.length || game.stage === 'result') emit('close');
  else confirmExit.value = !confirmExit.value;
}
async function focusMain() {
  await nextTick();
  const root = dialog.value;
  if (root)
    focusElement(
      root.querySelector<HTMLButtonElement>('[data-primary]:not(:disabled)') ?? focusableItems(root)[0],
    );
}
function handle(action: Action) {
  const root = dialog.value;
  if (!root) return;
  if (action === 'home') {
    emit('close');
    return;
  }
  if (action === 'back') {
    back();
    return;
  }
  if (action === 'accept' || action === 'accept-down') {
    if (root.contains(document.activeElement)) (document.activeElement as HTMLElement).click();
  } else if (['up', 'down', 'right', 'left'].includes(action)) focusDirection(root, action);
}
defineExpose({ handle });
watch([() => game.stage, confirmExit], focusMain);
watch(
  () => game.ready,
  (ready) => {
    if (ready) void focusMain();
  },
);
onMounted(() => {
  dialog.value?.showModal();
  void enter();
  void focusMain();
});
onUnmounted(() => {
  disposed = true;
  stop();
});
</script>

<template>
  <dialog ref="dialog" class="night" :aria-label="t('Movie Match')" @cancel.prevent="back">
    <div class="shell">
      <header>
        <div><img src="/brand/canapey-mark.svg" width="32" height="32" alt="" />{{ t('Movie Match') }}</div>
        <button @click="back">{{ confirmExit ? t('Cancel') : t('Close') }}　×</button>
      </header>
      <section v-if="confirmExit" class="middle">
        <h1>{{ t('End movie night?') }}</h1>
        <p>{{ t('Everyone will be disconnected.') }}</p>
        <div class="actions">
          <button class="primary" data-primary @click="back">{{ t('Keep playing') }}</button
          ><button @click="emit('close')">{{ t('End room') }}</button>
        </div>
      </section>
      <section v-else-if="!server || error || loading" class="middle">
        <small>Silo</small>
        <h1>{{ loading ? t('Finding movies…') : t('Movie night') }}</h1>
        <p>
          {{
            error ||
            (loading ? t('Checking your Silo library.') : t('Connect Silo and choose a profile to start.'))
          }}
        </p>
        <div v-if="!loading" class="actions">
          <button v-if="server" data-primary class="primary" @click="enter">{{ t('Try again') }}</button>
          <button
            :data-primary="!server ? true : undefined"
            :class="{ primary: !server }"
            @click="emit('setup')"
          >
            {{ t('Open Silo') }}
          </button>
        </div>
      </section>
      <section v-else-if="game.stage === 'lobby' && invite" class="lobby">
        <div>
          <small>{{ t('2–8 players') }}　·　{{ t('{0} films in Silo', [pool.length]) }}</small>
          <h1>{{ t('Pick a film together.') }}</h1>
          <p>{{ t('Scan on each phone using the same Wi-Fi. No app needed.') }}</p>
          <div class="modes">
            <button
              v-for="mode in modes"
              :data-primary="mode === game.mode && !game.ready ? true : undefined"
              :key="mode"
              :aria-pressed="mode === game.mode"
              @click="
                game.mode = mode;
                publish();
              "
            >
              {{ t(mode) }}
            </button>
          </div>
          <p>{{ instructions }}</p>
          <div class="guests">
            <button
              v-for="p in game.guests"
              :key="p.key"
              :aria-label="t('Remove {0}', [p.name])"
              @click="remove(p.key, p.socket)"
            >
              {{ p.avatar }} {{ p.name }}
              <span>{{ !p.socket ? t('Offline') : p.ready ? '✓' : t('Choosing') }}</span> <i>×</i>
            </button>
            <span v-if="!game.guests.length">{{ t('Waiting for players…') }}</span>
          </div>
          <button
            class="primary"
            :disabled="!game.ready"
            :data-primary="game.ready ? true : undefined"
            @click="begin"
          >
            {{ t('Start voting') }}　→
          </button>
          <div v-if="later.length" class="saved">
            <small>{{ t('Saved for later') }}</small
            ><button v-for="f in later" :key="f.id" @click="play(f)">▶ {{ f.title }}</button>
          </div>
        </div>
        <div class="invite">
          <img :src="invite.qr" :alt="t('Scan to join')" />
          <p>{{ t('Scan to join') }}</p>
          <small>{{ roomHost }}</small>
        </div>
      </section>
      <section v-else-if="game.stage === 'result' && winner" class="reveal">
        <div class="art">
          <img v-if="winner.image" :src="winner.image" alt="" /><b v-else>{{ winner.title }}</b>
        </div>
        <div>
          <small>✦　{{ t('Tonight’s pick') }}</small>
          <h1>{{ winner.title }}</h1>
          <p>
            {{
              [
                winner.year || '',
                duration(winner.minutes),
                winner.genres.slice(0, 3).join(' · '),
                winner.minutes ? t('Ends at {0}', [endTime(winner.minutes)]) : '',
              ]
                .filter(Boolean)
                .join('　·　')
            }}
          </p>
          <p class="synopsis">{{ winner.overview }}</p>
          <div class="actions">
            <button data-primary class="primary" :disabled="playing" @click="play(winner)">
              ▶　{{ t('Play on Silo') }}
            </button>
            <button v-if="others.length" :disabled="savedAll" @click="save">
              {{ savedAll ? t('Saved for later') : t('Save other picks ({0})', [others.length]) }}
            </button>
            <button @click="reset">{{ t('Another round') }}</button>
          </div>
        </div>
      </section>
      <section v-else class="middle">
        <div v-if="game.stage === 'swipe' && covers.length" class="covers" aria-hidden="true">
          <img v-for="film in covers" :key="film.id" :src="film.image" alt="" />
        </div>
        <small>{{ t(game.mode) }}　·　{{ t('{0} players', [game.guests.length]) }}</small>
        <h1>
          {{
            game.stage === 'loading'
              ? t('Picking movies…')
              : game.stage === 'empty'
                ? t('No match this time')
                : game.stage === 'swipe'
                  ? t('Vote on your phones')
                  : game.stage === 'duel'
                    ? t('Head to head')
                    : t('Final vote')
          }}
        </h1>
        <template v-if="game.stage === 'empty'"
          ><p>{{ t('Try a different mood or adjust your limits.') }}</p>
          <button class="primary" data-primary @click="reset">{{ t('Another round') }}</button></template
        >
        <template v-else-if="game.stage !== 'loading'">
          <div class="lineup" v-if="game.options.length">
            <div v-for="i in game.options" :key="i">
              <img v-if="game.deck[i].image" :src="game.deck[i].image" alt="" />{{ game.deck[i].title }}
            </div>
          </div>
          <p v-else>{{ t('{0} films · Your votes stay private.', [game.deck.length]) }}</p>
          <progress :value="game.progress" max="1"></progress>
          <p>{{ t('{0}% voted', [Math.round(game.progress * 100)]) }}</p>
          <div class="actions">
            <button
              v-for="p in game.guests.filter((p) => !p.socket)"
              :key="p.key"
              @click="remove(p.key, p.socket)"
            >
              {{ t('Remove {0} and restart', [p.name]) }}
            </button>
            <button data-primary @click="reset">{{ t('Back to lobby') }}</button>
          </div>
        </template>
      </section>
      <p v-if="notice" role="alert">{{ notice }}</p>
    </div>
  </dialog>
</template>
<style scoped>
.night {
  --gold: #e7cca1;
  position: fixed;
  inset: 0;
  max-width: none;
  max-height: none;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  color: #faf8f3;
  background:
    radial-gradient(ellipse at 87% 45%, #43352966, transparent 58%), linear-gradient(125deg, #101117, #1b1c22);
  overflow: auto;
  font-size: clamp(16px, 1.35vw, 25px);
}
.shell {
  width: min(88%, 1650px);
  min-height: 100%;
  margin: auto;
  display: flex;
  flex-direction: column;
  padding: 4vh 0 7vh;
}
header,
header div,
.actions,
.guests,
.modes,
.saved {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
header {
  justify-content: space-between;
  font-size: 1.3em;
  font-weight: 700;
  letter-spacing: -0.04em;
}
button {
  border-radius: 1em;
  padding: 0.8em 1.24em;
  font-size: 0.9em;
  background: #ffffff0d;
  font-weight: 650;
  transition: background 0.15s;
}
button:hover,
button[aria-pressed='true'] {
  background: #ffffff20;
}
button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 1px var(--gold);
  color: var(--gold);
}
button.primary {
  background: var(--gold);
  color: #211d18;
  font-size: 1em;
}
button:disabled {
  opacity: 0.42;
  cursor: default;
}
small,
.guests span {
  color: var(--gold);
  font-size: 0.87em;
  font-weight: 600;
  letter-spacing: 0.015em;
}
h1 {
  font-size: clamp(46px, 5.6vw, 112px);
  letter-spacing: -0.058em;
  line-height: 1.06;
  margin: 0.24em 0;
  overflow-wrap: anywhere;
}
p {
  color: #c3c2c7;
  font-size: 1.04em;
  line-height: 1.5;
  margin: 1em 0 1.55em;
}
section {
  margin: auto 0;
  padding: 4vh 0;
}
.lobby,
.reveal {
  display: grid;
  align-items: center;
  grid-template-columns: 1.6fr 1fr;
  gap: 7vw;
}
.lobby h1 {
  max-width: 9em;
}
.invite {
  text-align: center;
}
.invite img {
  display: block;
  width: min(100%, 51vh);
  margin: auto;
  border-radius: 6%;
  box-shadow: 0 30px 90px #0005;
}
.invite p {
  margin: 1em 0 0.1em;
  color: white;
  font-weight: 700;
}
.modes {
  gap: 0.65em;
}
.guests {
  min-height: 3em;
  margin: 1em 0;
}
.guests i {
  font-style: normal;
  color: #a6a9b0;
  margin-left: 0.45em;
}
.guests button {
  padding: 0.52em 0.8em;
  overflow-wrap: anywhere;
}
.covers {
  display: flex;
  justify-content: center;
  align-items: center;
  margin-bottom: 5vh;
  isolation: isolate;
}
.covers img {
  width: min(19vw, 16vh);
  aspect-ratio: 2/3;
  object-fit: cover;
  border-radius: 0.65em;
  box-shadow: 0 12px 32px #0008;
}
.covers img:first-child:not(:only-child) {
  transform: translate(15%, 6%) rotate(-12deg);
  z-index: -1;
}
.covers img:last-child:not(:only-child) {
  transform: translate(-15%, 6%) rotate(12deg);
  z-index: -1;
}
.middle {
  text-align: center;
}
.middle .actions {
  justify-content: center;
}
progress {
  width: min(100%, 580px);
  height: 10px;
  appearance: none;
  border: 0;
  border-radius: 20px;
  overflow: hidden;
}
progress::-webkit-progress-bar {
  background: #ffffff19;
}
progress::-webkit-progress-value {
  background: var(--gold);
  transition: width 0.25s ease;
}
.lineup {
  display: flex;
  justify-content: center;
  gap: 3vw;
  margin: 4vh auto;
}
.lineup div {
  max-width: 23vw;
}
.lineup img {
  display: block;
  margin: 0 auto 1em;
  height: 29vh;
  max-width: 100%;
  border-radius: 14px;
}
.reveal {
  grid-template-columns: 1fr 1.7fr;
  animation: reveal 0.7s ease-out;
}
.art {
  width: min(100%, 43vh);
  aspect-ratio: 2/3;
  margin: auto;
  background: linear-gradient(145deg, #665644, #28232a);
  border-radius: 18px;
  display: grid;
  place-items: center;
  box-shadow: 0 26px 70px #0007;
  transform: rotate(-4deg);
  overflow: hidden;
}
.art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.art b {
  padding: 10%;
  font-size: 1.9em;
  overflow-wrap: anywhere;
  max-width: 100%;
}
.synopsis {
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.saved {
  margin-top: 24px;
  max-height: 14vh;
  overflow: auto;
  padding: 8px;
}
.saved button {
  font-size: 0.8em;
}
[role='alert'] {
  color: #ffdaa5;
  text-align: center;
  margin: 0;
}
@keyframes reveal {
  from {
    opacity: 0;
    transform: translateY(25px) scale(0.96);
  }
}
@media (prefers-reduced-motion: reduce) {
  .reveal {
    animation: none;
  }
}
@media (max-width: 850px) {
  .lobby,
  .reveal {
    display: flex;
    flex-direction: column-reverse;
    gap: 25px;
  }
  .reveal {
    flex-direction: column;
  }
  .invite img {
    width: 200px;
  }
  .art {
    width: 155px;
  }
  .modes button {
    font-size: 13px;
    padding: 12px;
  }
  .night h1 {
    font-size: 40px;
  }
  .lobby h1 {
    max-width: none;
  }
  header button {
    font-size: 14px;
  }
}
</style>
