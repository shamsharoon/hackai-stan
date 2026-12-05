"use client";

import {
  Avatar,
  Bar,
  Connector,
  Count,
  Stage,
  type Act,
  type Layout,
} from "@/components/stageshow";
import { DEMO_SIZES } from "@/features/landing/demos/sizes";

import "./demo.css";
import "./pipeline-demo.css";

// How it works as four stations lighting up in order, ported from the team
// slides: the sources, Autumn reading them, the creator's network, and the warm
// path with its ask. It rests on the finished picture, clears, and builds again.

const STATIONS = [
  { kicker: "01", title: "Read the sources" },
  { kicker: "02", title: "Autumn researches" },
  { kicker: "03", title: "Map the network" },
  { kicker: "04", title: "Find the path" },
];

// Desktop is one row of four. A phone gets two rows of two.
type Grid = {
  columns: number;
  stationWidth: number;
  stationHeight: number;
  gapX: number;
  gapY: number;
  // The lines of the ask being drafted in the last station, as bar widths.
  draftBars: number[];
};

const WIDE_GRID: Grid = {
  columns: 4,
  stationWidth: 196,
  stationHeight: 240,
  gapX: 58,
  gapY: 0,
  draftBars: [132, 112, 84],
};

const COMPACT_GRID: Grid = {
  columns: 2,
  stationWidth: 168,
  stationHeight: 236,
  gapX: 20,
  gapY: 20,
  draftBars: [104, 88, 62],
};

// Stations sit one pixel in, so the stage does not clip their hairline.
const EDGE = 1;

function stationBox(grid: Grid, index: number) {
  const column = index % grid.columns;
  const row = Math.floor(index / grid.columns);
  return {
    left: EDGE + column * (grid.stationWidth + grid.gapX),
    top: EDGE + row * (grid.stationHeight + grid.gapY),
    width: grid.stationWidth,
    height: grid.stationHeight,
  };
}

// An arrow runs from a station to the next one on the same row.
function hasArrowToNext(grid: Grid, index: number) {
  const isLast = index === STATIONS.length - 1;
  const endsRow = index % grid.columns === grid.columns - 1;
  return !isLast && !endsRow;
}

const SOURCES = [
  "Stan buyers",
  "Top commenters",
  "LinkedIn",
  "YouTube",
  "Podcasts",
];

const FACES = ["Vincent W.", "Jonathan M.", "Julian C.", "Kaibo H."];
const PEOPLE_FOUND = 15;

// Small dots around "You" in station 3, in the station's own coordinates.
const DOTS = [
  { x: 150, y: 40 },
  { x: 165, y: 92 },
  { x: 150, y: 146 },
  { x: 108, y: 176 },
  { x: 62, y: 172 },
  { x: 112, y: 20 },
];

type State = {
  station: number;
  sources: number;
  found: number;
  dots: number;
  path: boolean;
  leaving: boolean;
};

const EMPTY: State = {
  station: 0,
  sources: 0,
  found: 0,
  dots: 0,
  path: false,
  leaving: false,
};

const DONE: State = {
  station: STATIONS.length,
  sources: SOURCES.length,
  found: PEOPLE_FOUND,
  dots: DOTS.length,
  path: true,
  leaving: false,
};

async function script(act: Act<State>) {
  await act.wait(900);
  // What the last run built leaves in one fade. The four stations stay.
  await act.set({ leaving: true });
  await act.wait(450);
  // Emptied while hidden, then the empty stations fade back in.
  await act.snap({ ...EMPTY, leaving: true });
  await act.set({ leaving: false });
  await act.wait(350);

  await act.set({ station: 1 });
  for (let shown = 1; shown <= SOURCES.length; shown++) {
    act.put({ sources: shown });
    await act.wait(130);
  }
  await act.wait(350);
  await act.set({ station: 2 });
  await act.wait(400);
  await act.set({ found: PEOPLE_FOUND });
  await act.wait(1000);
  await act.set({ station: 3 });
  for (let shown = 1; shown <= DOTS.length; shown++) {
    act.put({ dots: shown });
    await act.wait(110);
  }
  await act.wait(400);
  await act.set({ station: 4 });
  await act.wait(350);
  await act.set({ path: true });
  await act.wait(2000);
}

function Sources({ shown }: { shown: number }) {
  return (
    <ul className="wpp-sources">
      {SOURCES.map((source, index) => (
        <li key={source} className="wp-in" data-on={shown > index}>
          {source}
        </li>
      ))}
    </ul>
  );
}

function Research({ found }: { found: number }) {
  return (
    <div className="wpp-research">
      <p className="wpp-big">
        <Count value={found} />
      </p>
      <p className="wp-sub">people found, each with a source</p>
      <div className="wpp-faces">
        {FACES.map((name) => (
          <Avatar key={name} name={name} size={22} />
        ))}
        <span className="wp-sub">+{PEOPLE_FOUND - FACES.length}</span>
      </div>
    </div>
  );
}

function Network({ dots }: { dots: number }) {
  return (
    <div className="wpp-network">
      <svg width={176} height={196} aria-hidden="true">
        {DOTS.map((dot, index) => (
          <line
            key={index}
            className="wp-edge wp-in"
            data-on={dots > index}
            x1={40}
            y1={100}
            x2={dot.x}
            y2={dot.y}
          />
        ))}
      </svg>
      <span className="wpp-you" style={{ left: 26, top: 86 }}>
        You
      </span>
      {DOTS.map((dot, index) => (
        <span
          key={index}
          className="wp-in wpp-dot"
          data-on={dots > index}
          style={{ left: dot.x - 7, top: dot.y - 7 }}
        />
      ))}
    </div>
  );
}

function Path({ shown, draftBars }: { shown: boolean; draftBars: number[] }) {
  return (
    <div className="wp-in wpp-path" data-on={shown}>
      <p className="wpp-chain">
        <span className="wpp-chip">Jonathan</span>
        <span className="wpp-arrow">→</span>
        <span className="wpp-chip wpp-chip-target">Notion</span>
      </p>
      <div className="wpp-draft">
        {draftBars.map((width) => (
          <Bar key={width} w={width} h={6} tone={3} />
        ))}
      </div>
      <p className="wp-sub">Ask drafted, with the source</p>
    </div>
  );
}

function StationBody({
  index,
  state,
  grid,
}: {
  index: number;
  state: State;
  grid: Grid;
}) {
  if (index === 0) {
    return <Sources shown={state.sources} />;
  }
  if (index === 1) {
    return <Research found={state.found} />;
  }
  if (index === 2) {
    return <Network dots={state.dots} />;
  }
  return <Path shown={state.path} draftBars={grid.draftBars} />;
}

function Arrow({
  grid,
  index,
  show,
}: {
  grid: Grid;
  index: number;
  show: boolean;
}) {
  const from = stationBox(grid, index);
  const to = stationBox(grid, index + 1);
  const y = from.top + from.height / 2;
  // A short gap leaves less room around the arrow.
  const inset = grid.gapX > 40 ? 10 : 3;
  return (
    <Connector
      route="straight"
      arrow
      show={show}
      from={{ x: from.left + from.width + inset, y }}
      to={{ x: to.left - inset, y }}
    />
  );
}

export function PipelineDemo() {
  return (
    <Stage
      width={DEMO_SIZES.pipeline.width}
      height={DEMO_SIZES.pipeline.height}
      compact={DEMO_SIZES.pipelineCompact}
      initial={DONE}
      poster={DONE}
      script={script}
      play="loop"
      unframed
      className="wp-demo wp-pipe"
    >
      {(state: State, _rect: unknown, layout: Layout) => {
        const grid = layout === "compact" ? COMPACT_GRID : WIDE_GRID;
        return (
          <div className="wpp-scene">
            {STATIONS.map((station, index) => (
              <div
                key={station.kicker}
                className="wpp-station"
                data-active={state.station > index && !state.leaving}
                style={stationBox(grid, index)}
              >
                <p className="wpp-title">
                  <span className="wp-kicker">{station.kicker}</span>
                  <span className="wp-name">{station.title}</span>
                </p>
                <div className="wpp-body" data-leaving={state.leaving}>
                  <StationBody index={index} state={state} grid={grid} />
                </div>
              </div>
            ))}
            {STATIONS.map((station, index) =>
              hasArrowToNext(grid, index) ? (
                <Arrow
                  key={station.kicker}
                  grid={grid}
                  index={index}
                  show={state.station > index + 1 && !state.leaving}
                />
              ) : null,
            )}
          </div>
        );
      }}
    </Stage>
  );
}
