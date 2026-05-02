import p5 from "p5";

import type { SketchModule } from "./types";

/** Sizing options for sketches mounted by the shared p5 host. */
export type CanvasOptions = {
  /**
   * Layout behavior for the canvas.
   *
   * `fill` matches the container width and height. `contain` preserves the
   * configured aspect ratio and clamps height with minHeight and maxHeight.
   */
  fit?: "fill" | "contain";

  /** Desired canvas width divided by canvas height when using `contain`. */
  aspectRatio?: number;

  /** Smallest canvas height in CSS pixels when using `contain`. */
  minHeight?: number;

  /** Largest canvas height in CSS pixels when using `contain`. */
  maxHeight?: number;
};

/** Per-frame state used by sketch helpers and p5 global accessors. */
type SketchContext = {
  helpers: SketchHelpers;
  p5: p5;
};

/** Promise controls used to detect when a sketch has drawn one frame. */
type ReadySignal = {
  /** Resolves after the first successful draw frame. */
  promise: Promise<void>;

  /** Marks the sketch as ready once drawing succeeds. */
  resolve: () => void;

  /** Marks the sketch as failed if setup or drawing throws. */
  reject: (error: unknown) => void;
};

/** Currently executing sketch callback context. */
let activeContext: SketchContext | undefined;

/** Shared global p5 bridge retained while sketches are mounted. */
let p5GlobalScope: P5GlobalScope | undefined;

/** Runtime controls for a sketch that has been mounted into the page. */
export class MountedSketch {
  /** Raw p5 instance created for this mounted sketch. */
  readonly p5: p5;

  /** Resolves after the sketch has completed its first draw frame. */
  readonly ready: Promise<void>;

  private readonly globals: P5GlobalScope;
  private readonly layer: HTMLDivElement;
  private readonly observer: ResizeObserver;
  private readonly helpers: SketchHelpers;
  private destroyed = false;

  /** Creates lifecycle controls for a mounted p5 sketch. */
  constructor(
    layer: HTMLDivElement,
    p5Instance: p5,
    globals: P5GlobalScope,
    observer: ResizeObserver,
    helpers: SketchHelpers,
    ready: Promise<void>,
  ) {
    this.p5 = p5Instance;
    this.ready = ready;
    this.globals = globals;
    this.layer = layer;
    this.observer = observer;
    this.helpers = helpers;
  }

  /** Removes the p5 instance and its canvas layer. */
  destroy() {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    this.observer.disconnect();
    this.globals.release(this.p5);
    this.helpers.clearResizeHandlers();
    this.p5.remove();
    this.layer.remove();
  }

  /** Makes this sketch's canvas layer visible. */
  show() {
    this.layer.style.pointerEvents = "auto";
    this.layer.style.zIndex = "1";
  }

  /** Keeps this sketch mounted but covered by the active sketch. */
  hideBehindActiveSketch() {
    this.layer.style.pointerEvents = "none";
    this.layer.style.zIndex = "0";
  }

  /** Stops the draw loop without removing the canvas. */
  pause() {
    this.p5.noLoop();
  }

  /** Restarts the draw loop after a pause. */
  play() {
    this.p5.loop();
  }
}

/** Exposes a mounted p5 instance through browser globals. */
class P5GlobalScope {
  private readonly installedNames = new Set<string>();
  private readonly p5Instances: p5[] = [];
  private readonly originals = new Map<
    string,
    PropertyDescriptor | undefined
  >();

  /** Retains global p5 bindings while a mounted sketch is alive. */
  retain(p5Instance: p5) {
    if (!this.p5Instances.includes(p5Instance)) {
      this.p5Instances.push(p5Instance);
    }
    this.install(p5Instance);
  }

  /** Releases global p5 bindings for one mounted sketch. */
  release(p5Instance: p5) {
    const index = this.p5Instances.lastIndexOf(p5Instance);
    if (index !== -1) {
      this.p5Instances.splice(index, 1);
    }

    if (this.p5Instances.length > 0) {
      return;
    }

    for (const name of this.installedNames) {
      const original = this.originals.get(name);

      if (original) {
        Object.defineProperty(window, name, original);
      } else {
        Reflect.deleteProperty(window, name);
      }
    }

    this.installedNames.clear();
    this.p5Instances.length = 0;
    this.originals.clear();
  }

  /** Installs public p5 methods and properties on window. */
  private install(p5Instance: p5) {
    for (const name of getP5GlobalNames(p5Instance)) {
      if (shouldSkipGlobal(name)) {
        continue;
      }
      if (this.installedNames.has(name)) {
        continue;
      }

      const original = Object.getOwnPropertyDescriptor(window, name);
      if (original && !original.configurable) {
        continue;
      }

      this.originals.set(name, original);
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: false,
        get: () => {
          const target = activeContext?.p5 ?? this.p5Instances.at(-1);
          const value = target?.[name as keyof p5];

          if (typeof value === "function") {
            return value.bind(target);
          }

          return value;
        },
        set: (value) => {
          const target = activeContext?.p5 ?? this.p5Instances.at(-1);
          if (target) {
            (target as unknown as Record<string, unknown>)[name] = value;
          }
        },
      });
      this.installedNames.add(name);
    }
  }
}

/** Retains the shared global bridge for one p5 instance. */
function retainP5GlobalScope(p5Instance: p5) {
  p5GlobalScope ??= new P5GlobalScope();
  p5GlobalScope.retain(p5Instance);
  return p5GlobalScope;
}

/** Creates a responsive canvas sized to the sketch container. */
export function createCanvas(options?: CanvasOptions) {
  const context = getActiveContext();
  context.helpers.createCanvas(context.p5, options);
}

/** Creates a full-area canvas and keeps it resized to the sketch container. */
export function createFullScreenCanvas() {
  const context = getActiveContext();
  context.helpers.createCanvas(context.p5, { fit: "fill" });
  context.helpers.onResize(() =>
    withSketchContext(context, () => {
      context.helpers.resizeCanvas(context.p5, { fit: "fill" });
    }),
  );
}

/** Resizes an existing canvas to match the current sketch container. */
export function resizeCanvas(options?: CanvasOptions) {
  const context = getActiveContext();
  context.helpers.resizeCanvas(context.p5, options);
}

/** Registers a callback that runs when the sketch container changes size. */
export function onResize(handler: () => void) {
  const context = getActiveContext();
  context.helpers.onResize(() => withSketchContext(context, handler));
}

/** Draws a simple coordinate grid across the current canvas. */
export function drawGrid(spacing?: number, color?: string) {
  const context = getActiveContext();
  context.helpers.drawGrid(context.p5, spacing, color);
}

/** Default sizing used when a sketch does not provide canvas options. */
const defaultCanvas: Required<CanvasOptions> = {
  fit: "fill",
  aspectRatio: 4 / 3,
  minHeight: 300,
  maxHeight: 620,
};

/** Internal helper state for one mounted sketch. */
class SketchHelpers {
  private readonly container: HTMLElement;
  private readonly resizeHandlers = new Set<() => void>();

  /** Creates helpers bound to a single sketch container. */
  constructor(container: HTMLElement) {
    this.container = container;
  }

  /** Creates a responsive canvas sized to the sketch container. */
  createCanvas(p: p5, options?: CanvasOptions) {
    const size = this.getCanvasSize(options);
    p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
    p.createCanvas(size.width, size.height);
  }

  /** Resizes an existing canvas to match the current sketch container. */
  resizeCanvas(p: p5, options?: CanvasOptions) {
    const size = this.getCanvasSize(options);
    if (p.width !== size.width || p.height !== size.height) {
      p.resizeCanvas(size.width, size.height);
    }
  }

  /** Registers a callback that runs when the sketch container changes size. */
  onResize(handler: () => void) {
    this.resizeHandlers.add(handler);
  }

  /** Runs every callback registered with onResize. */
  notifyResize() {
    this.resizeHandlers.forEach((handler) => handler());
  }

  /** Removes all registered resize callbacks. */
  clearResizeHandlers() {
    this.resizeHandlers.clear();
  }

  /** Draws a simple coordinate grid across the current canvas. */
  drawGrid(p: p5, spacing = 40, color = "rgba(255, 255, 255, 0.18)") {
    p.push();
    p.stroke(color);
    p.strokeWeight(1);
    for (let x = 0; x <= p.width; x += spacing) {
      p.line(x, 0, x, p.height);
    }
    for (let y = 0; y <= p.height; y += spacing) {
      p.line(0, y, p.width, y);
    }
    p.pop();
  }

  /** Calculates canvas dimensions for this container and sizing preference. */
  private getCanvasSize(options: CanvasOptions = {}) {
    const settings = { ...defaultCanvas, ...options };
    const hostWidth = Math.max(320, Math.floor(this.container.clientWidth));

    if (settings.fit === "fill" && this.container.clientHeight > 0) {
      return {
        width: hostWidth,
        height: Math.max(240, Math.floor(this.container.clientHeight)),
      };
    }

    const desiredHeight = Math.round(hostWidth / settings.aspectRatio);
    const height = clamp(desiredHeight, settings.minHeight, settings.maxHeight);

    return {
      width: hostWidth,
      height,
    };
  }
}

/**
 * Mounts a p5 sketch into a DOM container and returns controls for its lifecycle.
 *
 * The host owns the container contents, wires a ResizeObserver, and passes a
 * small helper API to the sketch so project code can stay focused on drawing.
 */
export function mountSketch(
  container: HTMLElement,
  sketch: SketchModule,
): MountedSketch {
  const layer = document.createElement("div");
  layer.style.position = "absolute";
  layer.style.inset = "0";
  layer.style.pointerEvents = "none";
  layer.style.zIndex = "0";
  container.append(layer);

  const helpers = new SketchHelpers(layer);
  const ready = createReadySignal();

  const observer = new ResizeObserver(() => {
    helpers.notifyResize();
  });
  observer.observe(layer);

  let globals: P5GlobalScope | undefined;
  const p5Instance = new p5((p) => {
    globals = retainP5GlobalScope(p);
    const context = { helpers, p5: p };
    p.setup = () => runSketchCallback(context, sketch.setup, ready);
    p.draw = () => {
      runSketchCallback(context, sketch.draw, ready);
      ready.resolve();
    };
  }, layer);

  if (!globals) {
    globals = retainP5GlobalScope(p5Instance);
  }
  return new MountedSketch(
    layer,
    p5Instance,
    globals,
    observer,
    helpers,
    ready.promise,
  );
}

/** Mounts a sketch behind the active layer and resolves after it has painted. */
export async function prepareSketch(
  container: HTMLElement,
  sketch: SketchModule,
) {
  const next = mountSketch(container, sketch);

  try {
    next.hideBehindActiveSketch();
    await next.ready;
    await nextAnimationFrame();
    await nextAnimationFrame();
  } catch (error) {
    next.destroy();
    throw error;
  }

  return next;
}

/** Restricts a number to an inclusive minimum and maximum. */
function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** Collects public property names from a p5 instance and its prototypes. */
function getP5GlobalNames(p5Instance: p5) {
  const names = new Set<string>();
  let source: object | null = p5Instance;

  while (source && source !== Object.prototype) {
    for (const name of Object.getOwnPropertyNames(source)) {
      names.add(name);
    }

    source = Object.getPrototypeOf(source);
  }

  for (const name of extraP5GlobalNames) {
    names.add(name);
  }

  return names;
}

/** Keeps internals and dangerous global names out of the bridge. */
function shouldSkipGlobal(name: string) {
  return name === "constructor" || name.startsWith("_");
}

/** Common p5 globals that may be created lazily after setup starts. */
const extraP5GlobalNames = [
  "width",
  "height",
  "mouseX",
  "mouseY",
  "pmouseX",
  "pmouseY",
  "frameCount",
  "deltaTime",
  "key",
  "keyCode",
  "keyIsPressed",
  "mouseIsPressed",
  "TAU",
  "PI",
  "HALF_PI",
  "QUARTER_PI",
];

/** Returns the currently running sketch context. */
function getActiveContext() {
  if (!activeContext) {
    throw new Error(
      "Sketch helpers can only be used while a sketch is running.",
    );
  }

  return activeContext;
}

/** Runs work with a sketch context available to top-level helper functions. */
function withSketchContext<T>(context: SketchContext, work: () => T) {
  const previousContext = activeContext;
  activeContext = context;

  try {
    return work();
  } finally {
    activeContext = previousContext;
  }
}

/** Runs a sketch callback and rejects readiness if it throws. */
function runSketchCallback<T>(
  context: SketchContext,
  work: () => T,
  ready: ReadySignal,
) {
  try {
    return withSketchContext(context, work);
  } catch (error) {
    ready.reject(error);
    throw error;
  }
}

/** Creates idempotent readiness controls for one mounted sketch. */
function createReadySignal(): ReadySignal {
  let settled = false;
  let resolvePromise: () => void = () => {};
  let rejectPromise: (error: unknown) => void = () => {};

  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  return {
    promise,
    resolve: () => {
      if (!settled) {
        settled = true;
        resolvePromise();
      }
    },
    reject: (error: unknown) => {
      if (!settled) {
        settled = true;
        rejectPromise(error);
      }
    },
  };
}

/** Resolves during the next animation frame. */
function nextAnimationFrame() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}
