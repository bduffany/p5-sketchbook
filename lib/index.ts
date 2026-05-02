import { createFullScreenCanvas, drawGrid, onResize } from "./p5Host";

export {
  createCanvas,
  createFullScreenCanvas,
  drawGrid,
  onResize,
  resizeCanvas,
} from "./p5Host";
export type { CanvasOptions } from "./p5Host";
export type { SketchEntry, SketchModule } from "./types";

declare global {
  /** Creates a full-area canvas and keeps it resized to the sketch container. */
  function createFullScreenCanvas(): void;

  /** Registers a callback that runs when the sketch container changes size. */
  function onResize(handler: () => void): void;

  /** Draws a simple coordinate grid across the current canvas. */
  function drawGrid(spacing?: number, color?: string): void;
}

Object.assign(globalThis, {
  createFullScreenCanvas,
  drawGrid,
  onResize,
});
