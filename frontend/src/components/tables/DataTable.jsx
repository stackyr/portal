import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import EmptyState from '../ui/EmptyState';
import SearchInput from '../ui/SearchInput';
import { TableSkeleton } from '../ui/LoadingSkeleton';

export default function DataTable({
  columns = [],
  data = [],
  searchableKeys = [],
  searchPlaceholder = 'Search records...',
  pageSize = 8,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try clearing your search or filters.',
  actionsSlot,
  onRowClick,
  loading = false,
  skeletonRows = 6,
}) {
  const { prefs } = useTheme();
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const cellPad =
    prefs.tableDensity === 'compact'
      ? 'px-3.5 py-2.5 text-xs'
      : prefs.tableDensity === 'spacious'
      ? 'px-5 py-4 text-sm'
      : 'px-4 py-3.5 text-sm';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = data;
    if (q && searchableKeys.length) {
      list = list.filter((row) =>
        searchableKeys.some((k) => String(row[k] ?? '').toLowerCase().includes(q))
      );
    }
    if (sortKey) {
      list = [...list].sort((a, b) => {
        const av = a[sortKey] ?? '';
        const bv = b[sortKey] ?? '';
        if (typeof av === 'number' && typeof bv === 'number') {
          return sortDir === 'asc' ? av - bv : bv - av;
        }
        return sortDir === 'asc'
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      });
    }
    return list;
  }, [data, query, searchableKeys, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-4">
      {(searchableKeys.length > 0 || actionsSlot) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {searchableKeys.length > 0 ? (
            <SearchInput
              value={query}
              onChange={(v) => {
                setQuery(v);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="sm:w-72"
            />
          ) : (
            <div />
          )}
          {actionsSlot && <div className="flex flex-wrap items-center gap-2">{actionsSlot}</div>}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={skeletonRows} cols={Math.max(3, Math.min(7, columns.length || 5))} />
      ) : pageItems.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="liquid-glass overflow-hidden">
          <div className="overflow-x-auto overscroll-y-auto glass-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white/[0.025] border-b border-[var(--border-primary)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  {columns.map((col) => (
                    <th key={col.key} className={`${cellPad} font-semibold whitespace-nowrap`}>
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {col.label}
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-primary)]">
                {pageItems.map((row, idx) => (
                  <tr
                    key={row.id || idx}
                    onClick={() => onRowClick?.(row)}
                    className={`transition hover:bg-white/[0.03] ${onRowClick ? 'cursor-pointer' : ''}`}
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={`${cellPad} text-[var(--text-primary)] align-middle`}>
                        {col.render ? col.render(row) : row[col.key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-primary)] text-xs text-[var(--text-secondary)]">
              <span>
                Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of{' '}
                {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-full border border-[var(--border-primary)] disabled:opacity-40 hover:border-[var(--accent-primary)]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2">
                  Page {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-full border border-[var(--border-primary)] disabled:opacity-40 hover:border-[var(--accent-primary)]"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
