import 'reflect-metadata';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.ts';
import { readRuntimeConfig } from './runtime-config.ts';

dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

async function bootstrap(): Promise<void> {
  const config = readRuntimeConfig();
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: true, credentials: true });
  await app.listen(config.port, config.host);
}

void bootstrap();
