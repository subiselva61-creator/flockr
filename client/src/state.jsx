import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { LANGS, LOCALES, translate } from './i18n.js';

const Context = createContext(null);
export const useApp = () => useContext(Context);

const POLL_MS = 30_000;

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const [lang, setLang] = useState(() => (LANGS.includes(localStorage.getItem('flockr.lang')) ? localStorage.getItem('flockr.lang') : 'en'));

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    localStorage.setItem('flockr.lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback((key) => translate(lang, key), [lang]);

  const signIn = ({ token, user: u }) => {
    setToken(token);
    setUser(u);
  };
  const signOut = () => {
    setToken(null);
    setUser(null);
  };

  /** Adds or removes an event from 'saved' or 'attended'. Guests cannot change these lists. */
  const toggle = async (list, id) => {
    if (!user) return;
    const has = user[list].includes(id);
    const d = await api(`/me/${list}/${id}`, { method: has ? 'DELETE' : 'PUT' });
    setUser(d.user);
  };

  return (
    <Context.Provider value={{ user, setUser, ready, lang, setLang, locale: LOCALES[lang], t, signIn, signOut, toggle }}>
      {children}
    </Context.Provider>
  );
}

/** Fetches a GET endpoint and refetches when the path changes. Polls every 30s while active so lists and the map pick up newly imported events. Pass null to skip. */
export function useFetch(path) {
  const [state, setState] = useState({ path: null, data: null, error: '' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let stale = false;
    const load = () =>
      api(path)
        .then((data) => !stale && setState({ path, data, error: '' }))
        .catch((e) => !stale && setState({ path, data: null, error: e.message }));
    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, [path, version]);
  return {
    data: state.data,
    error: state.error,
    loading: Boolean(path) && state.path !== path,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
}
