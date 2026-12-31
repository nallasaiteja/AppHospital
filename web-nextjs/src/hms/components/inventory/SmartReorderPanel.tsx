import React, { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  Download,
  FilePlus2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  PackagePlus,
} from 'lucide-react';
import { pharmacyService } from '../../services/api';

interface SmartReorderItem {
  medicine_id: string;
  item_name: string;
  generic_name: string;
  sku: string;
  pack_size: string;
  supplier_id: string | null;
  supplier_name: string;
  current_stock: number;
  reorder_level: number;
  sold_in_lookback: number;
  avg_daily_sale: number;
  projected_need: number;
  days_of_stock_left: number | null;
  suggested_order_qty: number;
  unit_cost: string;
  estimated_cost: string;
  urgency: 'CRITICAL' | 'HIGH' | 'NORMAL';
  reason: string;
}

interface SmartReorderPanelProps {
  onRestockItem: (medicineId: string, unitCost?: string | number) => void;
  onPOGenerated?: () => void;
}

const fmtINR = (v: number | string) => {
  const n = Number(v || 0);
  return isNaN(n) ? '0.00' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const SmartReorderPanel: React.FC<SmartReorderPanelProps> = ({ onRestockItem, onPOGenerated }) => {
  const [mode, setMode] = useState<'combined' | 'min_stock' | 'sale_basis'>('combined');
  const [lookbackDays, setLookbackDays] = useState<number>(30);
  const [coverDays, setCoverDays] = useState<number>(30);
  const [loading, setLoading] = useState<boolean>(false);
  const [creatingPO, setCreatingPO] = useState<boolean>(false);
  const [items, setItems] = useState<SmartReorderItem[]>([]);
  const [summary, setSummary] = useState({
    items_to_reorder: 0,
    critical_count: 0,
    total_suggested_units: 0,
    estimated_po_value: '0.00',
  });
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [customQtys, setCustomQtys] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pharmacyService.getSmartReorder({
        mode,
        lookback_days: lookbackDays,
        cover_days: coverDays,
      });
      const list: SmartReorderItem[] = res?.items || [];
      setItems(list);
      setSummary(
        res?.summary || {
          items_to_reorder: 0,
          critical_count: 0,
          total_suggested_units: 0,
          estimated_po_value: '0.00',
        }
      );
      const nextSel: Record<string, boolean> = {};
      const nextQty: Record<string, number> = {};
      list.forEach((it) => {
        nextSel[it.medicine_id] = it.urgency === 'CRITICAL' || it.urgency === 'HIGH';
        nextQty[it.medicine_id] = it.suggested_order_qty;
      });
      setSelectedIds(nextSel);
      setCustomQtys(nextQty);
    } catch (e: any) {
      setToast({
        type: 'error',
        text: e?.response?.data?.error || 'Could not load Smart Auto-Reorder suggestions.',
      });
    } finally {
      setLoading(false);
    }
  }, [mode, lookbackDays, coverDays]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedItems = items.filter((it) => selectedIds[it.medicine_id] && (customQtys[it.medicine_id] || 0) > 0);
  const allSelected = items.length > 0 && items.every((it) => selectedIds[it.medicine_id]);

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    items.forEach((it) => {
      next[it.medicine_id] = !allSelected;
    });
    setSelectedIds(next);
  };

  const handleExportCSV = () => {
    const rowsToExport = selectedItems.length > 0 ? selectedItems : items;
    if (rowsToExport.length === 0) return;
    const headers = [
      'Item Name',
      'SKU',
      'Pack',
      'Supplier',
      'Current Stock',
      'Min Reorder Level',
      `Sold (${lookbackDays}d)`,
      'Avg Daily Sale',
      'Days Left',
      'Order Qty',
      'Unit Cost (INR)',
      'Est. Total (INR)',
      'Urgency',
      'Reason',
    ];
    const escape = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escape).join(','),
      ...rowsToExport.map((it) => {
        const qty = customQtys[it.medicine_id] ?? it.suggested_order_qty;
        const est = (qty * Number(it.unit_cost || 0)).toFixed(2);
        return [
          it.item_name,
          it.sku,
          it.pack_size,
          it.supplier_name,
          it.current_stock,
          it.reorder_level,
          it.sold_in_lookback,
          it.avg_daily_sale,
          it.days_of_stock_left ?? 'N/A',
          qty,
          it.unit_cost,
          est,
          it.urgency,
          it.reason,
        ]
          .map(escape)
          .join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart_reorder_${mode}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateDraftPO = async () => {
    if (selectedItems.length === 0) {
      setToast({ type: 'error', text: 'Select at least one item with Order Qty > 0 to generate a Draft PO.' });
      return;
    }
    setCreatingPO(true);
    setToast(null);
    try {
      const payload = {
        items: selectedItems.map((it) => ({
          medicine_id: it.medicine_id,
          supplier_id: it.supplier_id,
          quantity: Number(customQtys[it.medicine_id] ?? it.suggested_order_qty),
          unit_cost: it.unit_cost,
        })),
      };
      const res = await pharmacyService.createSmartReorderPOs(payload);
      const poNums = (res?.purchase_orders || []).map((p: any) => `${p.po_number} (${p.supplier_name})`).join(', ');
      setToast({
        type: 'success',
        text: `${res?.message || 'Draft PO created.'}${poNums ? ` — ${poNums}` : ''}`,
      });
      onPOGenerated?.();
    } catch (e: any) {
      setToast({
        type: 'error',
        text: e?.response?.data?.error || 'Failed to generate Draft Purchase Order.',
      });
    } finally {
      setCreatingPO(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-teal-200/80 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-teal-50/80 via-emerald-50/40 to-white border-b border-teal-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-600" />
            Smart Auto-Reorder List
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
              Min Stock + Sales Velocity
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculates what to order next using current non-expired stock, minimum levels, and last {lookbackDays} days of sales/dispense velocity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={items.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-200 bg-white text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV {selectedItems.length > 0 ? `(${selectedItems.length})` : ''}
          </button>
          <button
            type="button"
            onClick={handleGenerateDraftPO}
            disabled={creatingPO || selectedItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 !text-white text-xs font-bold hover:bg-teal-700 shadow-xs disabled:opacity-50"
          >
            <FilePlus2 className="w-3.5 h-3.5 !text-white" />
            {creatingPO ? 'Creating PO...' : `Generate Draft PO (${selectedItems.length})`}
          </button>
        </div>
      </div>

      {/* Controls & KPI Strip */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'combined', label: 'Combined (Min Stock + Sales)' },
            { id: 'min_stock', label: 'Min Stock Basis' },
            { id: 'sale_basis', label: 'Sale Velocity Basis' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                mode === opt.id
                  ? 'bg-teal-600 !text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-teal-300 hover:text-teal-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-slate-600 font-medium">
            <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
            Sales Lookback:
            <select
              value={lookbackDays}
              onChange={(e) => setLookbackDays(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
            >
              <option value={15}>Last 15 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={60}>Last 60 Days</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-slate-600 font-medium">
            Target Cover:
            <select
              value={coverDays}
              onChange={(e) => setCoverDays(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
            >
              <option value={15}>15 Days</option>
              <option value={30}>30 Days</option>
              <option value={45}>45 Days</option>
              <option value={60}>60 Days</option>
            </select>
          </label>
        </div>
      </div>

      {/* Summary Pills */}
      <div className="px-4 py-3 border-b border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white">
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Items To Reorder</div>
          <div className="text-base font-extrabold text-slate-900 mt-0.5">{summary.items_to_reorder}</div>
        </div>
        <div className="rounded-xl bg-rose-50/70 border border-rose-200/70 px-3 py-2">
          <div className="text-[10px] uppercase font-bold tracking-wider text-rose-700">Critical (0 Stock / ≤7d)</div>
          <div className="text-base font-extrabold text-rose-800 mt-0.5">{summary.critical_count}</div>
        </div>
        <div className="rounded-xl bg-teal-50/70 border border-teal-200/70 px-3 py-2">
          <div className="text-[10px] uppercase font-bold tracking-wider text-teal-700">Suggested Units</div>
          <div className="text-base font-extrabold text-teal-900 mt-0.5">
            {Number(summary.total_suggested_units || 0).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2">
          <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-700">Est. Reorder Value</div>
          <div className="text-base font-extrabold text-emerald-900 mt-0.5">₹{fmtINR(summary.estimated_po_value)}</div>
        </div>
      </div>

      {toast && (
        <div
          className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-3 text-left w-8">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label="Select all reorder items"
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
              </th>
              <th className="py-2.5 px-3 text-left">Item &amp; Supplier</th>
              <th className="py-2.5 px-3 text-right">Stock / Min</th>
              <th className="py-2.5 px-3 text-right">Sold ({lookbackDays}d)</th>
              <th className="py-2.5 px-3 text-center">Days Left</th>
              <th className="py-2.5 px-3 text-left">Trigger</th>
              <th className="py-2.5 px-3 text-right">Order Qty</th>
              <th className="py-2.5 px-3 text-right">Est. Cost (₹)</th>
              <th className="py-2.5 px-3 text-right">Quick Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-500">
                  Calculating live stock &amp; sales velocity...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-emerald-700 font-semibold">
                  All items are well-stocked for the selected {mode.replace('_', ' ')} criteria.
                </td>
              </tr>
            ) : (
              items.map((it) => {
                const orderQty = customQtys[it.medicine_id] ?? it.suggested_order_qty;
                const estLine = orderQty * Number(it.unit_cost || 0);
                const urgencyCls =
                  it.urgency === 'CRITICAL'
                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                    : it.urgency === 'HIGH'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-teal-100 text-teal-800 border-teal-200';
                return (
                  <tr key={it.medicine_id} className="hover:bg-teal-50/30 transition-colors">
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={!!selectedIds[it.medicine_id]}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [it.medicine_id]: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">
                        {it.item_name}{' '}
                        {it.sku && <span className="text-[10px] font-mono text-slate-400">({it.sku})</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {it.supplier_name} • {it.pack_size}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <span className={it.current_stock <= it.reorder_level ? 'font-extrabold text-rose-700' : 'font-bold text-slate-800'}>
                        {it.current_stock}
                      </span>
                      <span className="text-slate-400"> / {it.reorder_level}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <div className="font-semibold text-slate-800">{it.sold_in_lookback}</div>
                      <div className="text-[10px] text-slate-400">{it.avg_daily_sale}/day</div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {it.days_of_stock_left !== null ? (
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${urgencyCls}`}
                        >
                          {it.days_of_stock_left}d
                        </span>
                      ) : (
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${urgencyCls}`}>
                          {it.urgency}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{it.reason}</td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min={1}
                        value={orderQty}
                        onChange={(e) =>
                          setCustomQtys((prev) => ({
                            ...prev,
                            [it.medicine_id]: Math.max(0, Number(e.target.value || 0)),
                          }))
                        }
                        className="w-20 text-right rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800">
                      ₹{fmtINR(estLine)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onRestockItem(it.medicine_id, it.unit_cost)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 !text-white text-[11px] font-bold hover:bg-teal-700"
                      >
                        <PackagePlus className="w-3 h-3 !text-white" />
                        Restock
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
