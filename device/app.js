const SESSION_SECONDS = 30 * 60;
const MAX_VISIBLE_CATCHES = 8;
const MAX_DOCK_CATCHES = 4;
const LARGE_DOCK_CATCH_LENGTH = 78;
const WEIGH_STATION_REFERENCE_LENGTH = 144;
const DOCK_REFERENCE_LENGTH = 110;

// contains types of fishes, link to image, and min/max weight and length for "scoring" and image rendering
const fishTypes = [
  { name: "Blue Marlin", min: 150, max: 700, lengthMin: 72, lengthMax: 144, image: "../images/fishes/blue marlin.png" },
  { name: "White Marlin", min: 40, max: 150, lengthMin: 50, lengthMax: 98, image: "../images/fishes/white marlin.png" },
  { name: "Yellowfin Tuna", min: 30, max: 200, lengthMin: 36, lengthMax: 84, image: "../images/fishes/yellowfin tuna.png" },
  { name: "Bluefin Tuna", min: 150, max: 700, lengthMin: 60, lengthMax: 120, image: "../images/fishes/bluefin tuna.png" },
  { name: "Sailfish", min: 40, max: 90, lengthMin: 60, lengthMax: 110, image: "../images/fishes/sailfish.png" },
  { name: "King Mackerel", min: 10, max: 70, lengthMin: 30, lengthMax: 70, image: "../images/fishes/king mackerel.png" },
  { name: "Tarpon", min: 60, max: 170, lengthMin: 48, lengthMax: 90, image: "../images/fishes/tarpon.png" },
  { name: "Red Snapper", min: 5, max: 50, lengthMin: 18, lengthMax: 40, image: "../images/fishes/red snapper.png" },
  { name: "Spanish Mackerel", min: 2, max: 10, lengthMin: 12, lengthMax: 30, image: "../images/fishes/spanish mackerel.png" },
  { name: "Redfish", min: 5, max: 60, lengthMin: 20, lengthMax: 48, image: "../images/fishes/redfish.png" },
  { name: "Wahoo", min: 15, max: 110, lengthMin: 36, lengthMax: 96, image: "../images/fishes/wahoo.png" },
  { name: "Barracuda", min: 10, max: 50, lengthMin: 28, lengthMax: 60, image: "../images/fishes/barracuda.png" },
  { name: "Mahi", min: 10, max: 55, lengthMin: 30, lengthMax: 60, image: "../images/fishes/mahi.png" },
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
backgroundImage.src = "../images/fishes/oceanBackground.png";

const boatImage = new Image();
boatImage.src = "../images/fishes/boat.png";

const weighStationImage = new Image();
weighStationImage.src = "../images/weigh station.png";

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
  switch (event.key) {
    case "1": event.preventDefault(); window.location.href = "../home/"; break;
    case "2": event.preventDefault(); catchReveal.classList.remove("visible"); toggleTimer(); break;
    case "3": event.preventDefault(); toggleWeighStation(); break;
    case "4": event.preventDefault(); showOcean(); completeSession(); break;
    case "5": event.preventDefault(); break;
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
