/* Shared persistent brightness state for every DINO screen. */
(() => {
  const endpoint = "/api/dino/settings";
  let confirmed = { brightness: 100, minimum: 20, maximum: 100, step: 10,
    mode: "app", appliedBrightness: null };
  let target = 100, ready = false, saving = false, refreshing = false, error = "", revision = 0;
  const listeners = new Set();
  function publish() {
    // Do not double-dim when the compositor is applying gamma.
    document.documentElement.style.setProperty("--dino-dim-opacity",
      confirmed.mode === "app" ? String(1 - target / 100) : "0");
    const snapshot = { ...confirmed, brightness: target, ready, saving, error };
    listeners.forEach(listener => listener(snapshot));
  }
  async function request(options = {}) {
    const response = await fetch(endpoint, { cache: "no-store",
      signal: AbortSignal.timeout(4000), ...options });
    if (!response.ok) throw Error("Settings unavailable");
    return response.json();
  }
  async function refresh() {
    if (refreshing || saving || document.visibilityState !== "visible") return;
    refreshing = true;
    const current = revision;
    try {
      const result = await request();
      if (current !== revision || saving) return;
      confirmed = result;
      target = confirmed.brightness;
      ready = true;
      if (error === "Unable to load settings.") error = "";
      publish();
    } catch {
      if (!ready) { error = "Unable to load settings."; publish(); }
    } finally { refreshing = false; }
  }
  async function save() {
    if (saving) return;
    saving = true;
    error = "";
    publish();
    try {
      while (target !== confirmed.brightness) {
        const value = target;
        confirmed = await request({ method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brightness: value }) });
        publish();
      }
    } catch {
      target = confirmed.brightness;
      error = "Could not save brightness. Try again.";
    } finally {
      saving = false;
      publish();
      refresh();
    }
  }
  window.dinoSettings = {
    subscribe(listener) {
      listeners.add(listener);
      publish();
      return () => listeners.delete(listener);
    },
    adjust(direction) {
      if (!ready) return;
      const value = Math.max(confirmed.minimum, Math.min(confirmed.maximum,
        target + Math.sign(direction) * confirmed.step));
      if (value === target) return;
      revision++;
      target = value;
      error = "";
      save();
      publish();
    }
  };
  addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
  setInterval(refresh, 1000);
  refresh();
})();
