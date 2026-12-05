// Public links a creator pastes: Instagram, YouTube, TikTok, LinkedIn, X,
// GitHub or a personal site. The form and the server both read them with this.

export const MAX_LINKS = 10;

// "github.com/sam" becomes "https://github.com/sam". Null when it is not a web address.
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
  // Pieces of the text that are not web addresses, as typed.
  rejected: string[];
};

// Reads links from pasted text, one per line or separated by commas.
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

// "github.com/sam", for showing a link in a row.
export function linkLabel(link: string): string {
  return link.replace(/^https?:\/\//, "").replace(/^www\./, "");
}
