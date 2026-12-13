import { Module } from '@nestjs/common';
import { OpenAiAudioTranscription } from './audio-transcription.js';
import { OpenAiStructuredText } from './structured-text.js';

@Module({
  providers: [OpenAiStructuredText, OpenAiAudioTranscription],
  exports: [OpenAiStructuredText, OpenAiAudioTranscription],
})
export class AiModule {}
