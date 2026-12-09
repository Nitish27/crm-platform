import { Inject, Injectable } from '@nestjs/common';
import { meetingTranscriptResultSchema } from '@crm/contracts';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';

@Injectable()
export class OpenAiAudioTranscription {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async transcribe(bytes: Uint8Array<ArrayBuffer>, format: 'mp3' | 'wav') {
    const key = this.config.OPENAI_API_KEY;
    if (!key) throw new Error('AI provider configuration is missing');
    const form = new FormData();
    form.set('model', 'gpt-transcribe');
    form.set(
      'file',
      new Blob([bytes], {
        type: format === 'wav' ? 'audio/wav' : 'audio/mpeg',
      }),
      'meeting.' + format,
    );
    const response = await fetch(
      'https://api.openai.com/v1/audio/transcriptions',
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(45_000),
        headers: { Authorization: 'Bearer ' + key },
        body: form,
      },
    );
    if (!response.ok) throw new Error('Transcription request failed');
    const { text } = (await response.json()) as { text?: unknown };
    return meetingTranscriptResultSchema.parse({ transcript: text });
  }
}
