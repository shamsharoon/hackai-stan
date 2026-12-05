import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/copy-button";
import { FancyLink } from "@/components/fancy-link";
import type {
  ConnectionDraft,
  ConnectionPath,
  ConnectionResult,
} from "@/features/agent/connectionResult";

function pathTitle(path: ConnectionPath): string {
  if (path.via === null) {
    return path.person;
  }
  return `${path.via} → ${path.person}`;
}

function draftAsText(draft: ConnectionDraft): string {
  return `${draft.subject}\n\n${draft.body}`;
}

function MapLink(props: { href: string }) {
  return (
    <Link
      href={props.href}
      data-testid="path-card-map-link"
      className="text-brand focus-visible:ring-ring/50 group/map inline-flex shrink-0 items-center gap-1 rounded-[2px] text-[13px] font-medium whitespace-nowrap outline-none hover:underline focus-visible:ring-2 focus-visible:ring-offset-2"
    >
      Open on map
      <ArrowUpRightIcon className="size-3.5 transition-transform duration-150 group-hover/map:translate-x-0.5 group-hover/map:-translate-y-0.5" />
    </Link>
  );
}

function BestPath(props: { path: ConnectionPath; mapUrl: string }) {
  const { path } = props;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-4">
        <p data-testid="path-card-person" className="text-[15px] font-medium">
          {pathTitle(path)}
        </p>
        <MapLink href={props.mapUrl} />
      </div>
      <p className="text-foreground/85 text-sm">{path.why}</p>
      {path.sources.length > 0 ? (
        <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[13px]">
          {path.sources.map((source) => (
            <li key={source.url}>
              <FancyLink
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="text-muted-foreground hover:text-foreground transition-colors duration-150"
              >
                {source.label}
              </FancyLink>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function OtherPaths(props: { paths: ConnectionPath[] }) {
  return (
    <ul className="border-border flex flex-col gap-1.5 border-t pt-3">
      {props.paths.map((path) => (
        <li
          key={pathTitle(path)}
          className="flex flex-col gap-x-3 text-[13px] sm:flex-row sm:items-baseline"
        >
          <span className="shrink-0 font-medium">{pathTitle(path)}</span>
          <span className="text-muted-foreground">{path.why}</span>
        </li>
      ))}
    </ul>
  );
}

function DraftAsk(props: { draft: ConnectionDraft }) {
  const { draft } = props;

  return (
    <div className="border-border flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium">{draft.subject}</p>
        <CopyButton
          value={draftAsText(draft)}
          data-testid="path-card-copy"
          className="-mr-2 shrink-0"
        />
      </div>
      <p
        data-testid="path-card-draft"
        className="text-foreground/85 text-sm leading-relaxed whitespace-pre-wrap"
      >
        {draft.body}
      </p>
    </div>
  );
}

// One search result in the chat: the best path, the other paths, and the ask.
export function PathCard(props: { result: ConnectionResult }) {
  const { result } = props;
  const bestPath = result.paths[0];

  if (bestPath === undefined) {
    return (
      <div
        data-testid="path-card"
        data-outcome={result.outcome}
        className="border-border flex items-baseline justify-between gap-4 rounded-[10px] border px-4 py-3"
      >
        <p className="text-muted-foreground text-sm">
          No path to {result.target.name} on your map yet.
        </p>
        <MapLink href={result.mapUrl} />
      </div>
    );
  }

  const otherPaths = result.paths.slice(1);

  return (
    <div
      data-testid="path-card"
      data-outcome={result.outcome}
      className="border-border flex flex-col gap-3 rounded-[10px] border px-4 py-3.5"
    >
      <BestPath path={bestPath} mapUrl={result.mapUrl} />
      {otherPaths.length > 0 ? <OtherPaths paths={otherPaths} /> : null}
      {result.draft !== null ? <DraftAsk draft={result.draft} /> : null}
    </div>
  );
}
