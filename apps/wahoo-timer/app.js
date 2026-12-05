const SESSION_SECONDS = 30 * 60;
const MAX_VISIBLE_CATCHES = 8;
const MAX_DOCK_CATCHES = 4;
const LARGE_DOCK_CATCH_LENGTH = 78;
const WEIGH_STATION_REFERENCE_LENGTH = 144;
const DOCK_REFERENCE_LENGTH = 110;

// contains types of fishes, link to image, and min/max weight and length for "scoring" and image rendering
const fishTypes = [
  { name: "Blue Marlin", min: 150, max: 700, lengthMin: 72, lengthMax: 144, image: "images/fishes/blue marlin.png" },
  { name: "White Marlin", min: 40, max: 150, lengthMin: 50, lengthMax: 98, image: "images/fishes/white marlin.png" },
  { name: "Yellowfin Tuna", min: 30, max: 200, lengthMin: 36, lengthMax: 84, image: "images/fishes/yellowfin tuna.png" },
  { name: "Bluefin Tuna", min: 150, max: 700, lengthMin: 60, lengthMax: 120, image: "images/fishes/bluefin tuna.png" },
  { name: "Sailfish", min: 40, max: 90, lengthMin: 60, lengthMax: 110, image: "images/fishes/sailfish.png" },
  { name: "King Mackerel", min: 10, max: 70, lengthMin: 30, lengthMax: 70, image: "images/fishes/king mackerel.png" },
  { name: "Tarpon", min: 60, max: 170, lengthMin: 48, lengthMax: 90, image: "images/fishes/tarpon.png" },
  { name: "Red Snapper", min: 5, max: 50, lengthMin: 18, lengthMax: 40, image: "images/fishes/red snapper.png" },
  { name: "Spanish Mackerel", min: 2, max: 10, lengthMin: 12, lengthMax: 30, image: "images/fishes/spanish mackerel.png" },
  { name: "Redfish", min: 5, max: 60, lengthMin: 20, lengthMax: 48, image: "images/fishes/redfish.png" },
  { name: "Wahoo", min: 15, max: 110, lengthMin: 36, lengthMax: 96, image: "images/fishes/wahoo.png" },
  { name: "Barracuda", min: 10, max: 50, lengthMin: 28, lengthMax: 60, image: "images/fishes/barracuda.png" },
  { name: "Mahi", min: 10, max: 55, lengthMin: 30, lengthMax: 60, image: "images/fishes/mahi.png" },
];

const timerDisplay = document.querySelector("#timer");
const catchTableBody = document.querySelector("#catch-table-body");
const catchReveal = document.querySelector("#catch-reveal");
const caughtFishImage = document.querySelector("#caught-fish-image");
const catchMessage = document.querySelector("#catch-message");
const scenePanel = document.querySelector(".scene-panel");
const sceneContent = document.querySelector(".scene-content");
const canvas = document.querySelector("#scene");
const context = canvas.getContext("2d");

let remainingSeconds = SESSION_SECONDS;
let intervalId = null;
let isRunning = false;
let boatOffset = 0;
let boatDirection = 1;
let stationMix = 0;
let stationTarget = 0;
const catches = [];

const backgroundImage = new Image();
backgroundImage.src = "images/fishes/oceanBackground.png";

const boatImage = new Image();
boatImage.src = "images/fishes/boat.png";

const weighStationImage = new Image();
weighStationImage.src = "images/weigh station.png";

const fishSprites = new Map(
  fishTypes.map((fish) => {
    const sprite = new Image();
    sprite.src = fish.image;
    return [fish.image, sprite];
  }),
);
const fishSpriteBounds = new Map();

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secondsPart = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${secondsPart}`;
}

function updateTimer() {
  timerDisplay.textContent = formatTime(remainingSeconds);
}

function setRunning(running) {
  isRunning = running;
  scenePanel.dataset.timerState = running ? "running" : "stopped";
}

function showCatch(catchRecord) {
  caughtFishImage.src = catchRecord.fish.image;
  caughtFishImage.alt = `${catchRecord.fish.name} pixel art`;
  catchMessage.textContent = `You caught a ${catchRecord.weight.toFixed(1)} lb ${catchRecord.fish.name}!`;
  catchReveal.classList.add("visible");
}

function estimateLengthInches(fish, weight) {
  const weightProgress = Math.max(0, Math.min(1, (weight - fish.min) / (fish.max - fish.min)));
  // Weight grows faster than length, so use a cube-root curve to infer a representative fish length from the selected species and catch weight
  return fish.lengthMin + (fish.lengthMax - fish.lengthMin) * Math.cbrt(weightProgress);
}

function getCatchLength(catchRecord) {
  return catchRecord.lengthInches ?? estimateLengthInches(catchRecord.fish, catchRecord.weight);
}

function addCatch() {
  const fish = fishTypes[Math.floor(Math.random() * fishTypes.length)];
  const weight = Number((Math.random() * (fish.max - fish.min) + fish.min).toFixed(1));
  const catchRecord = { fish, weight, lengthInches: estimateLengthInches(fish, weight) };
  catches.unshift(catchRecord);

  const emptyRow = catchTableBody.querySelector(".empty-row");
  if (emptyRow) emptyRow.remove();

  const row = document.createElement("tr");
  row.innerHTML = `<td>${fish.name}</td><td>${weight.toFixed(1)} lb</td>`;
  catchTableBody.prepend(row);

  while (catchTableBody.children.length > MAX_VISIBLE_CATCHES) {
    catchTableBody.lastElementChild.remove();
  }

  showCatch(catchRecord);
  saveCatch(catchRecord);
}

function showWeighStation() {
  catchReveal.classList.remove("visible");
  sceneContent.style.opacity = "0";
  sceneContent.style.visibility = "hidden";
  stationTarget = 1;
  scenePanel.dataset.sceneMode = "station";
}

function showOcean() {
  sceneContent.style.opacity = "";
  sceneContent.style.visibility = "";
  stationTarget = 0;
  scenePanel.dataset.sceneMode = "ocean";
}

function toggleWeighStation() {
  if (stationTarget > 0.5) showOcean();
  else showWeighStation();
}

function startTimer() {
  if (isRunning) return;
  catchReveal.classList.remove("visible");
  showOcean();
  setRunning(true);
  intervalId = window.setInterval(tick, 1000);
}

function pauseTimer() {
  if (!isRunning) return;
  window.clearInterval(intervalId);
  intervalId = null;
  setRunning(false);
}

function toggleTimer() {
  if (isRunning) pauseTimer();
  else startTimer();
}

function completeSession() {
  window.clearInterval(intervalId);
  intervalId = null;
  remainingSeconds = SESSION_SECONDS;
  updateTimer();
  setRunning(false);
  addCatch();
}

function tick() {
  remainingSeconds -= 1;
  updateTimer();
  if (remainingSeconds <= 0) completeSession();
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio));
  canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio));
  context.imageSmoothingEnabled = false;
}

function drawOcean(opacity) {
  context.save();
  context.globalAlpha = opacity;

  if (backgroundImage.complete && backgroundImage.naturalWidth) {
    context.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
  } else {
    context.fillStyle = "#70cee3";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (boatImage.complete && boatImage.naturalWidth) {
    const boatSize = Math.min(canvas.width * 0.54, canvas.height * 0.756);
    const boatX = (canvas.width - boatSize) / 2;
    const boatY = canvas.height * 1.04 - boatSize + boatOffset;
    context.drawImage(boatImage, boatX, boatY, boatSize, boatSize);
  }

  context.restore();
}

function drawImageCover(image) {
  const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const x = (canvas.width - width) / 2;
  const y = (canvas.height - height) / 2;
  context.drawImage(image, x, y, width, height);
  return { scale, x, y };
}

function fishAspectRatio(fish) {
  const bounds = getFishSpriteBounds(fish);
  if (!bounds) return 0.62;
  return bounds.height / bounds.width;
}

function getFishSpriteBounds(fish) {
  const cachedBounds = fishSpriteBounds.get(fish.image);
  if (cachedBounds) return cachedBounds;

  const sprite = fishSprites.get(fish.image);
  if (!sprite?.complete || !sprite.naturalWidth) return null;

  // Fish art files have different transparent margins, so we need to find the actual pixel bounds of the fish sprite
    // This is done by drawing the sprite to a scratch canvas and reading its pixel data
  const scratchCanvas = document.createElement("canvas");
  scratchCanvas.width = sprite.naturalWidth;
  scratchCanvas.height = sprite.naturalHeight;
  const scratchContext = scratchCanvas.getContext("2d", { willReadFrequently: true });
  if (!scratchContext) return null;
  scratchContext.drawImage(sprite, 0, 0);

  try {
    const { data } = scratchContext.getImageData(0, 0, scratchCanvas.width, scratchCanvas.height);
    let left = scratchCanvas.width;
    let top = scratchCanvas.height;
    let right = -1;
    let bottom = -1;

    for (let y = 0; y < scratchCanvas.height; y += 1) {
      for (let x = 0; x < scratchCanvas.width; x += 1) {
        if (data[(y * scratchCanvas.width + x) * 4 + 3] < 16) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }

    if (right >= left && bottom >= top) {
      const bounds = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
      fishSpriteBounds.set(fish.image, bounds);
      return bounds;
    }
  } catch {
    // A normal full-image draw is a safe fallback if pixel data is unavailable
  }

  const bounds = { x: 0, y: 0, width: sprite.naturalWidth, height: sprite.naturalHeight };
  fishSpriteBounds.set(fish.image, bounds);
  return bounds;
}

function drawFish(catchRecord, centerX, centerY, width) {
  const sprite = fishSprites.get(catchRecord.fish.image);
  if (!sprite?.complete || !sprite.naturalWidth) return;
  const bounds = getFishSpriteBounds(catchRecord.fish);
  if (!bounds) return;
  const height = width * (bounds.height / bounds.width);
  context.drawImage(
    sprite,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    centerX - width / 2,
    centerY - height / 2,
    width,
    height,
  );
}

function drawVerticalFish(catchRecord, centerX, topY, length) {
  const sprite = fishSprites.get(catchRecord.fish.image);
  if (!sprite?.complete || !sprite.naturalWidth) return;
  const bounds = getFishSpriteBounds(catchRecord.fish);
  if (!bounds) return;

  const thickness = length * (bounds.height / bounds.width);
  context.save();
  context.translate(centerX, topY + length / 2);
  // Rotating fish to the right so it simulates fish hanging on weigh scale
  context.rotate(Math.PI / 2);
  context.drawImage(
    sprite,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    -length / 2,
    -thickness / 2,
    length,
    thickness,
  );
  context.restore();
}

function getLargestCatch() {
  if (!catches.length) return null;
  return catches.reduce((largest, catchRecord) => (
    getCatchLength(catchRecord) > getCatchLength(largest) ? catchRecord : largest
  ));
}

function hangingLengthScale(catchRecord) {
  // The hanging fish is the scene's true scale reference. 
  // Do not enlarge a small first catch to fill the station; a 28-inch mackerel should read much smaller than a 10–12 ft marlin :p
  return Math.max(0.1, Math.min(1, getCatchLength(catchRecord) / WEIGH_STATION_REFERENCE_LENGTH));
}

function drawWeighStation(opacity) {
  if (!weighStationImage.complete || !weighStationImage.naturalWidth) return;

  context.save();
  context.globalAlpha = opacity;
  const layout = drawImageCover(weighStationImage);
  const projectX = (sourceX) => layout.x + sourceX * layout.scale;
  const projectY = (sourceY) => layout.y + sourceY * layout.scale;
  const largestCatch = getLargestCatch();

  if (largestCatch) {
    // Coordinates target the blank hanging board built into weigh station.png
    const boardX = projectX(1077);
    const boardY = projectY(349);
    const boardWidth = 188 * layout.scale;
    const boardFontSize = Math.max(10, Math.min(18, boardWidth * 0.2));

    context.save();
    context.fillStyle = "#f8f3df";
    context.shadowColor = "rgba(0, 0, 0, 0.65)";
    context.shadowBlur = Math.max(1, layout.scale * 3);
    context.font = `700 ${boardFontSize}px ${getComputedStyle(document.documentElement).getPropertyValue("--app-font")}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`${largestCatch.weight.toFixed(1)} lb`, boardX, boardY, boardWidth * 0.85);
    context.restore();

    const stationCenterX = projectX(836);
    const largestLength = Math.min(canvas.width * 0.6, canvas.height * 0.7)
      * hangingLengthScale(largestCatch);
    drawVerticalFish(largestCatch, stationCenterX, projectY(120), largestLength);

    const dockCandidates = catches
      .filter((catchRecord) => catchRecord !== largestCatch)
      .sort((first, second) => getCatchLength(second) - getCatchLength(first));
    const dockLimit = getCatchLength(dockCandidates[0] ?? largestCatch) >= LARGE_DOCK_CATCH_LENGTH
      ? MAX_DOCK_CATCHES - 1
      : MAX_DOCK_CATCHES;
    const dockCatches = dockCandidates.slice(0, dockLimit);
    const dockLeft = projectX(110);
    const dockRight = projectX(1550);
    const dockTop = projectY(685);
    const dockBottom = projectY(875);
    // Never expand a fish merely because fewer catches exist!!
    const cellWidth = (dockRight - dockLeft) / MAX_DOCK_CATCHES;
    const cellHeight = dockBottom - dockTop;
    const firstSlot = (MAX_DOCK_CATCHES - dockCatches.length) / 2;

    dockCatches.forEach((catchRecord, index) => {
      const aspect = fishAspectRatio(catchRecord.fish);
      const maxWidth = Math.min(cellWidth * 0.98, (cellHeight / aspect) * 1.2);
      const lengthRatio = Math.min(1, getCatchLength(catchRecord) / DOCK_REFERENCE_LENGTH);
      const width = maxWidth * lengthRatio;
      const centerX = dockLeft + cellWidth * (firstSlot + index + 0.5);
      const centerY = dockTop + cellHeight * 0.58;
      drawFish(catchRecord, centerX, centerY, width);
    });
  }

  context.restore();
}

function drawScene() {
  if (isRunning) {
    boatOffset += boatDirection * 0.22;
    if (boatOffset > 4 || boatOffset < -4) boatDirection *= -1;
  }

  stationMix += (stationTarget - stationMix) * 0.1;
  if (Math.abs(stationTarget - stationMix) < 0.002) stationMix = stationTarget;

  context.clearRect(0, 0, canvas.width, canvas.height);
  drawOcean(1 - stationMix);
  if (stationMix > 0.001) drawWeighStation(stationMix);
  window.requestAnimationFrame(drawScene);
}

window.addEventListener("keydown", (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (collectionDialog.open && event.key !== "1" && event.key !== "5") {
    if (['2', '3', '4'].includes(event.key)) event.preventDefault();
    return;
  }
  switch (event.key) {
    case "1": event.preventDefault(); leaveApp(); break;
    case "2": event.preventDefault(); catchReveal.classList.remove("visible"); toggleTimer(); break;
    case "3": event.preventDefault(); toggleWeighStation(); break;
    case "4": event.preventDefault(); showOcean(); completeSession(); break;
    case "5": event.preventDefault(); toggleCollection(); break;
  }
}, true);

window.wahooTimer = {
  start: startTimer,
  pause: pauseTimer,
  toggle: toggleTimer,
  addTestCatch: addCatch,
  showWeighStation,
  toggleWeighStation,
};

new ResizeObserver(resizeCanvas).observe(canvas);
resizeCanvas();
updateTimer();
drawScene();


// All-time collection is stored by the local Python server, not in browser memory.
const collectionDialog = document.querySelector("#collection-dialog");
const collectionGrid = document.querySelector("#collection-grid");
const collectionSummary = document.querySelector("#collection-summary");
const storageStatus = document.querySelector("#storage-status");
const collectionStatus = document.querySelector("#collection-status");
let stats = {};
let statsRevision = 0;
let pending = [];
let saving = false;
let storageError = false;
let leaving = false;
const pendingKey = "wahoo-pending-catches-v1";
try { pending = JSON.parse(localStorage.getItem(pendingKey) || "[]"); if (!Array.isArray(pending)) pending = []; } catch { pending = []; }
function rememberPending() {
  try { localStorage.setItem(pendingKey, JSON.stringify(pending)); }
  catch { storageError = true; updateStorageStatus(); }
}
function updateStorageStatus() {
  const text = storageError ? "Stats not synced — retrying locally" : pending.length ? "Saving catch stats…" : "";
  storageStatus.textContent = text;
  collectionStatus.textContent = text;
}
async function loadStats() {
  const revision = statsRevision;
  try {
    const response = await fetch("/api/wahoo-timer/stats", {cache: "no-store"});
    if (!response.ok) throw Error("Stats unavailable");
    const data = await response.json();
    if (revision === statsRevision) stats = data.fish;
    storageError = false;
  } catch (error) { console.error(error); storageError = true; }
  updateStorageStatus();
  renderCollection();
}
function saveCatch(record) {
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  pending.push({id, fish: record.fish.name, weight: record.weight});
  rememberPending();
  updateStorageStatus();
  flushCatches();
}
async function flushCatches() {
  if (saving || !pending.length) return;
  saving = true;
  try {
    while (pending.length) {
      const response = await fetch("/api/wahoo-timer/catches", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify(pending[0]),
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) throw Error("Catch save failed");
      stats = (await response.json()).fish;
      statsRevision++;
      pending.shift();
      storageError = false;
      rememberPending();
      renderCollection();
    }
  } catch (error) { console.error(error); storageError = true; }
  finally { saving = false; updateStorageStatus(); }
}
function renderCollection() {
  collectionGrid.replaceChildren();
  let discovered = 0, total = 0;
  for (const fish of fishTypes) {
    const entry = stats[fish.name] || {count: 0, recordWeightLb: null};
    const caught = entry.count > 0;
    discovered += Number(caught); total += entry.count;
    const card = document.createElement("article");
    card.className = "fish-card" + (caught ? "" : " undiscovered");
    const image = document.createElement("canvas");
    image.className = "collection-fish-art";
    image.setAttribute("aria-hidden", "true");
    const sprite = fishSprites.get(fish.image);
    const draw = () => {
      const bounds = getFishSpriteBounds(fish);
      if (!bounds) return;
      const scale = Math.min(1, 320 / Math.max(bounds.width, bounds.height));
      image.width = Math.max(1, Math.round(bounds.width * scale));
      image.height = Math.max(1, Math.round(bounds.height * scale));
      image.getContext("2d").drawImage(sprite, bounds.x, bounds.y,
        bounds.width, bounds.height, 0, 0, image.width, image.height);
    };
    if (sprite.complete) draw();
    else sprite.addEventListener("load", draw, { once: true });
    const info = document.createElement("div"); info.className = "fish-info";
    const name = document.createElement("h3"); name.textContent = fish.name;
    const count = document.createElement("p"); count.textContent = `Caught: ${entry.count}`;
    const record = document.createElement("p"); record.textContent = caught ? `Best: ${entry.recordWeightLb.toFixed(1)} lb` : "Best: —";
    info.append(name, count, record); card.append(image, info); collectionGrid.append(card);
  }
  collectionSummary.textContent = `${discovered} / ${fishTypes.length} species · ${total} total catches`;
}
function toggleCollection() {
  if (collectionDialog.open) { collectionDialog.close(); return; }
  renderCollection(); collectionDialog.showModal();
  if (!saving) { if (pending.length) flushCatches(); else loadStats(); }
}
async function leaveApp() {
  if (leaving) return;
  leaving = true;
  // Pending catches are also kept in localStorage so failed requests can retry on return.
  await flushCatches();
  location.href = "../../home/";
}
document.querySelector("#close-collection").addEventListener("click", () => collectionDialog.close());
loadStats().then(flushCatches);
setInterval(() => { if (pending.length) flushCatches(); }, 4000);
