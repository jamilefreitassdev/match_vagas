import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppModule } from '../app.module.js';
import { IngestionService } from '../modules/ingestion/ingestion.service.js';
import type { RawJob } from '../modules/ingestion/sources/job-source.js';
import { Job } from '../modules/jobs/job.entity.js';

process.env.INGESTION_ENABLED = 'false';

const DAY = 24 * 60 * 60 * 1000;

const demoJobs: Omit<RawJob, 'publishedAt' | 'descriptionFormat' | 'url'>[] = [
  {
    externalId: 'demo-1',
    title: 'Desenvolvedora Front-end Júnior (React)',
    company: 'Acme Tech',
    location: 'Recife, PE',
    remote: false,
    tags: [],
    description:
      '## Requisitos\n- React e TypeScript\n- HTML, CSS e Git\n- Consumo de APIs REST\n\n## Diferenciais\n- Testes com Jest ou Vitest\n- Next.js',
  },
  {
    externalId: 'demo-2',
    title: 'Pessoa Desenvolvedora Back-end Node.js Pleno',
    company: 'Nuvem Pagamentos',
    location: 'Remoto',
    remote: true,
    tags: ['Remoto', 'Pleno'],
    description:
      '## Requisitos\n- Node.js com NestJS\n- PostgreSQL e Redis\n- Docker\n- Testes automatizados\n\n## Desejável\n- AWS\n- Kafka\n- Microsserviços',
  },
  {
    externalId: 'demo-3',
    title: 'Estágio em Desenvolvimento Web',
    company: 'Porto Digital Labs',
    location: 'Recife, PE',
    remote: false,
    tags: ['Estágio'],
    description:
      '## Requisitos\n- JavaScript, HTML e CSS\n- Git\n- Vontade de aprender\n\n## Diferenciais\n- React\n- Python',
  },
  {
    externalId: 'demo-4',
    title: 'Senior Fullstack Engineer',
    company: 'Globex',
    location: 'São Paulo, SP',
    remote: true,
    tags: ['Remote'],
    description:
      '## Requirements\n- TypeScript, React and Node.js\n- PostgreSQL\n- CI/CD with GitHub Actions\n- Kubernetes\n\n## Nice to have\n- GraphQL\n- Terraform',
  },
  {
    externalId: 'demo-5',
    title: 'Desenvolvedor Java Júnior',
    company: 'Banco Horizonte',
    location: 'Belo Horizonte, MG',
    remote: false,
    tags: [],
    description:
      '## Requisitos\n- Java com Spring Boot\n- SQL e Oracle\n- APIs REST\n\n## Diferenciais\n- Docker\n- Metodologias ágeis (Scrum)',
  },
  {
    externalId: 'demo-6',
    title: 'Analista de Dados Júnior (Python)',
    company: 'DataViva',
    location: 'Remoto',
    remote: true,
    tags: ['Remoto'],
    description:
      '## Requisitos\n- Python e Pandas\n- SQL\n- Power BI\n\n## Diferenciais\n- Airflow\n- Spark',
  },
];

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['warn', 'error'],
});
try {
  const ingestion = app.get(IngestionService);
  const jobs = app.get<Repository<Job>>(getRepositoryToken(Job));
  const rows = demoJobs.map((job, index) =>
    ingestion.normalize('demo', {
      ...job,
      url: `https://example.com/vagas/${job.externalId}`,
      descriptionFormat: 'markdown',
      publishedAt: new Date(Date.now() - index * DAY),
    }),
  );
  await jobs.upsert(rows, { conflictPaths: ['source', 'externalId'] });
  console.log(`${rows.length} vagas de demonstração inseridas`);
} finally {
  await app.close();
}
