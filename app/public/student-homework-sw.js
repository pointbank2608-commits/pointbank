self.addEventListener('push', event => {
  const message = event.data?.json();
  if (typeof message?.body !== 'string' || typeof message.title !== 'string') return;
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body, tag: message.tag, icon: '/icon-student-192.png',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL('/s?tab=calendar', self.location.origin);
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const student = windows.find(client => new URL(client.url).pathname === '/s');
    if (student) {
      const target = await student.navigate(url.href);
      if (target) return target.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
