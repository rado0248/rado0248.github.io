import assert from "node:assert/strict";
import test from "node:test";
import {
  initialPosition,
  isCheckmate,
  isInCheck,
  isStalemate,
  legalMoves,
  makeMove,
} from "../chess-engine.mjs";

const square = (name) => (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97;
const emptyPosition = (turn = "w") => ({
  board: Array(64).fill(null),
  turn,
  castle: { K: false, Q: false, k: false, q: false },
  ep: null,
  halfmove: 0,
  fullmove: 1,
});
const play = (position, from, to, promotion) => makeMove(position, {
  from: square(from),
  to: square(to),
  ...(promotion ? { promotion } : {}),
});

test("the initial position has 20 legal moves", () => {
  assert.equal(legalMoves(initialPosition()).length, 20);
});

test("castling moves both king and rook, but cannot cross an attacked square", () => {
  const position = initialPosition();
  for (const [from, to] of [["e2", "e4"], ["e7", "e5"], ["g1", "f3"], ["b8", "c6"], ["f1", "e2"], ["g8", "f6"]]) {
    play(position, from, to);
  }
  const castle = play(position, "e1", "g1");
  assert.equal(castle.castle, "kingside");
  assert.equal(position.board[square("g1")], "K");
  assert.equal(position.board[square("f1")], "R");

  const attacked = emptyPosition();
  attacked.board[square("e1")] = "K";
  attacked.board[square("h1")] = "R";
  attacked.board[square("a8")] = "k";
  attacked.board[square("f8")] = "r";
  attacked.castle.K = true;
  assert.equal(legalMoves(attacked, square("e1")).some((move) => move.castle), false);
});

test("recognizes checkmate and stalemate", () => {
  const mate = initialPosition();
  for (const [from, to] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) play(mate, from, to);
  assert.equal(isInCheck(mate), true);
  assert.equal(isCheckmate(mate), true);

  const stale = emptyPosition("b");
  stale.board[square("h8")] = "k";
  stale.board[square("f7")] = "K";
  stale.board[square("g6")] = "Q";
  assert.equal(isStalemate(stale), true);
});

test("en passant removes the captured pawn", () => {
  const position = initialPosition();
  for (const [from, to] of [["e2", "e4"], ["a7", "a6"], ["e4", "e5"], ["d7", "d5"]]) play(position, from, to);
  assert(legalMoves(position, square("e5")).some((move) => move.to === square("d6") && move.enPassant));
  play(position, "e5", "d6");
  assert.equal(position.board[square("d5")], null);
});

test("a pawn can promote to a chosen piece", () => {
  const position = emptyPosition();
  position.board[square("e1")] = "K";
  position.board[square("e8")] = "k";
  position.board[square("a7")] = "P";
  assert(legalMoves(position, square("a7")).some((move) => move.to === square("a8") && move.promotion === "q"));
  play(position, "a7", "a8", "q");
  assert.equal(position.board[square("a8")], "Q");
});
