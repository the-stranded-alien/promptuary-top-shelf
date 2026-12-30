/** Opens every product link in config/guides and says which don't work: node scripts/links.mjs */
import { get } from './net.mjs';
import { loadGuides, loadTopics } from './catalogue.mjs';
const urls = [...new Set([...loadGuides(loadTopics()).values()].flatMap((g) => g.products.flatMap((p) => p.url ?? [])))], bad = [];
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let u; (u = urls.pop());) {
    const r = await get(u, { tries: 2, wait: 1500, timeout: 20000 }).catch((e) => ({ ok: false, status: e.message }));
    if (!r.ok) bad.push(`${r.status} ${u}`); else if (new URL(r.url).hostname.replace(/^www\./, '') !== new URL(u).hostname.replace(/^www\./, '')) bad.push(`moved ${u} → ${r.url.slice(0, 90)}`);
  }
}));
console.log(bad.sort().join('\n') || 'Every link works');
