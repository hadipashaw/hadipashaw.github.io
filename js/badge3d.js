import * as THREE from './libs/three.module.js';
import {
  afterDraw,
  createStudioRendererWithDetection,
  setupStudioEnvironment,
} from './three-helpers.js';
import { createHangingNameBadge } from './models3d.js';

// To replace with your own photo on GitHub, upload assets/images/profile.jpg (or .png / .webp)
const PORTRAIT_CANDIDATES = [
  'assets/images/profile.jpg',
  'assets/images/profile.png',
  'assets/images/profile.webp',
  'src/assets/images/engineer_portrait_1797430553237.jpg',
];

function createBadgeLighting(scene, isSoftwareGl) {
  const hemi = new THREE.HemisphereLight(0x88b4cc, 0x0a0e14, 0.45);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffe6cc, 1.42);
  keyLight.position.set(6.5, 7.2, 3.2);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.bias = -0.0005;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6fb4d8, 1.15);
  rimLight.position.set(-6.5, 4.5, -5.5);
  scene.add(rimLight);

  const glintLight = new THREE.DirectionalLight(0xffdcb8, 0.52);
  glintLight.position.set(-4.5, 5.8, 3.8);
  scene.add(glintLight);
}

export function initHeroBadge3D() {
  const canvas = document.getElementById('badge-3d-canvas');
  const stage = document.getElementById('badge-3d-stage');
  const fallback = document.getElementById('badge-2d-fallback');
  if (!canvas || !stage) return null;

  const showFallback = () => {
    if (fallback) fallback.hidden = false;
    canvas.hidden = true;
  };

  let renderer;
  let scene;
  let camera;
  let disposeEnv = () => {};
  let anchor;
  let badgeGroup;
  let isSoftwareGl = false;

  try {
    const created = createStudioRendererWithDetection(canvas, true);
    renderer = created.renderer;
    isSoftwareGl = created.isSoftwareGl;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(
      isSoftwareGl
        ? Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 1.5)
        : Math.min(window.devicePixelRatio || 1, 2)
    );

    scene = new THREE.Scene();
    scene.environmentIntensity = 0.28;

    camera = new THREE.PerspectiveCamera(34, 0.75, 0.1, 40);
    camera.position.set(0, 0.12, 6.55);
    camera.lookAt(0, 0.12, 0);

    try {
      disposeEnv = setupStudioEnvironment(renderer, scene);
    } catch {
      // Continue gracefully without PMREM environment if GPU/WebGL1 restricts float targets
      scene.environment = null;
    }

    createBadgeLighting(scene, isSoftwareGl);

    const maxAnisotropy = Math.max(1, renderer.capabilities.getMaxAnisotropy());
    const preloadedPortrait = document.getElementById('badge-fallback-img');
    const readyPortrait =
      preloadedPortrait && preloadedPortrait.complete && preloadedPortrait.naturalWidth > 0
        ? preloadedPortrait
        : null;

    anchor = createHangingNameBadge({
      portraitImg: readyPortrait,
      isSoftwareGl,
      maxAnisotropy,
    });
    scene.add(anchor);
    badgeGroup = anchor.userData.badgeGroup;
  } catch {
    showFallback();
    return null;
  }

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      anchor.userData.redrawText?.();
    });
  }

  const syncPortraitEls = (src) => {
    const fbImg = document.getElementById('badge-fallback-img');
    if (fbImg && fbImg.getAttribute('src') !== src) fbImg.src = src;
    const aboutImg = document.getElementById('about-profile-img');
    if (aboutImg && aboutImg.getAttribute('src') !== src) aboutImg.src = src;
  };

  const loadPortraitCandidate = (idx = 0) => {
    if (idx >= PORTRAIT_CANDIDATES.length) return;
    const src = PORTRAIT_CANDIDATES[idx];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      anchor.userData.updatePortrait(img);
      syncPortraitEls(src);
    };
    img.onerror = () => {
      loadPortraitCandidate(idx + 1);
    };
    img.src = src;
  };

  const fbImgEl = document.getElementById('badge-fallback-img');
  if (fbImgEl && fbImgEl.complete && fbImgEl.naturalWidth > 0) {
    // Already decoded and passed directly into createHangingNameBadge
  } else if (fbImgEl) {
    fbImgEl.addEventListener(
      'load',
      () => {
        if (fbImgEl.naturalWidth > 0) {
          anchor.userData.updatePortrait(fbImgEl);
        }
      },
      { once: true }
    );
    fbImgEl.addEventListener('error', () => loadPortraitCandidate(1), { once: true });
  } else {
    loadPortraitCandidate(0);
  }

  function resize() {
    const w = stage.clientWidth || 340;
    const h = stage.clientHeight || 480;
    const aspect = w / h;
    camera.aspect = aspect;
    camera.position.z = Math.max(6.55, 4.9 / Math.max(aspect, 0.45));
    camera.lookAt(0, 0.12, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(stage);

  let isDragging = false;
  let dragMoved = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let yawTarget = -0.12;
  let yawCurrent = -0.12;
  let yawVelocity = 0;
  let pitchTarget = 0.03;
  let pitchCurrent = 0.03;
  let swingTarget = 0;
  let swingCurrent = 0;
  let pointerHoverX = 0;
  let pointerHoverY = 0;
  let paused = false;

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    anchor.userData.ensureBackPainted?.();
    isDragging = true;
    dragMoved = 0;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    yawVelocity = 0;
    if (e.pointerType === 'mouse') {
      stage.setPointerCapture?.(e.pointerId);
    }
  });

  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    pointerHoverX = ((e.clientX - r.left) / Math.max(r.width, 1)) * 2 - 1;
    pointerHoverY = ((e.clientY - r.top) / Math.max(r.height, 1)) * 2 - 1;

    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragMoved += Math.hypot(dx, dy);

    yawTarget += dx * 0.011;
    yawVelocity = dx * 0.008;
    pitchTarget = THREE.MathUtils.clamp(pitchTarget + dy * 0.004, -0.22, 0.22);
    swingTarget = THREE.MathUtils.clamp(dx * 0.0035, -0.09, 0.09);
  });

  function endDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    if (e.pointerType === 'mouse') {
      stage.releasePointerCapture?.(e.pointerId);
    }
    if (dragMoved < 6) {
      yawTarget += Math.PI;
      swingTarget = 0.045;
    }
  }

  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => {
    pointerHoverX = 0;
    pointerHoverY = 0;
  });

  stage.addEventListener('dragover', (e) => {
    e.preventDefault();
  });
  stage.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => anchor.userData.updatePortrait(img);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Clock();
  let rafId = 0;
  let cancelAfterDraw = null;
  let contextLost = false;
  let firstFrameDrawn = false;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    showFallback();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    canvas.hidden = false;
    if (fallback) fallback.hidden = true;
    scheduleNext();
  });

  function scheduleNext() {
    if (paused || contextLost) return;
    if (isSoftwareGl) {
      cancelAfterDraw = afterDraw(renderer, tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick() {
    if (paused || contextLost) return;
    try {
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      if (!isDragging) {
        if (Math.abs(yawVelocity) > 0.0005) {
          yawTarget += yawVelocity;
          yawVelocity *= Math.pow(0.08, delta);
        }
        pitchTarget = THREE.MathUtils.damp(pitchTarget, -pointerHoverY * 0.07 + 0.02, 4, delta);
        swingTarget = THREE.MathUtils.damp(swingTarget, 0, 4, delta);
      }

      const idleYaw = !reduceMotion && !isDragging ? Math.sin(elapsed * 0.72) * 0.14 : 0;
      const idleSwingZ = !reduceMotion ? Math.sin(elapsed * 1.15) * 0.02 : 0;
      const idleSwingX = !reduceMotion ? Math.cos(elapsed * 0.85) * 0.012 : 0;

      yawCurrent = THREE.MathUtils.damp(yawCurrent, yawTarget + idleYaw + pointerHoverX * 0.15, 7, delta);
      pitchCurrent = THREE.MathUtils.damp(pitchCurrent, pitchTarget, 6, delta);
      swingCurrent = THREE.MathUtils.damp(swingCurrent, swingTarget, 6, delta);

      anchor.rotation.z = swingCurrent + idleSwingZ;
      anchor.rotation.x = pitchCurrent + idleSwingX;
      badgeGroup.rotation.y = yawCurrent;

      renderer.render(scene, camera);

      if (!firstFrameDrawn) {
        firstFrameDrawn = true;
        canvas.hidden = false;
        if (fallback) fallback.hidden = true;
        const scheduleBack = () => anchor.userData.ensureBackPainted?.();
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(scheduleBack, { timeout: 600 });
        } else {
          window.setTimeout(scheduleBack, 120);
        }
      }

      scheduleNext();
    } catch {
      showFallback();
    }
  }

  tick();

  return {
    setPaused(nextPaused) {
      if (paused === nextPaused) return;
      paused = nextPaused;
      if (paused) {
        cancelAnimationFrame(rafId);
        cancelAfterDraw?.();
      } else {
        clock.getDelta();
        scheduleNext();
      }
    },
    dispose() {
      paused = true;
      cancelAnimationFrame(rafId);
      cancelAfterDraw?.();
      ro?.disconnect();
      disposeEnv();
      renderer.dispose();
    },
  };
}
