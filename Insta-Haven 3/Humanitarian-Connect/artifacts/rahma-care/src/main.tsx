import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { bootAccessibilityPrefs } from "./components/AccessibilityCenter";

bootAccessibilityPrefs();

if ("serviceWorker" in navigator) {
  // Registered lazily so it never blocks first paint.
  void import("virtual:pwa-register").then(({ registerSW }) => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        const lang = document.documentElement.lang || "ar";
        const isAr = lang.startsWith("ar");
        if (
          window.confirm(
            isAr
              ? "تحديث متاح. هل تريد إعادة التحميل لتطبيق التحديث؟"
              : "Update available. Reload to apply?",
          )
        ) {
          void updateSW(true);
        }
      },
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
