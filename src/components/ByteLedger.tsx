import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  type ParsedRef,
  type SplPlan,
  formatHexOffset,
  formatUint32LEHex,
  searchSplBytes,
} from '../lib/splCore';

interface ByteLedgerProps {
  parsedRef: ParsedRef;
  plan: SplPlan;
  hasRoz: boolean;
  uploadedSpl?: { name: string; bytes: Uint8Array } | null;
  outputByteLength: number | null;
}

interface LedgerRowItem {
  id: string;
  label: string;
  location: string;
  was: string;
  now: string | null;
  changed: boolean;
  refSpan?: { lenPos: number; start: number; end: number };
  newLength?: number;
}

export function ByteLedger({
  parsedRef,
  plan,
  hasRoz,
  uploadedSpl,
  outputByteLength,
}: ByteLedgerProps) {
  const [viewMode, setViewMode] = useState<'ledger' | 'offsets' | 'finder'>('ledger');
  const [hexQuery, setHexQuery] = useState<string>('0x07E9');
  const [searchTarget, setSearchTarget] = useState<'ref' | 'uploaded'>('ref');

  useEffect(() => {
    setSearchTarget(uploadedSpl ? 'uploaded' : 'ref');
  }, [uploadedSpl]);

  const sourceYear =
    uploadedSpl && uploadedSpl.bytes.length >= 0x20
      ? new DataView(
          uploadedSpl.bytes.buffer,
          uploadedSpl.bytes.byteOffset,
          uploadedSpl.bytes.byteLength,
        ).getUint32(0x1c, true)
      : parsedRef.year;
  const sourceByteLength = uploadedSpl
    ? uploadedSpl.bytes.length
    : parsedRef.bytes.length;

  const rows: LedgerRowItem[] = [
    {
      id: 'year',
      label: 'Year',
      location: 'offset 0x001C (byte 28) · 4-byte uint32 LE',
      was: `${sourceYear + 1} -> ${formatHexOffset(sourceYear)} (${formatUint32LEHex(sourceYear)})`,
      now: `${plan.year} -> ${formatHexOffset(plan.splYear)} (${formatUint32LEHex(plan.splYear)})`,
      changed: plan.splYear !== sourceYear,
      refSpan: { lenPos: 0x1c, start: 0x1c, end: 0x20 },
      newLength: 4,
    },
  ];

  const changedCount = rows.filter((r) => r.changed).length;
  const sizeDelta =
    outputByteLength !== null ? outputByteLength - sourceByteLength : null;

  const activeTargetBytes =
    searchTarget === 'uploaded' && uploadedSpl ? uploadedSpl.bytes : parsedRef.bytes;
  const activeTargetLabel =
    searchTarget === 'uploaded' && uploadedSpl
      ? uploadedSpl.name
      : 'Reference main.spl';

  const searchResult = useMemo(
    () => searchSplBytes(activeTargetBytes, hexQuery),
    [activeTargetBytes, hexQuery],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
          <span>
            {changedCount} of {rows.length} fields modified
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {uploadedSpl ? uploadedSpl.name : 'Reference'}{' '}
            {sourceByteLength.toLocaleString('en-US')} bytes
          </span>
          {outputByteLength !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Output {outputByteLength.toLocaleString('en-US')} bytes (
                {sizeDelta !== null && sizeDelta >= 0
                  ? `+${sizeDelta}`
                  : sizeDelta}
                )
              </span>
            </>
          )}
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80"
          role="tablist"
          aria-label="Inspection view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'ledger'}
            onClick={() => setViewMode('ledger')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'ledger'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Change Ledger
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'offsets'}
            onClick={() => setViewMode('offsets')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'offsets'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Binary Offsets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'finder'}
            onClick={() => setViewMode('finder')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'finder'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Hex Finder
          </button>
        </div>
      </div>

      {viewMode === 'ledger' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A22] overflow-hidden divide-y divide-slate-200 dark:divide-slate-800">
          {rows.map((item) => (
            <div
              key={item.id}
              className={`grid grid-cols-1 sm:grid-cols-[12.5rem_minmax(0,1fr)] gap-3 sm:gap-5 px-4 py-3.5 transition-colors ${
                item.changed
                  ? 'bg-blue-50/70 dark:bg-blue-950/25'
                  : 'bg-transparent'
              }`}
            >
              <div className="flex sm:flex-col justify-between sm:justify-start gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.label}
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {item.location}
                </span>
                <span
                  className={`text-xs font-medium mt-0.5 ${
                    item.changed
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.changed ? 'Modified' : 'Unchanged'}
                </span>
              </div>

              <div className="min-w-0 space-y-1.5 font-mono text-[13px] leading-relaxed">
                <div className="flex items-baseline gap-2.5 text-slate-500 dark:text-slate-400">
                  <span className="w-8 shrink-0 text-[11px] font-sans font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Was
                  </span>
                  <span className="break-all">{item.was}</span>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span
                    className={`w-8 shrink-0 text-[11px] font-sans font-semibold uppercase tracking-wider ${
                      item.changed
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Now
                  </span>
                  {item.now === null ? (
                    <span className="italic text-slate-400 dark:text-slate-500 font-sans text-xs">
                      Waiting for a .spl file
                    </span>
                  ) : (
                    <span className="break-all text-slate-900 dark:text-slate-100 font-medium">
                      {item.now}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewMode === 'offsets' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A22] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-medium">Region</th>
                <th className="py-2.5 px-4 font-medium">Offset Range</th>
                <th className="py-2.5 px-4 font-medium text-right">Original Bytes</th>
                <th className="py-2.5 px-4 font-medium text-right">New Bytes</th>
                <th className="py-2.5 px-4 font-medium">Encoding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
              {rows.map((item) => {
                const refLen =
                  item.id === 'year'
                    ? 4
                    : item.refSpan
                      ? item.refSpan.end - item.refSpan.start
                      : 0;
                return (
                  <tr
                    key={item.id}
                    className={
                      item.changed
                        ? 'bg-blue-50/60 dark:bg-blue-950/20'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                      {item.label}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {item.refSpan
                        ? `${formatHexOffset(item.refSpan.lenPos)}–${formatHexOffset(item.refSpan.end)}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-600 dark:text-slate-400">
                      {item.id === 'year' ? '4 B' : `1 + ${refLen} B`}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-900 dark:text-slate-100 font-medium">
                      {item.id === 'year'
                        ? '4 B'
                        : item.newLength !== undefined
                          ? `1 + ${item.newLength} B`
                          : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-500 dark:text-slate-400">
                      {item.id === 'year'
                        ? 'uint32 little-endian'
                        : '1-byte length + ASCII'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {viewMode === 'finder' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A22] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search hex, number, or ASCII inside .spl file"
                value={hexQuery}
                onChange={(e) => setHexQuery(e.target.value)}
                placeholder="0x07E9, E9 07, 2025, or .rox"
                spellCheck={false}
                className="w-full pl-9 pr-3 py-2 font-mono text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              />
            </div>

            {uploadedSpl && (
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setSearchTarget('ref')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    searchTarget === 'ref'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Reference
                </button>
                <button
                  type="button"
                  onClick={() => setSearchTarget('uploaded')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    searchTarget === 'uploaded'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Uploaded .spl
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>
              {activeTargetLabel} ({activeTargetBytes.length.toLocaleString('en-US')} bytes)
            </span>
            <span>
              {searchResult.summary} · {searchResult.matches.length}{' '}
              {searchResult.matches.length === 1 ? 'match' : 'matches'}
            </span>
          </div>

          {searchResult.matches.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
              No byte matches found for <span className="font-mono">{hexQuery}</span>.
            </div>
          ) : (
            <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {searchResult.matches.map((match) => (
                <div
                  key={`${match.offset}-${match.kind}`}
                  className="py-3 space-y-2 text-xs font-mono tabular-nums"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        {formatHexOffset(match.offset)}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        byte {match.offset}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-sans text-slate-500 dark:text-slate-400">
                        {match.kind}
                      </span>
                    </div>
                    {match.uint32LE !== null && (
                      <span className="text-slate-500 dark:text-slate-400">
                        uint16 LE: {match.uint16LE} · uint32 LE: {match.uint32LE}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 dark:bg-slate-900/70 rounded-lg px-3 py-2 border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
                    <span className="text-slate-400 dark:text-slate-500 mr-1.5">
                      {formatHexOffset(match.contextStart)}
                    </span>
                    {match.contextBytes.map((byte, idx) => {
                      const absIdx = match.contextStart + idx;
                      const isHit =
                        absIdx >= match.offset &&
                        absIdx < match.offset + match.matchLen;
                      return (
                        <span
                          key={absIdx}
                          className={`px-1 rounded ${
                            isHit
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {byte.toString(16).toUpperCase().padStart(2, '0')}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
