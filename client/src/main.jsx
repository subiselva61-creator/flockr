import '@fontsource-variable/outfit';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { LANGS } from './i18n.js';
import { Saved } from './pages/Account.jsx';
import EventDetail from './pages/EventDetail.jsx';
import EventList from './pages/EventList.jsx';
import Home from './pages/Home.jsx';
import MapPage from './pages/MapPage.jsx';
import Organizers from './pages/Organizers.jsx';
import { About, Admin, Categories } from './pages/Other.jsx';
import { AppProvider, useApp } from './state.jsx';
import './styles.css';

function Header() {
  const { user, t, lang, setLang } = useApp();
  return (
    <header className="nav">
      <Link to="/" className="brand">
        <img src="/logo.svg" alt="" />
        Flockr.
      </Link>
      <nav>
        <NavLink to="/events">{t('events')}</NavLink>
        <NavLink to="/map">{t('map')}</NavLink>
        <NavLink to="/categories">{t('categories')}</NavLink>
        <NavLink to="/organizers">{t('forOrganizers')}</NavLink>
        {user?.role === 'admin' && <NavLink to="/admin">{t('admin')}</NavLink>}
      </nav>
      <div className="nav-end">
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
          {LANGS.map((l) => (
            <option key={l} value={l}>
              {l.toUpperCase()}
            </option>
          ))}
        </select>
      </div>
    </header>
  );
}

function App() {
  const { t } = useApp();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/events" element={<EventList />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/organizers" element={<Organizers />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<div className="page">Page not found. <Link to="/">Home</Link></div>} />
        </Routes>
      </main>
      <footer>
        <span>Flockr. · Riga · 2026</span>
      </footer>
    </>
  );
}

// Offline support; only in the built app so it never serves stale files during development.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
