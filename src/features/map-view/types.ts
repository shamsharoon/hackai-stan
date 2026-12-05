import type { MapPerson } from "@/features/maps/types";

export type Highlight = {
  paths: {
    personIds: string[];
    entityKey: string | null;
    dashed: boolean;
  }[];
};

export type NetworkMapProps = {
  people: MapPerson[];
  highlight: Highlight | null;
  onSelectPerson?: (personId: string) => void;
};
