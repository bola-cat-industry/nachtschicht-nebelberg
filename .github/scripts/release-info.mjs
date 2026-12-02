// Reads the current version and its release notes for the release workflow.
//
// Source of truth: package.json (version) and CHANGELOG.md (Keep a Changelog
// format, sections like "## [1.2.0] - 2026-12-02"). Fails loudly when they do
// not match, so a half-baked release never happens.
//
// Inputs (env):  PACKAGES  space separated package.json paths
//                CHANGELOG path to CHANGELOG.md
// Outputs:       version=<x.y.z> in $GITHUB_OUTPUT, notes in release-notes.md

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

// GitHub Actions treats log lines starting with "::" as commands. So changelog
// text only goes into release-notes.md, never into the log, and error messages
// are escaped as GitHub documents it.
function escapeCommandData(text) {
  return String(text).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

function fail(message) {
  console.error(`::error::${escapeCommandData(message)}`);
  process.exit(1);
}

const packages = (process.env.PACKAGES ?? '').split(/\s+/).filter(Boolean);
if (packages.length === 0) fail('PACKAGES is empty.');

const versions = packages.map((path) => ({ path, version: JSON.parse(readFileSync(path, 'utf8')).version }));
const version = versions[0].version;
if (versions.some((v) => v.version !== version)) {
  fail(`Versions differ: ${versions.map((v) => `${v.path}=${v.version}`).join(', ')}`);
}
// Plain SemVer only, so nothing unexpected ends up in tag names or commands.
if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`Invalid version: ${version}`);

const changelogPath = process.env.CHANGELOG;
if (!changelogPath) fail('CHANGELOG is not set.');
const lines = readFileSync(changelogPath, 'utf8').split(/\r?\n/);

const headingRe = /^## \[(\d+\.\d+\.\d+)\](?: - (\d{4}-\d{2}-\d{2}))?\s*$/;
const start = lines.findIndex((l) => headingRe.exec(l)?.[1] === version);
if (start === -1) fail(`CHANGELOG has no section for ${version}.`);
const date = headingRe.exec(lines[start])[2];
let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
if (end === -1) end = lines.length;

// Shift "### Neu" to "## Neu" so the release page reads naturally.
const body = lines
  .slice(start + 1, end)
  .map((l) => l.replace(/^### /, '## '))
  .join('\n')
  .trim();
if (!/^- /m.test(body)) fail(`CHANGELOG section for ${version} has no entries.`);

const repo = process.env.GITHUB_REPOSITORY ?? 'bola-cat-industry/nachtschicht-nebelberg';
const notes = [
  date ? `Veröffentlicht am ${new Date(`${date}T12:00:00Z`).toLocaleDateString('de-DE')}.` : null,
  '',
  body,
  '',
  '## Herunterladen und hosten',
  '',
  'Zum Mitspielen brauchst du nichts davon, nur den Einladungslink von der Person, die hostet.',
  '',
  `Zum Selbst-Hosten unten **Source code (zip)** laden, entpacken und der [Anleitung im README](https://github.com/${repo}/blob/v${version}/README.md#herunterladen-und-starten) folgen.`,
  '',
]
  .filter((l) => l !== null)
  .join('\n');

writeFileSync('release-notes.md', notes);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
// Only checked values go to the log.
console.log(`Version ${version}, notes written to release-notes.md`);
