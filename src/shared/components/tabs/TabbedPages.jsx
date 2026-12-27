import { useEffect, useRef, useState } from 'react';
import { Routes, useLocation, useNavigate } from 'react-router-dom';
import { menuSections } from '@/config/menuConfig';
import './TabbedPages.css';

const TITLES = Object.fromEntries(
  menuSections.flatMap((s) => s.items).map((i) => [i.path, i.label])
);
const titleOf = (path) =>
  TITLES[path] ?? path.slice(1).replace(/[-/]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const HOME = '/dashboard-stats';

// Setiap tab tetap ter-mount (hanya disembunyikan), jadi isi form & cart tidak hilang.
export default function TabbedPages({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState([]);
  const prevPath = useRef(null);
  const active = location.pathname;

  useEffect(() => {
    if (location.pathname === '/') {
      navigate(HOME, { replace: true });
      return;
    }
    const samePath = prevPath.current === location.pathname;
    prevPath.current = location.pathname;
    const hasData =
      Boolean(location.search) || Object.keys(location.state ?? {}).length > 0;

    setTabs((list) => {
      if (!list.some((t) => t.path === location.pathname)) {
        return [...list, { path: location.pathname, location, version: 0 }];
      }
      // Pindah tab biasa: pertahankan location lama (state/query tab tersebut).
      if (!samePath && !hasData) return list;
      return list.map((t) => (t.path === location.pathname ? { ...t, location } : t));
    });
  }, [location, navigate]);

  const open = (tab) =>
    navigate({ pathname: tab.path, search: tab.location.search });

  const close = (path) => {
    const index = tabs.findIndex((t) => t.path === path);
    const rest = tabs.filter((t) => t.path !== path);
    setTabs(rest);
    if (path === active) open(rest[Math.min(index, rest.length - 1)]);
  };

  const reload = (path) =>
    setTabs((list) =>
      list.map((t) =>
        t.path === path
          ? { ...t, version: t.version + 1, location: { ...t.location, state: null } }
          : t
      )
    );

  return (
    <div className="tabbed">
      <div className="tabbar" role="tablist">
        {tabs.map((tab) => (
          <div key={tab.path} className={`tab ${tab.path === active ? 'is-active' : ''}`}>
            <button role="tab" aria-selected={tab.path === active} onClick={() => open(tab)}>
              {titleOf(tab.path)}
            </button>
            {tab.path === active && (
              <button aria-label="Muat ulang tab" title="Muat ulang" onClick={() => reload(tab.path)}>↻</button>
            )}
            {tabs.length > 1 && (
              <button aria-label={`Tutup ${titleOf(tab.path)}`} onClick={() => close(tab.path)}>×</button>
            )}
          </div>
        ))}
      </div>

      {tabs.map((tab) => (
        <div key={`${tab.path}#${tab.version}`} className="tabpane" role="tabpanel" hidden={tab.path !== active}>
          <Routes location={tab.location}>{children}</Routes>
        </div>
      ))}
    </div>
  );
}
