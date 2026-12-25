import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(__dirname, '../..');

export interface Report {
  /** File name without extension. */
  name: string;
  title: string;
  passed: boolean;
  summary: string;
  columns: string[];
  rows: string[][];
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

/** Writes reports/<name>.html for people and reports/<name>.json for tools. */
export function writeReport(report: Report): string {
  const { name, title, passed, summary, columns, rows } = report;
  const cells = (tag: string, values: string[]) =>
    values.map((value) => `<${tag}>${escapeHtml(value)}</${tag}>`).join('');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; margin: 2rem; color: #1f2933; }
  .result { font-weight: 600; color: ${passed ? '#176b3a' : '#a61b1b'}; }
  table { border-collapse: collapse; width: 100%; margin-top: 1rem; }
  th, td { border: 1px solid #cbd2d9; padding: .5rem; text-align: left; vertical-align: top;
           white-space: pre-wrap; overflow-wrap: anywhere; }
  th { background: #f0f4f8; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p class="result">${passed ? 'PASSED' : 'FAILED'}</p>
<p>${escapeHtml(summary)}</p>
<table><thead><tr>${cells('th', columns)}</tr></thead>
<tbody>${rows.map((row) => `<tr>${cells('td', row)}</tr>`).join('\n')}</tbody></table>
<p>Generated ${new Date().toISOString()}</p>
</body>
</html>
`;
  const directory = path.join(ROOT, 'reports');
  mkdirSync(directory, { recursive: true });
  const file = path.join(directory, `${name}.html`);
  writeFileSync(file, html);
  writeFileSync(path.join(directory, `${name}.json`), `${JSON.stringify(report, null, 2)}\n`);
  return path.relative(ROOT, file);
}
