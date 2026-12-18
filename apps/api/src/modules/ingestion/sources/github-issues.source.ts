import { Logger } from '@nestjs/common';
import { z } from 'zod';
import type { HttpClient } from '../../../common/http/http-client.js';
import { normalizeForSearch } from '../../../common/text/normalize.js';
import {
  type JobSource,
  type RawJob,
  safeUrl,
  truncate,
} from './job-source.js';

const issueSchema = z.object({
  id: z.number().int(),
  title: z.string().min(1),
  html_url: safeUrl,
  body: z.string().nullish(),
  created_at: z.string(),
  labels: z
    .array(z.union([z.string(), z.object({ name: z.string() })]))
    .default([]),
  pull_request: z.unknown().optional(),
});

const REMOTE_HINTS = ['remoto', 'remote', 'home office', 'anywhere'];

export class GitHubIssuesSource implements JobSource {
  private readonly logger = new Logger(GitHubIssuesSource.name);

  constructor(
    readonly name: string,
    private readonly repository: string,
    private readonly http: HttpClient,
    private readonly token?: string,
  ) {}

  async fetchJobs(): Promise<RawJob[]> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    const payload = await this.http.getJson<unknown>(
      `https://api.github.com/repos/${this.repository}/issues?state=open&per_page=100&sort=created`,
      { headers },
    );
    if (!Array.isArray(payload)) return [];

    const jobs: RawJob[] = [];
    for (const item of payload) {
      const parsed = issueSchema.safeParse(item);
      if (!parsed.success || parsed.data.pull_request) continue;
      const job = this.toRawJob(parsed.data);
      if (job) jobs.push(job);
    }
    this.logger.debug(`${jobs.length} vagas lidas de ${this.repository}`);
    return jobs;
  }

  private toRawJob(issue: z.infer<typeof issueSchema>): RawJob | null {
    const publishedAt = new Date(issue.created_at);
    if (Number.isNaN(publishedAt.getTime())) return null;

    const labels = issue.labels
      .map((label) =>
        GitHubIssuesSource.cleanLabel(
          typeof label === 'string' ? label : label.name,
        ),
      )
      .filter((label) => label.length > 0);
    const { location, rest } = GitHubIssuesSource.splitLocation(issue.title);
    const searchable = normalizeForSearch(`${issue.title} ${labels.join(' ')}`);

    return {
      externalId: String(issue.id),
      title: truncate(rest, 300),
      company: truncate(GitHubIssuesSource.guessCompany(rest), 200),
      location: location ? truncate(location, 200) : null,
      remote: REMOTE_HINTS.some((hint) => searchable.includes(hint)),
      url: issue.html_url,
      description: issue.body ?? '',
      descriptionFormat: 'markdown',
      publishedAt,
      tags: labels,
    };
  }

  static splitLocation(title: string): {
    location: string | null;
    rest: string;
  } {
    const match = /^\s*\[([^\]]{1,100})\]\s*(.*)$/.exec(title);
    if (!match) return { location: null, rest: title.trim() };
    return { location: match[1].trim(), rest: match[2].trim() || title.trim() };
  }

  static cleanLabel(label: string): string {
    return label
      .slice(0, 100)
      .replace(
        /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}\s]+/u,
        '',
      )
      .trim();
  }

  static guessCompany(title: string): string {
    const match =
      /(?:\s@\s?|\s(?:na|no|at|em)\s)([^@\-|–]+?)\s*(?:[-|–].*)?$/i.exec(
        title.slice(0, 300),
      );
    return match?.[1]?.trim() || 'Não informado';
  }
}
