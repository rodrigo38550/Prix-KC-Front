// Service worker : vérifie régulièrement les favoris et prévient quand un prix cible est atteint.
importScripts('config.js', 'shared/utils.js');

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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handlers = {
    // Après un ajout, une modification ou une suppression.
    'prix-kc-refresh': checkPrices,
    // Une page web n'a pas le droit d'ouvrir une page de l'extension : c'est au service worker de le faire.
    'prix-kc-open-history': () => openTab(`popup/graph.html?${message.query}`, sender.tab),
    'prix-kc-open-popup': () => openPopup(sender.tab)
  };
  const handler = handlers[message?.type];
  if (!handler) return false;
  handler().then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
  return true;
});

function openTab(path, nextTo) {
  return chrome.tabs.create({
    url: chrome.runtime.getURL(path),
    ...(nextTo && { index: nextTo.index + 1, openerTabId: nextTo.id })
  });
}

async function openPopup(tab) {
  try {
    await chrome.action.openPopup(tab && { windowId: tab.windowId });
  } catch {
    // Chrome trop ancien ou fenêtre sans barre d'outils : on ouvre la même page dans un onglet.
    await openTab('popup/popup.html', tab);
  }
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  const { notificationUrls = {} } = await chrome.storage.local.get('notificationUrls');
  const url = notificationUrls[notificationId];
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(notificationId);
});

async function setBadge(text, color = '#1b7f61') {
  await chrome.action.setBadgeText({ text });
  if (text) await chrome.action.setBadgeBackgroundColor({ color });
}

async function checkPrices() {
  const { token, notified = {}, sessionExpired } = await chrome.storage.local.get(['token', 'notified', 'sessionExpired']);
  if (!token) {
    // Sans session, plus aucune alerte ne peut partir : le badge le signale.
    await setBadge(sessionExpired ? '!' : '', '#b45309');
    return;
  }

  const res = await fetchFavorites();
  if (!res.ok) return;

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
        title: `${fav.title} : ${formatPrice(price)}`,
        message: `Votre alerte sous ${formatPrice(fav.target_price)} est atteinte${fav.is_on_sale ? ', article en solde' : ''}. Cliquez pour ouvrir la fiche.`,
        priority: 2
      });
    }
    nextNotified[key] = previous === undefined ? price : Math.min(previous, price);
  }

  // Les favoris repassés au-dessus du seuil sont oubliés : ils seront re-notifiés plus tard.
  await chrome.storage.local.set({ notified: nextNotified, notificationUrls });
  await setBadge(reached.length ? String(reached.length) : '');
}
