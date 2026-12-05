export const MAX_LINKS = 10;

export function toLink(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === "" || /\s/.test(trimmed)) {
    return null;
  }

  const withProtocol = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
  if (!URL.canParse(withProtocol)) {
    return null;
  }

  const url = new URL(withProtocol);
  const isWeb = url.protocol === "https:" || url.protocol === "http:";
  if (!isWeb || !url.hostname.includes(".")) {
    return null;
  }
  return url.toString().replace(/\/$/, "");
}

export type ReadLinks = {
  links: string[];
  rejected: string[];
};

export function readLinks(text: string): ReadLinks {
  const links: string[] = [];
  const rejected: string[] = [];
  for (const piece of text.split(/[\n,]+/)) {
    if (piece.trim() === "") {
      continue;
    }
    const link = toLink(piece);
    if (link === null) {
      rejected.push(piece.trim());
      continue;
    }
    if (!links.includes(link)) {
      links.push(link);
    }
  }
  return { links, rejected };
}

export function linkLabel(link: string): string {
  return link.replace(/^https?:\/\//, "").replace(/^www\./, "");
}
