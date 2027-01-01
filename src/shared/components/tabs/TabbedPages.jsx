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

// Satu tab per window: /procure/work-plan, /procure/work-plan/12 dan /new berbagi tab yang sama
const windowOf = (path) => path.replace(/\/(new|(edit\/)?\d+)$/, '');

// Setiap tab tetap ter-mount (hanya disembunyikan), jadi isi form & cart tidak hilang.
export default function TabbedPages({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState([]);
  const prevPath = useRef(null);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const active = windowOf(location.pathname);

  useEffect(() => {
    if (location.pathname === '/') {
      navigate(HOME, { replace: true });
      return;
    }
    const key = windowOf(location.pathname);
    const hasData =
      Boolean(location.search) || Object.keys(location.state ?? {}).length > 0;

    // Kembali ke window lewat menu: tampilkan record yang tadi dibuka, jangan dikosongkan
    const stored = tabsRef.current.find((item) => item.key === key);
    const fromOther = prevPath.current && windowOf(prevPath.current) !== key;
    if (stored && fromOther && !hasData && location.pathname === key && stored.location.pathname !== key) {
      navigate({ pathname: stored.location.pathname, search: stored.location.search }, { replace: true });
      return;
    }

    const samePath = prevPath.current === location.pathname;
    prevPath.current = location.pathname;

    setTabs((list) => {
      if (!list.some((item) => item.key === key)) {
        return [...list, { key, location, version: 0 }];
      }
      return list.map((item) => {
        if (item.key !== key) return item;
        // Pindah tab biasa: pertahankan location lama (state/query tab tersebut).
        if (item.location.pathname === location.pathname && !samePath && !hasData) return item;
        return { ...item, location };
      });
    });
  }, [location, navigate]);

  // Tab aktif selalu terlihat walau daftar tab lebih panjang dari layar
  const barRef = useRef(null);
  useEffect(() => {
    barRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, tabs.length]);

  const open = (tab) =>
    navigate({ pathname: tab.location.pathname, search: tab.location.search });

  const close = (key) => {
    const index = tabs.findIndex((t) => t.key === key);
    const rest = tabs.filter((t) => t.key !== key);
    setTabs(rest);
    if (key === active) open(rest[Math.min(index, rest.length - 1)]);
  };

  const reload = (key) =>
    setTabs((list) =>
      list.map((t) =>
        t.key === key
          ? { ...t, version: t.version + 1, location: { ...t.location, state: null } }
          : t
      )
    );

  return (
    <div className="tabbed">
      <div ref={barRef} className="tabbar" role="tablist">
        {tabs.map((tab) => (
          <div key={tab.key} className={`tab ${tab.key === active ? 'is-active' : ''}`}>
            <button role="tab" aria-selected={tab.key === active} onClick={() => open(tab)}>
              {titleOf(tab.key)}
            </button>
            {tab.key === active && (
              <button aria-label="Muat ulang tab" title="Muat ulang" onClick={() => reload(tab.key)}>↻</button>
            )}
            {tabs.length > 1 && (
              <button aria-label={`Tutup ${titleOf(tab.key)}`} onClick={() => close(tab.key)}>×</button>
            )}
          </div>
        ))}
      </div>

      {tabs.map((tab) => (
        <div key={`${tab.key}#${tab.version}`} className="tabpane" role="tabpanel" hidden={tab.key !== active}>
          <Routes key={tab.location.pathname} location={tab.location}>{children}</Routes>
        </div>
      ))}
    </div>
  );
}
