import React, { useState } from 'react';
import { BarChart3, Box, Layers, TrendingUp, Building2, ShieldAlert, Calendar } from 'lucide-react';

interface InventoryAnalyticsProps {
  hub: any;
  datePreset: 'TODAY' | 'MONTH' | 'YEAR' | 'ALL' | 'CUSTOM';
  dateFrom: string;
  dateTo: string;
  onApplyPreset: (preset: 'TODAY' | 'MONTH' | 'YEAR' | 'ALL') => void;
}

const fmtINR = (val: number | string | undefined) => {
  const n = Number(val || 0);
  return Number.isNaN(n) ? '0' : n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
};

const PALETTE = [
  { main: '#0891b2', top: '#22d3ee', side: '#0e7490' }, // cyan
  { main: '#059669', top: '#34d399', side: '#047857' }, // emerald
  { main: '#4f46e5', top: '#818cf8', side: '#3730a3' }, // indigo
  { main: '#d97706', top: '#fbbf24', side: '#b45309' }, // amber
  { main: '#e11d48', top: '#fb7185', side: '#9f1239' }, // rose
  { main: '#7c3aed', top: '#a78bfa', side: '#5b21b6' }, // violet
];

export const InventoryAnalytics2D3D: React.FC<InventoryAnalyticsProps> = ({
  hub,
  datePreset,
  dateFrom,
  dateTo,
  onApplyPreset,
}) => {
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);

  const analytics = hub?.analytics || {};
  const kpis = hub?.kpis || {};
  const dailyTrend: any[] = analytics.daily_trend || [];
  const categoryBreakdown: any[] = analytics.category_breakdown || [];
  const topSelling: any[] = analytics.top_selling_items || [];
  const topSuppliers: any[] = analytics.top_suppliers || [];
  const health = analytics.stock_health || {
    healthy_count: 0,
    low_stock_count: 0,
    expiring_soon_count: 0,
    expired_count: 0,
    total_stock_value: 0,
  };

  // Fallback synthetic single-point bar if trend has no entries yet
  const chartData =
    dailyTrend.length > 0
      ? dailyTrend
      : [
          {
            date: dateTo || 'Today',
            label: 'Current',
            purchase_value: Number(kpis.total_purchase_value || 0),
            sales_value: Number(kpis.total_sales_value || 0),
            purchase_units: Number(kpis.total_purchased_units || 0),
            sales_units: Number(kpis.total_sold_units || 0),
          },
        ];

  const maxTrendVal = Math.max(
    100,
    ...chartData.map((d) => Math.max(Number(d.purchase_value || 0), Number(d.sales_value || 0)))
  );

  // Build Pie / 3D Extruded Pie slices
  const totalCatUnits = Math.max(
    1,
    categoryBreakdown.reduce((acc, c) => acc + Number(c.units || 0), 0)
  );
  const pieSlices = (() => {
    let startAngle = 0;
    return categoryBreakdown.map((cat, idx) => {
      const frac = Number(cat.units || 0) / totalCatUnits;
      const angle = frac * Math.PI * 2;
      const endAngle = startAngle + angle;
      const slice = {
        ...cat,
        startAngle,
        endAngle,
        pct: Math.round(frac * 100),
        color: PALETTE[idx % PALETTE.length],
      };
      startAngle = endAngle;
      return slice;
    });
  })();

  const describeArc = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    startAngle: number,
    endAngle: number
  ) => {
    // Full circle safeguard
    const safeEnd = endAngle - startAngle >= Math.PI * 1.999 ? startAngle + Math.PI * 1.999 : endAngle;
    const x1 = cx + rx * Math.cos(startAngle);
    const y1 = cy + ry * Math.sin(startAngle);
    const x2 = cx + rx * Math.cos(safeEnd);
    const y2 = cy + ry * Math.sin(safeEnd);
    const largeArc = safeEnd - startAngle > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${x1} ${y1} A ${rx} ${ry} 0 ${largeArc} 1 ${x2} ${y2} Z`;
  };

  const maxSupplierVal = Math.max(
    1,
    ...topSuppliers.map((s) => Number(s.purchase_value || s.units_taken || 0))
  );
  const maxSellingVal = Math.max(
    1,
    ...topSelling.map((s) => Number(s.revenue || s.units_sold || 0))
  );

  return (
    <div className="space-y-5">
      {/* Control Bar: 2D / 3D Mode Switcher + Date Presets */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mr-1">
            <Calendar className="w-4 h-4 text-cyan-600" />
            Analytics Period:
          </span>
          {(
            [
              { id: 'TODAY', label: 'Today' },
              { id: 'MONTH', label: 'This Month' },
              { id: 'YEAR', label: 'This Year' },
              { id: 'ALL', label: 'All Time' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onApplyPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                datePreset === p.id
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
          <span className="text-[11px] text-slate-400 font-mono ml-1">
            ({dateFrom || 'Start'} → {dateTo || 'Today'})
          </span>
        </div>

        {/* 2D vs 3D Toggle */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('2D')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === '2D'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            2D Flat Charts
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3D')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              viewMode === '3D'
                ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            3D Isometric View
          </button>
        </div>
      </div>

      {/* Executive Valuation Banner */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-md">
          <div className="text-[11px] font-semibold uppercase opacity-85">Total Stock Valuation</div>
          <div className="text-2xl font-extrabold mt-1">₹{fmtINR(health.total_stock_value)}</div>
          <div className="text-[11px] opacity-80 mt-0.5">{kpis.total_items_catalog ?? 0} catalog items</div>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md">
          <div className="text-[11px] font-semibold uppercase opacity-85">Sales Revenue</div>
          <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_sales_value)}</div>
          <div className="text-[11px] opacity-80 mt-0.5">{kpis.total_sold_units ?? 0} units moved</div>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-md">
          <div className="text-[11px] font-semibold uppercase opacity-85">Purchases Taken</div>
          <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_purchase_value)}</div>
          <div className="text-[11px] opacity-80 mt-0.5">{kpis.total_purchased_units ?? 0} units received</div>
        </div>
        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-600 to-amber-600 text-white shadow-md">
          <div className="text-[11px] font-semibold uppercase opacity-85">Write-Offs &amp; Expiry Risk</div>
          <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_writeoff_value)}</div>
          <div className="text-[11px] opacity-80 mt-0.5">
            {health.expired_count} expired • {health.expiring_soon_count} expiring ≤90d
          </div>
        </div>
      </div>

      {/* ROW 1: Purchases vs Sales 2D/3D Bar Chart + Stock Category 2D/3D Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main 2D / 3D Grouped Bar Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-cyan-600" />
                Purchases vs Sales Trend ({viewMode} Mode)
              </h3>
              <p className="text-[11px] text-slate-500">
                Compare daily stock intake value against pharmacy &amp; direct sales revenue.
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-3 rounded-xs bg-cyan-600 inline-block" /> Purchases (₹)
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" /> Sales (₹)
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${Math.max(540, chartData.length * 76 + 70)} 270`}
              className="w-full h-64 min-w-[460px]"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const y = 225 - t * 180;
                const val = Math.round(maxTrendVal * t);
                return (
                  <g key={i}>
                    <line x1="55" y1={y} x2={Math.max(520, chartData.length * 76 + 50)} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="48" y={y + 4} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                      ₹{val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                    </text>
                  </g>
                );
              })}

              {/* 3D Isometric Floor Plane */}
              {viewMode === '3D' && (
                <polygon
                  points={`55,225 ${Math.max(520, chartData.length * 76 + 50)},225 ${Math.max(534, chartData.length * 76 + 64)},213 69,213`}
                  fill="#f1f5f9"
                  stroke="#cbd5e1"
                />
              )}

              {/* Bars */}
              {chartData.map((d, idx) => {
                const baseX = 72 + idx * 74;
                const pH = Math.max(4, (Number(d.purchase_value || 0) / maxTrendVal) * 180);
                const sH = Math.max(4, (Number(d.sales_value || 0) / maxTrendVal) * 180);
                const pY = 225 - pH;
                const sY = 225 - sH;
                const w = 22;
                const dx = 10;
                const dy = 7;
                const isHov = hoveredBar === d.date;

                return (
                  <g
                    key={d.date + idx}
                    onMouseEnter={() => setHoveredBar(d.date)}
                    onMouseLeave={() => setHoveredBar(null)}
                    className="cursor-pointer"
                  >
                    {/* Purchase Bar */}
                    {viewMode === '3D' ? (
                      <g opacity={isHov ? 1 : 0.92}>
                        <rect x={baseX} y={pY} width={w} height={pH} fill="#0891b2" />
                        <polygon
                          points={`${baseX},${pY} ${baseX + dx},${pY - dy} ${baseX + w + dx},${pY - dy} ${baseX + w},${pY}`}
                          fill="#22d3ee"
                        />
                        <polygon
                          points={`${baseX + w},${pY} ${baseX + w + dx},${pY - dy} ${baseX + w + dx},${225 - dy} ${baseX + w},225`}
                          fill="#0e7490"
                        />
                      </g>
                    ) : (
                      <rect x={baseX} y={pY} width={w} height={pH} rx="4" fill="#0891b2" opacity={isHov ? 1 : 0.9} />
                    )}

                    {/* Sales Bar */}
                    {viewMode === '3D' ? (
                      <g opacity={isHov ? 1 : 0.92}>
                        <rect x={baseX + w + 8} y={sY} width={w} height={sH} fill="#10b981" />
                        <polygon
                          points={`${baseX + w + 8},${sY} ${baseX + w + 8 + dx},${sY - dy} ${baseX + 2 * w + 8 + dx},${sY - dy} ${baseX + 2 * w + 8},${sY}`}
                          fill="#6ee7b7"
                        />
                        <polygon
                          points={`${baseX + 2 * w + 8},${sY} ${baseX + 2 * w + 8 + dx},${sY - dy} ${baseX + 2 * w + 8 + dx},${225 - dy} ${baseX + 2 * w + 8},225`}
                          fill="#047857"
                        />
                      </g>
                    ) : (
                      <rect x={baseX + w + 8} y={sY} width={w} height={sH} rx="4" fill="#10b981" opacity={isHov ? 1 : 0.9} />
                    )}

                    {/* Value Tooltip on Hover */}
                    {isHov && (
                      <g>
                        <rect x={baseX - 10} y={Math.min(pY, sY) - 34} width="96" height="24" rx="6" fill="#0f172a" />
                        <text x={baseX + 38} y={Math.min(pY, sY) - 18} textAnchor="middle" fontSize="9.5" fill="#ffffff" fontWeight="bold">
                          P:₹{fmtINR(d.purchase_value)} | S:₹{fmtINR(d.sales_value)}
                        </text>
                      </g>
                    )}

                    {/* X-axis label */}
                    <text x={baseX + w + 4} y="246" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* 2D Donut / 3D Extruded Pie Chart: Stock Category Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Box className="w-4 h-4 text-indigo-600" />
              Stock Mix by Category ({viewMode})
            </h3>
            <p className="text-[11px] text-slate-500">Live units &amp; valuation across item types.</p>
          </div>

          <div className="flex items-center justify-center my-3">
            {pieSlices.length === 0 ? (
              <div className="text-xs text-slate-400 py-10">No stock items available yet.</div>
            ) : (
              <svg viewBox="0 0 240 190" className="w-56 h-44">
                {/* 3D Extruded Cylinder Side Rim */}
                {viewMode === '3D' &&
                  pieSlices.map((sl, i) => (
                    <path
                      key={`depth-${i}`}
                      d={describeArc(120, 102, 86, 54, sl.startAngle, sl.endAngle)}
                      fill={sl.color.side}
                    />
                  ))}
                {/* Top Face */}
                {pieSlices.map((sl, i) => (
                  <path
                    key={`top-${i}`}
                    d={describeArc(120, viewMode === '3D' ? 84 : 95, 86, viewMode === '3D' ? 54 : 86, sl.startAngle, sl.endAngle)}
                    fill={viewMode === '3D' ? sl.color.main : sl.color.main}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                ))}
                {/* Center Donut Hole in 2D */}
                {viewMode === '2D' && (
                  <>
                    <circle cx="120" cy="95" r="44" fill="#ffffff" />
                    <text x="120" y="92" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0f172a">
                      {totalCatUnits}
                    </text>
                    <text x="120" y="108" textAnchor="middle" fontSize="9.5" fill="#64748b">
                      Total Units
                    </text>
                  </>
                )}
              </svg>
            )}
          </div>

          <div className="space-y-1.5 text-xs">
            {pieSlices.map((sl, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: sl.color.main }} />
                  <span className="font-semibold text-slate-700 truncate">{sl.name}</span>
                </div>
                <span className="font-mono text-slate-900 font-bold shrink-0">
                  {sl.units} u ({sl.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ROW 2: Top Moving Items + Top Suppliers + Stock Health Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Top Moving / Selling Items */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            Top Selling / Issued Items
          </h3>
          {topSelling.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">No sales recorded in this period.</div>
          ) : (
            <div className="space-y-2.5">
              {topSelling.map((it, idx) => {
                const pct = Math.max(8, Math.round((Number(it.revenue || it.units_sold) / maxSellingVal) * 100));
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate pr-2">{it.item_name}</span>
                      <span className="font-mono font-bold text-emerald-700 shrink-0">
                        {it.units_sold} u • ₹{fmtINR(it.revenue)}
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          viewMode === '3D'
                            ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 shadow-inner'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Suppliers by Purchase Volume */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-cyan-600" />
            Top Suppliers (Purchased Value)
          </h3>
          {topSuppliers.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">No supplier purchases yet.</div>
          ) : (
            <div className="space-y-2.5">
              {topSuppliers.map((sup, idx) => {
                const pct = Math.max(8, Math.round((Number(sup.purchase_value || sup.units_taken) / maxSupplierVal) * 100));
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate pr-2">{sup.supplier_name}</span>
                      <span className="font-mono font-bold text-cyan-700 shrink-0">
                        {sup.units_taken} u • ₹{fmtINR(sup.purchase_value)}
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          viewMode === '3D'
                            ? 'bg-gradient-to-b from-cyan-400 via-cyan-600 to-blue-800 shadow-inner'
                            : 'bg-cyan-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Stock Health & Risk Summary */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            Stock Health &amp; Expiry Risk
          </h3>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[10px] font-bold uppercase text-emerald-700">Healthy Items</div>
              <div className="text-2xl font-extrabold text-emerald-800 mt-1">{health.healthy_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[10px] font-bold uppercase text-amber-700">Low Stock</div>
              <div className="text-2xl font-extrabold text-amber-800 mt-1">{health.low_stock_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-orange-50 border border-orange-200">
              <div className="text-[10px] font-bold uppercase text-orange-700">Expiring ≤90d</div>
              <div className="text-2xl font-extrabold text-orange-800 mt-1">{health.expiring_soon_count}</div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[10px] font-bold uppercase text-rose-700">Expired Batches</div>
              <div className="text-2xl font-extrabold text-rose-800 mt-1">{health.expired_count}</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 pt-1">
            Tip: Switch to <strong>Expiry &amp; Low-Stock Alerts</strong> in the sidebar for one-click restocking or expired batch write-off.
          </p>
        </div>
      </div>
    </div>
  );
};
