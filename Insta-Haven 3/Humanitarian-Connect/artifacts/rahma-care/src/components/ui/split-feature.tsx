import * as React from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";

/**
 * SplitFeature — a full-width split: a big edge-to-edge IMAGE on one half, the
 * narrative on the other. One large, confident image per major story reads more
 * premium than many small thumbnails — and breaks up text-dense stretches. On
 * mobile it stacks (image on top). RTL-safe (logical order + arrow direction).
 */
export interface SplitFeatureProps {
  image: string;
  imageAlt?: string;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  cta?: { label: React.ReactNode; href: string };
  /** Which side the image sits on at lg+ (default "end"). */
  imageSide?: "start" | "end";
  /** Surface tone for the content half. */
  tone?: "plain" | "soft";
  "data-testid"?: string;
}

export function SplitFeature({
  image,
  imageAlt = "",
  eyebrow,
  title,
  description,
  cta,
  imageSide = "end",
  tone = "plain",
  ...rest
}: SplitFeatureProps) {
  const { dir } = useLanguage();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <section
      className={cn("relative overflow-hidden border-b border-border/40", tone === "soft" && "bg-muted/20")}
      {...rest}
    >
      <div className="grid items-stretch lg:grid-cols-2">
        {/* Image half — edge to edge */}
        <div
          className={cn(
            "relative min-h-[300px] lg:min-h-[520px]",
            imageSide === "start" ? "lg:order-1" : "lg:order-2",
          )}
        >
          <div
            role={imageAlt ? "img" : undefined}
            aria-label={imageAlt || undefined}
            aria-hidden={imageAlt ? undefined : true}
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${image})` }}
          />
          {/* soft scrim that melts the image edge into the content surface */}
          <div
            aria-hidden
            className={cn(
              "absolute inset-0",
              imageSide === "start"
                ? "bg-gradient-to-l from-background/0 via-background/0 to-background/70 lg:to-background/90"
                : "bg-gradient-to-r from-background/0 via-background/0 to-background/70 lg:to-background/90",
            )}
          />
        </div>

        {/* Content half */}
        <div
          className={cn(
            "flex items-center px-6 py-14 sm:px-10 lg:px-16 lg:py-24",
            imageSide === "start" ? "lg:order-2" : "lg:order-1",
          )}
        >
          <Reveal className="max-w-xl">
            {eyebrow && <span className="eyebrow-wide text-primary">{eyebrow}</span>}
            <h2 className={cn("text-display-3 text-foreground text-balance", eyebrow && "mt-3")}>
              {title}
            </h2>
            {description && (
              <p className="mt-4 text-base lg:text-lg text-muted-foreground leading-relaxed text-pretty">
                {description}
              </p>
            )}
            {cta && (
              <Button asChild size="lg" className="mt-7 h-12 px-7 text-base font-semibold">
                <Link href={cta.href}>
                  {cta.label}
                  <Arrow className="ms-1.5 h-4 w-4" aria-hidden />
                </Link>
              </Button>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
