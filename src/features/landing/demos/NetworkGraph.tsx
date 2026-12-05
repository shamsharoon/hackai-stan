"use client";

import { Avatar, Stage, type Act, type Layout } from "@/components/stageshow";
import { DEMO_SIZES } from "@/features/landing/demos/sizes";

import {
  CONNECTIONS,
  type Channel,
  type Connection,
} from "../../../../prisma/seed-data/demo-connections";
import "./demo.css";
import "./network-graph.css";

// Autumn's real result drawn as a graph, ported from the team slides: where it
// looked, who it found, and where they work now and worked before. Sources it
// found nothing in for this person stay dim and say who they are for.

type Source = { name: string; channel?: Channel; note: string };

const SOURCES: Source[] = [
  { name: "Devpost", channel: "Devpost", note: "hackathon teams" },
  { name: "GitHub", channel: "GitHub", note: "shared repos" },
  { name: "LinkedIn", channel: "LinkedIn", note: "work history" },
  { name: "Stan buyers", note: "for creators" },
  { name: "Top commenters", note: "for creators" },
  { name: "YouTube", note: "for creators" },
  { name: "Podcasts", note: "for creators" },
];

const FOUND_IN: Channel[] = ["Devpost", "GitHub", "LinkedIn"];
const FOR_CREATORS =
  "For creators: Stan buyers, top commenters, YouTube, podcasts";

const SOURCE_X = 0;
const SOURCE_W = 200;
const SOURCE_TOP = 72;
const SOURCE_GAP = 50;

// Desktop has three columns joined by lines. A phone keeps the people and the
// companies as columns and lists the sources in a strip above them.
type GraphShape = {
  width: number;
  height: number;
  sourceColumn: boolean;
  headTop: number;
  peopleX: number;
  peopleWidth: number;
  companyX: number;
  rowTop: number;
  rowGap: number;
  avatar: number;
};

const WIDE_SHAPE: GraphShape = {
  width: DEMO_SIZES.network.width,
  height: DEMO_SIZES.network.height,
  sourceColumn: true,
  headTop: 18,
  peopleX: 350,
  peopleWidth: 250,
  companyX: 740,
  rowTop: 62,
  rowGap: 29,
  avatar: 22,
};

const COMPACT_SHAPE: GraphShape = {
  width: DEMO_SIZES.networkCompact.width,
  height: DEMO_SIZES.networkCompact.height,
  sourceColumn: false,
  headTop: 112,
  peopleX: 0,
  peopleWidth: 104,
  companyX: 206,
  rowTop: 142,
  rowGap: 27,
  avatar: 20,
};

// Devpost-only first, then people found in both, then GitHub-only, so the lines barely cross.
function orderPeople(): Connection[] {
  const devpostOnly: Connection[] = [];
  const both: Connection[] = [];
  const rest: Connection[] = [];
  for (const person of CONNECTIONS) {
    const devpost = person.channels.includes("Devpost");
    const github = person.channels.includes("GitHub");
    if (devpost && github) {
      both.push(person);
    } else if (devpost) {
      devpostOnly.push(person);
    } else {
      rest.push(person);
    }
  }
  return [...devpostOnly, ...both, ...rest];
}

const PEOPLE = orderPeople();

type Company = { name: string; now: number; before: number };

function addCompany(
  companies: Company[],
  name: string,
  when: "now" | "before",
) {
  let company = companies.find((item) => item.name === name);
  if (company === undefined) {
    company = { name, now: 0, before: 0 };
    companies.push(company);
  }
  company[when] += 1;
}

// Where people work now come first, then places they worked before.
function listCompanies(): Company[] {
  const companies: Company[] = [];
  for (const person of PEOPLE) {
    if (person.company !== "Not found") {
      addCompany(companies, person.company, "now");
    }
  }
  for (const person of PEOPLE) {
    for (const name of person.before) {
      addCompany(companies, name, "before");
    }
  }
  return companies;
}

const COMPANIES = listCompanies();

function sourceY(channel: Channel) {
  const index = SOURCES.findIndex((source) => source.channel === channel);
  return SOURCE_TOP + index * SOURCE_GAP;
}

function rowY(shape: GraphShape, index: number) {
  return shape.rowTop + index * shape.rowGap;
}

function companyIndex(name: string) {
  return COMPANIES.findIndex((company) => company.name === name);
}

function countFor(channel: Channel) {
  let count = 0;
  for (const person of PEOPLE) {
    if (person.channels.includes(channel)) {
      count += 1;
    }
  }
  return count;
}

type State = {
  sources: number;
  people: number;
  companies: number;
  leaving: boolean;
};

const EMPTY: State = { sources: 0, people: 0, companies: 0, leaving: false };

const DONE: State = {
  sources: SOURCES.length,
  people: PEOPLE.length,
  companies: COMPANIES.length,
  leaving: false,
};

async function script(act: Act<State>) {
  await act.wait(900);
  await act.set({ leaving: true });
  await act.wait(500);
  await act.snap(EMPTY);
  await act.wait(250);

  for (let shown = 1; shown <= SOURCES.length; shown++) {
    act.put({ sources: shown });
    await act.wait(90);
  }
  await act.wait(350);
  for (let shown = 1; shown <= PEOPLE.length; shown++) {
    act.put({ people: shown });
    await act.wait(110);
  }
  await act.wait(500);
  for (let shown = 1; shown <= COMPANIES.length; shown++) {
    act.put({ companies: shown });
    await act.wait(95);
  }
  await act.wait(2600);
}

type Point = { x: number; y: number };
type LineKind = "source" | "now" | "before";

// A soft S from one column to the next. Solid lines draw on, dashed ones fade in.
function GraphLine({
  from,
  to,
  on,
  kind,
}: {
  from: Point;
  to: Point;
  on: boolean;
  kind: LineKind;
}) {
  const middle = (from.x + to.x) / 2;
  const d = `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
  if (kind === "before") {
    return <path className="wpg-line" data-kind={kind} data-on={on} d={d} />;
  }
  return (
    <path
      className="wpg-line"
      data-kind={kind}
      data-on={on}
      d={d}
      pathLength={1}
    />
  );
}

function SourceColumn({ shown }: { shown: number }) {
  return (
    <>
      {SOURCES.map((source, index) => (
        <div
          key={source.name}
          className="wp-in wpg-source"
          data-on={shown > index}
          data-found={source.channel !== undefined}
          style={{
            left: SOURCE_X,
            top: SOURCE_TOP + index * SOURCE_GAP - 18,
            width: SOURCE_W,
          }}
        >
          <span>
            <span className="wp-name">{source.name}</span>
            <span className="wp-sub wpg-note">{source.note}</span>
          </span>
          {source.channel !== undefined ? (
            <span className="wpg-count">{countFor(source.channel)}</span>
          ) : null}
        </div>
      ))}
    </>
  );
}

// The phone's sources: the three Autumn found people in, then the rest in one line.
function SourceStrip({ shown }: { shown: number }) {
  return (
    <div className="wpg-strip">
      <div className="wpg-strip-found">
        {FOUND_IN.map((channel, index) => (
          <div
            key={channel}
            className="wp-in wpg-source"
            data-on={shown > index}
            data-found
          >
            <span className="wp-name">{channel}</span>
            <span className="wpg-count">{countFor(channel)}</span>
          </div>
        ))}
      </div>
      <p className="wp-in wp-sub" data-on={shown > FOUND_IN.length}>
        {FOR_CREATORS}
      </p>
    </div>
  );
}

function PeopleRows({ shape, shown }: { shape: GraphShape; shown: number }) {
  return (
    <>
      {PEOPLE.map((person, index) => (
        <div
          key={person.name}
          className="wp-in wpg-person"
          data-on={shown > index}
          style={{
            left: shape.peopleX,
            top: rowY(shape, index) - 12,
            width: shape.peopleWidth,
          }}
        >
          <Avatar name={person.name} size={shape.avatar} />
          <span className="wp-name">{person.name}</span>
          {shape.sourceColumn ? (
            <span className="wp-sub">{person.via}</span>
          ) : null}
        </div>
      ))}
    </>
  );
}

function CompanyRows({ shape, shown }: { shape: GraphShape; shown: number }) {
  return (
    <>
      {COMPANIES.map((company, index) => (
        <div
          key={company.name}
          className="wp-in wpg-company"
          data-on={shown > index}
          style={{ left: shape.companyX, top: rowY(shape, index) - 13 }}
        >
          <span className="wp-name" data-past={company.now === 0}>
            {company.name}
          </span>
          {company.now + company.before > 1 ? (
            <span className="wpg-times">×{company.now + company.before}</span>
          ) : null}
        </div>
      ))}
    </>
  );
}

// One SVG for every line, with no masks. Dozens of separate masked SVGs ran
// phones out of memory on the slides (the Instagram in-app browser crashed).
function Lines({ shape, state }: { shape: GraphShape; state: State }) {
  const personIn = shape.peopleX - 8;
  const personOut = shape.peopleX + shape.peopleWidth + 8;
  const companyIn = shape.companyX - 10;
  return (
    <svg
      className="wpg-lines"
      width={shape.width}
      height={shape.height}
      viewBox={`0 0 ${shape.width} ${shape.height}`}
      aria-hidden="true"
    >
      {shape.sourceColumn
        ? PEOPLE.map((person, index) =>
            person.channels.map((channel) => (
              <GraphLine
                key={`${person.name}-${channel}`}
                kind={channel === "LinkedIn" ? "before" : "source"}
                on={state.people > index}
                from={{ x: SOURCE_X + SOURCE_W + 8, y: sourceY(channel) }}
                to={{ x: personIn, y: rowY(shape, index) }}
              />
            )),
          )
        : null}
      {PEOPLE.map((person, index) => {
        if (person.company === "Not found") {
          return null;
        }
        const company = companyIndex(person.company);
        return (
          <GraphLine
            key={`${person.name}-now`}
            kind="now"
            on={state.companies > company}
            from={{ x: personOut, y: rowY(shape, index) }}
            to={{ x: companyIn, y: rowY(shape, company) }}
          />
        );
      })}
      {PEOPLE.map((person, index) =>
        person.before.map((name) => {
          const company = companyIndex(name);
          return (
            <GraphLine
              key={`${person.name}-before-${name}`}
              kind="before"
              on={state.companies > company}
              from={{ x: personOut, y: rowY(shape, index) }}
              to={{ x: companyIn, y: rowY(shape, company) }}
            />
          );
        }),
      )}
    </svg>
  );
}

export function NetworkGraph() {
  return (
    <Stage
      width={DEMO_SIZES.network.width}
      height={DEMO_SIZES.network.height}
      compact={DEMO_SIZES.networkCompact}
      initial={DONE}
      poster={DONE}
      script={script}
      play="loop"
      unframed
      className="wp-demo wp-graph"
    >
      {(state: State, _rect: unknown, layout: Layout) => {
        const shape = layout === "compact" ? COMPACT_SHAPE : WIDE_SHAPE;
        return (
          <div className="wpg-scene">
            <p className="wp-kicker wpg-head" style={{ left: SOURCE_X }}>
              Where Autumn looked
            </p>
            <p
              className="wp-kicker wpg-head"
              style={{ left: shape.peopleX, top: shape.headTop }}
            >
              People found
            </p>
            <p
              className="wp-kicker wpg-head"
              style={{ left: shape.companyX, top: shape.headTop }}
            >
              Where they work
            </p>
            <div className="wpg-body" data-leaving={state.leaving}>
              {shape.sourceColumn ? (
                <SourceColumn shown={state.sources} />
              ) : (
                <SourceStrip shown={state.sources} />
              )}
              <PeopleRows shape={shape} shown={state.people} />
              <CompanyRows shape={shape} shown={state.companies} />
              <Lines shape={shape} state={state} />
            </div>
          </div>
        );
      }}
    </Stage>
  );
}
