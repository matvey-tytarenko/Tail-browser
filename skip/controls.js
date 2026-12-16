(() => {
  const rezka = /(^|\.)rezka\.ag$/.test(location.hostname);
  const playerSelector = '#cdnplayer, #player, [id^="playerjs"], .video-js, .plyr, .jwplayer';
  const nextLabel = /^(?:следующ(?:ая серия|ий эпизод)|next episode)[.!→» ]*$/i;
  const introLabel = /^(?:пропустить (?:опенинг|вступление|заставку)|skip (?:intro|opening))[.!→» ]*$/i;
  const introChapter = /^(?:опенинг|вступление|заставка|intro|opening)(?:\s*\d+)?$/i;
  const episodeSelectors = ['[data-episode]', '[data-episode-id]', '.episode-item', '[role="tab"]'];
  const episodeLabel = /^(?:серия\s*)?\d+(?:\s*серия)?$/i;
  const command = 'series-buttons:next';
  const overlay = document.createElement('div');
  overlay.id = 'series-buttons';
  overlay.hidden = true;

  const skip = document.createElement('button');
  skip.type = 'button';
  skip.textContent = 'Пропустить опенинг';

  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Следующая серия';

  const message = document.createElement('span');
  const status = document.createElement('output');
  message.hidden = true;
  status.setAttribute('role', 'status');
  message.append(status);
  overlay.append(skip, next, message);

  let media;
  let player;
  let messageTimer;
  let timingKey;
  let episodeKey;
  let intro;
  let timingRevision = 0;
  let catalogKey;
  let catalogId;
  let detectedId;
  let lookupKey;
  let databaseIntro;
  let lookupResult;
  let lookupRequest;
  let playerClock = {};
  let frameClock = {};
  let frame;
  let frameOrigin;
  let pageUrl = window === window.top ? location.href : document.referrer;

  function currentEpisode() {
    if (rezka) {
      const active = document.querySelector('.b-simple_episode__item.active');
      const episode = active?.dataset.episode_id || active?.dataset.id;
      const season = active?.dataset.season_id ||
        document.querySelector('.b-simple_season__item.active')?.dataset.tab_id;
      if (episode && season) return `s${season}-e${episode}`;
      const match = pageUrl.match(/#s:(\d+)-e:(\d+)/);
      return match ? `s${match[1]}-e${match[2]}` : undefined;
    }

    for (const selector of episodeSelectors) {
      const active = document.querySelector(
        `${selector}:is(.active, .selected, [aria-current="true"], [aria-selected="true"])`
      );
      if (!active) continue;
      const label = active.textContent.trim();
      const id = active.dataset.episode || active.dataset.episodeId;
      if (id || episodeLabel.test(label)) return id || label.match(/\d+/)[0];
    }

    if (player) {
      player.dispatchEvent(new Event('series-buttons:episode', { bubbles: true }));
      const id = player.getAttribute('data-series-buttons-episode');
      if (id) return id;
    }
    return undefined;
  }

  function loadTiming(force = false) {
    const key = pageUrl && seriesTimingKey(pageUrl);
    const episode = currentEpisode();
    const perEpisode = seriesEpisodeTimingKey(key, episode);
    if (!force && key === timingKey && perEpisode === episodeKey) return;
    if (!force) {
      intro = undefined;
      catalogId = undefined;
      databaseIntro = undefined;
      lookupKey = undefined;
      lookupResult = undefined;
      lookupRequest = undefined;
    }
    timingKey = key;
    episodeKey = perEpisode;
    catalogKey = seriesCatalogKey(key, episode);
    detectedId = undefined;
    if (catalogKey && (!rezka || /^s1-/.test(episode))) {
      const ids = new Set(Array.from(document.querySelectorAll('a[href*="myanimelist.net/anime/"]'),
        link => seriesMalId(link.href)).filter(Boolean));
      if (ids.size === 1) detectedId = ids.values().next().value;
    }
    const revision = ++timingRevision;
    if (key) chrome.storage.local.get([key, perEpisode, catalogKey].filter(Boolean)).then(values => {
      if (revision !== timingRevision) return;
      intro = values[perEpisode] || values[key];
      catalogId = values[catalogKey] || detectedId;
      refresh();
    });
  }

  function loadDatabaseIntro(retry = false) {
    const episode = Number(currentEpisode()?.match(/^(?:s\d+-e)?(\d+)$/)?.[1]);
    const duration = media?.duration;
    const key = catalogId && episode && Number.isFinite(duration) && duration > 0
      ? `${catalogId}:${episode}:${duration.toFixed(3)}` : undefined;
    if (lookupKey === key && !(retry && lookupResult?.status === 'unavailable')) return lookupRequest;
    lookupKey = key;
    databaseIntro = undefined;
    lookupResult = undefined;
    lookupRequest = undefined;
    if (!key) return;
    lookupRequest = chrome.runtime.sendMessage({
      type: 'series-buttons:aniskip',
      id: catalogId,
      episode,
      duration
    }).catch(() => ({ status: 'unavailable' })).then(result => {
      if (lookupKey !== key) return;
      lookupResult = { ...result, episode, duration };
      databaseIntro = result?.timing;
      refresh();
      return lookupResult;
    });
    return lookupRequest;
  }

  function readPlayerClock() {
    if (Number.isFinite(media?.duration) && media.duration > 0) {
      return { time: media.currentTime, duration: media.duration };
    }
    if (player && player !== frame) {
      player.dispatchEvent(new Event('series-buttons:clock', { bubbles: true }));
      const state = player.getAttribute('data-series-buttons-clock');
      if (state) {
        const [time, duration] = state.split(' ').map(Number);
        if (Number.isFinite(time) && Number.isFinite(duration) && duration > 0) return { time, duration };
      }
    }
    return frameClock;
  }

  function updatePlayerFrame() {
    const candidate = player?.matches('iframe') ? player : player?.querySelector('iframe');
    const origin = candidate?.src && new URL(candidate.src).origin;
    if (candidate === frame && origin === frameOrigin) return;
    frame = candidate;
    frameOrigin = origin;
    frameClock = {};
    requestFrameClock();
  }

  function requestFrameClock() {
    if (!frameOrigin || !/^https?:\/\//.test(frameOrigin)) return;
    frame?.contentWindow?.postMessage({ api: 'time' }, frameOrigin);
    frame?.contentWindow?.postMessage({ api: 'duration' }, frameOrigin);
  }

  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== frameOrigin) return;
    const { event: kind, answer } = event.data || {};
    if ((kind !== 'time' && kind !== 'duration') ||
        (typeof answer !== 'number' && typeof answer !== 'string') || answer === '') return;
    const seconds = Number(answer);
    if (!Number.isFinite(seconds) || seconds < 0) return;
    frameClock[kind] = seconds;
    refresh();
  });

  function openingChapter() {
    for (const track of media?.textTracks || []) {
      if (track.kind !== 'chapters') continue;
      if (track.mode === 'disabled') track.mode = 'hidden';
      for (const cue of track.cues || []) {
        if (introChapter.test(cue.text?.trim()) && cue.endTime > cue.startTime) {
          return { start: cue.startTime, end: cue.endTime };
        }
      }
    }
    return undefined;
  }

  function visible(element) {
    if (!element?.getClientRects().length) return false;
    if (element.checkVisibility && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      return false;
    }
    const style = getComputedStyle(element);
    return style.visibility === 'visible' && style.opacity !== '0';
  }

  function showMessage(text) {
    status.textContent = text;
    message.hidden = false;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => {
      message.hidden = true;
      status.textContent = '';
    }, 3500);
  }

  function findControl(root, pattern) {
    return Array.from(root.querySelectorAll('button, a, [role="button"], [title], [aria-label]'))
      .find(element => !overlay.contains(element) && visible(element) &&
        !element.matches(':disabled, [aria-disabled="true"]') &&
        [element.getAttribute('aria-label'), element.title, element.textContent]
          .some(label => label && pattern.test(label.trim())));
  }

  function followingItem(active, selector) {
    if (!active) return undefined;
    const items = Array.from(active.parentElement.children).filter(item => item.matches(selector));
    return items[items.indexOf(active) + 1];
  }

  function nextRezkaEpisode() {
    const active = document.querySelector('.b-simple_episode__item.active');
    const episode = followingItem(active, '.b-simple_episode__item');
    if (episode) return episode;
    const season = document.querySelector('.b-simple_season__item.active');
    return active ? followingItem(season, '.b-simple_season__item') : undefined;
  }

  function nextListedEpisode() {
    for (const selector of episodeSelectors) {
      const active = document.querySelector(
        `${selector}:is(.active, .selected, [aria-current="true"], [aria-selected="true"])`
      );
      const candidate = followingItem(active, selector);
      if (visible(candidate) &&
          (selector !== '[role="tab"]' ||
            [active, candidate].every(item => episodeLabel.test(item.textContent.trim())))) {
        return candidate;
      }
    }
    const explicit = document.querySelector('a[rel="next"]');
    return visible(explicit) ? explicit : undefined;
  }

  skip.addEventListener('click', () => {
    const nativeSkip = player && findControl(player, introLabel);
    if (nativeSkip) {
      nativeSkip.click();
      return;
    }
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) {
      showMessage('Сначала запусти видео');
      return;
    }
    const timing = openingChapter() || intro || databaseIntro;
    if (timing && media.currentTime >= timing.start && media.currentTime < timing.end) {
      media.currentTime = Math.min(timing.end, media.duration);
      refresh();
    }
  });

  next.addEventListener('click', () => {
    const target = rezka ? nextRezkaEpisode() : nextListedEpisode();
    const nativeNext = target || (player && findControl(player, nextLabel)) ||
      findControl(document, nextLabel);
    if (nativeNext) {
      nativeNext.click();
      return;
    }
    if (!rezka && player && !player.dispatchEvent(new Event(command, { bubbles: true, cancelable: true }))) {
      return;
    }
    if (!rezka && frame?.contentWindow && Number.isFinite(frameClock.duration) && frameClock.duration > 0) {
      frame.contentWindow.postMessage({ api: 'next' }, frameOrigin);
      return;
    }
    showMessage('Следующая серия не найдена');
  });

  for (const type of ['pointerdown', 'mousedown', 'dblclick', 'click']) {
    overlay.addEventListener(type, event => event.stopPropagation());
  }

  function placeOverlay() {
    if (window === window.top) pageUrl = location.href;
    const fullscreen = document.fullscreenElement;
    const scope = fullscreen || document;
    const videos = fullscreen?.matches('video') ? [fullscreen] : scope.querySelectorAll('video');
    const candidates = Array.from(videos)
      .filter(video => visible(video) && video.getBoundingClientRect().width >= 180);
    if (!media?.isConnected || !candidates.includes(media) || media.paused) {
      media = candidates.find(video => !video.paused) ||
        candidates.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
    }
    player = media?.closest(playerSelector) || media?.parentElement ||
      Array.from(scope.querySelectorAll(playerSelector)).find(visible);
    updatePlayerFrame();
    playerClock = readPlayerClock();
    loadTiming();
    const rect = (media || player)?.getBoundingClientRect();
    const localIntro = openingChapter() || intro;
    if (!localIntro) loadDatabaseIntro();
    const buttons = seriesButtonVisibility(playerClock.time, playerClock.duration, localIntro || databaseIntro,
      Boolean(player && findControl(player, introLabel)));
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) {
      buttons.skip = Boolean(player && findControl(player, introLabel));
    }
    skip.hidden = !buttons.skip;
    next.hidden = !buttons.next;

    if ((!buttons.skip && !buttons.next && message.hidden) ||
        !rect || rect.width < 180 || rect.height < 95 ||
        rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth ||
        fullscreen?.matches('video, iframe')) {
      overlay.hidden = true;
      return;
    }

    const parent = fullscreen || document.body;
    if (overlay.parentElement !== parent) parent.append(overlay);
    overlay.style.top = `${Math.max(rect.top + 10, 4)}px`;
    overlay.style.right = `${Math.max(innerWidth - rect.right + 10, 4)}px`;
    overlay.style.maxWidth = `${Math.min(rect.right, innerWidth) - Math.max(rect.left, 0) - 20}px`;
    overlay.hidden = false;
  }

  setInterval(() => {
    if (!player || (Number.isFinite(media?.duration) && media.duration > 0)) return;
    requestFrameClock();
    refresh();
  }, 750);

  let pending = false;
  function refresh() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      placeOverlay();
    });
  }

  const observer = new MutationObserver(refresh);
  observer.observe(document.body, { childList: true, subtree: true });
  for (const type of ['scroll', 'resize', 'fullscreenchange', 'loadedmetadata', 'durationchange',
    'load', 'play', 'timeupdate', 'seeking', 'emptied', 'popstate', 'hashchange']) {
    window.addEventListener(type, refresh, { capture: true, passive: true });
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes[timingKey] || changes[episodeKey] || changes[catalogKey])) loadTiming(true);
  });
  chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (request.type === 'series-buttons:next-status') {
      const { time, duration } = playerClock;
      if (Number.isFinite(time) && Number.isFinite(duration) && duration > 0) {
        reply({ time, appearsAt: Math.max(0, duration - 90), visible: !overlay.hidden && !next.hidden });
      }
      return;
    }
    if (request.type === 'series-buttons:aniskip-status') {
      const report = async () => {
        const episode = currentEpisode();
        const key = seriesCatalogKey(timingKey, episode);
        if (!key) return { status: 'episode' };
        const saved = await chrome.storage.local.get(key);
        if (key !== catalogKey) return { status: 'episode' };
        catalogId = saved[key] || detectedId;
        if (!catalogId) return { status: 'unlinked' };
        if (!Number.isFinite(media?.duration) || media.duration <= 0) return { status: 'video' };
        const result = await loadDatabaseIntro(true);
        return result || { status: 'episode' };
      };
      if (media || window === window.top) {
        report().then(reply, () => reply({ status: 'unavailable' }));
        return true;
      }
      return;
    }
    if (request.type !== 'series-buttons:timestamp') return;
    if (request.url) pageUrl = request.url;
    loadTiming();
    const episode = currentEpisode();
    if ((media && Number.isFinite(media.duration)) || episode) {
      reply({ time: media?.currentTime, episode, detectedId });
    }
  });
  refresh();
})();
