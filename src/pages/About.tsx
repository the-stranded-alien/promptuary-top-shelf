import { Link } from 'react-router-dom';
import { count, fmtDay, GROUPS, meta } from '../data/shelf';
import { useTitle } from '../lib/title';
import { Rss } from '../icons';

const STEPS: [string, string][] = [
  ['Collect', `Every morning a script asks ${meta.sources} sources what was posted: Hacker News, GitHub, Hugging Face, DEV, and the blogs and news sites of labs, engineers and reporters.`],
  ['Sort', `It looks for ${meta.catalogue.toLocaleString('en-GB')} topics in the headlines, by the names people use for them. A story can belong to several.`],
  ['Weigh', 'Each story gets a weight from where it was found and how many people voted for it. The weight halves every two and a half days. The second story from the same place counts half, the third a third, so nobody can push a topic up alone.'],
  ['Compare', "A topic rises when it gets more attention than it usually does, and when many different places write about it. AI topics count in full, and the technology around them a little less."],
  ['Order', "The topics are put in order. The day's number one has 100 points, and the others are measured against it."],
];

export default function About() {
  useTitle('About');
  return (
    <div>
      <header className="band">
        <div className="shell pt-11 pb-10 grid gap-4 justify-items-start">
          <h1 className="page-h">How the shelf is filled</h1>
          <p className="text-[18px] leading-relaxed text-ink-2 max-w-[64ch]">Everyone in technology talks about something else every week. This page counts it: which topics get the most attention today, which are climbing, and what was written about each.</p>
          <a href="/rss.xml" className="btn"><Rss size={16} /> Follow with RSS</a>
        </div>
      </header>
      <div className="shell max-w-[860px] py-12 space-y-14">
        <section aria-labelledby="how">
          <h2 id="how" className="sub-h">How the ranking is counted</h2>
          <div className="steps"><ol>{STEPS.map(([h, b]) => <li key={h}><h3>{h}</h3><p>{b}</p></li>)}</ol></div>
        </section>
        <section aria-labelledby="ai" className="about-text">
          <h2 id="ai" className="sub-h">What AI does here</h2>
          <p>Nothing in the ranking: it's a plain script that counts, and anyone can read it on <a href="https://github.com/the-stranded-alien/promptuary-top-shelf" target="_blank" rel="noopener">GitHub<span className="sr-only"> (opens in a new tab)</span></a>. The list of topics and the one-line descriptions were written by AI. The site is made by <a href="https://guptasahil.in" target="_blank" rel="noopener">Sahil Gupta<span className="sr-only"> (opens in a new tab)</span></a>.</p>
        </section>
        <section aria-labelledby="limits" className="about-text">
          <h2 id="limits" className="sub-h">What it can get wrong</h2>
          <ul>
            <li>Buzz isn't importance, and it isn't truth. A headline can be a rumour or a claim. Open the story before you believe it.</li>
            <li>Topics are found by words, so a story sometimes lands under the wrong one.</li>
            <li>The sources are mostly in English and mostly read by programmers. X, Reddit and LinkedIn aren't counted, because they don't let a script read them freely.</li>
            <li>Only known topics are on the shelf. A brand-new name appears once it has been added.</li>
            <li>The site opened on {fmtDay('2026-12-30')}. The days before that were counted afterwards, with the votes stories had by then. Every day since is kept as it was counted.</li>
            <li>Stories from Promptuary's own sites are shown, and never counted.</li>
          </ul>
        </section>
        <section aria-labelledby="today" className="about-text">
          <h2 id="today" className="sub-h">Today's count</h2>
          <p>{count(meta.stories, 'story', 'stories')} from the last four weeks put {count(meta.ranked, 'topic')} on the shelf. Counted {new Date(meta.at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}, your time.{meta.failed.length > 0 && ` ${count(meta.failed.length, 'source')} didn't answer: ${meta.failed.slice(0, 8).join(', ')}${meta.failed.length > 8 ? ' and others' : ''}.`}</p>
        </section>
        <section aria-labelledby="kinds">
          <h2 id="kinds" className="sub-h">Kinds of topic</h2>
          <ul className="related is-row">{GROUPS.map((g) => <li key={g.id} className={`f-${g.facet}`}><Link to={`/?group=${g.id}`}>{g.label}</Link></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
