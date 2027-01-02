import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { LogoIconW } from '@/shared/components/icon';
import { getMenuSections, groupIcons, menuSections as allSections } from '@/config/menuConfig';
import { useAccess } from '@/context/AccessContext';
import '@/css/Sidebar.css';
import '@/css/SidebarSubmenu.css';

const menuSections = getMenuSections(['procurement', 'hse', 'sales', 'payment', 'linkreport', 'master', 'request']);

const MOBILE_BREAKPOINT = 768;

function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
  const query = `(max-width: ${breakpoint}px)`;
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const handler = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);

  return isMobile;
}

// Susun item menjadi: item biasa, atau submenu { group, items }
function buildEntries(items) {
  const entries = [];
  const groups = new Map();

  items.forEach((item) => {
    if (!item.group) {
      entries.push(item);
      return;
    }
    if (!groups.has(item.group)) {
      const entry = { group: item.group, items: [] };
      groups.set(item.group, entry);
      entries.push(entry);
    }
    groups.get(item.group).items.push(item);
  });

  return entries;
}

const groupId = (sectionKey, group) => `${sectionKey}:${group}`;

const ChevronIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9"></polyline>
  </svg>
);

export default function Sidebar({ isCollapsed, setIsCollapsed }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { canView, loading } = useAccess();
  const isMobile = useIsMobile();

  // Di mobile: isCollapsed = panel tertutup. Di desktop: isCollapsed = mode icon-rail.
  const isOpenMobile = isMobile && !isCollapsed;
  const compact = isCollapsed && !isMobile; // mode ikon hanya di desktop

  // Saat pindah ke mobile (atau load pertama di mobile), panel mulai tertutup
  useEffect(() => {
    if (isMobile) setIsCollapsed(true);
  }, [isMobile]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tutup panel mobile dengan tombol Escape
  useEffect(() => {
    if (!isOpenMobile) return;
    const onKey = (e) => e.key === 'Escape' && setIsCollapsed(true);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpenMobile, setIsCollapsed]);

  const [collapsedSections, setCollapsedSections] = useState(() =>
    Object.fromEntries(menuSections.map(s => [s.sectionKey, !!s.defaultCollapsed]))
  );

  // Pencarian menu: mencakup seluruh menuConfig (termasuk laporan), tetap mengikuti hak akses
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = words.length === 0 ? [] : [...new Map(
    allSections.flatMap(section => section.items
      .filter(item => !item.windowKey || canView(item.windowKey))
      .map(item => ({ ...item, where: [section.sectionLabel, item.group].filter(Boolean).join(' › ') })))
      .filter(item => words.every(w => `${item.label} ${item.where}`.toLowerCase().includes(w)))
      .map(item => [item.path, item])
  ).values()];

  const openResult = (path) => {
    setQuery('');
    setIsCollapsed(true);
    navigate(path);
  };

  const onSearchKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setCursor(c => (c + step + results.length) % (results.length || 1));
    } else if (e.key === 'Enter' && results[cursor]) {
      openResult(results[cursor].path);
    } else if (e.key === 'Escape' && query) {
      e.stopPropagation(); // Escape pertama mengosongkan pencarian, bukan menutup panel
      setQuery('');
    }
  };

  // Submenu tertutup secara default
  const [openGroups, setOpenGroups] = useState({});

  // Buka otomatis section dan submenu dari halaman yang sedang aktif
  useEffect(() => {
    for (const section of menuSections) {
      const active = section.items.find(item => item.path === location.pathname);
      if (!active) continue;

      setCollapsedSections(prev => ({ ...prev, [section.sectionKey]: false }));
      if (active.group) {
        setOpenGroups(prev => ({ ...prev, [groupId(section.sectionKey, active.group)]: true }));
      }
      break;
    }
  }, [location.pathname]);

  const toggleSection = (sectionKey) => {
    setCollapsedSections(prev => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
  };

  const toggleGroup = (id) => {
    setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const renderItem = (item, isSubItem = false) => (
    <Link
      key={item.path}
      to={item.path}
      onClick={() => setIsCollapsed(true)}
      className={[
        'nav-item',
        isSubItem ? 'sub-item' : '',
        location.pathname === item.path ? 'active' : '',
      ].filter(Boolean).join(' ')}
      data-tooltip={item.label}
    >
      <div className="nav-icon">{item.icon}</div>
      {!compact && <span className="nav-label">{item.label}</span>}
    </Link>
  );

  const renderGroup = (sectionKey, { group, items }) => {
    const id = groupId(sectionKey, group);
    const isOpen = !!openGroups[id];
    const hasActive = items.some(item => item.path === location.pathname);

    return (
      <div key={id} className="sidebar-subgroup">
        <button
          type="button"
          className={`nav-item sidebar-subgroup-header ${hasActive ? 'has-active' : ''}`}
          onClick={() => toggleGroup(id)}
          aria-expanded={isOpen}
        >
          <div className="nav-icon">{groupIcons[group]}</div>
          <span className="nav-label">{group}</span>
          <span className={`section-chevron ${isOpen ? '' : 'closed'}`}>
            <ChevronIcon />
          </span>
        </button>

        {isOpen && (
          <div className="sidebar-subgroup-items">
            {items.map(item => renderItem(item, true))}
          </div>
        )}
      </div>
    );
  };

  const wrapperClass = [
    'side-panel-left',
    isMobile ? 'is-mobile' : '',
    isOpenMobile ? 'mobile-open' : '',
  ].filter(Boolean).join(' ');

  const asideClass = [
    'sidebar',
    compact ? 'collapsed' : '',
    isMobile ? 'mobile' : '',
  ].filter(Boolean).join(' ');

  const fab = isMobile && isCollapsed && (
    <button
      className="mobile-menu-fab"
      onClick={() => setIsCollapsed(false)}
      aria-label="Buka menu"
    >
      ☰
    </button>
  );

  const backdrop = isOpenMobile && (
    <div className="sidebar-backdrop" onClick={() => setIsCollapsed(true)} />
  );

  if (loading) {
    return (
      <div className={wrapperClass}>
        {fab}
        {backdrop}
        <aside className={asideClass}>
          <div className="sidebar-header">
            <div className={`sidebar-brand ${compact ? 'collapsed' : ''}`}>
              <div className="brand-icon">iD</div>
              {!compact && <span>
                <em className="flow-text">Flow</em>
                <em className="piere-text">Piere</em>
              </span>}
            </div>
            <button
              className="hamburger-btn"
              onClick={() => setIsCollapsed(!isCollapsed)}
              aria-label="Toggle Sidebar"
            >
              ☰
            </button>
          </div>
          <nav className="sidebar-nav" style={{ padding: '12px' }}>
            {[1, 2, 3].map(i => (
              <div key={i} style={{ height: '36px', background: '#f1f5f9', borderRadius: '6px', marginBottom: '8px' }} />
            ))}
          </nav>
        </aside>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      {fab}
      {backdrop}

      <aside className={asideClass}>
        <div className="sidebar-header">
          <div className={`sidebar-brand ${compact ? 'collapsed' : ''}`}>
            <div className="brand-icon"><LogoIconW size={40} /></div>
            {!compact && <span><em className='flow-text'>Flow</em><em className='piere-text'>Piere</em></span>}
          </div>

          <button
            className="hamburger-btn"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label="Toggle Sidebar"
          >
            {isMobile ? '✕' : '☰'}
          </button>
        </div>

        {!compact && (
          <div className="sidebar-search">
            <input
              type="search"
              value={query}
              placeholder="Cari menu..."
              aria-label="Cari menu"
              onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
              onKeyDown={onSearchKey}
            />
          </div>
        )}

        <nav className="sidebar-nav">
          {!compact && words.length > 0 ? (
            results.length === 0 ? <p className="sidebar-search-empty">Menu tidak ditemukan</p> : results.map((item, i) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => { setQuery(''); setIsCollapsed(true); }}
                className={`nav-item ${i === cursor ? 'is-cursor' : ''} ${location.pathname === item.path ? 'active' : ''}`}
              >
                <div className="nav-icon">{item.icon}</div>
                <span className="nav-label">{item.label}<small>{item.where}</small></span>
              </Link>
            ))
          ) : menuSections
            .map(section => ({
              ...section,
              items: section.items.filter(item => !item.windowKey || canView(item.windowKey)),
            }))
            .filter(section => section.items.length > 0)
            .map((section, index) => {
              const isSectionCollapsed = !!collapsedSections[section.sectionKey];

              return (
                <div key={section.sectionKey} className="sidebar-section">
                  {index > 0 && <hr className="sidebar-divider" />}

                  {!compact && (
                    <button
                      className="sidebar-section-header"
                      onClick={() => toggleSection(section.sectionKey)}
                      aria-expanded={!isSectionCollapsed}
                    >
                      <span className="sidebar-section-title">{section.sectionLabel}</span>
                      <span className={`section-chevron ${isSectionCollapsed ? 'closed' : ''}`}>
                        <ChevronIcon />
                      </span>
                    </button>
                  )}

                  {/* Mode ikon: semua item tampil rata, tanpa submenu */}
                  {compact && section.items.map(item => renderItem(item))}

                  {!compact && !isSectionCollapsed && buildEntries(section.items).map(entry =>
                    entry.items ? renderGroup(section.sectionKey, entry) : renderItem(entry)
                  )}
                </div>
              );
            })}
        </nav>
      </aside>
    </div>
  );
}