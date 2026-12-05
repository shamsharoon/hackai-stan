// An MCP key as the settings page shows it. The key itself is never stored,
// only its hash, so a summary can not be turned back into a key.
export type McpKeySummary = {
  id: string;
  // The first characters of the key ("wp_Ab12Cd34"), so a person can tell keys apart.
  prefix: string;
  createdAt: Date;
  revokedAt: Date | null;
};

// What creating a key returns. This is the only time the full key exists
// outside the person's own clipboard.
export type NewMcpKey = {
  key: string;
  summary: McpKeySummary;
};
