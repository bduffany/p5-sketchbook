import type { SketchEntry, SketchModule } from "./types";

/** Metadata parsed from README.md frontmatter. */
type ReadmeMetadata = {
  /** Display title for the project. */
  title?: string;

  /** Optional sort position for the project menu. */
  order?: number;
};

/** Shared project catalog data retained across Vite HMR updates. */
type ProjectCatalogState = {
  /** Latest project entries discovered from the filesystem. */
  entries: SketchEntry[];

  /** React subscribers waiting for catalog changes. */
  listeners: Set<() => void>;
};

/** Vite hot data used by this module. */
type ProjectCatalogHotData = {
  /** State retained by Vite across accepted module updates. */
  state?: ProjectCatalogState;
};

/** Payload sent by the Vite project sketch HMR plugin. */
type ProjectSketchUpdate = {
  /** Browser import path for the changed project sketch. */
  path: string;

  /** Cache-busting timestamp for the changed module import. */
  timestamp: number;
};

/** Eager project sketch modules discovered by Vite's filesystem glob. */
const projectSketchModules = import.meta.glob<SketchModule>(
  "../projects/*/sketch.ts",
  {
    eager: true,
  },
);

/** Raw project README content discovered beside sketch modules. */
const projectReadmeModules = import.meta.glob<string>(
  "../projects/*/README.md",
  {
    eager: true,
    import: "default",
    query: "?raw",
  },
);

/** Catalog state that survives Vite HMR module replacement. */
const catalogState = getCatalogState();

/** Filesystem-derived project catalog consumed by the React sketch runner. */
export let projectEntries = updateProjectEntries(
  projectSketchModules,
  projectReadmeModules,
);

/** Returns the latest filesystem-derived project catalog. */
export function getProjectEntries() {
  return catalogState.entries;
}

/** Subscribes to project catalog updates during Vite HMR. */
export function subscribeToProjectEntries(listener: () => void) {
  catalogState.listeners.add(listener);

  return () => {
    catalogState.listeners.delete(listener);
  };
}

if (import.meta.hot) {
  import.meta.hot.on(
    "p5:project-sketch-update",
    (update: ProjectSketchUpdate) => {
      void importChangedProjectSketch(update);
    },
  );

  import.meta.hot.accept((module) => {
    if (!module) {
      return;
    }

    projectEntries = module.getProjectEntries();
    catalogState.entries = projectEntries;
    notifyProjectEntrySubscribers();
  });
}

/** Imports one changed project sketch and notifies catalog subscribers. */
async function importChangedProjectSketch(update: ProjectSketchUpdate) {
  try {
    const sketch = (await import(
      /* @vite-ignore */ `${update.path}?t=${update.timestamp}`
    )) as SketchModule;
    projectSketchModules[toGlobModulePath(update.path)] = sketch;
    projectEntries = updateProjectEntries(
      projectSketchModules,
      projectReadmeModules,
    );
    dismissViteErrorOverlay();
    notifyProjectEntrySubscribers();
  } catch (error) {
    console.error("Unable to import updated project sketch.", error);
  }
}

/** Removes Vite's error overlay after a custom sketch import recovers. */
function dismissViteErrorOverlay() {
  document.querySelectorAll("vite-error-overlay").forEach((overlay) => {
    if ("close" in overlay && typeof overlay.close === "function") {
      overlay.close();
    } else {
      overlay.remove();
    }
  });
}

/** Notifies React subscribers that the project catalog has changed. */
function notifyProjectEntrySubscribers() {
  catalogState.listeners.forEach((listener) => listener());
}

/** Converts a browser sketch import path to the matching glob module key. */
function toGlobModulePath(path: string) {
  return `..${path}`;
}

/** Gets the shared catalog state used by every hot module generation. */
function getCatalogState(): ProjectCatalogState {
  const hotData = import.meta.hot?.data as ProjectCatalogHotData | undefined;

  if (!hotData) {
    return {
      entries: [],
      listeners: new Set(),
    };
  }

  hotData.state ??= {
    entries: [],
    listeners: new Set(),
  };

  return hotData.state;
}

/** Discovers projects and stores them in the shared catalog state. */
function updateProjectEntries(
  sketchModules: Record<string, SketchModule>,
  readmeModules: Record<string, string>,
) {
  catalogState.entries = discoverSketches(sketchModules, readmeModules);
  return catalogState.entries;
}

/**
 * Builds sketch entries from matching sketch.ts modules and optional README.md files.
 */
function discoverSketches(
  sketchModules: Record<string, SketchModule>,
  readmeModules: Record<string, string>,
): SketchEntry[] {
  const readmesByDirectory = new Map(
    Object.entries(readmeModules).map(([path, content]) => [
      getDirectoryPath(path, "README.md"),
      parseReadme(content),
    ]),
  );

  return Object.entries(sketchModules)
    .map(([modulePath, module]) => {
      const path = toRepoPath(modulePath);
      const directory = getDirectoryPath(modulePath, "sketch.ts");
      const slug = directory.split("/").at(-1) ?? directory;
      const metadata = readmesByDirectory.get(directory) ?? {};

      return {
        id: directory,
        title: metadata.title ?? titleFromSlug(slug),
        order: metadata.order,
        path,
        sketch: module,
      };
    })
    .sort(compareSketchEntries);
}

/**
 * Parses the small YAML frontmatter subset used by project READMEs.
 */
function parseReadme(content: string): ReadmeMetadata {
  if (!content.startsWith("---\n")) {
    return {};
  }

  const endIndex = content.indexOf("\n---", 4);
  if (endIndex === -1) {
    return {};
  }

  return content
    .slice(4, endIndex)
    .split("\n")
    .reduce<ReadmeMetadata>((metadata, line) => {
      const separatorIndex = line.indexOf(":");
      if (separatorIndex === -1) {
        return metadata;
      }

      const key = line.slice(0, separatorIndex).trim();
      const value = cleanYamlScalar(line.slice(separatorIndex + 1));

      if (key === "title" && value) {
        metadata.title = value;
      }
      if (key === "order") {
        const order = Number(value);
        if (Number.isFinite(order)) {
          metadata.order = order;
        }
      }

      return metadata;
    }, {});
}

/** Removes simple YAML string wrapping from a scalar value. */
function cleanYamlScalar(value: string) {
  return value.trim().replace(/^["']|["']$/g, "");
}

/** Converts a Vite module path to a repo-relative path. */
function toRepoPath(modulePath: string) {
  return modulePath.replace(/^\.\.\//, "");
}

/** Returns the repo-relative directory containing a discovered file. */
function getDirectoryPath(modulePath: string, fileName: string) {
  return toRepoPath(modulePath).replace(new RegExp(`/${fileName}$`), "");
}

/** Converts a folder slug into a readable fallback title. */
function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

/** Sorts sketches by frontmatter order first, then by filesystem path. */
function compareSketchEntries(a: SketchEntry, b: SketchEntry) {
  if (a.order !== undefined || b.order !== undefined) {
    return (
      (a.order ?? Number.MAX_SAFE_INTEGER) -
      (b.order ?? Number.MAX_SAFE_INTEGER)
    );
  }

  return a.id.localeCompare(b.id, undefined, { numeric: true });
}
