"use client";

import { useEffect, useMemo, useRef } from "react";
import type { SelectedArea } from "@/components/map/MapView";

type Props = {
  parcel: SelectedArea;
  estimatedValueRwf: number | null;
  askingPriceRwf: number | null;
};

type TaiseelParcel = {
  type: "residential" | "commercial" | "agriculture";
  zone: string;
  label: string;
  cell: string;
  sector: string;
  district: string;
  sqm: number;
  asking: number;
  priceLabel: string;
  upi?: string;
  comps: never[];
  sellerName: string;
  sellerCompany: string;
};

declare global {
  interface Window {
    TAISEEL_PARCEL?: TaiseelParcel;
    TaiseelChat?: { setParcel: (parcel: TaiseelParcel) => void; parcel?: TaiseelParcel };
    __TAISEEL_ORIGINAL_ROOT?: HTMLDivElement;
    lucide?: { createIcons?: () => void };
  }
}

const INTEGRATION_CSS = `
.taiseel-original-host{position:relative;width:100%;height:82px;display:block;isolation:isolate;--page:transparent}
.taiseel-original-host #app{width:100%;max-width:430px;height:82px;margin:0 auto;border-radius:18px;box-shadow:none}
.taiseel-original-host.is-open{position:fixed;inset:0;z-index:10000;width:auto;height:auto;padding:14px;display:flex;align-items:center;justify-content:center;background:rgba(15,20,17,.38)}
.taiseel-original-host.is-open #app{width:min(430px,calc(100vw - 28px));height:min(860px,calc(100dvh - 28px));max-width:430px;margin:0;border-radius:28px;box-shadow:0 24px 80px rgba(0,0,0,.24)}
.taiseel-original-host.is-open #listing{display:none}
.taiseel-original-host.is-open #chat:not([hidden]){display:flex}
.taiseel-original-host.is-open #chat .top h2{cursor:grab;touch-action:none}
.taiseel-original-host.is-open #chat .top h2:active{cursor:grabbing}
@media(max-width:700px){
 .taiseel-original-host.is-open{padding:0;align-items:flex-end}
 .taiseel-original-host.is-open #app{width:100%;max-width:none;height:min(84dvh,860px);margin:0;border-radius:26px 26px 0 0;box-shadow:0 -12px 50px rgba(0,0,0,.2)}
}
`;

function splitSelectors(value: string): string[] {
  const selectors: string[] = [];
  let start = 0;
  let parentheses = 0;
  let brackets = 0;
  let quote = "";
  let escaped = false;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if (char === "(") parentheses += 1;
    else if (char === ")") parentheses = Math.max(0, parentheses - 1);
    else if (char === "[") brackets += 1;
    else if (char === "]") brackets = Math.max(0, brackets - 1);
    else if (char === "," && parentheses === 0 && brackets === 0) {
      selectors.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  selectors.push(value.slice(start).trim());
  return selectors.filter(Boolean);
}

function scopeSelector(selector: string): string {
  const rootSelector = selector.replace(/^(:root|html|body)(?=$|\\s|[.#:\\[])/, ".taiseel-original-host");
  return rootSelector.startsWith(".taiseel-original-host")
    ? rootSelector
    : `.taiseel-original-host ${selector}`;
}

function scopeCss(source: string): string {
  let output = "";
  let cursor = 0;
  while (cursor < source.length) {
    let open = -1;
    let quote = "";
    let comment = false;
    let escaped = false;
    for (let index = cursor; index < source.length; index += 1) {
      const char = source[index];
      const next = source[index + 1];
      if (comment) {
        if (char === "*" && next === "/") { comment = false; index += 1; }
        continue;
      }
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = "";
        continue;
      }
      if (char === "/" && next === "*") { comment = true; index += 1; continue; }
      if (char === "'" || char === '"') { quote = char; continue; }
      if (char === "{") { open = index; break; }
    }
    if (open < 0) { output += source.slice(cursor); break; }

    let depth = 1;
    quote = "";
    comment = false;
    escaped = false;
    let close = open + 1;
    for (; close < source.length && depth > 0; close += 1) {
      const char = source[close];
      const next = source[close + 1];
      if (comment) {
        if (char === "*" && next === "/") { comment = false; close += 1; }
        continue;
      }
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = "";
        continue;
      }
      if (char === "/" && next === "*") { comment = true; close += 1; continue; }
      if (char === "'" || char === '"') { quote = char; continue; }
      if (char === "{") depth += 1;
      else if (char === "}") depth -= 1;
    }
    const header = source.slice(cursor, open);
    const body = source.slice(open + 1, close - 1);
    const cleanHeader = header.replace(/\\/\\*[\\s\\S]*?\\*\\//g, "").trim();
    if (cleanHeader.startsWith("@")) {
      if (/^@(media|supports|container|layer|document|scope|starting-style)\\b/i.test(cleanHeader)) {
        output += `${header}{${scopeCss(body)}}`;
      } else {
        output += `${header}{${body}}`;
      }
    } else {
      const leadingComments = header.match(/^\\s*(?:(?:\\/\\*[\\s\\S]*?\\*\\/)|\\s)*/)?.[0] ?? "";
      const selectors = splitSelectors(header.slice(leadingComments.length));
      output += `${leadingComments}${selectors.map(scopeSelector).join(",")}{${body}}`;
    }
    cursor = close;
  }
  return output;
}

function parcelContext(
  parcel: SelectedArea,
  estimatedValueRwf: number | null,
  askingPriceRwf: number | null,
): TaiseelParcel {
  const zone = parcel.zoning?.find((item) => item.code)?.code?.trim().toUpperCase() ?? "";
  const type: TaiseelParcel["type"] = /^(A|A1|A2)$/.test(zone)
    ? "agriculture"
    : /^C/.test(zone)
      ? "commercial"
      : "residential";

  return {
    type,
    zone,
    label: parcel.name || [parcel.cell, parcel.sector, parcel.district].filter(Boolean).join(", ") || "Selected land",
    cell: parcel.cell ?? "",
    sector: parcel.sector ?? "",
    district: parcel.district,
    sqm: typeof parcel.parcelSizeM2 === "number" ? parcel.parcelSizeM2 : 0,
    asking: askingPriceRwf ?? estimatedValueRwf ?? 0,
    priceLabel: askingPriceRwf !== null ? "Asking price" : estimatedValueRwf !== null ? "Estimated value" : "Price unavailable",
    upi: parcel.upi ?? undefined,
    // The prototype must not invent comparable sales. The live parcel feed
    // does not currently provide verified nearby-sale records to this UI.
    comps: [],
    sellerName: "",
    sellerCompany: "",
  };
}

function loadLucide(): Promise<void> {
  if (window.lucide?.createIcons) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>("script[data-taiseel-lucide]");
  if (existing) {
    return new Promise((resolve) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => resolve(), { once: true });
    });
  }
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js";
    script.async = true;
    script.dataset.taiseelLucide = "true";
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
}

export function TaiseelLandAssistant({ parcel, estimatedValueRwf, askingPriceRwf }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const parcelData = useMemo(
    () => parcelContext(parcel, estimatedValueRwf, askingPriceRwf),
    [parcel, estimatedValueRwf, askingPriceRwf],
  );
  const parcelDataRef = useRef(parcelData);
  parcelDataRef.current = parcelData;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || host.dataset.loaded === "true") return;
    let cancelled = false;

    const initialise = async () => {
      const response = await fetch("/taiseel-ai-original.html");
      if (!response.ok) throw new Error("Could not load the original Taiseel AI interface.");
      const source = await response.text();
      const parsed = new DOMParser().parseFromString(source, "text/html");
      const app = parsed.querySelector<HTMLElement>("#app");
      const originalScript = parsed.querySelector("script:not([src])")?.textContent;
      if (!app || !originalScript) throw new Error("The original Taiseel AI interface is incomplete.");
      if (cancelled) return;

      host.innerHTML = app.outerHTML;
      const style = document.createElement("style");
      style.dataset.taiseelOriginalStyles = "true";
      style.textContent = `${Array.from(parsed.querySelectorAll("style"))
        .map((item) => scopeCss(item.textContent ?? ""))
        .join("\\n")}\\n${INTEGRATION_CSS}`;
      host.prepend(style);
      host.dataset.loaded = "true";
      window.__TAISEEL_ORIGINAL_ROOT = host;
      window.TAISEEL_PARCEL = parcelDataRef.current;

      await loadLucide();
      if (cancelled) return;

      let scriptText = originalScript;
      scriptText = scriptText.replace(
        "var $=function(s){return document.querySelector(s)};",
        "var root=window.__TAISEEL_ORIGINAL_ROOT;var icons=function(){try{if(window.lucide&&window.lucide.createIcons)window.lucide.createIcons()}catch(e){}};var $=function(s){return root.querySelector(s)};",
      );
      scriptText = scriptText.replace(
        "$('#pMeta').textContent=P.sqm.toLocaleString('en-US')+' m² · '+money(P.asking);",
        "$('#pMeta').textContent=(P.sqm>0?P.sqm.toLocaleString('en-US')+' m²':'Parcel area unavailable')+' · '+(P.asking>0?P.priceLabel+' '+money(P.asking):'Price unavailable');",
      );
      scriptText = scriptText.replace(
        "$('#askEg').textContent='Try “Is '+money(P.asking)+' a fair price?”';",
        "$('#askEg').textContent=P.asking>0?'Try “Is '+money(P.asking)+' a fair price?”':'Ask about zoning, access and records';",
      );
      scriptText = scriptText.replace(
        "DRAFT='Is this land worth '+money(P.asking)+'?';",
        "DRAFT=P.asking>0?'Is this land worth '+money(P.asking)+'?':'What should I verify before buying this land?';",
      );
      scriptText = scriptText.replace(
        "return labelFor(P)+', '+P.sqm.toLocaleString('en-US')+' m², asking '+money(P.asking)+', '+[P.cell,P.sector,P.district].filter(Boolean).join(', ')",
        "return labelFor(P)+', '+(P.sqm>0?P.sqm.toLocaleString('en-US')+' m²':'area unavailable')+', '+P.priceLabel+' '+money(P.asking)+', '+[P.cell,P.sector,P.district].filter(Boolean).join(', ')",
      );
      scriptText = scriptText.replaceAll("document.body.appendChild(a)", "root.appendChild(a)");
      scriptText = scriptText.replaceAll("document.addEventListener('click',", "root.addEventListener('click',");
      scriptText = scriptText.replaceAll("document.addEventListener('keydown',", "root.addEventListener('keydown',");
      scriptText = scriptText.replaceAll("document.addEventListener('pointerdown',", "root.addEventListener('pointerdown',");

      const script = document.createElement("script");
      script.dataset.taiseelOriginalApp = "true";
      script.textContent = scriptText;
      host.appendChild(script);
      window.TAISEEL_PARCEL = parcelDataRef.current;
      window.TaiseelChat?.setParcel(parcelDataRef.current);

      const appRoot = host.querySelector<HTMLElement>("#app");
      const backButton = host.querySelector<HTMLElement>("#back");
      const header = host.querySelector<HTMLElement>("#chat .top h2");
      if (!appRoot || !backButton) return;

      host.addEventListener("click", (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest("#open")) host.classList.add("is-open");
        if (target.closest("#back")) {
          host.classList.remove("is-open");
          appRoot.style.left = "";
          appRoot.style.top = "";
          appRoot.style.position = "";
          appRoot.style.margin = "";
        }
      });

      host.addEventListener("click", (event) => {
        if (event.target === host && host.classList.contains("is-open")) backButton.click();
      });

      if (header) {
        let drag: { pointerId: number; x: number; y: number; left: number; top: number } | null = null;
        header.addEventListener("pointerdown", (event) => {
          if (window.matchMedia("(max-width: 700px)").matches || event.button !== 0) return;
          const rect = appRoot.getBoundingClientRect();
          const hostRect = host.getBoundingClientRect();
          drag = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            left: rect.left - hostRect.left,
            top: rect.top - hostRect.top,
          };
          header.setPointerCapture(event.pointerId);
        });
        header.addEventListener("pointermove", (event) => {
          if (!drag || drag.pointerId !== event.pointerId) return;
          const width = appRoot.offsetWidth;
          const height = appRoot.offsetHeight;
          const left = Math.max(8, Math.min(host.clientWidth - width - 8, drag.left + event.clientX - drag.x));
          const top = Math.max(8, Math.min(host.clientHeight - height - 8, drag.top + event.clientY - drag.y));
          appRoot.style.position = "absolute";
          appRoot.style.margin = "0";
          appRoot.style.left = `${left}px`;
          appRoot.style.top = `${top}px`;
        });
        const stopDrag = () => { drag = null; };
        header.addEventListener("pointerup", stopDrag);
        header.addEventListener("pointercancel", stopDrag);
      }

      const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key === "Escape" && host.classList.contains("is-open")) backButton.click();
      };
      window.addEventListener("keydown", closeOnEscape);
      host.dataset.escapeListener = "attached";
    };

    initialise().catch((error) => {
      if (!cancelled) {
        host.textContent = error instanceof Error ? error.message : "Could not load Taiseel AI.";
      }
    });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    window.TAISEEL_PARCEL = parcelData;
    window.TaiseelChat?.setParcel(parcelData);
  }, [parcelData]);

  return <div className="taiseel-original-host" data-taiseel-original-root="true" ref={hostRef} />;
}
