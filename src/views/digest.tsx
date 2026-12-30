import type { DigestNight } from '../digest/types.js';

export function DigestPage({ digest }: { digest: DigestNight }) {
  return (
    <>
      <p>
        <a href="/">← status</a>
      </p>
      <h1>digest · {digest.night}</h1>
      {digest.badLines > 0 && (
        <p class="warn">
          {digest.badLines} unparseable {digest.badLines === 1 ? 'line' : 'lines'} skipped
        </p>
      )}
      {digest.rows.length === 0 ? (
        <p class="mute">nothing ran</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>job</th>
              <th>owner</th>
              <th>runs</th>
              <th>retries</th>
              <th>last status</th>
              <th>last error</th>
              <th>first</th>
              <th>last</th>
            </tr>
          </thead>
          <tbody>
            {digest.rows.map((row) => {
              const highRetries = row.retries >= 3;
              const isFail = row.lastStatus === 'fail';
              return (
                <tr>
                  <td>{row.job}</td>
                  <td class={row.owner ? undefined : 'mute'}>{row.owner ?? '—'}</td>
                  <td>{row.runs}</td>
                  <td class={highRetries ? 'warn' : undefined}>{row.retries}</td>
                  <td class={isFail ? 'warn' : undefined}>{row.lastStatus}</td>
                  <td class={row.lastError ? 'warn' : 'mute'}>{row.lastError ?? '—'}</td>
                  <td>{row.firstAt}</td>
                  <td>{row.lastAt}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
