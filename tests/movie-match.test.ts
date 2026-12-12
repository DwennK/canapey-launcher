import { describe, expect, it } from 'vitest';
import { blank, Game, parseFilms, selectMovies, type Mode, type Vote } from '../src/movie/game';

function films(n: number) {
  return parseFilms(
    Array.from({ length: n }, (_, i) => ({
      id: String(i),
      title: 'Title ' + i,
      minutes: 90,
      genres: ['Drama'],
    })),
  );
}
function room(mode: Mode = 'Classic', size = 2) {
  const game = new Game(['Drama', 'Comedy']);
  game.mode = mode;
  for (const name of ['a', 'b']) {
    game.receive(name, { type: 'hello', key: name.repeat(32), name });
    game.receive(name, { type: 'ready' });
  }
  expect(game.ready).toBe(true);
  game.start(films(size));
  return game;
}
const vote = (g: Game, s: string, v: Vote) =>
  g.receive(s, { type: 'vote', vote: v, index: g.view(s)!.index, round: g.round });
const pick = (g: Game, s: string, pick: number) => g.receive(s, { type: 'pick', pick, round: g.round });

describe('Movie Match', () => {
  it('respects every veto, watched flag and midnight cutoff, including unknown runtimes', () => {
    const pool = films(5);
    pool[1].minutes = 0;
    pool[2].minutes = 91;
    pool[3].genres = ['Comedy'];
    pool[4].seen = true;
    const prefs = [
      { ...blank(), likes: ['Comedy'], unseen: true },
      { ...blank(), until: '00:30', veto: ['Comedy'] },
    ];
    expect(selectMovies(pool, prefs, new Date(2026, 1, 1, 23))).toEqual([pool[0]]);
    expect(selectMovies(pool, [{ ...blank(), max: 80 }])).toEqual([]);
  });
  it('limits decks, validates metadata and promotes shared preferences', () => {
    const pool = films(60);
    pool[59].genres = ['Comedy'];
    const deck = selectMovies(pool, [{ ...blank(), likes: ['Comedy'], mood: 'Make me laugh' }]);
    expect(deck).toHaveLength(15);
    expect(deck[0].id).toBe('59');
    expect(
      parseFilms([
        { ...pool[0], image: 'https://remote.test', trailer: 'javascript:x' },
        pool[0],
        { ...pool[0], id: '../x' },
        null,
      ]),
    ).toEqual([pool[0]]);
  });
  it('rejects late joins, duplicate actions and stale rounds, restores only the same seat', () => {
    const game = room();
    vote(game, 'a', 'super');
    game.receive('a', { type: 'vote', vote: 'yes', round: game.round, index: 0 });
    vote(game, 'a', 'super');
    expect(game.view('a')?.index).toBe(1);
    expect(game.receive('late', { type: 'hello', key: 'c'.repeat(32), name: 'guest' })).toBe('closed');
    game.receive('new', { type: 'hello', key: 'a'.repeat(32) });
    game.disconnect('a');
    expect(game.view('a')).toBeUndefined();
    expect(game.view('new')?.boosted).toBe(true);
    game.receive('new', { type: 'undo', index: 1, round: game.round });
    expect(game.view('new')?.boosted).toBe(false);
    game.receive('new', { type: 'vote', index: 0, round: game.round - 1, vote: 'no' });
    expect(game.view('new')?.index).toBe(0);
    game.remove('a'.repeat(32));
    expect(game.stage).toBe('lobby');
    expect(game.receive('a', { type: 'hello', key: 'a'.repeat(32), name: 'guest' })).toBe('closed');
  });
  it('keeps Silo identifiers, watch state and other guests out of the phone view', () => {
    const game = room();
    vote(game, 'a', 'no');
    const view = game.view('b', true)!;
    expect(view).not.toHaveProperty('guests');
    expect(view).not.toHaveProperty('votes');
    expect(view.deck?.[0]).not.toHaveProperty('id');
    expect(view.deck?.[0]).not.toHaveProperty('seen');
    expect(view.deck?.[0]).not.toHaveProperty('saved');
    expect(game.view('b')?.deck).toBeUndefined();
    expect(view.index).toBe(0);
  });
  it('ends Quick Match on the first unanimous yes, never on a maybe', () => {
    const game = room('Quick Match', 3);
    vote(game, 'a', 'maybe');
    vote(game, 'b', 'yes');
    expect(game.stage).toBe('swipe');
    vote(game, 'b', 'super');
    vote(game, 'a', 'yes');
    expect(game.stage).toBe('result');
    expect(game.winner).toBe(1);
  });
  it('excludes no and seen, ranks unanimous votes first, breaks ties by rank', () => {
    const game = room('Classic', 4);
    for (const v of ['yes', 'no', 'seen', 'super'] as const) vote(game, 'a', v);
    for (const v of ['maybe', 'yes', 'yes', 'yes'] as const) vote(game, 'b', v);
    expect(game.options).toEqual([3, 0]);
    pick(game, 'a', 0);
    pick(game, 'a', 3);
    pick(game, 'b', 3);
    expect(game.winner).toBe(3);
  });
  it('never promotes a vetoed movie when everyone disagrees', () => {
    const game = room('Classic', 1);
    vote(game, 'a', 'super');
    vote(game, 'b', 'no');
    expect(game.stage).toBe('empty');
    expect(game.winner).toBe(-1);
  });
  it('plays a knockout bracket for odd decks and ignores outdated picks', () => {
    const game = room('Tournament', 5);
    const round = game.round;
    for (let i = 0; i < 4; i++) {
      const target = game.options[1];
      if (i) game.receive('a', { type: 'pick', pick: game.options[0], round });
      pick(game, 'b', target);
      pick(game, 'a', target);
      if (i === 3) expect(game.winner).toBe(target);
    }
    expect(game.stage).toBe('result');
  });
});
