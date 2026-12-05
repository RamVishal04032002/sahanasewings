self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    console.error('Could not parse push notification payload.', error);
  }

  event.waitUntil(self.registration.showNotification(payload.title || 'Sahana Sewings', {
    body: payload.body || 'A new customer service request has arrived.',
    icon: './IMG_5629.PNG',
    badge: './IMG_5629.PNG',
    data: { url: payload.url || './' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || './', self.location.href).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
        if ('navigate' in client) await client.navigate(targetUrl);
        await client.focus();
        return;
      }
    }
    await self.clients.openWindow(targetUrl);
  })());
});
