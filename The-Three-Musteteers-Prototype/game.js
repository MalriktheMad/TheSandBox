"use strict";

const canvas = document.querySelector("#courtyard");
const context = canvas.getContext("2d");
const status = document.querySelector("#status");
const game = document.querySelector("#game");
const fullscreen = document.querySelector("#fullscreen");
const directions = ["down", "left", "right", "up"];
const keys = {
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up"
};
const buttons = new Map([...document.querySelectorAll("[data-direction]")]
  .map(button => [button.dataset.direction, button]));
const inputs = new Map();
const player = { x: 760, y: 637, facing: "down", stride: 0 };
const spritePivot = { down: 34, left: 35, right: 43, up: 38 };
const walkSpeed = 245;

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
}

window.addEventListener("keydown", event => {
  const direction = keys[event.code];
  if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  setInput(event.code, direction);
});

window.addEventListener("keyup", event => {
  if (keys[event.code]) setInput(event.code);
});

window.addEventListener("blur", () => {
  for (const id of inputs.keys()) setInput(id);
});

for (const [direction, button] of buttons) {
  button.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    setInput(event.pointerId, direction);
  });
  for (const eventType of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(eventType, event => setInput(event.pointerId));
  }
  button.addEventListener("keydown", event => {
    if (event.key !== " " && event.key !== "Enter") return;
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
  // Keep boots inside the paving visible through the bezel.
  if (y > 720 && (x < 310 || x > 1010)) return false;
  return y <= 680 || (x >= 174 && x <= 1315);
}

function walk(seconds) {
  const held = new Set(inputs.values());
  const dx = Number(held.has("right")) - Number(held.has("left"));
  const dy = Number(held.has("down")) - Number(held.has("up"));
  const magnitude = Math.hypot(dx, dy);
  if (!magnitude) {
    player.stride = 0;
    return;
  }

  const facingX = dx < 0 ? "left" : "right";
  const facingY = dy < 0 ? "up" : "down";
  for (const direction of [...inputs.values()].reverse()) {
    if ((dx && direction === facingX) || (dy && direction === facingY)) {
      player.facing = direction;
      break;
    }
  }

  const priorX = player.x;
  const priorY = player.y;
  const distance = walkSpeed * seconds / magnitude;
  const x = priorX + dx * distance;
  const y = priorY + dy * distance;
  if (canWalk(x, priorY)) player.x = x;
  if (canWalk(player.x, y)) player.y = y;
  const moved = Math.hypot(player.x - priorX, player.y - priorY);
  player.stride = moved ? player.stride + moved : 0;
}

async function start() {
  const [backdrop, ...frames] = await Promise.all([
    loadImage("assets/Areas/courtyard.png"),
    ...directions.map(direction => Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        loadImage(`assets/dartagnan/movement/${direction}/${direction}-${i + 1}.png`))
    ))
  ]);
  const sprites = new Map(directions.map((direction, i) => [direction, frames[i]]));
  let previousTime;

  function render(time) {
    walk(Math.min((time - (previousTime ?? time)) / 1000, 0.05));
    previousTime = time;

    context.imageSmoothingEnabled = true;
    context.drawImage(backdrop, 20, 48, 1496, 748);

    context.fillStyle = "rgba(37, 23, 33, 0.26)";
    context.beginPath();
    context.ellipse(player.x, player.y - 3, 21, 7, 0, 0, Math.PI * 2);
    context.fill();

    const frame = sprites.get(player.facing)[Math.floor(player.stride / 23) % 4];
    const scale = 1.35;
    context.imageSmoothingEnabled = false;
    context.drawImage(frame,
      Math.round(player.x - spritePivot[player.facing] * scale),
      Math.round(player.y - 79 * scale),
      Math.round(frame.width * scale), Math.round(frame.height * scale));
    requestAnimationFrame(render);
  }

  status.textContent = "Move with WASD, arrow keys, or the D-pad.";
  requestAnimationFrame(render);
}

start().catch(error => {
  status.textContent = error.message;
  console.error(error);
});
