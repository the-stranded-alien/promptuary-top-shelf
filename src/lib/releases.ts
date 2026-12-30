/** Release notes, newest first (Settings → Versions, and once after an update). The first entry is the shipped version. */
export interface Release { version: string; date: string; title: string; notes: string[] }

export const RELEASES: Release[] = [
  {
    version: '0.5.0',
    date: '2026-12-30',
    title: 'Skills to know',
    notes: [
      'A new page, Skills: what to know when you build with AI, why, and where to start.',
      'It opens with the skills and technology on the rise this week, and new versions of the tools to know.',
      'Press Skills to know under the search to see only those topics, on any day.',
      'New topics are now looked for every morning. The first one is Code Mode.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-30',
    title: 'Fewer and better',
    notes: [
      'A story now needs real interest before it is shown, and thousands of weak stories and projects are gone.',
      'The biggest topics say what matters now, with a source for every sentence, and what is worth your time.',
      'About 350 topics that had little to do with AI, or little to read, have left the shelf.',
      'From now on AI goes through the shelf every morning: it takes out what is useless and adds what is missing.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-30',
    title: 'Pickers that belong here',
    notes: [
      'The month list and the calendar now look like the rest of Top Shelf in every theme, and work with the keyboard.',
      'The calendar jumps straight to any month since January 2025.',
      'The shelf is counted at eight every morning in India.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-30',
    title: 'Everything on one shelf',
    notes: [
      'A new first page: every topic in order of how much it matters in AI, whatever the day, and when each was in buzz.',
      'One search finds topics, products, projects and stories.',
      'A topic now has everything on it: what it is, products, GitHub projects, new releases, models, papers and key moments.',
      'Two years of history: go back to any day since 1 January 2025.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-30',
    title: 'The first version',
    notes: [
      'Up to a thousand topics in AI and the technology around it, in order of buzz, counted again every morning.',
      'Open a topic for its latest stories by date, how its buzz has moved, and what it belongs with.',
      'Go back to any day since 1 December 2026, or look only at what is climbing.',
      'Follow topics to see what is new since you last looked. Nothing about you leaves your browser.',
    ],
  },
];
export const APP_VERSION = RELEASES[0].version;
