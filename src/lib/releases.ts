/** Release notes, newest first (Settings → Versions, and once after an update). The first entry is the shipped version. */
export interface Release { version: string; date: string; title: string; notes: string[] }

export const RELEASES: Release[] = [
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
