// Service worker : vérifie régulièrement les favoris et prévient quand un prix cible est atteint.
importScripts('config.js');

const ALARM_NAME = 'prix-kc-check';
const CHECK_EVERY_MINUTES = 60;

function scheduleChecks() {
  chrome.alarms.create(ALARM_NAME, { delayInMinutes: 1, periodInMinutes: CHECK_EVERY_MINUTES });
}

chrome.runtime.onInstalled.addListener(() => { scheduleChecks(); checkPrices(); });
chrome.runtime.onStartup.addListener(() => { scheduleChecks(); checkPrices(); });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) checkPrices();
});

// Connexion / déconnexion : on rafraîchit immédiatement le badge.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.token) checkPrices();
});

// Le popup et le widget demandent une vérification après un ajout / une modification.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'prix-kc-refresh') {
    checkPrices().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  const { notificationUrls = {} } = await chrome.storage.local.get('notificationUrls');
  const url = notificationUrls[notificationId];
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(notificationId);
});

async function setBadge(count) {
  await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  if (count > 0) await chrome.action.setBadgeBackgroundColor({ color: '#1b7f61' });
}

async function checkPrices() {
  const { token, notified = {} } = await chrome.storage.local.get(['token', 'notified']);
  if (!token) {
    await setBadge(0);
    return;
  }

  const res = await prixKcApi('/api/favorites', { token });
  if (res.status === 401) {
    // Session expirée : on déconnecte proprement, le popup affichera l'écran de connexion.
    await chrome.storage.local.remove(['token', 'userEmail']);
    await setBadge(0);
    return;
  }
  if (!res.ok || !Array.isArray(res.data)) return;

  const reached = res.data.filter((fav) => fav.target_reached);
  const nextNotified = {};
  const { notificationUrls = {} } = await chrome.storage.local.get('notificationUrls');

  for (const fav of reached) {
    const key = String(fav.favorite_id);
    const price = Number(fav.current_price);
    const previous = notified[key];

    // On notifie la première fois que le seuil est atteint, puis seulement si le prix baisse encore.
    if (previous === undefined || price < previous) {
      const notificationId = `prix-kc-${key}`;
      notificationUrls[notificationId] = fav.url;
      chrome.notifications.create(notificationId, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: '🎯 Prix cible atteint',
        message: `${fav.title} est à ${formatPrice(price)} (alerte à ${formatPrice(fav.target_price)})${fav.is_on_sale ? ' · en solde' : ''}`,
        priority: 2
      });
    }
    nextNotified[key] = previous === undefined ? price : Math.min(previous, price);
  }

  // Les favoris repassés au-dessus du seuil sont oubliés : ils seront re-notifiés plus tard.
  await chrome.storage.local.set({ notified: nextNotified, notificationUrls });
  await setBadge(reached.length);
}
