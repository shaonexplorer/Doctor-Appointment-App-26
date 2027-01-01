'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock3, FileText, Search, Stethoscope, UsersRound, X } from 'lucide-react';
import { useGlobalSearch } from '@/hooks/useGlobalSearch';
import type { SearchHit, SearchRole } from '@/hooks/useGlobalSearch';

type CategoryKey = 'Doctors' | 'Patients' | 'Appointments' | 'Prescriptions' | 'Users' | 'Clinics';

const CATEGORY_ICONS: Record<CategoryKey, typeof UsersRound> = {
  Doctors: Stethoscope,
  Patients: UsersRound,
  Appointments: CalendarDays,
  Prescriptions: FileText,
  Users: UsersRound,
  Clinics: FileText,
};

// Result sections are ordered per role; clicking a hit navigates to its destination label.
const CATEGORY_ORDER: Record<SearchRole, CategoryKey[]> = {
  patient: ['Doctors', 'Appointments', 'Prescriptions'],
  doctor: ['Patients', 'Appointments', 'Prescriptions'],
  staff: ['Patients', 'Doctors', 'Appointments'],
  admin: ['Users', 'Doctors', 'Appointments', 'Clinics'],
};

const PLACEHOLDER_BY_ROLE: Record<SearchRole, string> = {
  patient: 'Search doctors, appointments, prescriptions...',
  doctor: 'Search patients, appointments, prescriptions...',
  staff: 'Search patients, doctors, appointments...',
  admin: 'Search users, doctors, appointments, clinics...',
};

const RECENT_STORAGE_KEY = 'global-search-recent';

function loadRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecent(recent: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recent.slice(0, 5)));
  } catch {
    // localStorage unavailable — recent searches are ephemeral only
  }
}

export interface GlobalSearchProps {
  role?: SearchRole;
  onNavigate?: (destination: string) => void;
  className?: string;
}

export function GlobalSearch({ role = 'doctor', onNavigate, className }: GlobalSearchProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Persist recent searches to localStorage whenever they change
  useEffect(() => {
    saveRecent(recent);
  }, [recent]);

  // Debounce the search query so we don't hit the API on every keystroke
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedQuery(query), 300);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [query]);

  const {
    data: hits = [],
    isLoading,
    error,
  } = useGlobalSearch({
    query: debouncedQuery,
    role,
  });

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const resultsByCategory = useMemo(() => {
    return CATEGORY_ORDER[role].map((category) => ({
      category,
      items: hits.filter((hit) => hit.category === category),
    }));
  }, [hits, role]);

  const select = useCallback(
    (hit: SearchHit) => {
      setRecent((items) => [hit.title, ...items.filter((item) => item !== hit.title)].slice(0, 5));
      setOpen(false);
      setQuery('');
      setDebouncedQuery('');
      onNavigate?.(hit.destination);
    },
    [onNavigate]
  );

  const clearSearch = useCallback(() => {
    setQuery('');
    setDebouncedQuery('');
  }, []);

  const hasError = Boolean(error) && hits.length === 0;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`border-border bg-card text-muted-foreground relative hidden h-10 w-[250px] items-center gap-2 rounded-xl border px-3 text-left text-xs md:flex lg:w-[285px] ${className || ''}`}
        aria-label="Open global search"
      >
        <Search className="size-4" />
        <span className="flex-1">Search anything...</span>
        <kbd className="border-border bg-secondary rounded border px-1.5 py-0.5 text-[10px]">
          ⌘K
        </kbd>
      </button>
      {open && (
        <div
          className="bg-foreground/35 fixed inset-0 z-[80] p-4 sm:p-8"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
        >
          <div
            className="border-border bg-card mx-auto mt-[5vh] max-w-2xl overflow-hidden rounded-2xl border shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
          >
            <div className="border-border flex items-center gap-3 border-b px-4">
              <Search className="text-primary size-5" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={PLACEHOLDER_BY_ROLE[role]}
                className="h-14 flex-1 bg-transparent text-sm outline-none"
              />
              {query.length > 0 ? (
                <button
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="hover:bg-secondary rounded-lg p-2"
                >
                  <X className="size-4" />
                </button>
              ) : (
                <kbd className="border-border text-muted-foreground hidden rounded border px-2 py-1 text-[10px] sm:block">
                  ESC
                </kbd>
              )}
              {/* <button
                onClick={() => setOpen(false)}
                aria-label="Close search"
                className="hover:bg-secondary rounded-lg p-2"
              >
                <X className="size-4" />
              </button> */}
            </div>
            <div className="max-h-[65vh] overflow-y-auto p-3">
              {!query && recent.length > 0 && (
                <div className="mb-4">
                  <p className="text-muted-foreground px-2 pb-2 text-[10px] font-bold tracking-wider uppercase">
                    Recent searches
                  </p>
                  {recent.map((item) => (
                    <button
                      key={item}
                      onClick={() => setQuery(item)}
                      className="hover:bg-secondary flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm"
                    >
                      <Clock3 className="text-muted-foreground size-4" />
                      {item}
                    </button>
                  ))}
                </div>
              )}
              {!query && recent.length === 0 && (
                <p className="text-muted-foreground text-center text-sm">
                  Type above to search your portal. Press{' '}
                  <kbd className="border-border rounded border px-1">⌘K</kbd> anytime to open.
                </p>
              )}
              {query && isLoading && hits.length === 0 && (
                <div className="py-12 text-center">
                  <Search className="text-muted-foreground/50 mx-auto size-8 animate-pulse" />
                  <p className="mt-3 font-bold">Searching…</p>
                </div>
              )}
              {query && hasError && (
                <div className="border-destructive/20 bg-destructive/5 rounded-2xl border p-6 py-12 text-center">
                  <Search className="text-destructive/50 mx-auto size-8" aria-hidden="true" />
                  <p className="text-destructive mt-3 font-bold">Search failed</p>
                  <p className="text-muted-foreground mt-1 text-xs">Try again in a moment.</p>
                </div>
              )}
              {query && !isLoading && hits.length === 0 && !hasError && (
                <div className="py-12 text-center">
                  <Search className="text-muted-foreground/50 mx-auto size-8" />
                  <p className="mt-3 font-bold">No results found</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Try a patient name, doctor name, appointment ID, or category.
                  </p>
                </div>
              )}
              {query && !isLoading && hits.length > 0 && (
                <div className="space-y-4">
                  {resultsByCategory
                    .filter(({ items }) => items.length > 0)
                    .map(({ category, items }) => (
                      <section key={category}>
                        <p className="text-muted-foreground px-2 pb-2 text-[10px] font-bold tracking-wider uppercase">
                          {category}
                        </p>
                        {items.map((hit) => {
                          const Icon = CATEGORY_ICONS[hit.category as CategoryKey];
                          return (
                            <button
                              key={hit.id}
                              onClick={() => select(hit)}
                              className="hover:bg-secondary flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left"
                            >
                              <div className="bg-secondary text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                                <Icon className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold">{hit.title}</p>
                                <p className="text-muted-foreground truncate text-xs">
                                  {hit.detail}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </section>
                    ))}
                </div>
              )}
              {!query && (
                <p className="border-border text-muted-foreground border-t px-2 pt-3 text-[11px]">
                  Search is scoped to your {role} portal. Press{' '}
                  <kbd className="border-border rounded border px-1">⌘K</kbd> anytime to open.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
