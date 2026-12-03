import { Module } from '@nestjs/common';
import { OpenAiStructuredText } from './structured-text.js';

@Module({
  providers: [OpenAiStructuredText],
  exports: [OpenAiStructuredText],
})
export class AiModule {}
