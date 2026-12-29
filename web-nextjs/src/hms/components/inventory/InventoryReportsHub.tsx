import React, { useState } from 'react';
import { ArrowRight, Download, ArrowLeft, FileSpreadsheet, Search, RefreshCw } from 'lucide-react';
import { pharmacyService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import { AlertBanner } from '../common/AlertBanner';

interface ReportCardDef {
  key: string;
  title: string;
  desc: string;
}

const REPORT_GROUPS: { group: string; cards: ReportCardDef[] }[] = [
  {
    group: 'Stock Reports',
    cards: [
      { key: 'batchwise_stock', title: 'Batchwise Stock Report', desc: 'Detailed view of the current batch-level stock status of the inventory.' },
      { key: 'expiry', title: 'Expiry Report', desc: 'Detailed view of all items which are expired or about to expire.' },
      { key: 'stock_adjustment', title: 'Stock Adjustment', desc: 'Detailed view of all stocks which are adjusted or written off.' },
      { key: 'non_moving', title: 'Non Moving Items', desc: 'Detailed view to understand items which are not sold recently.' },
      { key: 'low_stock', title: 'Low Stock', desc: 'Detailed view to see which items are below the set threshold.' },
      { key: 'item_master', title: 'Item Master Report', desc: 'Detailed view of the item master with HSN, GST%, Rack & Schedule.' },
      { key: 'schedule_h', title: 'Schedule H/H1/X/G Report', desc: 'Detailed view of all the Schedule H/H1/X/G drugs sold.' },
      { key: 'itemwise_stock', title: 'Itemwise Stock Report', desc: 'Current itemwise stock status with sales and purchase for a time range.' },
      { key: 'stock_audit', title: 'Stock Audit Report', desc: 'Detailed immutable audit trail of every stock movement.' },
      { key: 'opening_stock', title: 'Opening Stock Report', desc: 'Detailed view of the opening & closing stock status of inventory.' },
    ],
  },
  {
    group: 'Sales Reports',
    cards: [
      { key: 'itemwise_sales', title: 'Itemwise Sales Report', desc: 'Detailed itemwise information of all items sold.' },
      { key: 'batchwise_sales', title: 'Batchwise Sales Report', desc: 'Detailed view of the batchwise information of all items sold.' },
      { key: 'itemwise_margin', title: 'Itemwise Sales Margin', desc: 'Detailed itemwise view of the gross profit margin generated in sales.' },
      { key: 'staffwise_sales', title: 'Staffwise Sales Report', desc: 'Detailed view of staffwise sales & billing performance.' },
    ],
  },
  {
    group: 'Purchase Reports',
    cards: [
      { key: 'batchwise_purchase', title: 'Batchwise Purchase Report', desc: 'Detailed view of the batchwise information of all items purchased.' },
      { key: 'daily_summary', title: 'Daily Summary Report', desc: 'Detailed daily purchase vs sales summary report for a time range.' },
      { key: 'supplier_due_date', title: 'Supplier Due Date Report', desc: 'Detailed supplier payment due date & overdue invoice report.' },
    ],
  },
  {
    group: 'GST Reports',
    cards: [
      { key: 'gstr_sales', title: 'GSTR Sales', desc: 'Detailed view with GST breakup (CGST + SGST) of Sales.' },
      { key: 'gstr_purchase', title: 'GSTR Purchase', desc: 'Detailed view with GST breakup & ITC of Purchases.' },
      { key: 'gstr_1', title: 'GSTR-1 Report', desc: 'Detailed view of outward supplies HSN & slab-level summary.' },
      { key: 'gstr_2a', title: 'GSTR-2A Report', desc: 'Auto-drafted statement that provides ITC details based on supplier data.' },
      { key: 'gstr_3b', title: 'GSTR-3B Report', desc: 'Simplified summary return to declare net GST liabilities for a tax period.' },
    ],
  },
];

interface Props {
  branchId?: string;
}

export const InventoryReportsHub: React.FC<Props> = ({ branchId }) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [search, setSearch] = useState('');

  const loadReport = async (key: string, f = dateFrom, t = dateTo) => {
    setSelectedKey(key);
    setLoading(true);
    setError(null);
    try {
      const res = await pharmacyService.getInventoryERPReport(key, {
        date_from: f || undefined,
        date_to: t || undefined,
        branch_id: branchId,
      });
      setReportData(res);
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const exportCSV = () => {
    if (!reportData || !reportData.columns?.length) return;
    const cols: string[] = reportData.columns;
    const rows: any[] = reportData.rows || [];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportData.report_key}_${dateFrom || 'all'}_${dateTo || 'today'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (selectedKey && reportData) {
    const cols: string[] = reportData.columns || [];
    const rawRows: any[] = reportData.rows || [];
    const q = search.trim().toLowerCase();
    const filteredRows = q
      ? rawRows.filter((r) => cols.some((c) => String(r[c] ?? '').toLowerCase().includes(q)))
      : rawRows;

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedKey(null);
                setReportData(null);
              }}
              className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
              title="Back to All Reports"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{reportData.title}</h2>
              <p className="text-xs text-slate-500">{reportData.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            />
            <button
              type="button"
              onClick={() => loadReport(selectedKey, dateFrom, dateTo)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Apply
            </button>
            <button
              type="button"
              onClick={exportCSV}
              className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

        {/* Summary Chips */}
        {reportData.summary && (
          <div className="flex flex-wrap gap-3">
            {Object.entries(reportData.summary).map(([k, v]) => (
              <div key={k} className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-xs">
                <div className="text-[10px] font-bold uppercase text-slate-400">{k}</div>
                <div className="text-sm font-extrabold text-blue-800 font-mono">{String(v)}</div>
              </div>
            ))}
          </div>
        )}

        {/* Report Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">Showing {filteredRows.length} rows</span>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter rows..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {cols.map((c) => (
                    <th key={c} className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, cols.length)} className="py-10 text-center text-slate-400">
                      No records found for the selected date range.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {cols.map((c) => (
                        <td key={c} className="py-2 px-3 whitespace-nowrap text-slate-800">
                          {String(row[c] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}

      {REPORT_GROUPS.map((section) => (
        <div key={section.group} className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-teal-600" />
            {section.group}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {section.cards.map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => loadReport(card.key)}
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-teal-400 shadow-xs hover:shadow-md transition overflow-hidden flex items-stretch text-left"
              >
                <div className="p-4 flex-1 min-w-0">
                  <div className="text-xs font-extrabold text-slate-800 group-hover:text-teal-800">
                    {card.title}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
                <div className="w-10 bg-teal-50 group-hover:bg-teal-600 text-teal-700 group-hover:!text-white border-l border-teal-100 flex items-center justify-center shrink-0 transition">
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
