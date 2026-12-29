self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("PainterFlow11", {
    body: "You have a new dashboard notification.", icon: "/app-icon-192.png", tag: "dashboard",
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/dashboard/settings"));
});
