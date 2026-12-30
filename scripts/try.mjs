/** node scripts/try.mjs "a headline"  says which topics it's about. node scripts/try.mjs --topic <id>  lists a topic's newest stories. */
import { loadStories, match } from './shelf.mjs';
const [a, b] = process.argv.slice(2);
if (a === '--topic') for (const s of loadStories().filter((x) => x.topics.includes(b)).sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, 40)) console.log(s.at.slice(0, 10), s.from.padEnd(5), s.title);
else console.log(match(a ?? '').join('\n') || 'No topic');
