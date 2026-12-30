# Promptuary Top Shelf

[top.promptuary.in](https://top.promptuary.in): everything buzzing in AI. Over nine hundred topics in order of how much they matter, or day by day since January 2025, each with its products, projects, releases and latest stories.

```bash
npm ci
npm run dev
npm run check          # lint, types, unit tests
npm run build          # checks the data, then builds to dist/
npm run test:browser   # real Chrome on that build
```

The ranking:

```bash
npm run update                         # collect the last three days and rank today
npm run try -- "A headline"            # which topics a headline belongs to
npm run try -- --topic agent-browsers  # the stories a topic has
```

GitHub Actions runs `update` every morning, commits `data/` and deploys. Pushing to `main` checks, builds and deploys. How it works: [About](https://top.promptuary.in/about) and `CLAUDE.md`.
