import { ArrowUpRight } from "lucide-react";

import { FancyLink } from "@/components/fancy-link";
import { cn } from "@/lib/utils";

export function SourceLink(props: {
  href: string;
  children: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <FancyLink
      href={props.href}
      target="_blank"
      rel="noreferrer"
      data-testid={props["data-testid"]}
      className={cn(
        "text-foreground/70 hover:text-foreground inline-flex max-w-full items-center gap-0.5 text-[12px] transition-colors duration-150",
        props.className,
      )}
    >
      <span className="truncate">{props.children}</span>
      <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
    </FancyLink>
  );
}

export function shortUrl(url: string): string {
  if (!URL.canParse(url)) {
    return url;
  }
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, "");
  const path = parsed.pathname.replace(/\/+$/, "");
  return `${host}${path}`;
}
