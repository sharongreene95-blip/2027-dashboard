import { useEffect } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Keeps a copy of the app for opening offline, and moves to a new version only
 * while the login screen is showing, so nothing being typed is ever lost.
 */
export function useOfflineApp(locked: boolean) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const worker = navigator.serviceWorker;
    let stopped = false;
    // The very first install takes over quietly. Later ones replace a running version.
    const updating = worker.controller !== null;
    const reload = () => updating && !stopped && location.reload();
    if (locked) worker.addEventListener("controllerchange", reload);

    worker
      .register(`${BASE}/sw.js`, { scope: `${BASE}/`, updateViaCache: "none" })
      .then((registration) => {
        const activate = () => {
          if (locked && !stopped) registration.waiting?.postMessage("use-new-version");
        };
        activate();
        registration.addEventListener("updatefound", () => {
          const next = registration.installing;
          next?.addEventListener("statechange", () => next.state === "installed" && activate());
        });
      })
      // Without it the app still works; it just needs a connection to open.
      .catch(() => {});
    return () => {
      stopped = true;
      worker.removeEventListener("controllerchange", reload);
    };
  }, [locked]);
}
