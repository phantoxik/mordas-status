"use client";

import { useEffect, useRef } from "react";

/**
 * Fonas: viršuje – juodas kosmosas su judančiomis žvaigždėmis ir krentančiais meteorais,
 * slenkant žemyn – kalnas su ryškiai baltu sniegu, apačioje – papėdė.
 * --sky-p = slinkimo dalis 0…1. Su „mažiau judesio“ žvaigždės nejuda.
 * Nuotrauka: Benjamin Voros, Unsplash (Unsplash licencija) – laikina, kaip ActNorth.
 */
export function SiteSky() {
  const ref = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      el.style.setProperty("--sky-p", p.toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Žvaigždės: mirgėjimas, lėtas dreifas ir retkarčiais meteoras
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now();
    type Star = { x: number; y: number; r: number; tw: number; ph: number; v: number };
    let stars: Star[] = [];
    let meteor: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    let nextMeteor = 1.5;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 2600);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() < 0.08 ? 1.6 + Math.random() * 0.8 : 0.4 + Math.random() * 1,
        tw: 0.6 + Math.random() * 2.2,
        ph: Math.random() * Math.PI * 2,
        v: 2 + Math.random() * 6,
      }));
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;
      for (const s of stars) {
        if (!still) {
          s.x += s.v * dt * 0.6;
          s.y += s.v * dt * 0.12;
          if (s.x > w + 2) s.x = -2;
          if (s.y > h + 2) s.y = -2;
        }
        const a = still ? 0.8 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.tw + s.ph));
        ctx.globalAlpha = a;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.r > 1.5) {
          ctx.globalAlpha = a * 0.25;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!still) {
        nextMeteor -= dt;
        if (!meteor && nextMeteor <= 0) {
          meteor = { x: Math.random() * w * 0.8, y: Math.random() * h * 0.35, vx: 520 + Math.random() * 300, vy: 220 + Math.random() * 120, life: 1 };
          nextMeteor = 3 + Math.random() * 5;
        }
        if (meteor) {
          meteor.x += meteor.vx * dt;
          meteor.y += meteor.vy * dt;
          meteor.life -= dt * 1.2;
          const g = ctx.createLinearGradient(meteor.x, meteor.y, meteor.x - meteor.vx * 0.22, meteor.y - meteor.vy * 0.22);
          g.addColorStop(0, `rgba(255,255,255,${Math.max(0, meteor.life)})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.globalAlpha = 1;
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(meteor.x, meteor.y);
          ctx.lineTo(meteor.x - meteor.vx * 0.22, meteor.y - meteor.vy * 0.22);
          ctx.stroke();
          if (meteor.life <= 0 || meteor.x > w + 100) meteor = null;
        }
      }
      ctx.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} className="site-sky" aria-hidden="true">
      <picture className="site-sky__photo">
        <source media="(max-width: 700px)" srcSet="/hero/kalnas-1100.webp" />
        <img src="/hero/kalnas-2400.webp" alt="" decoding="async" fetchPriority="high" />
      </picture>
      <div className="site-sky__tint" />
      <div className="site-sky__space" />
      <canvas ref={canvas} className="site-sky__stars" />
      <div className="site-sky__dim" />
      <div className="site-sky__veil" />
    </div>
  );
}
