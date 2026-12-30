import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { DigestNight } from '../src/digest/types.js';

function makeTempConfig(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'rig-routes-'));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), content, 'utf8');
  }
  return {
    dir,
    config: {
      adapter: 'shim',
      installed: '2026-10-29T14:06:00+01:00',
      beatEverySeconds: 60,
      runsDir: dir,
    },
  };
}

describe('digest routes', () => {
  it('renders 200 HTML and JSON with identical jobs in the same order', async () => {
    const app = createApp({
      adapter: 'shim',
      installed: '2026-10-29T14:06:00+01:00',
      beatEverySeconds: 60,
      runsDir: 'runs',
    });

    const htmlRes = await app.request('/digest/2026-10-28');
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();

    const jsonRes = await app.request('/api/digest/2026-10-28');
    expect(jsonRes.status).toBe(200);
    const data = (await jsonRes.json()) as DigestNight;

    expect(data.rows.map((r) => r.job)).toEqual([
      'digest/render',
      'fixtures/refresh',
      'lane/sync',
      'notes/backup',
      'rig/rotate-logs',
    ]);
    expect(data.badLines).toBe(1);

    let lastPos = -1;
    for (const row of data.rows) {
      const pos = html.indexOf(`<td>${row.job}</td>`);
      expect(pos).toBeGreaterThan(lastPos);
      lastPos = pos;
    }
    expect(html).toContain('—');
    expect(html).toContain('1 unparseable line skipped');
  });

  it('returns 404 for a night with no file on both HTML and JSON routes', async () => {
    const { dir, config } = makeTempConfig({});
    try {
      const app = createApp(config);
      expect((await app.request('/digest/2026-10-20')).status).toBe(404);
      expect((await app.request('/api/digest/2026-10-20')).status).toBe(404);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('renders "nothing ran" for an empty night file', async () => {
    const { dir, config } = makeTempConfig({ '2026-10-30.jsonl': '' });
    try {
      const app = createApp(config);
      const htmlRes = await app.request('/digest/2026-10-30');
      expect(htmlRes.status).toBe(200);
      expect(await htmlRes.text()).toContain('nothing ran');

      const jsonRes = await app.request('/api/digest/2026-10-30');
      expect(jsonRes.status).toBe(200);
      expect(((await jsonRes.json()) as DigestNight).rows).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('counts a bad line without throwing on both HTML and JSON routes', async () => {
    const { dir, config } = makeTempConfig({
      '2026-10-31.jsonl': [
        '{"at":"2026-10-31T23:00:00+01:00","job":"alpha","status":"ok","owner":null}',
        '{not valid json',
      ].join('\n'),
    });
    try {
      const app = createApp(config);
      const htmlRes = await app.request('/digest/2026-10-31');
      expect(htmlRes.status).toBe(200);
      const html = await htmlRes.text();
      expect(html).toContain('alpha');
      expect(html).toContain('1 unparseable line skipped');

      const jsonRes = await app.request('/api/digest/2026-10-31');
      expect(jsonRes.status).toBe(200);
      const data = (await jsonRes.json()) as DigestNight;
      expect(data.badLines).toBe(1);
      expect(data.rows).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('links nights on disk from the status board with ok / retry / fail counts', async () => {
    const app = createApp({
      adapter: 'shim',
      installed: '2026-10-29T14:06:00+01:00',
      beatEverySeconds: 60,
      runsDir: 'runs',
    });
    const res = await app.request('/');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('href="/digest/2026-10-28"');
    expect(html).toContain('href="/digest/2026-10-27"');
    expect(html).toContain('ok ·');
    expect(html).toContain('retry ·');
    expect(html).toContain('fail');
  });
});
