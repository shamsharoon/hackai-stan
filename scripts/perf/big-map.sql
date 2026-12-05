-- A 60-person map for the perf run, owned by the user passed as :owner.
-- It is the demo map's 29 people twice, plus two more. Safe to run again.
-- Run by scripts/perf/run.ts through psql.

DELETE FROM "Map" WHERE id = 'perf-big-map';

INSERT INTO "Map" (id, "ownerId", "isDemo", name, links, status, "creditsUsed", "createdAt", "updatedAt")
VALUES ('perf-big-map', :'owner', false, 'Perf map', '{}', 'READY', 0, now(), now());

INSERT INTO "Person" (
  id, "mapId", "identityKey", name, kind, hop, "viaPersonId", "profileLinks",
  email, handle, platform, relation, "sharedContext", interactions,
  "currentRole", sources, cached, suggestion, "createdAt", "updatedAt"
)
SELECT
  'perf-' || copy.n || '-' || person.id,
  'perf-big-map',
  person."identityKey" || '#' || copy.n,
  person.name,
  person.kind, person.hop, NULL, person."profileLinks",
  person.email, person.handle, person.platform, person.relation,
  person."sharedContext", person.interactions,
  person."currentRole", person.sources, person.cached, person.suggestion,
  person."createdAt" + copy.n * interval '1 second', now()
FROM "Person" AS person
CROSS JOIN generate_series(1, 3) AS copy(n)
WHERE person."mapId" = 'demo-map'
ORDER BY copy.n, person."createdAt"
LIMIT 60;

INSERT INTO "Affiliation" (id, "personId", "entityName", "entityKey", kind, role, "sourceUrl", "createdAt")
SELECT
  'perf-' || copy.n || '-' || affiliation.id,
  'perf-' || copy.n || '-' || affiliation."personId",
  affiliation."entityName", affiliation."entityKey", affiliation.kind,
  affiliation.role, affiliation."sourceUrl", affiliation."createdAt"
FROM "Affiliation" AS affiliation
CROSS JOIN generate_series(1, 3) AS copy(n)
WHERE EXISTS (
  SELECT 1 FROM "Person" AS copied
  WHERE copied.id = 'perf-' || copy.n || '-' || affiliation."personId"
);
