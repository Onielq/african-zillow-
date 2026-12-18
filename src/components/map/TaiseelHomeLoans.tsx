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
      year: 2026
    };
  }, [parcelAreaSqm, propertyType, districtName, zoningDescription]);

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
      style.textContent = parsed.querySelector("style")?.textContent ?? "";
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
      const run = new Function("root", scopedScript) as (root: ShadowRoot) => void;
      run(shadow);

      const view = window as Window & { setParcel?: (value: ParcelPayload) => void };
      const previous = view.setParcel;
      const setParcel = (value: ParcelPayload) => {
        const child = view as Window & { setParcel?: (value: ParcelPayload) => void };
        child.setParcel?.(value);
      };
      view.setParcel = setParcel;
      setParcel(parcel);
      setLoaded(true);
      cleanup = () => {
        if (view.setParcel === setParcel) {
          if (previous) view.setParcel = previous;
          else delete view.setParcel;
        }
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
