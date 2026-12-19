import * as THREE from './libs/three.module.js';
import { RoomEnvironment } from './libs/environments/RoomEnvironment.js';

function isSoftwareRenderer(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function detectSoftwareGl() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const sw = isSoftwareRenderer(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return sw;
  } catch {
    return true;
  }
}

export function createStudioRenderer(canvas, isSoftwareGl, alpha = false) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    alpha,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

export function createStudioRendererWithDetection(canvas, alpha = false) {
  const attrs = {
    alpha,
    antialias: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  };
  const gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs);
  if (!gl) {
    throw new Error('WebGL unavailable');
  }
  const isSoftwareGl = isSoftwareRenderer(gl);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl,
    antialias: true,
    alpha,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return { renderer, isSoftwareGl };
}

export function setupStudioEnvironment(renderer, scene) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  pmremGenerator.dispose();
  return () => envRT.dispose();
}

export function createStudioLights(scene, isSoftwareGl, shadowBounds = 12) {
  const hemi = new THREE.HemisphereLight(0x88b4cc, 0x10161e, 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffdfb8, 2.25);
  keyLight.position.set(6, 10, 7);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.camera.left = -shadowBounds;
    keyLight.shadow.camera.right = shadowBounds;
    keyLight.shadow.camera.top = shadowBounds;
    keyLight.shadow.camera.bottom = -shadowBounds;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x5da0c4, 1.35);
  rimLight.position.set(-7, 5, -8);
  scene.add(rimLight);

  const copperFill = new THREE.PointLight(0xd98a52, 1.4, 24, 1.6);
  copperFill.position.set(3.5, 2.6, 4.2);
  scene.add(copperFill);

  return { hemi, keyLight, rimLight, copperFill };
}

export function afterDraw(renderer, cb) {
  let timerId = 0;
  let cancelled = false;
  try {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (cancelled) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!cancelled) cb();
          }, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    } else {
      timerId = window.setTimeout(() => {
        if (!cancelled) cb();
      }, 80);
    }
  } catch {
    timerId = window.setTimeout(() => {
      if (!cancelled) cb();
    }, 80);
  }
  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
  };
}

export function makeContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makePcbGroundTexture(maxAnisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, 1024, 1024);

  // Fine grid
  ctx.strokeStyle = 'rgba(74, 124, 150, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Copper PCB traces
  ctx.strokeStyle = 'rgba(193, 127, 79, 0.24)';
  ctx.lineWidth = 2;
  const seedLines = [
    [64, 128, 320, 128, 384, 192, 640, 192],
    [192, 64, 192, 352, 256, 416, 256, 768],
    [512, 64, 512, 288, 576, 352, 896, 352],
    [128, 576, 448, 576, 512, 640, 832, 640],
    [704, 128, 704, 480, 768, 544, 768, 960],
    [320, 768, 448, 896, 896, 896],
  ];
  for (const pts of seedLines) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) {
      ctx.lineTo(pts[i], pts[i + 1]);
    }
    ctx.stroke();

    // Copper via pads at start & end
    for (const [vx, vy] of [[pts[0], pts[1]], [pts[pts.length - 2], pts[pts.length - 1]]]) {
      ctx.beginPath();
      ctx.arc(vx, vy, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(224, 168, 116, 0.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(vx, vy, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#090d12';
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function makeBrushedRoughnessTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 64 + Math.floor(Math.random() * 68);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function createRoundedRectShape(width, height, radius) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

export function createRoundedRectWithHoleShape(outerW, outerH, outerR, innerW, innerH, innerR) {
  const outer = createRoundedRectShape(outerW, outerH, outerR);
  const hole = new THREE.Path();
  const x = -innerW / 2;
  const y = -innerH / 2;
  hole.moveTo(x + innerR, y);
  hole.lineTo(x, y + innerR);
  hole.lineTo(x, y + innerH - innerR);
  hole.quadraticCurveTo(x, y + innerH, x + innerR, y + innerH);
  hole.lineTo(x + innerW - innerR, y + innerH);
  hole.quadraticCurveTo(x + innerW, y + innerH, x + innerW, y + innerH - innerR);
  hole.lineTo(x + innerW, y + innerR);
  hole.quadraticCurveTo(x + innerW, y, x + innerW - innerR, y);
  hole.lineTo(x + innerR, y);
  outer.holes.push(hole);
  return outer;
}
