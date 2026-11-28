"use strict";

async function createWizardZeroCombat(loadImage) {
  const root = "assets/wizardzero/zero/cast";
  const pivots = [[28, 88], [24, 86], [24, 86], [24, 85], [27, 85], [27, 86], [27, 85]];
  const [trail, ...frames] = await Promise.all([
    loadImage(`${root}/projectile-trail.png`),
    ...pivots.map((_, index) => loadImage(`${root}/cast-0${index + 1}.png`))
  ]);
  const poses = frames.map((frame, index) => {
    const [pivotX, pivotY] = pivots[index];
    return { frame, pivotX, pivotY };
  });
  const frameDuration = 0.085;
  const releaseTime = frameDuration * (poses.length - 1);
  const castDuration = frameDuration * poses.length;
  const projectileDuration = 0.56;
  let cast = null;
  let projectile = null;

  function advanceProjectile(seconds) {
    if (!projectile) return;
    projectile.age += seconds;
    projectile.x += projectile.direction * 680 * seconds;
    if (projectile.age >= projectileDuration) projectile = null;
  }

  return {
    label: "Cast",
    get active() { return cast !== null; },
    get pose() {
      return cast ? poses[Math.floor(cast.elapsed / frameDuration)] : null;
    },
    activate({ airborne, x, y, side }) {
      if (airborne || cast) return false;
      cast = { x, y, direction: side === "left" ? -1 : 1, elapsed: 0 };
      return true;
    },
    update(seconds) {
      advanceProjectile(seconds);
      if (!cast) return;

      const beforeRelease = cast.elapsed < releaseTime;
      cast.elapsed += seconds;
      if (beforeRelease && cast.elapsed >= releaseTime) {
        projectile = {
          x: cast.x + cast.direction * 52,
          y: cast.y - 76,
          direction: cast.direction,
          age: 0
        };
        advanceProjectile(cast.elapsed - releaseTime);
      }
      if (cast.elapsed >= castDuration) cast = null;
    },
    drawEffects(context) {
      if (!projectile) return;
      context.save();
      context.translate(Math.round(projectile.x), Math.round(projectile.y));
      if (projectile.direction < 0) context.scale(-1, 1);
      context.globalAlpha = Math.min(1, (projectileDuration - projectile.age) / 0.16);
      context.imageSmoothingEnabled = false;
      context.drawImage(trail, -95, -23);
      context.restore();
    },
    reset() {
      cast = null;
      projectile = null;
    }
  };
}
