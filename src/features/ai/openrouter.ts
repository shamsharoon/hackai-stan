import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { DEFAULT_OPENROUTER_MODEL } from "@/config/choices";
import { env } from "@/env";
import { AppError, NotConnectedError } from "@/server/errors";

const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";

// The model answered late, with an HTTP error, or with something unusable.
// Callers fall back to plain code, so this never has to reach the user.
export class ModelError extends AppError {
  constructor(cause: unknown, message = "The model did not give an answer.") {
    super("MODEL_ERROR", 502, message, cause);
  }
}

const chatResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })),
});

export type ChatJsonRequest<Answer> = {
  system: string;
  user: string;
  // Names the answer's shape for the model. The answer is checked against it.
  schemaName: string;
  schema: z.ZodType<Answer>;
  maxTokens: number;
  timeoutMs: number;
};

function parseJson(text: string): Result<unknown, ModelError> {
  try {
    const value: unknown = JSON.parse(text);
    return Ok(value);
  } catch (cause) {
    return Err(new ModelError(cause));
  }
}

async function postChat(
  apiKey: string,
  body: unknown,
  timeoutMs: number,
): Promise<Result<string, ModelError>> {
  try {
    const response = await fetch(OPENROUTER_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    if (!response.ok) {
      return Err(new ModelError({ status: response.status, body: text }));
    }
    return Ok(text);
  } catch (cause) {
    // A timeout or a dropped connection.
    return Err(new ModelError(cause));
  }
}

// Asks the model one question and returns its answer as checked JSON.
export async function chatJson<Answer>(
  request: ChatJsonRequest<Answer>,
): Promise<Result<Answer, NotConnectedError | ModelError>> {
  const apiKey = env.OPENROUTER_API_KEY;
  if (apiKey === undefined || apiKey === "") {
    return Err(new NotConnectedError("model"));
  }

  const responseText = await postChat(
    apiKey,
    {
      model: env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL,
      max_tokens: request.maxTokens,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: request.schemaName,
          strict: true,
          schema: z.toJSONSchema(request.schema),
        },
      },
    },
    request.timeoutMs,
  );
  if (responseText.err) {
    return Err(responseText.val);
  }

  const responseJson = parseJson(responseText.val);
  if (responseJson.err) {
    return Err(responseJson.val);
  }
  const response = chatResponseSchema.safeParse(responseJson.val);
  if (!response.success) {
    return Err(new ModelError(response.error));
  }
  const choice = response.data.choices[0];
  if (choice === undefined) {
    return Err(new ModelError(response.data));
  }

  const answerJson = parseJson(choice.message.content);
  if (answerJson.err) {
    return Err(answerJson.val);
  }
  const answer = request.schema.safeParse(answerJson.val);
  if (!answer.success) {
    return Err(new ModelError(answer.error));
  }

  return Ok(answer.data);
}
