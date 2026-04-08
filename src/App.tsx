import { useState, useEffect } from "react";
import {
  TrendingUp, Users, Eye, MousePointerClick, DollarSign,
  Search, Globe, ArrowUpRight, Megaphone, BarChart3,
  Activity, Timer, ScrollText, Crosshair,
  Flame, Thermometer, Building2, User, Clock, ExternalLink, ChevronRight,
} from "lucide-react";
// Data loaded at runtime from /data.json (served as static file by Vercel)

type DateRange = 7 | 30 | 90 | "lm";
const RANGE_LABELS: Record<string, string> = { 7: "7 days", 30: "30 days", 90: "90 days", lm: "Last Month" };

interface DashboardPayload {
  data: Record<string, Record<string, { data: any; fetchedAt: string }>>;
  updatedAt: string;
}

/* ── Formatters ── */
const fmtNum = (v: number) => v >= 1e6 ? `${(v/1e6).toFixed(1)}M` : v >= 1e3 ? `${(v/1e3).toFixed(1)}K` : v.toLocaleString();
const fmtDollars = (micros: number) => { const d = micros/1e6; return d >= 10000 ? `$${(d/1000).toFixed(1)}K` : d >= 1000 ? `$${(d/1000).toFixed(2)}K` : `$${d.toFixed(0)}`; };
const fmtCurrency = (micros: number) => { const d = micros/1e6; return d >= 1000 ? `$${(d/1000).toFixed(1)}K` : `$${d.toFixed(2)}`; };
const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;
const timeAgo = (iso: string) => { const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000); if (m < 1) return "Just now"; if (m < 60) return `${m}m ago`; const h = Math.floor(m/60); return h < 24 ? `${h}h ago` : `${Math.floor(h/24)}d ago`; };

function parseGA4(data: any): Record<string, string>[] {
  if (!data?.rows) return [];
  const dims = data.dimensionHeaders?.map((d: any) => d.name) || [];
  const mets = data.metricHeaders?.map((m: any) => m.name) || [];
  return data.rows.map((r: any) => {
    const o: Record<string, string> = {};
    r.dimensionValues?.forEach((d: any, i: number) => { o[dims[i]] = d.value; });
    r.metricValues?.forEach((m: any, i: number) => { o[mets[i]] = m.value; });
    return o;
  });
}

const getFullPage = (r: Record<string, string>) => {
  const host = r.hostName || r.hostname || "";
  const path = r.landingPage || r.landingpage || "/";
  return (!host || host === "(not set)") ? path : `${host}${path}`;
};

/* ── Components ── */
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white rounded-xl border border-gray-100 ${className}`}>{children}</div>;
}

function KPI({ title, value, icon: Icon, sub }: { title: string; value: string; icon: any; sub: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">{title}</p>
          <p className="text-2xl font-bold tracking-tight">{value}</p>
          <p className="text-xs text-gray-400">{sub}</p>
        </div>
        <div className="rounded-lg bg-[#2CC5E7]/10 p-2.5">
          <Icon className="h-5 w-5 text-[#2CC5E7]" />
        </div>
      </div>
    </Card>
  );
}

function Toggle({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 p-0.5 gap-0.5">
      {([7, 30, 90, "lm"] as DateRange[]).map(r => (
        <button key={String(r)} onClick={() => onChange(r)}
          className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
            value === r ? "bg-white shadow-sm text-gray-900" : "text-gray-400 hover:text-gray-600"
          }`}>{RANGE_LABELS[String(r)]}</button>
      ))}
    </div>
  );
}

const TH = ({ children, align = "right" }: { children: string; align?: string }) => (
  <th className={`text-${align} py-2.5 px-3 font-medium text-gray-400 text-[11px] uppercase tracking-wider`}>{children}</th>
);
const TD = ({ children, mono, bold, align = "right" }: { children: React.ReactNode; mono?: boolean; bold?: boolean; align?: string }) => (
  <td className={`py-2.5 px-3 text-${align} ${mono ? "tabular-nums" : ""} ${bold ? "font-medium" : ""}`}>{children}</td>
);

function Empty({ msg }: { msg: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-gray-400">
      <BarChart3 className="h-8 w-8 mb-2 opacity-40" />
      <p className="text-sm">{msg}</p>
    </div>
  );
}

function ChannelTable({ data }: { data: Record<string, string>[] }) {
  if (!data.length) return <Empty msg="No channel data" />;
  const sorted = [...data].sort((a, b) => +b.sessions - +a.sessions);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-gray-100">
          <TH align="left">Channel</TH><TH>Sessions</TH><TH>Users</TH><TH>Engagement</TH><TH>Bounce</TH><TH>Conv.</TH>
        </tr></thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={i} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
              <TD align="left" bold>{r.sessionDefaultChannelGroup || "—"}</TD>
              <TD mono>{fmtNum(+r.sessions||0)}</TD><TD mono>{fmtNum(+r.totalUsers||0)}</TD>
              <TD mono>{fmtPct(+r.engagementRate||0)}</TD><TD mono>{fmtPct(+r.bounceRate||0)}</TD>
              <TD mono bold>{+r.conversions||0}</TD>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PagesTable({ data }: { data: Record<string, string>[] }) {
  if (!data.length) return <Empty msg="No page data" />;
  const sorted = [...data].sort((a, b) => +b.sessions - +a.sessions).slice(0, 20);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-gray-100">
          <TH align="left">Landing Page</TH><TH>Sessions</TH><TH>Users</TH><TH>Engagement</TH><TH>Conv.</TH>
        </tr></thead>
        <tbody>
          {sorted.map((r, i) => {
            const fullPage = getFullPage(r);
            return (
              <tr key={i} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                <td className="py-2.5 px-3 font-mono text-xs max-w-[340px] truncate" title={fullPage}>{fullPage}</td>
                <TD mono>{fmtNum(+r.sessions||0)}</TD><TD mono>{fmtNum(+r.totalUsers||0)}</TD>
                <TD mono>{fmtPct(+r.engagementRate||0)}</TD><TD mono bold>{+r.conversions||0}</TD>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AdsTable({ data }: { data: any }) {
  if (!data?.length) return <Empty msg="No Google Ads data. Check account ID." />;
  const sorted = [...data].sort((a: any, b: any) =>
    +(b.cost_micros||b.metrics?.cost_micros||0) - +(a.cost_micros||a.metrics?.cost_micros||0));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-gray-100">
          <TH align="left">Campaign</TH><TH>Impr.</TH><TH>Clicks</TH><TH>CTR</TH><TH>Spend</TH><TH>CPC</TH><TH>Conv.</TH>
        </tr></thead>
        <tbody>
          {sorted.map((r: any, i: number) => {
            const name = r.name || r.campaign?.name || "—";
            const impressions = +(r.impressions ?? r.metrics?.impressions ?? 0);
            const clicks = +(r.clicks ?? r.metrics?.clicks ?? 0);
            // ctr: flat format is percentage (2.95), API format is decimal (0.0295)
            const ctr = r.metrics?.ctr != null ? +r.metrics.ctr : (r.ctr != null ? r.ctr / 100 : 0);
            const costMicros = +(r.cost_micros ?? r.metrics?.cost_micros ?? 0);
            // avg_cpc: flat format is dollars, API format is micros
            const cpcMicros = r.metrics?.average_cpc != null ? +r.metrics.average_cpc : (r.avg_cpc != null ? r.avg_cpc * 1e6 : 0);
            const conversions = +(r.conversions ?? r.metrics?.conversions ?? 0);
            return (
              <tr key={i} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                <td className="py-2.5 px-3 font-medium max-w-[220px] truncate">{name}</td>
                <TD mono>{fmtNum(impressions)}</TD><TD mono>{fmtNum(clicks)}</TD>
                <TD mono>{fmtPct(ctr)}</TD><TD mono>{fmtCurrency(costMicros)}</TD>
                <TD mono>{fmtCurrency(cpcMicros)}</TD><TD mono bold>{conversions}</TD>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SCTable({ data }: { data: any }) {
  if (!data?.length) return <Empty msg="No Search Console data" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-gray-100">
          <TH align="left">Query</TH><TH>Clicks</TH><TH>Impressions</TH><TH>CTR</TH><TH>Position</TH>
        </tr></thead>
        <tbody>
          {data.map((r: any, i: number) => (
            <tr key={i} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
              <TD align="left" bold>{r.keys?.[0]||"—"}</TD>
              <TD mono>{r.clicks}</TD><TD mono>{fmtNum(r.impressions)}</TD>
              <TD mono>{fmtPct(r.ctr)}</TD><TD mono>{r.position?.toFixed(1)}</TD>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Daily Chart ── */
function DailyChart({ data }: { data: Record<string, string>[] }) {
  if (!data.length) return <Empty msg="No daily trend data" />;
  const sorted = [...data].sort((a, b) => (a.date||"").localeCompare(b.date||""));
  const values = sorted.map(r => +r.sessions || 0);
  const max = Math.max(...values);
  const minVal = Math.min(...values);
  // Smart baseline: floor at 80% of min so variations are visible
  const floor = Math.max(0, minVal * 0.80);
  const range = max - floor || 1;

  // SVG line chart dimensions
  const W = 800;
  const H = 140;
  const PAD_L = 48;
  const PAD_R = 8;
  const PAD_T = 16;
  const PAD_B = 24;
  const chartW = W - PAD_L - PAD_R;
  const chartH = H - PAD_T - PAD_B;

  const xPos = (i: number) => PAD_L + (i / (sorted.length - 1 || 1)) * chartW;
  const yPos = (v: number) => PAD_T + chartH - ((v - floor) / range) * chartH;

  const pts = sorted.map((r, i) => `${xPos(i)},${yPos(+r.sessions || 0)}`).join(" ");
  const areaBottom = PAD_T + chartH;
  const firstX = xPos(0);
  const lastX = xPos(sorted.length - 1);
  const areaPath = `M${firstX},${areaBottom} L${pts.split(" ").map((p, i) => i === 0 ? p : p).join(" L")} L${lastX},${areaBottom} Z`;

  // Y-axis labels (3 ticks)
  const yTicks = [floor, floor + range * 0.5, max].map(v => ({
    y: yPos(v),
    label: v >= 1000 ? `${(v/1000).toFixed(1)}K` : Math.round(v).toString()
  }));

  // X-axis labels — show ~5 evenly spaced dates
  const xLabelIndices = sorted.length <= 7
    ? sorted.map((_, i) => i)
    : [0, Math.floor(sorted.length * 0.25), Math.floor(sorted.length * 0.5), Math.floor(sorted.length * 0.75), sorted.length - 1];

  const fmtDate = (d: string) => d.length === 8 ? `${d.slice(4,6)}/${d.slice(6,8)}` : d;

  return (
    <div className="w-full relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 160 }}>
        {/* Grid lines */}
        {yTicks.map((t, i) => (
          <line key={i} x1={PAD_L} x2={W - PAD_R} y1={t.y} y2={t.y}
            stroke="#e5e7eb" strokeWidth="1" strokeDasharray="4,3" />
        ))}
        {/* Y-axis labels */}
        {yTicks.map((t, i) => (
          <text key={i} x={PAD_L - 4} y={t.y + 4} textAnchor="end"
            fontSize="10" fill="#9ca3af">{t.label}</text>
        ))}
        {/* Area fill */}
        <path d={areaPath} fill="#2CC5E7" fillOpacity="0.12" />
        {/* Line */}
        <polyline points={pts} fill="none" stroke="#2CC5E7" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {/* Dots + tooltips */}
        {sorted.map((r, i) => {
          const v = +r.sessions || 0;
          const cx = xPos(i);
          const cy = yPos(v);
          const label = fmtDate(r.date || "");
          return (
            <g key={i} className="group">
              <circle cx={cx} cy={cy} r={4} fill="#2CC5E7" stroke="white" strokeWidth="1.5"
                className="opacity-0 group-hover:opacity-100 transition-opacity" />
              {/* invisible larger hit area */}
              <rect x={cx - 8} y={PAD_T} width={16} height={chartH} fill="transparent" />
              {/* tooltip */}
              <g className="opacity-0 group-hover:opacity-100 transition-opacity" style={{ pointerEvents: "none" }}>
                <rect x={cx - 36} y={cy - 26} width={72} height={18} rx={3} fill="#111827" />
                <text x={cx} y={cy - 13} textAnchor="middle" fontSize="10" fill="white">
                  {label}: {v.toLocaleString()}
                </text>
              </g>
            </g>
          );
        })}
        {/* X-axis labels */}
        {xLabelIndices.map(i => (
          <text key={i} x={xPos(i)} y={H - 4} textAnchor="middle"
            fontSize="10" fill="#9ca3af">{fmtDate(sorted[i]?.date || "")}</text>
        ))}
      </svg>
    </div>
  );
}

/* ── Ad Spend Breakdown ── */
function AdSpendBreakdown({ ads, linkedIn, bing, meta, range }: { ads: any; linkedIn: any; bing: any; meta: any; range: string }) {
  const campaigns = Array.isArray(ads) ? ads : [];
  // Support both { totals: { spend } } and flat { total_spend } / { spend } formats
  const liSpend = linkedIn?.totals?.spend ?? linkedIn?.total_spend ?? 0;
  const liClicks = linkedIn?.totals?.clicks ?? linkedIn?.total_clicks ?? 0;
  const liImpr = linkedIn?.totals?.impressions ?? linkedIn?.total_impressions ?? 0;
  const bingSpend = bing?.totals?.spend ?? 0;
  const bingClicks = bing?.totals?.clicks ?? 0;
  const bingImpr = bing?.totals?.impressions ?? 0;
  const metaSpend = meta?.totals?.spend ?? meta?.spend ?? 0;
  const metaClicks = meta?.totals?.clicks ?? meta?.clicks ?? 0;
  const metaImpr = meta?.totals?.impressions ?? meta?.impressions ?? 0;
  const hasLinkedIn = liSpend > 0;
  const hasBing = bingSpend > 0;
  const hasMeta = metaSpend > 0;
  if (!campaigns.length && !hasLinkedIn && !hasBing && !hasMeta) return <Empty msg="No ad spend data" />;
  const byChannel: Record<string, { spend: number; clicks: number }> = {};
  let total = 0;
  let totalClicks = 0;
  for (const r of campaigns) {
    // Support both nested (API format) and flat (data.json format)
    const ch = r.campaign?.advertising_channel_type || "SEARCH";
    const s = +(r.cost_micros||r.metrics?.cost_micros||0);
    const c = +(r.clicks||r.metrics?.clicks||0);
    if (!byChannel[ch]) byChannel[ch] = { spend: 0, clicks: 0 };
    byChannel[ch].spend += s; byChannel[ch].clicks += c; total += s; totalClicks += c;
  }
  const names: Record<string,string> = { SEARCH:"Google Search", DISPLAY:"Google Display", PERFORMANCE_MAX:"Performance Max", VIDEO:"YouTube/Video", SHOPPING:"Shopping", DISCOVERY:"Demand Gen", SMART:"Smart", UNKNOWN:"Other" };
  const sorted = Object.entries(byChannel).sort((a,b) => b[1].spend - a[1].spend);

  // Combine Google + LinkedIn into platform totals
  const platforms: Array<{name: string; spend: number; clicks: number; impressions: number; color: string}> = [];
  if (total > 0) platforms.push({ name: "Google Ads", spend: total / 1e6, clicks: totalClicks, impressions: 0, color: "bg-[#2CC5E7]" });
  if (hasLinkedIn) platforms.push({ name: "LinkedIn Ads", spend: liSpend, clicks: liClicks, impressions: liImpr, color: "bg-[#0A66C2]" });
  if (hasBing) platforms.push({ name: "Bing Ads", spend: bingSpend, clicks: bingClicks, impressions: bingImpr, color: "bg-[#00B7C3]" });
  if (hasMeta) platforms.push({ name: "Meta Ads", spend: metaSpend, clicks: metaClicks, impressions: metaImpr, color: "bg-[#1877F2]" });
  const grandTotal = platforms.reduce((s, p) => s + p.spend, 0);

  return (
    <div className="space-y-4">
      {/* Grand total across all platforms */}
      <div>
        <p className="text-2xl font-bold tabular-nums">${grandTotal >= 1000 ? `${(grandTotal/1000).toFixed(1)}K` : grandTotal.toFixed(0)}</p>
        <p className="text-xs text-gray-400">Total ad spend ({range})</p>
      </div>

      {/* Platform breakdown */}
      <div className="space-y-2.5">
        {platforms.map(p => (
          <div key={p.name} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">{p.name}</span>
              <div className="flex items-center gap-3 tabular-nums text-gray-400">
                <span>{fmtNum(p.clicks)} clicks</span>
                <span className="font-medium text-gray-900">${p.spend >= 1000 ? `${(p.spend/1000).toFixed(1)}K` : p.spend.toFixed(0)}</span>
              </div>
            </div>
            <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${p.color}`} style={{ width: `${Math.max(grandTotal>0?(p.spend/grandTotal)*100:0, 3)}%` }} />
            </div>
          </div>
        ))}
      </div>

      {/* Google breakdown by channel type */}
      {sorted.length > 0 && (
        <div className="pt-2 border-t border-gray-100 space-y-2">
          <p className="text-[11px] font-medium text-gray-400 uppercase">Google Breakdown</p>
          {sorted.map(([ch, d]) => (
            <div key={ch} className="flex items-center justify-between text-xs">
              <span className="text-gray-500">{names[ch]||ch}</span>
              <div className="flex items-center gap-3 tabular-nums text-gray-400">
                <span>{fmtNum(d.clicks)} clicks</span>
                <span>{fmtDollars(d.spend)}</span>
              </div>
            </div>
          ))}
        </div>
      )}


    </div>
  );
}

/* ── Journey Events ── */
function JourneyEventsCard({ events }: { events: Record<string, string>[] }) {
  // Journey events we track
  const journeyEvents = [
    { key: "scroll_depth", label: "Scroll Depth", icon: ScrollText, color: "text-blue-500" },
    { key: "cta_click", label: "CTA Clicks", icon: Crosshair, color: "text-emerald-500" },
    { key: "page_engagement_time", label: "Engaged Sessions", icon: Timer, color: "text-amber-500" },
    { key: "pricing_view", label: "Pricing Views", icon: DollarSign, color: "text-violet-500" },
    { key: "calculator_complete", label: "Calculator Completes", icon: Activity, color: "text-cyan-500" },
    { key: "demo_booked", label: "Demos Booked", icon: MousePointerClick, color: "text-green-600" },
    { key: "form_start", label: "Form Starts", icon: Eye, color: "text-orange-500" },
    { key: "lead_generated", label: "Leads Generated", icon: Users, color: "text-pink-500" },
  ];

  const eventMap: Record<string, { count: number; users: number }> = {};
  events.forEach(e => {
    eventMap[e.eventName] = { count: +(e.eventCount||0), users: +(e.totalUsers||0) };
  });

  const hasAny = journeyEvents.some(je => eventMap[je.key]);

  if (!hasAny) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-gray-400">New GTM tags were just deployed. Events will appear here after publishing the GTM workspace and collecting data.</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {journeyEvents.map(je => (
            <div key={je.key} className="rounded-lg border border-dashed border-gray-200 p-3 text-center">
              <je.icon className={`h-4 w-4 mx-auto mb-1 text-gray-300`} />
              <p className="text-[11px] font-medium text-gray-400">{je.label}</p>
              <p className="text-lg font-bold text-gray-200 tabular-nums">—</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {journeyEvents.map(je => {
        const d = eventMap[je.key];
        return (
          <div key={je.key} className="rounded-lg border border-gray-100 p-3 text-center hover:bg-gray-50/50 transition-colors">
            <je.icon className={`h-4 w-4 mx-auto mb-1 ${d ? je.color : "text-gray-300"}`} />
            <p className="text-[11px] font-medium text-gray-400">{je.label}</p>
            <p className="text-lg font-bold tabular-nums">{d ? fmtNum(d.count) : "—"}</p>
            {d && <p className="text-[10px] text-gray-400">{fmtNum(d.users)} users</p>}
          </div>
        );
      })}
    </div>
  );
}

/* ── HubSpot Pipeline Funnel ── */
function PipelineFunnel({ pipeline }: { pipeline: any }) {
  if (!pipeline?.stages) return <Empty msg="No pipeline data" />;
  const stages = pipeline.stages;
  const maxCount = Math.max(...stages.map((s: any) => s.count), 1);
  const activeStages = stages.filter((s: any) => s.label !== "Closed/Won" && s.label !== "Closed/Lost");
  const closedWon = stages.find((s: any) => s.label === "Closed/Won");
  const closedLost = stages.find((s: any) => s.label === "Closed/Lost");

  const stageColors: Record<string, string> = {
    "Meeting Set": "bg-[#2CC5E7]",
    "Discovery / Qualifying": "bg-[#1BD489]",
    "Demo Held": "bg-[#0FB9B0]",
    "Proposal Delivered": "bg-amber-400",
    "Verbal": "bg-violet-500",
  };

  return (
    <div className="space-y-5">
      {/* Pipeline value */}
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-2xl font-bold tabular-nums">${pipeline.total_pipeline_value >= 1e6 ? `${(pipeline.total_pipeline_value/1e6).toFixed(1)}M` : pipeline.total_pipeline_value >= 1e3 ? `${(pipeline.total_pipeline_value/1e3).toFixed(0)}K` : pipeline.total_pipeline_value.toLocaleString()}</p>
          <p className="text-xs text-gray-400">Active pipeline value ({pipeline.total_deals} total deals)</p>
        </div>
      </div>

      {/* Funnel bars */}
      <div className="space-y-2">
        {activeStages.map((stage: any) => {
          const pct = (stage.count / maxCount) * 100;
          return (
            <div key={stage.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{stage.label}</span>
                <div className="flex items-center gap-3 tabular-nums text-gray-400">
                  <span>{stage.count} deals</span>
                  {stage.value > 0 && <span className="font-medium text-gray-900">${stage.value >= 1e6 ? `${(stage.value/1e6).toFixed(1)}M` : stage.value >= 1e3 ? `${(stage.value/1e3).toFixed(0)}K` : stage.value.toLocaleString()}</span>}
                </div>
              </div>
              <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${stageColors[stage.label] || 'bg-[#2CC5E7]'}`}
                  style={{ width: `${Math.max(pct, 3)}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Closed Won / Lost */}
      <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-4">
        <div className="text-center rounded-lg bg-emerald-50 p-3">
          <p className="text-[11px] font-medium text-emerald-600 uppercase">Closed/Won</p>
          <p className="text-xl font-bold text-emerald-700 tabular-nums">{closedWon?.count || 0}</p>
          {closedWon?.value > 0 && <p className="text-xs text-emerald-500 tabular-nums">${closedWon.value >= 1e6 ? `${(closedWon.value/1e6).toFixed(1)}M` : `${(closedWon.value/1e3).toFixed(0)}K`}</p>}
        </div>
        <div className="text-center rounded-lg bg-red-50 p-3">
          <p className="text-[11px] font-medium text-red-500 uppercase">Closed/Lost</p>
          <p className="text-xl font-bold text-red-600 tabular-nums">{closedLost?.count || 0}</p>
        </div>
      </div>
    </div>
  );
}

function Badge({ children }: { children: string }) {
  return <span className="text-[10px] bg-gray-100 text-gray-500 rounded px-2 py-0.5 font-medium">{children}</span>;
}

function OutlineBadge({ children }: { children: string }) {
  return <span className="text-[10px] border border-gray-200 text-gray-400 rounded px-2 py-0.5">{children}</span>;
}

/* ── Visitor Intelligence (Warm/Hot) ── */
interface Visitor {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  seniority: string;
  company: { name: string; domain: string; industry: string; employeeCount: number; revenue: string; location: string; };
  visit: { pages: string[]; subdomains: string[]; lastSeen: string; sessionCount: number; source: string; };
  score: number;
  tier: "hot" | "warm";
  scoreBreakdown: Record<string, number>;
}

const INTENT_SIGNALS: Record<string, { label: string; color: string }> = {
  pricingPage:    { label: "Viewed Pricing",      color: "bg-orange-100 text-orange-700" },
  demoPage:       { label: "Demo Page",           color: "bg-red-100 text-red-700" },
  calculatorUsed: { label: "Used Calculator",     color: "bg-purple-100 text-purple-700" },
  returnVisit:    { label: "Return Visit",        color: "bg-blue-100 text-blue-700" },
  pagesVisited:   { label: "3+ Pages",            color: "bg-gray-100 text-gray-600" },
  formStart:      { label: "Started Form",        color: "bg-red-100 text-red-700" },
  erpUser:        { label: "ERP User",            color: "bg-cyan-100 text-cyan-700" },
};

function VisitorCard({ v }: { v: Visitor }) {
  const isHot = v.tier === "hot";
  const intentKeys = Object.keys(v.scoreBreakdown).filter(k =>
    INTENT_SIGNALS[k] && !['industry','companySize','revenue'].includes(k)
  );
  const timeLabel = (() => {
    const m = Math.floor((Date.now() - new Date(v.visit.lastSeen).getTime()) / 60000);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    return h < 24 ? `${h}h ago` : `${Math.floor(h/24)}d ago`;
  })();

  return (
    <div className={`rounded-xl border p-4 flex gap-4 hover:shadow-sm transition-shadow ${
      isHot ? "border-red-100 bg-red-50/40" : "border-amber-100 bg-amber-50/30"
    }`}>
      {/* Score circle */}
      <div className="flex-shrink-0 flex flex-col items-center gap-1">
        <div className={`w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold ${
          isHot ? "bg-red-500 text-white" : "bg-amber-400 text-white"
        }`}>{v.score}</div>
        <div className={`text-[10px] font-semibold uppercase tracking-wide ${
          isHot ? "text-red-500" : "text-amber-500"
        }`}>{isHot ? "HOT" : "WARM"}</div>
      </div>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-gray-900">{v.firstName} {v.lastName}</p>
            <p className="text-xs text-gray-500">{v.jobTitle}</p>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-gray-400 whitespace-nowrap">
            <Clock className="h-3 w-3" />{timeLabel}
          </div>
        </div>

        <div className="flex items-center gap-1.5 mt-1.5">
          <Building2 className="h-3 w-3 text-gray-400 flex-shrink-0" />
          <span className="text-xs text-gray-700 font-medium truncate">{v.company.name}</span>
          <span className="text-[10px] text-gray-400">·</span>
          <span className="text-[10px] text-gray-400">{v.company.employeeCount} emp</span>
          <span className="text-[10px] text-gray-400">·</span>
          <span className="text-[10px] text-gray-400">{v.company.revenue}</span>
        </div>

        <div className="text-[10px] text-gray-400 mt-0.5">{v.company.industry} · {v.company.location}</div>

        {/* Intent signals */}
        {intentKeys.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {intentKeys.map(k => (
              <span key={k} className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${INTENT_SIGNALS[k]?.color}`}>
                {INTENT_SIGNALS[k]?.label}
              </span>
            ))}
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">
              via {v.visit.source}
            </span>
          </div>
        )}

        {/* Pages visited */}
        <div className="mt-2 flex flex-wrap gap-1">
          {v.visit.subdomains.slice(0,3).map(s => (
            <span key={s} className="text-[10px] text-gray-400 bg-white border border-gray-200 rounded px-1.5 py-0.5 font-mono">{s.replace('.payra.com','')}.payra</span>
          ))}
        </div>
      </div>

      {/* Action */}
      <div className="flex-shrink-0 flex items-center">
        <a href={`mailto:${v.email}`}
          className={`text-[11px] font-medium px-2.5 py-1.5 rounded-lg flex items-center gap-1 ${
            isHot
              ? "bg-red-500 text-white hover:bg-red-600"
              : "bg-amber-400 text-white hover:bg-amber-500"
          } transition-colors`}>
          Reach Out <ChevronRight className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

function VisitorIntelligenceSection({ visitors }: { visitors: Visitor[] }) {
  const [filter, setFilter] = useState<"all" | "hot" | "warm">("all");
  const hot = visitors.filter(v => v.tier === "hot");
  const warm = visitors.filter(v => v.tier === "warm");
  const shown = filter === "hot" ? hot : filter === "warm" ? warm : visitors;
  const sorted = [...shown].sort((a, b) => b.score - a.score);

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-red-500" />
          <h2 className="text-sm font-semibold text-gray-900">Visitor Intelligence</h2>
          <span className="text-[10px] bg-gray-100 text-gray-500 rounded px-1.5 py-0.5">Clay enriched</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 p-0.5 gap-0.5">
            {(["all", "hot", "warm"] as const).map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all capitalize ${
                  filter === f ? "bg-white shadow-sm text-gray-900" : "text-gray-400 hover:text-gray-600"
                }`}>{f === "all" ? "All" : f === "hot" ? `🔥 Hot (${hot.length})` : `🟡 Warm (${warm.length})`}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Score legend */}
      <div className="flex gap-4 mb-4 text-[11px] text-gray-500">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <span><span className="font-semibold text-gray-700">Hot</span> — score ≥ 65 · Right ICP + pricing/demo/calculator intent</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-amber-400" />
          <span><span className="font-semibold text-gray-700">Warm</span> — score 35–64 · Right ICP, early research stage</span>
        </div>
      </div>

      {sorted.length === 0 ? (
        <Empty msg="No enriched visitors yet — Clay pixel is collecting" />
      ) : (
        <div className="space-y-3">
          {sorted.map(v => <VisitorCard key={v.id} v={v} />)}
        </div>
      )}

      <p className="text-[10px] text-gray-400 mt-4">
        Scores based on firmographic fit (industry, company size, revenue) + behavioral intent (pages visited, return visits, pricing/demo/calculator interactions). Updated on each dashboard refresh via Clay webhook.
      </p>
    </Card>
  );
}

/* ══════ Main ══════ */
export default function App() {
  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [range, setRange] = useState<DateRange>(30);
  const [loading, setLoading] = useState(true);
  const [liveVisitors, setLiveVisitors] = useState<Visitor[]>([]);

  useEffect(() => {
    fetch("/data.json")
      .then(r => r.json())
      .then(d => { setPayload(d); setLoading(false); })
      .catch(() => setLoading(false));

    // Fetch live visitors from webhook endpoint (falls back to data.json if unavailable)
    fetch("/api/visitors")
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.data?.length) setLiveVisitors(d.data); })
      .catch(() => {});
  }, []);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-pulse text-gray-400 text-sm">Loading dashboard...</div>
    </div>
  );

  const rangeKey = String(range);
  const rangeData = payload?.data?.[rangeKey] || {};
  const lastMonthName = (payload as any)?.last_month_name || "Last Month";
  // Support both { data: {...}, fetchedAt } wrapper and direct value formats
  const ga4Channels = rangeData.ga4_channels ? parseGA4(rangeData.ga4_channels?.data ?? rangeData.ga4_channels) : [];
  const ga4Pages = rangeData.ga4_pages ? parseGA4(rangeData.ga4_pages?.data ?? rangeData.ga4_pages) : [];
  const ga4Daily = rangeData.ga4_daily ? parseGA4(rangeData.ga4_daily?.data ?? rangeData.ga4_daily) : [];
  const ga4Events = rangeData.ga4_events ? parseGA4(rangeData.ga4_events?.data ?? rangeData.ga4_events) : [];
  const googleAds = rangeData.google_ads?.data ?? rangeData.google_ads;
  const linkedInAds = rangeData.linkedin_ads?.data ?? rangeData.linkedin_ads;
  const bingAds = rangeData.bing_ads?.data ?? rangeData.bing_ads;
  const metaAds = rangeData.meta_ads?.data ?? rangeData.meta_ads;
  const searchConsole = rangeData.search_console?.data ?? rangeData.search_console;
  const hubspotPipeline = (payload as any)?.hubspot_pipeline;
  // Use live visitors from API if available, fall back to seeded data.json visitors
  const staticVisitors: Visitor[] = (payload as any)?.visitors?.data || [];
  const visitorsData: Visitor[] = liveVisitors.length > 0 ? liveVisitors : staticVisitors;

  const totalSessions = ga4Channels.reduce((s, r) => s + (+r.sessions||0), 0);
  const totalUsers = ga4Channels.reduce((s, r) => s + (+r.totalUsers||0), 0);
  const totalConversions = ga4Channels.reduce((s, r) => s + (+r.conversions||0), 0);
  const adsArr = Array.isArray(googleAds) ? googleAds : [];
  const totalGoogleSpend = adsArr.reduce((s: number, r: any) => s + +(r.cost_micros||r.metrics?.cost_micros||0), 0) / 1e6;
  const totalLinkedInSpend = linkedInAds?.totals?.spend ?? linkedInAds?.total_spend ?? 0;
  const totalBingSpend = bingAds?.totals?.spend || 0;
  const totalMetaSpend = metaAds?.totals?.spend ?? metaAds?.spend ?? 0;
  const totalAdSpend = totalGoogleSpend + totalLinkedInSpend + totalBingSpend + totalMetaSpend;

  const rangeLabel = range === "lm" ? lastMonthName : `Last ${RANGE_LABELS[String(range)]}`;
  const hasData = Object.keys(rangeData).length > 0;

  return (
    <div className="min-h-screen bg-[#fafafa]">
      {/* Header */}
      <header className="border-b border-gray-100 bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/payra-logo.jpg" alt="Payra" className="h-7 w-auto" />
            <span className="text-gray-400 text-sm hidden sm:inline">Marketing Dashboard</span>
          </div>
          <div className="flex items-center gap-3">
            <Toggle value={range} onChange={setRange} />
            {payload?.updatedAt && (
              <span className="text-xs text-gray-400 hidden lg:inline">Updated {timeAgo(payload.updatedAt)}</span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI title="Total Sessions" value={hasData ? fmtNum(totalSessions) : "—"} icon={Eye} sub={rangeLabel} />
          <KPI title="Total Users" value={hasData ? fmtNum(totalUsers) : "—"} icon={Users} sub={rangeLabel} />
          <KPI title="Conversions" value={hasData ? String(totalConversions) : "—"} icon={MousePointerClick} sub={rangeLabel} />
          <KPI title="Total Ad Spend" value={hasData && totalAdSpend > 0 ? `$${totalAdSpend >= 1000 ? `${(totalAdSpend/1000).toFixed(1)}K` : totalAdSpend.toFixed(0)}` : "—"} icon={DollarSign} sub={rangeLabel} />
        </div>

        {/* Journey Events */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Activity className="h-4 w-4 text-[#2CC5E7]" /> Customer Journey Events</h2>
            <Badge>{rangeLabel}</Badge>
          </div>
          <JourneyEventsCard events={ga4Events} />
        </Card>

        {/* Visitor Intelligence */}
        <VisitorIntelligenceSection visitors={visitorsData} />

        {/* Daily Trend */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2"><TrendingUp className="h-4 w-4 text-[#2CC5E7]" /> Daily Traffic Trend</h2>
            <Badge>{rangeLabel}</Badge>
          </div>
          <DailyChart data={ga4Daily} />
        </Card>

        {/* Pipeline + Channels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-4"><TrendingUp className="h-4 w-4 text-[#2CC5E7]" /> Sales Pipeline</h2>
            <PipelineFunnel pipeline={hubspotPipeline} />
          </Card>
          <Card className="p-5">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-4"><Globe className="h-4 w-4 text-[#2CC5E7]" /> Traffic by Channel</h2>
            <ChannelTable data={ga4Channels} />
          </Card>
        </div>

        {/* Spend */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5">
            <h2 className="text-sm font-semibold flex items-center gap-2 mb-4"><Megaphone className="h-4 w-4 text-[#2CC5E7]" /> Ad Spend by Platform</h2>
            <AdSpendBreakdown ads={googleAds} linkedIn={linkedInAds} bing={bingAds} meta={metaAds} range={rangeLabel} />
          </Card>
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-[#2CC5E7]" /> Google Ads Campaigns</h2>
              <Badge>{rangeLabel}</Badge>
            </div>
            <AdsTable data={googleAds} />
          </Card>
        </div>

        {/* Top Pages */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2"><ArrowUpRight className="h-4 w-4 text-[#2CC5E7]" /> Top Landing Pages <OutlineBadge>All subdomains</OutlineBadge></h2>
            <Badge>Top 20</Badge>
          </div>
          <PagesTable data={ga4Pages} />
        </Card>

        {/* Search Console */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Search className="h-4 w-4 text-[#2CC5E7]" /> Top Search Queries <OutlineBadge>Search Console</OutlineBadge></h2>
            <Badge>Top 25</Badge>
          </div>
          <SCTable data={searchConsole} />
        </Card>

        <div className="text-center text-xs text-gray-400 py-4 border-t border-gray-100">
          <p>Data refreshes at 9:00 AM and 1:00 PM ET on weekdays</p>
          <p className="mt-1">LinkedIn Ads, Bing Ads, and Meta Ads coming soon</p>
        </div>
      </main>
    </div>
  );
}
