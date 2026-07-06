import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapContainer, TileLayer, Circle, Tooltip as LeafletTooltip } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AlertCircle, Filter, Info, LogIn, PlusCircle, Search, Sparkles, Truck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// Setup Leaflet icon fallback
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const GOVERNORATES = [
  { value: "North Gaza", labelKey: "gov.north_gaza", coords: [31.53, 34.48] },
  { value: "Gaza City", labelKey: "gov.gaza_city", coords: [31.51, 34.45] },
  { value: "Central Gaza", labelKey: "gov.central_gaza", coords: [31.42, 34.38] },
  { value: "Khan Yunis", labelKey: "gov.khan_yunis", coords: [31.35, 34.30] },
  { value: "Rafah", labelKey: "gov.rafah", coords: [31.28, 34.25] },
];

const MATERIAL_CATEGORIES = [
  { value: "shelter_materials", labelAr: "مواد إيواء وبناء (خشب/إسمنت)", labelEn: "Shelter / Construction Materials" },
  { value: "tools", labelAr: "معدات وأدوات يدوية", labelEn: "Tools & Equipment" },
  { value: "water", labelAr: "مياه ومستلزمات صحية", labelEn: "Water & Sanitation" },
  { value: "food", labelAr: "وجبات وغذاء للعمال", labelEn: "Food & Meals" },
  { value: "cash", labelAr: "دعم مالي لإعادة البناء", labelEn: "Financial Aid" },
  { value: "medicine", labelAr: "مستلزمات إسعافات وسلامة مهنية", labelEn: "Safety & Medical Supplies" },
];

interface Delivery {
  id: string;
  donorName: string;
  organizationId: string;
  governorate: string;
  area: string;
  block: string;
  materialCategory: string;
  quantity: number;
  unit: string;
  deliveryDate: string;
  status: string;
  rebuildRequestId: string | null;
  notes: string | null;
}

interface RebuildRequest {
  id: string;
  caseId: string;
  requesterName: string;
  status: string;
}

export default function AidBlockTracker() {
  const { t, isRtl } = useLanguage();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [rebuildReqs, setRebuildReqs] = useState<RebuildRequest[]>([]);
  const [userOrgs, setUserOrgs] = useState<{ id: string; name: string }[]>([]);
  const [isAuthed, setIsAuthed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [filterGov, setFilterGov] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Log Shipment dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    donorName: "",
    organizationId: "",
    governorate: "",
    area: "",
    block: "",
    materialCategory: "shelter_materials",
    quantity: 0,
    unit: "",
    deliveryDate: new Date().toISOString().split("T")[0],
    rebuildRequestId: "",
    notes: "",
  });
  const [logError, setLogError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchDeliveries = async () => {
    try {
      const res = await fetch("/api/rebuild/deliveries");
      if (res.ok) {
        const data = await res.json();
        setDeliveries(data);
      }
    } catch (err) {
      console.error("Failed to load deliveries", err);
    }
  };

  const fetchRebuildRequests = async () => {
    try {
      const res = await fetch("/api/rebuild/requests");
      if (res.ok) {
        const data = await res.json();
        // Allow linking to pending/approved/in_progress requests
        setRebuildReqs(data.filter((r: any) => ["pending", "approved", "in_progress"].includes(r.status)));
      }
    } catch (err) {
      console.error("Failed to load rebuild requests", err);
    }
  };

  const checkAuth = async () => {
    const token = localStorage.getItem("rahma_token");
    if (!token) {
      setIsAuthed(false);
      return;
    }

    try {
      // Get organizations user belongs to
      const res = await fetch("/api/orgs/mine", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        // If user belongs to at least one organization or is super admin
        setUserOrgs(data.map((m: any) => ({
          id: m.organization.id,
          name: isRtl ? m.organization.nameAr || m.organization.nameEn : m.organization.nameEn
        })));
        setIsAuthed(true);
      }
    } catch (err) {
      setIsAuthed(false);
    }
  };

  useEffect(() => {
    const loadAll = async () => {
      setIsLoading(true);
      await Promise.all([fetchDeliveries(), fetchRebuildRequests(), checkAuth()]);
      setIsLoading(false);
    };
    loadAll();
  }, [isRtl]);

  const handleLogShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setLogError("");
    setIsSubmitting(true);

    const token = localStorage.getItem("rahma_token");
    if (!token) {
      setLogError(isRtl ? "يجب تسجيل الدخول أولاً." : "Authentication required.");
      setIsSubmitting(false);
      return;
    }

    if (!logForm.donorName || !logForm.organizationId || !logForm.governorate || !logForm.area || !logForm.block || !logForm.unit || logForm.quantity <= 0) {
      setLogError(isRtl ? "يرجى ملء جميع الحقول الإلزامية." : "Please fill all mandatory fields.");
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch("/api/rebuild/deliveries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(logForm),
      });

      if (!res.ok) {
        throw new Error(isRtl ? "فشل تسجيل الشحنة، تحقق من الصلاحيات" : "Failed to log shipment.");
      }

      await fetchDeliveries();
      setIsDialogOpen(false);
      setLogForm({
        donorName: "",
        organizationId: "",
        governorate: "",
        area: "",
        block: "",
        materialCategory: "shelter_materials",
        quantity: 0,
        unit: "",
        deliveryDate: new Date().toISOString().split("T")[0],
        rebuildRequestId: "",
        notes: "",
      });
    } catch (err: any) {
      setLogError(err.message || t("common.error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter deliveries
  const filteredDeliveries = deliveries.filter(d => {
    const matchesGov = filterGov === "all" || d.governorate === filterGov;
    const matchesCat = filterCategory === "all" || d.materialCategory === filterCategory;
    const matchesSearch = searchQuery.trim() === "" || 
      d.donorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.area.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.block.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesGov && matchesCat && matchesSearch;
  });

  // Calculate coordinates for circle markers based on governorate
  const getCoordinates = (govName: string): [number, number] => {
    const gov = GOVERNORATES.find(g => g.value === govName);
    if (gov) {
      const latOffset = (Math.random() - 0.5) * 0.04;
      const lngOffset = (Math.random() - 0.5) * 0.04;
      return [gov.coords[0] + latOffset, gov.coords[1] + lngOffset];
    }
    return [31.42, 34.38]; // central gaza fallback
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main id="main-content" className="flex-1 container mx-auto max-w-7xl px-4 py-8">
        <div className="page-hero">
          <div className="page-hero-content">
            <div className="page-hero-icon-container">
              <Truck className="page-hero-icon" />
            </div>
            <div>
              <h1 className="page-hero-title">{t("rebuild.tracker.title")}</h1>
              <p className="page-hero-subtitle">{t("rebuild.tracker.subtitle")}</p>
            </div>
          </div>

          <div className="flex gap-2">
            {isAuthed && userOrgs.length > 0 ? (
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-2 h-10 shadow-md">
                    <PlusCircle className="h-4 w-4" />
                    {t("rebuild.tracker.log_title")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-xl">
                  <DialogHeader>
                    <DialogTitle>{t("rebuild.tracker.log_title")}</DialogTitle>
                    <DialogDescription>{t("rebuild.tracker.log_desc")}</DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleLogShipment} className="space-y-4 pt-2">
                    {logError && (
                      <div className="p-3 bg-destructive/10 text-destructive rounded-lg border border-destructive/20 text-xs flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        <span>{logError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label htmlFor="donor">{t("rebuild.tracker.donor")}</Label>
                        <Input id="donor" value={logForm.donorName} onChange={e => setLogForm(prev => ({ ...prev, donorName: e.target.value }))} required />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="org-picker">{t("rebuild.tracker.deliverer")}</Label>
                        <Select value={logForm.organizationId} onValueChange={v => setLogForm(prev => ({ ...prev, organizationId: v }))}>
                          <SelectTrigger id="org-picker"><SelectValue placeholder={isRtl ? "اختر المنظمة" : "Select Organization"} /></SelectTrigger>
                          <SelectContent>
                            {userOrgs.map(o => (
                              <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-1">
                        <Label htmlFor="log-gov">{t("request.governorate")}</Label>
                        <Select value={logForm.governorate} onValueChange={v => setLogForm(prev => ({ ...prev, governorate: v }))}>
                          <SelectTrigger id="log-gov"><SelectValue placeholder={t("request.governorate")} /></SelectTrigger>
                          <SelectContent>
                            {GOVERNORATES.map(g => (
                              <SelectItem key={g.value} value={g.value}>{t(g.labelKey)}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="log-area">{isRtl ? "الحي" : "Area"}</Label>
                        <Input id="log-area" value={logForm.area} onChange={e => setLogForm(prev => ({ ...prev, area: e.target.value }))} required />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="log-block">{t("rebuild.tracker.block")}</Label>
                        <Input id="log-block" value={logForm.block} onChange={e => setLogForm(prev => ({ ...prev, block: e.target.value }))} placeholder="e.g. B1" required />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div className="col-span-2 space-y-1">
                        <Label htmlFor="log-cat">{t("rebuild.tracker.category")}</Label>
                        <Select value={logForm.materialCategory} onValueChange={v => setLogForm(prev => ({ ...prev, materialCategory: v }))}>
                          <SelectTrigger id="log-cat"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {MATERIAL_CATEGORIES.map(m => (
                              <SelectItem key={m.value} value={m.value}>{isRtl ? m.labelAr : m.labelEn}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="log-date">{t("rebuild.tracker.date")}</Label>
                        <Input id="log-date" type="date" value={logForm.deliveryDate} onChange={e => setLogForm(prev => ({ ...prev, deliveryDate: e.target.value }))} required />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label htmlFor="log-qty">{t("rebuild.tracker.quantity")}</Label>
                        <Input id="log-qty" type="number" min={1} value={logForm.quantity} onChange={e => setLogForm(prev => ({ ...prev, quantity: parseInt(e.target.value) || 0 }))} required />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="log-unit">{t("rebuild.tracker.unit")}</Label>
                        <Input id="log-unit" value={logForm.unit} onChange={e => setLogForm(prev => ({ ...prev, unit: e.target.value }))} placeholder="e.g. bags, tons" required />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="log-rebuild">{t("rebuild.tracker.link_req")}</Label>
                      <Select value={logForm.rebuildRequestId} onValueChange={v => setLogForm(prev => ({ ...prev, rebuildRequestId: v }))}>
                        <SelectTrigger id="log-rebuild"><SelectValue placeholder={isRtl ? "اختر طلب إعمار مرتبط" : "Link rebuild request"} /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{isRtl ? "بدون ربط" : "None"}</SelectItem>
                          {rebuildReqs.map(r => (
                            <SelectItem key={r.id} value={r.id}>{r.caseId} ({r.requesterName})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="log-notes">{t("rebuild.tracker.notes")}</Label>
                      <Textarea id="log-notes" value={logForm.notes} onChange={e => setLogForm(prev => ({ ...prev, notes: e.target.value }))} rows={2} />
                    </div>

                    <Button type="submit" className="w-full" disabled={isSubmitting}>
                      {isSubmitting ? (isRtl ? "جاري التسجيل..." : "Logging...") : t("rebuild.tracker.log_title")}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            ) : (
              <Button variant="outline" asChild className="gap-2">
                <Link href="/login">
                  <LogIn className="h-4 w-4" />
                  {isRtl ? "دخول الشركاء للتسجيل" : "Partner Login to Log"}
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/rebuild">
                {isRtl ? "نظام الإعمار" : "Rebuild OS"}
              </Link>
            </Button>
          </div>
        </div>

        {/* Map view showing shipments */}
        <div className="bg-card rounded-2xl border shadow-sm p-4 mb-8 overflow-hidden h-[45vh] relative z-10">
          <MapContainer center={[31.42, 34.38]} zoom={10} scrollWheelZoom={false} className="h-full w-full rounded-xl">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {filteredDeliveries.map(d => {
              const pos = getCoordinates(d.governorate);
              return (
                <Circle
                  key={d.id}
                  center={pos}
                  pathOptions={{ color: "#0d9488", fillColor: "#0d9488", fillOpacity: 0.4 }}
                  radius={800}
                >
                  <LeafletTooltip>
                    <div className="text-xs p-1 space-y-1">
                      <p className="font-bold text-primary">{d.donorName}</p>
                      <p className="font-medium text-foreground">{d.quantity} {d.unit} ({isRtl ? MATERIAL_CATEGORIES.find(m => m.value === d.materialCategory)?.labelAr : d.materialCategory})</p>
                      <p className="text-muted-foreground">{d.governorate} - {d.area} - {d.block}</p>
                    </div>
                  </LeafletTooltip>
                </Circle>
              );
            })}
          </MapContainer>
        </div>

        {/* Filters */}
        <div className="bg-card rounded-xl border p-4 mb-6 flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground shrink-0">
              <Filter className="h-4 w-4" />
              <span>{isRtl ? "تصفية حسب:" : "Filters:"}</span>
            </div>

            <Select value={filterGov} onValueChange={setFilterGov}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب المحافظة" : "Filter by governorate"} className="w-[160px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل المحافظات" : "All Governorates"}</SelectItem>
                {GOVERNORATES.map(g => (
                  <SelectItem key={g.value} value={g.value}>{t(g.labelKey)}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger aria-label={isRtl ? "تصفية حسب الفئة" : "Filter by category"} className="w-[200px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRtl ? "كل الفئات" : "All Categories"}</SelectItem>
                {MATERIAL_CATEGORIES.map(m => (
                  <SelectItem key={m.value} value={m.value}>{isRtl ? m.labelAr : m.labelEn}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative w-full md:max-w-xs">
            <Search className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted-foreground" />
            <Input
              aria-label={isRtl ? "ابحث عن مانح أو حي أو بلوك" : "Search donor, block, area"}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="ps-9 h-9 focus-visible:ring-primary/20 focus-visible:border-primary"
              placeholder={isRtl ? "ابحث عن مانح أو حي أو بلوك..." : "Search donor, block, area..."}
            />
          </div>
        </div>

        {/* Deliveries list */}
        {isLoading ? (
          <div className="rc-spinner-container">
            <div className="rc-spinner" />
            <p className="rc-spinner-text">{t("common.loading")}</p>
          </div>
        ) : filteredDeliveries.length === 0 ? (
          <div className="rc-empty-container bg-card border rounded-2xl">
            <div className="rc-empty-icon-container">
              <Info className="rc-empty-icon" />
            </div>
            <h3 className="rc-empty-title">{isRtl ? "لا توجد شحنات مسجلة" : "No shipments logged"}</h3>
            <p className="rc-empty-description">{isRtl ? "لم يتم العثور على أي شحنات تطابق الفلاتر المحددة." : "No aid deliveries found matching filters."}</p>
          </div>
        ) : (
          <div className="bg-card border rounded-xl overflow-x-auto shadow-sm card-hover-glow">
            <table className="w-full text-start border-collapse text-sm">
              <thead className="data-table-header">
                <tr className="border-b text-muted-foreground font-medium">
                  <th className="p-4 text-start font-bold text-[11px] uppercase tracking-wider">{isRtl ? "المانح" : "Donor"}</th>
                  <th className="p-4 text-start font-bold text-[11px] uppercase tracking-wider">{isRtl ? "فئة المواد" : "Category"}</th>
                  <th className="p-4 text-start font-bold text-[11px] uppercase tracking-wider">{isRtl ? "الكمية والوحدة" : "Quantity & Unit"}</th>
                  <th className="p-4 text-start font-bold text-[11px] uppercase tracking-wider">{isRtl ? "موقع التسليم" : "Target Block"}</th>
                  <th className="p-4 text-start font-bold text-[11px] uppercase tracking-wider">{isRtl ? "تاريخ التسليم" : "Date"}</th>
                  <th className="p-4 text-start font-bold text-[11px] uppercase tracking-wider">{isRtl ? "ملاحظات" : "Notes"}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeliveries.map(d => (
                  <tr key={d.id} className="border-b hover:bg-muted/30 transition-colors group">
                    <td className="p-4 font-semibold text-foreground">{d.donorName}</td>
                    <td className="p-4">
                      <span className="inline-flex px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                        {isRtl ? MATERIAL_CATEGORIES.find(m => m.value === d.materialCategory)?.labelAr : d.materialCategory}
                      </span>
                    </td>
                    <td className="p-4 text-foreground font-mono">{d.quantity} {d.unit}</td>
                    <td className="p-4">
                      <span className="text-foreground font-medium block">{d.governorate} - {d.area}</span>
                      <span className="text-xs text-muted-foreground">البلوك / الشارع: {d.block}</span>
                    </td>
                    <td className="p-4 text-muted-foreground">{d.deliveryDate}</td>
                    <td className="p-4 max-w-[200px] truncate text-muted-foreground relative cursor-help group" title={d.notes || ""}>
                      {d.notes || "—"}
                      {d.notes && (
                        <div className="absolute opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 group-hover:pointer-events-auto z-50 bg-card text-foreground border shadow-lg p-2.5 rounded-xl text-xs -top-12 start-4 max-w-xs whitespace-normal break-words transition-all duration-200 backdrop-blur-sm">
                          {d.notes}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
