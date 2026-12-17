import { initHeroBadge3D } from './badge3d.js';

function initCard3DTilt() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(hover: none)').matches;
  if (reduceMotion || isTouch) return;

  const tiltTargets = document.querySelectorAll(
    '.skill-card, .project-card, .identity-card, .scope-card, .contact-strip, .lang-pill, .tl-item'
  );

  tiltTargets.forEach((el) => {
    const isLarge =
      el.classList.contains('contact-strip') ||
      el.classList.contains('scope-card') ||
      el.classList.contains('game-card');
    const maxDeg = isLarge ? 3.0 : 6.5;

    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
      const rx = (0.5 - py) * maxDeg * 2;
      const ry = (px - 0.5) * maxDeg * 2;
      el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      el.style.transform = `perspective(1050px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
    });

    el.addEventListener('pointerleave', () => {
      el.style.transform = '';
    });
  });
}

function initAmbientSpotlight() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(hover: none)').matches;
  if (reduceMotion || isTouch) return;

  let rafId = 0;
  let targetX = 50;
  let targetY = 24;

  const commit = () => {
    rafId = 0;
    document.documentElement.style.setProperty('--sx', `${targetX.toFixed(1)}%`);
    document.documentElement.style.setProperty('--sy', `${targetY.toFixed(1)}%`);
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      targetX = (e.clientX / vw) * 100;
      targetY = (e.clientY / vh) * 100;
      if (!rafId) rafId = window.requestAnimationFrame(commit);
    },
    { passive: true }
  );
}

document.addEventListener('DOMContentLoaded', () => {
  initHeroBadge3D();
  initCard3DTilt();
  initAmbientSpotlight();
});
