import React from "react";
import { AlertTriangle } from "lucide-react";

type Props = {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
};

type State = { error: Error | null };

export default class RouteErrorBoundary extends React.Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error("[RouteErrorBoundary]", error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  override render() {
    if (!this.state.error) return this.props.children;
    const isRtl =
      typeof document !== "undefined" && document.documentElement.dir === "rtl";
    const title =
      this.props.fallbackTitle ??
      (isRtl ? "تعذّر عرض هذه الصفحة" : "This page failed to load");
    const message =
      this.props.fallbackMessage ??
      (isRtl
        ? "حدث خطأ غير متوقّع أثناء عرض هذه الصفحة. الصفحات الأخرى لا تزال تعمل."
        : "An unexpected error happened while rendering this page. Other pages still work.");
    return (
      <div
        role="alert"
        className="max-w-xl mx-auto my-12 p-6 rounded-xl border border-destructive/30 bg-destructive/5 text-center"
        data-testid="route-error-boundary"
      >
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-destructive mb-2">{title}</h2>
        <p className="text-sm text-muted-foreground mb-4">{message}</p>
        {/* Raw error text is useful in development but is hidden in production
            so internal details are never surfaced to end users. */}
        {import.meta.env.DEV && (
          <pre
            className="text-xs text-start whitespace-pre-wrap break-words bg-background border rounded p-3 mb-4"
            data-testid="route-error-message"
          >
            {this.state.error.message}
          </pre>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={this.reset}
            className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            data-testid="route-error-retry"
          >
            {isRtl ? "إعادة المحاولة" : "Try again"}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
            data-testid="route-error-reload"
          >
            {isRtl ? "تحديث الصفحة" : "Reload page"}
          </button>
          <a
            href="/"
            className="text-sm text-primary underline hover:no-underline"
            data-testid="route-error-home"
          >
            {isRtl ? "العودة للرئيسية" : "Back to home"}
          </a>
        </div>
      </div>
    );
  }
}
