import type { AffiliationKind } from "@/features/maps/types";

// What research would find for the demo audience in data/demo-audience.json,
// keyed by email. Every person and company here is made up, except the large
// companies, which are used only as names. People missing from this list have
// no company found.

export type DemoResearch = {
  currentRole: string | null;
  affiliations: { entityName: string; kind: AffiliationKind; role: string | null }[];
};

export const DEMO_AUDIENCE_RESEARCH: Record<string, DemoResearch> = {
  "priya.raman@example.com": {
    currentRole: "Product Marketing Manager",
    affiliations: [
      { entityName: "Notion", kind: "NOW", role: "Product Marketing Manager" },
    ],
  },
  "marcus.delgado@example.com": {
    currentRole: "Partnerships Lead",
    affiliations: [
      { entityName: "Shopify", kind: "NOW", role: "Partnerships Lead" },
    ],
  },
  "elena.voss@example.com": {
    currentRole: "Software Engineer",
    affiliations: [
      { entityName: "Shopify", kind: "NOW", role: "Software Engineer" },
    ],
  },
  "tobias.lindqvist@example.com": {
    currentRole: "Product Designer",
    affiliations: [
      { entityName: "Wealthsimple", kind: "NOW", role: "Product Designer" },
      { entityName: "RBC", kind: "BEFORE", role: "UX Designer" },
    ],
  },
  // For the Promote goal: a tie to a bigger creator.
  "farah.qureshi@example.com": {
    currentRole: "Creator",
    affiliations: [
      { entityName: "Maya Okafor", kind: "COLLAB", role: "Podcast guest" },
    ],
  },
  // For the Retail goal: a tie to a local shop.
  "owen.bradley@example.com": {
    currentRole: "Store Manager",
    affiliations: [
      { entityName: "Juniper Goods", kind: "NOW", role: "Store Manager" },
    ],
  },
  "lucia.marchetti@example.com": {
    currentRole: "Brand Designer",
    affiliations: [{ entityName: "Canva", kind: "NOW", role: "Brand Designer" }],
  },
  "rashid.karimi@example.com": {
    currentRole: "Solutions Engineer",
    affiliations: [
      { entityName: "Stripe", kind: "NOW", role: "Solutions Engineer" },
    ],
  },
  "sofia.almeida@example.com": {
    currentRole: "Growth Manager",
    affiliations: [
      { entityName: "Duolingo", kind: "NOW", role: "Growth Manager" },
    ],
  },
  "callum.wright@example.com": {
    currentRole: "Community Lead",
    affiliations: [
      { entityName: "Lululemon", kind: "NOW", role: "Community Lead" },
    ],
  },
};
