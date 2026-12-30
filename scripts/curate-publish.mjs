/** The curator's only way to publish: npm run curate:publish -- "Curated: …". Refuses files it may not touch, dead links and failed checks. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dayIn } from './core.mjs';

const stop = (m) => { console.error(`Not published. ${m}`); process.exit(1); };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
const run = (cmd, ...a) => { try { execFileSync(cmd, a, { stdio: 'inherit' }); } catch { stop(`“${cmd} ${a.join(' ')}” failed.`); } };
const dry = process.argv.includes('--dry'), message = process.argv.slice(2).find((a) => !a.startsWith('--')), today = dayIn(new Date().toISOString(), 'Asia/Kolkata');
if (!message || !/^Curated: .{8,90}$/.test(message)) stop('Give a message such as "Curated: fewer weak projects, new pages for MCP and Qwen".');

const MAY = /^(config\/curation\/(hidden|placed|candidates)\.txt|config\/curation\/topics\/[a-z0-9-]+\.json|config\/(topics|guides)\/[a-z]+\.txt|config\/(retired|skills|tools)\.txt|data\/curator\/\d{4}-\d\d-\d\d\.md)$/;
const changed = git('status', '--porcelain', '-uall', '-z').split('\0').filter(Boolean).map((l) => l.slice(3));
if (!changed.length) stop('Nothing changed, which is fine.');
const not = changed.filter((f) => !MAY.test(f));
if (not.length) stop(`These files aren't the curator's to change: ${not.join(', ')}`);
if (!changed.includes(`data/curator/${today}.md`)) stop(`Write the log first: data/curator/${today}.md`);

if (!/^## New topics\s*\n+\S/m.test(readFileSync(`data/curator/${today}.md`, 'utf8'))) stop('The log has no part “## New topics”: which searches you did, and for each name added, waiting or turned down, why.');

const lines = (file, sign) => git('diff', 'HEAD', '-U0', '--', file).split('\n').filter((l) => l.startsWith(sign) && !l.startsWith(sign.repeat(3)) && l.slice(1).trim() && !l.startsWith(`${sign}#`)).map((l) => l.slice(1));
const names = (sign) => lines('config/topics', sign).map((l) => l.split(' | ')[0].replace(/^!/, ''));
const gone = names('-').filter((n) => !names('+').includes(n)), fresh = names('+').filter((n) => !names('-').includes(n));
if (gone.length) stop(`A topic's name can't be changed or deleted: ${gone.join(', ')}. Use config/retired.txt.`);
if (fresh.length > 5) stop(`${fresh.length} new topics in one day. Five is the most.`);
if (lines('config/retired.txt', '+').length > 5) stop('More than five topics retired in one day.');

if (lines('config/skills.txt', '+').length > 8 || lines('config/tools.txt', '+').length > 5) stop('At most eight lines changed in config/skills.txt and five in config/tools.txt on one day.');

git('add', '-N', '.');
const links = new Set(changed.filter((f) => /curation\/topics|guides|skills/.test(f)).flatMap((f) => lines(f, '+')).flatMap((l) => l.match(/https?:\/\/[^\s"|;]+/g) ?? []));
const dead = [], unsure = [];
await Promise.all([...links].map(async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; link check)' } });
    if (r.status === 404 || r.status === 410) dead.push(url); else if (!r.ok) unsure.push(`${r.status} ${url}`);
  } catch (e) { if (/ENOTFOUND/.test(e.cause?.code)) dead.push(url); else unsure.push(`${e.cause?.code ?? e.name} ${url}`); }
}));
if (unsure.length) console.log(`Couldn't be opened by a script, so be sure you read them:\n  ${unsure.join('\n  ')}`);
if (dead.length) stop(`Dead links:\n  ${dead.join('\n  ')}`);

run('npm', 'run', '-s', 'check:data');
run('npm', 'run', '-s', 'check');
run('npm', 'run', '-s', 'build');
if (dry) { console.log(`Everything passed: ${changed.length} files, ${links.size} new links. Nothing was pushed.`); process.exit(0); }
run('git', 'add', '--', ...changed);
run('git', 'commit', '-q', '-m', message);
for (let i = 0; ; i++) {
  try { execFileSync('git', ['push', 'origin', 'HEAD:main'], { stdio: 'inherit' }); break; } catch { /* somebody pushed first */ }
  if (i) stop('The push was refused twice.');
  run('git', 'pull', '--rebase', 'origin', 'main');
  run('npm', 'run', '-s', 'build');
}
console.log(`Published ${readFileSync(`data/curator/${today}.md`, 'utf8').length} characters of log and ${changed.length} files.`);
