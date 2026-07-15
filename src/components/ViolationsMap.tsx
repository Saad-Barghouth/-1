import { useEffect, useMemo, useRef, useState } from "react";
// leaflet CSS is loaded dynamically client-side
import data from "@/data/violations.json";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { X, MapPin, Search, Filter } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = Record<string, any>;
const labels = (data as any).labels as Record<string, string>;
const items = (data as any).items as Item[];

const fieldGroups: { title: string; fields: string[] }[] = [
  { title: "بيانات التصريح", fields: ["permitNumber", "requestNumber", "permitType", "status", "permitDate", "requestDate", "startDate", "endDate"] },
  { title: "الموقع", fields: ["municipality", "city", "district", "street", "roadType"] },
  { title: "تفاصيل العمل", fields: ["network", "serviceProvider", "workType", "workStatus", "excavationMethod", "closureType", "trafficPlan"] },
  { title: "القياسات", fields: ["length", "excavationLength", "width", "depth", "durationDays", "durationMonths"] },
  { title: "الجهات المنفذة", fields: ["contractorName", "contractorId", "consultantName", "consultantId"] },
  { title: "المخالفات والسداد", fields: ["hasViolation", "violationCount", "fee", "paymentStatus", "invoiceNumber", "paymentDate", "paidAmount"] },
];

const searchFields = [
  "permitNumber",
  "requestNumber",
  "city",
  "district",
  "municipality",
  "contractorName",
  "consultantName",
  "network",
  "permitType",
  "street",
  "workStatus",
  "serviceProvider",
] as const;

const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
const easternArabicDigits = "۰۱۲۳۴۵۶۷۸۹";

function fmt(v: any) {
  if (v === null || v === undefined || v === "" || v === "-") return "—";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    try { return new Date(v).toLocaleDateString("ar-SA"); } catch { return v; }
  }
  if (typeof v === "number") return v.toLocaleString("ar-SA", { maximumFractionDigits: 2 });
  return String(v);
}

function normalizeDigits(value: string) {
  return value
    .split("")
    .map((char) => {
      const arabicIndex = arabicDigits.indexOf(char);
      if (arabicIndex >= 0) return String(arabicIndex);
      const easternIndex = easternArabicDigits.indexOf(char);
      if (easternIndex >= 0) return String(easternIndex);
      return char;
    })
    .join("");
}

function normalizeText(value: unknown) {
  return normalizeDigits(String(value ?? ""))
    .toLowerCase()
    .replace(/_x000d_/gi, " ")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function hasViolation(item: Item) {
  return item.hasViolation === "نعم" || (typeof item.violationCount === "number" && item.violationCount > 0);
}

function isPaid(item: Item) {
  return String(item.paymentStatus ?? "").includes("مدفوع");
}

const statusColor = (s: string) => {
  if (!s) return "bg-muted text-muted-foreground";
  if (s.includes("سارية")) return "bg-success/15 text-success border border-success/30";
  if (s.includes("منتهية")) return "bg-destructive/15 text-destructive border border-destructive/30";
  return "bg-secondary text-secondary-foreground";
};

export function ViolationsMap({ embedded = false }: { embedded?: boolean } = {}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [query, setQuery] = useState("");
  const [filterNetwork, setFilterNetwork] = useState<string>("all");
  const [filterCity, setFilterCity] = useState<string>("all");
  const [filterMunicipality, setFilterMunicipality] = useState<string>("all");
  const [filterPermitType, setFilterPermitType] = useState<string>("all");
  const [quickCategory, setQuickCategory] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("permitNumber");

  const validItems = useMemo(
    () => items.filter((i) => Array.isArray(i.startCoord) && i.startCoord.length === 2),
    []
  );

  const cities = useMemo(() => [...new Set(validItems.map((i) => i.city).filter(Boolean))].sort(), [validItems]);
  const networks = useMemo(() => [...new Set(validItems.map((i) => i.network).filter(Boolean))].sort(), [validItems]);
  const municipalities = useMemo(() => [...new Set(validItems.map((i) => i.municipality).filter(Boolean))].sort(), [validItems]);
  const permitTypes = useMemo(() => [...new Set(validItems.map((i) => i.permitType).filter(Boolean))].sort(), [validItems]);
  const totalViolations = useMemo(() => validItems.filter(hasViolation).length, [validItems]);
  const totalPaid = useMemo(() => validItems.filter(isPaid).length, [validItems]);
  const quickCategories = useMemo(
    () => [
      { value: "all", label: "الكل", count: validItems.length },
      { value: "violations", label: "بها مخالفات", count: totalViolations },
      { value: "clean", label: "بدون مخالفات", count: validItems.length - totalViolations },
      { value: "paid", label: "مدفوعة", count: totalPaid },
      { value: "unpaid", label: "غير مدفوعة", count: validItems.length - totalPaid },
    ],
    [totalPaid, totalViolations, validItems.length]
  );
  const normalizedQuery = useMemo(() => normalizeText(query), [query]);
  const hasActiveFilters =
    quickCategory !== "all" ||
    filterNetwork !== "all" ||
    filterCity !== "all" ||
    filterMunicipality !== "all" ||
    filterPermitType !== "all" ||
    Boolean(normalizedQuery);

  const filtered = useMemo(() => {
    let result = validItems;

    if (normalizedQuery) {
      result = result.filter((i) =>
        searchFields.some((field) => normalizeText(i[field]).includes(normalizedQuery))
      );
    }

    if (quickCategory === "violations") {
      result = result.filter(hasViolation);
    } else if (quickCategory === "clean") {
      result = result.filter((i) => !hasViolation(i));
    } else if (quickCategory === "paid") {
      result = result.filter(isPaid);
    } else if (quickCategory === "unpaid") {
      result = result.filter((i) => !isPaid(i));
    }

    if (filterNetwork !== "all") {
      result = result.filter((i) => i.network === filterNetwork);
    }

    if (filterCity !== "all") {
      result = result.filter((i) => i.city === filterCity);
    }

    if (filterMunicipality !== "all") {
      result = result.filter((i) => i.municipality === filterMunicipality);
    }

    if (filterPermitType !== "all") {
      result = result.filter((i) => i.permitType === filterPermitType);
    }

    result = [...result].sort((a, b) => {
      switch (sortBy) {
        case "permitNumber":
          return (a.permitNumber ?? 0) - (b.permitNumber ?? 0);
        case "date":
          return new Date(b.permitDate ?? 0).getTime() - new Date(a.permitDate ?? 0).getTime();
        case "fee":
          return (b.fee ?? 0) - (a.fee ?? 0);
        case "violations":
          return (b.violationCount ?? 0) - (a.violationCount ?? 0);
        default:
          return 0;
      }
    });

    return result;
  }, [filterCity, filterMunicipality, filterNetwork, filterPermitType, normalizedQuery, quickCategory, sortBy, validItems]);

  useEffect(() => {
    if (selected && !filtered.some((item) => item.id === selected.id)) {
      setSelected(null);
    }
  }, [filtered, selected]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapRef.current) return;

      if (!leafletMap.current) {
        leafletMap.current = L.map(mapRef.current, { zoomControl: true }).setView([26.35, 50.1], 10);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "© OpenStreetMap",
        }).addTo(leafletMap.current);
      }

      // clear previous markers
      markersRef.current.forEach((m) => leafletMap.current.removeLayer(m));
      markersRef.current = [];

      const bounds: [number, number][] = [];
      filtered.forEach((it) => {
        const [lat, lng] = it.startCoord;
        const violation = hasViolation(it);
        const color = violation ? "hsl(0 84% 55%)" : "hsl(217 91% 55%)";
        const icon = L.divIcon({
          className: "violation-marker",
          html: `<div style="
            width:34px;height:34px;border-radius:50% 50% 50% 0;
            background:${color};transform:rotate(-45deg);
            box-shadow:0 4px 14px rgba(0,0,0,.25), 0 0 0 3px hsl(var(--background));
            display:flex;align-items:center;justify-content:center;
            font-weight:700;color:white;font-size:11px;
          "><span style="transform:rotate(45deg);font-family:ui-monospace,monospace;">${String(it.permitNumber ?? "").slice(-4)}</span></div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 34],
        });
        const m = L.marker([lat, lng], { icon }).addTo(leafletMap.current);
        m.on("click", () => setSelected(it));
        markersRef.current.push(m);
        bounds.push([lat, lng]);
      });

      if (bounds.length) {
        leafletMap.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      }
    })();
    return () => { cancelled = true; };
  }, [filtered]);

  const resetFilters = () => {
    setQuery("");
    setQuickCategory("all");
    setFilterNetwork("all");
    setFilterCity("all");
    setFilterMunicipality("all");
    setFilterPermitType("all");
  };

  return (
    <div className={`flex w-full min-h-0 flex-col bg-background ${embedded ? "h-full" : "h-screen"}`} dir="rtl">
      <div
        className={cn(
          "relative z-[650] shrink-0 border-b backdrop-blur supports-[backdrop-filter]:bg-card/60",
          embedded ? "bg-card/95" : "bg-card/80"
        )}
      >
        <div className={cn("flex flex-col gap-4", embedded ? "p-3" : "px-6 py-4")}>
          {!embedded ? (
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-elegant">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold leading-tight text-foreground">خريطة تصاريح ومخالفات الحفر</h1>
                <p className="text-xs text-muted-foreground">ابحث وصفِّ النتائج حسب المدينة أو البلدية أو نوع التصريح والشبكة</p>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative lg:max-w-md lg:flex-1">
              <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="بحث برقم التصريح أو المدينة أو المقاول أو نوع التصريح..."
                className="pe-9 text-right"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:ms-auto">
              <StatPill label="إجمالي التصاريح" value={validItems.length} />
              <StatPill label="مع مخالفات" value={totalViolations} tone="danger" />
              <StatPill label="النتائج" value={filtered.length} />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">تصنيفات سريعة</span>
            {quickCategories.map((option) => {
              const isActive = quickCategory === option.value;
              return (
                <Button
                  key={option.value}
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                  onClick={() => setQuickCategory(option.value)}
                  className={cn(
                    "shrink-0 rounded-full px-3",
                    !isActive && "bg-background/70 hover:bg-accent/70"
                  )}
                >
                  <span>{option.label}</span>
                  <span
                    className={cn(
                      "ms-2 rounded-full px-1.5 py-0.5 text-[11px]",
                      isActive ? "bg-white/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {option.count}
                  </span>
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-dashed pt-3">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Filter className="h-4 w-4" />
              <span>فلترة الخريطة</span>
            </div>

            <Select value={filterNetwork} onValueChange={setFilterNetwork}>
              <SelectTrigger className="w-full sm:w-[170px]">
                <SelectValue placeholder="نوع الشبكة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الشبكات</SelectItem>
                {networks.map((network) => (
                  <SelectItem key={network} value={network}>{network}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterPermitType} onValueChange={setFilterPermitType}>
              <SelectTrigger className="w-full sm:w-[190px]">
                <SelectValue placeholder="نوع التصريح" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع أنواع التصاريح</SelectItem>
                {permitTypes.map((permitType) => (
                  <SelectItem key={permitType} value={permitType}>{permitType}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterMunicipality} onValueChange={setFilterMunicipality}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="البلدية" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع البلديات</SelectItem>
                {municipalities.map((municipality) => (
                  <SelectItem key={municipality} value={municipality}>{municipality}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterCity} onValueChange={setFilterCity}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="المدينة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع المدن</SelectItem>
                {cities.map((city) => (
                  <SelectItem key={city} value={city}>{city}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="الترتيب" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="permitNumber">رقم التصريح</SelectItem>
                <SelectItem value="date">تاريخ التصريح</SelectItem>
                <SelectItem value="fee">الرسوم (الأعلى أولاً)</SelectItem>
                <SelectItem value="violations">المخالفات (الأكثر أولاً)</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters ? (
              <Button size="sm" variant="outline" onClick={resetFilters} className="sm:ms-auto">
                مسح الفلاتر
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="relative z-0 flex min-h-0 flex-1 overflow-hidden">
        {/* List */}
        <aside className="hidden w-80 shrink-0 border-s bg-card/40 lg:block">
          <ScrollArea className="h-full">
            <div className="sticky top-0 z-10 border-b bg-card/85 px-3 py-3 backdrop-blur">
              <p className="text-xs text-muted-foreground">القائمة المطابقة</p>
              <p className="text-sm font-semibold text-foreground">{filtered.length} نتيجة على الخريطة</p>
            </div>
            <div className="space-y-2 p-3">
              {filtered.length === 0 ? (
                <EmptyState />
              ) : filtered.map((it) => {
                const active = selected?.id === it.id;
                const v = hasViolation(it);
                return (
                  <button
                    key={it.id}
                    onClick={() => {
                      setSelected(it);
                      if (it.startCoord && leafletMap.current) leafletMap.current.flyTo(it.startCoord, 16, { duration: 0.6 });
                    }}
                    className={`group w-full rounded-xl border p-3 text-right transition-all ${
                      active ? "border-primary bg-primary/5 shadow-elegant" : "border-border bg-card hover:border-primary/40 hover:bg-accent/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge className={statusColor(it.status)}>{it.status ?? "—"}</Badge>
                      <span className="font-mono text-xs text-muted-foreground">#{it.permitNumber}</span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-foreground line-clamp-1">{it.network} — {it.city}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">{it.permitType}</p>
                    <p className="text-xs text-muted-foreground line-clamp-1">{it.district} • {it.street}</p>
                    {v ? <p className="mt-1 text-xs font-semibold text-destructive">⚠ يوجد مخالفة</p> : null}
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </aside>

        {/* Map */}
        <div className="relative flex-1">
          <div ref={mapRef} className="absolute inset-0" />
          {filtered.length === 0 ? (
            <div className="pointer-events-none absolute inset-x-4 top-4 z-[500] flex justify-center">
              <div className="rounded-full border bg-card/95 px-4 py-2 text-sm font-medium text-foreground shadow-lg backdrop-blur">
                لا توجد نتائج مطابقة للبحث أو التصنيفات الحالية
              </div>
            </div>
          ) : null}
          <div className="pointer-events-none absolute bottom-4 start-4 flex gap-2">
            <LegendDot color="hsl(217 91% 55%)" label="عادي" />
            <LegendDot color="hsl(0 84% 55%)" label="مخالفة" />
          </div>
        </div>

        {/* Detail panel */}
        {selected && (
          <div className="absolute inset-y-0 end-0 z-[1000] w-full max-w-md border-s bg-card shadow-2xl animate-in slide-in-from-left">
            <DetailPanel item={selected} onClose={() => setSelected(null)} />
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <Card className="border-dashed bg-background/70 p-4 text-center">
      <p className="text-sm font-semibold text-foreground">لا توجد عناصر مطابقة</p>
      <p className="mt-1 text-xs text-muted-foreground">جرّب تعديل البحث أو اختيار تصنيف مختلف لعرض مواقع أكثر.</p>
    </Card>
  );
}

function StatPill({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "danger" }) {
  return (
    <div className="flex items-center gap-2 rounded-full border bg-background/60 px-3 py-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-sm font-bold ${tone === "danger" ? "text-destructive" : "text-foreground"}`}>{value}</span>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full bg-card/90 px-3 py-1 shadow-md backdrop-blur">
      <span className="h-3 w-3 rounded-full" style={{ background: color }} />
      <span className="text-xs font-medium text-foreground">{label}</span>
    </div>
  );
}

function DetailPanel({ item, onClose }: { item: Item; onClose: () => void }) {
  const isViolation = hasViolation(item);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b bg-gradient-primary p-5 text-primary-foreground">
        <div>
          <p className="text-xs opacity-80">رقم التصريح</p>
          <p className="font-mono text-2xl font-bold">{item.permitNumber}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge className="bg-white/20 text-white hover:bg-white/30">{item.permitType}</Badge>
            <Badge className="bg-white/20 text-white hover:bg-white/30">{item.network}</Badge>
            {isViolation && <Badge className="bg-destructive text-destructive-foreground">⚠ مخالفة</Badge>}
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} className="text-white hover:bg-white/20">
          <X className="h-5 w-5" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-5 p-5">
          {fieldGroups.map((g) => (
            <Card key={g.title} className="overflow-hidden">
              <div className="border-b bg-muted/40 px-4 py-2">
                <h3 className="text-sm font-bold text-foreground">{g.title}</h3>
              </div>
              <div className="divide-y">
                {g.fields.map((f) => (
                  <div key={f} className="grid grid-cols-2 gap-2 px-4 py-2.5">
                    <span className="text-xs text-muted-foreground">{labels[f]}</span>
                    <span className="text-sm font-medium text-foreground">{fmt(item[f])}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}

          {item.startCoord && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-bold">الإحداثيات</h3>
              <Separator className="mb-3" />
              <div className="space-y-1 font-mono text-xs text-muted-foreground">
                <p>البداية: {item.startCoord.join(", ")}</p>
                {item.endCoord && <p>النهاية: {item.endCoord.join(", ")}</p>}
              </div>
              <a
                href={`https://www.google.com/maps?q=${item.startCoord[0]},${item.startCoord[1]}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                فتح في خرائط جوجل ↗
              </a>
            </Card>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
