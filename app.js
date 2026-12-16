import {
  copyPosition,
  initialPosition,
  isCheckmate,
  isInCheck,
  isStalemate,
  insufficientMaterial,
  legalMoves,
  makeMove,
  squareName,
} from "./chess-engine.mjs";

const PIECES = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};
const PROMOTION_PIECES = { q: ["♕", "♛"], r: ["♖", "♜"], b: ["♗", "♝"], n: ["♘", "♞"] };
const boardElement = document.querySelector("#board");
const statusElement = document.querySelector("#status");
const checkElement = document.querySelector("#check-status");
const moveList = document.querySelector("#move-list");
const emptyMoves = document.querySelector("#empty-moves");
const turnIcon = document.querySelector("#turn-icon");
const promotionElement = document.querySelector("#promotion");
const fireworksCanvas = document.querySelector("#fireworks");
const fireworksContext = fireworksCanvas.getContext("2d");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let position = initialPosition();
let snapshots = [];
let playedMoves = [];
let selected = null;
let flipped = false;
let soundEnabled = true;
let particles = [];
let animationFrame = null;
let pendingPromotion = null;
let audioContext = null;

function render() {
  const moves = legalMoves(position);
  const selectedMoves = selected === null ? [] : moves.filter((move) => move.from === selected);
  const destinations = new Map(selectedMoves.map((move) => [move.to, move]));
  const checkedKing = isInCheck(position) ? position.board.indexOf(position.turn === "w" ? "K" : "k") : -1;
  boardElement.replaceChildren();

  for (let displayIndex = 0; displayIndex < 64; displayIndex++) {
    const index = flipped ? 63 - displayIndex : displayIndex;
    const row = Math.floor(index / 8);
    const col = index % 8;
    const piece = position.board[index];
    const button = document.createElement("button");
    button.type = "button";
    button.className = `square ${(row + col) % 2 === 0 ? "light" : "dark"}`;
    if (index === selected) button.classList.add("selected");
    if (playedMoves.length && (index === playedMoves.at(-1).from || index === playedMoves.at(-1).to)) button.classList.add("last-move");
    if (index === checkedKing) button.classList.add("in-check");
    button.setAttribute("aria-label", `${squareName(index)}${piece ? ` ${pieceName(piece)}` : ""}${destinations.has(index) ? ", muligt træk" : ""}`);
    button.addEventListener("click", () => onSquareClick(index));

    if (destinations.has(index)) {
      const marker = document.createElement("span");
      marker.className = piece ? "legal-capture" : "legal-dot";
      button.append(marker);
    }
    if (piece) {
      const pieceElement = document.createElement("span");
      pieceElement.className = `piece ${piece === piece.toUpperCase() ? "white" : "black"}`;
      pieceElement.textContent = PIECES[piece];
      button.append(pieceElement);
    }
    boardElement.append(button);
  }

  updateStatus(moves);
  updateMoveList();
  document.querySelector("#undo").disabled = snapshots.length === 0;
}

function onSquareClick(index) {
  if (!promotionElement.hidden || gameIsOver()) return;
  const moves = legalMoves(position);
  if (selected !== null) {
    const choices = moves.filter((move) => move.from === selected && move.to === index);
    if (choices.length) {
      if (choices.some((move) => move.promotion)) {
        pendingPromotion = choices;
        showPromotionChoices(position.turn);
      } else {
        playMove(choices[0]);
      }
      return;
    }
  }
  const piece = position.board[index];
  if (piece && (piece === piece.toUpperCase() ? "w" : "b") === position.turn) {
    selected = index;
    render();
  } else {
    selected = null;
    render();
  }
}

function playMove(move) {
  const movingPiece = position.board[move.from];
  const capturedPiece = move.enPassant ? (position.turn === "w" ? "p" : "P") : position.board[move.to];
  const wasCastle = Boolean(move.castle);
  snapshots.push(copyPosition(position));
  const played = makeMove(position, move);
  playedMoves.push({ ...played, piece: movingPiece, captured: capturedPiece });
  selected = null;
  pendingPromotion = null;
  promotionElement.hidden = true;
  render();
  if (wasCastle) celebrate();
}

function updateStatus(moves) {
  const color = position.turn === "w" ? "Hvid" : "Sort";
  const icon = position.turn === "w" ? "♙" : "♟";
  turnIcon.textContent = icon;
  if (isCheckmate(position)) {
    statusElement.textContent = "Skakmat!";
    checkElement.textContent = `${position.turn === "w" ? "Sort" : "Hvid"} vinder partiet.`;
  } else if (isStalemate(position)) {
    statusElement.textContent = "Remis";
    checkElement.textContent = "Pat — ingen lovlige træk.";
  } else if (position.halfmove >= 100 || insufficientMaterial(position)) {
    statusElement.textContent = "Remis";
    checkElement.textContent = position.halfmove >= 100 ? "50-træks-reglen." : "Utilstrækkeligt materiale.";
  } else {
    statusElement.textContent = color;
    checkElement.textContent = moves.length === 0 ? "" : isInCheck(position) ? "Skak!" : "";
  }
}

function gameIsOver() {
  return isCheckmate(position) || isStalemate(position) ||
    position.halfmove >= 100 || insufficientMaterial(position);
}

function updateMoveList() {
  moveList.replaceChildren();
  emptyMoves.hidden = playedMoves.length !== 0;
  for (let i = 0; i < playedMoves.length; i += 2) {
    const item = document.createElement("li");
    const number = document.createElement("span");
    number.className = "move-number";
    number.textContent = `${Math.floor(i / 2) + 1}.`;
    item.append(number, document.createTextNode(moveLabel(playedMoves[i])));
    if (playedMoves[i + 1]) item.append(document.createTextNode(`  ${moveLabel(playedMoves[i + 1])}`));
    moveList.append(item);
  }
}

function moveLabel(move) {
  if (move.castle === "kingside") return "O-O";
  if (move.castle === "queenside") return "O-O-O";
  const piece = move.piece.toLowerCase() === "p" ? "" : move.piece.toUpperCase();
  return `${piece}${squareName(move.from)}${move.captured ? "×" : "–"}${squareName(move.to)}${move.promotion ? `=${move.promotion.toUpperCase()}` : ""}`;
}

function pieceName(piece) {
  return ({ k: "konge", q: "dronning", r: "tårn", b: "løber", n: "springer", p: "bonde" })[piece.toLowerCase()];
}

function showPromotionChoices(color) {
  promotionElement.hidden = false;
  promotionElement.querySelectorAll("[data-piece]").forEach((button) => {
    const type = button.dataset.piece;
    button.textContent = PROMOTION_PIECES[type][color === "w" ? 0 : 1];
  });
  promotionElement.querySelector("button").focus();
}

function celebrate() {
  launchFireworks();
  if (soundEnabled) playPartyMusic();
}

function resizeCanvas() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  fireworksCanvas.width = Math.round(window.innerWidth * scale);
  fireworksCanvas.height = Math.round(window.innerHeight * scale);
  fireworksContext.setTransform(scale, 0, 0, scale, 0, 0);
}

function launchFireworks() {
  resizeCanvas();
  const bursts = reduceMotion ? 2 : 5;
  const count = reduceMotion ? 18 : 42;
  for (let burst = 0; burst < bursts; burst++) {
    const x = window.innerWidth * (0.18 + Math.random() * 0.64);
    const y = window.innerHeight * (0.12 + Math.random() * 0.5);
    const hue = Math.floor(Math.random() * 360);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = 1.4 + Math.random() * (reduceMotion ? 2 : 4.5);
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, hue, life: 48 + Math.random() * 30 });
    }
  }
  if (animationFrame === null) animateFireworks();
}

function animateFireworks() {
  fireworksContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = particles.filter((particle) => particle.life > 0);
  for (const particle of particles) {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vy += 0.045;
    particle.vx *= 0.985;
    particle.life--;
    fireworksContext.globalAlpha = Math.min(1, particle.life / 22);
    fireworksContext.fillStyle = `hsl(${particle.hue} 100% 68%)`;
    fireworksContext.beginPath();
    fireworksContext.arc(particle.x, particle.y, reduceMotion ? 2 : 2.5, 0, Math.PI * 2);
    fireworksContext.fill();
  }
  fireworksContext.globalAlpha = 1;
  if (particles.length) animationFrame = requestAnimationFrame(animateFireworks);
  else {
    animationFrame = null;
    fireworksContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

function playPartyMusic() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    checkElement.textContent = "Fyrværkeri! Lyd understøttes ikke i denne browser.";
    return;
  }
  if (!audioContext) audioContext = new AudioContextClass();
  if (audioContext.state === "suspended") audioContext.resume();

  const melody = [659, 784, 988, 784, 659, 784, 988, 1319, 1175, 988, 784, 659, 784, 988, 1175, 1319];
  const start = audioContext.currentTime + 0.06;
  melody.forEach((frequency, index) => {
    const noteStart = start + index * 0.17;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = index % 4 === 0 ? "square" : "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, noteStart);
    gain.gain.exponentialRampToValueAtTime(0.075, noteStart + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.145);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(noteStart);
    oscillator.stop(noteStart + 0.15);
  });
}

document.querySelector("#new-game").addEventListener("click", () => {
  position = initialPosition();
  snapshots = [];
  playedMoves = [];
  selected = null;
  pendingPromotion = null;
  promotionElement.hidden = true;
  render();
});

document.querySelector("#undo").addEventListener("click", () => {
  if (!snapshots.length) return;
  position = snapshots.pop();
  playedMoves.pop();
  selected = null;
  render();
});

document.querySelector("#flip").addEventListener("click", () => {
  flipped = !flipped;
  render();
});

document.querySelector("#sound").addEventListener("click", (event) => {
  soundEnabled = !soundEnabled;
  event.currentTarget.textContent = soundEnabled ? "♫ Lyd: til" : "♫ Lyd: fra";
  event.currentTarget.setAttribute("aria-pressed", String(soundEnabled));
});

promotionElement.querySelectorAll("[data-piece]").forEach((button) => {
  button.addEventListener("click", () => {
    const move = pendingPromotion.find((choice) => choice.promotion === button.dataset.piece);
    if (move) playMove(move);
  });
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
render();
