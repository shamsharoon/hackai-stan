export type McpKeySummary = {
  id: string;
  prefix: string;
  createdAt: Date;
  revokedAt: Date | null;
};

export type NewMcpKey = {
  key: string;
  summary: McpKeySummary;
};
