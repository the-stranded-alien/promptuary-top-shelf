import { useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEFAULTS, useSettings, type SectionId } from '../context/ThemeContext';
import { first, groupOf, GROUPS, loadToday, searchTopics, useLoaded } from '../data/shelf';
import type { Topic } from '../data/types';
import { useLibrary } from '../lib/library';
import { fold, wordsOf } from '../lib/platform';
import { toast } from '../lib/toast';
import { THEMES } from '../settings';
import { ArrowUp, Bookmark, List, Calendar, Help, Info, Palette as PaletteIcon, Refresh, Rss, Search, Settings, Tag, type Icon } from '../icons';
import { SECTIONS } from './sections';
import { useModal } from './Dialog';

interface Item { id: string; group: string; label: string; words?: string; keys?: string; note?: string; facet?: string; icon?: Icon; run: () => void }

/** Every word must be there; names that start with what was typed come first. */
function rank(items: Item[], query: string) {
  const words = wordsOf(query);
  const first = (i: Item) => Number(fold(i.label).startsWith(words[0] ?? ''));
  return items.filter((i) => { const all = fold(`${i.label} ${i.words ?? ''}`); return words.every((w) => all.includes(w)); }).sort((a, b) => first(b) - first(a));
}

export default function Palette() {
  const { settings, set, replace, open, close } = useSettings();
  const lib = useLibrary();
  const navigate = useNavigate();
  const topics = useLoaded('today', loadToday).data?.topics ?? first;
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null), list = useRef<HTMLDivElement>(null);
  const id = useId();
  useModal(dialog);

  const actions = useMemo<Item[]>(() => {
    const go = (to: string) => () => { close(); navigate(to); };
    const settingsAt = (s: SectionId) => () => open('settings', s);
    const group = 'Actions';
    return [
      { id: 'everything', group, label: 'Everything', words: 'home all topics overall main top', icon: List, run: go('/') },
      { id: 'today', group, label: "Today's shelf", words: 'day date first ranking', icon: Calendar, run: go('/today') },
      { id: 'climbing', group, label: 'Climbing', words: 'rising trending up gain', icon: ArrowUp, run: go('/today?sort=climbing') },
      { id: 'following', group, label: 'Following', words: 'my topics saved list history', icon: Bookmark, run: go('/following') },
      ...GROUPS.map((g) => ({ id: `group-${g.id}`, group, label: `Kind: ${g.label}`, words: 'category topics', icon: Tag, run: go(`/?group=${g.id}`) })),
      { id: 'help', group, label: 'Help and shortcuts', keys: '?', icon: Help, run: () => open('help') },
      { id: 'settings', group, label: 'Settings', keys: ',', icon: Settings, run: settingsAt('appearance') },
      ...SECTIONS.slice(1).map((s) => ({ id: `s-${s.id}`, group, label: `Settings: ${s.label}`, words: s.words, icon: s.icon, run: settingsAt(s.id) })),
      { id: 'theme-system', group, label: 'System theme', words: 'colour appearance device', icon: PaletteIcon, run: () => { close(); set('theme', 'system'); } },
      ...THEMES.map((t) => ({ id: `theme-${t.id}`, group, label: `${t.label} theme`, words: 'colour appearance', icon: PaletteIcon, run: () => { close(); set('theme', t.id); } })),
      { id: 'reset', group, label: 'Reset settings', words: 'default', icon: Refresh, run: () => { close(); replace(DEFAULTS); toast('Settings are back to how they started.', { label: 'Undo', run: () => replace(settings) }); } },
      { id: 'rss', group, label: 'RSS feed', words: 'subscribe follow', icon: Rss, run: () => { close(); location.assign('/rss.xml'); } },
      { id: 'about', group, label: 'About Top Shelf', words: 'how the ranking is counted sources', icon: Info, run: go('/about') },
    ];
  }, [settings, set, replace, open, close, navigate]);

  const items = useMemo<Item[]>(() => {
    const searching = query.trim() !== '';
    const recent = lib.opened.slice(0, 3).flatMap((o) => topics.find((t) => t.id === o.id) ?? []);
    const found = searching ? searchTopics(topics, query).slice(0, 12) : [...recent, ...first.filter((t) => !recent.some((r) => r.id === t.id)).slice(0, 5)];
    const asItem = (t: Topic): Item => ({
      id: t.id, group: searching ? 'Topics' : recent.includes(t) ? 'Opened recently' : 'At the top',
      label: t.name, note: `Number ${t.place} · ${groupOf(t).label}`, facet: groupOf(t).facet, run: () => { close(); navigate(`/t/${t.id}`); },
    });
    const everywhere: Item[] = searching ? [{ id: 'everywhere', group: 'Topics', label: `Search products, projects and stories for “${query.trim()}”`, icon: Search, run: () => { close(); navigate(`/?q=${encodeURIComponent(query.trim())}`); } }] : [];
    return [...found.map(asItem), ...everywhere, ...(searching ? rank(actions, query).slice(0, 8) : actions.filter((a) => ['climbing', 'following', 'help', 'settings'].includes(a.id)))];
  }, [query, topics, lib.opened, actions, close, navigate]);

  const move = (to: number) => {
    const next = (to + items.length) % items.length;
    setAt(next);
    list.current?.querySelectorAll('[role=option]')[next]?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <dialog ref={dialog} className="dialog panel palette" aria-label="Search topics and actions" onCancel={(e) => { e.preventDefault(); close(); }} onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="palette-top">
        <Search size={16} />
        <input
          data-first-focus="" value={query} placeholder="Find a topic or an action" aria-label="Find a topic or an action" role="combobox" aria-expanded="true" aria-controls={id}
          aria-activedescendant={items[at] ? `${id}-${at}` : undefined} autoComplete="off" spellCheck={false}
          onChange={(e) => { setQuery(e.target.value); setAt(0); list.current?.scrollTo(0, 0); }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !items.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); move(at + 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); move(at - 1); }
            else if (e.key === 'Enter') { e.preventDefault(); items[at]?.run(); }
          }}
        />
        <kbd className="kbd">Esc</kbd>
      </div>
      <div className="palette-list" ref={list} id={id} role="listbox" aria-label="Results">
        {[...new Set(items.map((i) => i.group))].map((group) => (
          <div key={group} role="group" aria-label={group}>
            <p className="eyebrow" aria-hidden="true">{group}</p>
            {items.map((item, i) => item.group === group && (
              <div key={item.id} id={`${id}-${i}`} role="option" aria-selected={i === at} className={`option ${item.facet ? `f-${item.facet}` : ''}`} onMouseMove={() => { if (i !== at) setAt(i); }} onClick={item.run}>
                {item.icon ? <item.icon size={16} /> : <span className="dot" aria-hidden="true" />}
                <span className="option-text"><span>{item.label}</span>{item.note && <span className="meta">{item.note}</span>}</span>
                {item.keys && <kbd className="kbd">{item.keys}</kbd>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="none" role="status">{!items.length && `Nothing matches “${query}”. Try one word, such as agents.`}</p>
    </dialog>
  );
}
