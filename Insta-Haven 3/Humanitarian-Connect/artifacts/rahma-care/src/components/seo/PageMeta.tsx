import { useEffect } from "react";

/**
 * Build a URL to the dynamic Open Graph card endpoint (`/api/og`).
 *
 * The api-server composites a 1200×630 PNG from the supplied background image
 * (a path under `rahma-care/public/`) plus an SVG overlay that carries the
 * page title, subtitle, brand mark, and a "kind" eyebrow chip. Pass the
 * returned string as `<PageMeta image={...}>` and PageMeta will absolutize it
 * automatically.
 */
export function ogImageUrl(opts: {
  title: string;
  subtitle?: string;
  kind?: string;
  bg?: string;
}): string {
  const params = new URLSearchParams();
  params.set("title", opts.title);
  if (opts.subtitle) params.set("subtitle", opts.subtitle);
  if (opts.kind) params.set("kind", opts.kind);
  if (opts.bg) params.set("bg", opts.bg);
  const base =
    typeof window !== "undefined"
      ? import.meta.env.BASE_URL.replace(/\/$/, "")
      : "";
  return `${base}/api/og?${params.toString()}`;
}

type PageMetaProps = {
  title: string;
  description?: string;
  image?: string;
  url?: string;
  type?: "website" | "article" | "profile";
  siteName?: string;
};

// One brand spelling, shared with RouteMeta (lib/seo.tsx): "BuildersPalestine", not
// "Rahma Care". Resolved bilingually from <html lang> at effect time so AR
// pages get "بنّاؤو فلسطين" and EN pages get "BuildersPalestine" — matching RouteMeta.
const SITE_NAME_EN = "BuildersPalestine";
const SITE_NAME_AR = "بنّاؤو فلسطين";

function setMeta(
  selector: string,
  attr: "name" | "property",
  key: string,
  content: string,
): () => void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  const wasManaged = el?.getAttribute("data-pm") === "1";
  const previous = el?.getAttribute("content") ?? null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    el.setAttribute("data-pm", "1");
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
  return () => {
    if (!el) return;
    if (wasManaged && previous !== null) {
      el.setAttribute("content", previous);
    } else if (!wasManaged) {
      el.remove();
    }
  };
}

function setLink(rel: string, href: string): () => void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  const wasManaged = el?.getAttribute("data-pm") === "1";
  const previous = el?.getAttribute("href") ?? null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    el.setAttribute("data-pm", "1");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
  return () => {
    if (!el) return;
    if (wasManaged && previous !== null) {
      el.setAttribute("href", previous);
    } else if (!wasManaged) {
      el.remove();
    }
  };
}

/**
 * PageMeta — declarative document.title + Open Graph + Twitter Card meta tags.
 *
 * Usage: render at the top of any page component.
 * Cleans up its own additions on unmount, restoring any previously-managed
 * values it overwrote.
 *
 * No external dependencies (no react-helmet) to keep the bundle lean.
 */
export function PageMeta({
  title,
  description,
  image,
  url,
  type = "website",
  siteName,
}: PageMetaProps) {
  useEffect(() => {
    const cleanups: Array<() => void> = [];

    const resolvedSite =
      siteName ??
      (typeof document !== "undefined" && document.documentElement.lang === "ar"
        ? SITE_NAME_AR
        : SITE_NAME_EN);
    const fullTitle =
      title.includes(resolvedSite) || title === resolvedSite
        ? title
        : `${title} · ${resolvedSite}`;
    const previousTitle = document.title;
    document.title = fullTitle;
    cleanups.push(() => {
      document.title = previousTitle;
    });

    cleanups.push(
      setMeta(
        'meta[property="og:title"]',
        "property",
        "og:title",
        fullTitle,
      ),
    );
    cleanups.push(
      setMeta(
        'meta[property="og:type"]',
        "property",
        "og:type",
        type,
      ),
    );
    cleanups.push(
      setMeta(
        'meta[property="og:site_name"]',
        "property",
        "og:site_name",
        resolvedSite,
      ),
    );
    cleanups.push(
      setMeta(
        'meta[name="twitter:card"]',
        "name",
        "twitter:card",
        image ? "summary_large_image" : "summary",
      ),
    );
    cleanups.push(
      setMeta(
        'meta[name="twitter:title"]',
        "name",
        "twitter:title",
        fullTitle,
      ),
    );

    if (description) {
      cleanups.push(
        setMeta(
          'meta[name="description"]',
          "name",
          "description",
          description,
        ),
      );
      cleanups.push(
        setMeta(
          'meta[property="og:description"]',
          "property",
          "og:description",
          description,
        ),
      );
      cleanups.push(
        setMeta(
          'meta[name="twitter:description"]',
          "name",
          "twitter:description",
          description,
        ),
      );
    }

    const resolvedUrl =
      url ??
      (typeof window !== "undefined" ? window.location.href : undefined);
    if (resolvedUrl) {
      cleanups.push(
        setMeta(
          'meta[property="og:url"]',
          "property",
          "og:url",
          resolvedUrl,
        ),
      );
      cleanups.push(setLink("canonical", resolvedUrl));
    }

    if (image) {
      let absoluteImage = image;
      if (typeof window !== "undefined" && image.startsWith("/")) {
        absoluteImage = `${window.location.origin}${image}`;
      }
      cleanups.push(
        setMeta(
          'meta[property="og:image"]',
          "property",
          "og:image",
          absoluteImage,
        ),
      );
      cleanups.push(
        setMeta(
          'meta[name="twitter:image"]',
          "name",
          "twitter:image",
          absoluteImage,
        ),
      );
    }

    return () => {
      for (let i = cleanups.length - 1; i >= 0; i--) cleanups[i]();
    };
  }, [title, description, image, url, type, siteName]);

  return null;
}

export default PageMeta;
