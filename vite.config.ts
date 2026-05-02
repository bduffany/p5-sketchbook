import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Newer Vite releases will use Rolldown automatically when the toolchain supports it.
export default defineConfig({
  plugins: [p5ProjectSketchHmr(), react()],
});

/** Sends project sketch saves through the custom atomic canvas swap path. */
function p5ProjectSketchHmr(): Plugin {
  return {
    name: "p5-project-sketch-hmr",
    handleHotUpdate({ file, server }) {
      const relativePath = getRelativeProjectPath(file, server.config.root);

      if (!/^projects\/[^/]+\/sketch\.ts$/.test(relativePath)) {
        return;
      }

      server.ws.send({
        type: "custom",
        event: "p5:project-sketch-update",
        data: {
          path: `/${relativePath}`,
          timestamp: Date.now(),
        },
      });

      return [];
    },
  };
}

/** Converts an absolute Vite file path to a repo-relative POSIX path. */
function getRelativeProjectPath(file: string, root: string) {
  const normalizedFile = toPosixPath(file);
  const normalizedRoot = toPosixPath(root);
  const rootPrefix = normalizedRoot.endsWith("/")
    ? normalizedRoot
    : `${normalizedRoot}/`;

  return normalizedFile.startsWith(rootPrefix)
    ? normalizedFile.slice(rootPrefix.length)
    : normalizedFile;
}

/** Normalizes path separators for Vite watcher comparisons. */
function toPosixPath(path: string) {
  return path.replaceAll("\\", "/");
}
