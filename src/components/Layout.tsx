import { lazy, Suspense, useEffect } from 'react';
import { Outlet, ScrollRestoration } from 'react-router-dom';
import { useSettings } from '../context/ThemeContext';
import { loadTopic } from '../data/shelf';
import { useLibrary } from '../lib/library';
import { startWorker, useOnline } from '../lib/pwa';
import { Info } from '../icons';
import Navbar from './Navbar';
import Footer from './Footer';
import ToastRegion from './ToastRegion';
import WhatsNew from './WhatsNew';

// Loaded just after the page, so the shelf shows sooner
const PANELS = [() => import('./SettingsDialog'), () => import('./HelpDialog'), () => import('./Palette')] as const;
const SettingsDialog = lazy(PANELS[0]), HelpDialog = lazy(PANELS[1]), Palette = lazy(PANELS[2]);
function preloadPanels() {
  const load = () => PANELS.forEach((p) => p().catch(() => {}));
  if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 2000 }); else setTimeout(load, 800);
}

/** Loads the topics someone follows once, so the offline copy has them. */
function useFollowedOffline() {
  const { following } = useLibrary();
  useEffect(() => {
    if (!navigator.serviceWorker?.controller || !navigator.onLine || !following.length) return;
    const t = setTimeout(async () => { for (const id of following.slice(0, 60)) await loadTopic(id).catch(() => {}); }, 2500);
    return () => clearTimeout(t);
  }, [following]);
}

export default function Layout() {
  const { panel } = useSettings();
  const online = useOnline();
  useEffect(() => { startWorker(); preloadPanels(); }, []);
  useFollowedOffline();
  return (
    <div className="flex flex-col min-h-screen">
      <a href="#main" className="skip btn btn-primary">Skip to content</a>
      <Navbar />
      {!online && <p className="offline" role="status"><Info size={16} /> You're offline. This is the last shelf you loaded. Topics you follow or opened before still open.</p>}
      <main id="main" className="flex-1" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <WhatsNew />
      <ToastRegion />
      <Suspense fallback={null}>
        {panel === 'settings' && <SettingsDialog />}
        {panel === 'help' && <HelpDialog />}
        {panel === 'search' && <Palette />}
      </Suspense>
      <ScrollRestoration />
    </div>
  );
}
