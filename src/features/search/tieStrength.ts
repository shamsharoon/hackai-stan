import { describeInteractions } from "@/features/maps/interactions";
import type { MapPerson } from "@/features/maps/types";
import type { EdgeKind } from "@/features/search/schema";

export type TieTier =
  | "bought"
  | "frequentCommenter"
  | "collaborator"
  | "occasionalCommenter"
  | "repeatLiker"
  | "oneTimeLiker"
  | "none";

type RecencyRule = { withinDays: number; bonus: number };

type TieWeights = {
  tier: Record<TieTier, number>;
  frequentCommentCount: number;
  extraSignal: number;
  recency: RecencyRule[];
  edge: Record<EdgeKind, number>;
  secondHopFactor: number;
};

export const TIE_WEIGHTS: TieWeights = {
  tier: {
    bought: 100,
    frequentCommenter: 70,
    collaborator: 50,
    occasionalCommenter: 30,
    repeatLiker: 15,
    oneTimeLiker: 10,
    none: 0,
  },
  frequentCommentCount: 5,
  extraSignal: 3,
  recency: [
    { withinDays: 30, bonus: 6 },
    { withinDays: 90, bonus: 3 },
  ],
  edge: { SELF: 40, NOW: 25, COLLAB: 15, BEFORE: 5 },
  secondHopFactor: 0.02,
};

export type Tie = {
  tier: TieTier;
  signals: TieTier[];
  lastInteraction: string | null;
};

const MS_PER_DAY = 86_400_000;

function isCollaborator(person: MapPerson): boolean {
  if (person.relation === null) {
    return false;
  }
  const summary = describeInteractions(person.interactions) ?? "";
  return person.relation.toLowerCase() !== summary.toLowerCase();
}

function latestInteractionDay(person: MapPerson): string | null {
  const days: string[] = [];
  for (const purchase of person.interactions.bought) {
    days.push(purchase.date);
  }
  if (person.interactions.comments !== null) {
    days.push(person.interactions.comments.lastDate);
  }

  days.sort();
  return days[days.length - 1] ?? null;
}

export function readTie(person: MapPerson): Tie {
  const { bought, comments, likes } = person.interactions;
  const signals: TieTier[] = [];

  if (bought.length > 0) {
    signals.push("bought");
  }
  if (comments !== null && comments.count > 0) {
    if (comments.count >= TIE_WEIGHTS.frequentCommentCount) {
      signals.push("frequentCommenter");
    } else {
      signals.push("occasionalCommenter");
    }
  }
  if (isCollaborator(person)) {
    signals.push("collaborator");
  }
  if (likes !== null && likes.count > 0) {
    if (likes.count === 1) {
      signals.push("oneTimeLiker");
    } else {
      signals.push("repeatLiker");
    }
  }

  signals.sort((a, b) => TIE_WEIGHTS.tier[b] - TIE_WEIGHTS.tier[a]);

  return {
    tier: signals[0] ?? "none",
    signals,
    lastInteraction: latestInteractionDay(person),
  };
}

function recencyBonus(lastInteraction: string | null, now: Date): number {
  if (lastInteraction === null) {
    return 0;
  }
  const daysAgo = (now.getTime() - Date.parse(lastInteraction)) / MS_PER_DAY;
  if (Number.isNaN(daysAgo)) {
    return 0;
  }

  for (const rule of TIE_WEIGHTS.recency) {
    if (daysAgo <= rule.withinDays) {
      return rule.bonus;
    }
  }
  return 0;
}

export type PathScoreInput = {
  tie: Tie;
  edgeKind: EdgeKind;
  hop: 1 | 2;
  now: Date;
};

export function scorePath(input: PathScoreInput): number {
  const extraSignals = Math.max(0, input.tie.signals.length - 1);

  let score = TIE_WEIGHTS.tier[input.tie.tier];
  score += extraSignals * TIE_WEIGHTS.extraSignal;
  score += recencyBonus(input.tie.lastInteraction, input.now);
  score += TIE_WEIGHTS.edge[input.edgeKind];

  if (input.hop === 2) {
    score *= TIE_WEIGHTS.secondHopFactor;
  }
  return Math.round(score * 100) / 100;
}
