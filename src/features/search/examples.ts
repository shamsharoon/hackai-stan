import type { Goal, MapPerson } from "@/features/maps/types";

const MAX_EXAMPLES = 4;

const SHOP_ROLE = /\b(store|shop|boutique|retail)\b/i;

type Entity = {
  name: string;
  peopleCount: number;
  onlyCollab: boolean;
  hasShopRole: boolean;
};

const FITS_GOAL: Record<Goal, (entity: Entity) => boolean> = {
  PROMOTE: (entity) => entity.onlyCollab,
  PARTNER: (entity) => !entity.onlyCollab && !entity.hasShopRole,
  RETAIL: (entity) => entity.hasShopRole,
};

function listEntities(people: MapPerson[]): Entity[] {
  const byKey = new Map<string, Entity>();
  for (const person of people) {
    if (person.kind !== "KNOWN") {
      continue;
    }
    for (const affiliation of person.affiliations) {
      let entity = byKey.get(affiliation.entityKey);
      if (entity === undefined) {
        entity = {
          name: affiliation.entityName,
          peopleCount: 0,
          onlyCollab: true,
          hasShopRole: false,
        };
        byKey.set(affiliation.entityKey, entity);
      }
      entity.peopleCount += 1;
      if (affiliation.kind !== "COLLAB") {
        entity.onlyCollab = false;
      }
      if (affiliation.role !== null && SHOP_ROLE.test(affiliation.role)) {
        entity.hasShopRole = true;
      }
    }
  }
  return [...byKey.values()];
}

export function exampleSearches(people: MapPerson[], goal: Goal): string[] {
  const entities = listEntities(people);
  entities.sort(
    (a, b) => b.peopleCount - a.peopleCount || a.name.localeCompare(b.name),
  );

  let fitting = entities.filter(FITS_GOAL[goal]);
  if (fitting.length === 0) {
    fitting = entities;
  }

  const names: string[] = [];
  for (const entity of fitting.slice(0, MAX_EXAMPLES)) {
    names.push(entity.name);
  }
  return names;
}
