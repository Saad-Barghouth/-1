import { useMemo, useState } from "react";
import data from "@/data/violations.json";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  Construction,
  Map as MapIcon,
  TrendingUp,
  Users,
  Wallet,
  Activity,
  LayoutDashboard,
} from "lucide-react";
import { ViolationsMap } from "@/components/ViolationsMap";

type Item = Record<string, any>;
const items = (data as any).items as Item[];

const PALETTE = [
  "hsl(217 91% 55%)",
  "hsl(280 70% 60%)",
  "hsl(160 70% 45%)",
  "hsl(25 90% 55%)",
  "hsl(340 80% 60%)",
  "hsl(190 80% 50%)",
  "hsl(45 90% 55%)",
];

function isViolation(it: Item) {
  return it.hasViolation === "نعم" || (typeof it.violationCount === "number" && it.violationCount > 0);
}

function groupCount(arr: Item[], key: string) {
  const m = new Map<string, number>();
  arr.forEach((it) => {
    const k = String(it[key] ?? "غير محدد").trim() || "غير محدد";
    m.set(k, (m.get(k) ?? 0) + 1);
  });
  return Array.from(m, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function Dashboard() {
  const [tab, setTab] = useState("map");

  const stats = useMemo(() => {
    const total = items.length;
    const violations = items.filter(isViolation).length;
    const active = items.filter((i) => i.status === "سارية").length;
    const totalFee = items.reduce((s, i) => s + (Number(i.fee) || 0), 0);
    const totalLength = items.reduce((s, i) => s + (Number(i.length) || 0), 0);
    const contractors = new Set(items.map((i) => i.contractorName).filter(Boolean)).size;
    const paid = items.filter((i) => i.paymentStatus === "مدفوع").length;
    return { total, violations, active, totalFee, totalLength, contractors, paid };
  }, []);

  const byCity = useMemo(() => groupCount(items, "city").slice(0, 8), []);
  const byNetwork = useMemo(() => groupCount(items, "network"), []);
  const byMunicipality = useMemo(() => groupCount(items, "municipality").slice(0, 8), []);
  const byPermitType = useMemo(() => groupCount(items, "permitType"), []);
  const byClosure = useMemo(() => groupCount(items, "closureType"), []);
  const byRoadType = useMemo(() => groupCount(items, "roadType"), []);

  const topContractors = useMemo(() => {
    const m = new Map<string, { name: string; count: number; violations: number; fees: number }>();
    items.forEach((it) => {
      const n = it.contractorName;
      if (!n || n === "-") return;
      const cur = m.get(n) ?? { name: n, count: 0, violations: 0, fees: 0 };
      cur.count++;
      if (isViolation(it)) cur.violations++;
      cur.fees += Number(it.fee) || 0;
      m.set(n, cur);
    });
    return Array.from(m.values()).sort((a, b) => b.count - a.count).slice(0, 6);
  }, []);

  const monthlyTrend = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((it) => {
      if (!it.permitDate) return;
      const d = new Date(it.permitDate);
      if (isNaN(d.getTime())) return;
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    });
    return Array.from(m, ([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-surface" dir="rtl">
      {/* Top header */}
      <header className="sticky top-0 z-40 border-b bg-card/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-6 py-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-elegant">
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight text-foreground">داشبورد تصاريح ومخالفات الحفر</h1>
            <p className="text-xs text-muted-foreground">نظرة شاملة وتفاعلية على جميع التصاريح والمخالفات</p>
          </div>
          <div className="ms-auto hidden items-center gap-2 md:flex">
            <span className="flex h-2 w-2 animate-pulse rounded-full bg-success" />
            <span className="text-xs font-medium text-muted-foreground">البيانات محدّثة</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-6 p-6">
        {/* KPI cards */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <KpiCard icon={<Construction className="h-5 w-5" />} label="إجمالي التصاريح" value={stats.total} tone="primary" />
          <KpiCard icon={<AlertTriangle className="h-5 w-5" />} label="بها مخالفات" value={stats.violations} tone="danger" sub={`${Math.round((stats.violations / stats.total) * 100)}% من الإجمالي`} />
          <KpiCard icon={<CheckCircle2 className="h-5 w-5" />} label="تصاريح سارية" value={stats.active} tone="success" />
          <KpiCard icon={<Users className="h-5 w-5" />} label="عدد المقاولين" value={stats.contractors} tone="info" />
          <KpiCard icon={<Wallet className="h-5 w-5" />} label="إجمالي الرسوم" value={stats.totalFee.toLocaleString("ar-SA", { maximumFractionDigits: 0 })} unit="ر.س" tone="primary" />
          <KpiCard icon={<Activity className="h-5 w-5" />} label="إجمالي الطول" value={Math.round(stats.totalLength).toLocaleString("ar-SA")} unit="متر" tone="info" />
          <KpiCard icon={<TrendingUp className="h-5 w-5" />} label="مدفوعة" value={stats.paid} tone="success" sub={`${Math.round((stats.paid / stats.total) * 100)}% سداد`} />
          <KpiCard icon={<MapIcon className="h-5 w-5" />} label="مدن مغطاة" value={new Set(items.map((i) => i.city)).size} tone="info" />
        </section>

        {/* Tabs */}
        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger value="overview">نظرة عامة</TabsTrigger>
            <TabsTrigger value="map">الخريطة</TabsTrigger>
            <TabsTrigger value="contractors">المقاولون</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <ChartCard className="lg:col-span-2" title="التصاريح حسب المدينة" subtitle="أعلى 8 مدن">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={byCity} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                    <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(var(--muted) / .4)" }} />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                      {byCity.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="نوع الشبكة">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={byNetwork} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100} paddingAngle={3}>
                      {byNetwork.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <ChartCard title="نوع التصريح">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={byPermitType} dataKey="value" nameKey="name" outerRadius={90}>
                      {byPermitType.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="نوع الإغلاق">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={byClosure} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                    <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <YAxis dataKey="name" type="category" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} width={90} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(var(--muted) / .4)" }} />
                    <Bar dataKey="value" fill="hsl(280 70% 60%)" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="نوع الطريق">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={byRoadType}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                    <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(var(--muted) / .4)" }} />
                    <Bar dataKey="value" fill="hsl(160 70% 45%)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            {monthlyTrend.length > 1 && (
              <ChartCard title="تطور التصاريح الشهري">
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                    <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="value" stroke="hsl(217 91% 55%)" strokeWidth={3} dot={{ r: 5, fill: "hsl(217 91% 55%)" }} activeDot={{ r: 7 }} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
            )}

            <ChartCard title="التصاريح حسب البلدية">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={byMunicipality}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
                  <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={70} />
                  <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(var(--muted) / .4)" }} />
                  <Bar dataKey="value" fill="hsl(25 90% 55%)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </TabsContent>

          <TabsContent value="map" className="overflow-hidden rounded-2xl border bg-card shadow-elegant">
            <div className="h-[78vh]">
              <ViolationsMap embedded />
            </div>
          </TabsContent>

          <TabsContent value="contractors" className="space-y-4">
            <ChartCard title="أفضل المقاولين نشاطاً">
              <ScrollArea className="h-[420px]">
                <div className="space-y-3 p-1">
                  {topContractors.map((c, idx) => {
                    const max = topContractors[0].count;
                    const pct = (c.count / max) * 100;
                    return (
                      <Card key={c.name} className="p-4 transition-all hover:shadow-elegant">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary text-sm font-bold text-primary-foreground">
                              {idx + 1}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-foreground">{c.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {c.count} تصريح • {c.fees.toLocaleString("ar-SA", { maximumFractionDigits: 0 })} ر.س
                              </p>
                            </div>
                          </div>
                          {c.violations > 0 && (
                            <Badge className="bg-destructive/15 text-destructive border border-destructive/30">
                              {c.violations} مخالفة
                            </Badge>
                          )}
                        </div>
                        <Progress value={pct} className="mt-3 h-2" />
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            </ChartCard>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

const tooltipStyle = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 12,
  fontSize: 12,
  boxShadow: "0 8px 24px rgba(0,0,0,.12)",
} as const;

function KpiCard({
  icon,
  label,
  value,
  unit,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tone: "primary" | "danger" | "success" | "info";
}) {
  const tones: Record<string, string> = {
    primary: "from-primary/10 to-primary/5 text-primary",
    danger: "from-destructive/10 to-destructive/5 text-destructive",
    success: "from-success/15 to-success/5 text-success",
    info: "from-sky-500/10 to-sky-500/5 text-sky-600 dark:text-sky-400",
  };
  return (
    <Card className="group relative overflow-hidden p-5 transition-all hover:-translate-y-0.5 hover:shadow-elegant">
      <div className={`absolute inset-0 bg-gradient-to-br opacity-60 ${tones[tone]}`} />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-card/80 ${tones[tone].split(" ").pop()}`}>
            {icon}
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-1">
          <span className="text-2xl font-bold text-foreground">{value}</span>
          {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
        </div>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </div>
    </Card>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`overflow-hidden p-5 ${className}`}>
      <div className="mb-4">
        <h3 className="text-base font-bold text-foreground">{title}</h3>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </Card>
  );
}
