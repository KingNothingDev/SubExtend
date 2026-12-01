import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import { ByteLedger } from './components/ByteLedger';
import { REF_B64 } from './lib/refData';
import {
  b64ToBytes,
  formatHexOffset,
  formatUint32LEHex,
  parseRef,
  triggerBlobDownload,
  validateName,
} from './lib/splCore';

interface RozFileState {
  name: string;
  bytes: Uint8Array;
}

interface StatusMessage {
  text: string;
  kind: 'ok' | 'warn' | 'bad';
}

export default function App() {
  const builtInRef = useMemo(() => parseRef(b64ToBytes(REF_B64)), []);

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false,
  );

  const parsedRef = builtInRef;
  const [roz, setRoz] = useState<RozFileState | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [yearInput, setYearInput] = useState<string>(String(builtInRef.year + 1));
  const [appliedYear, setAppliedYear] = useState<number>(builtInRef.year + 1);
  const [tsVal, setTsVal] = useState<string>(() =>
    String(Math.floor(Date.now() / 1000)),
  );
  const [msg, setMsg] = useState<StatusMessage | null>(null);

  const rozInputRef = useRef<HTMLInputElement>(null);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('spl-builder-theme', next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  };

  const plan = useMemo(() => {
    const base = roz ? roz.name.slice(0, -4) : '';
    return {
      year: appliedYear,
      splYear: appliedYear - 1,
      title: parsedRef.titleText,
      roxName: roz ? `${tsVal}_${base}.rox` : '',
      rozName: roz ? roz.name : '',
    };
  }, [appliedYear, parsedRef.titleText, tsVal, roz]);

  const typedYear = parseInt(yearInput, 10);
  const isYearPending = Number.isNaN(typedYear) || typedYear !== appliedYear;

  const problems = useMemo(() => {
    const errs: string[] = [];
    const titleErr = validateName(plan.title, 'The relief title', false);
    if (titleErr) errs.push(titleErr);
    if (roz) {
      const splErr = validateName(plan.rozName, 'The .spl file name', true);
      if (splErr) errs.push(splErr);
      const roxErr = validateName(plan.roxName, 'The .rox name', true);
      if (roxErr) errs.push(roxErr);
    }
    return errs;
  }, [plan, roz]);

  const previewOutputSize = useMemo(() => {
    if (!roz || problems.length > 0) return null;
    return roz.bytes.length;
  }, [roz, problems.length]);

  const downloadDisabledReason = !roz
    ? 'Add a .spl file first.'
    : isYearPending
      ? 'Press Update year first.'
      : problems.length > 0
        ? problems[0]
        : '';

  const handleRozFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.spl$/i.test(file.name)) {
      setMsg({
        text: 'That file is not a .spl file. Choose a file that ends in .spl.',
        kind: 'bad',
      });
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length < 0x20) {
      setMsg({
        text: 'That .spl file is too small (missing header at offset 0x1C).',
        kind: 'bad',
      });
      return;
    }
    setRoz({
      name: file.name.replace(/\.spl$/i, '.spl'),
      bytes,
    });
    setTsVal(String(Math.floor(Date.now() / 1000)));
    setMsg(null);
  };

  const applyYear = () => {
    const y = Number(yearInput);
    if (!Number.isInteger(y) || y < 1901 || y > 2100) {
      setMsg({
        text: 'Enter a whole year between 1901 and 2100.',
        kind: 'bad',
      });
      return;
    }
    const stored = y - 1;
    setAppliedYear(y);
    setMsg({
      text: `Year set to ${y}. Offset 0x1C in main.spl will store ${formatHexOffset(stored)} (${formatUint32LEHex(stored)}).`,
      kind: 'ok',
    });
  };

  const handleDownloadSpl = () => {
    if (downloadDisabledReason || !roz) return;
    const out = new Uint8Array(roz.bytes);
    new DataView(out.buffer, out.byteOffset, out.byteLength).setUint32(
      0x1c,
      plan.splYear,
      true,
    );
    triggerBlobDownload('main.spl', out, 'application/octet-stream');
    setMsg({
      text: `Saved main.spl with ${formatHexOffset(plan.splYear)} (${formatUint32LEHex(plan.splYear)}) at offset 0x1C.`,
      kind: 'ok',
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar: 3-zone contract */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#10161D]/90 backdrop-blur-sm">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            SPL Builder
          </a>

          <nav
            aria-label="Sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#timetable"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Timetable
            </a>
            <a
              href="#parameters"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Year & Names
            </a>
            <a
              href="#ledger"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Byte Ledger
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Page Intro */}
        <div className="mb-8 pb-6 border-b border-slate-200 dark:border-slate-800">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
            aSc Substitution Extender
          </h1>
          <p className="mt-2 text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 max-w-[68ch] leading-relaxed">
            Extend your YEAR limitation in aSc Substitution Offline.
          </p>
        </div>

        {/* Two-Column Precision Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column: Steps 1, 2, and Reference */}
          <div className="lg:col-span-5 space-y-8">
            {/* Step 1: Timetable file */}
            <section id="timetable" aria-labelledby="heading-timetable">
              <div className="flex items-baseline gap-2.5 mb-1.5">
                <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                  01
                </span>
                <h2
                  id="heading-timetable"
                  className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Timetable file
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-3.5">
                The filename is written into <span className="font-mono">main.spl</span>. The <span className="font-mono">.rox</span> archive entry is an exact copy of its contents under the new timestamped name.
              </p>

              <div
                onClick={() => rozInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    rozInputRef.current?.click();
                  }
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleRozFile(e.dataTransfer?.files?.[0]);
                }}
                role="button"
                tabIndex={0}
                aria-label="Choose or drop a .spl file"
                className={`group flex items-center gap-4 rounded-xl border-2 border-dashed p-5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/30'
                    : roz
                      ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A22] hover:border-blue-600 dark:hover:border-blue-400'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A22] hover:border-blue-600 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/20'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/60 flex items-center justify-center shrink-0 text-blue-700 dark:text-blue-400">
                  <Upload className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-all">
                    {roz ? roz.name : 'Choose a .spl file or drop it here'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    {roz
                      ? `${roz.bytes.length.toLocaleString('en-US')} bytes · Click or drop to replace`
                      : 'Only .spl files are accepted'}
                  </div>
                </div>
                <input
                  ref={rozInputRef}
                  type="file"
                  accept=".spl"
                  className="sr-only"
                  onChange={(e) => {
                    void handleRozFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </section>

            {/* Step 2: Year and names */}
            <section
              id="parameters"
              aria-labelledby="heading-parameters"
              className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5"
            >
              <div>
                <div className="flex items-baseline gap-2.5 mb-1.5">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                    02
                  </span>
                  <h2
                    id="heading-parameters"
                    className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Set Target Year
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Offset <span className="font-mono">0x1C</span> (28) of <span className="font-mono">main.spl</span> stores <span className="font-mono">year - 1</span> as a 4-byte little-endian integer (e.g. 2026 → <span className="font-mono">0x07E9</span>).
                </p>
              </div>

              {/* Year field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="year-input"
                  className="block text-sm font-medium text-slate-900 dark:text-slate-100"
                >
                  Year
                </label>
                <div className="flex flex-wrap items-stretch gap-2">
                  <input
                    id="year-input"
                    type="number"
                    inputMode="numeric"
                    min={1901}
                    max={2100}
                    step={1}
                    value={yearInput}
                    onChange={(e) => setYearInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyYear();
                    }}
                    className="w-36 font-mono text-sm px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A22] text-slate-900 dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  />
                  <button
                    type="button"
                    onClick={applyYear}
                    className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    Update year
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>
                    Year {appliedYear} stores {formatHexOffset(plan.splYear)} ({formatUint32LEHex(plan.splYear)}) at 0x1C
                  </span>
                  {isYearPending ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans font-semibold text-amber-700 dark:text-amber-400">
                        Pending update
                      </span>
                    </>
                  ) : plan.splYear !== parsedRef.year ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans font-semibold text-blue-700 dark:text-blue-400">
                        Updated
                      </span>
                    </>
                  ) : null}
                </div>
              </div>

            </section>

          </div>

          {/* Right Column: Step 3 Before/After Ledger & Export */}
          <section
            id="ledger"
            aria-labelledby="heading-ledger"
            className="lg:col-span-7 space-y-5"
          >
            <div>
              <div className="flex items-baseline gap-2.5 mb-1.5">
                <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                  03
                </span>
                <h2
                  id="heading-ledger"
                  className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  What changes in main.spl
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                All other binary records, teacher tables, and layout headers are copied from the reference unchanged.
              </p>
            </div>

            <ByteLedger
              parsedRef={parsedRef}
              plan={plan}
              hasRoz={!!roz}
              uploadedSpl={roz}
              outputByteLength={previewOutputSize}
            />

            {/* Export Controls */}
            <div className="pt-2 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadSpl}
                  disabled={!!downloadDisabledReason}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download main.spl</span>
                </button>
              </div>

              {downloadDisabledReason && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {downloadDisabledReason}
                </p>
              )}

              {/* Live Feedback Region */}
              <div role="status" aria-live="polite" className="min-h-6">
                {msg && (
                  <div
                    className={`inline-flex items-center gap-2 text-sm font-medium ${
                      msg.kind === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : msg.kind === 'warn'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {msg.kind === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{msg.text}</span>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
