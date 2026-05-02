# p5.js Sketchbook

A Bun, TypeScript, React, and p5.js workspace for a personal creative
coding sketchbook.

## Structure

- `projects/NAME/sketch.ts` contains a project sketch. The web app imports
  the module's exported `setup()` and `draw()` functions.
- `projects/NAME/README.md` is optional. Use YAML frontmatter for metadata:

  ```md
  ---
  title: Starter Playground
  order: 1
  ---
  ```

- `lib/` contains reusable p5 helpers and the filesystem-derived catalog.
- `src/` contains only the small React sketch runner.

The app discovers sketches with Vite glob imports. Add a folder with a
`sketch.ts`, and it appears in the matching dropdown.

## Commands

```sh
bun install
bun run dev
bun run build
```

The app mounts each project as an isolated p5 instance, then exposes that
active instance through p5 globals for sketch ergonomics.

## Conventions

- Wrap markdown at 75 characters.
- Export `setup()` and `draw()` from each project sketch module.
- Use bare p5 globals in sketches, such as `background()` and `circle()`.
- Import sketch helpers as `import * as sketch from "../../lib"`.
