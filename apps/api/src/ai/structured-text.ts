import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';

type StructuredRequest = {
  model: string;
  instructions: string;
  input: string;
  formatName: string;
  schema: Record<string, unknown>;
  maxOutputTokens: number;
};

const responseSchema = z.object({
  status: z.literal('completed'),
  output: z.array(
    z.object({
      type: z.string(),
      role: z.string().optional(),
      content: z
        .array(
          z.object({
            type: z.string(),
            text: z.string().max(32_000).optional(),
          }),
        )
        .optional(),
    }),
  ),
});

@Injectable()
export class OpenAiStructuredText {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async generate<T>(
    request: StructuredRequest,
    output: z.ZodType<T>,
  ): Promise<T> {
    const key = this.config.OPENAI_API_KEY;
    if (!key) throw new Error('AI provider configuration is missing');
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: request.model,
        store: false,
        max_output_tokens: request.maxOutputTokens,
        instructions: request.instructions,
        input: request.input,
        text: {
          format: {
            type: 'json_schema',
            name: request.formatName,
            strict: true,
            schema: request.schema,
          },
        },
      }),
    });
    if (!response.ok) throw new Error('AI provider request failed');
    const result = responseSchema.parse(await response.json());
    const parts = result.output.flatMap((item) =>
      item.type === 'message' && item.role === 'assistant'
        ? (item.content ?? [])
        : [],
    );
    if (
      parts.length !== 1 ||
      parts[0]?.type !== 'output_text' ||
      !parts[0].text
    )
      throw new Error('AI provider did not return structured text');
    return output.parse(JSON.parse(parts[0].text));
  }
}
