"use client";

import {
  Heart,
  MessageCircle,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { SectionLabel } from "@/components/section-label";
import { Button } from "@/components/ui/button";
import {
  layoutNetworkMap,
  type EntityEdge,
  type EntityNode,
  type HopLink,
  type PathRank,
  type PersonNode,
  type SourceEdge,
  type SourceNode,
  type Tie,
} from "@/features/map-view/layout";
import type { NetworkMapProps } from "@/features/map-view/types";
import type { AffiliationKind } from "@/features/maps/types";
import { cn } from "@/lib/utils";

import "./network-map.css";

// Draws what layout.ts worked out: three columns of rows, and the lines between
// them in the two gutters. How each state looks is in network-map.css.

const PERSON_ROW_HEIGHT = 28;
const SOURCE_ROW_HEIGHT = 28;
const ENTITY_ROW_HEIGHT = 24;
// How far a second-hop person sits in from the person they come through.
const HOP_INDENT = 22;
// The middle of a first-hop avatar, from the left of the people column.
const AVATAR_CENTRE_X = 16;

const LABEL_CLASS =
  "font-mono text-[10px] tracking-[0.18em] text-foreground/40 uppercase";

const TIE_MARKS: Record<Tie, { label: string; Icon: LucideIcon }> = {
  bought: { label: "Bought", Icon: ShoppingBag },
  commented: { label: "Commented", Icon: MessageCircle },
  liked: { label: "Liked", Icon: Heart },
};

const LINE_CLASS: Record<AffiliationKind, string> = {
  NOW: "nm-line-now",
  BEFORE: "nm-line-before",
  COLLAB: "nm-line-collab",
};

const LEGEND: { kind: AffiliationKind; label: string }[] = [
  { kind: "NOW", label: "now" },
  { kind: "BEFORE", label: "before" },
  { kind: "COLLAB", label: "collab" },
];

// The node under the pointer or holding keyboard focus. Its lines stand out.
type Hot =
  | { kind: "source"; label: string }
  | { kind: "person"; id: string }
  | { kind: "entity"; key: string };

function isSourceEdgeHot(hot: Hot | null, edge: SourceEdge): boolean {
  if (hot === null) {
    return false;
  }
  if (hot.kind === "source") {
    return hot.label === edge.sourceLabel;
  }
  if (hot.kind === "person") {
    return hot.id === edge.personId;
  }
  return false;
}

function isEntityEdgeHot(hot: Hot | null, edge: EntityEdge): boolean {
  if (hot === null) {
    return false;
  }
  if (hot.kind === "entity") {
    return hot.key === edge.entityKey;
  }
  if (hot.kind === "person") {
    return hot.id === edge.personId;
  }
  return false;
}

function isHopLinkHot(hot: Hot | null, link: HopLink): boolean {
  if (hot?.kind !== "person") {
    return false;
  }
  return hot.id === link.personId || hot.id === link.viaPersonId;
}

// The data attributes every node and line on a path shares.
function litAttributes(rank: PathRank) {
  return {
    "data-lit": String(rank !== null),
    "data-rank": rank ?? undefined,
  };
}

function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((word) => word !== "");
  let initials = "";
  for (const word of words.slice(0, 2)) {
    initials += word.charAt(0).toUpperCase();
  }
  return initials;
}

// A soft S from one column to the next. The gutter is 100 units wide.
function curveAcross(fromY: number, toY: number): string {
  return `M0 ${String(fromY)}C50 ${String(fromY)} 50 ${String(toY)} 100 ${String(toY)}`;
}

// Down from the contact's avatar, then across to the second-hop person.
function elbowDown(link: HopLink): string {
  const startY = link.fromY + PERSON_ROW_HEIGHT / 2 - 2;
  const endX = AVATAR_CENTRE_X + HOP_INDENT - 12;
  return `M${String(AVATAR_CENTRE_X)} ${String(startY)}V${String(link.toY - 6)}Q${String(AVATAR_CENTRE_X)} ${String(link.toY)} ${String(AVATAR_CENTRE_X + 6)} ${String(link.toY)}H${String(endX)}`;
}

function Gutter(props: { height: number; children: React.ReactNode }) {
  return (
    <div className="px-2">
      <svg
        className="nm-gutter"
        width="100%"
        height={props.height}
        viewBox={`0 0 100 ${String(props.height)}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {props.children}
      </svg>
    </div>
  );
}

function Legend() {
  return (
    <ul className="flex items-center justify-center gap-3">
      {LEGEND.map((item) => (
        <li
          key={item.kind}
          className={cn(
            LABEL_CLASS,
            "flex items-center gap-1.5 tracking-[0.14em]",
          )}
        >
          <svg width="18" height="6" aria-hidden="true">
            <path
              className={cn("nm-edge", LINE_CLASS[item.kind])}
              data-hot="true"
              d="M1 3H17"
            />
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function SourceRow(props: {
  node: SourceNode;
  onHot: (hot: Hot | null) => void;
}) {
  const { node, onHot } = props;
  return (
    <li
      data-testid="map-node-source"
      data-kind="source"
      data-source-label={node.label}
      data-lit="false"
      className="nm-node hover:bg-muted absolute inset-x-0 flex cursor-default items-center justify-between gap-2 rounded-md px-1.5"
      style={{
        top: node.y - SOURCE_ROW_HEIGHT / 2,
        height: SOURCE_ROW_HEIGHT,
      }}
      title={node.label}
      onPointerEnter={() => {
        onHot({ kind: "source", label: node.label });
      }}
      onPointerLeave={() => {
        onHot(null);
      }}
    >
      <span className="truncate text-[13px] font-medium">{node.label}</span>
      <span className="tabular text-muted-foreground text-[12px]">
        {node.count}
      </span>
    </li>
  );
}

function PersonRow(props: {
  node: PersonNode;
  onSelect: ((personId: string) => void) | undefined;
  onHot: (hot: Hot | null) => void;
}) {
  const { node, onSelect, onHot } = props;
  const notKnownYet = node.kind === "TO_MEET" || node.indented;
  const title = node.how === null ? node.name : `${node.name} · ${node.how}`;
  const rowClass =
    "flex h-full w-full items-center justify-start gap-2 rounded-md px-1.5 text-left text-[13px] font-normal";

  const content = (
    <>
      <span
        className="nm-avatar flex size-5 shrink-0 items-center justify-center rounded-full text-[9px] font-medium"
        data-outlined={notKnownYet}
        aria-hidden="true"
      >
        {initialsOf(node.name)}
      </span>
      <span
        className={cn(
          "max-w-[58%] shrink-0 truncate font-medium",
          node.rank === 0 && "font-semibold",
        )}
      >
        {node.name}
      </span>
      <span className="text-muted-foreground min-w-0 flex-1 truncate text-[12px]">
        {node.how}
      </span>
      {node.ties.map((tie) => {
        const mark = TIE_MARKS[tie];
        return (
          <mark.Icon
            key={tie}
            role="img"
            aria-label={mark.label}
            className="text-foreground/45 size-3 shrink-0"
          />
        );
      })}
      {node.cached ? (
        <span
          className={cn(LABEL_CLASS, "shrink-0 text-[9px] tracking-[0.12em]")}
        >
          cached
        </span>
      ) : null}
    </>
  );

  return (
    <li
      data-testid="map-node-person"
      data-kind="person"
      data-person-id={node.id}
      data-person-kind={node.kind}
      data-dashed={String(node.dashed)}
      {...litAttributes(node.rank)}
      className="nm-node absolute right-0"
      style={{
        top: node.y - PERSON_ROW_HEIGHT / 2,
        left: node.indented ? HOP_INDENT : 0,
        height: PERSON_ROW_HEIGHT,
      }}
      title={title}
      onPointerEnter={() => {
        onHot({ kind: "person", id: node.id });
      }}
      onPointerLeave={() => {
        onHot(null);
      }}
      onFocus={() => {
        onHot({ kind: "person", id: node.id });
      }}
      onBlur={() => {
        onHot(null);
      }}
    >
      {onSelect === undefined ? (
        <div className={cn(rowClass, "hover:bg-muted cursor-default")}>
          {content}
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className={rowClass}
          onClick={() => {
            onSelect(node.id);
          }}
        >
          {content}
        </Button>
      )}
    </li>
  );
}

function EntityRow(props: {
  node: EntityNode;
  onHot: (hot: Hot | null) => void;
}) {
  const { node, onHot } = props;
  return (
    <li
      data-testid="map-node-entity"
      data-kind="entity"
      data-entity-key={node.entityKey}
      data-count={node.count}
      {...litAttributes(node.rank)}
      className="nm-node group/entity absolute inset-x-0 flex cursor-default items-center gap-1"
      style={{
        top: node.y - ENTITY_ROW_HEIGHT / 2,
        height: ENTITY_ROW_HEIGHT,
      }}
      title={node.name}
      onPointerEnter={() => {
        onHot({ kind: "entity", key: node.entityKey });
      }}
      onPointerLeave={() => {
        onHot(null);
      }}
    >
      <span
        className={cn(
          "nm-chip group-hover/entity:bg-muted flex h-[22px] min-w-0 items-center rounded-full px-2 text-[13px]",
          node.current ? "font-medium" : "text-muted-foreground",
        )}
      >
        <span className="truncate">{node.name}</span>
      </span>
      {node.count > 1 ? (
        <span className="tabular text-muted-foreground shrink-0 text-[11px]">
          ×{node.count}
        </span>
      ) : null}
    </li>
  );
}

export function NetworkMap({
  people,
  highlight,
  onSelectPerson,
}: NetworkMapProps) {
  const layout = useMemo(
    () => layoutNetworkMap(people, highlight),
    [people, highlight],
  );
  const [hot, setHot] = useState<Hot | null>(null);

  if (people.length === 0) {
    return (
      <div data-testid="network-map" data-highlighted="false" data-empty="true">
        <EmptyState title="No one on this map yet" />
      </div>
    );
  }

  const hasPath = highlight !== null && highlight.paths.length > 0;

  return (
    <div
      data-testid="network-map"
      data-highlighted={String(hasPath)}
      className="nm"
    >
      <div className="nm-scroll">
        <div className="nm-canvas">
          <div className="nm-cols border-border bg-background sticky top-0 z-10 items-center border-b py-2.5">
            <span className={cn(LABEL_CLASS, "pl-1.5")}>Found in</span>
            <span />
            <span className={cn(LABEL_CLASS, "pl-1.5")}>People</span>
            <Legend />
            <span className={cn(LABEL_CLASS, "pl-2")}>Where they work</span>
          </div>

          <div className="nm-cols" style={{ height: layout.height }}>
            <ul className="relative">
              {layout.sources.map((node) => (
                <SourceRow key={node.label} node={node} onHot={setHot} />
              ))}
            </ul>

            <Gutter height={layout.height}>
              {layout.sourceEdges.map((edge) => (
                <path
                  key={edge.id}
                  data-testid="map-source-edge"
                  data-kind="source-edge"
                  data-source-label={edge.sourceLabel}
                  data-person-id={edge.personId}
                  data-lit="false"
                  data-hot={isSourceEdgeHot(hot, edge)}
                  className="nm-edge nm-line-source"
                  d={curveAcross(edge.fromY, edge.toY)}
                />
              ))}
            </Gutter>

            <div className="relative">
              <svg
                className="nm-gutter pointer-events-none absolute top-0 left-0"
                width={AVATAR_CENTRE_X + HOP_INDENT}
                height={layout.height}
                aria-hidden="true"
              >
                {layout.hopLinks.map((link) => (
                  <path
                    key={link.personId}
                    data-testid="map-hop-link"
                    data-kind="hop-link"
                    data-person-id={link.personId}
                    data-via-person-id={link.viaPersonId}
                    data-dashed="true"
                    {...litAttributes(link.rank)}
                    data-hot={isHopLinkHot(hot, link)}
                    className="nm-edge nm-line-hop"
                    d={elbowDown(link)}
                  />
                ))}
              </svg>
              <ul>
                {layout.people.map((node) => (
                  <PersonRow
                    key={node.id}
                    node={node}
                    onSelect={onSelectPerson}
                    onHot={setHot}
                  />
                ))}
              </ul>
              {layout.toMeetLabelY === null ? null : (
                <SectionLabel
                  as="div"
                  className="absolute inset-x-1.5 text-[10px]"
                  style={{ top: layout.toMeetLabelY - 8 }}
                >
                  People to meet
                </SectionLabel>
              )}
            </div>

            <Gutter height={layout.height}>
              {layout.entityEdges.map((edge) => (
                <path
                  key={edge.id}
                  data-testid="map-edge"
                  data-kind="edge"
                  data-person-id={edge.personId}
                  data-entity-key={edge.entityKey}
                  data-edge-kind={edge.kind}
                  data-dashed={String(edge.dashed)}
                  {...litAttributes(edge.rank)}
                  data-hot={isEntityEdgeHot(hot, edge)}
                  className={cn("nm-edge", LINE_CLASS[edge.kind])}
                  d={curveAcross(edge.fromY, edge.toY)}
                />
              ))}
            </Gutter>

            <ul className="relative">
              {layout.entities.map((node) => (
                <EntityRow key={node.entityKey} node={node} onHot={setHot} />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
