import { Link } from 'react-router-dom';
import { count, fmtDay, GROUPS, meta } from '../data/shelf';
import { useTitle } from '../lib/title';
import { Rss } from '../icons';

const STEPS: [string, string][] = [
  ['Collect', `Every morning at eight in India a script asks ${meta.sources} sources what was posted: Hacker News, GitHub, Hugging Face, DEV, and the blogs and news sites of labs, engineers and reporters. The past, back to January 2025, came from Hacker News, Hugging Face and DEV.`],
  ['Sort', `It looks for ${meta.catalogue.toLocaleString('en-GB')} topics in the headlines, and in the descriptions of ${meta.projects.toLocaleString('en-GB')} GitHub projects, by the names people use for them. One story can belong to several.`],
  ['Leave out', 'A story needs a minimum of votes, and a project of stars. Copies, tricks to get around limits and advertising are left out.'],
  ['Curate', `Then AI (Claude) goes through what is new. It takes out what is useless or in the wrong place, looks on the web for what the sources missed, looks for new topics, reads the best pages, and writes what matters now. So far it has done that for ${count(meta.curated, 'topic')}, the biggest first.`],
];
const OVERALL: [string, string][] = [
  ['Attention', 'Each story counts by where it was found and how many people voted for it. Papers count half. The months are added up so that one loud month can\'t beat a topic that keeps coming back, and a month counts half as much for every nine months that pass.'],
  ['Projects', 'The more stars the projects on a topic have, the more it counts: up to about half as much again.'],
  ['Closeness to AI', 'Agents, models and techniques count in full. For everything else it depends on how many of its headlines are about AI. That is why Linux stands below topics that get far less attention.'],
];
const DAILY: [string, string][] = [
  ['Weigh', 'A story\'s weight halves every two and a half days. The second story from the same place counts half, the third a third, so nobody can push a topic up alone.'],
  ['Compare', 'A topic rises when it gets more attention than it usually does, and when many different places write about it. AI topics count in full, and the technology around them a little less.'],
  ['Order', "The day's number one has 100 points, and the others are measured against it."],
];
const Steps = ({ list }: { list: [string, string][] }) => <div className="steps"><ol>{list.map(([h, b]) => <li key={h}><h3>{h}</h3><p>{b}</p></li>)}</ol></div>;

export default function About() {
  useTitle('About');
  return (
    <div>
      <header className="band">
        <div className="shell pt-11 pb-10 grid gap-4 justify-items-start">
          <h1 className="page-h">How the shelf is filled</h1>
          <p className="text-[18px] leading-relaxed text-ink-2 max-w-[64ch]">Everything AI is talking about, in one place: what each topic is, who makes it, what was released, and what was written. See it all in order of how much it matters, or go through it day by day.</p>
          <a href="/rss.xml" className="btn"><Rss size={16} /> Follow with RSS</a>
        </div>
      </header>
      <div className="shell max-w-[860px] py-12 space-y-14">
        <section aria-labelledby="how">
          <h2 id="how" className="sub-h">Where it comes from</h2>
          <Steps list={STEPS} />
        </section>
        <section aria-labelledby="overall">
          <h2 id="overall" className="sub-h">How everything is ordered</h2>
          <Steps list={OVERALL} />
        </section>
        <section aria-labelledby="daily">
          <h2 id="daily" className="sub-h">How a day is ordered</h2>
          <Steps list={DAILY} />
        </section>
        <section aria-labelledby="ai" className="about-text">
          <h2 id="ai" className="sub-h">What AI does here</h2>
          <p>It doesn't decide the order: that's counted by plain scripts, which anyone can read on <a href="https://github.com/the-stranded-alien/promptuary-top-shelf" target="_blank" rel="noopener">GitHub<span className="sr-only"> (opens in a new tab)</span></a>. It does decide what's left out, and it writes the descriptions, the lists of products, What matters now and Worth your time. It has to read a page before it writes about it, and to link the source of every sentence. No person checks each text before it appears, so follow the link when it matters. Some introductions come from Wikipedia, and say so. The site is made by <a href="https://guptasahil.in" target="_blank" rel="noopener">Sahil Gupta<span className="sr-only"> (opens in a new tab)</span></a>.</p>
        </section>
        <section aria-labelledby="skills" className="about-text">
          <h2 id="skills" className="sub-h">How skills are chosen</h2>
          <p><Link to="/skills">Skills</Link> has {meta.skills} topics that someone who builds with AI should know. AI chooses them, and looks every day whether one should be added or has had its time. A skill has to be something you can learn and use, that many teams work with or are starting to, and it needs a good first page that is free to read. How far a skill is on the rise is counted, like everything else here. The tools were chosen the same way, and nobody pays to be on the list.</p>
        </section>
        <section aria-labelledby="limits" className="about-text">
          <h2 id="limits" className="sub-h">What it can get wrong</h2>
          <ul>
            <li>Buzz isn't importance, and it isn't truth. A headline can be a rumour or a claim. Open the story before you believe it.</li>
            <li>Topics are found by words, so a story sometimes lands under the wrong one until it's taken out.</li>
            <li>The sources are mostly in English and mostly read by programmers. X, Reddit and LinkedIn aren't counted, because they don't let a script read them freely.</li>
            <li>AI can misread a page or leave out something good. Each text shows the day it was written, and What matters now disappears when it's older than 45 days.</li>
            <li>A list of products is never complete, and the newest ones may be missing until they are added.</li>
            <li>Only known topics are on the shelf. A brand-new name appears once it has been added, usually within a few days.</li>
            <li>The site opened on {fmtDay('2026-12-30')}. The days before that were counted afterwards, with the votes stories have now and fewer sources. Every day since is kept as it was counted.</li>
            <li>Stories from Promptuary's own sites are shown, and never counted.</li>
          </ul>
        </section>
        <section aria-labelledby="today" className="about-text">
          <h2 id="today" className="sub-h">Today's count</h2>
          <p>{count(meta.stories, 'story', 'stories')} since January 2025, and {count(meta.projects, 'project')}. {count(meta.ranked, 'topic')} are on today's shelf. Counted {new Date(meta.at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}, your time.{meta.failed.length > 0 && ` ${count(meta.failed.length, 'source')} didn't answer: ${meta.failed.slice(0, 8).join(', ')}${meta.failed.length > 8 ? ' and others' : ''}.`}</p>
        </section>
        <section aria-labelledby="kinds">
          <h2 id="kinds" className="sub-h">Kinds of topic</h2>
          <ul className="related is-row">{GROUPS.map((g) => <li key={g.id} className={`f-${g.facet}`}><Link to={`/?group=${g.id}`}>{g.label}</Link></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
