async function fetchDatabase(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function findAniSkipIntro(id, episode, duration) {
  const url = new URL(`https://api.aniskip.com/v2/skip-times/${id}/${episode}`);
  url.searchParams.set('types', 'op');
  url.searchParams.set('episodeLength', duration.toFixed(3));
  const data = await fetchDatabase(url);
  const options = Array.isArray(data?.results) ? data.results : [];
  const match = options
    .filter(item => item?.skipType === 'op' &&
      Number.isFinite(item.episodeLength) && Math.abs(item.episodeLength - duration) <= 3 &&
      validIntro(item.interval?.startTime, item.interval?.endTime, duration))
    .sort((a, b) => Math.abs(a.episodeLength - duration) - Math.abs(b.episodeLength - duration))[0];
  return match && { start: match.interval.startTime, end: match.interval.endTime };
}

function validIntro(start, end, duration) {
  return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start && end <= duration;
}

async function findTheIntroDbIntro(id, episode, duration) {
  const mapping = await fetchDatabase(`https://api.ani.zip/mappings?mal_id=${id}`);
  const entry = mapping?.episodes?.[episode];
  const tvdbId = entry?.tvdbShowId ?? mapping?.mappings?.thetvdb_id;
  if (![tvdbId, entry?.episodeNumber].every(value => Number.isSafeInteger(value) && value > 0) ||
      !Number.isSafeInteger(entry?.seasonNumber) || entry.seasonNumber < 0) return undefined;

  const url = new URL('https://api.theintrodb.org/v4/media');
  url.searchParams.set('tvdb_id', tvdbId);
  url.searchParams.set('season', entry.seasonNumber);
  url.searchParams.set('episode', entry.episodeNumber);
  url.searchParams.set('duration_ms', Math.round(duration * 1000));
  if (Number.isSafeInteger(entry.tvdbId) && entry.tvdbId > 0) {
    url.searchParams.set('tvdb_episode_id', entry.tvdbId);
  }
  const data = await fetchDatabase(url);
  const options = Array.isArray(data?.intro) ? data.intro : [];
  const match = options.find(item => item &&
    (item.start_ms === null || Number.isFinite(item.start_ms)) &&
    Number.isFinite(item.end_ms) &&
    validIntro((item.start_ms ?? 0) / 1000, item.end_ms / 1000, duration));
  return match && { start: (match.start_ms ?? 0) / 1000, end: match.end_ms / 1000 };
}

async function findDatabaseIntro(id, episode, duration) {
  let unavailable = false;
  for (const [source, findIntro] of [
    ['AniSkip', findAniSkipIntro],
    ['TheIntroDB', findTheIntroDbIntro]
  ]) {
    try {
      const timing = await findIntro(id, episode, duration);
      if (timing) return { status: 'found', source, timing };
    } catch {
      unavailable = true;
    }
  }
  return { status: unavailable ? 'unavailable' : 'missing' };
}

chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (request.type !== 'series-buttons:aniskip') return;
  const { id, episode, duration } = request;
  if (![id, episode].every(value => Number.isSafeInteger(value) && value > 0) ||
      !Number.isFinite(duration) || duration <= 0) return;

  findDatabaseIntro(id, episode, duration).then(reply);
  return true;
});
