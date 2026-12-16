(async () => {
  const form = document.querySelector('#manual');
  const start = document.querySelector('#start');
  const end = document.querySelector('#end');
  const scope = document.querySelector('#scope');
  const status = document.querySelector('#status');
  try {
    const tab = location.hash ? JSON.parse(decodeURIComponent(location.hash.slice(1))) : null;
    const key = tab?.url && seriesTimingKey(tab.url);
    if (!key) {
      status.textContent = 'Открой страницу сериала на HDrezka или Dream Cast.';
      return;
    }

    document.querySelector('#title').textContent = tab.title || new URL(tab.url).hostname;
    const nextStatus = document.querySelector('#next-status');
    chrome.tabs.sendMessage(tab.id, { type: 'series-buttons:next-status' }).then(result => {
      nextStatus.textContent = result?.visible
        ? 'Кнопка «Следующая серия» показана на плеере.'
        : Number.isFinite(result?.appearsAt) && result.time < result.appearsAt
          ? `«Следующая серия» появится с ${seriesTimeLabel(Math.ceil(result.appearsAt))}.`
          : 'Кнопка «Следующая серия» не видна. Проверь в обычном режиме плеера после запуска видео.';
      nextStatus.hidden = false;
    }).catch(() => {
      nextStatus.textContent = 'Плеер ещё не сообщил время серии.';
      nextStatus.hidden = false;
    });
    const readPlayer = () => chrome.tabs.sendMessage(tab.id, {
      type: 'series-buttons:timestamp',
      url: tab.url
    });
    const player = await readPlayer().catch(() => undefined);
    const episodeKey = seriesEpisodeTimingKey(key, player?.episode);
    const catalogKey = seriesCatalogKey(key, player?.episode);
    const catalogStatus = document.querySelector('#catalog-status');
    const check = document.querySelector('#check-catalog');

    async function checkCatalog() {
      check.disabled = true;
      catalogStatus.textContent = 'Проверяю базы опенингов…';
      try {
        const result = await chrome.tabs.sendMessage(tab.id, { type: 'series-buttons:aniskip-status' });
        const timing = result?.timing;
        const episode = result?.episode;
        const duration = Number.isFinite(result?.duration) ? seriesTimeLabel(result.duration) : '';
        const messages = {
          found: timing ? `Серия ${episode}. Опенинг ${seriesTimeLabel(timing.start)}–${seriesTimeLabel(timing.end)} · ${result.source}.` : '',
          missing: `Серия ${episode} (${duration}). AniSkip и TheIntroDB не нашли подходящую отметку.`,
          episode: 'Номер серии пока не определён.',
          unlinked: 'Привяжи ссылку MyAnimeList для этого сезона.',
          video: 'Запусти серию, чтобы плеер сообщил длительность.',
          unavailable: 'Одна из баз или сервис сопоставления не отвечает. Можно повторить проверку.'
        };
        catalogStatus.textContent = messages[result?.status] || messages.unavailable;
      } catch {
        catalogStatus.textContent = 'Плеер недоступен. Обнови страницу и запусти серию.';
      } finally {
        check.disabled = false;
      }
    }

    check.addEventListener('click', checkCatalog);
    if (catalogKey) {
      const catalogForm = document.querySelector('#catalog');
      const field = document.querySelector('#mal');
      const cachedId = (await chrome.storage.local.get(catalogKey))[catalogKey];
      field.value = cachedId || player?.detectedId || '';
      catalogForm.hidden = false;
      catalogForm.addEventListener('submit', async event => {
        event.preventDefault();
        const id = seriesMalId(field.value);
        if (field.value.trim() && !id) {
          status.textContent = 'Введи ссылку на аниме в MyAnimeList или числовой ID.';
          return;
        }
        try {
          if (id) await chrome.storage.local.set({ [catalogKey]: id });
          else await chrome.storage.local.remove(catalogKey);
          field.value = id || player?.detectedId || '';
          status.textContent = id ? 'Привязка сохранена.' : 'Ручная привязка удалена.';
        } catch {
          status.textContent = 'Не удалось сохранить привязку.';
        }
      });
    }
    const episodeOption = scope.querySelector('[value="episode"]');
    episodeOption.disabled = !episodeKey;
    if (!episodeKey) episodeOption.textContent = 'Серия пока не определена';

    function showTiming(timing) {
      start.value = timing ? seriesTimeLabel(timing.start) : '';
      end.value = timing ? seriesTimeLabel(timing.end) : '';
    }

    const saved = await chrome.storage.local.get(episodeKey ? [key, episodeKey] : [key]);
    const selectedKey = () => scope.value === 'episode' ? episodeKey : key;
    if (saved[episodeKey]) scope.value = 'episode';
    const showSelected = () => showTiming(saved[selectedKey()] ||
      (scope.value === 'episode' ? saved[key] : undefined));
    showSelected();
    scope.addEventListener('change', () => {
      status.textContent = '';
      showSelected();
    });
    form.hidden = false;

    for (const button of form.querySelectorAll('.capture')) {
      button.addEventListener('click', async () => {
        try {
          const result = await readPlayer();
          if (!Number.isFinite(result?.time)) throw new Error();
          const time = button.dataset.for === 'start' ? Math.floor(result.time) : Math.ceil(result.time);
          document.getElementById(button.dataset.for).value = seriesTimeLabel(time);
          status.textContent = '';
        } catch {
          status.textContent = 'Запусти видео или введи время вручную.';
        }
      });
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const startTime = seriesTime(start.value);
      const endTime = seriesTime(end.value);
      if (!Number.isSafeInteger(startTime) || !Number.isSafeInteger(endTime) || endTime <= startTime) {
        status.textContent = 'Укажи начало и конец. Конец должен быть позже начала.';
        return;
      }
      try {
        const target = selectedKey();
        const timing = { start: startTime, end: endTime };
        await chrome.storage.local.set({ [target]: timing });
        saved[target] = timing;
        status.textContent = target === episodeKey ? 'Сохранено для текущей серии.' : 'Сохранено для тайтла.';
      } catch {
        status.textContent = 'Не удалось сохранить отметки.';
      }
    });

    document.querySelector('#reset').addEventListener('click', async () => {
      try {
        const target = selectedKey();
        await chrome.storage.local.remove(target);
        delete saved[target];
        showSelected();
        status.textContent = 'Отметки удалены.';
      } catch {
        status.textContent = 'Не удалось удалить отметки.';
      }
    });
  } catch {
    status.textContent = 'Не удалось открыть настройки. Обнови страницу сериала.';
  }
})();
