/* Прогресс пользователя: Telegram CloudStorage (синхронизируется между устройствами) + localStorage как запасной вариант. */
(function () {
  'use strict';
  const KEY = 'progress_v1';
  const tg = window.Telegram && window.Telegram.WebApp;
  const useCloud = !!(tg && tg.initData && tg.CloudStorage && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9'));

  function readLocal() {
    try { return JSON.parse(localStorage.getItem('chess_openings_' + KEY) || '{}'); } catch (e) { return {}; }
  }
  function writeLocal(obj) {
    try { localStorage.setItem('chess_openings_' + KEY, JSON.stringify(obj)); } catch (e) {}
  }

  window.ProgressStore = {
    load() {
      return new Promise((resolve) => {
        if (!useCloud) return resolve(readLocal());
        try {
          tg.CloudStorage.getItem(KEY, (err, val) => {
            if (err || !val) return resolve(readLocal());
            try { resolve(JSON.parse(val)); } catch (e) { resolve(readLocal()); }
          });
        } catch (e) { resolve(readLocal()); }
      });
    },
    save(obj) {
      writeLocal(obj);
      if (useCloud) { try { tg.CloudStorage.setItem(KEY, JSON.stringify(obj), () => {}); } catch (e) {} }
    }
  };
})();
