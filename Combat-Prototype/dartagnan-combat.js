"use strict";

async function createDartagnanCombat(loadImage) {
  const frame = await loadImage("assets/threemusketeers/dartagnan/combat/thrust.png");
  const thrustPose = { frame, pivotX: 38, pivotY: 79 };
  let remaining = 0;

  return {
    label: "Thrust",
    get active() { return remaining > 0; },
    get pose() { return remaining > 0 ? thrustPose : null; },
    activate({ airborne }) {
      if (airborne || remaining > 0) return false;
      remaining = 0.27;
      return true;
    },
    update(seconds) {
      remaining = Math.max(0, remaining - seconds);
    },
    reset() {
      remaining = 0;
    }
  };
}
