# Promptuary Top Shelf

**top.promptuary.in**: everything buzzing in AI. The first page has every topic, by how much it matters in AI and with the months it was in buzz; `/today` and `/day/:day` rank one day. Counted again every morning. Part of Promptuary (amber). React 19 + Vite 7 + Tailwind v4, static on GitHub Pages. Repo: the-stranded-alien/promptuary-top-shelf. The shell (Settings, Help, search, offline copy) came from Research: a fix in one often belongs in the other.

## The daily run

`.github/workflows/deploy.yml` is scheduled at 08:07, 08:47, 10:11 and 12:17 in India, because GitHub starts scheduled runs late or drops them. The first that starts does the day (about half an hour) and the others stop when the day has its ranking: collect → rank → refresh projects → check → build → commit `data/` → deploy. No AI is involved in this run. It pushes by itself, so **`git pull` before working here and again before pushing**. If Hacker News or 40% of the sources don't answer, nothing is written, the run fails, and yesterday's shelf stays. Missed days are ranked by the next run, up to two back.

- `config/sources.json`: feeds, timezone, sites never linked. `scripts/sources.mjs`: Hacker News, GitHub, Hugging Face, DEV and the feeds, with their minimum votes and a filter for spam.
- `config/topics/*.txt`: the topics, one a line: `Name | other names; other names | What it is.` The syntax of names is explained in `scripts/core.mjs` (`=` keeps capitals, `+` needs a word nearby, `!` before the name means the bare name doesn't count).
- `scripts/core.mjs`: matching, weights, ranking (`RULES`). `scripts/shelf.mjs`: reading and writing `data/`.
- **Two rankings.** `rank()` is one day. `overall()` is the first page: months of attention with a half-life of nine, papers at half, times closeness to AI, times the stars of its projects. It is worked out at build time, never stored.
- `config/guides/*.txt`: what a topic is, and its products (`id | text | other-topic-id; Name = https://… = What it is`), written by AI. `node scripts/links.mjs` opens every link. Topics without a guide use a Wikipedia introduction (`node scripts/wikipedia.mjs`, which article is meant: `config/wikipedia.txt`), always with its credit.
- `scripts/projects.mjs` → `data/projects.jsonl`: GitHub projects with stars and releases. A seventh of the topics is searched again each day. Needs `GITHUB_TOKEN`.
- `scripts/history.mjs` brought in the stories from January 2025 to November 2026, once: Hacker News from 10 points, Hugging Face papers from 5 votes, DEV from 40 reactions. Days before the first file in `data/days` are ranked by the build (`countPast`).
- `data/items/<day>.jsonl` are the stories, `data/days/<day>.json` a day's ranking. `data/report.json` lists sources that failed and names no topic covers.

## The curator

A Claude cloud task runs every day at 09:30 in India and follows `.claude/skills/curate-shelf/SKILL.md`: take out, find, write, publish. **Don't add everything blindly** is the owner's rule: fewer and better.

- `config/curation/hidden.txt` (never shown or counted, everywhere or on one topic), `placed.txt` (stories whose title doesn't name their topic), `topics/<id>.json` (`line`, `now`, `picks`; `now` and `line` disappear after 45 days, `NOW_DAYS`).
- `config/retired.txt`: topics that left. Their lines stay in `config/topics`, and the build writes a page that sends people on.
- **New topics are looked for on every run** (the owner's wish): the review lists names on the rise (`rising()` in `scripts/core.mjs`), `candidates.txt` keeps those that aren't ready, and publishing needs `## New topics` in the log.
- `/skills`, for people who build with AI: `config/skills.txt` (areas, level, why, first pages) and `config/tools.txt`. A skill is always a topic with a guide. What is on the rise there is counted, never written.
- The bar for everything is `LEAST`, `worth()` and `JUNK` in `scripts/core.mjs`. Collecting stays wide and nothing stored is deleted: `loadStories()` leaves out what doesn't pass.
- `npm run review` prepares the day, `npm run review -- <id>` one topic. `npm run curate:publish -- "Curated: …"` (`--dry` to try) is the only way the task publishes: it refuses other files. Its logs are in `data/curator/`.

**Rules**

- **A topic's id (its name as an address) can never change or go away once it was ranked.** `npm run check:data` refuses it. Add names to a topic freely.
- A stored day's ranking is never counted again. (Days before December 2026 aren't stored, so new topics appear in them.)
- Only titles and links are kept, never the text of a story.
- About (`src/pages/About.tsx`) explains the ranking to readers. Change a rule, change the page.

## Adding topics (worth doing every few weeks)

The curator does this too. Look at `uncovered` in `data/report.json`, add a line (and a guide with its products if it matters), then try it: `npm run try -- "A headline"` and `npm run try -- --topic <id>`. An everyday word needs `=` and `+`.

## Layout

Follow `../CLAUDE.md` and the root `promptuary` skill.

- `plugins/shelf.ts`: `virtual:shelf` (the first hundred overall), `/data/today.json` (every topic), `/data/search.json` (products, projects, the strongest stories), `/data/skills.json`, `/data/days/<day>.json`, `/data/topics/<id>.json`, and on build an HTML page per address, `rss.xml`, `sitemap.xml`, `robots.txt`.
- `src/data/shelf.ts`: loading and search. `types.ts`: the shapes both sides use.
- Pages: Home (`/`, with `?q ?group ?month`), Day (`/today`, `/day/:day`, with `?show ?group ?sort ?q`), Skills (`/skills`, with `?level`), `group=skills` on the first two, Topic (`/t/:id`), Following, About.
- `src/components/Spines.tsx` is the shelf of books; `TopicCard.tsx` the cards, smaller further down.
- `src/settings.ts` + `src/context/ThemeContext.tsx`: settings. The script in `index.html` mirrors `applySettings`: keep them in sync.
- `src/sw.js` + `scripts/offline.mjs`: the offline copy. `src/lib/releases.ts`: version and notes, same number as `package.json`. New days and topics are not a release.

## Saved in readers' browsers: these names never change

In localStorage, listed in `src/lib/keys.ts`: `promptuary-top-shelf:settings`, `:library` (and `-unreadable`), `:last-version`, `:last-backup`.

## Checks before calling anything done

`npm run check`, `npm run build`, `npm run test:browser` (real Chrome on that build: the shelf, a topic, saved data, offline, every theme with axe), and a look at 1280 and 390 px, light and dark.
