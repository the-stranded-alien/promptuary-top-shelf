# Promptuary Top Shelf

**top.promptuary.in**: what AI and the technology around it is talking about, up to a thousand topics ranked by buzz, counted again every morning. Part of Promptuary (amber). React 19 + Vite 7 + Tailwind v4, static on GitHub Pages. Repo: the-stranded-alien/promptuary-top-shelf. The shell (Settings, Help, search, offline copy) came from Research: a fix in one often belongs in the other.

## The daily run

`.github/workflows/deploy.yml` runs at about 05:47 in India: collect → rank → check → build → commit `data/` → deploy. **No AI is involved.** It pushes by itself, so **`git pull` before working here and again before pushing**. If Hacker News or 40% of the sources don't answer, nothing is written, the run fails, and yesterday's shelf stays. Missed days are ranked by the next run, up to two back.

- `config/sources.json`: feeds, timezone, sites never linked. `scripts/sources.mjs`: Hacker News, GitHub, Hugging Face, DEV and the feeds, with their minimum votes and a filter for spam.
- `config/topics/*.txt`: the topics, one a line: `Name | other names; other names | What it is.` The syntax of names is explained in `scripts/core.mjs` (`=` keeps capitals, `+` needs a word nearby, `!` before the name means the bare name doesn't count).
- `scripts/core.mjs`: matching, weights, ranking (`RULES`). `scripts/shelf.mjs`: reading and writing `data/`.
- `data/items/<day>.jsonl` are the stories, `data/days/<day>.json` a day's ranking. `data/report.json` lists sources that failed and names no topic covers.

**Rules**

- **A topic's id (its name as an address) can never change or go away once it was ranked.** `npm run check:data` refuses it. Add names to a topic freely.
- A past day's ranking is never counted again.
- Only titles and links are kept, never the text of a story.
- About (`src/pages/About.tsx`) explains the ranking to readers. Change a rule, change the page.

## Adding topics (worth doing every few weeks)

New names don't appear by themselves. Look at `uncovered` in `data/report.json`, add a line, then try it: `npm run try -- "A headline"` and `npm run try -- --topic <id>`. An everyday word needs `=` and `+`.

## Layout

Follow `../CLAUDE.md` and the root `promptuary` skill.

- `plugins/shelf.ts`: `virtual:shelf` (today's first hundred), `/data/today.json`, `/data/days/<day>.json`, `/data/topics/<id>.json`, and on build an HTML page per address, `rss.xml`, `sitemap.xml`, `robots.txt`.
- `src/data/shelf.ts`: loading and search. `types.ts`: the shapes both sides use.
- Pages: Home (`/`, `/day/:day`, with `?show ?group ?sort ?q`), Topic (`/t/:id`), Following, About.
- `src/components/Spines.tsx` is the shelf of books; `TopicCard.tsx` the cards, smaller further down.
- `src/settings.ts` + `src/context/ThemeContext.tsx`: settings. The script in `index.html` mirrors `applySettings`: keep them in sync.
- `src/sw.js` + `scripts/offline.mjs`: the offline copy. `src/lib/releases.ts`: version and notes, same number as `package.json`. New days and topics are not a release.

## Saved in readers' browsers: these names never change

In localStorage, listed in `src/lib/keys.ts`: `promptuary-top-shelf:settings`, `:library` (and `-unreadable`), `:last-version`, `:last-backup`.

## Checks before calling anything done

`npm run check`, `npm run build`, `npm run test:browser` (real Chrome on that build: the shelf, a topic, saved data, offline, every theme with axe), and a look at 1280 and 390 px, light and dark.
