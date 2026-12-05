"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { GoalName } from "@/features/landing/demos/GoalDemo";
import { MapDemo } from "@/features/landing/demos/MapDemo";
import { DEMO_SIZES, type DemoSize } from "@/features/landing/demos/sizes";

// The hero demo ships with the page. The demos further down load their code
// only when the visitor scrolls near them. Either way the page holds a box of
// the demo's size first, so nothing below it moves when the demo arrives.

type Box = { wide: DemoSize; compact?: DemoSize };

const MAP_BOX: Box = {
  wide: DEMO_SIZES.map,
  compact: DEMO_SIZES.mapCompact,
};
const PIPELINE_BOX: Box = {
  wide: DEMO_SIZES.pipeline,
  compact: DEMO_SIZES.pipelineCompact,
};
const NETWORK_BOX: Box = {
  wide: DEMO_SIZES.network,
  compact: DEMO_SIZES.networkCompact,
};
const GOAL_BOX: Box = { wide: DEMO_SIZES.goal };

function ratioOf(size: DemoSize) {
  return `${size.width} / ${size.height}`;
}

// A demo with a phone design is that design's height on a phone. The breakpoint
// is the width where the demos switch designs (see sizes.ts).
function ReservedBox({ box }: { box: Box }) {
  if (box.compact === undefined) {
    return (
      <div aria-hidden="true" style={{ aspectRatio: ratioOf(box.wide) }} />
    );
  }
  return (
    <>
      <div
        aria-hidden="true"
        className="min-[560px]:hidden"
        style={{ height: box.compact.height }}
      />
      <div
        aria-hidden="true"
        className="hidden min-[560px]:block"
        style={{ aspectRatio: ratioOf(box.wide) }}
      />
    </>
  );
}

const PipelineDemo = dynamic(
  async () =>
    (await import("@/features/landing/demos/PipelineDemo")).PipelineDemo,
  { ssr: false, loading: () => <ReservedBox box={PIPELINE_BOX} /> },
);

const GoalDemo = dynamic(
  async () => (await import("@/features/landing/demos/GoalDemo")).GoalDemo,
  { ssr: false, loading: () => <ReservedBox box={GOAL_BOX} /> },
);

const NetworkGraph = dynamic(
  async () =>
    (await import("@/features/landing/demos/NetworkGraph")).NetworkGraph,
  { ssr: false, loading: () => <ReservedBox box={NETWORK_BOX} /> },
);

type LazyDemoName = "pipeline" | "network" | GoalName;

function boxOf(name: LazyDemoName): Box {
  if (name === "pipeline") {
    return PIPELINE_BOX;
  }
  if (name === "network") {
    return NETWORK_BOX;
  }
  return GOAL_BOX;
}

function LoadedDemo({ name }: { name: LazyDemoName }) {
  if (name === "pipeline") {
    return <PipelineDemo />;
  }
  if (name === "network") {
    return <NetworkGraph />;
  }
  return <GoalDemo goal={name} />;
}

// Starts loading a demo this far before it scrolls into view.
const LOAD_AHEAD = "600px 0px";

export function LazyDemo(props: { name: LazyDemoName; label: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  const box = boxOf(props.name);

  useEffect(() => {
    const element = boxRef.current;
    if (element === null) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsNear(true);
            observer.disconnect();
          }
        }
      },
      { rootMargin: LOAD_AHEAD },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={boxRef}
      role="img"
      aria-label={props.label}
      style={{ maxWidth: box.wide.width }}
    >
      {isNear ? <LoadedDemo name={props.name} /> : <ReservedBox box={box} />}
    </div>
  );
}

function subscribeToNothing() {
  return () => {};
}

// A demo fits itself to its box, which only the browser can measure. So the
// server sends the reserved box and the demo is drawn once the page is live.
export function HeroDemo(props: { label: string }) {
  const isInBrowser = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  return (
    <div role="img" aria-label={props.label}>
      {isInBrowser ? <MapDemo /> : <ReservedBox box={MAP_BOX} />}
    </div>
  );
}
