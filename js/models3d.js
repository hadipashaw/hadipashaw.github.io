import * as THREE from './libs/three.module.js';
import qrcode from './libs/qrcode.mjs';
import {
  createRoundedRectShape,
  createRoundedRectWithHoleShape,
  makeBrushedRoughnessTexture,
} from './three-helpers.js';

function drawRoundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawScannableQr(ctx, url, x, y, boxSize) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();

  // High-contrast light quiet-zone card for fast scanning
  drawRoundRectPath(ctx, x, y, boxSize, boxSize, 22);
  ctx.fillStyle = '#eef2f5';
  ctx.fill();

  drawRoundRectPath(ctx, x, y, boxSize, boxSize, 22);
  ctx.strokeStyle = '#c17f4f';
  ctx.lineWidth = 4;
  ctx.stroke();

  const quietMargin = Math.round(boxSize * 0.08);
  const drawArea = boxSize - quietMargin * 2;
  const cell = Math.floor(drawArea / count);
  const totalGrid = cell * count;
  const ox = Math.round(x + (boxSize - totalGrid) / 2);
  const oy = Math.round(y + (boxSize - totalGrid) / 2);

  ctx.fillStyle = '#0a0d11';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }
  }
}

export function createHangingNameBadge({ portraitImg = null, isSoftwareGl = false, maxAnisotropy = 4 } = {}) {
  const anchor = new THREE.Group();
  anchor.name = 'HangingBadgeAnchor';

  const badgeGroup = new THREE.Group();
  const cardW = 2.35;
  const cardH = 3.4;
  const cardD = 0.095;
  const cardCenterY = -2.35;

  const brushedTex = makeBrushedRoughnessTexture();

  // 1. Dark anodized core chassis
  const chassisShape = createRoundedRectShape(cardW, cardH, 0.17);
  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
    depth: cardD,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 22,
  });
  chassisGeo.center();
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x0f151c,
    metalness: 0.62,
    roughness: 0.44,
    roughnessMap: brushedTex,
    envMapIntensity: 0.45,
  });
  const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
  chassisMesh.position.y = cardCenterY;
  chassisMesh.castShadow = !isSoftwareGl;
  chassisMesh.receiveShadow = true;
  badgeGroup.add(chassisMesh);

  // 2. Brushed copper perimeter bezel
  const bezelShape = createRoundedRectWithHoleShape(
    cardW + 0.07,
    cardH + 0.07,
    0.19,
    cardW - 0.13,
    cardH - 0.13,
    0.12
  );
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 22,
  });
  bezelGeo.center();
  const bezelMat = new THREE.MeshPhysicalMaterial({
    color: 0xc88452,
    metalness: 0.88,
    roughness: 0.28,
    roughnessMap: brushedTex,
    clearcoat: 0.25,
    envMapIntensity: 0.65,
  });
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.set(0, cardCenterY, cardD * 0.5 + 0.018);
  bezelMesh.castShadow = !isSoftwareGl;
  badgeGroup.add(bezelMesh);

  // 3. Front ID Plate CanvasTexture (1280x1850 tuned to match screen scale with bold crisp typography & QR)
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = 1280;
  frontCanvas.height = 1850;
  const fCtx = frontCanvas.getContext('2d');
  const frontTex = new THREE.CanvasTexture(frontCanvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = maxAnisotropy;
  if (maxAnisotropy >= 8 && !isSoftwareGl) {
    frontTex.minFilter = THREE.LinearMipmapLinearFilter;
    frontTex.generateMipmaps = true;
  } else {
    frontTex.minFilter = THREE.LinearFilter;
    frontTex.generateMipmaps = false;
  }
  frontTex.magFilter = THREE.LinearFilter;

  // Cache static background + PCB traces + QR once so portrait/font updates stay instant
  const frontStaticCanvas = document.createElement('canvas');
  frontStaticCanvas.width = 1280;
  frontStaticCanvas.height = 1850;
  const fsCtx = frontStaticCanvas.getContext('2d');

  (function paintFrontStatic() {
    const W = frontStaticCanvas.width;
    const H = frontStaticCanvas.height;

    const bg = fsCtx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0a0f15');
    bg.addColorStop(0.5, '#101720');
    bg.addColorStop(1, '#080c11');
    fsCtx.fillStyle = bg;
    fsCtx.fillRect(0, 0, W, H);

    // Precision copper PCB trace artwork
    fsCtx.strokeStyle = 'rgba(193, 127, 79, 0.24)';
    fsCtx.lineWidth = 4;
    const traces = [
      [80, 150, 260, 150, 310, 200, 1200, 200],
      [90, 1300, 340, 1300, 390, 1250, 1190, 1250],
      [1150, 310, 1150, 780, 1080, 850, 1080, 1180],
    ];
    for (const t of traces) {
      fsCtx.beginPath();
      fsCtx.moveTo(t[0], t[1]);
      for (let i = 2; i < t.length; i += 2) fsCtx.lineTo(t[i], t[i + 1]);
      fsCtx.stroke();

      for (const [vx, vy] of [[t[0], t[1]], [t[t.length - 2], t[t.length - 1]]]) {
        fsCtx.beginPath();
        fsCtx.arc(vx, vy, 8, 0, Math.PI * 2);
        fsCtx.fillStyle = '#c17f4f';
        fsCtx.fill();
        fsCtx.beginPath();
        fsCtx.arc(vx, vy, 3.5, 0, Math.PI * 2);
        fsCtx.fillStyle = '#0a0f15';
        fsCtx.fill();
      }
    }

    // Header bar
    fsCtx.fillStyle = '#c17f4f';
    fsCtx.fillRect(84, 82, W - 168, 6);

    fsCtx.fillStyle = '#e0a874';
    fsCtx.font = '700 38px monospace';
    fsCtx.textAlign = 'left';
    fsCtx.fillText('HADI PASHAEI', 90, 142);

    fsCtx.fillStyle = '#6fb4d8';
    fsCtx.textAlign = 'right';
    fsCtx.font = '700 36px monospace';
    fsCtx.fillText('EE · PLC', W - 90, 142);

    const divGrad = fsCtx.createLinearGradient(140, 0, W - 140, 0);
    divGrad.addColorStop(0, 'rgba(193,127,79,0)');
    divGrad.addColorStop(0.5, 'rgba(224,168,116,0.9)');
    divGrad.addColorStop(1, 'rgba(193,127,79,0)');
    fsCtx.fillStyle = divGrad;
    fsCtx.fillRect(140, 1140, W - 280, 4);

    // Left Spec Column (large legible text)
    const colX = 92;
    fsCtx.textAlign = 'left';

    fsCtx.fillStyle = '#7b8794';
    fsCtx.font = '700 30px monospace';
    fsCtx.fillText('STACK', colX, 1255);
    fsCtx.fillStyle = '#eef2f5';
    fsCtx.font = '700 42px monospace';
    fsCtx.fillText('PLC · Arduino', colX, 1315);
    fsCtx.fillStyle = '#e0a874';
    fsCtx.font = '700 42px monospace';
    fsCtx.fillText('Python · Linux', colX, 1378);

    fsCtx.fillStyle = '#7b8794';
    fsCtx.font = '700 30px monospace';
    fsCtx.fillText('WEBSITE', colX, 1495);
    fsCtx.fillStyle = '#6fb4d8';
    fsCtx.font = '700 40px monospace';
    fsCtx.fillText('hadipasha.github.io', colX, 1555);

    // Large Scannable QR Code for https://hadipasha.github.io (generated once)
    drawScannableQr(fsCtx, 'https://hadipasha.github.io', 760, 1210, 420);

    fsCtx.textAlign = 'center';
    fsCtx.fillStyle = '#c7d0d9';
    fsCtx.font = '700 28px monospace';
    fsCtx.fillText('SCAN QR', 970, 1682);

    // Bottom status bar
    fsCtx.fillStyle = '#c17f4f';
    fsCtx.fillRect(84, 1754, W - 168, 6);
  })();

  let currentImg = portraitImg;

  function redrawFront(img = currentImg) {
    currentImg = img;
    const W = frontCanvas.width;

    // Blit cached static layer (gradient, PCB traces, specs, QR)
    fCtx.drawImage(frontStaticCanvas, 0, 0);

    // Crisp portrait window
    const pSize = 660;
    const px = (W - pSize) / 2;
    const py = 210;

    fCtx.save();
    drawRoundRectPath(fCtx, px, py, pSize, pSize, 42);
    fCtx.fillStyle = '#121a24';
    fCtx.fill();
    fCtx.clip();

    if (img && img.complete && img.naturalWidth > 0) {
      const scale = Math.max(pSize / img.naturalWidth, pSize / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      const dx = px + (pSize - dw) / 2;
      const dy = py + (pSize - dh) / 2;
      fCtx.drawImage(img, dx, dy, dw, dh);
    } else {
      fCtx.fillStyle = '#121a24';
      fCtx.fillRect(px, py, pSize, pSize);
      fCtx.fillStyle = '#e0a874';
      fCtx.font = '800 180px Vazirmatn, sans-serif';
      fCtx.textAlign = 'center';
      fCtx.fillText('HP', W / 2, py + pSize * 0.58);
    }
    fCtx.restore();

    drawRoundRectPath(fCtx, px, py, pSize, pSize, 42);
    fCtx.strokeStyle = '#e0a874';
    fCtx.lineWidth = 8;
    fCtx.stroke();

    // Bold readable name & role (redrawn when Vazirmatn font finishes loading)
    fCtx.textAlign = 'center';
    fCtx.fillStyle = '#eef2f5';
    fCtx.font = '800 116px Vazirmatn, sans-serif';
    fCtx.fillText('هادی پاشایی', W / 2, 1005);

    fCtx.fillStyle = '#e0a874';
    fCtx.font = '600 46px Vazirmatn, sans-serif';
    fCtx.fillText('مهندس برق · PLC و رباتیک', W / 2, 1085);

    frontTex.needsUpdate = true;
  }
  redrawFront(portraitImg);

  // Direct MeshPhysicalMaterial with clearcoat gives crisp laminated sheen WITHOUT any transmission blur!
  const frontMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW - 0.14, cardH - 0.14),
    new THREE.MeshPhysicalMaterial({
      map: frontTex,
      roughness: 0.58,
      metalness: 0.02,
      clearcoat: 0.48,
      clearcoatRoughness: 0.14,
      reflectivity: 0.4,
      envMapIntensity: 0.25,
    })
  );
  frontMesh.position.set(0, cardCenterY, cardD * 0.5 + 0.032);
  badgeGroup.add(frontMesh);

  // 4. Back Spec Plate (1280x1850 sharp, painted lazily after frame 1 or immediately on flip)
  const backCanvas = document.createElement('canvas');
  backCanvas.width = 1280;
  backCanvas.height = 1850;
  const bCtx = backCanvas.getContext('2d');
  bCtx.fillStyle = '#0a0f15';
  bCtx.fillRect(0, 0, 1280, 1850);

  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.colorSpace = THREE.SRGBColorSpace;
  backTex.anisotropy = maxAnisotropy;
  if (maxAnisotropy >= 8 && !isSoftwareGl) {
    backTex.minFilter = THREE.LinearMipmapLinearFilter;
    backTex.generateMipmaps = true;
  } else {
    backTex.minFilter = THREE.LinearFilter;
    backTex.generateMipmaps = false;
  }
  backTex.magFilter = THREE.LinearFilter;

  let backPainted = false;
  function ensureBackPainted() {
    if (backPainted) return;
    backPainted = true;
    bCtx.fillStyle = '#0a0f15';
    bCtx.fillRect(0, 0, 1280, 1850);

    bCtx.fillStyle = '#151e28';
    bCtx.fillRect(0, 130, 1280, 150);
    bCtx.fillStyle = '#c17f4f';
    bCtx.fillRect(0, 280, 1280, 6);

    bCtx.fillStyle = '#e0a874';
    bCtx.font = '700 42px monospace';
    bCtx.textAlign = 'center';
    bCtx.fillText('HADI PASHAEI // ENGINEERING PASS', 640, 420);

    bCtx.strokeStyle = 'rgba(74, 124, 150, 0.45)';
    bCtx.lineWidth = 4;
    drawRoundRectPath(bCtx, 104, 500, 1072, 680, 28);
    bCtx.stroke();

    const specs = [
      ['NAME', 'هادی پاشایی / Hadi Pashaei'],
      ['FIELD', 'Electrical Engineering'],
      ['PLC', 'Ladder Logic · FBD · STL'],
      ['EMBEDDED', 'Arduino (C++) · OLED'],
      ['SOFTWARE', 'Python · Linux · NetSec'],
      ['TELEGRAM', '@Hadipashaw'],
      ['WEBSITE', 'hadipasha.github.io'],
    ];
    let sy = 605;
    for (const [k, v] of specs) {
      bCtx.textAlign = 'left';
      bCtx.fillStyle = '#7b8794';
      bCtx.font = '700 30px monospace';
      bCtx.fillText(k, 152, sy);
      bCtx.textAlign = 'right';
      bCtx.fillStyle = '#eef2f5';
      bCtx.font = '600 34px Vazirmatn, sans-serif';
      bCtx.fillText(v, 1128, sy);
      sy += 82;
    }

    bCtx.fillStyle = '#e0a874';
    let bx = 225;
    for (let i = 0; i < 64; i++) {
      const bw = i % 5 === 0 ? 12 : i % 3 === 0 ? 8 : 4;
      if (i % 2 === 0) bCtx.fillRect(bx, 1330, bw, 170);
      bx += bw + 7;
    }
    bCtx.textAlign = 'center';
    bCtx.fillStyle = '#8fa4b8';
    bCtx.font = '700 34px monospace';
    bCtx.fillText('hadipasha.github.io', 640, 1580);
    backTex.needsUpdate = true;
  }

  const backMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW - 0.14, cardH - 0.14),
    new THREE.MeshPhysicalMaterial({
      map: backTex,
      roughness: 0.58,
      metalness: 0.04,
      clearcoat: 0.4,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.25,
    })
  );
  backMesh.rotation.y = Math.PI;
  backMesh.position.set(0, cardCenterY, -cardD * 0.5 - 0.032);
  badgeGroup.add(backMesh);

  // 5. 4 Corner Hex Rivets
  const rivetGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.038, 6);
  rivetGeo.rotateX(Math.PI / 2);
  const rivetMat = new THREE.MeshStandardMaterial({
    color: 0xe0a874,
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 0.6,
  });
  [
    [-cardW * 0.42, cardCenterY + cardH * 0.44],
    [cardW * 0.42, cardCenterY + cardH * 0.44],
    [-cardW * 0.42, cardCenterY - cardH * 0.44],
    [cardW * 0.42, cardCenterY - cardH * 0.44],
  ].forEach(([rx, ry]) => {
    const rivet = new THREE.Mesh(rivetGeo, rivetMat);
    rivet.position.set(rx, ry, cardD * 0.5 + 0.042);
    badgeGroup.add(rivet);
  });

  // 6. Hanging Steel Clasp + Woven Lanyard Strap going past the top viewport edge
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb7c6d4,
    metalness: 0.92,
    roughness: 0.2,
    envMapIntensity: 0.65,
  });
  const topCardY = cardCenterY + cardH * 0.5;

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.15, 0.13), steelMat);
  bridge.position.set(0, topCardY + 0.06, 0);
  badgeGroup.add(bridge);

  const swivel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 16), steelMat);
  swivel.position.set(0, topCardY + 0.21, 0);
  badgeGroup.add(swivel);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 12, 28), steelMat);
  ring.position.set(0, topCardY + 0.37, 0);
  badgeGroup.add(ring);

  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x161e28,
    roughness: 0.88,
    metalness: 0.05,
    envMapIntensity: 0.3,
  });
  const leftStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, topCardY + 0.45, 0.01),
    new THREE.Vector3(-0.18, topCardY + 1.35, 0.02),
    new THREE.Vector3(-0.34, 0.2, 0.01),
    new THREE.Vector3(-0.48, 1.5, 0),
  ]);
  const rightStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, topCardY + 0.45, -0.01),
    new THREE.Vector3(0.18, topCardY + 1.35, -0.02),
    new THREE.Vector3(0.34, 0.2, -0.01),
    new THREE.Vector3(0.48, 1.5, 0),
  ]);
  const leftStrap = new THREE.Mesh(new THREE.TubeGeometry(leftStrapCurve, 28, 0.052, 8, false), strapMat);
  const rightStrap = new THREE.Mesh(new THREE.TubeGeometry(rightStrapCurve, 28, 0.052, 8, false), strapMat);
  badgeGroup.add(leftStrap, rightStrap);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.13), bezelMat);
  collar.position.set(0, topCardY + 0.48, 0);
  badgeGroup.add(collar);

  anchor.position.set(0, 2.35, 0);
  anchor.add(badgeGroup);

  anchor.userData.badgeGroup = badgeGroup;
  anchor.userData.updatePortrait = (img) => redrawFront(img);
  anchor.userData.redrawText = () => redrawFront(currentImg);
  anchor.userData.ensureBackPainted = ensureBackPainted;

  return anchor;
}
