import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DigestCounts, DigestNight, DigestRow, DigestStatus } from './types.js';

const NIGHT_RE = /^\d{4}-\d{2}-\d{2}$/;

type RawEntry = {
  at: string;
  job: string;
  status: DigestStatus;
  owner: string | null;
  error?: string;
};

function isStatus(v: unknown): v is DigestStatus {
  return v === 'ok' || v === 'retry' || v === 'fail';
}

function parseEntry(line: string): RawEntry | null {
  try {
    const obj: unknown = JSON.parse(line);
    if (typeof obj !== 'object' || obj === null) return null;
    const rec = obj as Record<string, unknown>;
    if (typeof rec.at !== 'string' || typeof rec.job !== 'string' || !isStatus(rec.status)) {
      return null;
    }
    const owner = typeof rec.owner === 'string' ? rec.owner : null;
    const error = typeof rec.error === 'string' ? rec.error : undefined;
    return { at: rec.at, job: rec.job, status: rec.status, owner, error };
  } catch {
    return null;
  }
}

export function readNight(runsDir: string, night: string): DigestNight | null {
  if (!NIGHT_RE.test(night)) return null;
  const filePath = join(runsDir, `${night}.jsonl`);
  if (!existsSync(filePath)) return null;

  const content = readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  const byJob = new Map<string, DigestRow>();
  const counts: DigestCounts = { ok: 0, retry: 0, fail: 0 };
  let badLines = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0) continue;
    const entry = parseEntry(line);
    if (!entry) {
      badLines += 1;
      continue;
    }

    counts[entry.status] += 1;

    const existing = byJob.get(entry.job);
    if (!existing) {
      byJob.set(entry.job, {
        job: entry.job,
        owner: entry.owner,
        runs: 1,
        retries: entry.status === 'retry' ? 1 : 0,
        lastStatus: entry.status,
        lastError: entry.error ?? null,
        firstAt: entry.at,
        lastAt: entry.at,
      });
    } else {
      existing.runs += 1;
      if (entry.status === 'retry') existing.retries += 1;
      existing.owner = entry.owner;
      existing.lastStatus = entry.status;
      if (entry.error !== undefined) existing.lastError = entry.error;
      existing.lastAt = entry.at;
    }
  }

  const rows = [...byJob.values()].sort((a, b) => a.job.localeCompare(b.job));
  return { night, rows, badLines, counts };
}
