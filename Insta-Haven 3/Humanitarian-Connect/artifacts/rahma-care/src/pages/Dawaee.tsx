import React, { useState, useEffect, useRef } from "react";
import Navbar from "@/components/layout/Navbar";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Reveal } from "@/components/ui/reveal";
import {
  HeartPulse,
  Mic,
  MicOff,
  Volume2,
  Camera,
  Search,
  CheckCircle,
  AlertTriangle,
  Info,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
  Clock,
  Sparkles
} from "lucide-react";

interface Drug {
  id: string;
  nameEn: string;
  nameAr: string;
  category: "diabetes" | "hypertension" | "antibiotic" | "painkiller" | "respiratory" | "other";
  inStock: boolean;
  quantity: number;
  substitutes: string[];
  dosageInstructionsAr: string;
  dosageInstructionsEn: string;
}

const CLINIC_INVENTORY: Drug[] = [
  {
    id: "d1",
    nameEn: "Paracetamol 500mg",
    nameAr: "باراسيتامول 500 ملغ",
    category: "painkiller",
    inStock: true,
    quantity: 1200,
    substitutes: ["Ibuprofen 400mg", "Aspirin 300mg"],
    dosageInstructionsAr: "تناول قرصاً واحداً كل 8 ساعات عند اللزوم بعد الأكل.",
    dosageInstructionsEn: "Take 1 tablet every 8 hours as needed after meals."
  },
  {
    id: "d2",
    nameEn: "Insulin Glargine 100 U/mL",
    nameAr: "إنسولين غلارجين 100 وحدة",
    category: "diabetes",
    inStock: false,
    quantity: 0,
    substitutes: ["Metformin 850mg", "Insulin Detemir"],
    dosageInstructionsAr: "حقنة واحدة تحت الجلد يومياً في نفس الوقت.",
    dosageInstructionsEn: "One subcutaneous injection daily at the same time."
  },
  {
    id: "d3",
    nameEn: "Metformin 850mg",
    nameAr: "ميتفورمين 850 ملغ",
    category: "diabetes",
    inStock: true,
    quantity: 850,
    substitutes: ["Metformin 500mg", "Gliclazide 80mg"],
    dosageInstructionsAr: "قرص واحد مرتين يومياً مع وجبتي الإفطار والعشاء.",
    dosageInstructionsEn: "One tablet twice daily with breakfast and dinner."
  },
  {
    id: "d4",
    nameEn: "Amoxicillin 500mg",
    nameAr: "أموكسيسيلين 500 ملغ",
    category: "antibiotic",
    inStock: true,
    quantity: 420,
    substitutes: ["Azithromycin 500mg", "Cefuroxime 250mg"],
    dosageInstructionsAr: "كبسولة واحدة كل 8 ساعات لمدة 7 أيام متواصلة.",
    dosageInstructionsEn: "One capsule every 8 hours for 7 continuous days."
  },
  {
    id: "d5",
    nameEn: "Ventolin Inhaler 100mcg",
    nameAr: "بخاخ فينتولين 100 ميكروغرام",
    category: "respiratory",
    inStock: false,
    quantity: 0,
    substitutes: ["Salbutamol generic", "Symbicort Inhaler"],
    dosageInstructionsAr: "بختان عند ضيق التنفس أو السعال الشديد.",
    dosageInstructionsEn: "Two puffs upon feeling shortness of breath or severe cough."
  },
  {
    id: "d6",
    nameEn: "Amlodipine 5mg",
    nameAr: "أملوديبين 5 ملغ",
    category: "hypertension",
    inStock: true,
    quantity: 600,
    substitutes: ["Nifedipine 20mg", "Valsartan 80mg"],
    dosageInstructionsAr: "قرص واحد صباحاً يومياً على ريق فارغ.",
    dosageInstructionsEn: "One tablet daily in the morning on an empty stomach."
  }
];

export default function Dawaee() {
  const { t, isRtl } = useLanguage();
  const [searchTerm, setSearchTerm] = useState("");
  const [inventory, setInventory] = useState<Drug[]>(CLINIC_INVENTORY);
  const [selectedDrug, setSelectedDrug] = useState<Drug | null>(CLINIC_INVENTORY[0] || null);
  
  // Voice integration states
  const [isRecording, setIsRecording] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  
  // Image parsing states
  const [isParsingImage, setIsParsingImage] = useState(false);
  const [parsedText, setParsedText] = useState("");
  const [ocrStep, setOcrStep] = useState("");

  // Patient clinical context states
  const [hasAsthma, setHasAsthma] = useState(false);
  const [hasUlcers, setHasUlcers] = useState(false);
  const [isChild, setIsChild] = useState(false);

  const recognitionRef = useRef<any>(null);

  // Safety checks
  const getSubstitutesWarnings = (drug: Drug): string[] => {
    const warnings: string[] = [];
    const subs = drug.substitutes || [];
    
    const hasIbuprofen = subs.some(s => s.toLowerCase().includes("ibuprofen"));
    const hasAspirin = subs.some(s => s.toLowerCase().includes("aspirin"));
    
    if (hasIbuprofen && hasAsthma) {
      warnings.push(isRtl 
        ? "تحذير: لا ينصح بـ Ibuprofen لمرضى الربو لتفادي التشنج الشعبي الحاد." 
        : "Warning: Ibuprofen is contraindicated for asthma patients due to risk of bronchospasm."
      );
    }
    if ((hasIbuprofen || hasAspirin) && hasUlcers) {
      warnings.push(isRtl 
        ? "تحذير: يمنع استخدام مضادات الالتهاب غير الستيروئيدية (Ibuprofen / Aspirin) لمرضى القرحة لتفادي نزيف المعدة." 
        : "Warning: NSAIDs (Ibuprofen/Aspirin) are contraindicated for patients with ulcers due to bleeding risk."
      );
    }
    if (hasAspirin && isChild) {
      warnings.push(isRtl 
        ? "تحذير طبي حرج: يمنع إعطاء الأسبرين للأطفال دون سن 12 لتفادي متلازمة راي (Reye's Syndrome) الخطيرة." 
        : "Critical Warning: Aspirin is contraindicated for children due to Reye's Syndrome risk."
      );
    }
    
    return warnings;
  };

  // Setup Web Speech API for voice request
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = isRtl ? "ar-PS" : "en-US";

      rec.onresult = (e: any) => {
        const text = e.results[0][0].transcript;
        setVoiceTranscript(text);
        handleProcessVoiceRequest(text);
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
    }
  }, [isRtl]);

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      alert(isRtl ? "متصفحك لا يدعم التعرف على الصوت." : "Speech recognition is not supported in this browser.");
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
    } else {
      setIsRecording(true);
      setVoiceTranscript("");
      recognitionRef.current.start();
    }
  };

  const handleProcessVoiceRequest = (text: string) => {
    const term = text.toLowerCase();
    
    // Find matching drug in inventory
    const matched = CLINIC_INVENTORY.find(d => 
      term.includes(d.nameEn.toLowerCase()) || 
      term.includes(d.nameAr.toLowerCase()) ||
      (d.category === "diabetes" && (term.includes("سكر") || term.includes("diabetes"))) ||
      (d.category === "hypertension" && (term.includes("ضغط") || term.includes("pressure"))) ||
      (d.category === "painkiller" && (term.includes("مسكن") || term.includes("ألم") || term.includes("pain")))
    );

    if (matched) {
      setSelectedDrug(matched);
      speakDosage(matched);
    }
  };

  // Text to Speech dosage notification
  const speakDosage = (drug: Drug) => {
    if (!("speechSynthesis" in window)) return;
    
    window.speechSynthesis.cancel();
    
    const text = isRtl 
      ? `الجرعة المحددة ل ${drug.nameAr} هي: ${drug.dosageInstructionsAr} ${!drug.inStock ? `. تنبيه: الدواء غير متوفر حالياً. البدائل الموصى بها هي: ${drug.substitutes.join(", ")}` : ""}`
      : `Instructions for ${drug.nameEn}: ${drug.dosageInstructionsEn} ${!drug.inStock ? `. Warning: Out of stock. Recommended substitutes are: ${drug.substitutes.join(", ")}` : ""}`;
      
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isRtl ? "ar-XA" : "en-US";
    window.speechSynthesis.speak(utterance);
  };

  // Simulate prescription image upload parser
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0]!;
    const fileName = file.name.toLowerCase();
    
    setIsParsingImage(true);
    setParsedText("");
    
    // Step 1: Uploading
    setOcrStep(isRtl ? "جاري معالجة وتصفية الصورة..." : "Processing and filtering image...");
    
    setTimeout(() => {
      // Step 2: OCR Extraction
      setOcrStep(isRtl ? "جاري التعرف الضوئي على النصوص (OCR)..." : "Running optical character recognition (OCR)...");
      
      setTimeout(() => {
        // Step 3: Matching database
        setOcrStep(isRtl ? "مطابقة الوصفة الطبية مع مخازن العيادة..." : "Matching prescription with clinic database...");
        
        setTimeout(() => {
          let detectedText = "Prescription: Paracetamol 500mg tabs for pain";
          let matchId = "d1";
          
          if (fileName.includes("insulin") || fileName.includes("diabetes") || fileName.includes("glargine")) {
            detectedText = "Prescription: Insulin Glargine 100 U/mL QD under skin";
            matchId = "d2";
          } else if (fileName.includes("ventolin") || fileName.includes("cough") || fileName.includes("inhaler")) {
            detectedText = "Prescription: Ventolin Inhaler 100mcg PRN shortness of breath";
            matchId = "d5";
          } else if (fileName.includes("metformin")) {
            detectedText = "Prescription: Metformin 850mg tabs BID with meals";
            matchId = "d3";
          } else if (fileName.includes("amoxicillin") || fileName.includes("antibiotic")) {
            detectedText = "Prescription: Amoxicillin 500mg caps TID for infection";
            matchId = "d4";
          } else if (fileName.includes("amlodipine") || fileName.includes("pressure")) {
            detectedText = "Prescription: Amlodipine 5mg tabs QD morning";
            matchId = "d6";
          }
          
          setParsedText(detectedText);
          
          const matched = CLINIC_INVENTORY.find(d => d.id === matchId);
          if (matched) {
            setSelectedDrug(matched);
            speakDosage(matched);
          }
          setIsParsingImage(false);
          setOcrStep("");
        }, 1000);
      }, 1000);
    }, 1000);
  };

  const filteredInventory = inventory.filter(d => 
    d.nameEn.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.nameAr.includes(searchTerm)
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      
      <main id="main-content" className="flex-1 container mx-auto max-w-6xl px-4 py-8">
        
        {/* Header */}
        <Reveal className="page-hero">
          <div className="page-hero-content">
            <div className="page-hero-icon-container">
              <HeartPulse className="page-hero-icon" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                {isRtl ? "صيدلية ميدانية ذكية" : "Field Pharmacy Assistant"}
              </span>
              <h1 className="page-hero-title mt-1">
                {isRtl ? "مساعد الدواء وجدول الجرعات (دوائي)" : "Dawa'ee: Medication Assistant & Tracker"}
              </h1>
              <p className="page-hero-subtitle">
                {isRtl
                  ? "أداة للمستفيدين والمشرفين الطبيين: تتبع جرعاتك بالصوت، افحص توفر الأدوية بالعيادة، وابحث عن البدائل الآمنة عند نفاد المخزون."
                  : "For patients and clinic staff: voice-track doses, scan prescriptions, audit clinic stocks, and resolve safe drug substitutes."}
              </p>
            </div>
          </div>
          <Button onClick={toggleRecording} className="gap-2 shrink-0 self-start">
            <Mic className="h-4 w-4" />
            {isRtl ? "اطلب دواءك بالصوت" : "Request by voice"}
          </Button>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Column 1: Voice & OCR Intake Inputs (1/3 width) */}
          <div className="space-y-6">
            <Card className="border shadow-sm bg-card/50 backdrop-blur">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Mic className="h-5 w-5 text-primary" />
                  {isRtl ? "طلب الدواء بالصوت" : "Voice Medicine Request"}
                </CardTitle>
                <CardDescription>
                  {isRtl 
                    ? "انقر على الميكروفون واطلب دوائك بالصوت (مثال: 'أحتاج باراسيتامول')." 
                    : "Tap mic and request your medicine verbally (e.g. 'I need insulin')."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center py-6">
                <Button 
                  onClick={toggleRecording} 
                  variant={isRecording ? "destructive" : "outline"}
                  className="w-24 h-24 rounded-full flex flex-col items-center justify-center gap-1 shadow-md border-2"
                >
                  {isRecording ? (
                    <>
                      <MicOff className="h-8 w-8 animate-pulse text-white" />
                      <span className="text-[10px] text-white font-bold">{isRtl ? "استماع..." : "Listening..."}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-8 w-8 text-primary" />
                      <span className="text-[10px] text-muted-foreground">{isRtl ? "ابدأ التحدث" : "Speak Now"}</span>
                    </>
                  )}
                </Button>

                {isRecording && (
                  <div className="flex items-center gap-1 mt-4 h-6 justify-center" aria-hidden="true">
                    <span className="w-1 bg-destructive rounded-full animate-[bounce_0.6s_infinite_alternate]" style={{ height: '16px' }} />
                    <span className="w-1 bg-destructive rounded-full animate-[bounce_0.8s_infinite_alternate]" style={{ height: '24px' }} />
                    <span className="w-1 bg-destructive rounded-full animate-[bounce_0.5s_infinite_alternate]" style={{ height: '12px' }} />
                    <span className="w-1 bg-destructive rounded-full animate-[bounce_0.7s_infinite_alternate]" style={{ height: '20px' }} />
                    <span className="w-1 bg-destructive rounded-full animate-[bounce_0.6s_infinite_alternate]" style={{ height: '16px' }} />
                  </div>
                )}

                {voiceTranscript && (
                  <div className="mt-4 p-3 bg-muted/40 border rounded-xl text-center w-full">
                    <span className="text-[10px] text-muted-foreground block uppercase font-bold">{isRtl ? "ما سمعته:" : "Heard:"}</span>
                    <p className="text-sm font-semibold mt-1 text-foreground">“{voiceTranscript}”</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border shadow-sm bg-card/50 backdrop-blur">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  {isRtl ? "الفحص الطبي والوقائي للمستفيد" : "Clinical Patient Context"}
                </CardTitle>
                <CardDescription>
                  {isRtl 
                    ? "حدد الحالات الطبية للتحقق التلقائي من سلامة بدائل الأدوية." 
                    : "Check conditions to run auto-safety checks on drug substitutes."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center space-x-2 space-x-reverse">
                  <input 
                    id="cond-asthma" 
                    type="checkbox" 
                    checked={hasAsthma} 
                    onChange={e => setHasAsthma(e.target.checked)}
                    className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                  />
                  <Label htmlFor="cond-asthma" className="text-xs font-semibold cursor-pointer">
                    {isRtl ? "المريض يعاني من الربو (Asthma)" : "Patient has Asthma"}
                  </Label>
                </div>
                <div className="flex items-center space-x-2 space-x-reverse">
                  <input 
                    id="cond-ulcers" 
                    type="checkbox" 
                    checked={hasUlcers} 
                    onChange={e => setHasUlcers(e.target.checked)}
                    className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                  />
                  <Label htmlFor="cond-ulcers" className="text-xs font-semibold cursor-pointer">
                    {isRtl ? "المريض لديه قرحة معدة نشطة (Stomach Ulcers)" : "Patient has Stomach Ulcers"}
                  </Label>
                </div>
                <div className="flex items-center space-x-2 space-x-reverse">
                  <input 
                    id="cond-child" 
                    type="checkbox" 
                    checked={isChild} 
                    onChange={e => setIsChild(e.target.checked)}
                    className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                  />
                  <Label htmlFor="cond-child" className="text-xs font-semibold cursor-pointer">
                    {isRtl ? "المستفيد طفل دون سن 12 (Pediatric < 12)" : "Patient is Child (<12 yrs)"}
                  </Label>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm bg-card/50 backdrop-blur">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Camera className="h-5 w-5 text-primary" />
                  {isRtl ? "ماسح الروشتات والعلب" : "Prescription Pill Scanner"}
                </CardTitle>
                <CardDescription>
                  {isRtl 
                    ? "ارفع صورة الروشتة أو علبة الدواء لتحديد الاسم والتحقق من توفره بالعيادة." 
                    : "Upload image of medicine package/prescription sheet to parse and match."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="border border-dashed border-border rounded-xl p-6 text-center hover:bg-muted/10 transition-all relative overflow-hidden group">
                  <style dangerouslySetInnerHTML={{__html: `
                    @keyframes scanLaser {
                      0%, 100% { transform: translateY(0); }
                      50% { transform: translateY(100px); }
                    }
                  `}} />
                  {/* Viewfinder brackets */}
                  <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-primary rounded-tl transition-colors group-hover:border-primary shadow-[0_0_6px_rgba(13,148,136,0.2)]" />
                  <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-primary rounded-tr transition-colors group-hover:border-primary shadow-[0_0_6px_rgba(13,148,136,0.2)]" />
                  <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-primary rounded-bl transition-colors group-hover:border-primary shadow-[0_0_6px_rgba(13,148,136,0.2)]" />
                  <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-primary rounded-br transition-colors group-hover:border-primary shadow-[0_0_6px_rgba(13,148,136,0.2)]" />
                  
                  {/* OCR HUD indicators */}
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 text-[8px] font-mono text-primary/40 uppercase tracking-widest pointer-events-none select-none group-hover:text-primary">Prescription OCR</div>
                  
                  {/* Glowing scan laser line */}
                  <div className="absolute inset-x-4 top-4 h-[2px] bg-primary/60 group-hover:bg-primary shadow-[0_0_12px_#0d9488] pointer-events-none" style={{
                    animation: "scanLaser 2s ease-in-out infinite"
                  }} />

                  <input 
                    type="file" 
                    accept="image/*"
                    onChange={handleImageUpload} 
                    aria-label={isRtl ? "انقر لرفع صورة" : "Click to upload image"}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    disabled={isParsingImage}
                  />
                  <Camera className="h-10 w-10 text-muted-foreground/30 mx-auto mb-2 group-hover:scale-110 transition-transform" />
                  <span className="text-xs text-muted-foreground block font-medium group-hover:text-foreground transition-colors">
                    {isParsingImage ? (ocrStep || (isRtl ? "جاري المعالجة وقراءة النص..." : "Parsing image via OCR...")) : (isRtl ? "انقر لرفع صورة" : "Click to upload image")}
                  </span>
                </div>

                {parsedText && (
                  <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl space-y-1">
                    <span className="text-[9px] text-primary uppercase font-black tracking-wider block">{isRtl ? "النص المكتشف:" : "Detected Prescription Text:"}</span>
                    <p className="text-xs text-foreground/80 font-mono">{parsedText}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Column 2: Inventory & Details (2/3 width) */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="border shadow-sm bg-card/50 backdrop-blur">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileSpreadsheet className="h-5 w-5 text-primary" />
                    {isRtl ? "مخزون الصيدلية الميدانية الحالي" : "Field Pharmacy Live Inventory"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl 
                      ? "ابحث عن الأدوية المتوفرة حالياً بالعيادة." 
                      : "Search active drug list currently present in store."}
                  </CardDescription>
                </div>
                <div className="relative max-w-xs w-full sm:w-auto">
                  <Search className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted-foreground" />
                  <Input 
                    value={searchTerm} 
                    onChange={e => setSearchTerm(e.target.value)} 
                    placeholder={isRtl ? "ابحث عن دواء..." : "Search medicine..."}
                    aria-label={isRtl ? "ابحث عن دواء..." : "Search medicine..."}
                    className="ps-9 h-9 text-xs focus-visible:ring-primary/20 focus-visible:border-primary"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* List */}
                  <div className="border rounded-xl divide-y max-h-[350px] overflow-y-auto bg-background/50">
                    {filteredInventory.map(drug => (
                      <button
                        key={drug.id}
                        onClick={() => setSelectedDrug(drug)}
                        className={`w-full text-start p-3 flex items-center justify-between hover:bg-muted/30 transition-colors ${selectedDrug?.id === drug.id ? "bg-primary/[0.04] border-l-2 border-l-primary" : ""}`}
                      >
                        <div>
                          <span className="font-semibold text-foreground text-xs block">{isRtl ? drug.nameAr : drug.nameEn}</span>
                          <span className="text-[10px] text-muted-foreground capitalize mt-0.5">{drug.category}</span>
                        </div>
                        <Badge variant={drug.inStock ? "outline" : "destructive"} className="text-[9px] px-2 py-0">
                          {drug.inStock ? (isRtl ? "متوفر" : "In Stock") : (isRtl ? "غير متوفر" : "Out of Stock")}
                        </Badge>
                      </button>
                    ))}
                  </div>

                  {/* Details Card */}
                  <div className="border rounded-xl p-4 bg-muted/20 flex flex-col justify-between">
                    {selectedDrug ? (
                      <div className="space-y-4">
                        <div>
                          <div className="flex items-center gap-2 justify-between flex-wrap">
                            <h3 className="font-bold text-foreground text-sm">{isRtl ? selectedDrug.nameAr : selectedDrug.nameEn}</h3>
                            <Badge variant={selectedDrug.inStock ? "outline" : "destructive"} className="text-[9px] uppercase">
                              {selectedDrug.inStock ? `${selectedDrug.quantity} units` : "0 units"}
                            </Badge>
                          </div>
                          <span className="text-[10px] text-muted-foreground capitalize block mt-0.5">{selectedDrug.category}</span>
                        </div>

                        {/* Dosage Info */}
                        <div className="p-3 border rounded-lg bg-card space-y-1.5">
                          <span className="text-[9px] font-black uppercase text-primary tracking-wider block flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {isRtl ? "تعليمات الجرعات والاستعمال:" : "Dosage Instructions:"}
                          </span>
                          <p className="text-xs text-foreground font-medium leading-relaxed font-sans">
                            {isRtl ? selectedDrug.dosageInstructionsAr : selectedDrug.dosageInstructionsEn}
                          </p>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => speakDosage(selectedDrug)}
                            className="text-[10px] h-7 px-2 hover:bg-muted text-primary"
                          >
                            <Volume2 className="h-3.5 w-3.5 me-1" />
                            {isRtl ? "نطق التعليمات بالصوت" : "Speak Instructions"}
                          </Button>
                        </div>

                        {/* Substitute resolution */}
                        {!selectedDrug.inStock && (
                          <div className="p-3 border border-rose-200 dark:border-rose-950 bg-rose-50/10 dark:bg-rose-950/10 rounded-lg space-y-2">
                            <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold text-xs">
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                              {isRtl ? "بدائل طبية مقترحة متوفرة بالصيدلية:" : "Clinical Drug Substitutes Available:"}
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                              {isRtl 
                                ? "نظراً لنفاد هذا الصنف، نقترح البدائل التالية بعد مراجعة المشرف الطبي:" 
                                : "Due to stockout, the following certified substitutes are recommended for clinic issue:"}
                            </p>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {selectedDrug.substitutes.map((sub, i) => (
                                <span key={i} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-900/25 dark:text-rose-300 text-[10px] font-medium border border-rose-200 dark:border-rose-800/50">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  {sub}
                                </span>
                              ))}
                            </div>

                            {/* Render Clinical Safety Warnings */}
                            {getSubstitutesWarnings(selectedDrug).length > 0 && (
                              <div className="mt-2.5 p-3.5 border border-red-200 dark:border-red-900/60 bg-red-500/5 dark:bg-red-950/20 rounded-xl space-y-2 animate-pulse shadow-sm">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-600 dark:text-red-400">
                                  <AlertTriangle className="h-4 w-4 shrink-0" />
                                  <span>{isRtl ? "مخاطر صحية وموانع استخدام:" : "Clinical Contraindications & Risks:"}</span>
                                </div>
                                {getSubstitutesWarnings(selectedDrug).map((warning, idx) => (
                                  <p key={idx} className="text-red-700 dark:text-red-300 text-[10px] font-semibold leading-relaxed flex items-start gap-1.5">
                                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500 mt-1.5 shrink-0" />
                                    <span>{warning}</span>
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rc-empty-container py-16">
                        <div className="rc-empty-icon-container mb-3">
                          <Info className="rc-empty-icon" />
                        </div>
                        <h3 className="rc-empty-title">{isRtl ? "لم يتم اختيار دواء" : "No Medicine Selected"}</h3>
                        <p className="rc-empty-description text-xs">{isRtl ? "اختر دواء من القائمة لعرض تفاصيله وجرعته." : "Select a medicine from the list to view dosage details."}</p>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

        </div>

      </main>
    </div>
  );
}
