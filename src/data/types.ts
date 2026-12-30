/** What plugins/shelf.ts writes and the pages read. */
export interface Headline { title: string; url: string; at: string }
export interface Topic {
  id: string; name: string; group: string; blurb: string;
  /** 0 when nothing was written about it in the last four weeks. */
  rank: number;
  /** Its rank the day before, or 0. */
  before: number;
  weekAgo: number;
  /** 1 to 100: the day's number one is 100. */
  score: number;
  /** This week. */
  stories: number; sites: number;
  spark: number[];
  top?: Headline;
}
export interface Group { id: string; label: string; facet: string }
export interface Meta { day: string; at: string; days: string[]; ranked: number; catalogue: number; stories: number; sources: number; asked: number; failed: string[]; groups: Group[] }
export interface Today { meta: Meta; topics: Topic[] }
/** id, score, stories, sites, rank the day before, headline */
export type DayRow = [string, number, number, number, number, Headline?];
export interface Day { day: string; at: string; topics: DayRow[] }
export type Kind = 'article' | 'paper' | 'project';
export interface Story { title: string; url: string; at: string; kind: Kind; site: string; from: 'hn' | 'repo' | 'hf' | 'model' | 'dev' | 'lab' | 'blog' | 'news' | 'own'; points?: number; comments?: number; talk?: string }
/** `days`: day, rank, score */
export interface TopicFile { id: string; related: string[]; total: number; days: [string, number, number][]; stories: Story[] }
