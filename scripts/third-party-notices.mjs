// Writes public/third-party-notices.txt: licence + licence text for every production dependency.
// Walks node_modules from package.json "dependencies" (run `npm ci` first).
import { readFileSync, writeFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';

const root = process.cwd();
const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const seen = new Map();

// Node-style resolution: nearest node_modules/<name> walking up from `from`.
function locate(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const p = join(dir, 'node_modules', name);
    if (existsSync(join(p, 'package.json'))) return realpathSync(p);
    if (dirname(dir) === dir) return null;
  }
}

function visit(name, from) {
  const dir = locate(name, from);
  if (!dir || seen.has(dir)) return;
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  seen.set(dir, pkg);
  const deps = { ...pkg.dependencies, ...pkg.optionalDependencies };
  for (const dep of Object.keys(deps)) visit(dep, dir);
}

for (const dep of Object.keys(rootPkg.dependencies ?? {})) visit(dep, root);

function licenceOf(p) {
  if (typeof p.license === 'string') return p.license;
  if (p.license?.type) return p.license.type;
  const list = (p.licenses ?? []).map((l) => l.type).join(' OR ');
  return list || 'UNKNOWN';
}

const entries = [...seen]
  .map(([dir, pkg]) => {
    const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
    let text = '';
    if (file) {
      try {
        text = readFileSync(join(dir, file), 'utf8').trim();
      } catch {
        // unreadable: list the package without text
      }
    }
    return { id: `${pkg.name}@${pkg.version}`, licence: licenceOf(pkg), text };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

const rule = '='.repeat(72);
let out = `Brassworth third-party notices\nProduction dependencies and their licences (${entries.length} packages).\n\n`;
for (const e of entries) {
  out += `${rule}\n${e.id} -- ${e.licence}\n${rule}\n${e.text || '(no licence file shipped in the package)'}\n\n`;
}
const cat = join(root, 'src/catalogue/LICENCE.md');
if (existsSync(cat)) {
  out += `${rule}\nBrassworth gear catalogue (src/catalogue) -- ODbL 1.0 / DbCL 1.0\n${rule}\n${readFileSync(cat, 'utf8').trim()}\n`;
}
writeFileSync(join(root, 'public/third-party-notices.txt'), out);
console.log(`Wrote public/third-party-notices.txt (${entries.length} packages, ${Math.round(out.length / 1024)} KB)`);
