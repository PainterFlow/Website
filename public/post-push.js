self.addEventListener("push", event => {
  const { slug, title } = event.data.json();
  event.waitUntil(self.registration.showNotification("New post by PainterFlow11", {
    body: title, icon: "/app-icon-192.png", data: slug, tag: "post-" + slug,
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/posts/" + encodeURIComponent(event.notification.data) + "/"));
});
