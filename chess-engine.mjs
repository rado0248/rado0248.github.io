const FILES = "abcdefgh";
const PROMOTIONS = ["q", "r", "b", "n"];
const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ROOK_DIRECTIONS = [[-1, 0], [0, -1], [0, 1], [1, 0]];
const BISHOP_DIRECTIONS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

export function initialPosition() {
  return {
    board: [
      ..."rnbqkbnr", ..."pppppppp",
      ...Array(32).fill(null),
      ..."PPPPPPPP", ..."RNBQKBNR",
    ],
    turn: "w",
    castle: { K: true, Q: true, k: true, q: true },
    ep: null,
    halfmove: 0,
    fullmove: 1,
  };
}

export function copyPosition(position) {
  return { ...position, board: [...position.board], castle: { ...position.castle } };
}

export function squareName(index) {
  return `${FILES[index % 8]}${8 - Math.floor(index / 8)}`;
}

export function isInCheck(position, color = position.turn) {
  const king = position.board.indexOf(color === "w" ? "K" : "k");
  return king !== -1 && isAttacked(position.board, king, color === "w" ? "b" : "w");
}

export function legalMoves(position, from = null) {
  const color = position.turn;
  const moves = [];
  for (let square = 0; square < 64; square++) {
    const piece = position.board[square];
    if (!piece || colorOf(piece) !== color || (from !== null && square !== from)) continue;
    for (const candidate of pseudoMoves(position, square)) {
      const next = copyPosition(position);
      applyMove(next, candidate);
      if (!isInCheck(next, color)) moves.push(candidate);
    }
  }
  return moves;
}

export function makeMove(position, requested) {
  const candidate = legalMoves(position, requested.from).find((move) =>
    move.to === requested.to && (move.promotion || null) === (requested.promotion || null)
  );
  if (!candidate) throw new Error("Illegal chess move");
  applyMove(position, candidate);
  return candidate;
}

export function isCheckmate(position) {
  return isInCheck(position) && legalMoves(position).length === 0;
}

export function isStalemate(position) {
  return !isInCheck(position) && legalMoves(position).length === 0;
}

export function insufficientMaterial(position) {
  const pieces = position.board.filter((piece) => piece && piece.toLowerCase() !== "k");
  if (pieces.length === 0) return true;
  if (pieces.some((piece) => ["p", "q", "r"].includes(piece.toLowerCase()))) return false;
  if (pieces.length === 1) return true;
  if (pieces.every((piece) => piece.toLowerCase() === "b")) {
    const bishops = position.board.flatMap((piece, index) =>
      piece?.toLowerCase() === "b" ? [(Math.floor(index / 8) + index % 8) % 2] : []
    );
    return bishops.every((color) => color === bishops[0]);
  }
  return false;
}

function colorOf(piece) {
  return piece === piece.toUpperCase() ? "w" : "b";
}

function inside(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

function isAttacked(board, target, byColor) {
  const targetRow = Math.floor(target / 8);
  const targetCol = target % 8;
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (!piece || colorOf(piece) !== byColor) continue;
    const row = Math.floor(from / 8);
    const col = from % 8;
    const dr = targetRow - row;
    const dc = targetCol - col;
    const type = piece.toLowerCase();
    if (type === "p") {
      const direction = byColor === "w" ? -1 : 1;
      if (dr === direction && Math.abs(dc) === 1) return true;
    } else if (type === "n") {
      if (KNIGHT_STEPS.some(([r, c]) => r === dr && c === dc)) return true;
    } else if (type === "k") {
      if (Math.max(Math.abs(dr), Math.abs(dc)) === 1) return true;
    } else {
      const diagonal = Math.abs(dr) === Math.abs(dc);
      const straight = dr === 0 || dc === 0;
      if ((type === "b" && !diagonal) || (type === "r" && !straight) ||
          (type === "q" && !diagonal && !straight) || (!diagonal && !straight)) continue;
      const stepRow = Math.sign(dr);
      const stepCol = Math.sign(dc);
      let scanRow = row + stepRow;
      let scanCol = col + stepCol;
      let blocked = false;
      while (scanRow !== targetRow || scanCol !== targetCol) {
        if (board[scanRow * 8 + scanCol]) { blocked = true; break; }
        scanRow += stepRow;
        scanCol += stepCol;
      }
      if (!blocked) return true;
    }
  }
  return false;
}

function pseudoMoves(position, from) {
  const board = position.board;
  const piece = board[from];
  const color = colorOf(piece);
  const type = piece.toLowerCase();
  const row = Math.floor(from / 8);
  const col = from % 8;
  const moves = [];
  const add = (to, extra = {}) => {
    const target = board[to];
    if (target && (colorOf(target) === color || target.toLowerCase() === "k")) return;
    moves.push({ from, to, ...extra });
  };

  if (type === "p") {
    const direction = color === "w" ? -1 : 1;
    const startRow = color === "w" ? 6 : 1;
    const finalRow = color === "w" ? 0 : 7;
    const oneRow = row + direction;
    if (inside(oneRow, col) && !board[oneRow * 8 + col]) {
      addPawnMove(moves, from, oneRow * 8 + col, finalRow);
      const twoRow = row + direction * 2;
      if (row === startRow && !board[twoRow * 8 + col]) moves.push({ from, to: twoRow * 8 + col });
    }
    for (const dc of [-1, 1]) {
      const captureCol = col + dc;
      if (!inside(oneRow, captureCol)) continue;
      const to = oneRow * 8 + captureCol;
      if ((board[to] && colorOf(board[to]) !== color && board[to].toLowerCase() !== "k") || to === position.ep) {
        addPawnMove(moves, from, to, finalRow, to === position.ep && !board[to] ? { enPassant: true } : {});
      }
    }
  } else if (type === "n" || type === "k") {
    const steps = type === "n" ? KNIGHT_STEPS : KING_STEPS;
    for (const [dr, dc] of steps) {
      const nextRow = row + dr;
      const nextCol = col + dc;
      if (inside(nextRow, nextCol)) add(nextRow * 8 + nextCol);
    }
    if (type === "k") addCastles(position, from, moves);
  } else {
    const directions = type === "r" ? ROOK_DIRECTIONS :
      type === "b" ? BISHOP_DIRECTIONS : [...ROOK_DIRECTIONS, ...BISHOP_DIRECTIONS];
    for (const [dr, dc] of directions) {
      let nextRow = row + dr;
      let nextCol = col + dc;
      while (inside(nextRow, nextCol)) {
        const to = nextRow * 8 + nextCol;
        if (!board[to]) moves.push({ from, to });
        else {
          if (colorOf(board[to]) !== color && board[to].toLowerCase() !== "k") moves.push({ from, to });
          break;
        }
        nextRow += dr;
        nextCol += dc;
      }
    }
  }
  return moves;
}

function addPawnMove(moves, from, to, finalRow, extra = {}) {
  if (Math.floor(to / 8) === finalRow) {
    for (const promotion of PROMOTIONS) moves.push({ from, to, promotion, ...extra });
  } else {
    moves.push({ from, to, ...extra });
  }
}

function addCastles(position, from, moves) {
  const color = position.turn;
  const row = color === "w" ? 7 : 0;
  if (from !== row * 8 + 4 || isInCheck(position, color)) return;
  const enemy = color === "w" ? "b" : "w";
  const board = position.board;
  const rights = color === "w" ? [["K", 7, [5, 6], 5, 6], ["Q", 0, [1, 2, 3], 3, 2]]
    : [["k", 7, [5, 6], 5, 6], ["q", 0, [1, 2, 3], 3, 2]];
  for (const [right, rookCol, emptyCols, transitCol, targetCol] of rights) {
    if (!position.castle[right] || board[row * 8 + rookCol] !== (color === "w" ? "R" : "r")) continue;
    if (emptyCols.some((col) => board[row * 8 + col])) continue;
    const transitBoard = [...board];
    transitBoard[from] = null;
    transitBoard[row * 8 + transitCol] = color === "w" ? "K" : "k";
    if (isAttacked(transitBoard, row * 8 + transitCol, enemy)) continue;
    moves.push({ from, to: row * 8 + targetCol, castle: targetCol > 4 ? "kingside" : "queenside" });
  }
}

function applyMove(position, move) {
  const board = position.board;
  const piece = board[move.from];
  const target = board[move.to];
  const color = colorOf(piece);
  board[move.from] = null;
  if (move.enPassant) board[move.to + (color === "w" ? 8 : -8)] = null;
  board[move.to] = move.promotion
    ? (color === "w" ? move.promotion.toUpperCase() : move.promotion)
    : piece;
  if (move.castle) {
    const row = color === "w" ? 7 : 0;
    const rookFrom = row * 8 + (move.castle === "kingside" ? 7 : 0);
    const rookTo = row * 8 + (move.castle === "kingside" ? 5 : 3);
    board[rookTo] = board[rookFrom];
    board[rookFrom] = null;
  }
  if (piece.toLowerCase() === "k") {
    if (color === "w") { position.castle.K = false; position.castle.Q = false; }
    else { position.castle.k = false; position.castle.q = false; }
  }
  updateRookRight(position, move.from);
  if (target) updateRookRight(position, move.to);
  position.ep = piece.toLowerCase() === "p" && Math.abs(move.to - move.from) === 16
    ? (move.to + move.from) / 2 : null;
  position.halfmove = piece.toLowerCase() === "p" || target || move.enPassant ? 0 : position.halfmove + 1;
  if (color === "b") position.fullmove++;
  position.turn = color === "w" ? "b" : "w";
}

function updateRookRight(position, square) {
  if (square === 63) position.castle.K = false;
  if (square === 56) position.castle.Q = false;
  if (square === 7) position.castle.k = false;
  if (square === 0) position.castle.q = false;
}
