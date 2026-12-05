import type { MapPerson } from "@/features/maps/types";

// Which parts of the map a search result lights up. Everything else dims.
export type Highlight = {
  paths: {
    // In order from you to the target. One id for a direct path, two for a 2-hop.
    personIds: string[];
    // The company, creator or shop at the end. Null when the last person is the target.
    entityKey: string | null;
    // True for a 2-hop path, which draws dashed.
    dashed: boolean;
  }[];
};

export type NetworkMapProps = {
  people: MapPerson[];
  highlight: Highlight | null;
  onSelectPerson?: (personId: string) => void;
};

// The data attributes below are the contract with the browser tests. A new
// drawing of the map keeps them.
//
// Source node:  data-kind="source"  data-source-label
// Person node:  data-kind="person"  data-person-id  data-person-kind (KNOWN | TO_MEET)
//               data-lit  data-dashed
// Entity node:  data-kind="entity"  data-entity-key  data-count  data-lit
// Edge:         data-kind="edge"    data-person-id  data-entity-key
//               data-edge-kind (NOW | BEFORE | COLLAB)  data-lit  data-dashed
//
// data-lit is "true" only for nodes and edges on a highlighted path.
// data-dashed is "true" for a BEFORE edge and for anything on a 2-hop path.
