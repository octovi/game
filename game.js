const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const statusText = document.getElementById("status-text");
const resetBtn = document.getElementById("reset-btn");

// --- GAME CONSTANTS (Exact Timing Specs) ---
const WALK_DURATION = 7;          // 7 seconds per walk
const GUARD_A_ABSENCE = 90;       // 90 seconds Guard A is gone
const INSULT_DURATION = 4.5;      // Seconds Guard B stops to insult neighbor
const INSULTS = [
  "Still hiding under that rag, worm?",
  "No one's coming for you in this tower.",
  "Rot in the dark, hooded rat."
];

// --- GAME STATE ---
let lastTime = 0;
let gameState = "PLAYING"; // PLAYING, CAUGHT, WON
let stateMessage = "";

// Depth: 0.0 = Far end of hallway, 1.0 = Right in front of your cell bars
let guardA = {
  depth: 0.15,
  dir: 1,            // 1 = walking toward you, -1 = walking away
  walksCompleted: 0,
  present: true,
  awayTimer: 0
};

let guardB = {
  depth: 0.85,
  dir: -1,
  walksCompleted: 0,
  isDistracted: false,
  insultTimer: 0,
  currentInsult: "",
  xOffset: 0,        // Horizontal drag offset when grabbed
  yOffset: 0,
  knockedOut: false
};

// Mouse / Grabbing State
let isGrabbing = false;
let grabStartX = 0;
let grabStartY = 0;
let lastMouseX = 0;
let lastMouseY = 0;
let guardScreenBounds = { x: 0, y: 0, w: 0, h: 0 };

function resetGame() {
  gameState = "PLAYING";
  stateMessage = "";
  isGrabbing = false;

  guardA = {
    depth: 0.15,
    dir: 1,
    walksCompleted: 0,
    present: true,
    awayTimer: 0
  };

  guardB = {
    depth: 0.85,
    dir: -1,
    walksCompleted: 0,
    isDistracted: false,
    insultTimer: 0,
    currentInsult: "",
    xOffset: 0,
    yOffset: 0,
    knockedOut: false
  };

  statusText.textContent = "Wait for the second guard to leave...";
}

resetBtn.addEventListener("click", resetGame);

// --- INPUT HANDLING (Grab & Pull Toward Cell Bars) ---
canvas.addEventListener("mousedown", (e) => {
  if (gameState !== "PLAYING") return;

  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  // Check if player clicked on Guard B
  const b = guardScreenBounds;
  const hitGuardB =
    mx >= b.x && mx <= b.x + b.w &&
    my >= b.y && my <= b.y + b.h;

  if (hitGuardB) {
    if (!guardA.present && guardB.isDistracted) {
      isGrabbing = true;
      grabStartX = mx;
      grabStartY = my;
      lastMouseX = mx;
      lastMouseY = my;
      statusText.textContent = "DRAG HIM TOWARD YOUR CELL BARS!";
    } else {
      triggerCaught("You reached out while a guard was watching!");
    }
  }
});

canvas.addEventListener("mousemove", (e) => {
  if (!isGrabbing || gameState !== "PLAYING") return;

  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  const dx = mx - lastMouseX;
  const dy = my - lastMouseY;
  lastMouseX = mx;
  lastMouseY = my;

  // Move Guard B with mouse drag
  guardB.xOffset += dx;
  guardB.yOffset += dy;

  // Pull distance toward the foreground cell bars (downward/inward pull)
  const pullDistance = Math.hypot(mx - grabStartX, my - grabStartY);

  if (pullDistance > 115) {
    isGrabbing = false;
    guardB.knockedOut = true;
    gameState = "WON";
    stateMessage = "GUARD KNOCKED OUT! You grab the cell keys from his belt.";
    statusText.textContent = "Success! Click Restart to test again.";
  }
});

window.addEventListener("mouseup", () => {
  if (isGrabbing && gameState === "PLAYING") {
    isGrabbing = false;
    triggerCaught("You lost your grip and the guard spotted you!");
  }
});

function triggerCaught(reason) {
  gameState = "CAUGHT";
  stateMessage = "CAUGHT! " + reason;
  statusText.textContent = "Failed. Click Restart to try again.";
}

// --- UPDATE LOGIC ---
function update(dt) {
  if (gameState !== "PLAYING") return;

  const walkSpeed = 0.75 / WALK_DURATION; // Covers hallway depth (0.15 to 0.90) in 7s

  // 1. Update Guard A
  if (guardA.present) {
    guardA.depth += guardA.dir * walkSpeed * dt;

    if (guardA.depth >= 0.85) {
      guardA.depth = 0.85;
      guardA.dir = -1;
      guardA.walksCompleted++;
    } else if (guardA.depth <= 0.15) {
      guardA.depth = 0.15;
      guardA.dir = 1;
      guardA.walksCompleted++;
    }

    // After 2 walks, Guard A leaves for 90 seconds
    if (guardA.walksCompleted >= 2) {
      guardA.present = false;
      guardA.awayTimer = GUARD_A_ABSENCE;
      statusText.textContent = "One guard left the hall (90s window). Watch the remaining guard...";
    }
  } else {
    guardA.awayTimer -= dt;
    if (guardA.awayTimer <= 0) {
      guardA.present = true;
      guardA.walksCompleted = 0;
      guardA.depth = 0.15;
      guardA.dir = 1;
      statusText.textContent = "The second guard has returned to the hallway!";
    }
  }

  // 2. Update Guard B
  if (isGrabbing) return; // Frozen in struggle while player drags him

  if (guardB.isDistracted) {
    guardB.insultTimer -= dt;
    if (guardB.insultTimer <= 0) {
      guardB.isDistracted = false;
      guardB.walksCompleted = 0;
      statusText.textContent = "He stopped looking down—stay still!";
    }
    return;
  }

  guardB.depth += guardB.dir * walkSpeed * dt;

  if (guardB.depth >= 0.88) {
    guardB.depth = 0.88;
    guardB.dir = -1;
    guardB.walksCompleted++;
    checkGuardBDistraction();
  } else if (guardB.depth <= 0.18) {
    guardB.depth = 0.18;
    guardB.dir = 1;
    guardB.walksCompleted++;
  }
}

function checkGuardBDistraction() {
  // Every 2 walks, when near your section of the hallway, he stops to insult the neighboring prisoner
  if (guardB.walksCompleted >= 2) {
    guardB.isDistracted = true;
    guardB.insultTimer = INSULT_DURATION;
    guardB.currentInsult = INSULTS[Math.floor(Math.random() * INSULTS.length)];
    if (!guardA.present) {
      statusText.textContent = "NOW! Left-click and hold the guard, then drag toward your bars!";
    }
  }
}

// --- 2.5D RENDERING ---
function drawHallway() {
  const W = canvas.width;
  const H = canvas.height;

  // Background Stone Wall (Far end of hallway + Prairie Window)
  ctx.fillStyle = "#222026";
  ctx.fillRect(0, 0, W, H);

  // Perspective vanishing box (far wall)
  const farX = 330, farY = 140, farW = 300, farH = 210;

  // Ceiling
  ctx.fillStyle = "#19171c";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(farX + farW, farY);
  ctx.lineTo(farX, farY);
  ctx.closePath();
  ctx.fill();

  // Floor
  ctx.fillStyle = "#29262e";
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(W, H);
  ctx.lineTo(farX + farW, farY + farH);
  ctx.lineTo(farX, farY + farH);
  ctx.closePath();
  ctx.fill();

  // Left Wall (Neighboring Cell & Hallway)
  ctx.fillStyle = "#322e38";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(farX, farY);
  ctx.lineTo(farX, farY + farH);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Right Wall
  ctx.fillStyle = "#2b2830";
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(farX + farW, farY);
  ctx.lineTo(farX + farW, farY + farH);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // Far Wall & Small Tower Window overlooking the Prairie
  ctx.fillStyle = "#242129";
  ctx.fillRect(farX, farY, farW, farH);

  // Tower Window showing green prairie & sky
  const winX = farX + 115, winY = farY + 35, winW = 70, winH = 85;
  ctx.fillStyle = "#7da2b8"; // Sky
  ctx.fillRect(winX, winY, winW, winH * 0.65);
  ctx.fillStyle = "#567343"; // Prairie grass
  ctx.fillRect(winX, winY + winH * 0.65, winW, winH * 0.35);
  ctx.strokeStyle = "#141217";
  ctx.lineWidth = 4;
  ctx.strokeRect(winX, winY, winW, winH);
}

function drawNeighborPrisoner() {
  // Neighboring cell alcove on the left wall
  ctx.fillStyle = "#121014";
  ctx.beginPath();
  ctx.moveTo(60, 110);
  ctx.lineTo(230, 155);
  ctx.lineTo(230, 415);
  ctx.lineTo(60, 480);
  ctx.closePath();
  ctx.fill();

  // Prisoner in brown cloak & hood (hiding face)
  const px = 145;
  const py = 320;

  // Cloak body
  ctx.fillStyle = "#5c3d28";
  ctx.beginPath();
  ctx.moveTo(px - 42, py + 110);
  ctx.lineTo(px - 28, py - 10);
  ctx.lineTo(px + 28, py - 10);
  ctx.lineTo(px + 45, py + 110);
  ctx.closePath();
  ctx.fill();

  // Hood
  ctx.fillStyle = "#4a301f";
  ctx.beginPath();
  ctx.arc(px, py - 22, 26, 0, Math.PI * 2);
  ctx.fill();

  // Shadowed face inside hood
  ctx.fillStyle = "#140e0a";
  ctx.beginPath();
  ctx.arc(px + 5, py - 20, 14, 0, Math.PI * 2);
  ctx.fill();

  // Neighbor's cell bars
  ctx.strokeStyle = "#1c1c21";
  ctx.lineWidth = 7;
  for (let bx = 85; bx <= 215; bx += 32) {
    ctx.beginPath();
    ctx.moveTo(bx, 118);
    ctx.lineTo(bx, 470);
    ctx.stroke();
  }
}

function drawGuard(guard, isTargetGuard) {
  if (isTargetGuard && guard.knockedOut) {
    // Draw knocked-out guard slumped near your bars
    ctx.fillStyle = "#59626e";
    ctx.fillRect(360, 430, 170, 55);
    ctx.fillStyle = "#8a6d53";
    ctx.beginPath();
    ctx.arc(350, 455, 22, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Scale & position based on 2.5D depth (0.15 far -> 0.90 close)
  const scale = 0.45 + guard.depth * 0.75;
  const baseX = (isTargetGuard ? 365 : 530) + (isTargetGuard ? guard.xOffset : 0);
  const baseY = 345 + guard.depth * 145 + (isTargetGuard ? guard.yOffset : 0);

  const bodyW = 64 * scale;
  const bodyH = 140 * scale;
  const headR = 22 * scale;

  const drawX = baseX - bodyW / 2;
  const drawY = baseY - bodyH;

  if (isTargetGuard) {
    guardScreenBounds = {
      x: drawX - 15,
      y: drawY - headR * 2 - 10,
      w: bodyW + 30,
      h: bodyH + headR * 2 + 20
    };
  }

  // Tunic / Pants
  ctx.fillStyle = "#3b2d26";
  ctx.fillRect(drawX + bodyW * 0.15, drawY + bodyH * 0.55, bodyW * 0.7, bodyH * 0.45);

  // Partial Armor (Chainmail & Leather Chestplate — not full battle armor)
  ctx.fillStyle = "#6c737d"; // Chainmail sleeves/base
  ctx.fillRect(drawX, drawY, bodyW, bodyH * 0.6);

  ctx.fillStyle = "#523a28"; // Leather jerkin over chest
  ctx.fillRect(drawX + bodyW * 0.12, drawY + 4 * scale, bodyW * 0.76, bodyH * 0.52);

  // Head (tilts down toward neighbor cell if distracted)
  const headX = isTargetGuard && guard.isDistracted ? baseX - 14 * scale : baseX;
  const headY = isTargetGuard && guard.isDistracted ? drawY - headR * 0.55 : drawY - headR;

  ctx.fillStyle = "#c99e7d";
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Simple leather/iron cap (not a full battle helm)
  ctx.fillStyle = "#4d5259";
  ctx.beginPath();
  ctx.arc(headX, headY - 3 * scale, headR * 1.02, Math.PI, Math.PI * 2);
  ctx.fill();

  // Insult speech bubble when distracted
  if (isTargetGuard && guard.isDistracted && !isGrabbing) {
    ctx.fillStyle = "#f2ebd9";
    ctx.fillRect(baseX - 130, headY - 68, 260, 34);
    ctx.strokeStyle = "#2b2520";
    ctx.lineWidth = 2;
    ctx.strokeRect(baseX - 130, headY - 68, 260, 34);

    ctx.fillStyle = "#1c1815";
    ctx.font = "bold 13px Courier New";
    ctx.textAlign = "center";
    ctx.fillText(guard.currentInsult, baseX, headY - 47);
    ctx.textAlign = "left";
  }
}

function drawPlayerCellBars() {
  // First-person foreground iron bars (your cell)
  ctx.fillStyle = "#121114";
  const barPositions = [110, 290, 480, 670, 850];

  for (const bx of barPositions) {
    ctx.fillRect(bx - 12, 0, 24, canvas.height);
    // Subtle metallic highlight
    ctx.fillStyle = "#29272e";
    ctx.fillRect(bx - 6, 0, 4, canvas.height);
    ctx.fillStyle = "#121114";
  }

  // Horizontal crossbar
  ctx.fillRect(0, 75, canvas.width, 22);
}

function drawTimerOverlay() {
  if (!guardA.present && gameState === "PLAYING") {
    ctx.fillStyle = "rgba(20, 18, 24, 0.75)";
    ctx.fillRect(canvas.width - 245, 18, 225, 36);
    ctx.fillStyle = "#e0b458";
    ctx.font = "bold 15px Courier New";
    ctx.fillText(`2nd Guard Returns: ${Math.ceil(guardA.awayTimer)}s`, canvas.width - 232, 41);
  }
}

function drawEndOverlay() {
  if (gameState === "PLAYING") return;

  ctx.fillStyle = "rgba(10, 9, 12, 0.78)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = gameState === "WON" ? "#84c973" : "#d95b5b";
  ctx.font = "bold 26px Courier New";
  ctx.textAlign = "center";
  ctx.fillText(stateMessage, canvas.width / 2, canvas.height / 2);
  ctx.textAlign = "left";
}

function gameLoop(timestamp) {
  const dt = (timestamp - lastTime) / 1000 || 0;
  lastTime = timestamp;

  update(dt);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawHallway();
  drawNeighborPrisoner();

  // Draw guards sorted by depth (farther guard drawn first)
  const guards = [];
  if (guardA.present) guards.push({ obj: guardA, isTarget: false });
  guards.push({ obj: guardB, isTarget: true });
  guards.sort((a, b) => a.obj.depth - b.obj.depth);

  for (const g of guards) {
    drawGuard(g.obj, g.isTarget);
  }

  drawPlayerCellBars();
  drawTimerOverlay();
  drawEndOverlay();

  requestAnimationFrame(gameLoop);
}

// Start game
resetGame();
requestAnimationFrame(gameLoop);
