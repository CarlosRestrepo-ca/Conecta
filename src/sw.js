// Service worker de la PWA: precarga recursos de la aplicación, sirve la copia
// local cuando no hay conexión y muestra las notificaciones push (aunque la app esté cerrada).
const CACHE_NAME = 'conecta-cache-v33';
const APP_SHELL = ['./', './index.html', './auth-ui.js', './reaction-effects.js', './manual-help.js', './profile-tagline.js', './splash-loader.js', './styles.css', './reactions.css', './responsive-overrides.css', './desktop-search.css', './campus-features.css', './polls.css', './home-scroll.css', './script.js', './supabase-client.js', './config.js', './media.js', './push-notifications.js', './campus-features.js', './polls.js', './story-composer-ui.js', './pwa-install.js', './manifest.json', './icon.svg', './offline-cache.js', './auth-flip.js', './birthday-widget.js', './story-composer-menu.js', './cipas.js', './cipas-window.js', './comments-system.js', './tutor-verification.js', './theme.js', './notification-sound.js', './auth-screen.js', './utils.js', './state.js', './auth-redesign.css', './chat-redesign.css', './online-people-chat.css', './comments-system.css', './tutor-verification.css', './group-private-chat.css', './account-privacy.css', './settings-privacy.css', './settings-modern.css', './postform-mobile.css', './story-composer.css', './story-composer-menu.css', './manual-modal.css', './auth-desktop.css', './splash-academic.css', './splash-student.css', './splash-unicartagena.css', './splash-mobile-fix.css', './splash-nav-composer.css', './terms-modern.css', './cipas.css', './cipas-window.css', './cipas-shortcuts.css', './cipas-chat.css', './profile-realtime.css', './users-profile-overrides.css', './home-scroll.css'];
const APP_SHELL_URLS = new Set(
  APP_SHELL.map((path) => new URL(path, self.registration.scope).href)
);

function getSafeAppUrl(value, fallback = './') {
  try {
    const url = new URL(value || fallback, self.registration.scope);
    return url.origin === self.location.origin ? url.href : new URL(fallback, self.registration.scope).href;
  } catch {
    return new URL(fallback, self.registration.scope).href;
  }
}

// Durante la instalación, guarda los recursos principales para facilitar la apertura sin conexión.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        APP_SHELL.map((path) => {
          const url = new URL(path, self.registration.scope).href;
          return cache.add(url).catch((error) => {
            console.warn(`No se pudo guardar ${url} para uso sin conexión:`, error);
          });
        })
      ))
      .then(() => self.skipWaiting())
  );
});

// Al activarse, elimina cachés antiguas de la aplicación y toma el control de las pestañas abiertas.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key.startsWith('conecta-cache-') && key !== CACHE_NAME) return caches.delete(key);
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (new URL(event.request.url).origin !== self.location.origin) return;

  const isNavigation = event.request.mode === 'navigate';
  const isAppShellRequest = APP_SHELL_URLS.has(event.request.url);
  if (!isNavigation && !isAppShellRequest) return;

  // Archivos estáticos: sirve la copia local al instante y actualiza la caché en segundo plano.
  if (isAppShellRequest && !isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(event.request);
      const network = fetch(event.request).then((response) => {
        if (response.ok) cache.put(event.request, response.clone()).catch(() => {});
        return response;
      }).catch(() => null);
      if (cached) return cached;
      return (await network) || Response.error();
    })());
    return;
  }

  // Solo se guardan en caché archivos estáticos de la aplicación, nunca datos personales ni respuestas de la API.
  event.respondWith(
    fetch(event.request).then(async (response) => {
      if (response.ok) {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, response.clone());
        } catch (error) {
          console.warn('No se pudo actualizar la copia local de CONECTA:', error);
        }
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      if (isNavigation) {
        return (await caches.match(new URL('./index.html', self.registration.scope).href)) || Response.error();
      }
      return Response.error();
    })
  );
});

// Muestra cada aviso con su propia etiqueta: los avisos nuevos no sustituyen a los anteriores.
// Admite el formato de datos de las Cloud Functions (data) y el de notificación de FCM.
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { body: event.data.text() };
    }
  }

  const payload = data.data && typeof data.data === 'object' ? data.data : data;
  const notification = data.notification && typeof data.notification === 'object' ? data.notification : {};
  const title = String(notification.title || payload.title || 'CONECTA');
  const body = String(notification.body || payload.body || '');
  const safeUrl = getSafeAppUrl(payload.url || data.url, './');
  const safeIcon = getSafeAppUrl(notification.icon || payload.icon || data.icon, './icon.svg');
  const tag = String(payload.tag || `conecta-${Date.now()}`);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: safeIcon,
      badge: safeIcon,
      tag,
      renotify: true,
      data: safeUrl
    })
  );
});

// Al pulsar una notificación, enfoca una pestaña existente o abre la dirección segura asociada.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = getSafeAppUrl(event.notification.data, './');
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate?.(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
