import { Link } from 'react-router-dom';
import type { JobSummary, MatchResult } from '../api/types';
import { describeJob, formatDate } from '../lib/format';
import { ScoreBadge } from './ScoreBadge';
import { SkillChips } from './SkillChips';

interface JobCardProps {
  job: JobSummary;
  match?: MatchResult;
}

export function JobCard({ job, match }: JobCardProps) {
  return (
    <article className="card job-card">
      <div className="job-card-header">
        <div>
          <h3>
            <Link to={`/vagas/${job.id}`}>{job.title}</Link>
          </h3>
          <p className="muted">{describeJob(job)}</p>
        </div>
        {match && <ScoreBadge score={match.score} />}
      </div>
      <SkillChips skills={job.skills} />
      <p className="meta">
        Publicada em {formatDate(job.publishedAt)} · via {job.source}
      </p>
    </article>
  );
}
