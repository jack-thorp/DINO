
const registry = {
  "wahoo-timer": {
    route: "../apps/wahoo-timer/?v=070",
    icon: "../apps/wahoo-timer/images/fishes/wahoo.png",
  },
};

const row = document.querySelector("#apps");
const message = document.querySelector("#message");

let apps = [];
let selected = 0;
let noticeTimer;

function notice(text) {
  message.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => message.textContent = "", 1800);
}

function choose(index) {
  if (!apps.length) return;
  selected = (index + apps.length) % apps.length;

  [...row.children].forEach((tile, i) => {
    tile.classList.toggle("selected", i === selected);
    tile.tabIndex = i === selected ? 0 : -1;
    tile.setAttribute("aria-pressed", String(i === selected));
  });

  row.children[selected].focus({ preventScroll: true });
}

function launch() {
  const app = apps[selected];
  if (!app) return;

  if (app.status !== "active" || !registry[app.id]?.route) {
    notice("Coming soon");
    return;
  }

  location.href = registry[app.id].route;
}

async function init() {
  const response = await fetch("../config.json", { cache: "no-store" });
  if (!response.ok) throw Error("Config unavailable");

  const config = await response.json();
  document.querySelector("#greeting").textContent = `Welcome ${config.user?.name || "User"}!`;

  const byId = new Map(config.apps.map((app) => [app.id, app]));
  apps = config.home.appOrder.map((id) => byId.get(id)).filter(Boolean);

  apps.forEach((app, i) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile" + (app.status === "active" ? "" : " inactive");

    const art = document.createElement("span");
    art.className = "art";

    const icon = registry[app.id]?.icon;

    if (icon) {
      const img = document.createElement("img");
      img.src = icon;
      img.alt = "";
      art.append(img);
    } 
    else {
      const plus = document.createElement("span");
      plus.className = "plus";
      plus.textContent = "+";
      plus.setAttribute("aria-hidden", "true");
      art.append(plus);
    }

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = app.name;

    if (app.id === "wahoo-timer") {
      name.classList.add("logo-label");
      const logo = document.createElement("img");
      logo.src = "../apps/wahoo-timer/images/wahoo%20timer%20tile%20logo.png";
      logo.alt = app.name;
      name.replaceChildren(logo);
    }

    tile.append(art, name);

    tile.addEventListener("click", () => {
      choose(i);
      launch();
    });

    row.append(tile);
  });

  choose(0);
}

window.addEventListener("keydown", (event) => {
  if (window.dinoHomeSettings.handleKey(event)) return;
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === "5") { event.preventDefault(); window.dinoHomeSettings.open(); return; }
  if (!apps.length) return;

  switch (event.key) {
    case "1": event.preventDefault(); choose(0); break;
    case "2":
    case "ArrowLeft": event.preventDefault(); choose(selected - 1); break;
    case "3":
    case "ArrowRight": event.preventDefault(); choose(selected + 1); break;
    case "4":
    case "Enter":
    case " ": event.preventDefault(); launch(); break;
  }
});

init().catch((error) => {
  console.error(error);
  message.textContent = "Unable to load configuration.";
});
