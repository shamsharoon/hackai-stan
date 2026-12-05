import { CopyButton } from "@/components/copy-button";

export function McpSetupSnippet(props: { appUrl: string }) {
  const parts = [
    "claude mcp add --transport http warm-path",
    `${props.appUrl}/api/mcp`,
    '--header "Authorization: Bearer <key>"',
  ];
  const command = parts.join(" ");

  return (
    <div className="flex flex-col gap-1 py-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium">Add to Claude Code</p>
        <CopyButton
          data-testid="mcp-snippet-copy"
          value={command}
          className="-mr-2.5"
        />
      </div>
      <code
        data-testid="mcp-snippet"
        className="text-muted-foreground font-mono text-[13px]"
      >
        {parts.map((part) => (
          <span key={part} className="inline-block max-w-full break-all">
            {part}&nbsp;
          </span>
        ))}
      </code>
    </div>
  );
}
