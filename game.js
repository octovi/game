const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const statusText = document.getElementById("status-text");
const resetBtn = document.getElementById("reset-btn");

// --- GAME CONSTANTS ---
const WALK_DURATION = 7;          // 7 seconds per walk
const GUARD_A_ABSENCE = 90;       // 90 seconds Guard A leaves the hall
const INSULT_DURATION = 4.8;      // Seconds Guard B stops to insult across the hall
const INSULTS = [
  "Still hiding under that cloak, rat?",
  "No one remembers you in this tower.",
  "Keep your face hidden, coward."
];

// --- GAME STATE ---
let lastTime = 0;
let totalTime = 0;
let gameState = "PLAYING"; // PLAYING, CAUGHT, WON
let stateMessage = "";

// Mouse tracking for visible first-person hands
let mouseX = canvas.width / 2;
let mouseY = canvas.height - 90;

// Corridor position: -1.0 (left end) to +1.0 (right end)
let guardA = {
  pos: -0.85,
  dir: 1,
  walksCompleted: 0,
  present: true,
  awayTimer: 0
};

let guardB = {
  pos: 0.85,
  dir: -1,
  walksCompleted: 0,
  isDistracted: false,
  insultTimer: 0,
  currentInsult: "",
  stumbled: false,       // True once grabbed: guard drops to knees on the floor
  pullProgress: 0,       // 0.0 (across corridor) -> 1.0 (pulled into your cell bars)
  lateralOffset: 0,
  knockedOut: false
};

let isGrabbing = false;
let grabStartY = 0;
let guardHitbox = { x: 0, y: 0, w: 0, h: 0 };

function resetGame() {
  gameState = "PLAYING";
  stateMessage = "";
  isGrabbing = false;

  guardA = {
    pos: -0.85,
    dir: 1,
    walksCompleted: 0,
    present: true,
    awayTimer: 0
  };

  guardB = {
    pos: 0.85,
    dir: -1,
    walksCompleted: 0,
    isDistracted: false,
    insultTimer: 0,
    currentInsult: "",
    stumbled: false,
    pullProgress: 0,
    lateralOffset: 0,
    knockedOut: false
  };

  statusText.textContent = "Watch the guards patrol across the stone corridor...";
}

resetBtn.addEventListener("click", resetGame);

// --- INPUT HANDLING ---
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseX = e.clientX - rect.left;
  mouseY = e.clientY - rect.top;

  if (!isGrabbing || gameState !== "PLAYING") return;

  // Pulling mouse downward pulls the stumbled guard forward toward your cell bars
  const pullDelta = Math.max(0, mouseY - grabStartY);
  guardB.pullProgress = Math.min(1, pullDelta / 150);
  guardB.lateralOffset = (mouseX - canvas.width / 2) * 0.25;

  if (guardB.pullProgress >= 1) {
    isGrabbing = false;
    guardB.knockedOut = true;
    gameState = "WON";
    stateMessage = "GUARD KNOCKED OUT! You pulled him into the bars and grabbed his keys.";
    statusText.textContent = "Success! Click Restart to play again.";
  }
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || gameState !== "PLAYING") return;

  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  const hit =
    mx >= guardHitbox.x &&
    mx <= guardHitbox.x + guardHitbox.w &&
    my >= guardHitbox.y &&
    my <= guardHitbox.y + guardHitbox.h;

  if (hit) {
    if (!guardA.present && guardB.isDistracted) {
      isGrabbing = true;
      guardB.stumbled = true; // Guard stumbles to the stone floor
      grabStartY = my;
      statusText.textContent = "HE STUMBLED! Keep holding and pull your hands DOWN toward your cell bars!";
    } else {
      triggerCaught("You reached through the bars while a guard was alert!");
    }
  }
});

window.addEventListener("mouseup", () => {
  if (isGrabbing && gameState === "PLAYING") {
    isGrabbing = false;
    triggerCaught("You let go before pulling him into the bars!");
  }
});

function triggerCaught(reason) {
  gameState = "CAUGHT";
  stateMessage = "CAUGHT! " + reason;
  statusText.textContent = "Failed. Click Restart to try again.";
}

// --- UPDATE LOOP ---
function update(dt) {
  totalTime += dt;
  if (gameState !== "PLAYING") return;

  const walkSpeed = 1.7 / WALK_DURATION; // Traverses -0.85 to +0.85 in 7 seconds

  // 1. Update Guard A
  if (guardA.present) {
    guardA.pos += guardA.dir * walkSpeed * dt;

    if (guardA.pos >= 0.85) {
      guardA.pos = 0.85;
      guardA.dir = -1;
      guardA.walksCompleted++;
    } else if (guardA.pos <= -0.85) {
      guardA.pos = -0.85;
      guardA.dir = 1;
      guardA.walksCompleted++;
    }

    if (guardA.walksCompleted >= 2) {
      guardA.present = false;
      guardA.awayTimer = GUARD_A_ABSENCE;
      statusText.textContent = "One guard left the hall for 90s. Wait for the other guard's distraction...";
    }
  } else {
    guardA.awayTimer -= dt;
    if (guardA.awayTimer <= 0) {
      guardA.present = true;
      guardA.walksCompleted = 0;
      guardA.pos = -0.85;
      guardA.dir = 1;
      statusText.textContent = "The second guard has returned!";
    }
  }

  // 2. Update Guard B
  if (isGrabbing || guardB.stumbled) return;

  if (guardB.isDistracted) {
    guardB.insultTimer -= dt;
    if (guardB.insultTimer <= 0) {
      guardB.isDistracted = false;
      guardB.walksCompleted = 0;
      statusText.textContent = "He resumed his patrol—stay still!";
    }
    return;
  }

  guardB.pos += guardB.dir * walkSpeed * dt;

  // Check if crossing center (directly in front of the facing cell) after 2 walks
  if (guardB.walksCompleted >= 2 && Math.abs(guardB.pos) < 0.04) {
    guardB.pos = 0;
    guardB.isDistracted = true;
    guardB.insultTimer = INSULT_DURATION;
    guardB.currentInsult = INSULTS[Math.floor(Math.random() * INSULTS.length)];
    if (!guardA.present) {
      statusText.textContent = "NOW! Grab him with your hands (Left-Click & Hold), then pull DOWN!";
    }
    return;
  }

  if (guardB.pos >= 0.85) {
    guardB.pos = 0.85;
    guardB.dir = -1;
    guardB.walksCompleted++;
  } else if (guardB.pos <= -0.85) {
    guardB.pos = -0.85;
    guardB.dir = 1;
    guardB.walksCompleted++;
  }
}

// --- REALISTIC 2.5D RENDERING ---
function drawStoneBlocks(x, y, w, h, rows, cols, baseShade) {
  const blockW = w / cols;
  const blockH = h / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (blockW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = x + c * blockW + offset;
      const by = y + r * blockH;

      // Deterministic weathering variation
      const hash = Math.sin(r * 17.3 + c * 31.7) * 10;
      const shade = Math.max(15, Math.min(75, baseShade + hash));

      ctx.fillStyle = `rgb(${shade + 4}, ${shade + 2}, ${shade + 7})`;
      ctx.fillRect(bx + 1, by + 1, blockW - 2, blockH - 2);

      // Subtle top-edge highlight & bottom shadow for 3D stone bevel
      ctx.fillStyle = "rgba(255, 245, 230, 0.04)";
      ctx.fillRect(bx + 2, by + 2, blockW - 4, 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(bx + 1, by + blockH - 3, blockW - 2, 2);
    }
  }
}

function drawEnvironment() {
  const W = canvas.width;
  const H = canvas.height;

  // 1. Stone Ceiling with perspective beams
  const ceilingGrad = ctx.createLinearGradient(0, 0, 0, 125);
  ceilingGrad.addColorStop(0, "#0d0c10");
  ceilingGrad.addColorStop(1, "#1e1b22");
  ctx.fillStyle = ceilingGrad;
  ctx.fillRect(0, 0, W, 125);

  // 2. Back Corridor Wall (Facing You)
  drawStoneBlocks(0, 115, W, 315, 7, 14, 38);

  // 3. Stone Flagstone Floor (Perspective Corridor)
  const floorGrad = ctx.createLinearGradient(0, 425, 0, H);
  floorGrad.addColorStop(0, "#1c1920");
  floorGrad.addColorStop(0.5, "#2b2730");
  floorGrad.addColorStop(1, "#141217");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 425, W, H - 425);

  // Perspective floor flagstone joints
  ctx.strokeStyle = "rgba(8, 7, 10, 0.65)";
  ctx.lineWidth = 2;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 75, 425);
    ctx.lineTo(W / 2 + i * 145, H);
    ctx.stroke();
  }
  for (const fy of [450, 485, 530]) {
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(W, fy);
    ctx.stroke();
  }

  // 4. Tower Window on Left Back Wall showing the Prairie
  const winX = 105, winY = 165, winW = 115, winH = 140;
  // Deep stone window sill recess
  ctx.fillStyle = "#16141a";
  ctx.fillRect(winX - 10, winY - 10, winW + 20, winH + 20);

  // Prairie & Sky inside window
  const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH * 0.65);
  skyGrad.addColorStop(0, "#5c85a6");
  skyGrad.addColorStop(1, "#a7c4d6");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX, winY, winW, winH * 0.65);

  // Distant prairie hills & grass
  ctx.fillStyle = "#4d6b38";
  ctx.fillRect(winX, winY + winH * 0.62, winW, winH * 0.38);
  ctx.fillStyle = "#3b542a";
  ctx.beginPath();
  ctx.ellipse(winX + 35, winY + winH * 0.66, 55, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Window Iron Bars
  ctx.fillStyle = "#141317";
  ctx.fillRect(winX + winW * 0.33, winY, 5, winH);
  ctx.fillRect(winX + winW * 0.66, winY, 5, winH);
  ctx.fillRect(winX, winY + winH * 0.5, winW, 5);

  // 5. Flickering Wall Torch on Right Back Wall
  drawTorch(845, 225);

  // 6. Warm Torchlight Glow Overlay across Corridor
  const flicker = Math.sin(totalTime * 11) * 0.03 + Math.cos(totalTime * 17) * 0.02;
  const torchLight = ctx.createRadialGradient(845, 210, 20, 720, 270, 520);
  torchLight.addColorStop(0, `rgba(255, 165, 65, ${0.32 + flicker})`);
  torchLight.addColorStop(0.5, `rgba(210, 110, 35, ${0.12 + flicker * 0.5})`);
  torchLight.addColorStop(1, "rgba(10, 8, 12, 0.55)");
  ctx.fillStyle = torchLight;
  ctx.fillRect(0, 0, W, H);
}

function drawTorch(tx, ty) {
  // Iron wall bracket
  ctx.fillStyle = "#1c1a1f";
  ctx.fillRect(tx - 4, ty, 8, 36);
  ctx.fillRect(tx - 10, ty + 8, 20, 5);

  // Animated flame
  const sway = Math.sin(totalTime * 14) * 3;
  const flameGrad = ctx.createRadialGradient(tx + sway, ty - 12, 2, tx, ty - 8, 24);
  flameGrad.addColorStop(0, "#fff7cc");
  flameGrad.addColorStop(0.4, "#ff9d2e");
  flameGrad.addColorStop(1, "rgba(255, 60, 0, 0)");

  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.moveTo(tx - 9, ty);
  ctx.quadraticCurveTo(tx - 12, ty - 18, tx + sway, ty - 34);
  ctx.quadraticCurveTo(tx + 12, ty - 18, tx + 9, ty);
  ctx.closePath();
  ctx.fill();
}

function drawFacingPrisonerCell() {
  // Directly across the hallway facing the player
  const cellX = 395;
  const cellY = 145;
  const cellW = 234;
  const cellH = 280;

  // Dark stone archway frame
  ctx.fillStyle = "#19171c";
  ctx.fillRect(cellX - 14, cellY - 14, cellW + 28, cellH + 14);

  // Pitch-dark cell interior with subtle depth gradient
  const cellGrad = ctx.createRadialGradient(
    cellX + cellW / 2,
    cellY + cellH * 0.55,
    15,
    cellX + cellW / 2,
    cellY + cellH * 0.55,
    150
  );
  cellGrad.addColorStop(0, "#1d1918");
  cellGrad.addColorStop(1, "#080709");
  ctx.fillStyle = cellGrad;
  ctx.fillRect(cellX, cellY, cellW, cellH);

  // --- Prisoner in Brown Cloak & Hood Facing Forward ---
  const px = cellX + cellW / 2;
  const py = cellY + 165;

  // Heavy draped brown cloak
  const cloakGrad = ctx.createLinearGradient(px - 55, py, px + 55, py + 115);
  cloakGrad.addColorStop(0, "#3b2618");
  cloakGrad.addColorStop(0.5, "#593b26");
  cloakGrad.addColorStop(1, "#2b1b11");
  ctx.fillStyle = cloakGrad;

  ctx.beginPath();
  ctx.moveTo(px - 52, cellY + cellH);
  ctx.lineTo(px - 38, py + 12);
  ctx.quadraticCurveTo(px, py - 5, px + 38, py + 12);
  ctx.lineTo(px + 52, cellY + cellH);
  ctx.closePath();
  ctx.fill();

  // Cloak folds
  ctx.strokeStyle = "#24160d";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px - 16, py + 22);
  ctx.lineTo(px - 24, cellY + cellH);
  ctx.moveTo(px + 14, py + 22);
  ctx.lineTo(px + 20, cellY + cellH);
  ctx.stroke();

  // Deep Brown Hood
  ctx.fillStyle = "#472e1d";
  ctx.beginPath();
  ctx.arc(px, py - 14, 30, 0, Math.PI * 2);
  ctx.fill();

  // Complete Shadow Inside Hood (Hiding Face)
  ctx.fillStyle = "#090706";
  ctx.beginPath();
  ctx.ellipse(px, py - 10, 17, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Iron Bars of the Facing Cell
  for (let bx = cellX + 22; bx <= cellX + cellW - 20; bx += 38) {
    const barGrad = ctx.createLinearGradient(bx - 4, 0, bx + 4, 0);
    barGrad.addColorStop(0, "#121114");
    barGrad.addColorStop(0.5, "#3a3842");
    barGrad.addColorStop(1, "#0d0c0f");
    ctx.fillStyle = barGrad;
    ctx.fillRect(bx - 4, cellY, 8, cellH);
  }
  // Horizontal lock bar
  ctx.fillStyle = "#17161a";
  ctx.fillRect(cellX, cellY + 135, cellW, 10);
}

function drawGuard(guard, isTargetGuard) {
  if (isTargetGuard && guard.knockedOut) {
    // Knocked out right against the base of your cell bars
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.beginPath();
    ctx.ellipse(512, 520, 125, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#4f5661";
    ctx.fillRect(415, 470, 190, 58);
    ctx.fillStyle = "#3d2b1f";
    ctx.fillRect(435, 475, 110, 48);
    ctx.fillStyle = "#b58b6b";
    ctx.beginPath();
    ctx.arc(405, 498, 24, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Base X along the corridor
  let gx = canvas.width / 2 + guard.pos * 410;
  // Base Y: normal patrol at 445, pulled closer (downward) as player drags stumbled guard
  let gy = 445;
  let scale = 1.0;

  if (isTargetGuard && guard.stumbled) {
    gx += guard.lateralOffset;
    gy = 465 + guard.pullProgress * 85;
    scale = 1.05 + guard.pullProgress * 0.35;
  }

  // Ground contact shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.beginPath();
  ctx.ellipse(gx, gy + 4, 42 * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const walkBob =
    guard.isDistracted || guard.stumbled ? 0 : Math.abs(Math.sin(totalTime * 7)) * 5;

  if (isTargetGuard && guard.stumbled) {
    // --- STUMBLED ON HANDS & KNEES ON THE STONE FLOOR ---
    const bodyW = 92 * scale;
    const bodyH = 95 * scale;
    const drawX = gx - bodyW / 2;
    const drawY = gy - bodyH;

    guardHitbox = { x: drawX - 20, y: drawY - 25, w: bodyW + 40, h: bodyH + 35 };

    // Kneeling legs
    ctx.fillStyle = "#2b211b";
    ctx.fillRect(drawX + 12 * scale, drawY + 55 * scale, 68 * scale, 40 * scale);

    // Hunched chainmail & leather torso
    ctx.fillStyle = "#5c636e";
    ctx.fillRect(drawX + 8 * scale, drawY + 18 * scale, 76 * scale, 52 * scale);
    ctx.fillStyle = "#4a3323";
    ctx.fillRect(drawX + 16 * scale, drawY + 22 * scale, 60 * scale, 44 * scale);

    // Guard's head lowered in shock
    ctx.fillStyle = "#c49674";
    ctx.beginPath();
    ctx.arc(gx, drawY + 16 * scale, 22 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Iron skullcap
    ctx.fillStyle = "#484d54";
    ctx.beginPath();
    ctx.arc(gx, drawY + 12 * scale, 23 * scale, Math.PI, Math.PI * 2);
    ctx.fill();
    return;
  }

  // --- STANDING / WALKING GUARD (PARTIAL ARMOR) ---
  const bodyW = 68 * scale;
  const bodyH = 165 * scale;
  const headR = 22 * scale;
  const drawX = gx - bodyW / 2;
  const drawY = gy - bodyH - walkBob;

  if (isTargetGuard) {
    guardHitbox = {
      x: drawX - 20,
      y: drawY - headR * 2 - 15,
      w: bodyW + 40,
      h: bodyH + headR * 2 + 25
    };
  }

  // Legs & Boots
  const stride = guard.isDistracted ? 0 : Math.sin(totalTime * 7) * 10;
  ctx.fillStyle = "#2b211b";
  ctx.fillRect(gx - 22 + stride * 0.5, drawY + bodyH * 0.55, 18, bodyH * 0.45);
  ctx.fillRect(gx + 4 - stride * 0.5, drawY + bodyH * 0.55, 18, bodyH * 0.45);

  // Chainmail Shirt (Partial Armor)
  const mailGrad = ctx.createLinearGradient(drawX, drawY, drawX + bodyW, drawY);
  mailGrad.addColorStop(0, "#4b5159");
  mailGrad.addColorStop(0.5, "#78808c");
  mailGrad.addColorStop(1, "#3f444b");
  ctx.fillStyle = mailGrad;
  ctx.fillRect(drawX, drawY, bodyW, bodyH * 0.6);

  // Studded Leather Jerkin over Chainmail
  ctx.fillStyle = "#4f3624";
  ctx.fillRect(drawX + 9, drawY + 4, bodyW - 18, bodyH * 0.54);
  ctx.strokeStyle = "#2b1c12";
  ctx.lineWidth = 2;
  ctx.strokeRect(drawX + 9, drawY + 4, bodyW - 18, bodyH * 0.54);

  // Leather Belt & Brass Buckle
  ctx.fillStyle = "#21160f";
  ctx.fillRect(drawX + 6, drawY + bodyH * 0.48, bodyW - 12, 10);
  ctx.fillStyle = "#bfa054";
  ctx.fillRect(gx - 7, drawY + bodyH * 0.47, 14, 12);

  // Head (Turned away/down toward the facing cell when insulting prisoner)
  const headY = isTargetGuard && guard.isDistracted ? drawY - headR * 0.6 : drawY - headR;
  ctx.fillStyle = "#c49674";
  ctx.beginPath();
  ctx.arc(gx, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Simple Iron Skullcap (No full battle helmet)
  ctx.fillStyle = "#4c5159";
  ctx.beginPath();
  ctx.arc(gx, headY - 3, headR * 1.04, Math.PI, Math.PI * 2);
  ctx.fill();

  // Speech Bubble when insulting the facing prisoner
  if (isTargetGuard && guard.isDistracted) {
    ctx.fillStyle = "rgba(242, 234, 216, 0.95)";
    ctx.fillRect(gx - 145, headY - 72, 290, 36);
    ctx.strokeStyle = "#2b221b";
    ctx.lineWidth = 2;
    ctx.strokeRect(gx - 145, headY - 72, 290, 36);

    ctx.fillStyle = "#1c1612";
    ctx.font = "bold 14px Georgia";
    ctx.textAlign = "center";
    ctx.fillText(guard.currentInsult, gx, headY - 49);
    ctx.textAlign = "left";
  }
}

function drawPlayerCellBars() {
  // Heavy First-Person Iron Bars in the Foreground
  const bars = [120, 315, 512, 709, 904];

  for (const bx of bars) {
    // Cast shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(bx + 12, 0, 10, canvas.height);

    // Cylindrical metallic bar shading
    const barGrad = ctx.createLinearGradient(bx - 14, 0, bx + 14, 0);
    barGrad.addColorStop(0, "#0b0a0d");
    barGrad.addColorStop(0.35, "#323038");
    barGrad.addColorStop(0.6, "#1a191f");
    barGrad.addColorStop(1, "#08070a");
    ctx.fillStyle = barGrad;
    ctx.fillRect(bx - 14, 0, 28, canvas.height);
  }

  // Heavy horizontal iron crossbar
  const crossGrad = ctx.createLinearGradient(0, 62, 0, 88);
  crossGrad.addColorStop(0, "#29272e");
  crossGrad.addColorStop(1, "#0b0a0d");
  ctx.fillStyle = crossGrad;
  ctx.fillRect(0, 62, canvas.width, 26);
}

function drawFirstPersonHands() {
  // Visible Prisoner Arms & Hands reaching toward cursor / grabbing guard
  const leftAnchorX = canvas.width * 0.34;
  const rightAnchorX = canvas.width * 0.66;
  const anchorY = canvas.height + 20;

  // Target hand positions follow cursor (clamped to realistic reach)
  const reachX = Math.max(220, Math.min(canvas.width - 220, mouseX));
  const reachY = Math.max(290, Math.min(canvas.height - 30, mouseY));

  const leftHandX = isGrabbing ? reachX - 36 : reachX - 75;
  const rightHandX = isGrabbing ? reachX + 36 : reachX + 75;
  const handY = reachY;

  drawSingleArmAndHand(leftAnchorX, anchorY, leftHandX, handY, true);
  drawSingleArmAndHand(rightAnchorX, anchorY, rightHandX, handY, false);
}

function drawSingleArmAndHand(ax, ay, hx, hy, isLeft) {
  // Forearm (tattered prisoner sleeve + weathered skin)
  ctx.strokeStyle = "#9e7456";
  ctx.lineWidth = 26;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(hx, hy + 14);
  ctx.stroke();

  // Tattered cloth cuff near wrist
  ctx.strokeStyle = "#3d352e";
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo((ax + hx) * 0.55, (ay + hy) * 0.55 + 10);
  ctx.stroke();

  // Palm / Back of Hand
  ctx.fillStyle = "#b38564";
  ctx.beginPath();
  ctx.ellipse(hx, hy, 18, 22, isLeft ? 0.2 : -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Fingers (Curled tightly when grabbing, open when hovering)
  ctx.fillStyle = "#9c7051";
  const fingerCurl = isGrabbing ? 8 : 18;
  for (let f = -1.5; f <= 1.5; f += 1) {
    ctx.beginPath();
    ctx.roundRect(hx + f * 7 - 3, hy - fingerCurl, 6, fingerCurl, 3);
    ctx.fill();
  }
}

function drawHUDWarnings() {
  if (!guardA.present && gameState === "PLAYING") {
    ctx.fillStyle = "rgba(15, 13, 18, 0.82)";
    ctx.fillRect(canvas.width - 265, 16, 245, 36);
    ctx.strokeStyle = "#5c4938";
    ctx.lineWidth = 1;
    ctx.strokeRect(canvas.width - 265, 16, 245, 36);

    ctx.fillStyle = "#e6b85c";
    ctx.font = "bold 15px Georgia";
    ctx.fillText(`2nd Guard Returns: ${Math.ceil(guardA.awayTimer)}s`, canvas.width - 250, 39);
  }

  if (gameState !== "PLAYING") {
    ctx.fillStyle = "rgba(8, 7, 10, 0.82)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = gameState === "WON" ? "#88cc76" : "#db5c5c";
    ctx.font = "bold 26px Georgia";
    ctx.textAlign = "center";
    ctx.fillText(stateMessage, canvas.width / 2, canvas.height / 2);
    ctx.textAlign = "left";
  }
}

function gameLoop(timestamp) {
  const dt = (timestamp - lastTime) / 1000 || 0;
  lastTime = timestamp;

  update(dt);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawEnvironment();
  drawFacingPrisonerCell();

  if (guardA.present) drawGuard(guardA, false);
  drawGuard(guardB, true);

  drawPlayerCellBars();
  drawFirstPersonHands();
  drawHUDWarnings();

  requestAnimationFrame(gameLoop);
}

resetGame();
requestAnimationFrame(gameLoop);
