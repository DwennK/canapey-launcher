// Read the active Silo profile inside its own window. Never export session headers.
(() => {
  const request = window.fetch.bind(window);
  let session;
  function profile() {
    return sessionStorage.getItem('silo-profile-scope') === 'tab'
      ? sessionStorage.getItem('silo-tab-profile:profile_id')
      : localStorage.getItem('profile_id');
  }
  window.fetch = function (input, init) {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (url.origin === location.origin && url.pathname.startsWith('/api/v2/')) {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      const id = headers.get('X-Profile-Id');
      if (id && id === profile() && headers.has('Authorization')) {
        // Forward only Silo's authentication and profile headers on our same-origin reads.
        const scoped = new Headers();
        for (const name of ['Authorization', 'X-Profile-Id', 'X-Profile-Token', 'X-Silo-Client-Family',
          'X-Silo-Device-Id', 'X-Silo-Device-Name', 'X-Silo-Device-Platform']) {
          if (headers.has(name)) scoped.set(name, headers.get(name));
        }
        session = { id, headers: scoped, epoch: localStorage.getItem('silo-profile-epoch') };
      }
    }
    return request(input, init);
  };

  async function thumbnail(path, signal, portrait = false) {
    if (!path) return '';
    try {
      const url = new URL(path, location.href);
      if (url.origin !== location.origin && url.protocol !== 'https:') return '';
      const response = await request(url, {
        signal, credentials: 'same-origin', referrerPolicy: 'no-referrer', redirect: 'error',
      });
      if (!response.ok) return '';
      const bitmap = await createImageBitmap(await response.blob());
      try {
        const canvas = document.createElement('canvas');
        canvas.width = portrait ? 360 : 480;
        canvas.height = portrait ? 540 : 270;
        const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
        const w = bitmap.width * scale, h = bitmap.height * scale;
        canvas.getContext('2d').drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        return canvas.toDataURL('image/jpeg', 0.8);
      } finally { bitmap.close(); }
    } catch { return ''; }
  }

  function reader(timeout) {
    const active = session;
    const current = () => active && session.id === active.id && session.epoch === active.epoch && profile() === active.id &&
      active.epoch === localStorage.getItem('silo-profile-epoch') && localStorage.getItem('refresh_token');
    if (!current()) return null;
    const signal = AbortSignal.timeout(timeout);
    const read = async (path, body) => {
      if (!current()) throw Error('Profile changed');
      const headers = new Headers(session.headers);
      if (body) headers.set('Content-Type', 'application/json');
      const response = await request(path, {
        method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
        headers, redirect: 'error', signal, cache: 'no-store',
      });
      if (!response.ok) throw Object.assign(Error('Silo unavailable'), { status: response.status });
      return response.json();
    };
    let legacy = false;
    async function page(limit, cursor) {
      // Keep the cursor on the same API for the entire read.
      if (!legacy) {
        try {
          return await read('/api/v2/catalog/query', {
            source: 'query', type: 'movie', match: 'all', groups: [], limit, skip_total: true, cursor,
          });
        } catch (error) {
          if (cursor || ![404, 405, 501].includes(error.status)) throw error;
          legacy = true;
        }
      }
      const params = new URLSearchParams({ type: 'movie', limit: String(limit), skip_total: 'true', sort: 'random' });
      if (cursor) params.set('cursor', cursor);
      return read('/api/v2/catalog?' + params);
    }
    return { current, signal, read, page, id: active.id, epoch: active.epoch };
  }

  function failure(error) {
    if (error.status === 401 || error.status === 403) return 'sign-in';
    return error.name === 'TimeoutError' ? 'timeout' : 'unavailable';
  }

  window.canapeySiloStatus = async function () {
    const source = reader(6500);
    if (!source) return null;
    try {
      const result = await source.page(1);
      if (!source.current()) return null;
      return Array.isArray(result.items) ? 'connected' : 'unavailable';
    } catch (error) { return failure(error); }
  };

  let catalogue;
  window.canapeyMovies = async function (selection) {
    const source = reader(18000);
    if (!source) return null;
    const { read, current, signal, id, epoch } = source;
    if (!selection) {
      const movies = new Map();
      let cursor;
      for (let page = 0; page < 10; page++) {
        let result;
        try { result = await source.page(100, cursor); }
        catch (error) { return { error: failure(error) }; }
        if (!current()) return null;
        for (const item of result.items) {
          if (item.type !== 'movie' || !item.title || !item.content_id || item.user_state?.not_interested) continue;
          movies.set(item.content_id, {
            id: item.content_id, title: item.title, year: item.year, minutes: item.runtime,
            genres: item.genres, seen: !!item.user_state?.played,
            rating: item.rating_imdb || item.rating_tmdb, saved: !!item.user_state?.in_watchlist,
          });
        }
        cursor = result.page?.next_cursor;
        if (!cursor || !result.page.has_more) break;
      }
      catalogue = { id, epoch, movies, token: crypto.getRandomValues(new Uint32Array(4)).join('-') };
      return { token: catalogue.token, movies: [...movies.values()] };
    }
    const list = catalogue;
    const valid = () => current() && list && list === catalogue && list.id === id &&
      list.epoch === epoch && selection.token === list.token;
    if (!valid()) return null;
    const details = [];
    for (let i = 0; i < selection.ids.length; i += 5) {
      if (!valid()) return null;
      details.push(...await Promise.all(selection.ids.slice(i, i + 5).map(async key => {
        const movie = list.movies.get(key);
        if (!movie) return null;
        try {
          const item = await read('/api/v2/catalog/items/' + encodeURIComponent(key) + '?poster_width=360');
          if (item.type !== 'movie' || item.content_id !== key || !item.versions?.length) return null;
          const trailer = item.videos?.find(v => v.kind === 'trailer' && v.site?.toLowerCase() === 'youtube');
          return {
            ...movie, minutes: item.runtime || movie.minutes, genres: item.genres ?? movie.genres,
            seen: movie.seen || !!item.user_state?.played, overview: item.overview, cast: item.cast?.slice(0, 4).map(c => c.name),
            trailer: trailer?.site_key, image: await thumbnail(item.poster_url || item.backdrop_url, signal, true),
          };
        } catch { return null; }
      })));
    }
    return valid() ? details.filter(Boolean) : null;
  };

  window.canapeyContinueWatching = async function () {
    const source = reader(6500);
    if (!source) return null;
    const { current, signal, read } = source;
    const layout = await read('/api/v2/home/layout');
    const section = layout.sections.find(row => row.section_type === 'continue_watching');
    if (!section || !current()) return [];
    const row = await read('/api/v2/home/sections/' + encodeURIComponent(section.id) + '/items');
    const items = row.items.filter(item => typeof item?.content_id === 'string' && item.content_id);
    const cards = await Promise.all(items.slice(0, 5).map(async item => ({
      id: item.content_id, type: item.type, title: item.title, series: item.series_title ?? '',
      season: item.season_number ?? null, episode: item.episode_number ?? null,
      percent: item.item_source !== 'next_up' && item.position_seconds > 0 && item.duration_seconds > 0
        ? Math.max(1, Math.min(100, Math.round(100 * item.position_seconds / item.duration_seconds)))
        : 0,
      image: await thumbnail(item.backdrop_is_episode_still || !item.poster_is_episode_still
        ? item.backdrop_url || item.poster_url : item.poster_url || item.backdrop_url, signal),
    })));
    return current() ? cards : [];
  };
})();
