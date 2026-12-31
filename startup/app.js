// Keep the warm-up screen visible until the local launcher and configuration respond.
const started = performance.now();
const minimumDisplayMs = 1500;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function startDino() {
  while (true) {
    try {
      const responses = await Promise.all([
        fetch("../home/", { cache: "no-store", signal: AbortSignal.timeout(3000) }),
        fetch("../config.json", { cache: "no-store", signal: AbortSignal.timeout(3000) }),
      ]);
      if (!responses.every(response => response.ok)) throw new Error("Launcher not ready");
      const config = await responses[1].json();
      if (!Array.isArray(config.apps) || !Array.isArray(config.home?.appOrder)) throw new Error("Invalid configuration");
      await delay(Math.max(0, minimumDisplayMs - (performance.now() - started)));
      location.replace("../home/?v=070");
      return;
    } catch {
      await delay(1000);
    }
  }
}
startDino();
