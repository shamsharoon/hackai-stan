"use client";

import {
  useEveAgent,
  type EveMessage,
  type EveMessagePart,
  type EveToolPart,
} from "eve/react";
import { useEffect, useRef, useState } from "react";

import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Message, MessageContent } from "@/components/ui/message";
import { Spinner } from "@/components/ui/spinner";
import { PathCard } from "@/features/agent/components/PathCard";
import { toToolCallView } from "@/features/agent/toolCallView";

const STARTER_QUESTIONS = [
  "Who can connect me with someone at RBC?",
  "Who can get me to Notion?",
];

// The agent checks this token on every request. The browser client refreshes
// it, so a long chat keeps working. The client is loaded here, when a token
// is first needed, so the page can be typed in before Supabase has downloaded.
async function readAccessToken(): Promise<string> {
  const { createSupabaseBrowserClient } =
    await import("@/features/auth/supabase/browser");
  const supabase = createSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? "";
}

function StatusLine(props: { testId: string; children: React.ReactNode }) {
  return (
    <p
      data-testid={props.testId}
      className="text-muted-foreground animate-in fade-in-0 flex items-center gap-2 text-[13px] duration-200"
    >
      <Spinner aria-hidden="true" className="size-3.5" />
      {props.children}
    </p>
  );
}

// A search of a saved map takes about 90ms, which would flash the status line.
// It stays up at least this long so the step can be read.
const LOOKING_MIN_MS = 700;

function ToolCall(props: { part: EveToolPart }) {
  const view = toToolCallView(props.part);
  const [isHeld, setIsHeld] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsHeld(false), LOOKING_MIN_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (view.kind === "hidden") {
    return null;
  }
  if (view.kind === "looking" || (isHeld && view.kind === "result")) {
    return <StatusLine testId="agent-looking">Looking at your map</StatusLine>;
  }
  if (view.kind === "failed") {
    return (
      <p data-testid="agent-tool-failed" className="text-destructive text-sm">
        The search did not work.
      </p>
    );
  }
  return <PathCard result={view.result} />;
}

function AssistantPart(props: { part: EveMessagePart }) {
  const { part } = props;

  if (part.type === "tool") {
    return <ToolCall part={part} />;
  }
  if (part.type === "text" && part.text.length > 0) {
    return (
      <p
        data-testid="agent-reply"
        className="text-sm leading-relaxed whitespace-pre-wrap"
      >
        {part.text}
      </p>
    );
  }
  return null;
}

function UserMessage(props: { message: EveMessage }) {
  const texts: string[] = [];
  for (const part of props.message.parts) {
    if (part.type === "text") {
      texts.push(part.text);
    }
  }

  return (
    <Message align="end" data-testid="agent-message" data-role="user">
      <MessageContent>
        <Bubble variant="secondary" align="end">
          <BubbleContent className="whitespace-pre-wrap">
            {texts.join("\n")}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function AssistantMessage(props: { message: EveMessage }) {
  return (
    <Message data-testid="agent-message" data-role="assistant">
      <MessageContent className="gap-3">
        {props.message.parts.map((part, index) => (
          <AssistantPart key={partKey(part, index)} part={part} />
        ))}
      </MessageContent>
    </Message>
  );
}

function partKey(part: EveMessagePart, index: number): string {
  if (part.type === "tool") {
    return part.callId;
  }
  if (part.type === "text" || part.type === "reasoning") {
    return part.id ?? String(index);
  }
  return String(index);
}

// True from the moment a question is sent until the agent shows something.
function isWaitingForFirstPart(
  messages: readonly EveMessage[],
  isBusy: boolean,
): boolean {
  if (!isBusy) {
    return false;
  }
  const last = messages.at(-1);
  if (last === undefined) {
    return true;
  }
  return last.role === "user" || last.parts.length === 0;
}

export function AgentChat() {
  const agent = useEveAgent({ auth: { bearer: readAccessToken } });
  const [question, setQuestion] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const isBusy = agent.status !== "idle";
  const hasMessages = agent.messages.length > 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [agent.messages]);

  function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed.length === 0 || isBusy) {
      return;
    }
    setQuestion("");
    void agent.send(trimmed);
  }

  return (
    <section
      data-testid="agent-chat"
      data-status={agent.status}
      className="flex flex-1 flex-col gap-6"
    >
      <h1
        className={
          hasMessages ? "sr-only" : "text-2xl font-medium tracking-tight"
        }
      >
        Who do you want to reach?
      </h1>

      {hasMessages ? (
        <div className="flex flex-1 flex-col gap-5">
          {agent.messages.map((message) =>
            message.role === "user" ? (
              <UserMessage key={message.id} message={message} />
            ) : (
              <AssistantMessage key={message.id} message={message} />
            ),
          )}
          {isWaitingForFirstPart(agent.messages, isBusy) ? (
            <StatusLine testId="agent-thinking">Thinking</StatusLine>
          ) : null}
          {agent.error !== undefined ? (
            <p
              role="alert"
              data-testid="agent-error"
              className="text-destructive text-sm"
            >
              The assistant did not answer. Try again.
            </p>
          ) : null}
          <div ref={endRef} aria-hidden="true" className="scroll-mb-28" />
        </div>
      ) : null}

      <form
        className={
          hasMessages
            ? "bg-background sticky bottom-0 -mb-10 flex gap-2 pt-3 pb-6"
            : "flex gap-2"
        }
        onSubmit={(event) => {
          event.preventDefault();
          ask(question);
        }}
      >
        <Input
          data-testid="agent-input"
          aria-label="Your question"
          placeholder="Ask about a company or a person"
          autoComplete="off"
          autoFocus
          className="h-10 px-3"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button
          type="submit"
          data-testid="agent-send"
          className="h-10 px-4"
          disabled={isBusy || question.trim().length === 0}
        >
          Ask
        </Button>
      </form>

      {hasMessages ? null : (
        <ul className="flex flex-wrap gap-2">
          {STARTER_QUESTIONS.map((starter) => (
            <li key={starter}>
              <Button
                variant="outline"
                data-testid="agent-starter"
                className="text-foreground/85 h-auto min-h-8 rounded-full px-3 py-1.5 text-left text-[13px] font-normal whitespace-normal"
                onClick={() => ask(starter)}
              >
                {starter}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
