/** What plugins/shelf.ts writes and the pages read. */
export interface Headline { title: string; url: string; at: string }
export interface Topic {
  id: string; name: string; group: string; blurb: string;
  /** Its place on the whole shelf, whatever the day, and how much it weighs there: the first has 100. */
  place: number; weight: number;
  /** How loud each month was, 0 to 9, against its own loudest. One digit for each of `meta.months`. */
  months: string;
  /** Stories since January 2025, and projects on GitHub. */
  total: number; made: number;
  /** Today's place. 0 when nothing was written about it in the last four weeks. */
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
  /** What changed lately, in one sentence, written by the curator. */
  line?: string;
  /** Something to know when you build with AI. */
  skill?: Level;
}
/** base: everything builds on it. now: in daily use. new: young. */
export type Level = 'base' | 'now' | 'new';
export interface Skill { id: string; level: Level; why: string; start: { name: string; url: string }[] }
export interface SkillsFile { areas: { name: string; skills: Skill[] }[]; tools: Tool[] }
export interface Tool { name: string; repo: string; topic: string; what: string; stars: number; version?: string; url?: string; at?: string }
export interface Group { id: string; label: string; facet: string }
export interface Meta { day: string; at: string; from: string; months: string[]; ranked: number; catalogue: number; stories: number; projects: number; sources: number; asked: number; failed: string[]; curated: number; skills: number; groups: Group[] }
export interface Today { meta: Meta; topics: Topic[] }
/** id, score, stories, sites, rank the day before, headline */
export type DayRow = [string, number, number, number, number, Headline?];
export interface Day { day: string; at: string; topics: DayRow[] }
export type Kind = 'article' | 'paper' | 'project';
export interface Story { title: string; url: string; at: string; kind: Kind; site: string; from: 'hn' | 'repo' | 'hf' | 'model' | 'dev' | 'lab' | 'blog' | 'news' | 'own'; points?: number; comments?: number; talk?: string }
/** Another topic (`id`) or something with its own site (`url`). `lately`: stories in three months. */
export interface Product { id?: string; url?: string; name: string; what: string; lately: number }
export interface Project { name: string; text: string; stars: number; made: string; lang?: string; home?: string; up: number }
export interface Release { project: string; tag: string; name?: string; url: string; at: string }
export interface TopicFile {
  id: string; related: string[]; total: number; first: string;
  /** The week's last day, best rank and highest score. */
  weeks: [string, number, number][];
  best: [string, number]; close: number;
  about: { text: string; from?: string } | null;
  /** Written by the curator on `updated`, each sentence with its source. */
  updated?: string; now?: { text: string; url: string; site: string }[]; picks?: { title: string; url: string; why: string; at: string; site: string }[];
  skill?: Skill & { area: string };
  products: Product[]; projects: Project[]; rising: Project[]; projectCount: number; releases: Release[];
  models: Story[]; papers: Story[]; moments: Story[]; stories: Story[];
}
export interface SearchFile { products: [name: string, url: string, what: string, topic: string][]; projects: [name: string, text: string, stars: number, topic: string][]; stories: [title: string, url: string, day: string, topic: string][] }
