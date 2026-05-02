/** Module shape exported by each runnable project sketch. */
export type SketchModule = {
  /** Runs once when p5 initializes the sketch. */
  setup: () => void;

  /** Runs on every animation frame. */
  draw: () => void;
};

/** Describes one runnable sketch discovered from the repo filesystem. */
export type SketchEntry = {
  /** Stable identifier used by the React viewer to select this sketch. */
  id: string;

  /** Human-readable sketch, lesson, or project name. */
  title: string;

  /** Optional ordering parsed from README.md frontmatter. */
  order?: number;

  /** Relative path to the editable sketch file in the repo. */
  path: string;

  /** Module that exports the sketch's setup and draw functions. */
  sketch: SketchModule;
};
