import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import Home from './pages/Home';
import Topic from './pages/Topic';
import Following from './pages/Following';
import About from './pages/About';
import NotFound from './pages/NotFound';

/** Shown when a page can't start, most often because Top Shelf was updated since it was opened. */
function PageError() {
  return (
    <main className="shell py-28 text-center space-y-4">
      <h1 className="text-[32px] font-extrabold">This page didn't load</h1>
      <p className="text-ink-2">Top Shelf may have been updated since you opened it, or you may be offline. The topics you follow are safe.</p>
      <button type="button" className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
    </main>
  );
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <PageError />,
    children: [
      { index: true, element: <Home /> },
      { path: 'day/:day', element: <Home /> },
      { path: 't/:id', element: <Topic /> },
      { path: 'following', element: <Following /> },
      { path: 'about', element: <About /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}
