import React from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import VoiceEmergencyButton from "@/components/VoiceEmergencyButton";

// SYSTEM 3 — /sos
// Full-screen, calm dark, Arabic-first emergency intake landing.
// Reuses VoiceEmergencyButton (which embeds the recorder modal flow), but
// renders it large and inline at the center of the screen.
export default function VoiceIntake() {
  return (
    <div
      dir="rtl"
      lang="ar"
      className="min-h-screen w-full bg-zinc-950 text-zinc-100 flex flex-col"
    >
      <div className="absolute top-4 start-4 z-10">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 transition-colors"
          data-testid="sos-home-link"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          العودة للموقع
        </Link>
      </div>

      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-8">
        <div className="max-w-md space-y-3">
          <h1 className="text-display-1 text-balance">
            نحن نسمعك
          </h1>
          <p className="text-lg sm:text-xl text-zinc-300">
            اضغط لتتحدث
          </p>
        </div>

        <VoiceEmergencyButton variant="inline" />

        <p className="max-w-sm text-sm text-zinc-500 leading-relaxed">
          لا نطلب اسمك. التتبع برمز سري فقط.
        </p>
      </main>

      <footer className="py-6 text-center text-xs text-zinc-600">
        بنّاؤو فلسطين · خط الطوارئ الصوتي
      </footer>
    </div>
  );
}
