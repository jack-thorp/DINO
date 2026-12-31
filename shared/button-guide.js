/* Each page supplies its own buttons.json. No changes to physical input handling. */
(() => {
  const HOLD_MS = 3000;
  const SLIDE_MS = 360;
  let guide;
  let generation = 0;
  let timers = [];
  function clearGuide() {
    timers.forEach(clearTimeout);
    timers = [];
    guide?.remove();
    guide = undefined;
  }
  function later(fn, delay) { timers.push(setTimeout(fn, delay)); }

  async function showGuide() {
    const request = ++generation;
    clearGuide();
    try {
      const response = await fetch("./buttons.json", { cache: "no-store" });
      if (!response.ok) throw new Error("Button guide unavailable");
      const actions = await response.json();
      const keys = ["1", "2", "3", "4", "5"];
      if (!keys.every(key => typeof actions[key] === "string" && actions[key].trim())) {
        throw new Error("Expected an action for each button, 1–5");
      }
      if (request !== generation) return;
      guide = document.createElement("aside");
      guide.className = "dino-button-guide";
      guide.setAttribute("aria-label", "Button controls");
      const list = document.createElement("dl");
      for (const key of keys) {
        const item = document.createElement("div");
        const label = document.createElement("dt");
        label.textContent = `Button ${key}`;
        const action = document.createElement("dd");
        action.textContent = actions[key];
        item.append(label, action);
        list.append(item);
      }
      guide.append(list);
      document.body.append(guide);
      // Paint the offscreen position first so the opening transition is visible.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (request !== generation || !guide) return;
        guide.classList.add("is-visible");
        const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : SLIDE_MS;
        later(() => {
          guide.classList.remove("is-visible");
          guide.classList.add("is-exiting");
          later(clearGuide, duration);
        }, HOLD_MS + duration);
      }));
    } catch (error) {
      // A missing or invalid guide must never stop the app from opening.
      console.warn("DINO button guide:", error);
    }
  }

  showGuide();
  // Browser back/forward can restore a cached page without rerunning scripts.
  addEventListener("pageshow", event => { if (event.persisted) showGuide(); });
  addEventListener("pagehide", () => { generation++; clearGuide(); });
})();
