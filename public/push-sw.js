function dashboardTarget(url) {
  if (
    typeof url === "string" &&
    /^\/dashboard\/messages(?:\?waitlist=\d{4}-\d{2}-\d{2})?$/.test(url)
  )
    return url;
  return "/dashboard";
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
    if (!data || typeof data !== "object") data = {};
  } catch {
    data = {};
  }

  event.waitUntil(
    self.registration.showNotification(data.title || "Noa Bensadon", {
      body: data.body || "Un nouveau rendez-vous a été réservé.",
      icon: "/logo-noa-fav.png",
      badge: "/logo-noa-fav.png",
      tag: data.tag,
      data: { url: dashboardTarget(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = dashboardTarget(event.notification.data?.url);
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        const target = windows.find(
          (window) => new URL(window.url).pathname === url.split("?")[0],
        );
        if (target)
          return target.navigate(url).then((window) => window?.focus());
        return clients.openWindow(url);
      }),
  );
});
