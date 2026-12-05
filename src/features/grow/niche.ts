import { linkLabel } from "@/features/maps/links";
import type { MapPerson } from "@/features/maps/types";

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
