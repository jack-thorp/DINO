/* The server renders this page's buttons.json into an accessible guide.
   Replay when the page is visible, including back/forward navigation. */
(() => {
  const guide = document.querySelector("[data-dino-button-guide]");
  if (!guide) return;
  let generation = 0;
  let pending = false;

  function hideGuide() {
    generation++;
    guide.hidden = true;
    guide.classList.remove("is-playing");
  }

  function playGuide() {
    hideGuide();
    if (document.visibilityState !== "visible") {
      pending = true;
      return;
    }
    pending = false;
    const current = generation;
    guide.hidden = false;
    // Separate frames guarantee a fresh animation, even following BFCache.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (generation === current && !guide.hidden) {
        guide.classList.add("is-playing");
      }
    }));
  }

  guide.addEventListener("animationend", event => {
    if (event.target === guide && event.animationName === "dino-guide-slide") {
      hideGuide();
    }
    if (event.target === guide && event.animationName === "dino-guide-still") {
      hideGuide();
    }
  });
  addEventListener("pageshow", playGuide);
  addEventListener("dino:hide-guide", () => { pending = false; hideGuide(); });
  addEventListener("pagehide", () => {
    pending = false;
    hideGuide();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      // If the screen wasn't visible for the full guide, replay on return.
      if (!guide.hidden) pending = true;
      hideGuide();
    } else if (pending) {
      playGuide();
    }
  });
  // Also work if the shared script is injected after the page has loaded.
  if (document.readyState === "complete") playGuide();
})();
