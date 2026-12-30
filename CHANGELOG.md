# Changelog

Readers see the short version of this in Settings → Versions (`src/lib/releases.ts`). New days and topics are not a release.

## 0.5.0 (2026-12-30)

- `/skills`: what someone who builds with AI should know (`config/skills.txt`), tools to know with their newest version (`config/tools.txt`), and what is on the rise this week. A chip "Skills to know" on both views, and "Why learn it" on the topic itself.
- The curator looks for new topics on every run: `npm run review` lists names that many places suddenly use, `config/curation/candidates.txt` keeps those that aren't ready, and `curate:publish` wants a "New topics" part in the log.
- New topic: Code Mode. Nine more topics written, and thirteen guides. LoRa radio no longer counts as LoRA.
- A deploy that failed can be run again.

## 0.4.0 (2026-12-30)

- A quality bar (`LEAST`, `worth()` in `scripts/core.mjs`): 10 votes for Hacker News (25 for Show HN, 60 for Ask HN and videos) and Hugging Face papers, 25 on DEV, 300 stars for a repository in the news, 500 for a project. No repackaged models, jailbreaks or ways around payment.
- 354 topics left the shelf (`config/retired.txt`); their addresses send people on.
- A curator: `config/curation/` (hidden and placed stories, "What matters now" and "Worth your time"), `npm run review`, `npm run curate:publish`, and the skill `curate-shelf` for the daily Claude task.
- Shorter lists on a topic; releases only from its best-known projects, without test versions.

## 0.3.0 (2026-12-30)

- Our own dropdown and date picker (`Select`, `DayPicker`, from `brand/templates/pickers`) in place of the browser's.
- The daily run moved to 08:00 in India, with a second at 10:00 that works only when the first didn't.

## 0.2.0 (2026-12-30)

- A new first page: all topics (now about 1,270) by how much they matter in AI, with the months each was in buzz. The view by day moved to `/today`.
- One search over topics, products, projects and stories, and a choice of month.
- Topic pages with an explanation, products, GitHub projects (most starred, new and rising), releases, models, papers and key moments.
- Two years of stories, back to 1 January 2025. Days before 1 December 2026 are ranked at build time.
- A daily refresh of GitHub projects.

## 0.1.0 (2026-12-30)

- First version: about 1,100 topics, ranked by buzz every day from 1 December 2026 on, from 170 sources.
- Top 100, 200, 500 or 1000, by kind, by name, by day, or by what is climbing.
- A page for each topic: its stories by date, its buzz by day, and related topics.
- Following with new stories marked, backup, themes, offline copy, RSS.
- A daily run in GitHub Actions that collects, ranks, commits and deploys.
