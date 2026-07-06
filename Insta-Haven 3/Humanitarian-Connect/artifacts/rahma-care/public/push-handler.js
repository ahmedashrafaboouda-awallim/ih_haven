/* eslint-disable no-undef */
// Custom push notification handlers injected into the workbox-generated SW
// via vite-plugin-pwa workbox.importScripts. Loaded in the service worker
// global scope; do NOT add ES module imports here.

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_err) {
    payload = { title: event.data ? event.data.text() : "RahmaCare" };
  }

  const lang =
    self.registration && self.registration.scope &&
    self.registration.scope.includes("/en/")
      ? "en"
      : "ar";

  const title =
    (lang === "ar" ? payload.titleAr : payload.titleEn) ||
    payload.title ||
    payload.titleAr ||
    payload.titleEn ||
    "RahmaCare";

  const body =
    (lang === "ar" ? payload.bodyAr : payload.bodyEn) ||
    payload.body ||
    payload.bodyAr ||
    payload.bodyEn ||
    "";

  const url = payload.url || "/";
  const tag = payload.tag || url;

  const options = {
    body,
    tag,
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    dir: lang === "ar" ? "rtl" : "ltr",
    lang,
    data: { url },
    requireInteraction: false,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    "/";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of all) {
        try {
          if ("focus" in client) {
            await client.focus();
            if ("navigate" in client) {
              try {
                await client.navigate(targetUrl);
              } catch (_e) {
                /* navigate may fail cross-origin; ignore */
              }
            }
            return;
          }
        } catch (_err) {
          /* ignore */
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});
