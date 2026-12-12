export type SkillCategory =
  | 'language'
  | 'frontend'
  | 'backend'
  | 'mobile'
  | 'database'
  | 'cloud'
  | 'devops'
  | 'testing'
  | 'data'
  | 'practice';

export interface SkillDefinition {
  id: string;
  label: string;
  category: SkillCategory;
  aliases: string[];
  exactCaseAliases?: string[];
}

export const SKILL_CATALOG: readonly SkillDefinition[] = [
  {
    id: 'javascript',
    label: 'JavaScript',
    category: 'language',
    aliases: ['javascript', 'js', 'ecmascript', 'es6'],
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    category: 'language',
    aliases: ['typescript', 'ts'],
  },
  {
    id: 'python',
    label: 'Python',
    category: 'language',
    aliases: ['python', 'python3'],
  },
  {
    id: 'java',
    label: 'Java',
    category: 'language',
    aliases: ['java', 'jdk', 'jvm'],
  },
  { id: 'kotlin', label: 'Kotlin', category: 'language', aliases: ['kotlin'] },
  {
    id: 'csharp',
    label: 'C#',
    category: 'language',
    aliases: ['c#', 'csharp', 'c sharp'],
  },
  { id: 'cpp', label: 'C++', category: 'language', aliases: ['c++', 'cpp'] },
  {
    id: 'go',
    label: 'Go',
    category: 'language',
    aliases: [
      'golang',
      'go lang',
      'desenvolvedor go',
      'go developer',
      'go engineer',
    ],
  },
  { id: 'rust', label: 'Rust', category: 'language', aliases: ['rust'] },
  { id: 'php', label: 'PHP', category: 'language', aliases: ['php'] },
  { id: 'ruby', label: 'Ruby', category: 'language', aliases: ['ruby'] },
  { id: 'elixir', label: 'Elixir', category: 'language', aliases: ['elixir'] },
  { id: 'scala', label: 'Scala', category: 'language', aliases: ['scala'] },
  { id: 'swift', label: 'Swift', category: 'language', aliases: ['swift'] },
  { id: 'dart', label: 'Dart', category: 'language', aliases: ['dart'] },

  {
    id: 'react',
    label: 'React',
    category: 'frontend',
    aliases: ['reactjs', 'react.js', 'react js'],
    exactCaseAliases: ['React', 'REACT'],
  },
  {
    id: 'nextjs',
    label: 'Next.js',
    category: 'frontend',
    aliases: ['next.js', 'nextjs', 'next js'],
  },
  {
    id: 'angular',
    label: 'Angular',
    category: 'frontend',
    aliases: ['angular', 'angularjs'],
  },
  {
    id: 'vue',
    label: 'Vue.js',
    category: 'frontend',
    aliases: ['vue', 'vuejs', 'vue.js'],
  },
  {
    id: 'nuxt',
    label: 'Nuxt',
    category: 'frontend',
    aliases: ['nuxt', 'nuxtjs', 'nuxt.js'],
  },
  {
    id: 'svelte',
    label: 'Svelte',
    category: 'frontend',
    aliases: ['svelte', 'sveltekit'],
  },
  {
    id: 'html',
    label: 'HTML',
    category: 'frontend',
    aliases: ['html', 'html5'],
  },
  {
    id: 'css',
    label: 'CSS',
    category: 'frontend',
    aliases: ['css', 'css3', 'sass', 'scss'],
  },
  {
    id: 'tailwind',
    label: 'Tailwind CSS',
    category: 'frontend',
    aliases: ['tailwind', 'tailwindcss'],
  },
  {
    id: 'redux',
    label: 'Redux',
    category: 'frontend',
    aliases: ['redux', 'redux toolkit'],
  },

  {
    id: 'nodejs',
    label: 'Node.js',
    category: 'backend',
    aliases: ['node', 'nodejs', 'node.js', 'node js'],
  },
  {
    id: 'nestjs',
    label: 'NestJS',
    category: 'backend',
    aliases: ['nestjs', 'nest.js', 'nest js'],
  },
  {
    id: 'express',
    label: 'Express',
    category: 'backend',
    aliases: ['expressjs', 'express.js'],
    exactCaseAliases: ['Express'],
  },
  {
    id: 'spring',
    label: 'Spring',
    category: 'backend',
    aliases: ['spring boot', 'springboot', 'spring framework'],
    exactCaseAliases: ['Spring'],
  },
  {
    id: 'dotnet',
    label: '.NET',
    category: 'backend',
    aliases: ['.net', 'dotnet', 'asp.net', '.net core'],
  },
  { id: 'django', label: 'Django', category: 'backend', aliases: ['django'] },
  {
    id: 'fastapi',
    label: 'FastAPI',
    category: 'backend',
    aliases: ['fastapi'],
  },
  { id: 'flask', label: 'Flask', category: 'backend', aliases: ['flask'] },
  {
    id: 'laravel',
    label: 'Laravel',
    category: 'backend',
    aliases: ['laravel'],
  },
  {
    id: 'rails',
    label: 'Ruby on Rails',
    category: 'backend',
    aliases: ['rails', 'ruby on rails'],
  },
  {
    id: 'graphql',
    label: 'GraphQL',
    category: 'backend',
    aliases: ['graphql'],
  },
  {
    id: 'rest',
    label: 'APIs REST',
    category: 'backend',
    aliases: ['restful', 'api rest', 'rest api', 'apis rest', 'rest apis'],
    exactCaseAliases: ['REST'],
  },
  {
    id: 'microservices',
    label: 'Microsserviços',
    category: 'backend',
    aliases: [
      'microservices',
      'microsservicos',
      'microservicos',
      'microsservico',
    ],
  },
  { id: 'kafka', label: 'Kafka', category: 'backend', aliases: ['kafka'] },
  {
    id: 'rabbitmq',
    label: 'RabbitMQ',
    category: 'backend',
    aliases: ['rabbitmq', 'rabbit mq'],
  },

  {
    id: 'react-native',
    label: 'React Native',
    category: 'mobile',
    aliases: ['react native', 'react-native'],
  },
  { id: 'flutter', label: 'Flutter', category: 'mobile', aliases: ['flutter'] },
  { id: 'android', label: 'Android', category: 'mobile', aliases: ['android'] },
  { id: 'ios', label: 'iOS', category: 'mobile', aliases: ['ios'] },

  {
    id: 'postgresql',
    label: 'PostgreSQL',
    category: 'database',
    aliases: ['postgres', 'postgresql', 'psql'],
  },
  {
    id: 'mysql',
    label: 'MySQL',
    category: 'database',
    aliases: ['mysql', 'mariadb'],
  },
  {
    id: 'sqlserver',
    label: 'SQL Server',
    category: 'database',
    aliases: ['sql server', 'mssql'],
  },
  {
    id: 'oracle',
    label: 'Oracle',
    category: 'database',
    aliases: ['oracle', 'pl/sql', 'plsql'],
  },
  {
    id: 'mongodb',
    label: 'MongoDB',
    category: 'database',
    aliases: ['mongodb', 'mongo', 'mongoose'],
  },
  { id: 'redis', label: 'Redis', category: 'database', aliases: ['redis'] },
  {
    id: 'elasticsearch',
    label: 'Elasticsearch',
    category: 'database',
    aliases: ['elasticsearch', 'elastic search', 'opensearch'],
  },
  { id: 'sql', label: 'SQL', category: 'database', aliases: ['sql'] },
  {
    id: 'orm',
    label: 'ORM',
    category: 'database',
    aliases: [
      'orm',
      'typeorm',
      'prisma',
      'sequelize',
      'hibernate',
      'jpa',
      'entity framework',
    ],
  },

  {
    id: 'aws',
    label: 'AWS',
    category: 'cloud',
    aliases: ['aws', 'amazon web services', 'ec2'],
    exactCaseAliases: ['Lambda', 'S3'],
  },
  {
    id: 'gcp',
    label: 'Google Cloud',
    category: 'cloud',
    aliases: ['gcp', 'google cloud'],
  },
  { id: 'azure', label: 'Azure', category: 'cloud', aliases: ['azure'] },

  {
    id: 'docker',
    label: 'Docker',
    category: 'devops',
    aliases: ['docker', 'docker compose', 'docker-compose'],
  },
  {
    id: 'kubernetes',
    label: 'Kubernetes',
    category: 'devops',
    aliases: ['kubernetes', 'k8s', 'eks', 'gke', 'aks'],
  },
  {
    id: 'terraform',
    label: 'Terraform',
    category: 'devops',
    aliases: ['terraform', 'iac', 'infrastructure as code'],
  },
  {
    id: 'ci-cd',
    label: 'CI/CD',
    category: 'devops',
    aliases: [
      'ci/cd',
      'cicd',
      'ci cd',
      'github actions',
      'gitlab ci',
      'jenkins',
      'continuous integration',
    ],
  },
  {
    id: 'git',
    label: 'Git',
    category: 'devops',
    aliases: ['git', 'github', 'gitlab', 'bitbucket'],
  },
  {
    id: 'linux',
    label: 'Linux',
    category: 'devops',
    aliases: ['linux', 'bash', 'shell script'],
  },

  { id: 'jest', label: 'Jest', category: 'testing', aliases: ['jest'] },
  { id: 'vitest', label: 'Vitest', category: 'testing', aliases: ['vitest'] },
  {
    id: 'cypress',
    label: 'Cypress',
    category: 'testing',
    aliases: ['cypress'],
  },
  {
    id: 'playwright',
    label: 'Playwright',
    category: 'testing',
    aliases: ['playwright'],
  },
  {
    id: 'unit-testing',
    label: 'Testes automatizados',
    category: 'testing',
    aliases: [
      'unit test',
      'unit tests',
      'unit testing',
      'testes unitarios',
      'testes automatizados',
      'tdd',
      'testes de integracao',
      'integration tests',
      'e2e',
    ],
  },

  { id: 'pandas', label: 'Pandas', category: 'data', aliases: ['pandas'] },
  {
    id: 'machine-learning',
    label: 'Machine Learning',
    category: 'data',
    aliases: [
      'machine learning',
      'aprendizado de maquina',
      'scikit-learn',
      'tensorflow',
      'pytorch',
    ],
  },
  {
    id: 'spark',
    label: 'Spark',
    category: 'data',
    aliases: ['spark', 'pyspark', 'apache spark'],
  },
  { id: 'airflow', label: 'Airflow', category: 'data', aliases: ['airflow'] },
  {
    id: 'power-bi',
    label: 'Power BI',
    category: 'data',
    aliases: ['power bi', 'powerbi'],
  },

  {
    id: 'agile',
    label: 'Metodologias ágeis',
    category: 'practice',
    aliases: ['scrum', 'kanban', 'agile', 'agil', 'metodologias ageis'],
  },
  {
    id: 'clean-architecture',
    label: 'Arquitetura limpa',
    category: 'practice',
    aliases: [
      'clean architecture',
      'arquitetura limpa',
      'clean code',
      'codigo limpo',
      'ddd',
      'domain driven design',
      'hexagonal',
    ],
    exactCaseAliases: ['SOLID'],
  },
  {
    id: 'security',
    label: 'Segurança de aplicações',
    category: 'practice',
    aliases: [
      'owasp',
      'appsec',
      'seguranca da informacao',
      'application security',
      'oauth',
      'jwt',
    ],
  },
];

export const SKILL_IDS: ReadonlySet<string> = new Set(
  SKILL_CATALOG.map((skill) => skill.id),
);

export function findSkill(id: string): SkillDefinition | undefined {
  return SKILL_CATALOG.find((skill) => skill.id === id);
}

export const SKILL_IMPLICATIONS: Readonly<Record<string, readonly string[]>> = {
  typescript: ['javascript'],
  nestjs: ['nodejs', 'typescript'],
  express: ['nodejs'],
  nextjs: ['react'],
  'react-native': ['react'],
  redux: ['react'],
  nuxt: ['vue'],
  angular: ['typescript'],
  spring: ['java'],
  django: ['python'],
  flask: ['python'],
  fastapi: ['python'],
  pandas: ['python'],
  laravel: ['php'],
  rails: ['ruby'],
  flutter: ['dart'],
  postgresql: ['sql'],
  mysql: ['sql'],
  sqlserver: ['sql'],
  oracle: ['sql'],
  jest: ['unit-testing'],
  vitest: ['unit-testing'],
  cypress: ['unit-testing'],
  playwright: ['unit-testing'],
  kubernetes: ['docker'],
};

export function expandSkills(skills: Iterable<string>): string[] {
  const result = new Set<string>();
  const pending = [...skills];
  while (pending.length > 0) {
    const skill = pending.pop()!;
    if (result.has(skill)) continue;
    result.add(skill);
    pending.push(...(SKILL_IMPLICATIONS[skill] ?? []));
  }
  return [...result];
}
