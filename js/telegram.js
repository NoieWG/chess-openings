/* Обёртка над Telegram WebApp API с безопасным fallback для обычного браузера. */
(function () {
  'use strict';
  const tg = window.Telegram && window.Telegram.WebApp;
  const inTelegram = !!(tg && tg.initData);
  const atLeast = (v) => !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v));
  let backHandler = null;

  const TG = {
    inTelegram,
    raw: tg,

    init() {
      if (!inTelegram) { document.documentElement.classList.add('no-tg'); return; }
      try {
        tg.ready();
        tg.expand();
        if (atLeast('7.7') && tg.disableVerticalSwipes) tg.disableVerticalSwipes(); // чтобы свайп по доске не закрывал приложение
        if (atLeast('6.1')) {
          const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
          if (bg) { tg.setHeaderColor('bg_color'); tg.setBackgroundColor(bg); }
        }
      } catch (e) { /* старые клиенты */ }
    },

    /** kind: light|medium|heavy|success|error|warning|select */
    haptic(kind) {
      if (!inTelegram || !tg.HapticFeedback || !atLeast('6.1')) return;
      try {
        if (kind === 'success' || kind === 'error' || kind === 'warning') tg.HapticFeedback.notificationOccurred(kind);
        else if (kind === 'select') tg.HapticFeedback.selectionChanged();
        else tg.HapticFeedback.impactOccurred(kind || 'light');
      } catch (e) {}
    },

    /** Нативная кнопка «Назад» Telegram. Возвращает true, если используется нативная кнопка. */
    setBack(handler) {
      if (!inTelegram || !atLeast('6.1')) return false;
      try {
        if (backHandler) tg.BackButton.offClick(backHandler);
        backHandler = handler || null;
        if (handler) { tg.BackButton.onClick(handler); tg.BackButton.show(); }
        else tg.BackButton.hide();
        return true;
      } catch (e) { return false; }
    },

    userName() {
      const u = inTelegram && tg.initDataUnsafe && tg.initDataUnsafe.user;
      return u ? u.first_name : null;
    }
  };

  window.TG = TG;
})();
