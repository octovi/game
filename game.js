const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreElement = document.getElementById("score");

let score = 0;
let gameOver = false;

const player = {
  x: 180,
  y: 540,
  width: 40,
  height: 40,
  speed: 6,
  color: "#00ffcc"
};

let obstacles = [];
let keys = {};

document.addEventListener("keydown", (e) => {
  keys[e.key] = true;
  if (gameOver && e.key === " ") resetGame();
});

document.addEventListener("keyup", (e) => {
  keys[e.key] = false;
});

function spawnObstacle() {
  const size = Math.random() * 30 + 20;
  obstacles.push({
    x: Math.random() * (canvas.width - size),
    y: -size,
    width: size,
    height: size,
    speed: Math.random() * 3 + 3,
    color: "#ff0055"
  });
}

function resetGame() {
  score = 0;
  obstacles = [];
  player.x = 180;
  gameOver = false;
  scoreElement.textContent = score;
  loop();
}

function update() {
  if ((keys["ArrowLeft"] || keys["a"]) && player.x > 0) {
    player.x -= player.speed;
  }
  if ((keys["ArrowRight"] || keys["d"]) && player.x < canvas.width - player.width) {
    player.x += player.speed;
  }

  if (Math.random() < 0.04) spawnObstacle();

  for (let i = obstacles.length - 1; i >= 0; i--) {
    let obs = obstacles[i];
    obs.y += obs.speed;

    // Collision check
    if (
      player.x < obs.x + obs.width &&
      player.x + player.width > obs.x &&
      player.y < obs.y + obs.height &&
      player.y + player.height > obs.y
    ) {
      gameOver = true;
    }

    // Remove off-screen obstacles and add score
    if (obs.y > canvas.height) {
      obstacles.splice(i, 1);
      score++;
      scoreElement.textContent = score;
    }
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw player
  ctx.fillStyle = player.color;
  ctx.fillRect(player.x, player.y, player.width, player.height);

  // Draw obstacles
  for (let obs of obstacles) {
    ctx.fillStyle = obs.color;
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
  }

  if (gameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff";
    ctx.font = "30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2);
    ctx.font = "16px sans-serif";
    ctx.fillText("Press SPACE to Restart", canvas.width / 2, canvas.height / 2 + 35);
  }
}

function loop() {
  if (!gameOver) {
    update();
    draw();
    requestAnimationFrame(loop);
  } else {
    draw();
  }
}

loop();
