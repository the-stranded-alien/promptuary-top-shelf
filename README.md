# Promptuary Top Shelf

[top.promptuary.in](https://top.promptuary.in): what AI and the technology around it is talking about today. Up to a thousand topics in order of buzz, each with its latest stories by date.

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
