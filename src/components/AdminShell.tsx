import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@manacommunityapp/ui-kit';
import { formatDisplayDate } from './StitchUi';

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  icon: string;
}

export interface AdminNavGroup {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: readonly AdminNavItem[];
}

export interface AdminShellProps {
  communityLabel: string;
  roleScopeLabel: string;
  navGroups: readonly AdminNavGroup[];
  activeItemId: string;
  onNavigate: (href: string) => void;
  userMenu: ReactNode;
  children: ReactNode;
}

export function AdminShell({
  communityLabel,
  roleScopeLabel,
  navGroups,
  activeItemId,
  onNavigate,
  userMenu,
  children,
}: AdminShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const todayLabel = useMemo(() => formatDisplayDate(), []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const query = filterText.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!query) return navGroups;
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(query)),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, query]);

  const isGroupOpen = (group: AdminNavGroup) => {
    if (query) return true;
    const hasActive = group.items.some((item) => item.id === activeItemId);
    if (group.id in openGroups) return openGroups[group.id];
    return hasActive || group.defaultOpen === true;
  };

  const toggleGroup = (group: AdminNavGroup) => {
    const next = !isGroupOpen(group);
    setOpenGroups((prev) => ({ ...prev, [group.id]: next }));
  };

  const renderSidebarBody = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className="px-3 pt-3 pb-1">
        <div className="relative">
          <span
            className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#C7D2FE]/75"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={filterText}
            onChange={(event) => setFilterText(event.target.value)}
            placeholder="Filter navigation…"
            aria-label="Filter navigation menu"
            className="h-9 w-full rounded-lg border border-white/15 bg-white/10 pl-8 pr-7 text-xs text-white placeholder:text-[#C7D2FE]/70 focus:border-white/40 focus:bg-white/15 focus:outline-none"
          />
          {filterText ? (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Clear menu filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#C7D2FE] hover:text-white"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                close
              </span>
            </button>
          ) : null}
        </div>
      </div>

      <nav aria-label="Primary navigation" className="hide-scrollbar flex flex-1 flex-col gap-2 overflow-y-auto p-3">
        {visibleGroups.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-[#C7D2FE]/80">
            <p>No navigation items match &ldquo;{filterText}&rdquo;</p>
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="mt-2 font-semibold text-white underline"
            >
              Clear filter
            </button>
          </div>
        ) : (
          visibleGroups.map((group) => {
            const open = isGroupOpen(group);
            return (
              <div key={group.id} className="flex flex-col">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggleGroup(group)}
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#C7D2FE] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                  <span className="truncate">{group.title}</span>
                  <span
                    className={cn(
                      'material-symbols-outlined text-[18px] transition-transform duration-150',
                      open ? 'rotate-0' : '-rotate-90',
                    )}
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </button>
                {open ? (
                  <ul className="mt-1 flex flex-col gap-1 pl-1">
                    {group.items.map((item) => {
                      const active = item.id === activeItemId;
                      return (
                        <li key={item.id}>
                          <Link
                            to={item.href}
                            aria-current={active ? 'page' : undefined}
                            onClick={(event) => {
                              event.preventDefault();
                              onNavigate(item.href);
                              if (isMobile) setMobileOpen(false);
                            }}
                            className={cn(
                              'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80',
                              active
                                ? 'bg-white/20 font-semibold text-white shadow-xs'
                                : 'text-[#F0F4FF]/90 hover:bg-white/10 hover:text-white',
                            )}
                          >
                            <span className="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })
        )}
      </nav>

      <div className="border-t border-white/15 px-4 py-3">
        <p className="truncate text-xs text-[#C7D2FE]">{roleScopeLabel}</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFF] text-[#0D0D2B]">
      {/* Sticky Full-Width 64px Top Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#DCE2F2] bg-white px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-3 md:gap-4">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#5B6084] transition-colors hover:bg-[#F8FAFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] lg:hidden"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              menu
            </span>
          </button>

          <Link
            to="/"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/');
            }}
            className="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F46E5] font-headline text-base font-bold text-white">
              M
            </span>
            <span className="hidden font-headline text-base font-semibold text-[#0D0D2B] sm:inline">
              Mana Community Admin
            </span>
          </Link>

          <div className="hidden min-w-0 items-center gap-1.5 border-l border-[#DCE2F2] pl-4 md:flex">
            <span className="material-symbols-outlined shrink-0 text-[18px] text-[#4F46E5]" aria-hidden="true">
              apartment
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2F2] bg-[#F8FAFF] px-2.5 py-1 text-xs font-semibold text-[#0D0D2B]">
              <span className="truncate max-w-[220px]">{communityLabel}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden text-xs text-[#5B6084] tabular-nums sm:inline">{todayLabel}</span>
          {userMenu}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Persistent 264px Indigo Gradient Desktop Sidebar */}
        <aside
          aria-label="Workspace sidebar"
          className="hidden w-[264px] shrink-0 border-r border-white/15 bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-[#F0F4FF] lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh-4rem)] lg:flex-col"
        >
          {renderSidebarBody(false)}
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <div className="absolute inset-0 bg-[#0D0D2B]/50 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
            <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-white/15 bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-[#F0F4FF] shadow-xl">
              <div className="flex h-16 items-center justify-between border-b border-white/15 px-4">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#4F46E5] font-headline text-sm font-bold text-white">
                    M
                  </span>
                  <span className="font-headline text-sm font-semibold text-white">Mana Community Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation"
                  className="rounded-lg p-1.5 text-[#C7D2FE] hover:bg-white/10 hover:text-white"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
              <div className="border-b border-white/10 px-4 py-2.5 text-xs font-medium text-[#C7D2FE]">
                {communityLabel}
              </div>
              {renderSidebarBody(true)}
            </aside>
          </div>
        ) : null}

        {/* Main Content Canvas */}
        <main className="min-w-0 flex-1 bg-[#F8FAFF]">
          <div className="mx-auto w-full max-w-[1360px] px-4 py-4 lg:px-6 lg:py-8 safe-area-bottom">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
