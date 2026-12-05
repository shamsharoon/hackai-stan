import { SourceLink } from "@/features/search/components/SourceLink";
import type { EdgeKind, Path } from "@/features/search/schema";
import { cn } from "@/lib/utils";

// How the person is tied to the target, in one word after the target's name.
// SELF has none: the person is the target.
const EDGE_WORDS: Record<EdgeKind, string | null> = {
  NOW: "now",
  BEFORE: "before",
  COLLAB: "collab",
  SELF: null,
};

function describeTarget(path: Path): string | null {
  const word = EDGE_WORDS[path.edgeKind];
  if (path.entityName === null || word === null) {
    return null;
  }
  return `${path.entityName} · ${word}`;
}

function PathCard(props: {
  path: Path;
  position: number;
  active: boolean;
  onPick: (personId: string) => void;
}) {
  const { path, position, active, onPick } = props;
  const target = describeTarget(path);

  return (
    <li
      data-testid="path-card"
      data-person-id={path.personId}
      data-position={position}
      data-active={String(active)}
      data-hop={path.hop}
      className={cn(
        "border-border relative flex gap-3 border-b px-2 py-2.5 transition-colors duration-150 last:border-b-0",
        // Inset, because the list scrolls and would clip a ring drawn outside.
        "has-[button:focus-visible]:ring-ring/60 rounded-md ring-inset has-[button:focus-visible]:ring-2",
        active ? "bg-foreground/[0.04]" : "hover:bg-foreground/[0.03]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "tabular mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium transition-colors duration-150",
          active
            ? "bg-brand text-brand-foreground"
            : "bg-foreground/[0.08] text-foreground/70",
        )}
      >
        {position}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          {/* The button stretches over the whole card. The source links sit
              above it, so they still open. */}
          <button
            type="button"
            data-testid="path-pick"
            aria-pressed={active}
            className="min-w-0 truncate text-left text-sm font-medium outline-none after:absolute after:inset-0 after:content-['']"
            onClick={() => {
              onPick(path.personId);
            }}
          >
            {path.viaPersonName === null ? null : (
              <>
                <span data-testid="path-via">{path.viaPersonName}</span>
                <span aria-hidden="true" className="text-foreground/40">
                  {" → "}
                </span>
                <span className="sr-only"> then </span>
              </>
            )}
            <span data-testid="path-person">{path.personName}</span>
          </button>
          {target === null ? null : (
            <span
              data-testid="path-target"
              className="text-muted-foreground shrink-0 text-[12px]"
            >
              {target}
            </span>
          )}
        </div>

        <p data-testid="path-why" className="text-foreground/85 text-[13px]">
          {path.why}
        </p>
        <p
          data-testid="path-rank-reason"
          className="text-muted-foreground text-[12px]"
        >
          {path.rankReason}
        </p>

        {path.sources.length === 0 ? null : (
          <ul className="relative z-10 flex flex-wrap gap-x-3 gap-y-0.5">
            {path.sources.map((source) => (
              <li key={source.url} className="min-w-0">
                <SourceLink href={source.url} data-testid="path-source">
                  {source.label}
                </SourceLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

export function PathList(props: {
  paths: Path[];
  activePersonId: string | null;
  onPick: (personId: string) => void;
}) {
  return (
    <ol data-testid="path-list" className="flex flex-col">
      {props.paths.map((path, index) => (
        <PathCard
          key={path.personId}
          path={path}
          position={index + 1}
          active={path.personId === props.activePersonId}
          onPick={props.onPick}
        />
      ))}
    </ol>
  );
}
