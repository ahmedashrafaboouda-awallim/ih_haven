import { Link } from "wouter";
import { useLanguage } from "@/lib/i18n";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { MapPin } from "lucide-react";

export default function NotFound() {
  const { isRtl } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-24 text-center">
        <div className="w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center mb-8">
          <MapPin className="h-10 w-10 text-primary" />
        </div>
        <p className="text-7xl font-extrabold text-primary/30 mb-4 font-mono">404</p>
        <h1 className="text-display-2 text-balance text-foreground mb-3">
          {isRtl ? "الصفحة غير موجودة" : "Page Not Found"}
        </h1>
        <p className="text-muted-foreground max-w-md mb-10 text-base leading-relaxed">
          {isRtl
            ? "الصفحة التي تبحث عنها غير موجودة أو تم نقلها."
            : "The page you're looking for doesn't exist or has been moved."}
        </p>
        <div className="flex gap-4 flex-wrap justify-center">
          <Button asChild>
            <Link href="/">{isRtl ? "العودة للرئيسية" : "Back to Home"}</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/request-aid">{isRtl ? "طلب مساعدة" : "Request Aid"}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
