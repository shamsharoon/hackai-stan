"use client";

import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/section-label";
import type { Highlight, NetworkMapProps } from "@/features/map-view/types";
import type { MapPerson } from "@/features/maps/types";

// Placeholder drawing: three plain columns. The real map replaces the inside of
// this component and keeps the props and data attributes in ./types.ts.

type EntityNode = {
  entityKey: string;
  entityName: string;
  count: number;
};

function listSources(people: MapPerson[]): string[] {
  const labels: string[] = [];
  for (const person of people) {
    for (const source of person.sources) {
      if (!labels.includes(source.label)) {
        labels.push(source.label);
      }
    }
  }
  return labels;
}

function listEntities(people: MapPerson[]): EntityNode[] {
  const byKey = new Map<string, EntityNode>();
  for (const person of people) {
    const seenForPerson = new Set<string>();
    for (const affiliation of person.affiliations) {
      if (seenForPerson.has(affiliation.entityKey)) {
        continue;
      }
      seenForPerson.add(affiliation.entityKey);

      const existing = byKey.get(affiliation.entityKey);
      if (existing === undefined) {
        byKey.set(affiliation.entityKey, {
          entityKey: affiliation.entityKey,
          entityName: affiliation.entityName,
          count: 1,
        });
      } else {
        existing.count += 1;
      }
    }
  }
  return [...byKey.values()];
}

function isPersonLit(highlight: Highlight | null, personId: string): boolean {
  if (highlight === null) {
    return false;
  }
  for (const path of highlight.paths) {
    if (path.personIds.includes(personId)) {
      return true;
    }
  }
  return false;
}

function isPersonDashed(highlight: Highlight | null, personId: string): boolean {
  if (highlight === null) {
    return false;
  }
  for (const path of highlight.paths) {
    if (path.dashed && path.personIds.includes(personId)) {
      return true;
    }
  }
  return false;
}

function isEntityLit(highlight: Highlight | null, entityKey: string): boolean {
  if (highlight === null) {
    return false;
  }
  for (const path of highlight.paths) {
    if (path.entityKey === entityKey) {
      return true;
    }
  }
  return false;
}

// An edge is lit when it is the last step of a path: its person is the one
// next to the target, and its entity is the target.
function isEdgeLit(
  highlight: Highlight | null,
  personId: string,
  entityKey: string,
): boolean {
  if (highlight === null) {
    return false;
  }
  for (const path of highlight.paths) {
    const lastPersonId = path.personIds[path.personIds.length - 1];
    if (path.entityKey === entityKey && lastPersonId === personId) {
      return true;
    }
  }
  return false;
}

export function NetworkMap({
  people,
  highlight,
  onSelectPerson,
}: NetworkMapProps) {
  const sources = listSources(people);
  const entities = listEntities(people);

  return (
    <div
      data-testid="network-map"
      data-highlighted={highlight === null ? "false" : "true"}
      className="grid gap-8 md:grid-cols-[1fr_2fr_1fr]"
    >
      <section className="flex flex-col gap-3">
        <SectionLabel as="h3">Sources</SectionLabel>
        <ul className="flex flex-col gap-1 text-sm">
          {sources.map((label) => (
            <li
              key={label}
              data-testid="map-node-source"
              data-kind="source"
              data-source-label={label}
            >
              {label}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionLabel as="h3">People</SectionLabel>
        <ul className="flex flex-col">
          {people.map((person) => (
            <li
              key={person.id}
              data-testid="map-node-person"
              data-kind="person"
              data-person-id={person.id}
              data-person-kind={person.kind}
              data-lit={String(isPersonLit(highlight, person.id))}
              data-dashed={String(isPersonDashed(highlight, person.id))}
              className="flex flex-col gap-0.5 border-b border-border py-2 last:border-b-0"
            >
              {onSelectPerson === undefined ? (
                <span className="text-sm font-medium">{person.name}</span>
              ) : (
                <Button
                  variant="link"
                  className="h-auto justify-start p-0"
                  onClick={() => {
                    onSelectPerson(person.id);
                  }}
                >
                  {person.name}
                </Button>
              )}
              {person.relation === null ? null : (
                <span className="text-[13px] text-muted-foreground">
                  {person.relation}
                </span>
              )}
              <ul className="flex flex-wrap gap-x-3 text-[13px] text-muted-foreground">
                {person.affiliations.map((affiliation) => (
                  <li
                    key={affiliation.id}
                    data-testid="map-edge"
                    data-kind="edge"
                    data-person-id={person.id}
                    data-entity-key={affiliation.entityKey}
                    data-edge-kind={affiliation.kind}
                    data-lit={String(
                      isEdgeLit(highlight, person.id, affiliation.entityKey),
                    )}
                    data-dashed={String(
                      affiliation.kind === "BEFORE" ||
                        isPersonDashed(highlight, person.id),
                    )}
                  >
                    {affiliation.kind === "BEFORE" ? "before: " : ""}
                    {affiliation.entityName}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionLabel as="h3">Companies</SectionLabel>
        <ul className="flex flex-col gap-1 text-sm">
          {entities.map((entity) => (
            <li
              key={entity.entityKey}
              data-testid="map-node-entity"
              data-kind="entity"
              data-entity-key={entity.entityKey}
              data-count={entity.count}
              data-lit={String(isEntityLit(highlight, entity.entityKey))}
              className="flex justify-between gap-3"
            >
              <span>{entity.entityName}</span>
              {entity.count > 1 ? (
                <span className="tabular text-muted-foreground">
                  ×{entity.count}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
