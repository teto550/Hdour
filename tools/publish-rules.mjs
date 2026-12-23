// Publishes firestore.rules to Firebase from GitHub Actions (main only). No key is stored anywhere: GitHub proves who it is to Google
// (Workload Identity, set up once with teto550/hdour tools/setup-rules-publish.sh) and gets a short-lived token of the account
// `rules-publisher`, whose only role is "Firebase Rules Admin".
// Safety: it first reads the live rules. If they are not a version of this repository's file (somebody edited them in the Firebase console), it stops
// instead of overwriting them. Run the workflow by hand with "force" to publish anyway.
// Undo: Firebase console -> Firestore -> Rules shows every published version and can restore it.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const { PROJECT, TOKEN, FORCE } = process.env;
const FILE = 'firestore.rules';
const base = 'https://firebaserules.googleapis.com/v1';
const release = `projects/${PROJECT}/releases/cloud.firestore`;
const api = async (path, method = 'GET', body) => {
  const res = await fetch(`${base}/${path}`, { method, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { throw new Error(`${method} ${path}: ${res.status} ${json.error?.message || ''}`); }
  return json;
};
const same = (s) => s.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim();
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6 });

const wanted = readFileSync(FILE, 'utf8');
const liveName = (await api(release)).rulesetName;
const live = (await api(liveName)).source.files.map((f) => f.content).join('\n');
if (same(live) === same(wanted)) {
  console.log('The live rules are already this version. Nothing to publish.');
  process.exit(0);
}
const known = git('log', '--format=%h', '--', FILE).trim().split('\n').find((c) => {
  try { return same(git('show', `${c}:${FILE}`)) === same(live); } catch { return false; }
});
console.log(known ? `The live rules are the version of commit ${known}.` : 'The live rules are not a version of this file.');
if (!known && FORCE !== 'true') {
  console.log('::error title=Rules not published::The live rules were edited outside this repository, so they were left as they are.');
  process.exit(1);
}
const made = await api(`projects/${PROJECT}/rulesets`, 'POST', { source: { files: [{ name: FILE, content: wanted }] } });
await api(release, 'PATCH', { release: { name: release, rulesetName: made.name } });
if ((await api(release)).rulesetName !== made.name) { throw new Error('the new rules did not become the live ones'); }
console.log(`Published. Before: ${liveName}\nNow:    ${made.name}`);
