import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { IngestionService } from '../modules/ingestion/ingestion.service.js';

process.env.INGESTION_ENABLED = 'false';

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['log', 'warn', 'error'],
});
try {
  const report = await app.get(IngestionService).run();
  for (const source of report.sources) {
    const status = source.error
      ? `erro: ${source.error}`
      : `${source.saved} vagas salvas`;
    console.log(`${source.source.padEnd(12)} ${status}`);
  }
  console.log(`Vagas antigas removidas: ${report.removed}`);
} finally {
  await app.close();
}
