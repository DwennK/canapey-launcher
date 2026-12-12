import { t } from '../lib/i18n';

export const modes = ['Classic', 'Quick Match', 'Tournament'] as const;
export type Mode = (typeof modes)[number];
export const moods = {
  'Make me laugh': ['comedy', 'animation'],
  'Keep me guessing': ['mystery', 'thriller', 'crime'],
  'Take me away': ['adventure', 'fantasy', 'science fiction', 'sci-fi'],
  'Feel something': ['drama', 'romance', 'music'],
  'Get my heart racing': ['action', 'horror', 'thriller'],
};
export const avatars = ['🍿', '🍒', '🦊', '👽', '🐸', '🪩', '🐈', '🌙'];
export const votes = ['no', 'maybe', 'yes', 'super', 'seen'] as const;
export type Vote = (typeof votes)[number];
export interface Film {
  id: string;
  title: string;
  minutes: number;
  genres: string[];
  year: number;
  rating: number;
  seen: boolean;
  saved: boolean;
  image: string;
  overview: string;
  trailer: string;
  cast: string[];
}
export type Card = Omit<Film, 'id' | 'saved' | 'seen'>;
export interface Preferences {
  mood: string;
  likes: string[];
  veto: string[];
  max: number;
  until: string;
  unseen: boolean;
}
export function blank(): Preferences {
  return { mood: '', likes: [], veto: [], max: 0, until: '', unseen: false };
}
interface Guest {
  key: string;
  socket: string;
  name: string;
  avatar: string;
  ready: boolean;
  prefs: Preferences;
  votes: Vote[];
  pick: number | null;
}
type Stage = 'lobby' | 'loading' | 'swipe' | 'final' | 'duel' | 'result' | 'empty';
export type View = {
  stage: Stage;
  mode: Mode;
  genres: string[];
  name: string;
  avatar: string;
  ready: boolean;
  prefs: Preferences;
  index: number;
  total: number;
  boosted: boolean;
  waiting: boolean;
  options: number[];
  round: number;
  winner: number;
  count: number;
  deck?: Card[];
};
const clean = (x: unknown, n = 70) => (typeof x === 'string' ? x.trim().slice(0, n) : '');
const strings = (x: unknown, max: number) =>
  Array.isArray(x)
    ? x
        .slice(0, max)
        .map((v) => clean(v))
        .filter(Boolean)
    : [];
const number = (x: unknown, max: number) => (typeof x === 'number' && x > 0 && x <= max ? x : 0);
export function parseFilms(raw: unknown): Film[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const films: Film[] = [];
  for (const item of raw.slice(0, 1000)) {
    if (
      typeof item?.id !== 'string' ||
      !item.id ||
      item.id.length > 512 ||
      /[\\/\x00-\x1f]/.test(item.id) ||
      seen.has(item.id) ||
      !clean(item.title) ||
      ['.', '..'].includes(item.id)
    )
      continue;
    seen.add(item.id);
    films.push({
      id: item.id,
      title: clean(item.title, 160),
      minutes: Math.ceil(number(item.minutes, 1440)),
      genres: strings(item.genres, 20),
      year: number(item.year, 3000),
      rating: number(item.rating, 10),
      saved: item.saved === true,
      seen: item.seen === true,
      overview: clean(item.overview, 1200),
      cast: strings(item.cast, 4),
      image:
        typeof item.image === 'string' &&
        item.image.length <= 256000 &&
        /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(item.image)
          ? item.image
          : '',
      trailer:
        typeof item.trailer === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(item.trailer) ? item.trailer : '',
    });
  }
  return films;
}
function card(film: Film): Card {
  const { title, minutes, genres, year, rating, image, overview, trailer, cast } = film;
  return { title, minutes, genres, year, rating, image, overview, trailer, cast };
}
export function duration(minutes: number) {
  return minutes ? t('{0} min', [minutes]) : t('Runtime unknown');
}
export function endTime(minutes: number) {
  return new Date(Date.now() + minutes * 60000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
export function movieFilter(prefs: Preferences[], now = new Date()) {
  const banned = new Set(prefs.flatMap((p) => p.veto));
  const exclude = prefs.some((p) => p.unseen);
  let limit = Infinity;
  for (const p of prefs) {
    if (p.max) limit = Math.min(p.max, limit);
    if (p.until) {
      const [h, m] = p.until.split(':').map(Number);
      const remaining = (h * 60 + m - now.getHours() * 60 - now.getMinutes() + 1440) % 1440;
      limit = Math.min(remaining, limit);
    }
  }
  return (f: Film) =>
    !(exclude && f.seen) &&
    !f.genres.some((g) => banned.has(g)) &&
    (limit === Infinity || (f.minutes > 0 && f.minutes <= limit));
}
export function selectMovies(pool: Film[], prefs: Preferences[], now = new Date()) {
  // Hard limits always win. Reward overlap, with a small bonus for variety and saved titles.
  const ranked = pool.filter(movieFilter(prefs, now)).map((f) => {
    const score = prefs.reduce((sum, p) => {
      const wants = moods[p.mood as keyof typeof moods] ?? [];
      return (
        sum +
        Number(f.genres.some((g) => p.likes.includes(g))) * 3 +
        Number(f.genres.some((g) => wants.includes(g.toLowerCase()))) * 2
      );
    }, 0);
    return { f, score: score + (f.saved ? 0.6 : 0) + f.rating / 20 + Math.random() };
  });
  const result: Film[] = [];
  while (ranked.length && result.length < 15) {
    ranked.sort((a, b) => b.score - a.score);
    const next = ranked.shift()!.f;
    result.push(next);
    for (const entry of ranked)
      if (next.genres.length && next.genres[0] === entry.f.genres[0]) entry.score -= 0.35;
  }
  return result;
}

export class Game {
  guests: Guest[] = [];
  stage: Stage = 'lobby';
  mode: Mode = 'Classic';
  deck: Film[] = [];
  options: number[] = [];
  round = 0;
  winner = -1;
  matches: number[] = [];
  private queue: number[] = [];
  private removed = new Set<string>();
  constructor(public genres: string[]) {}
  get ready() {
    return this.guests.length >= 2 && this.guests.every((p) => p.ready && p.socket);
  }
  get progress() {
    if (!this.guests.length) return 0;
    return (
      this.guests.reduce(
        (n, p) => n + (this.stage === 'swipe' ? p.votes.length / this.deck.length : Number(p.pick !== null)),
        0,
      ) / this.guests.length
    );
  }
  reset() {
    this.stage = 'lobby';
    this.options = [];
    this.queue = [];
    this.deck = [];
    this.matches = [];
    this.winner = -1;
    this.round++;
    for (const guest of this.guests) {
      guest.ready = false;
      guest.votes = [];
      guest.pick = null;
    }
  }
  start(deck: Film[]) {
    this.deck = deck;
    if (!deck.length) {
      this.stage = 'empty';
      return;
    }
    if (this.mode === 'Tournament' && deck.length > 1) {
      this.stage = 'duel';
      this.queue = deck.map((_, i) => i);
      this.nextDuel();
    } else this.stage = 'swipe';
  }
  private nextDuel() {
    this.round++;
    for (const p of this.guests) p.pick = null;
    this.options = this.queue.splice(0, 2);
  }
  disconnect(socket: string) {
    const guest = this.guests.find((g) => g.socket === socket);
    if (guest) guest.socket = '';
  }
  remove(key: string) {
    this.guests = this.guests.filter((p) => p.key !== key);
    this.removed.add(key);
    if (this.stage !== 'lobby') this.reset();
  }
  // Socket identity comes exclusively from the relay. The random key restores one seat.
  receive(socket: string, action: Record<string, unknown>) {
    let p = this.guests.find((g) => g.socket === socket);
    if (action.type === 'hello' && !p) {
      const key = clean(action.key);
      if (!/^[a-f0-9]{32}$/.test(key) || this.removed.has(key)) return 'closed';
      p = this.guests.find((g) => g.key === key);
      if (p) {
        p.socket = socket;
        return;
      }
      if (this.stage !== 'lobby' || this.guests.length >= 8) return 'closed';
      if (!clean(action.name, 16)) return 'join';
      this.guests.push({
        socket,
        key,
        name: clean(action.name, 16),
        avatar: avatars.find((a) => a === action.avatar) ?? avatars[0],
        ready: false,
        prefs: blank(),
        votes: [],
        pick: null,
      });
      return;
    }
    if (!p) return 'closed';
    if (this.stage === 'lobby') {
      if (action.type === 'edit') p.ready = false;
      if (action.type === 'ready') {
        p.prefs = {
          mood: Object.keys(moods).find((m) => m === action.mood) ?? '',
          likes: strings(action.likes, 50).filter((g) => this.genres.includes(g)),
          veto: strings(action.veto, 50).filter((g) => this.genres.includes(g)),
          max: number(action.max, 360),
          until: /^([01]\d|2[0-3]):[0-5]\d$/.test(clean(action.until)) ? clean(action.until) : '',
          unseen: action.unseen === true,
        };
        p.ready = true;
      }
      return;
    }
    if (action.round !== this.round) return;
    if (this.stage === 'swipe') {
      if (action.index !== p.votes.length) return;
      if (action.type === 'undo') {
        p.votes.pop();
        return;
      }
      const vote = votes.find((v) => v === action.vote);
      if (
        action.type !== 'vote' ||
        !vote ||
        p.votes.length >= this.deck.length ||
        (vote === 'super' && p.votes.includes('super'))
      )
        return;
      p.votes.push(vote);
      this.rank();
      if (this.mode === 'Quick Match' && this.matches.length) this.finish(this.matches[0]);
      else if (this.guests.every((g) => g.votes.length === this.deck.length)) {
        if (!this.matches.length) this.stage = 'empty';
        else if (this.matches.length === 1) {
          this.finish(this.matches[0]);
        } else {
          this.options = this.matches.slice(0, 3);
          this.stage = 'final';
          this.round++;
        }
      }
    } else if (
      (this.stage === 'final' || this.stage === 'duel') &&
      action.type === 'pick' &&
      p.pick === null
    ) {
      const pick = this.options.find((i) => i === action.pick);
      if (pick === undefined) return;
      p.pick = pick;
      if (this.guests.some((g) => g.pick === null)) return;
      const tally = (index: number) => this.guests.filter((g) => g.pick === index).length;
      const win = [...this.options].sort((a, b) => tally(b) - tally(a))[0];
      if (this.stage === 'final' || !this.queue.length) this.finish(win);
      else {
        this.queue.push(win);
        this.nextDuel();
      }
    }
  }
  private rank() {
    const scores = { no: -1, seen: -1, maybe: 0, yes: 2, super: 4 };
    this.matches = this.deck
      .map((_, i) => {
        const points = this.guests.map((g) => scores[g.votes[i]] ?? -1);
        const min = Math.min(...points);
        const total = points.reduce((a, b) => a + b, 0);
        return { i, score: min >= 2 ? total + 100 : min >= 0 && this.mode === 'Classic' ? total : 0 };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.i);
  }
  private finish(index: number) {
    this.winner = index;
    this.stage = 'result';
  }
  view(socket: string, includeDeck = false): View | undefined {
    const p = this.guests.find((g) => g.socket === socket);
    if (!p) return;
    return {
      stage: this.stage,
      mode: this.mode,
      genres: this.stage === 'lobby' ? this.genres : [],
      name: p.name,
      avatar: p.avatar,
      ready: p.ready,
      prefs: p.prefs,
      index: p.votes.length,
      total: this.deck.length,
      boosted: p.votes.includes('super'),
      waiting: p.pick !== null,
      options: this.options,
      round: this.round,
      winner: this.winner,
      count: this.guests.length,
      deck: includeDeck ? this.deck.map(card) : undefined,
    };
  }
}
