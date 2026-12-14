// --- DOM REFERENCES ---
const container = document.getElementById("canvas-container");
const statusText = document.getElementById("status-text");
const resetBtn = document.getElementById("reset-btn");
const speechBubble = document.getElementById("speech-bubble");
const timerBadge = document.getElementById("timer-badge");
const timerVal = document.getElementById("timer-val");
const endOverlay = document.getElementById("end-overlay");
const endTitle = document.getElementById("end-title");
const endDesc = document.getElementById("end-desc");

// --- GAME CONSTANTS ---
const WALK_DURATION = 7;          // 7 seconds per walk
const GUARD_A_ABSENCE = 90;       // 90 seconds Guard A leaves the hallway
const INSULT_DURATION = 5.0;      // Seconds Guard B stops to insult across the corridor
const INSULTS = [
  '"Still hiding beneath that filthy cloak, worm?"',
  '"No one remembers you in this forgotten tower."',
  '"Keep your face buried in the dark, coward."'
];

// --- THREE.JS HIGH-DETAIL PBR RENDERER ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060609);
scene.fog = new THREE.FogExp2(0x060609, 0.058);

const baseCamPos = new THREE.Vector3(0, 1.66, 2.38);
const camera = new THREE.PerspectiveCamera(56, 1080 / 608, 0.1, 60);
camera.position.copy(baseCamPos);
camera.lookAt(0, 1.42, -2.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(1080, 608);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputEncoding = THREE.sRGBEncoding;
container.appendChild(renderer.domElement);

// --- PROCEDURAL PBR TEXTURE & NORMAL MAP GENERATORS ---
function heightCanvasToNormalTexture(heightCanvas, strength = 2.5, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext("2d");
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const normCanvas = document.createElement("canvas");
  normCanvas.width = w;
  normCanvas.height = h;
  const normCtx = normCanvas.getContext("2d");
  const outImg = normCtx.createImageData(w, h);
  const outData = outImg.data;

  const sample = (x, y) => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      outData[idx] = ((-dx / len) * 0.5 + 0.5) * 255;
      outData[idx + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      outData[idx + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      outData[idx + 3] = 255;
    }
  }
  normCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(normCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function buildStoneMaterialSet() {
  const size = 512;
  const colorC = document.createElement("canvas");
  const heightC = document.createElement("canvas");
  const roughC = document.createElement("canvas");
  colorC.width = heightC.width = roughC.width = size;
  colorC.height = heightC.height = roughC.height = size;

  const cCtx = colorC.getContext("2d");
  const hCtx = heightC.getContext("2d");
  const rCtx = roughC.getContext("2d");

  // Deep recessed mortar
  cCtx.fillStyle = "#17161a";
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#181818";
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#f0f0f0";
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset;
      const y = r * bh;
      const shade = 44 + ((r * 23 + col * 41) % 24);
      const hVal = 165 + ((r * 17 + col * 29) % 45);

      cCtx.fillStyle = `rgb(${shade + 3}, ${shade + 1}, ${shade + 6})`;
      cCtx.fillRect(x + 4, y + 4, bw - 8, bh - 8);

      hCtx.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      hCtx.fillRect(x + 5, y + 5, bw - 10, bh - 10);

      // Damp sheen patches on flagstones
      const damp = 140 + ((r * 31 + col * 13) % 85);
      rCtx.fillStyle = `rgb(${damp}, ${damp}, ${damp})`;
      rCtx.fillRect(x + 4, y + 4, bw - 8, bh - 8);

      // Micro-pitting & weathering cracks
      for (let i = 0; i < 110; i++) {
        const px = x + 6 + ((i * 73 + r * 19) % (bw - 12));
        const py = y + 6 + ((i * 37 + col * 23) % (bh - 12));
        const dark = i % 3 === 0;
        cCtx.fillStyle = dark ? "rgba(0,0,0,0.28)" : "rgba(255,250,240,0.06)";
        cCtx.fillRect(px, py, 2, 2);
        hCtx.fillStyle = dark ? "rgba(40,40,40,0.5)" : "rgba(240,240,240,0.3)";
        hCtx.fillRect(px, py, 2, 2);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorC);
  const roughMap = new THREE.CanvasTexture(roughC);
  const normalMap = heightCanvasToNormalTexture(heightC, 3.2, 3, 2);

  [map, roughMap].forEach((t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
  });

  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: roughMap,
    roughness: 0.85,
    metalness: 0.08
  });
}

function buildChainmailMaterial() {
  const size = 256;
  const c = document.createElement("canvas");
  const h = document.createElement("canvas");
  c.width = h.width = size;
  c.height = h.height = size;
  const ctx = c.getContext("2d");
  const hCtx = h.getContext("2d");

  ctx.fillStyle = "#2b3036";
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#202020";
  hCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "#8c96a3";
  ctx.lineWidth = 2;
  hCtx.strokeStyle = "#e8e8e8";
  hCtx.lineWidth = 2.5;

  for (let y = 0; y < size; y += 10) {
    for (let x = 0; x < size; x += 10) {
      const ox = x + ((y / 10) % 2) * 5;
      ctx.beginPath();
      ctx.arc(ox, y, 4.5, 0, Math.PI * 2);
      ctx.stroke();

      hCtx.beginPath();
      hCtx.arc(ox, y, 4.5, 0, Math.PI * 2);
      hCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);

  const normalMap = heightCanvasToNormalTexture(h, 2.8, 4, 4);
  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    roughness: 0.34,
    metalness: 0.86
  });
}

function buildLeatherMaterial(hexColor) {
  const size = 256;
  const c = document.createElement("canvas");
  const h = document.createElement("canvas");
  c.width = h.width = size;
  c.height = h.height = size;
  const ctx = c.getContext("2d");
  const hCtx = h.getContext("2d");

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = "#808080";
  hCtx.fillRect(0, 0, size, size);

  // Leather grain & wear scratches
  for (let i = 0; i < 600; i++) {
    const x = (i * 53) % size;
    const y = (i * 97) % size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.16)" : "rgba(255,235,210,0.06)";
    ctx.fillRect(x, y, 3, 2);
    hCtx.fillStyle = i % 2 === 0 ? "rgba(40,40,40,0.4)" : "rgba(210,210,210,0.3)";
    hCtx.fillRect(x, y, 3, 2);
  }

  // Stitched border
  ctx.strokeStyle = "#8a7356";
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  return new THREE.MeshStandardMaterial({
    map: new THREE.CanvasTexture(c),
    normalMap: heightCanvasToNormalTexture(h, 1.8, 1, 1),
    roughness: 0.68,
    metalness: 0.12
  });
}

const stoneMat = buildStoneMaterialSet();
const darkStoneMat = stoneMat.clone();
darkStoneMat.color = new THREE.Color(0x55525c);

const chainmailMat = buildChainmailMaterial();
const leatherMat = buildLeatherMaterial("#3d2616");
const cloakMat = buildLeatherMaterial("#4a2e1b");
cloakMat.roughness = 0.94;
cloakMat.metalness = 0.02;

const hammeredIronMat = new THREE.MeshStandardMaterial({
  color: 0x22252b,
  normalMap: stoneMat.normalMap,
  normalScale: new THREE.Vector2(0.25, 0.25),
  roughness: 0.32,
  metalness: 0.9
});

const skinMat = new THREE.MeshStandardMaterial({
  color: 0xb58563,
  roughness: 0.58,
  metalness: 0.04
});

// --- ATMOSPHERIC LIGHTING & VOLUMETRIC WINDOW BEAM ---
const hemiLight = new THREE.HemisphereLight(0x4d627a, 0x1a1410, 0.55);
scene.add(hemiLight);

// Cool prairie daylight pouring through the tower window
const windowLight = new THREE.SpotLight(0xaad0f5, 3.0, 18, Math.PI / 4.2, 0.55, 1.2);
windowLight.position.set(-4.1, 2.75, -2.55);
windowLight.target.position.set(-1.3, 0, -0.4);
windowLight.castShadow = true;
windowLight.shadow.mapSize.width = 1024;
windowLight.shadow.mapSize.height = 1024;
windowLight.shadow.bias = -0.0005;
scene.add(windowLight);
scene.add(windowLight.target);

// Subtle volumetric light cone from window
const sunShaftMat = new THREE.MeshBasicMaterial({
  color: 0x9ec5eb,
  transparent: true,
  opacity: 0.055,
  depthWrite: false,
  side: THREE.DoubleSide
});
const sunShaft = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.5, 20, 1, true), sunShaftMat);
sunShaft.position.set(-2.5, 1.25, -1.2);
sunShaft.rotation.set(0.45, 0, -0.58);
scene.add(sunShaft);

// Warm flickering wall torch
const torchLight = new THREE.PointLight(0xff8a24, 3.2, 14, 1.5);
torchLight.position.set(3.35, 2.38, -2.05);
torchLight.castShadow = true;
torchLight.shadow.mapSize.width = 1024;
torchLight.shadow.mapSize.height = 1024;
torchLight.shadow.bias = -0.0005;
scene.add(torchLight);

// --- 3D DUNGEON ARCHITECTURE ---
const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), stoneMat);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), darkStoneMat);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = 3.65;
scene.add(ceiling);

// Heavy Timber Ceiling Beams
for (const bz of [-1.8, 0.2, 2.0]) {
  const beam = new THREE.Mesh(new THREE.BoxGeometry(12, 0.24, 0.28), leatherMat);
  beam.position.set(0, 3.52, bz);
  beam.castShadow = true;
  scene.add(beam);
}

// Back Corridor Wall (With recessed window & facing cell opening)
const leftWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.65, 0.55), stoneMat);
leftWall.position.set(-3.6, 1.825, -2.6);
leftWall.receiveShadow = true;
scene.add(leftWall);

const rightWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.65, 0.55), stoneMat);
rightWall.position.set(4.1, 1.825, -2.6);
rightWall.receiveShadow = true;
scene.add(rightWall);

const topHeader = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.05, 0.55), stoneMat);
topHeader.position.set(0, 3.125, -2.6);
topHeader.receiveShadow = true;
scene.add(topHeader);

// Tower Window & Rolling Prairie Vista
const windowSill = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.72), darkStoneMat);
windowSill.position.set(-3.4, 1.38, -2.55);
scene.add(windowSill);

const prairieCanvas = document.createElement("canvas");
prairieCanvas.width = 512;
prairieCanvas.height = 512;
const pCtx = prairieCanvas.getContext("2d");
const skyG = pCtx.createLinearGradient(0, 0, 0, 310);
skyG.addColorStop(0, "#4f7ba3");
skyG.addColorStop(0.65, "#9ec0d9");
skyG.addColorStop(1, "#dce6eb");
pCtx.fillStyle = skyG;
pCtx.fillRect(0, 0, 512, 310);

// Soft prairie clouds
pCtx.fillStyle = "rgba(255, 255, 255, 0.35)";
pCtx.beginPath();
pCtx.ellipse(160, 110, 95, 22, 0, 0, Math.PI * 2);
pCtx.ellipse(360, 145, 115, 26, 0, 0, Math.PI * 2);
pCtx.fill();

// Rolling prairie hills
pCtx.fillStyle = "#56783c";
pCtx.fillRect(0, 295, 512, 217);
pCtx.fillStyle = "#415e2b";
pCtx.beginPath();
pCtx.ellipse(140, 315, 220, 36, 0, 0, Math.PI * 2);
pCtx.fill();
pCtx.fillStyle = "#344d21";
pCtx.beginPath();
pCtx.ellipse(390, 345, 240, 42, 0, 0, Math.PI * 2);
pCtx.fill();

const prairieBackdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(1.22, 1.42),
  new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(prairieCanvas) })
);
prairieBackdrop.position.set(-3.4, 2.12, -2.26);
scene.add(prairieBackdrop);

for (const wx of [-3.72, -3.4, -3.08]) {
  const wBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 12), hammeredIronMat);
  wBar.position.set(wx, 2.12, -2.22);
  scene.add(wBar);
}

// 3D Wall Torch & Layered Flame
const torchSconce = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.48, 10), hammeredIronMat);
torchSconce.position.set(3.35, 2.04, -2.28);
torchSconce.rotation.x = 0.28;
scene.add(torchSconce);

const flameOuter = new THREE.Mesh(
  new THREE.ConeGeometry(0.1, 0.3, 14),
  new THREE.MeshBasicMaterial({ color: 0xff7714, transparent: true, opacity: 0.85 })
);
flameOuter.position.set(3.35, 2.38, -2.2);
scene.add(flameOuter);

const flameCore = new THREE.Mesh(
  new THREE.ConeGeometry(0.05, 0.18, 12),
  new THREE.MeshBasicMaterial({ color: 0xfff3b8 })
);
flameCore.position.set(3.35, 2.34, -2.2);
scene.add(flameCore);

// --- FLOATING DUST MOTES IN LIGHT ---
const dustCount = 90;
const dustGeo = new THREE.BufferGeometry();
const dustPositions = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPositions[i * 3] = (Math.random() - 0.5) * 8;
  dustPositions[i * 3 + 1] = 0.3 + Math.random() * 2.8;
  dustPositions[i * 3 + 2] = -2.0 + Math.random() * 3.8;
}
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
const dustMat = new THREE.PointsMaterial({
  color: 0xffe4b8,
  size: 0.024,
  transparent: true,
  opacity: 0.45
});
const dustParticles = new THREE.Points(dustGeo, dustMat);
scene.add(dustParticles);

// --- FACING CELL ACROSS CORRIDOR & CLOAKED PRISONER ---
const facingCellBack = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.65, 0.25), darkStoneMat);
facingCellBack.position.set(0, 1.325, -4.35);
facingCellBack.receiveShadow = true;
scene.add(facingCellBack);

const facingCellLeft = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.65, 1.85), darkStoneMat);
facingCellLeft.position.set(-1.32, 1.325, -3.45);
scene.add(facingCellLeft);

const facingCellRight = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.65, 1.85), darkStoneMat);
facingCellRight.position.set(1.32, 1.325, -3.45);
scene.add(facingCellRight);

// Prisoner in Brown Cloak & Hood Facing Forward
const neighborGroup = new THREE.Group();
const cloakBody = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.48, 24), cloakMat);
cloakBody.position.y = 0.74;
cloakBody.castShadow = true;
neighborGroup.add(cloakBody);

// Draped cloak shoulders
const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 12), cloakMat);
shoulders.scale.set(1.2, 0.65, 0.85);
shoulders.position.set(0, 1.34, 0);
neighborGroup.add(shoulders);

// Deep Hood + Darkened Shadow Void inside Hood (Hiding Face)
const hoodOuter = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 20), cloakMat);
hoodOuter.position.set(0, 1.56, 0.02);
neighborGroup.add(hoodOuter);

const faceShadowVoid = new THREE.Mesh(
  new THREE.SphereGeometry(0.175, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0x030202 })
);
faceShadowVoid.position.set(0, 1.53, 0.13);
neighborGroup.add(faceShadowVoid);

neighborGroup.position.set(0, 0, -3.48);
scene.add(neighborGroup);

// Facing Cell Iron Bars + Horizontal Riveted Crossbar
for (let bx = -1.05; bx <= 1.05; bx += 0.35) {
  const fBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.6, 16), hammeredIronMat);
  fBar.position.set(bx, 1.3, -2.55);
  fBar.castShadow = true;
  scene.add(fBar);
}
const facingCross = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.07), hammeredIronMat);
facingCross.position.set(0, 1.35, -2.55);
scene.add(facingCross);

// --- YOUR FOREGROUND CELL BARS ---
const playerBarsGroup = new THREE.Group();
for (const px of [-1.45, -0.72, 0, 0.72, 1.45]) {
  const pBar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 3.65, 20), hammeredIronMat);
  pBar.position.set(px, 1.825, 1.25);
  pBar.castShadow = true;
  playerBarsGroup.add(pBar);

  // Rivet collar where vertical bar meets crossbar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.12, 16), hammeredIronMat);
  collar.position.set(px, 2.45, 1.25);
  playerBarsGroup.add(collar);
}
const crossBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.095, 0.095), hammeredIronMat);
crossBar.position.set(0, 2.45, 1.25);
playerBarsGroup.add(crossBar);
scene.add(playerBarsGroup);

// --- ARTICULATED 3D GUARD MODEL (Partial Armor) ---
function createGuardModel() {
  const group = new THREE.Group();

  // Chainmail Hauberk
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.76, 18), chainmailMat);
  torso.scale.set(1.15, 1, 0.78);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  // Stitched Leather Jerkin & Belt (Not full plate battle armor)
  const jerkin = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.28, 0.64, 18), leatherMat);
  jerkin.scale.set(1.15, 1, 0.82);
  jerkin.position.y = 1.21;
  jerkin.castShadow = true;
  group.add(jerkin);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.08, 18), hammeredIronMat);
  belt.scale.set(1.15, 1, 0.84);
  belt.position.y = 0.94;
  group.add(belt);

  // Head Pivot (tilts down toward facing cell when insulting prisoner)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.62, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.14, 12), skinMat);
  neck.position.y = 0.04;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 22), skinMat);
  head.scale.set(0.92, 1.08, 0.98);
  head.position.y = 0.18;
  head.castShadow = true;
  headPivot.add(head);

  // Simple Iron Skullcap with Rim (No full battle helm)
  const skullcap = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hammeredIronMat
  );
  skullcap.scale.set(0.94, 1.05, 1.0);
  skullcap.position.y = 0.19;
  headPivot.add(skullcap);

  const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.015, 10, 24), hammeredIronMat);
  capRim.rotation.x = Math.PI / 2;
  capRim.position.y = 0.19;
  headPivot.add(capRim);

  group.add(headPivot);

  // Arms with Leather Bracers
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.48, 0);
  const leftUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.34, 14), chainmailMat);
  leftUpper.position.y = -0.17;
  leftUpper.castShadow = true;
  const leftBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.3, 14), leatherMat);
  leftBracer.position.y = -0.47;
  leftArmPivot.add(leftUpper, leftBracer);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.48, 0);
  const rightUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.34, 14), chainmailMat);
  rightUpper.position.y = -0.17;
  rightUpper.castShadow = true;
  const rightBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.3, 14), leatherMat);
  rightBracer.position.y = -0.47;
  rightArmPivot.add(rightUpper, rightBracer);
  group.add(rightArmPivot);

  // Legs & Boots
  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.82, 14), leatherMat);
  leftLeg.position.set(-0.14, 0.41, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.82, 14), leatherMat);
  rightLeg.position.set(0.14, 0.41, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // Raycast Collider
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.05, 0.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 1.02;
  group.add(hitMesh);

  return { group, headPivot, leftArmPivot, rightArmPivot, leftLeg, rightLeg, hitMesh };
}

const guardAModel = createGuardModel();
scene.add(guardAModel.group);

const guardBModel = createGuardModel();
scene.add(guardBModel.group);

// --- VISIBLE 3D FIRST-PERSON ARMS & ARTICULATED HANDS ---
const handsGroup = new THREE.Group();
const sleeveMat = buildLeatherMaterial("#362f29");
sleeveMat.roughness = 0.95;

function createFirstPersonHand(isLeft) {
  const armRoot = new THREE.Group();

  // Forearm with muscle taper
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.68, 16), skinMat);
  forearm.rotation.x = Math.PI / 2.15;
  forearm.position.set(0, -0.05, 0.34);
  forearm.castShadow = true;
  armRoot.add(forearm);

  // Tattered Prisoner Sleeve
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.084, 0.38, 16), sleeveMat);
  sleeve.rotation.x = Math.PI / 2.15;
  sleeve.position.set(0, -0.08, 0.5);
  armRoot.add(sleeve);

  // Wrist & Palm
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.042, 0.125), skinMat);
  palm.castShadow = true;
  armRoot.add(palm);

  // Thumb
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.075, 10), skinMat);
  thumb.position.set(isLeft ? 0.062 : -0.062, -0.01, -0.03);
  thumb.rotation.set(0.6, 0, isLeft ? -0.55 : 0.55);
  armRoot.add(thumb);

  // 4 Articulated Fingers with Knuckle Pivots
  const fingerPivots = [];
  for (let i = -1.5; i <= 1.5; i += 1) {
    const knuckle = new THREE.Group();
    knuckle.position.set(i * 0.025, 0.005, -0.062);

    const fingerSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.085, 10), skinMat);
    fingerSeg.rotation.x = Math.PI / 2;
    fingerSeg.position.z = -0.042;
    fingerSeg.castShadow = true;
    knuckle.add(fingerSeg);

    armRoot.add(knuckle);
    fingerPivots.push(knuckle);
  }

  armRoot.position.set(isLeft ? -0.32 : 0.32, 1.25, 1.55);
  return { armRoot, fingerPivots };
}

const leftHand = createFirstPersonHand(true);
const rightHand = createFirstPersonHand(false);
handsGroup.add(leftHand.armRoot);
handsGroup.add(rightHand.armRoot);
scene.add(handsGroup);

// --- GAMEPLAY STATE ---
let gameState = "PLAYING";
let totalTime = 0;
let lastTime = performance.now();
let cameraShake = 0;

let guardA = { pos: -3.2, dir: 1, walks: 0, present: true, awayTimer: 0 };
let guardB = {
  pos: 3.2,
  dir: -1,
  walks: 0,
  isDistracted: false,
  insultTimer: 0,
  stumbled: false,
  pullProgress: 0,
  knockedOut: false
};

let isGrabbing = false;
let grabStartY = 0;
let normMouseX = 0;
let normMouseY = 0;

const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();

function resetGame() {
  gameState = "PLAYING";
  isGrabbing = false;
  cameraShake = 0;
  speechBubble.classList.add("hidden");
  timerBadge.classList.add("hidden");
  endOverlay.classList.add("hidden");

  guardA = { pos: -3.2, dir: 1, walks: 0, present: true, awayTimer: 0 };
  guardAModel.group.visible = true;

  guardB = {
    pos: 3.2,
    dir: -1,
    walks: 0,
    isDistracted: false,
    insultTimer: 0,
    stumbled: false,
    pullProgress: 0,
    knockedOut: false
  };

  guardBModel.group.rotation.set(0, 0, 0);
  guardBModel.group.position.set(3.2, 0, -0.85);
  guardBModel.headPivot.rotation.set(0, 0, 0);

  statusText.textContent = "Observe the guards patrolling the stone corridor...";
}

resetBtn.addEventListener("click", resetGame);

// --- MOUSE & RAYCAST INTERACTION ---
container.addEventListener("mousemove", (e) => {
  const rect = container.getBoundingClientRect();
  normMouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  normMouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  if (!isGrabbing || gameState !== "PLAYING") return;

  // Pulling mouse downward pulls the stumbled 3D guard forward into your cell bars
  const pullDelta = Math.max(0, grabStartY - normMouseY);
  guardB.pullProgress = Math.min(1, pullDelta / 0.65);

  if (guardB.pullProgress >= 1) {
    isGrabbing = false;
    guardB.knockedOut = true;
    cameraShake = 0.08; // Heavy impact shake as guard slams into the iron bars
    gameState = "WON";
    speechBubble.classList.add("hidden");
    endTitle.textContent = "GUARD KNOCKED OUT";
    endTitle.style.color = "#87cc74";
    endDesc.textContent = "You slammed him into the iron bars and took his cell keys.";
    endOverlay.classList.remove("hidden");
    statusText.textContent = "Success! Click Restart to test again.";
  }
});

container.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || gameState !== "PLAYING") return;

  const rect = container.getBoundingClientRect();
  mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouseNDC, camera);
  const targets = guardA.present
    ? [guardAModel.hitMesh, guardBModel.hitMesh]
    : [guardBModel.hitMesh];
  const intersects = raycaster.intersectObjects(targets);

  if (intersects.length > 0) {
    const clickedGuardB = intersects[0].object === guardBModel.hitMesh;

    if (clickedGuardB


