import { useEffect, useRef } from "react";

import { prepareSketch, type MountedSketch } from "../lib/p5Host";
import type { SketchEntry } from "../lib/types";
import styles from "./App.module.css";

type Props = {
  entry: SketchEntry;
  onReady?: () => void;
};

export default function P5SketchCanvas({ entry, onReady }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef<MountedSketch | undefined>(undefined);
  const onReadyRef = useRef(onReady);
  const swapIdRef = useRef(0);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    return () => {
      mountedRef.current?.destroy();
      mountedRef.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const swapId = swapIdRef.current + 1;
    swapIdRef.current = swapId;

    void prepareSketch(hostRef.current, entry.sketch).then(
      (next) => {
        if (swapIdRef.current === swapId) {
          const previous = mountedRef.current;
          next.show();
          mountedRef.current = next;
          previous?.destroy();
          onReadyRef.current?.();
        } else {
          next.destroy();
        }
      },
      (error: unknown) => {
        console.error("Unable to prepare sketch.", error);
      },
    );
  }, [entry]);

  return (
    <section
      className={styles.stage}
      aria-label={`Live sketch: ${entry.title}`}
    >
      <div className={styles.canvasHost} ref={hostRef} />
    </section>
  );
}
