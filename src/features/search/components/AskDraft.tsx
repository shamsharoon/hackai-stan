"use client";

import { ArrowUpRight, Mail } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { SectionLabel } from "@/components/section-label";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { Ask } from "@/features/search/resultState";
import type { Draft } from "@/features/search/schema";
import { cn } from "@/lib/utils";

function toMailto(toEmail: string | null, ask: Ask): string {
  const subject = encodeURIComponent(ask.subject);
  const body = encodeURIComponent(ask.body);
  return `mailto:${toEmail ?? ""}?subject=${subject}&body=${body}`;
}

function AskStatus(props: { ask: Ask; polishing: boolean }) {
  if (props.polishing && props.ask.origin === "template") {
    return (
      <span
        data-testid="ask-status"
        className="text-muted-foreground flex items-center gap-1.5 text-[12px]"
      >
        <Spinner className="size-3" />
        Polishing
      </span>
    );
  }
  if (props.ask.origin === "polished") {
    return (
      <span
        data-testid="ask-status"
        className="text-muted-foreground animate-in fade-in-0 text-[12px] duration-200"
      >
        Polished
      </span>
    );
  }
  return null;
}

// The ask to the person the creator knows. The words can be changed before
// they are copied or opened as an email.
export function AskDraft(props: {
  // Who the ask goes to and how to reach them.
  draft: Draft;
  ask: Ask;
  // True while the model is rewriting this ask.
  polishing: boolean;
  onEdit: (field: "subject" | "body", value: string) => void;
}) {
  const { draft, ask, polishing, onEdit } = props;
  const actionClass = buttonVariants({ variant: "ghost", size: "sm" });
  // The rewrite fades in over the template instead of snapping.
  const swapClass =
    ask.origin === "polished" ? "animate-in fade-in-25 duration-300" : "";

  return (
    <section
      data-testid="ask"
      data-origin={ask.origin}
      // Beside the map the ask shares a fixed height with the paths. The
      // message gives up room before the paths do and scrolls inside, down
      // to four lines. The minimum is that message plus the rows around it.
      className="flex shrink-[100] flex-col gap-2 xl:min-h-[12.5rem]"
    >
      <div className="flex shrink-0 items-center gap-3">
        <SectionLabel as="h3" className="min-w-0 flex-1">
          Ask · <span data-testid="ask-to">{draft.toName}</span>
        </SectionLabel>
        <AskStatus ask={ask} polishing={polishing} />
      </div>

      <Input
        data-testid="ask-subject"
        aria-label="Subject"
        value={ask.subject}
        className={cn("shrink-0 font-medium", swapClass)}
        onChange={(event) => {
          onEdit("subject", event.target.value);
        }}
      />
      <Textarea
        data-testid="ask-body"
        aria-label="Message"
        value={ask.body}
        className={cn(
          "min-h-24 resize-none text-[13px] leading-5 md:text-[13px]",
          swapClass,
        )}
        onChange={(event) => {
          onEdit("body", event.target.value);
        }}
      />

      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <CopyButton
          data-testid="ask-copy"
          variant="default"
          value={`${ask.subject}\n\n${ask.body}`}
        />
        <a
          data-testid="ask-email"
          href={toMailto(draft.toEmail, ask)}
          className={actionClass}
        >
          <Mail data-icon="inline-start" aria-hidden="true" />
          Open email
        </a>
        {draft.profileUrl === null ? (
          <span
            data-testid="ask-no-profile"
            className="text-muted-foreground px-2.5 text-[12px]"
          >
            No public profile
          </span>
        ) : (
          <a
            data-testid="ask-profile"
            href={draft.profileUrl}
            target="_blank"
            rel="noreferrer"
            className={actionClass}
          >
            Open profile
            <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}
