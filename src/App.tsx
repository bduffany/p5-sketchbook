import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getProjectEntries, subscribeToProjectEntries } from "../lib/catalog";
import type { SketchEntry } from "../lib/types";
import P5SketchCanvas from "./P5SketchCanvas";
import styles from "./App.module.css";

export default function App() {
  const nextLayerIdRef = useRef(1);
  const [layers, setLayers] = useState<AppLayers>(() => ({
    active: createAppLayer(0, getProjectEntries()),
  }));
  const pendingLayer = layers.pending;

  const requestLayer = useCallback(
    (entries: SketchEntry[], selectedId?: string) => {
      setLayers((current) => {
        const currentSelectedId =
          selectedId ??
          current.pending?.selectedId ??
          current.active.selectedId;
        const pending = createAppLayer(
          nextLayerIdRef.current,
          entries,
          currentSelectedId,
        );
        nextLayerIdRef.current += 1;

        return {
          active: current.active,
          pending,
        };
      });
    },
    [],
  );

  const completeLayer = useCallback((layerId: number) => {
    setLayers((current) => {
      if (current.pending?.id !== layerId) {
        return current;
      }

      return {
        active: current.pending,
      };
    });
  }, []);

  const selectProject = useCallback(
    (entryId: string) => {
      requestLayer(getProjectEntries(), entryId);
    },
    [requestLayer],
  );

  useEffect(() => {
    return subscribeToProjectEntries(() => {
      requestLayer(getProjectEntries());
    });
  }, [requestLayer]);

  return (
    <div className={styles.appViewport}>
      <AppLayer
        isActive
        key={layers.active.id}
        layer={layers.active}
        onReady={() => {}}
        onSelectProject={selectProject}
      />

      {pendingLayer ? (
        <AppLayer
          key={pendingLayer.id}
          isActive={false}
          layer={pendingLayer}
          onReady={() => completeLayer(pendingLayer.id)}
          onSelectProject={selectProject}
        />
      ) : null}
    </div>
  );
}

type AppLayers = {
  active: AppLayerModel;
  pending?: AppLayerModel;
};

type AppLayerModel = {
  id: number;
  entries: SketchEntry[];
  selectedId: string;
};

type AppLayerProps = {
  isActive: boolean;
  layer: AppLayerModel;
  onReady: () => void;
  onSelectProject: (entryId: string) => void;
};

function AppLayer({
  isActive,
  layer,
  onReady,
  onSelectProject,
}: AppLayerProps) {
  const selected = useMemo(() => {
    return (
      layer.entries.find((entry) => entry.id === layer.selectedId) ??
      layer.entries[0]
    );
  }, [layer.entries, layer.selectedId]);

  useEffect(() => {
    if (!selected) {
      onReady();
    }
  }, [onReady, selected]);

  return (
    <main
      aria-hidden={!isActive}
      className={styles.appLayer}
      data-active={isActive}
    >
      <div className={styles.appShell}>
        <nav className={styles.menubar} aria-label="Application menu">
          <FileMenu
            entries={layer.entries}
            onChange={onSelectProject}
            value={layer.selectedId}
          />
        </nav>

        {selected ? (
          <P5SketchCanvas entry={selected} onReady={onReady} />
        ) : (
          <div className={styles.emptyState}>No sketches found.</div>
        )}
      </div>
    </main>
  );
}

function createAppLayer(
  id: number,
  entries: SketchEntry[],
  selectedId?: string,
): AppLayerModel {
  return {
    id,
    entries,
    selectedId: getSelectedEntryId(entries, selectedId),
  };
}

function getSelectedEntryId(entries: SketchEntry[], selectedId?: string) {
  return entries.some((entry) => entry.id === selectedId)
    ? selectedId!
    : (entries[0]?.id ?? "");
}

type FileMenuProps = {
  entries: SketchEntry[];
  onChange: (entryId: string) => void;
  value: string;
};

function FileMenu({ entries, onChange, value }: FileMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function selectProject(entryId: string) {
    onChange(entryId);
    setOpen(false);
  }

  return (
    <div className={styles.menuRoot} ref={menuRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className={styles.menuButton}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        File
      </button>

      {open ? (
        <div className={styles.menuPanel} role="menu">
          {entries.length === 0 ? (
            <div className={styles.menuEmpty}>No projects</div>
          ) : (
            entries.map((entry) => (
              <button
                className={styles.menuItem}
                data-active={entry.id === value}
                key={entry.id}
                onClick={() => selectProject(entry.id)}
                role="menuitem"
                type="button"
              >
                {entry.title}
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
