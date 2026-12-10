import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

/** Prekės ženklo taškas – mėlynas apskritimas (kaip mordas.lt). */
export function Dot({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 rounded-full bg-brand ${className}`} />;
}

export const eyebrowClass = "text-[12px] font-semibold tracking-[0.22em] text-[#AFC0FF] uppercase";
export const glassClass = "rounded-[28px] bg-[#06060b]/82 ring-1 ring-white/10 backdrop-blur-xl";

export function ArrowRight({ className = "" }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

export function ArrowUpRight({ className = "" }: { className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d="M5 11L11 5M6 5h5v5" />
    </svg>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-7 text-base font-semibold text-white shadow-[0_0_40px_-6px_rgba(36,70,255,0.9)] transition-colors hover:bg-brand-hover"
    >
      {children}
      <ArrowRight />
    </a>
  );
}

export function GhostLink({ href, children, external = false }: { href: string; children: ReactNode; external?: boolean }) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-7 text-base font-semibold text-white ring-1 ring-white/30 ring-inset backdrop-blur transition-colors hover:ring-white"
    >
      {children}
      {external && <ArrowUpRight />}
    </a>
  );
}
