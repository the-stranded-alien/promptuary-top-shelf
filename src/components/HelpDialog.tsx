import { useState } from 'react';
import { useSettings, type SectionId } from '../context/ThemeContext';
import { fold, keys, wordsOf } from '../lib/platform';
import { Search } from '../icons';
import Dialog from './Dialog';

const SHORTCUTS: [string, string][] = [
  [keys('Mod+K'), 'Find a topic or an action'], ['/', 'Find a topic or an action'], [',', 'Settings'], ['?', 'Help and shortcuts'], ['Esc', "Close what's open"],
];

interface Topic { q: string; a: string; open?: [string, SectionId] }
const TOPICS: { title: string; items: Topic[] }[] = [
  { title: 'Everything', items: [
    { q: 'How are topics ordered?', a: 'By how much they matter in AI, whatever the day: the attention each got since January 2025, with recent months counting more, the projects built on it, and how much of it is about AI. About explains every step.' },
    { q: 'What do the small bars mean?', a: 'One bar is one month. The strong ones are the months a topic was in buzz, compared with its own loudest month.' },
    { q: 'Searching everything', a: 'The box at the top looks through every topic, product, project and the strongest stories at once.' },
    { q: 'What was in buzz at some time?', a: 'Choose a month beside the search. For one exact day, choose By day.' },
  ] },
  { title: 'By day', items: [
    { q: 'What is buzz?', a: 'How much a topic is being written about and voted for right now, compared with how much it usually is. The number one of the day has 100 points. About explains every step.' },
    { q: 'Seeing more than a hundred', a: 'Choose Top 200, Top 500 or All above the cards. You can also choose what the shelf starts with.', open: ['Open The shelf', 'shelf'] },
    { q: 'Finding a topic', a: `On either view type in the search box, or press ${keys('Mod+K')} anywhere. The buttons under the search show one kind of topic.` },
    { q: 'What do the arrows mean?', a: 'How many places a topic went up or down since the day before. New means it was not on the shelf that day.' },
    { q: 'What is Climbing?', a: 'Topics with more buzz than a week ago, with those that gained most at the top.' },
    { q: 'Going back to another day', a: 'Use the date at the top of the shelf, or the arrows beside it.' },
    { q: 'When does it change?', a: 'Every morning, soon after eight in India, and again later in the morning when AI has gone through it. The ranking of a past day stays as it was.' },
  ] },
  { title: 'Skills', items: [
    { q: 'What is on Skills?', a: 'What someone who builds with AI should know: why each skill is worth learning, and one or two good pages to begin with. Above it stands what is on the rise this week, and below it the tools to know.' },
    { q: 'Basics, Use now and New', a: 'Everything else builds on the basics. Use now is in daily use where people build with AI. New is young, and worth an hour.' },
    { q: 'Seeing skills in the order of the shelf', a: 'On Everything or By day, press Skills to know under the search.' },
  ] },
  { title: 'A topic', items: [
    { q: 'Who writes What matters now?', a: 'AI does, after reading the pages it links to, and it shows the day it was written. Worth your time is chosen by AI too, each for the reason below it. Topics without them have not been written yet.' },
    { q: 'Where do the products come from?', a: 'The list was written by AI and every link was opened to check it. The order is counted: most stories in the last three months first. Projects, stars and releases come from GitHub, and models from Hugging Face.' },
    { q: 'Which stories are listed?', a: 'Stories since January 2025 whose headline names the topic and that enough people voted for, newest first. A very busy topic keeps its 300 newest and strongest.' },
    { q: 'Following a topic', a: "Press Follow on its page. Following, at the top, lists your topics with what's new since you last opened each." },
    { q: 'What does New beside a story mean?', a: 'It came out after your last visit to that topic.', open: ['Open Features', 'features'] },
    { q: 'A story is in the wrong place', a: 'Topics are found by the words in a headline, so that happens. It does not mean the story is about the topic.' },
  ] },
  { title: 'Your list', items: [
    { q: 'Where is my list kept?', a: "In this browser, on this device. There is no account, and it isn't uploaded.", open: ['Open Storage', 'storage'] },
    { q: 'Moving to another device', a: 'Back up in Settings, send yourself the file, and choose Restore on the other device.', open: ['Open Storage', 'storage'] },
    { q: 'Following without visiting', a: 'Add the RSS feed to a reader app: one post a day, with the top twenty. The link is at the bottom of every page.' },
  ] },
  { title: 'The app', items: [
    { q: 'Using it offline', a: 'After your first visit, the last shelf you loaded opens without a connection, and so does any topic you follow or opened. The stories themselves are on other sites.', open: ['Open App', 'app'] },
    { q: 'Themes', a: 'Choose Light, Dark or Sepia. System follows your device.', open: ['Open Appearance', 'appearance'] },
    { q: 'What changed in the last version?', a: 'Every version is listed in Settings.', open: ['Open Versions', 'versions'] },
  ] },
];

export default function HelpDialog() {
  const { open, close } = useSettings();
  const [query, setQuery] = useState('');
  const words = wordsOf(query);
  const match = (text: string) => words.every((w) => fold(text).includes(w));
  const topics = TOPICS.map((t) => ({ ...t, items: t.items.filter((i) => match(`${t.title} ${i.q} ${i.a}`)) })).filter((t) => t.items.length);
  const shortcuts = SHORTCUTS.filter(([k, what]) => match(`${k} ${what} shortcuts keyboard`));
  return (
    <Dialog title="Help" className="help" onClose={close}>
      <div className="help-search" role="search">
        <Search size={16} />
        <input type="search" data-first-focus="" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search help" aria-label="Search help" />
      </div>
      <div className="help-body">
        <div>
          {topics.map((t) => (
            <section key={t.title}>
              <h3 className="eyebrow">{t.title}</h3>
              {t.items.map((i) => (
                <div key={i.q} className="topic">
                  <h4>{i.q}</h4>
                  <p>{i.a}</p>
                  {i.open && <button type="button" className="text-link" onClick={() => open('settings', i.open![1])}>{i.open[0]}</button>}
                </div>
              ))}
            </section>
          ))}
        </div>
        {shortcuts.length > 0 && (
          <section>
            <h3 className="eyebrow">Shortcuts</h3>
            <dl className="shortcuts">{shortcuts.map(([k, what]) => <div key={k}><dt>{what}</dt><dd><kbd className="kbd">{k}</kbd></dd></div>)}</dl>
          </section>
        )}
      </div>
      <p role="status" className="meta m-0">{!topics.length && !shortcuts.length && `Nothing in Help matches “${query}”. Try one word.`}</p>
    </Dialog>
  );
}
