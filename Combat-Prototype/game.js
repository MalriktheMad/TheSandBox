"use strict";

const canvas = document.querySelector("#courtyard");
const context = canvas.getContext("2d");
const status = document.querySelector("#status");
const game = document.querySelector("#game");
const fullscreen = document.querySelector("#fullscreen");
const picker = document.querySelector("#picker");
const changeCharacter = document.querySelector("#change-character");
const characterButtons = [...picker.querySelectorAll("[data-character]")];
const directions = ["down", "left", "right", "up"];
const keys = {
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up"
};
const buttons = new Map([...document.querySelectorAll("[data-direction]")]
  .map(button => [button.dataset.direction, button]));
const runButton = document.querySelector('[data-action="run"]');
const jumpButton = document.querySelector('[data-action="jump"]');
const combatButton = document.querySelector('[data-action="combat"]');
const defaultCombatLabel = combatButton.textContent;
const inputs = new Map();
const initialPlayer = { x: 760, y: 637, facing: "down", side: "right", stride: 0,
  idleTime: 0, jump: null, landing: 0 };
const player = { ...initialPlayer };
const spritePivot = { down: 34, left: 35, right: 43, up: 38 };
const walkSpeed = 245;
const wizardIdleFramesPerSecond = 1.2;
const runSpeed = 410;
const jumpDuration = 0.56;
const jumpHeight = 96;
const landingDuration = 0.14;
const sceneCache = new Map();
const courtyard = { x: 20, y: 48, width: 1496, height: 748 };
let scene = null;
let previousTime;
const characterNames = { dartagnan: "D’Artagnan", wizard: "Wizard Zero" };
const wizardAnimations = {
  idle: [90, 92, 90, 90],
  walk: [88, 88, 88, 88, 87, 89, 89, 89, 88],
  run: [88, 87, 87, 88, 88, 89, 89, 86],
  jump: [89, 80, 69, 68, 79, 79],
  land: [75, 75, 76]
};

if (document.fullscreenEnabled && game.requestFullscreen) {
  fullscreen.hidden = false;

  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === game) {
        await document.exitFullscreen();
      } else {
        await game.requestFullscreen();
      }
    } catch {
      fullscreen.hidden = true;
    }
  });

  document.addEventListener("fullscreenchange", () => {
    fullscreen.textContent = document.fullscreenElement === game ? "Exit full screen" : "Full screen";
  });
}

function setInput(id, direction) {
  if (direction) {
    if (!inputs.has(id)) inputs.set(id, direction);
  } else {
    inputs.delete(id);
  }
  const held = new Set(inputs.values());
  for (const [name, button] of buttons) {
    button.classList.toggle("is-held", held.has(name));
  }
  runButton.classList.toggle("is-held", held.has("run"));
}

function clearInputs() {
  for (const id of inputs.keys()) setInput(id);
}

function isPlaying() {
  return scene !== null && picker.hidden;
}

window.addEventListener("keydown", event => {
  if (!isPlaying() || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    if (!event.repeat) jump();
    return;
  }
  const direction = keys[event.code] || (event.key === "Shift" ? "run" : null);
  if (!direction) return;
  event.preventDefault();
  setInput(event.code, direction);
});

window.addEventListener("keyup", event => {
  if (inputs.has(event.code)) setInput(event.code);
});
window.addEventListener("blur", clearInputs);

function bindHold(button, direction) {
  button.addEventListener("pointerdown", event => {
    if (!isPlaying() || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    setInput(event.pointerId, direction);
  });
  for (const eventType of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(eventType, event => setInput(event.pointerId));
  }
  button.addEventListener("keydown", event => {
    if (!isPlaying() || (event.key !== " " && event.key !== "Enter")) return;
    event.preventDefault();
    setInput(event.code, direction);
  });
  button.addEventListener("keyup", event => {
    if (event.key === " " || event.key === "Enter") setInput(event.code);
  });
  button.addEventListener("blur", () => {
    for (const id of ["Space", "Enter", "NumpadEnter"]) {
      if (inputs.get(id) === direction) setInput(id);
    }
  });
}

for (const [direction, button] of buttons) bindHold(button, direction);
bindHold(runButton, "run");

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load ${path}`));
    image.src = path;
  });
}

function canWalk(x, y) {
  if (y < 525 || y > 753 || x < 84 || x > 1464) return false;
  // Keep boots on the paving and clear of the foreground props.
  if (y > 720 && (x < 310 || x > 1010)) return false;
  return y <= 680 || (x >= 174 && x <= 1315);
}

function movePlayer(dx, dy) {
  const { x, y } = player;
  if (canWalk(x + dx, y)) player.x += dx;
  if (canWalk(player.x, y + dy)) player.y += dy;
  return Math.hypot(player.x - x, player.y - y);
}

function walk(seconds) {
  const held = new Set(inputs.values());
  const dx = Number(held.has("right")) - Number(held.has("left"));
  const dy = Number(held.has("down")) - Number(held.has("up"));
  const magnitude = Math.hypot(dx, dy);
  if (!magnitude) {
    player.stride = 0;
    player.idleTime += seconds;
    return;
  }

  const facingX = dx < 0 ? "left" : "right";
  const facingY = dy < 0 ? "up" : "down";
  for (const direction of [...inputs.values()].reverse()) {
    if ((dx && direction === facingX) || (dy && direction === facingY)) {
      player.facing = direction;
      if (direction === "left" || direction === "right") player.side = direction;
      break;
    }
  }

  const distance = (held.has("run") ? runSpeed : walkSpeed) * seconds / magnitude;
  const moved = movePlayer(dx * distance, dy * distance);
  player.stride = moved ? player.stride + moved : 0;
  player.idleTime = moved ? 0 : player.idleTime + seconds;
}

function jump() {
  if (!isPlaying() || player.jump !== null || scene.combat?.active) return;
  player.jump = 0;
  player.landing = 0;
  jumpButton.classList.add("is-active");
}

jumpButton.addEventListener("click", jump);
combatButton.addEventListener("click", () => {
  if (!isPlaying()) return;
  const { x, y, side, jump } = player;
  if (!scene.combat?.activate({ x, y, side, airborne: jump !== null })) return;
  player.stride = 0;
  combatButton.classList.add("is-active");
});

function updatePlayer(seconds) {
  const combat = scene.combat;
  const wasActive = combat?.active;
  combat?.update(seconds);
  combatButton.classList.toggle("is-active", Boolean(combat?.active));
  if (wasActive) return;
  walk(seconds);
  player.landing = Math.max(0, player.landing - seconds);
  if (player.jump !== null) {
    player.jump += seconds;
    if (player.jump >= jumpDuration) {
      player.jump = null;
      player.landing = landingDuration;
      jumpButton.classList.remove("is-active");
    }
  }
}

function drawPlayer(frame, pivotX, pivotY, mirror = false, lift = 0) {
  const scale = 1.35;
  context.imageSmoothingEnabled = false;
  context.save();
  context.translate(Math.round(player.x), Math.round(player.y - lift));
  if (mirror) context.scale(-1, 1);
  context.drawImage(frame, Math.round(-pivotX * scale), Math.round(-pivotY * scale),
    Math.round(frame.width * scale), Math.round(frame.height * scale));
  context.restore();
}

async function loadDartagnan() {
  const root = "assets/threemusketeers";
  const [backdrop, combat, ...frames] = await Promise.all([
    loadImage(`${root}/Areas/courtyard.png`),
    createDartagnanCombat(loadImage),
    ...directions.map(direction => Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        loadImage(`${root}/dartagnan/movement/${direction}/${direction}-${i + 1}.png`))
    ))
  ]);
  const sprites = new Map(directions.map((direction, i) => [direction, frames[i]]));
  return { backdrop, combat, sprites };
}

async function loadWizard() {
  const root = "assets/wizardzero";
  const [backdrop, combat, ...sequences] = await Promise.all([
    loadImage(`${root}/areas/NightimeCourtyard.png`),
    createWizardZeroCombat(loadImage),
    ...Object.entries(wizardAnimations).map(async ([name, baselines]) => {
      const frames = await Promise.all(baselines.map((y, i) =>
        loadImage(`${root}/zero/${name}/${name}-${String(i + 1).padStart(2, "0")}.png`)
      ));
      return [name, frames];
    })
  ]);
  return { backdrop, combat, animations: Object.fromEntries(sequences) };
}

function drawCharacter() {
  const progress = player.jump === null ? null : player.jump / jumpDuration;
  const lift = progress === null ? 0 : 4 * jumpHeight * progress * (1 - progress);
  const mirror = player.side === "left";
  const pose = scene.combat?.pose;

  if (pose) {
    drawPlayer(pose.frame, pose.pivotX, pose.pivotY, mirror, lift);
  } else if (scene.animations) {
    let name = "idle";
    let frame = Math.floor(player.idleTime * wizardIdleFramesPerSecond);
    if (progress !== null) {
      name = "jump";
      frame = Math.floor(progress * scene.animations.jump.length);
    } else if (player.landing) {
      name = "land";
      frame = Math.floor((1 - player.landing / landingDuration) * scene.animations.land.length);
    } else if (player.stride) {
      name = [...inputs.values()].includes("run") ? "run" : "walk";
      frame = Math.floor(player.stride / 25);
    }
    const sequence = scene.animations[name];
    const index = frame % sequence.length;
    const image = sequence[index];
    drawPlayer(image, image.width / 2, wizardAnimations[name][index], mirror && name !== "idle", lift);
  } else {
    const frames = scene.sprites.get(player.facing);
    const index = progress === null ? Math.floor(player.stride / 23) % frames.length : 1;
    drawPlayer(frames[index], spritePivot[player.facing], 79, false, lift);
  }
}

function resizeCanvas() {
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * density));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * density));
}

function placeCamera() {
  const scale = Math.max(canvas.width / courtyard.width, canvas.height / courtyard.height);
  const viewWidth = canvas.width / scale;
  const viewHeight = canvas.height / scale;
  const left = Math.max(courtyard.x, Math.min(
    player.x - viewWidth / 2, courtyard.x + courtyard.width - viewWidth
  ));
  const top = Math.max(courtyard.y, Math.min(
    player.y - viewHeight * 0.76, courtyard.y + courtyard.height - viewHeight
  ));
  context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
}

function render(time) {
  const seconds = Math.min((time - (previousTime ?? time)) / 1000, 0.05);
  previousTime = time;
  if (scene) {
    if (isPlaying()) updatePlayer(seconds);
    placeCamera();
    context.imageSmoothingEnabled = true;
    context.drawImage(scene.backdrop, courtyard.x, courtyard.y, courtyard.width, courtyard.height);
    context.fillStyle = "rgba(37, 23, 33, 0.26)";
    context.beginPath();
    context.ellipse(player.x, player.y - 3, 21, 7, 0, 0, Math.PI * 2);
    context.fill();
    drawCharacter();
    scene.combat?.drawEffects?.(context);
  }
  requestAnimationFrame(render);
}

function showPicker(show) {
  clearInputs();
  picker.hidden = !show;
  changeCharacter.hidden = show;
  for (const button of buttons.values()) button.disabled = show;
  runButton.disabled = show;
  jumpButton.disabled = show;
  combatButton.textContent = scene?.combat?.label ?? defaultCombatLabel;
  combatButton.disabled = show || !scene?.combat;
}

changeCharacter.addEventListener("click", () => {
  showPicker(true);
  status.textContent = "WASD or arrows · Shift to run · Space to jump";
  characterButtons[0].focus();
});

for (const button of characterButtons) {
  button.addEventListener("click", async () => {
    const id = button.dataset.character;
    for (const option of characterButtons) option.disabled = true;
    status.textContent = `Loading ${characterNames[id]}…`;
    try {
      if (!sceneCache.has(id)) {
        const loaded = await (id === "wizard" ? loadWizard() : loadDartagnan());
        sceneCache.set(id, loaded);
      }
      scene = sceneCache.get(id);
      scene.combat?.reset();
      Object.assign(player, initialPlayer);
      jumpButton.classList.remove("is-active");
      combatButton.classList.remove("is-active");
      showPicker(false);
      canvas.focus();
    } catch (error) {
      status.textContent = error.message;
      console.error(error);
    } finally {
      for (const option of characterButtons) option.disabled = false;
      if (!picker.hidden) button.focus();
    }
  });
}

showPicker(true);
resizeCanvas();
new ResizeObserver(resizeCanvas).observe(canvas);
requestAnimationFrame(render);
