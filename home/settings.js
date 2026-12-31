(() => {
  const dialog = document.querySelector("#settings-dialog");
  const rows = [...dialog.querySelectorAll("[data-setting]")];
  const value = dialog.querySelector("#brightness-value");
  const meter = dialog.querySelector("#brightness-meter");
  const status = dialog.querySelector("#brightness-status");
  const editor = dialog.querySelector("#brightness-editor");
  const commands = [...dialog.querySelectorAll("[data-command]")];
  const controls = [...dialog.querySelectorAll("[data-adjust]")];
  let active = 0;
  let editing = false;
  let state = { brightness: 100, minimum: 20, maximum: 100, step: 10, ready: false };
  function render(focus = false) {
    rows.forEach((row, index) => {
      row.classList.toggle("selected", index === active);
      row.setAttribute("aria-current", String(index === active));
      row.tabIndex = index === active ? 0 : -1;
    });
    value.textContent = state.ready ? state.brightness + "%" : "—";
    meter.style.width = state.brightness + "%";
    editor.hidden = !editing;
    controls.forEach(button => {
      button.disabled = !state.ready || (Number(button.dataset.adjust) < 0
        ? state.brightness <= state.minimum : state.brightness >= state.maximum);
    });
    status.textContent = state.error || (!state.ready ? "Loading settings…"
      : state.saving ? "Saving…"
      : state.brightness === 100 ? "Full brightness"
      : state.mode === "app" ? "DINO dimming · system dimming unavailable"
      : state.mode === "system" && state.appliedBrightness === state.brightness
        ? "System dimming" : "Applying brightness…");
    const labels = editing ? ["Back", "Decrease", "Increase", "Done", "Exit"]
      : ["Back / Exit", "Move up", "Move down", "Select", "Exit"];
    commands.forEach((command, i) => command.textContent = labels[i]);
    if (focus && !editing) rows[active].focus({ preventScroll: true });
  }
  function open() {
    if (dialog.open) return;
    dispatchEvent(new Event("dino:hide-guide"));
    active = 0;
    editing = false;
    dialog.showModal();
    render(true);
  }
  function close() {
    if (dialog.open) dialog.close();
    editing = false;
  }
  function back() {
    if (editing) { editing = false; render(true); }
    else close();
  }
  function select() {
    if (editing) { editing = false; render(true); }
    else if (active === 0) { editing = true; render(); }
    else close();
  }
  function move(direction) {
    if (editing) window.dinoSettings.adjust(direction);
    else {
      active = (active + direction + rows.length) % rows.length;
      render(true);
    }
  }
  function handleKey(event) {
    if (!dialog.open) return false;
    // Consume hardware controls here rather than launching a home tile.
    const key = event.key;
    if (["1", "2", "3", "4", "5", "Escape", "ArrowUp", "ArrowDown",
      "ArrowLeft", "ArrowRight", "Enter", " "].includes(key)) {
      event.preventDefault();
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return true;
      switch (key) {
        case "1": case "Escape": back(); break;
        case "2": case "ArrowUp": case "ArrowLeft": move(-1); break;
        case "3": case "ArrowDown": case "ArrowRight": move(1); break;
        case "4": case "Enter": case " ": select(); break;
        case "5": close(); break;
      }
    }
    return true;
  }
  rows.forEach((row, index) => row.addEventListener("click", () => {
    active = index;
    select();
  }));
  controls.forEach(button => button.addEventListener("click", () =>
    window.dinoSettings.adjust(Number(button.dataset.adjust))));
  dialog.addEventListener("cancel", event => { event.preventDefault(); back(); });
  window.dinoSettings.subscribe(next => { state = next; render(); });
  window.dinoHomeSettings = { open, handleKey };
})();
