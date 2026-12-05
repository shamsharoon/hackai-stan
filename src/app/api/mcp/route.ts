import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";

import {
  FIND_CONNECTION_TOOL,
  findConnectionToolInputSchema,
  runFindConnectionTool,
} from "@/features/mcp/findConnectionTool";
import { verifyKey } from "@/features/mcp/keys";
import { UnauthorizedError } from "@/server/errors";

// What verifyToken below puts on the request for the tool to read.
const keyOwnerSchema = z.object({ userId: z.string() });

function toolError(message: string) {
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

// Stateless Streamable HTTP: every request carries the key and stands alone.
const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      FIND_CONNECTION_TOOL.name,
      {
        title: FIND_CONNECTION_TOOL.title,
        description: FIND_CONNECTION_TOOL.description,
        inputSchema: findConnectionToolInputSchema,
        annotations: { readOnlyHint: true },
      },
      async (input, ctx) => {
        const owner = keyOwnerSchema.safeParse(ctx.http?.authInfo?.extra);
        if (!owner.success) {
          return toolError(new UnauthorizedError().message);
        }

        const result = await runFindConnectionTool(owner.data.userId, input);
        if (result.err) {
          return toolError(result.val.message);
        }

        return {
          content: [
            { type: "text", text: JSON.stringify(result.val, null, 2) },
          ],
        };
      },
    );
  },
  {
    serverInfo: { name: "warm-path", version: "1.0.0" },
    // The tool list never changes, so there is nothing to push. Without this
    // a client holds one request open for as long as it stays connected.
    maxSubscriptions: 0,
  },
);

async function verifyToken(_request: Request, bearerToken?: string) {
  if (bearerToken === undefined) {
    return undefined;
  }

  const verified = await verifyKey(bearerToken);
  if (verified.err) {
    if (!(verified.val instanceof UnauthorizedError)) {
      console.error("[mcp] could not check a key", verified.val.cause);
    }
    return undefined;
  }

  return {
    token: bearerToken,
    clientId: verified.val,
    scopes: [],
    extra: { userId: verified.val },
  };
}

// `required` turns a missing, unknown or revoked key into a 401.
const handler = withMcpAuth(mcpHandler, verifyToken, { required: true });

export { handler as GET, handler as POST, handler as DELETE };
