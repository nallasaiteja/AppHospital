import React, { useEffect, useState } from 'react';
import { Calculator, Copy, Check, Delete, X } from 'lucide-react';

export const QuickCalculatorWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState<string>('0');
  const [history, setHistory] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const safeEvaluate = (raw: string): string | null => {
    const cleaned = raw.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
    if (!cleaned) return '0';
    // Allow only digits, operators, decimals, parentheses, spaces
    if (!/^[0-9+\-*/.%()\s]+$/.test(cleaned)) return null;
    try {
      // Convert percentage like "200+10%" or "50%" cleanly
      const normalized = cleaned.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${normalized});`)();
      if (typeof val !== 'number' || !Number.isFinite(val)) return null;
      return Number.isInteger(val) ? String(val) : String(parseFloat(val.toFixed(4)));
    } catch {
      return null;
    }
  };

  const append = (ch: string) => {
    setExpr((prev) => {
      const next = prev + ch;
      const preview = safeEvaluate(next);
      if (preview !== null) setResult(preview);
      return next;
    });
  };

  const clearAll = () => {
    setExpr('');
    setResult('0');
  };

  const backspace = () => {
    setExpr((prev) => {
      const next = prev.slice(0, -1);
      const preview = safeEvaluate(next);
      setResult(preview ?? '0');
      return next;
    });
  };

  const calculate = () => {
    const evaluated = safeEvaluate(expr);
    if (evaluated !== null) {
      if (expr && expr !== evaluated) {
        setHistory((prev) => [`${expr} = ${evaluated}`, ...prev].slice(0, 4));
      }
      setExpr(evaluated);
      setResult(evaluated);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Keyboard support while calculator popover is open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Do not hijack typing if user focused an input/textarea on the page
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^[0-9.]$/.test(e.key)) {
        e.preventDefault();
        append(e.key);
      } else if (e.key === '+') {
        e.preventDefault();
        append('+');
      } else if (e.key === '-') {
        e.preventDefault();
        append('−');
      } else if (e.key === '*') {
        e.preventDefault();
        append('×');
      } else if (e.key === '/') {
        e.preventDefault();
        append('÷');
      } else if (e.key === '%') {
        e.preventDefault();
        append('%');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        calculate();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, expr]);

  const keys = [
    { label: 'C', action: clearAll, style: 'bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200' },
    { label: '⌫', action: backspace, style: 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200', icon: Delete },
    { label: '%', action: () => append('%'), style: 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200' },
    { label: '÷', action: () => append('÷'), style: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border-cyan-200 font-extrabold' },

    { label: '7', action: () => append('7'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '8', action: () => append('8'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '9', action: () => append('9'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '×', action: () => append('×'), style: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border-cyan-200 font-extrabold' },

    { label: '4', action: () => append('4'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '5', action: () => append('5'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '6', action: () => append('6'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '−', action: () => append('−'), style: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border-cyan-200 font-extrabold' },

    { label: '1', action: () => append('1'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '2', action: () => append('2'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '3', action: () => append('3'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '+', action: () => append('+'), style: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border-cyan-200 font-extrabold' },

    { label: '00', action: () => append('00'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '0', action: () => append('0'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200' },
    { label: '.', action: () => append('.'), style: 'bg-white text-slate-900 hover:bg-slate-50 border-slate-200 font-extrabold' },
    { label: '=', action: calculate, style: 'bg-cyan-600 text-white hover:bg-cyan-700 border-cyan-600 font-extrabold' },
  ];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition ${
          open
            ? 'bg-cyan-600 text-white border-cyan-600 shadow-sm'
            : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-200'
        }`}
        title="Quick Desk Calculator"
      >
        <Calculator className="w-4 h-4" />
        <span className="hidden sm:inline">Calculator</span>
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-2xl p-3.5 z-50 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 text-cyan-600" />
              Desk Calculator
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopy}
                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 flex items-center gap-1"
                title="Copy result"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close calculator"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Display */}
          <div className="bg-slate-900 rounded-xl p-3 text-right font-mono">
            <div className="text-[11px] text-slate-400 truncate min-h-[16px]">
              {expr || '0'}
            </div>
            <div className="text-2xl font-extrabold text-white truncate mt-0.5">
              {Number(result).toLocaleString('en-IN', { maximumFractionDigits: 4 })}
            </div>
          </div>

          {/* Keypad */}
          <div className="grid grid-cols-4 gap-1.5">
            {keys.map((k, idx) => (
              <button
                key={idx}
                type="button"
                onClick={k.action}
                className={`h-10 rounded-xl border text-sm font-bold flex items-center justify-center transition active:scale-95 ${k.style}`}
              >
                {k.icon ? <k.icon className="w-4 h-4" /> : k.label}
              </button>
            ))}
          </div>

          {/* Recent Tape */}
          {history.length > 0 && (
            <div className="border-t border-slate-100 pt-2 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-400">Recent</div>
              {history.map((h, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    const ans = h.split('=').pop()?.trim() || '';
                    setExpr(ans);
                    setResult(ans);
                  }}
                  className="w-full text-right text-[11px] font-mono text-slate-600 hover:text-cyan-700 truncate block"
                >
                  {h}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
