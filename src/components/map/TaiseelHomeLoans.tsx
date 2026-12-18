"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type TaiseelHomeLoansProps = {
  listingPriceRwf: number | null;
  estimatedPriceRwf: number | null;
  parcelAreaSqm?: number | null;
  propertyType?: string | null;
  districtName?: string | null;
  zoningDescription?: string | null;
};

type ParcelPayload = Record<string, string | number>;

export function TaiseelHomeLoans({
  listingPriceRwf,
  estimatedPriceRwf,
  parcelAreaSqm = null,
  propertyType = "land",
  districtName = "Gasabo",
  zoningDescription = ""
}: TaiseelHomeLoansProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);

  const parcel = useMemo<ParcelPayload>(() => {
    const typeText = (propertyType ?? "").trim().toLocaleLowerCase("en");
    const isBuilding = /(house|home|apartment|flat|townhouse|villa|building|office|warehouse|retail unit|shop|residential|commercial|industrial)/i.test(typeText)
      && !/(vacant|bare|undeveloped)/i.test(typeText);
    const zone = (zoningDescription ?? "").toLocaleLowerCase("en");
    const use = /(afforestation|forest|agricultur|livestock|\\baf\\b)/i.test(zone)
      ? "agricultural"
      : /(industrial|factory|\\bi[1-9]\\b)/i.test(zone)
        ? "industrial"
        : /(commercial|retail|office|warehouse|shop|\\bc[1-9]\\b|\\bca\\b)/i.test(zone)
          ? "commercial"
          : "residential";

    return {
      type: isBuilding ? "home" : "land",
      use,
      sqm: parcelAreaSqm != null && Number.isFinite(parcelAreaSqm) ? parcelAreaSqm : 0,
      district: districtName || "Gasabo",
      status: parcelAreaSqm != null && parcelAreaSqm > 0 ? "Unverified" : "Missing",
      year: 2026,
      priceRwf: listingPriceRwf && listingPriceRwf > 0 ? listingPriceRwf : estimatedPriceRwf && estimatedPriceRwf > 0 ? estimatedPriceRwf : 0
    };
  }, [listingPriceRwf, estimatedPriceRwf, parcelAreaSqm, propertyType, districtName, zoningDescription]);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    async function mountSuppliedSource() {
      const host = mountRef.current;
      if (!host) return;

      const response = await fetch("/taiseel-affordability-offer-insights.html");
      if (!response.ok) throw new Error("Could not load the supplied BuyAbility HTML.");
      const html = await response.text();
      if (cancelled) return;

      const parsed = new DOMParser().parseFromString(html, "text/html");
      const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
      shadow.replaceChildren();

      const style = document.createElement("style");
      style.textContent = (parsed.querySelector("style")?.textContent ?? "") + `
        :host{display:block;width:100%;min-width:0;max-width:100%;color-scheme:light}
        .rail{display:none!important}
        main{margin:0!important;padding:0 0 24px!important;width:100%!important;max-width:none!important}
        .cols{display:block!important;width:100%!important}
        .cols>div{width:100%!important;min-width:0!important}
        .cols>aside{display:none!important}
        .st{font-size:clamp(21px,4vw,28px)!important;margin:22px 0 16px!important}
        .oi,.pg{grid-template-columns:minmax(0,1fr)!important;gap:18px!important}
        .mk-card{padding:18px!important}
        .mb .modal{max-width:min(640px,calc(100vw - 28px))}
        @media(min-width:900px){.oi,.pg{grid-template-columns:minmax(0,1.2fr) minmax(240px,.8fr)!important}}
        @media(max-width:520px){main{padding:0 0 18px!important}.pills{gap:6px}.pill{font-size:13px;padding:6px 10px}.amt{font-size:28px}.mk-card p{font-size:15px}}
      `;
      shadow.appendChild(style);

      const page = document.createElement("div");
      page.innerHTML = parsed.body.innerHTML;
      shadow.appendChild(page);

      const originalScript = parsed.querySelector("script")?.textContent ?? "";
      const scopedScript = originalScript
        .replaceAll("document.querySelector(", "root.querySelector(")
        .replaceAll("document.querySelectorAll(", "root.querySelectorAll(")
        .replaceAll("document.getElementById(", "root.getElementById(")
        .replaceAll("document.addEventListener(", "root.addEventListener(")
        .replaceAll("document.body.style.overflow", "root.host.ownerDocument.body.style.overflow");
      const script = document.createElement("script");
      script.textContent = `const root = document.currentScript.getRootNode();\\n${scopedScript}`;
      shadow.appendChild(script);

      const view = window as Window & { setParcel?: (value: ParcelPayload) => void };
      view.setParcel?.(parcel);
      setLoaded(true);
      cleanup = () => {
        delete view.setParcel;
        host.ownerDocument.body.style.overflow = "";
      };
    }

    mountSuppliedSource().catch(error => {
      if (!cancelled) console.error("BuyAbility mount failed:", error);
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const view = window as Window & { setParcel?: (value: ParcelPayload) => void };
    view.setParcel?.(parcel);
  }, [loaded, parcel]);

  return <div ref={mountRef} style={{ width: "100%", minWidth: 0 }} />;
}
