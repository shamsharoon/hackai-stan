import { linkLabel } from "@/features/maps/links";
import type { MapPerson } from "@/features/maps/types";

// What the creator makes, read from the map alone: no model, no research.

// The product most people on the map bought. Null when no one bought anything.
export function topProduct(people: MapPerson[]): string | null {
  const buyersByProduct = new Map<string, number>();
  for (const person of people) {
    const bought = new Set<string>();
    for (const purchase of person.interactions.bought) {
      bought.add(purchase.product);
    }
    for (const product of bought) {
      buyersByProduct.set(product, (buyersByProduct.get(product) ?? 0) + 1);
    }
  }

  let top: string | null = null;
  let topBuyers = 0;
  for (const [product, buyers] of buyersByProduct) {
    if (buyers > topBuyers) {
      top = product;
      topBuyers = buyers;
    }
  }
  return top;
}

// One line for Autumn about the creator's niche: what they sell, else where
// they publish. Null when the map says neither.
export function describeNiche(
  people: MapPerson[],
  links: string[],
): string | null {
  const product = topProduct(people);
  if (product !== null) {
    return `creators who sell ${product}`;
  }

  const firstLink = links[0];
  if (firstLink !== undefined) {
    return `creators like the one at ${linkLabel(firstLink)}`;
  }
  return null;
}
