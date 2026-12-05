"use client";

import { Fragment } from "react";

import {
  Avatar,
  Badge,
  Button,
  Connector,
  Field,
  Row,
  Stage,
  Window,
  type Act,
  type Layout,
  type Rect,
} from "@/components/stageshow";
import { DEMO_SIZES } from "@/features/landing/demos/sizes";

import { CONNECTIONS } from "../../../../prisma/seed-data/demo-connections";
import "./demo.css";
import "./map-demo.css";

type Search = {
  company: string;
  typed?: string;
  people: string[];
  why: string[];
  source: string;
  ask: string;
  hop?: { name: string; why: string };
  high?: boolean;
};

const NOTION: Search = {
  company: "Notion",
  people: ["Jonathan M."],
  why: ["CutOS teammate · HackHive 2026"],
  source: "devpost.com/software/cutos",
  ask: "Hey Jonathan! Could you intro me to someone on Notion's partnerships team?",
  high: true,
};

const RBC: Search = {
  company: "RBC",
  typed: "Who can connect me with RBC?",
  people: ["Kaibo H.", "Julian C."],
  why: ["Worked at RBC · Hum AI teammate", "Worked at RBC Wealth · CutOS"],
  source: "linkedin.com, past roles",
  ask: "Hey Kaibo! Could you intro me to someone you know at RBC?",
};

const FIGMA: Search = {
  company: "Figma",
  people: ["Kaibo H."],
  why: ["Hum AI teammate · ListenHacks"],
  source: "devpost.com/software/hum-ai",
  ask: "Hey Kaibo! Could you connect me with Lee? I'd love 15 minutes about Figma.",
  hop: { name: "Lee R.", why: "Ex-Vercel, now at Figma" },
};

const SEARCHES = [NOTION, RBC, FIGMA];

function typedFor(search: Search) {
  return search.typed ?? search.company;
}

type MapShape = {
  width: number;
  height: number;
  you: { x: number; y: number; size: number };
  arc: { reach: number; rise: number };
  avatar: number;
  targetX: number;
  targetHighY: number;
  labelEveryone: boolean;
  hop: { x: number; y: number; labelled: boolean };
  hopTarget: { x: number; y: number };
  hopExit: "side" | "below";
};

const WIDE_MAP: MapShape = {
  width: 560,
  height: 420,
  you: { x: 70, y: 190, size: 44 },
  arc: { reach: 210, rise: 168 },
  avatar: 22,
  targetX: 470,
  targetHighY: 130,
  labelEveryone: true,
  hop: { x: 400, y: 250, labelled: true },
  hopTarget: { x: 470, y: 190 },
  hopExit: "side",
};

const COMPACT_MAP: MapShape = {
  width: 314,
  height: 226,
  you: { x: 22, y: 113, size: 36 },
  arc: { reach: 96, rise: 94 },
  avatar: 14,
  targetX: 240,
  targetHighY: 70,
  labelEveryone: false,
  hop: { x: 252, y: 104, labelled: false },
  hopTarget: { x: 224, y: 180 },
  hopExit: "below",
};

type Placed = { name: string; x: number; y: number };

function placePeople(shape: MapShape): Placed[] {
  const placed: Placed[] = [];
  const count = CONNECTIONS.length;
  let index = 0;
  for (const person of CONNECTIONS) {
    const angle = -1.1 + (2.2 * index) / (count - 1);
    placed.push({
      name: person.name,
      x: shape.you.x + shape.you.size - 4 + shape.arc.reach * Math.cos(angle),
      y: shape.you.y + shape.arc.rise * Math.sin(angle),
    });
    index += 1;
  }
  return placed;
}

const LISTED_PEOPLE = CONNECTIONS.slice(0, 7);

const WIDE_PEOPLE = placePeople(WIDE_MAP);
const COMPACT_PEOPLE = placePeople(COMPACT_MAP);

function targetSpot(shape: MapShape, search: Search) {
  if (search.hop !== undefined) {
    return shape.hopTarget;
  }
  if (search.high === true) {
    return { x: shape.targetX, y: shape.targetHighY };
  }
  return { x: shape.targetX, y: shape.you.y };
}

function slug(name: string) {
  return name.toLowerCase().replace(/[^a-z]/g, "");
}

type State = {
  search: number;
  typed: string;
  searched: boolean;
  card: boolean;
  ask: boolean;
};

const INITIAL: State = {
  search: 0,
  typed: "",
  searched: false,
  card: false,
  ask: false,
};

const POSTER: State = {
  search: 0,
  typed: typedFor(NOTION),
  searched: true,
  card: true,
  ask: true,
};

async function runSearch(act: Act<State>, index: number, search: Search) {
  await act.wait(700);
  await act.type("typed", typedFor(search), {
    interval: search.typed === undefined ? 60 : 32,
  });
  await act.wait(250);
  await act.set({ searched: true });
  await act.wait(260);
  await act.set({ card: true });
  await act.wait(800);
  await act.set({ ask: true });
  await act.wait(3000);
  await act.set({ ask: false });
  await act.wait(80);
  await act.set({ card: false, typed: "", searched: false });
  await act.wait(520);
  await act.snap({ search: (index + 1) % SEARCHES.length });
}

async function script(act: Act<State>) {
  let index = 0;
  for (const search of SEARCHES) {
    await runSearch(act, index, search);
    index += 1;
  }
}

function rightEdge(rect: Rect) {
  return { x: rect.x + rect.width, y: rect.y + rect.height / 2 };
}

function leftEdge(rect: Rect) {
  return { x: rect.x, y: rect.y + rect.height / 2 };
}

function topEdge(rect: Rect) {
  return { x: rect.x + rect.width / 2, y: rect.y };
}

function bottomEdge(rect: Rect) {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height };
}

function SearchField({ state }: { state: State }) {
  return (
    <Field
      value={state.typed}
      placeholder="Who do you want to reach?"
      focused={!state.searched}
    />
  );
}

function NetworkList({ shown }: { shown: boolean }) {
  return (
    <div className="wp-in wpm-idle" data-on={shown}>
      <p className="wp-kicker">Your network</p>
      <p className="wpm-stat">
        <span>15</span> people you built with
      </p>
      <p className="wpm-stat">
        <span>18</span> companies they work or worked at
      </p>
      <p className="wpm-stat">
        <span>2</span> sources, each linked
      </p>
      <div className="wpm-people">
        {LISTED_PEOPLE.map((person) => (
          <Row
            key={person.name}
            pad={6}
            lead={<Avatar name={person.name} size={22} />}
            title={person.name}
            meta={person.company}
          />
        ))}
      </div>
    </div>
  );
}

function ResultCard({ search, shown }: { search: Search; shown: boolean }) {
  return (
    <div className="wp-in wpm-card" data-on={shown}>
      <p className="wp-kicker">
        {search.hop
          ? `2 hops to ${search.company} · example`
          : `Best path to ${search.company}`}
      </p>
      {search.people.map((name, index) => (
        <div key={name} className="wpm-row">
          <Avatar
            name={name}
            size={26}
            tone={index === 0 ? "accent" : "person"}
          />
          <div>
            <p className="wp-name">{name}</p>
            <p className="wp-sub">{search.why[index]}</p>
          </div>
          <Badge tone={index === 0 ? "accent" : "neutral"}>
            {index === 0 ? "Best" : "Also"}
          </Badge>
        </div>
      ))}
      {search.hop ? (
        <div className="wpm-row">
          <span className="wpm-hop-avatar">
            <Avatar name={search.hop.name} size={26} />
          </span>
          <div>
            <p className="wp-name">{search.hop.name}</p>
            <p className="wp-sub">{search.hop.why}</p>
          </div>
          <Badge tone="neutral">2nd hop</Badge>
        </div>
      ) : null}
      <p className="wp-sub wpm-source">Source: {search.source}</p>
    </div>
  );
}

function DraftAsk({ search, shown }: { search: Search; shown: boolean }) {
  return (
    <div className="wp-in wpm-ask" data-on={shown}>
      <p className="wp-kicker">Draft ask</p>
      <p className="wpm-ask-text">{search.ask}</p>
      <div>
        <Button size="small" variant="primary">
          Copy ask
        </Button>
      </div>
    </div>
  );
}

function Results({ state, search }: { state: State; search: Search }) {
  return (
    <div className="wpm-slot">
      <NetworkList shown={!state.searched} />
      <div className="wpm-result">
        <ResultCard search={search} shown={state.card} />
        <DraftAsk search={search} shown={state.ask} />
      </div>
    </div>
  );
}

function Graph({
  state,
  search,
  shape,
  people,
}: {
  state: State;
  search: Search;
  shape: MapShape;
  people: Placed[];
}) {
  const half = shape.avatar / 2;
  return (
    <div
      className="wpm-graph"
      style={{ width: shape.width, height: shape.height }}
    >
      <svg
        className="wpm-edges"
        width={shape.width}
        height={shape.height}
        aria-hidden="true"
      >
        {people.map((person) => (
          <line
            key={person.name}
            className="wp-edge wp-dim"
            data-dim={state.searched && !search.people.includes(person.name)}
            x1={shape.you.x}
            y1={shape.you.y}
            x2={person.x}
            y2={person.y}
          />
        ))}
      </svg>
      <div
        className="wpm-you"
        data-target="you"
        style={{
          left: shape.you.x - shape.you.size / 2,
          top: shape.you.y - shape.you.size / 2,
          width: shape.you.size,
          height: shape.you.size,
        }}
      >
        You
      </div>
      {people.map((person) => {
        const onPath = search.people.includes(person.name);
        const lit = state.searched && onPath;
        return (
          <div
            key={person.name}
            className="wpm-node wp-dim"
            data-dim={state.searched && !onPath}
            data-path={lit}
            data-target={`n-${slug(person.name)}`}
            style={{ left: person.x - half, top: person.y - half }}
          >
            <Avatar
              name={person.name}
              size={shape.avatar}
              tone={lit ? "accent" : "person"}
              data-target={`p-${slug(person.name)}`}
            />
            {shape.labelEveryone ? (
              <span className="wpm-label">{person.name}</span>
            ) : (
              <span className="wp-in wpm-label" data-on={lit}>
                {person.name}
              </span>
            )}
          </div>
        );
      })}
      {SEARCHES.map((item, index) =>
        item.hop ? (
          <div
            key={item.hop.name}
            className="wp-in wpm-hop"
            data-on={state.searched && state.search === index}
            data-target="hop"
            style={{ left: shape.hop.x - 13, top: shape.hop.y - 13 }}
          >
            <span className="wpm-hop-avatar">
              <Avatar name={item.hop.name} size={26} />
            </span>
            {shape.hop.labelled ? (
              <span className="wpm-label">{item.hop.name}</span>
            ) : null}
          </div>
        ) : null,
      )}
      {SEARCHES.map((item, index) => (
        <div
          key={item.company}
          className="wp-in wpm-target"
          data-on={state.searched && state.search === index}
          data-target={`t-${slug(item.company)}`}
          style={{
            left: targetSpot(shape, item).x,
            top: targetSpot(shape, item).y - 16,
          }}
        >
          {item.company}
        </div>
      ))}
    </div>
  );
}

function HopLegs({
  person,
  target,
  exit,
  show,
  rect,
}: {
  person: string;
  target: string;
  exit: MapShape["hopExit"];
  show: boolean;
  rect: (name: string) => Rect;
}) {
  const hop = rect("hop");
  const toHop = (
    <Connector
      route={exit === "side" ? "curve" : "straight"}
      dashed
      dots="none"
      show={show}
      from={rightEdge(rect(person))}
      to={leftEdge(hop)}
    />
  );
  if (exit === "below") {
    return (
      <>
        {toHop}
        <Connector
          route="straight"
          dashed
          show={show}
          from={bottomEdge(hop)}
          to={topEdge(rect(target))}
        />
      </>
    );
  }
  return (
    <>
      {toHop}
      <Connector
        route="curve"
        dashed
        show={show}
        from={rightEdge(hop)}
        to={leftEdge(rect(target))}
      />
    </>
  );
}

function PathLines({
  search,
  shape,
  show,
  rect,
}: {
  search: Search;
  shape: MapShape;
  show: boolean;
  rect: (name: string) => Rect;
}) {
  const target = `t-${slug(search.company)}`;
  return (
    <>
      {search.people.map((name) => (
        <Fragment key={name}>
          <Connector
            route="straight"
            dots="none"
            show={show}
            from={rightEdge(rect("you"))}
            to={leftEdge(rect(`p-${slug(name)}`))}
          />
          {search.hop ? (
            <HopLegs
              person={`n-${slug(name)}`}
              target={target}
              exit={shape.hopExit}
              show={show}
              rect={rect}
            />
          ) : (
            <Connector
              route="curve"
              show={show}
              from={rightEdge(rect(`n-${slug(name)}`))}
              to={leftEdge(rect(target))}
            />
          )}
        </Fragment>
      ))}
    </>
  );
}

function WideWindow({ state, search }: { state: State; search: Search }) {
  return (
    <Window
      className="wpm-win"
      title="Warm Path"
      sidebarWidth={300}
      sidebar={
        <div className="wpm-side">
          <SearchField state={state} />
          <Results state={state} search={search} />
        </div>
      }
    >
      <Graph
        state={state}
        search={search}
        shape={WIDE_MAP}
        people={WIDE_PEOPLE}
      />
    </Window>
  );
}

function CompactWindow({ state, search }: { state: State; search: Search }) {
  return (
    <Window className="wpm-win" title="Warm Path">
      <div className="wpm-column">
        <SearchField state={state} />
        <Graph
          state={state}
          search={search}
          shape={COMPACT_MAP}
          people={COMPACT_PEOPLE}
        />
        <Results state={state} search={search} />
      </div>
    </Window>
  );
}

export function MapDemo() {
  return (
    <Stage
      width={DEMO_SIZES.map.width}
      height={DEMO_SIZES.map.height}
      compact={DEMO_SIZES.mapCompact}
      initial={INITIAL}
      poster={POSTER}
      script={script}
      play="loop"
      className="wp-demo wp-map"
    >
      {(state: State, rect: (name: string) => Rect, layout: Layout) => {
        const search = SEARCHES[state.search] ?? NOTION;
        const shape = layout === "compact" ? COMPACT_MAP : WIDE_MAP;
        return (
          <>
            {layout === "compact" ? (
              <CompactWindow state={state} search={search} />
            ) : (
              <WideWindow state={state} search={search} />
            )}
            {SEARCHES.map((item, index) => (
              <PathLines
                key={item.company}
                search={item}
                shape={shape}
                show={state.searched && state.search === index}
                rect={rect}
              />
            ))}
          </>
        );
      }}
    </Stage>
  );
}
