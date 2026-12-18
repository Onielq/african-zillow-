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
  const iframeRef = useRef<HTMLIFrameElement>(null);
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
    if (!loaded) return;
    const child = iframeRef.current?.contentWindow as
      | (Window & { setParcel?: (value: ParcelPayload) => void })
      | null
      | undefined;
    child?.setParcel?.(parcel);
  }, [loaded, parcel]);

  return (
    <iframe
      ref={iframeRef}
      title="Offer Insights and BuyAbility"
      src="/taiseel-affordability-offer-insights.html"
      onLoad={() => setLoaded(true)}
      style={{
        display: "block",
        width: "100%",
        minWidth: 0,
        height: "min(82vh, 880px)",
        minHeight: "600px",
        border: 0,
        background: "#ffffff"
      }}
    />
  );
}
