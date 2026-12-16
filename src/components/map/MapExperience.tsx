"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import posthog from "posthog-js";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  CalendarDays,
  BarChart3,
  Check,
  CircleHelp,
  Plane,
  ShoppingBag,
  Building,
  Building2,
  Blocks,
  Factory,
  FileText,
  GitCompareArrows,
  Grid,
  History,
  ReceiptText,
  Hash,
  House,
  Info,
  LandPlot,
  Landmark,
  Layers,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Plus,
  Ruler,
  Satellite,
  Search,
  SlidersHorizontal,
  Warehouse,
  Waves,
  Route,
  GraduationCap,
  Stethoscope,
  Bus,
  Fuel,
  HardHat,
  X,
  type LucideIcon
} from "lucide-react";
import { BrandImage } from "@/components/directories/BrandImage";
import { BuyerListingLookup, type BuyerListingRecord, type BuyerVerifiedParcelLink } from "@/components/map/BuyerListingLookup";
import { BuyerListingEvidence } from "@/components/map/BuyerListingEvidence";
import { ProjectReportModal } from "@/components/map/ProjectReportModal";
import { websiteFaviconUrl } from "@/lib/brand-assets";
import { gsap } from "gsap";
import { Marker, type Map as MapLibreMapInstance } from "maplibre-gl";
import {
  MapView,
  isParcelPriceType,
  parcelPriceTypeLabel,
  type BasemapStatus,
  type BoundaryStatus,
  type BasemapMode,
  type MapOverlayCategory,
  type MapMetric,
  type ParcelPriceType,
  type ParcelMapFilters,
  type ParcelFilterResults,
  type MarketListingMapPoint,
  type SelectedArea
} from "@/components/map/MapView";
import { RWANDA_DEVELOPER_CANDIDATES } from "@/data/developer-directory";
import {
  RWANDA_PROJECT_RECORDS,
  RWANDA_PROJECT_DEVELOPERS,
  type RwandaProjectRecord
} from "@/data/project-directory";
import {
  DISTRICT_LAND_PRICE_BENCHMARKS,
  LAND_PRICE_BENCHMARK_SOURCE,
  LAND_PRICE_PRICES_CROSSCHECK_SOURCE
} from "@/data/land-price-benchmarks";
import {
  RWANDA_PUBLIC_AGENT_CANDIDATES,
  RWANDA_REAL_ESTATE_AGENCIES
} from "@/data/real-estate-directory";
import {
  TRANSACTION_BENCHMARK_SOURCE,
  TRANSACTION_DASHBOARD_SOURCE
} from "@/data/transaction-benchmarks";
import { searchRwandaProjects } from "@/lib/project-search";

type WorkspaceMode = "areas" | "projects";
type ProjectDirectoryTab = "projects" | "developers";
type MapFilterMenu = "sale" | "price" | "property" | "zoning" | "measurement" | "bedsBaths" | null;

type MarketInventoryRow = {
  id: string;
  asking_amount: string;
  filter_amount: string;
  currency: string;
  property_type: string;
  district: string;
  sector: string | null;
  cell: string | null;
  village: string | null;
  project_name: string | null;
  building_name: string | null;
  unit_label: string | null;
  bedrooms: number | null;
  bathrooms: string | null;
  internal_area_sqm: string | null;
  plot_area_sqm: string | null;
  latitude: string | null;
  longitude: string | null;
  parcel_id: string | null;
  listing_url: string | null;
  source_title: string | null;
  source_publisher: string | null;
  source_url: string | null;
  attribution_required: boolean;
};

type MarketInventoryResponse = {
  ok: boolean;
  dataStatus: "available" | "no_eligible_records" | "not_configured" | "needs_finance_terms" | "unavailable" | string;
  total: number;
  matching: number;
  minimum: number | null;
  maximum: number | null;
  histogram: Array<{ bucket: number; count: number }>;
  rows: MarketInventoryRow[];
  message?: string | null;
  histogramBasis?: string;
};

const PROPERTY_FILTER_OPTIONS: Array<{ value: string; label: string; Icon: LucideIcon }> = [
  { value: "house", label: "Houses", Icon: House },
  { value: "townhouse", label: "Townhouse", Icon: Building },
  { value: "multifamily", label: "Multifamily", Icon: Blocks },
  { value: "condo", label: "Condos", Icon: Building2 },
  { value: "land", label: "Land & lots", Icon: LandPlot },
  { value: "apartment", label: "Apartment", Icon: Building2 },
  { value: "manufactured", label: "Manufactured", Icon: Warehouse },
  { value: "mixed_use", label: "Mixed Use", Icon: Factory }
];

/**
 * Codes in the published Kigali, Bugesera and Gakenke planning legends,
 * plus shorthand classes used in the Ruhango Gazette map legend. A district's
 * own plan remains authoritative; this catalogue is not a national parcel index.
 */
const ZONING_FILTER_GROUPS = [
  { label: "Main zoning", codes: ["R1", "R1A", "R2", "R3", "R4", "CA", "C2", "C3"] },
  { label: "Forestation", codes: ["F5"] }
] as const;

const OTHER_ZONING_FILTER_GROUPS = [
  { label: "Other residential", codes: ["R1B", "RS"] },
  { label: "Other commercial", codes: ["C1", "C4"] },
  { label: "Agriculture & livestock", codes: ["A", "A1", "A2"] },
  { label: "Industrial & mining", codes: ["I", "I1", "I2", "I3"] },
  { label: "Public facilities", codes: ["PA", "PF", "PF1", "PF2", "PF3", "PF4", "PF5", "PF6"] },
  { label: "Buffers", codes: ["B", "B1", "B2", "B3", "B4"] },
  { label: "Other forests, parks & ecology", codes: ["ET", "F", "F1", "F2", "F3", "F4", "F6", "OS", "P1", "P2", "P3B", "P3C"] },
  { label: "Transport & utilities", codes: ["T", "T1", "T2", "T3", "T4", "U", "UE"] },
  { label: "Wetlands & water", codes: ["W1A", "W1B", "W2", "W3", "W4", "W5", "WB"] }
] as const;

const ZONING_FILTER_DESCRIPTIONS: Record<string, string> = {
  A: "Agriculture zone",
  A1: "Agriculture zone",
  A2: "Livestock zone",
  B: "Buffer zone",
  B1: "Wetland buffer zone",
  B2: "Water body buffer zone",
  B3: "National park buffer zone",
  B4: "Other buffer zone",
  CA: "Commercial activity zone · confirm against the applicable district plan",
  C1: "Mixed use commercial zone",
  C2: "Neighbourhood commercial zone",
  C3: "City commercial zone",
  C4: "Regional commercial zone",
  ET: "Eco-tourism and open space zone",
  F: "Forest plantation zone",
  F1: "Forest plantation zone",
  F2: "National parks zone",
  F3: "National park expansion zone",
  F4: "Natural forest zone",
  F5: "Afforestation zone",
  F6: "Ecotourism zone",
  I: "Industrial zone",
  I1: "Light industrial zone",
  I2: "General industrial zone",
  I3: "Mining, extraction and quarry",
  OS: "Open space and ecotourism zone",
  P1: "Parks and open spaces zone",
  P2: "Sport and eco-tourism zone",
  P3B: "Forest zone",
  P3C: "Steep slopes above 30%",
  PA: "Public administration zone",
  PF: "Public facilities zone",
  PF1: "Education and research facilities",
  PF2: "Health facilities",
  PF3: "Religious facilities",
  PF4: "Cultural, heritage and memorial sites",
  PF5: "Sport and leisure facilities",
  PF6: "Cemetery and crematoria",
  R1: "Low-density residential zone",
  R1A: "Low-density residential densification zone",
  R1B: "Rural residential zone",
  R2: "Medium-density residential improvement zone",
  R3: "Medium-density residential expansion zone",
  R4: "High-density residential zone",
  RS: "Rural settlement site",
  T: "Transportation zone",
  T1: "Road reserve",
  T2: "Bus terminals and stations",
  T3: "Airports, ports and connected facilities",
  T4: "Railway and stations",
  U: "Utility zone",
  UE: "Urban area extension zone",
  W1A: "Protected wetland",
  W1B: "Unprotected wetland",
  W2: "Wetland rehabilitation zone",
  W3: "Wetland sustainable exploitation zone",
  W4: "Wetland conservation zone",
  W5: "Wetland recreational zone",
  WB: "Waterbody zone"
};

// City of Kigali Zoning Regulations (15 August 2020). These standards apply
// only to Kigali's governing plan and are not nationwide Rwanda rules.
const KIGALI_ZONE_PLOT_RULES: Record<string, string> = {
  R1: "New R1 plots: maximum 500 m². Plots below 300 m² follow R1A rules; this is not a universal 300 m² minimum.",
  R1A: "Maximum plot size: 300 m².",
  R2: "Rowhousing plots: maximum 200 m². Low-rise apartments are governed by density requirements rather than one universal plot-size range.",
  R3: "Incremental single-family plots in new subdivision plans: maximum 100 m². Rowhousing: maximum 150 m². Multifamily development is governed by density requirements.",
  R4: "Minimum plot size: 750 m². Plots below 750 m² follow R2 regulations."
};

function formatFilterAmount(value: number, currency: "RWF" | "USD"): string {
  const amount = Number.isFinite(value) && value >= 0 ? value : 0;
  const formatted = new Intl.NumberFormat("en-US", {
    useGrouping: true,
    maximumFractionDigits: 2
  }).format(amount);
  return currency === "RWF" ? "RWF " + formatted : "$" + formatted;
}

function filterPriceRangeSummary(
  minimum: string,
  maximum: string,
  currency: "RWF" | "USD",
): string {
  const min = minimum ? formatFilterAmount(Math.max(0, Number(minimum)), currency) : "";
  const max = maximum ? formatFilterAmount(Math.max(0, Number(maximum)), currency) : "";
  if (min && max) return min + " – " + max;
  if (min) return "From " + min;
  if (max) return "Up to " + max;
  return "Any amount";
}

function normalizeGroupedInput(value: string, allowDecimal: boolean): string {
  const clean = value.replace(/,/g, "").replace(/[^0-9.]/g, "");
  if (!allowDecimal) return clean.replace(/\./g, "");
  const decimalIndex = clean.indexOf(".");
  if (decimalIndex < 0) return clean;
  return clean.slice(0, decimalIndex + 1) + clean.slice(decimalIndex + 1).replace(/\./g, "");
}

function formatGroupedInput(value: string): string {
  if (!value) return "";
  const [integerPart, decimalPart] = value.split(".");
  const parsed = Number(integerPart || "0");
  if (!Number.isFinite(parsed)) return value;
  const grouped = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(parsed);
  return decimalPart === undefined ? grouped : grouped + "." + decimalPart;
}

type GroupedNumericInputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  allowDecimal?: boolean;
  className?: string;
};

function GroupedNumericInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  allowDecimal = true,
  className
}: GroupedNumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value);

  return (
    <input
      aria-label={ariaLabel}
      className={className}
      inputMode={allowDecimal ? "decimal" : "numeric"}
      onBlur={() => setFocused(false)}
      onChange={(event) => {
        const next = normalizeGroupedInput(event.currentTarget.value, allowDecimal);
        setDraft(next);
        onChange(next);
      }}
      onFocus={() => {
        setFocused(true);
        setDraft(value);
      }}
      placeholder={placeholder}
      type="text"
      value={focused ? draft : formatGroupedInput(value)}
    />
  );
}

function zoningEntryLabel(zone: NonNullable<SelectedArea["zoning"]>[number]): string {
  const code = zone.code?.trim();
  const name = zone.name.trim();
  return code && !name.toLowerCase().startsWith(code.toLowerCase())
    ? code + " — " + name
    : name;
}

type ParcelFactIconName =
  | "identifier"
  | "number"
  | "district"
  | "sector"
  | "cell"
  | "village"
  | "zoning"
  | "area"
  | "wetlands"
  | "date";

const PARCEL_FACT_ICONS: Record<ParcelFactIconName, LucideIcon> = {
  identifier: FileText,
  number: Hash,
  district: Landmark,
  sector: MapIcon,
  cell: Grid,
  village: House,
  zoning: Layers,
  area: Ruler,
  wetlands: Waves,
  date: CalendarDays
};

function ParcelFactIcon({ name }: { name: ParcelFactIconName }) {
  const Icon = PARCEL_FACT_ICONS[name];
  return (
    <Icon
      aria-hidden="true"
      className="parcel-fact-icon"
      focusable="false"
      size={19}
      strokeWidth={1.8}
    />
  );
}

type PropertyScope = "all" | "land" | "apartment" | "villa";
type AnalysisPeriod = "3m" | "6m" | "12m";
type DirectoryTab = "developers" | "agencies" | "agents";

type UnifiedDeveloperRecord = {
  id: string;
  name: string;
  base: string | null;
  focus: string | null;
  logoUrl?: string;
  imageUrl?: string;
  website?: string;
  projectIds: string[];
};

function developerIdentityKey(value: string): string | null {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

  if (!normalized || normalized.includes("multiple developers") || normalized === "government housing program") {
    return null;
  }
  if (normalized.includes("remote group")) return "remote-group-remote-estate";
  if (normalized.includes("ultimate developers")) return "ultimate-developers-ltd";
  if (normalized.includes("rwanda housing authority") || normalized === "rha") return "rwanda-housing-authority-rha";
  if (normalized.includes("rwanda social security board") || normalized === "rssb" || normalized.startsWith("rssb ")) {
    return "rwanda-social-security-board-rssb";
  }
  if (normalized.includes("gc investment")) return "gc-investment-ltd";
  if (normalized.includes("reportage")) return "reportage-rwanda-reportage-properties";
  if (normalized.includes("delta developers") || normalized.includes("fortico")) return "delta-developers-fortico-group";
  if (normalized.includes("groupe palmeraie")) return "groupe-palmeraie-developpement";
  if (normalized.includes("duval great lakes") || normalized.includes("groupe duval")) return "duval-great-lakes-groupe-duval";
  if (normalized.includes("brilliant development")) return "brilliant-development-co-ltd";
  if (normalized.includes("belle ville")) return "belle-ville-groupe";
  if (normalized.includes("homart")) return "homart-properties";
  if (normalized.includes("adhi rwanda")) return "adhi-rwanda-ltd";
  if (normalized.includes("imara properties")) return "imara-properties";
  if (normalized.includes("see far housing")) return "see-far-housing-ltd";
  if (normalized.includes("fortis green")) return "fortis-green-housing";
  if (normalized.includes("savannah creek")) return "savannah-creek-development-company";
  if (normalized.includes("ramba real estate")) return "ramba-real-estate-ltd";
  if (normalized.includes("evergreen investment")) return "evergreen-investment";
  if (normalized.includes("urukumbuzi")) return "urukumbuzi-ltd";
  if (normalized.includes("abadahigwa kuntego")) return "abadahigwa-kuntego-ltd";
  if (normalized.includes("nextgen developers")) return "nextgen-developers";
  return normalized.replace(/\s+/g, "-");
}

const UNIFIED_DEVELOPER_DIRECTORY: UnifiedDeveloperRecord[] = (() => {
  const records = new Map<string, UnifiedDeveloperRecord>();
  const add = (
    name: string,
    details: { base?: string | null; focus?: string | null; logoUrl?: string; imageUrl?: string; website?: string; preferName?: boolean } = {}
  ) => {
    const id = developerIdentityKey(name);
    if (!id) return null;
    const existing = records.get(id);
    if (existing) {
      if (details.preferName) existing.name = name;
      existing.base = existing.base ?? details.base ?? null;
      existing.focus = existing.focus ?? details.focus ?? null;
      existing.logoUrl = existing.logoUrl ?? details.logoUrl;
      existing.imageUrl = existing.imageUrl ?? details.imageUrl ?? details.logoUrl ?? websiteFaviconUrl(details.website);
      existing.website = existing.website ?? details.website;
      return existing;
    }
    const record: UnifiedDeveloperRecord = {
      id,
      name,
      base: details.base ?? null,
      focus: details.focus ?? null,
      logoUrl: details.logoUrl,
      imageUrl: details.imageUrl ?? details.logoUrl ?? websiteFaviconUrl(details.website),
      website: details.website,
      projectIds: []
    };
    records.set(id, record);
    return record;
  };

  add("Taiseel Development", { focus: "Real estate development", preferName: true });
  for (const developer of RWANDA_PROJECT_DEVELOPERS) {
    add(developer.name, { base: developer.base, focus: developer.focus });
  }
  for (const developer of RWANDA_DEVELOPER_CANDIDATES) {
    add(developer.name, {
      focus: developer.segment,
      logoUrl: developer.logoUrl,
      imageUrl: developer.logoUrl ?? websiteFaviconUrl(developer.website),
      website: developer.website,
      preferName: true
    });
  }
  for (const project of RWANDA_PROJECT_RECORDS) {
    const developer = add(project.developer);
    if (developer && !developer.projectIds.includes(project.id)) developer.projectIds.push(project.id);
  }

  return [...records.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
})();

function developerBrandImage(name: string): string | undefined {
  const identity = developerIdentityKey(name);
  return identity
    ? UNIFIED_DEVELOPER_DIRECTORY.find((developer) => developer.id === identity)?.imageUrl
    : undefined;
}

type LandPriceRow = {
  sourceLine: number;
  province: string | null;
  district: string | null;
  sector: string | null;
  cell: string | null;
  price: number | null;
  valid: boolean;
};

type LandPriceLookup = {
  status: "found" | "ambiguous" | "unavailable" | "sector-summary-not-provided";
  price: number | null;
  sourceLines: number[];
  pricedCells: number;
};

type CellParcelRecord = {
  id: string;
  upi: string;
  parcelNumber: string | null;
  district: string;
  sector: string;
  cell: string;
  village: string | null;
  areaM2: number | null;
  wetlandAreaM2: number | null;
  lastUpdatedOn: number | null;
  bounds: [number, number, number, number];
};

type CellParcelResponse = {
  page: number;
  pageSize: number;
  nextPage: number | null;
  hasMore: boolean;
  totalSourceRecords: number;
  returnedRecords: number;
  parcels: CellParcelRecord[];
};

type ComparisonItem = SelectedArea & {
  comparisonKind?: "area" | "project";
  projectSourceUrl?: string | null;
  transactionEstimate?: TransactionEstimateResponse | null;
  comparisonZoningStatus?: "loading" | "found" | "not-covered" | "error";
  comparisonZoning?: Array<{ code: string | null; name: string }>;
};

const PROJECT_NAME_SUGGESTIONS = [
  "Gisa",
  "Ururawo",
  "Nzavumo",
  "Kigali Heights",
  "Brilliant Tower",
  "Ramba Hills"
] as const;

function formatShortMoney(value: number): string {
  const amount = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (amount >= 1_000_000_000) {
    const scaled = amount / 1_000_000_000;
    return sign + (scaled >= 10 ? Math.round(scaled).toString() : Number(scaled.toFixed(1)).toString()) + "B";
  }
  if (amount >= 1_000_000) {
    const scaled = amount / 1_000_000;
    return sign + (scaled >= 10 ? Math.round(scaled).toString() : Number(scaled.toFixed(1)).toString()) + "M";
  }
  if (amount >= 1_000) {
    const scaled = amount / 1_000;
    return sign + (scaled >= 10 ? Math.round(scaled).toString() : Number(scaled.toFixed(1)).toString()) + "K";
  }
  return new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(value);
}

type AreaSearchResult = SelectedArea & {
  id: string;
  mapSourceId?: "kigali" | "bugesera";
  sourceObjectId?: string | null;
};
type AddressSearchResult = {
  id: string;
  kind: "address";
  name: string;
  displayName: string;
  district: string;
  latitude: number;
  longitude: number;
  sourceLabel: string;
};
type GlobalSearchResult = AreaSearchResult | AddressSearchResult;
type AreaSearchResponse = {
  areas: AreaSearchResult[];
  addresses?: AddressSearchResult[];
  message?: string;
  error?: string;
  browse?: boolean;
  nextOffset?: number;
  hasMore?: boolean;
};
type ComparisonZoningResponse = { status?: "found" | "not-covered"; zones?: Array<{ code: string | null; name: string }>; error?: string };
type NearbyAccessCategory = "Road access" | "School" | "University / college" | "Clinic / hospital" | "Fuel station" | "Major development" | "Construction site" | "Bus station / stop" | "Mall" | "Town centre" | "Airport";
type NearbyAccessItem = {
  id: string;
  category: NearbyAccessCategory;
  name: string;
  distanceKm: number | null;
  timeMinutes: number | null;
  routeStatus: "routed" | "straight-line" | "unavailable";
};
type NearbyAccessResponse = {
  status: "ready" | "error";
  items: NearbyAccessItem[];
  source: string;
  note: string;
  message?: string;
};
type NearbyAccessState = NearbyAccessResponse | { status: "loading"; items: []; source: string; note: string } | null;

const NEARBY_ACCESS_ICONS: Record<NearbyAccessCategory, LucideIcon> = {
  "Road access": Route,
  "School": GraduationCap,
  "University / college": GraduationCap,
  "Clinic / hospital": Stethoscope,
  "Fuel station": Fuel,
  "Major development": Building2,
  "Construction site": HardHat,
  "Bus station / stop": Bus,
  "Mall": ShoppingBag,
  "Town centre": Building2,
  "Airport": Plane
};

type TransactionEstimateResponse = {
  estimate: number | null;
  status: "reported-current-month-unverified" | "historical-monthly-baseline" | "parcel-share-model" | "unavailable";
  method: string;
  unit?: string;
  annualTransactions2023?: number;
  currentMonthReported?: { count: number; observedOn: string; status: string; note: string } | null;
  allocation?: { districtParcelCount: number; areaParcelCount: number; estimatedShare: number; method: string };
};

type UnitPriceEstimate = {
  pricePerM2: number | null;
  kind: "cell-transaction-price-snapshot" | "derived-sector-mean" | "district-transaction-price-snapshot" | "unavailable" | "conflicting";
  explanation: string;
};

const DISTRICT_PRICE_SNAPSHOTS: Record<string, number> = Object.fromEntries(
  Object.entries(DISTRICT_LAND_PRICE_BENCHMARKS).map(([key, benchmark]) => [
    key,
    benchmark.averageTransactionPricePerM2
  ])
) as Record<string, number>;

function getUnitPriceEstimate(
  rows: LandPriceRow[],
  area: SelectedArea,
  allowDistrictFallback = false
): UnitPriceEstimate {
  const districtKey = normalizeAreaName(area.district);
  // uses the currently connected district transaction-price snapshot where finer-level data is missing.
  // Keep this as a fallback only: a parcel-specific asking price needs a named source.
  if (area.level === "district" && area.averageLandPricePerM2 !== null) {
    return {
      pricePerM2: area.averageLandPricePerM2,
      kind: "district-transaction-price-snapshot",
      explanation: "Dashboard average transaction price snapshot; source observation date and weighting method are not disclosed."
    };
  }
  if (area.level === "sector" && area.averageLandPricePerM2 !== null) {
    return {
      pricePerM2: area.averageLandPricePerM2,
      kind: "derived-sector-mean",
      explanation: "Indicative sector figure derived from available cell-level transaction-price snapshots; not an official sector-weighted transaction price."
    };
  }

  if (area.level === "cell" && area.averageLandPricePerM2 !== null) {
    return {
      pricePerM2: area.averageLandPricePerM2,
      kind: "cell-transaction-price-snapshot",
      explanation: "Cell-level weighted-average transaction-price snapshot; source observation date and calculation method have not been confirmed."
    };
  }

  if (area.level === "sector") {
    const byCell = new Map<string, Set<number>>();
    for (const row of rows) {
      if (!row.valid ||
        normalizeAreaName(row.district) !== districtKey ||
        normalizeAreaName(row.sector) !== normalizeAreaName(area.name) ||
        row.price === null) continue;
      const key = normalizeAreaName(row.cell);
      const prices = byCell.get(key) ?? new Set<number>();
      prices.add(row.price);
      byCell.set(key, prices);
    }
    const uniqueCellPrices = Array.from(byCell.values())
      .filter((prices) => prices.size === 1)
      .map((prices) => prices.values().next().value as number);
    if (uniqueCellPrices.length > 0) {
      return {
        pricePerM2: uniqueCellPrices.reduce((sum, price) => sum + price, 0) / uniqueCellPrices.length,
        kind: "derived-sector-mean",
        explanation: "Indicative unweighted mean of unambiguous cell transaction-price snapshots. Conflicting cells are excluded; this is not an official sector-weighted transaction price."
      };
    }
  }

  const targetCell = area.level === "cell"
    ? area.name
    : area.level === "village" || area.level === "parcel"
      ? area.cell
      : null;
  if (targetCell && area.sector) {
    const matches = rows.filter((row) =>
      row.valid &&
      normalizeAreaName(row.district) === districtKey &&
      normalizeAreaName(row.sector) === normalizeAreaName(area.sector) &&
      normalizeAreaName(row.cell) === normalizeAreaName(targetCell)
    );
    const uniquePrices = new Set(matches.map((row) => row.price).filter((price): price is number => price !== null));
    if (uniquePrices.size === 1) {
      return {
        pricePerM2: uniquePrices.values().next().value ?? null,
        kind: "cell-transaction-price-snapshot",
        explanation: "Exact cell-level weighted-average transaction-price snapshot; source date and calculation method have not been confirmed."
      };
    }
    if (uniquePrices.size > 1) {
      if (!allowDistrictFallback) {
        return { pricePerM2: null, kind: "conflicting", explanation: "The cell transaction-price snapshot contains conflicting values." };
      }
    }
  }

  if (allowDistrictFallback && area.level === "parcel" && area.sector) {
    const byCell = new Map<string, Set<number>>();
    for (const row of rows) {
      if (!row.valid ||
        normalizeAreaName(row.district) !== districtKey ||
        normalizeAreaName(row.sector) !== normalizeAreaName(area.sector) ||
        row.price === null) continue;
      const key = normalizeAreaName(row.cell);
      const prices = byCell.get(key) ?? new Set<number>();
      prices.add(row.price);
      byCell.set(key, prices);
    }
    const uniqueCellPrices = Array.from(byCell.values())
      .filter((prices) => prices.size === 1)
      .map((prices) => prices.values().next().value as number);
    if (uniqueCellPrices.length > 0) {
      return {
        pricePerM2: uniqueCellPrices.reduce((sum, price) => sum + price, 0) / uniqueCellPrices.length,
        kind: "derived-sector-mean",
        explanation: "Indicative sector mean from available unambiguous cell transaction-price snapshots. Conflicting cells are excluded; this is used as a proxy because no unique cell snapshot was available."
      };
    }
  }

  const districtPrice = DISTRICT_PRICE_SNAPSHOTS[districtKey] ?? null;
  if (allowDistrictFallback && districtPrice !== null) {
    return {
      pricePerM2: districtPrice,
      kind: "district-transaction-price-snapshot",
      explanation: "No unique cell reference was available, so the district dashboard snapshot is used as a clearly labelled rough fallback."
    };
  }
  return { pricePerM2: null, kind: "unavailable", explanation: "No defensible unit price is available at this geographic level." };
}

function comparisonItemKey(area: ComparisonItem): string {
  if (area.comparisonKind === "project") {
    return ["project", normalizeAreaName(area.name)].join("|");
  }
  return [
    "area",
    area.level,
    normalizeAreaName(area.district),
    normalizeAreaName(area.sector),
    normalizeAreaName(area.cell),
    normalizeAreaName(area.village),
    normalizeAreaName(area.upi),
    normalizeAreaName(area.parcelNumber),
    normalizeAreaName(area.name)
  ].join("|");
}

function areaLevelLabel(level: SelectedArea["level"]): string {
  return level.charAt(0).toUpperCase() + level.slice(1);
}

function transactionEstimateKeyForArea(area: SelectedArea): string {
  return [area.level, area.district, area.sector ?? "", area.cell ?? "", area.village ?? "", area.name].join("|");
}

function normalizeAreaName(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en");
}

function parseLandPriceTransactionPrices(text: string): LandPriceRow[] {
  return text
    .split(/\r?\n/)
    .slice(1)
    .filter((line) => line.trim().length > 0)
    .map((line, index) => {
      const fields = line.split("\t");
      const rawPrice = fields.length === 5 ? Number(fields[4].replace(/,/g, "").trim()) : Number.NaN;
      const valid =
        fields.length === 5 &&
        fields.slice(0, 4).every((field) => field.trim().length > 0) &&
        Number.isFinite(rawPrice) &&
        rawPrice > 0;

      return {
        sourceLine: index + 2,
        province: fields[0]?.trim() || null,
        district: fields.length === 5 ? fields[1].trim() : null,
        sector: fields.length === 5 ? fields[2].trim() : null,
        cell: fields.length === 5 ? fields[3].trim() : null,
        price: valid ? rawPrice : null,
        valid
      };
    });
}

function lookupLandPriceForArea(
  rows: LandPriceRow[],
  area: SelectedArea
): LandPriceLookup {
  if (area.level === "sector") {
    const sectorRows = rows.filter(
      (row) =>
        row.valid &&
        normalizeAreaName(row.district) === normalizeAreaName(area.district) &&
        normalizeAreaName(row.sector) === normalizeAreaName(area.name)
    );
    const byCell = new Map<string, Set<number>>();
    for (const row of sectorRows) {
      const key = normalizeAreaName(row.cell);
      const prices = byCell.get(key) ?? new Set<number>();
      if (row.price !== null) prices.add(row.price);
      byCell.set(key, prices);
    }
    const pricedCells = Array.from(byCell.values()).filter((prices) => prices.size === 1).length;
    return {
      status: "sector-summary-not-provided",
      price: null,
      sourceLines: [],
      pricedCells
    };
  }

  if (area.level !== "cell" || !area.sector) {
    return { status: "unavailable", price: null, sourceLines: [], pricedCells: 0 };
  }

  const matches = rows.filter(
    (row) =>
      row.valid &&
      normalizeAreaName(row.district) === normalizeAreaName(area.district) &&
      normalizeAreaName(row.sector) === normalizeAreaName(area.sector) &&
      normalizeAreaName(row.cell) === normalizeAreaName(area.name)
  );

  if (matches.length === 0) {
    return { status: "unavailable", price: null, sourceLines: [], pricedCells: 0 };
  }

  const prices = new Set(matches.map((row) => row.price).filter((price): price is number => price !== null));
  const sourceLines = matches.map((row) => row.sourceLine);
  if (prices.size !== 1) {
    return { status: "ambiguous", price: null, sourceLines, pricedCells: 0 };
  }

  return {
    status: "found",
    price: prices.values().next().value ?? null,
    sourceLines,
    pricedCells: 1
  };
}

function getLandPriceDiagnostics(rows: LandPriceRow[]) {
  const validRows = rows.filter((row) => row.valid);
  const pricesByLocation = new Map<string, Set<number>>();
  for (const row of validRows) {
    const key = [
      normalizeAreaName(row.district),
      normalizeAreaName(row.sector),
      normalizeAreaName(row.cell)
    ].join("|");
    const prices = pricesByLocation.get(key) ?? new Set<number>();
    if (row.price !== null) prices.add(row.price);
    pricesByLocation.set(key, prices);
  }
  return {
    usableRows: validRows.length,
    malformedRows: rows.length - validRows.length,
    conflictingLocations: Array.from(pricesByLocation.values()).filter((prices) => prices.size > 1).length
  };
}

function initialsForName(name: string): string {
  return name
    .split(/[\s&\/-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
type MarketMetric = MapMetric;

const MARKET_METRICS: Array<{
  id: MarketMetric;
  label: string;
  shortLabel: string;
  description: string;
  dataStatus: string;
}> = [
  {
    id: "averageLandPricePerM2",
    label: "Average transaction price / m²",
    shortLabel: "Transaction price / m²",
    description: "Average land transaction price in Rwandan francs per square metre. The average reference price is a separate benchmark and is not used for the primary parcel-value estimate.",
    dataStatus: "The /reference comparison table explicitly lists average transaction prices of Gasabo 36,103, Kicukiro 61,499, Nyarugenge 50,865 and Bugesera 4,038 RWF/m², alongside separate average reference prices of 19,976, 27,914, 28,077 and 1,145 RWF/m². The /prices page lists Nyarugenge at 50,771, leaving a 94 RWF/m² cross-page discrepancy. Source observation date and weighting method are not disclosed. Cell-level weighted averages remain provisional; duplicate geographic keys are withheld rather than silently averaged."
  },
  {
    id: "transactionVolume",
    label: "Transaction volume",
    shortLabel: "Transactions",
    description: "Registered transaction activity can indicate market liquidity, but it is not rental income or cash flow.",
    dataStatus: "NISR Statistical Yearbook 2025 Table 5.2 supplies annual district transaction totals for 2023. The app divides those totals by 12 for a historical monthly baseline in Gasabo, Kicukiro and Nyarugenge. For Bugesera, 4,350 is a user-reported month-to-date reading observed 24 Oct 2026; an indexed overview separately showed 4,031, so the current figure remains unverified. Sector, cell and village numbers are modelled by their share of returned cadastral parcel records, not official transaction counts. The public Data Sharing Platform lists transaction summaries by district, sector and cell, but approved access is required before integrating that dataset. Transaction volume is activity and a possible liquidity signal, not proof of price appreciation or cash flow."
  },
  {
    id: "capitalAppreciation",
    label: "Capital appreciation",
    shortLabel: "Appreciation",
    description: "How comparable prices changed over a selected period.",
    dataStatus: "The time series is not connected and validated here. The dashboard displays a land-price trend, but comparable dated transaction-price observations are not exposed as a validated area-level time series. Capital appreciation is calculated only when historical and current prices for the same area and metric are available; this snapshot alone is not enough to produce a defensible percentage."
  },
  {
    id: "rentalYield",
    label: "Rental yield",
    shortLabel: "Rental yield",
    description: "Verified annual rent relative to market value, before costs. Vacant land has no conventional yield without a lease or other income.",
    dataStatus: "Verified lease income and a comparable land value are required. No verified land lease or rental feed is connected; do not infer yield from asking prices."
  },
  {
    id: "marketSupply",
    label: "Residential market supply",
    shortLabel: "Residential supply",
    description: "Active residential units or properties available to buy or rent. This is not land availability.",
    dataStatus: "Active property inventory is not connected. Registered parcel totals are not the same as properties for sale."
  },
  {
    id: "upcomingSupply",
    label: "Upcoming residential supply",
    shortLabel: "Upcoming residential",
    description: "Verified residential development pipeline. Government land releases require a separate parcel or subdivision dataset.",
    dataStatus: "A verified developer and construction pipeline is not connected."
  }
];

const PROPERTY_SCOPES: Array<{ value: PropertyScope; label: string }> = [
  { value: "all", label: "All" },
  { value: "land", label: "Land" },
  { value: "apartment", label: "Apartment" },
  { value: "villa", label: "Villa" }
];

const ANALYSIS_PERIODS: Array<{ value: AnalysisPeriod; label: string; shortLabel: string }> = [
  { value: "12m", label: "1 year", shortLabel: "1Y" },
  { value: "6m", label: "6 months", shortLabel: "6M" },
  { value: "3m", label: "3 months", shortLabel: "3M" }
];

function BrandMark() {
  return (
    <svg
      aria-hidden="true"
      className="brand-mark"
      viewBox="0 0 40 40"
      fill="none"
    >
      <rect x="1" y="1" width="38" height="38" rx="12" fill="currentColor" />
      <path
        d="M10 11.5 19.5 7l10.5 5.2v14.2L19.5 33 10 27.6V11.5Z"
        stroke="white"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="m10.5 19 9 5.2 10.1-5.5M19.5 24.2V32"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="19.5" cy="18" r="2.4" fill="white" />
    </svg>
  );
}

function getBasemapLabel(status: BasemapStatus) {
  if (status === "ready") return "Basemap connected";
  if (status === "error") return "Basemap could not load";
  return "Loading basemap";
}

function isFullUpiQuery(value: string): boolean {
  const normalized = value.trim();
  return /^\d{1,2}(?:[\/.\-\s]+\d{1,2}){3}[\/.\-\s]+\d{1,7}$/.test(normalized);
}

function getBoundaryLabel(status: BoundaryStatus) {
  if (status === "ready") return "Administrative boundaries loaded";
  if (status === "error") return "Boundary service unavailable";
  return "Loading administrative boundaries";
}

function getAreaParent(area: SelectedArea): string | null {
  switch (area.level) {
    case "district":
      return area.province;
    case "sector":
      return `${area.district} District`;
    case "cell":
      return [area.sector ? `${area.sector} Sector` : null, `${area.district} District`]
        .filter(Boolean)
        .join(" · ");
    case "village":
      return [
        area.cell ? `${area.cell} Cell` : null,
        area.sector ? `${area.sector} Sector` : null,
        `${area.district} District`
      ]
        .filter(Boolean)
        .join(" · ");
    case "parcel":
      return [
        area.village ? `${area.village} Village` : null,
        area.cell ? `${area.cell} Cell` : null,
        area.sector ? `${area.sector} Sector` : null,
        `${area.district} District`
      ]
        .filter(Boolean)
        .join(" · ");
  }
}


type FilterPopoverPortalProps = {
  anchorRef: { current: HTMLButtonElement | null };
  popoverRef: { current: HTMLDivElement | null };
  ariaLabel: string;
  className: string;
  children: ReactNode;
};


function FilterPopoverPortal({
  anchorRef,
  popoverRef,
  ariaLabel,
  className,
  children
}: FilterPopoverPortalProps) {
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const placementRef = useRef<"below" | "above" | null>(null);

  useEffect(() => {
    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;

      const bounds = anchor.getBoundingClientRect();
      const preferredWidth = className.includes("price")
        ? 660
        : className.includes("beds") || className.includes("zoning")
          ? 520
          : className.includes("property") || className.includes("measurement")
            ? 430
            : 320;
      const popoverWidth = Math.min(preferredWidth, window.innerWidth - 32);
      const left = Math.max(16, Math.min(bounds.left, window.innerWidth - popoverWidth - 16));
      const roomBelow = Math.max(0, window.innerHeight - bounds.bottom - 16);
      const roomAbove = Math.max(0, bounds.top - 16);
      if (placementRef.current === null) {
        placementRef.current = roomBelow >= 280 || roomBelow >= roomAbove ? "below" : "above";
      }
      const placeBelow = placementRef.current === "below";
      const availableHeight = Math.max(180, Math.min(window.innerHeight - 32, (placeBelow ? roomBelow : roomAbove) - 8));
      const top = placeBelow
        ? bounds.bottom + 8
        : Math.max(12, bounds.top - availableHeight - 8);

      setPosition((current) => current && current.top === top && current.left === left && current.maxHeight === availableHeight
        ? current
        : { top, left, maxHeight: availableHeight });
    };

    const handleResize = () => {
      placementRef.current = null;
      updatePosition();
    };

    updatePosition();
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", updatePosition, true);
    const popover = popoverRef.current;
    const observer = typeof ResizeObserver !== "undefined" && popover
      ? new ResizeObserver(updatePosition)
      : null;
    if (popover && observer) observer.observe(popover);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [anchorRef, className, popoverRef, position]);

  if (!position || typeof document === "undefined") return null;

  return createPortal(
    <div
      aria-label={ariaLabel}
      className={className}
      ref={popoverRef}
      role="dialog"
      style={position}
    >
      {children}
    </div>,
    document.body
  );
}

export function MapExperience() {
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("map");
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("areas");
  const [selectedMetric, setSelectedMetric] =
    useState<MarketMetric>("averageLandPricePerM2");
  const [propertyScope, setPropertyScope] = useState<PropertyScope>("land");
  const analysisPeriod: AnalysisPeriod = "12m";
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [developersOpen, setDevelopersOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectDirectoryTab, setProjectDirectoryTab] = useState<ProjectDirectoryTab>("projects");
  const [projectSearch, setProjectSearch] = useState("");
  const [debouncedProjectSearch, setDebouncedProjectSearch] = useState("");
  const [projectVisibleCount, setProjectVisibleCount] = useState(24);
  const [projectDeveloperVisibleCount, setProjectDeveloperVisibleCount] = useState(24);
  const [selectedProjectDeveloperId, setSelectedProjectDeveloperId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [showOpen, setShowOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeFilterMenu, setActiveFilterMenu] = useState<MapFilterMenu>(null);
  const [zoningInfoOpen, setZoningInfoOpen] = useState(false);
  const [otherZoningOpen, setOtherZoningOpen] = useState(false);
  const [activePriceTab, setActivePriceTab] = useState<"list" | "monthly">("list");
  const [zoningSearch, setZoningSearch] = useState("");
  const [mapFilters, setMapFilters] = useState<ParcelMapFilters>({
    listingType: "all",
    priceCurrency: "RWF",
    priceMin: "",
    priceMax: "",
    monthlyPaymentMin: "",
    monthlyPaymentMax: "",
    propertyTypes: [],
    zoningCodes: [],
    measurementMin: "",
    measurementMax: "",
    measurementPreset: "",
    measurementBasis: "plot",
    bedroomsMin: "",
    bathroomsMin: "",
    bedroomsExact: false,
    bathroomsExact: false
  });
  const previousMapFiltersRef = useRef(mapFilters);
  useEffect(() => {
    const previous = previousMapFiltersRef.current;
    const changed = (Object.keys(mapFilters) as Array<keyof ParcelMapFilters>)
      .filter((key) => JSON.stringify(previous[key]) !== JSON.stringify(mapFilters[key]));
    previousMapFiltersRef.current = mapFilters;
    for (const key of changed) posthog.capture("map_filter_changed", { filter_name: key });
  }, [mapFilters]);
  const [parcelFilterResults, setParcelFilterResults] = useState<ParcelFilterResults | null>(null);
  const [financeTerms, setFinanceTerms] = useState({ downPayment: "", annualRate: "", loanMonths: "" });
  const [marketInventoryState, setMarketInventoryState] = useState<{ scopeKey: string; data: MarketInventoryResponse } | null>(null);
  const [activePriceDrag, setActivePriceDrag] = useState<"min" | "max" | null>(null);
  const filterSubnavRef = useRef<HTMLDivElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const inventoryScope = parcelFilterResults?.scope ?? null;
  const inventoryScopeKey = inventoryScope
    ? [
        inventoryScope.level,
        inventoryScope.district,
        ...inventoryScope.bounds,
        mapFilters.priceCurrency,
        activePriceTab,
        activePriceTab === "list" ? mapFilters.priceMin : mapFilters.monthlyPaymentMin,
        activePriceTab === "list" ? mapFilters.priceMax : mapFilters.monthlyPaymentMax,
        mapFilters.listingType,
        mapFilters.propertyTypes.join(","),
        mapFilters.measurementBasis,
        mapFilters.measurementMin,
        mapFilters.measurementMax,
        mapFilters.bedroomsMin,
        mapFilters.bathroomsMin,
        mapFilters.bedroomsExact,
        mapFilters.bathroomsExact,
        financeTerms.downPayment,
        financeTerms.annualRate,
        financeTerms.loanMonths
      ].join("|")
    : "";
  const activePriceRange = activePriceTab === "list"
    ? { min: mapFilters.priceMin, max: mapFilters.priceMax }
    : { min: mapFilters.monthlyPaymentMin, max: mapFilters.monthlyPaymentMax };
  const shouldLoadMarketInventory = activeFilterMenu === "price" || activeFilterMenu === "bedsBaths" ||
    activeFilterMenu === "property" || (activeFilterMenu === "measurement" && mapFilters.measurementBasis === "interior") ||
    Boolean(mapFilters.priceMin || mapFilters.priceMax || mapFilters.monthlyPaymentMin || mapFilters.monthlyPaymentMax ||
      mapFilters.bedroomsMin || mapFilters.bathroomsMin || mapFilters.propertyTypes.length ||
      mapFilters.measurementMin || mapFilters.measurementMax);
  const marketInventory = marketInventoryState?.scopeKey === inventoryScopeKey ? marketInventoryState.data : null;
  const marketInventoryLoading = Boolean(shouldLoadMarketInventory && inventoryScope?.district && inventoryScope.bounds && !marketInventory);
  useEffect(() => {
    if (!shouldLoadMarketInventory || !inventoryScope?.district || !inventoryScope.bounds) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      const params = new URLSearchParams({
        scopeLevel: inventoryScope.level,
        district: inventoryScope.district ?? "",
        currency: mapFilters.priceCurrency,
        mode: activePriceTab,
        propertyTypes: mapFilters.propertyTypes.map((value) => ({
          house: "house",
          townhouse: "house",
          multifamily: "apartment",
          condo: "apartment",
          land: "land",
          apartment: "apartment",
          manufactured: "other",
          mixed_use: "mixed_use"
        }[value] ?? value)).filter((value, index, all) => all.indexOf(value) === index).join(","),
        bedroomsMin: mapFilters.bedroomsMin,
        bathroomsMin: mapFilters.bathroomsMin,
        bedroomsExact: String(mapFilters.bedroomsExact),
        bathroomsExact: String(mapFilters.bathroomsExact),
        areaBasis: mapFilters.measurementBasis,
        areaMin: mapFilters.measurementMin,
        areaMax: mapFilters.measurementMax,
        priceMin: activePriceRange.min,
        priceMax: activePriceRange.max,
        downPayment: financeTerms.downPayment,
        annualRate: financeTerms.annualRate,
        loanMonths: financeTerms.loanMonths
      });
      params.set("bbox", inventoryScope.bounds.join(","));
      if (inventoryScope.sector) params.set("sector", inventoryScope.sector);
      if (inventoryScope.cell) params.set("cell", inventoryScope.cell);
      if (inventoryScope.village) params.set("village", inventoryScope.village);
      try {
        const response = await fetch("/api/market/filter-inventory?" + params.toString(), { signal: controller.signal });
        const data = await response.json() as MarketInventoryResponse;
        if (controller.signal.aborted) return;
        setMarketInventoryState({ scopeKey: inventoryScopeKey, data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setMarketInventoryState({
            scopeKey: inventoryScopeKey,
            data: {
              ok: false, dataStatus: "unavailable", total: 0, matching: 0, minimum: null, maximum: null,
              histogram: [], rows: [], message: "The market inventory service could not be reached."
            }
          });
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [
    shouldLoadMarketInventory, activeFilterMenu, activePriceTab, activePriceRange.min, activePriceRange.max,
    financeTerms.annualRate, financeTerms.downPayment, financeTerms.loanMonths,
    inventoryScopeKey, mapFilters.bathroomsExact, mapFilters.bathroomsMin,
    mapFilters.bedroomsExact, mapFilters.bedroomsMin, mapFilters.measurementBasis,
    mapFilters.measurementMax, mapFilters.measurementMin, mapFilters.priceCurrency,
    mapFilters.propertyTypes
  ]);
  const filtersTriggerRef = useRef<HTMLButtonElement>(null);
  const activeFilterAnchorRef = useRef<HTMLButtonElement>(null);
  const closeFilterMenus = useCallback(() => {
    setFiltersOpen(false);
    setActiveFilterMenu(null);
  }, []);
  const toggleFilterOption = (key: "propertyTypes" | "zoningCodes", value: string) => {
    setMapFilters((current) => ({
      ...current,
      [key]: current[key].includes(value)
        ? current[key].filter((item) => item !== value)
        : [...current[key], value]
    }));
  };
  const parcelDataReady = parcelFilterResults?.loaded === true;
  const filterResultCount = parcelDataReady ? parcelFilterResults?.matching ?? 0 : null;
  const hasListPriceRange = Boolean(mapFilters.priceMin || mapFilters.priceMax);
  const priceUsesParcelMapEstimate = activePriceTab === "list" && mapFilters.priceCurrency === "RWF" && hasListPriceRange;
  const priceResultCount = priceUsesParcelMapEstimate
    ? filterResultCount
    : hasListPriceRange || activePriceTab === "monthly"
      ? marketInventory?.matching ?? null
      : marketInventory?.total ?? null;
  const priceResultsLoading = priceUsesParcelMapEstimate ? !parcelDataReady : marketInventoryLoading;
  const parcelMapFilters = useMemo<ParcelMapFilters>(
    () => ({ ...mapFilters, priceMode: activePriceTab }),
    [mapFilters, activePriceTab]
  );
  const measurementResultCount = mapFilters.measurementBasis === "plot"
    ? filterResultCount
    : marketInventory?.matching ?? null;
  const measurementResultsLoading = mapFilters.measurementBasis === "plot"
    ? !parcelDataReady
    : marketInventoryLoading;
  const marketMapListings = useMemo<MarketListingMapPoint[]>(() =>
    (marketInventory?.rows ?? []).flatMap((row) => {
      const latitude = Number(row.latitude);
      const longitude = Number(row.longitude);
      const askingAmount = Number(row.filter_amount || row.asking_amount);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
          latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
          !Number.isFinite(askingAmount) || askingAmount <= 0) return [];
      return [{
        id: row.id,
        coordinates: [longitude, latitude] as [number, number],
        priceLabel: formatFilterAmount(askingAmount, row.currency === "USD" ? "USD" : "RWF"),
        propertyType: row.property_type,
        projectName: row.project_name,
        buildingName: row.building_name,
        unitLabel: row.unit_label,
        bedrooms: typeof row.bedrooms === "number" ? row.bedrooms : null,
        bathrooms: row.bathrooms === null ? null : Number(row.bathrooms)
      }];
    }), [marketInventory?.rows]);
  const activePriceLimit = marketInventory?.maximum && marketInventory.maximum > 0
    ? marketInventory.maximum
    : null;
  const enteredPriceCeiling = Math.max(
    Number(activePriceRange.min) || 0,
    Number(activePriceRange.max) || 0
  );
  // A missing listing feed must not disable the control. This is an explicit
  // working scale only; it is never presented as a verified inventory maximum.
  const fallbackPriceScale = activePriceTab === "monthly"
    ? mapFilters.priceCurrency === "RWF" ? 20_000_000 : 20_000
    : mapFilters.priceCurrency === "RWF" ? 500_000_000 : 1_000_000;
  const sliderLimit = Math.max(activePriceLimit ?? fallbackPriceScale, enteredPriceCeiling * 1.1);
  const activePriceStep = Math.max(1, Math.ceil(sliderLimit / 200));
  const filterResultNote = (() => {
    if (mapFilters.zoningCodes.length && parcelFilterResults?.zoningStatus === "loading") {
      return "Loading the official zoning polygons for the current map area.";
    }
    if (mapFilters.zoningCodes.length && parcelFilterResults?.zoningStatus === "unavailable") {
      return "The zoning source is temporarily unavailable. Cadastral boundaries remain visible.";
    }
    if (mapFilters.zoningCodes.length) {
      return "Parcel outlines remain on the map. Matching parcels are highlighted; unmatched parcels stay visible.";
    }
    if (mapFilters.measurementBasis === "interior" && (mapFilters.measurementMin || mapFilters.measurementMax)) {
      return "Interior area is matched against source-listed building and unit records, not cadastral parcel size.";
    }
    if (mapFilters.measurementBasis === "plot" && (mapFilters.measurementMin || mapFilters.measurementMax)) {
      return "Plot area uses cadastral parcel area where supplied; geometry-derived areas are labelled estimates.";
    }
    return "Listing counts and prices use current, source-authorized asking-price records in the visible map area.";
  })();
  const listPriceSummary = filterPriceRangeSummary(mapFilters.priceMin, mapFilters.priceMax, mapFilters.priceCurrency);
  const monthlyPaymentSummary = filterPriceRangeSummary(mapFilters.monthlyPaymentMin, mapFilters.monthlyPaymentMax, mapFilters.priceCurrency);
  const allZoningGroups = [...ZONING_FILTER_GROUPS, ...OTHER_ZONING_FILTER_GROUPS];
  const selectedZoneCodes = allZoningGroups.flatMap((group) => group.codes)
    .filter((code) => mapFilters.zoningCodes.includes(code));
  const zoningSummary = selectedZoneCodes.length === 0
    ? "Zoning"
    : selectedZoneCodes.length <= 2
      ? "Zoning · " + selectedZoneCodes.join(", ")
      : "Zoning · " + selectedZoneCodes[0] + " +" + (selectedZoneCodes.length - 1);
  const filterZoningGroups = (groups: ReadonlyArray<{ label: string; codes: readonly string[] }>) =>
    groups.map((group) => ({
      ...group,
      codes: group.codes.filter((code) => code.toLowerCase().includes(zoningSearch.trim().toLowerCase()))
    })).filter((group) => group.codes.length > 0);
  const visibleZoningGroups = filterZoningGroups(ZONING_FILTER_GROUPS);
  const visibleOtherZoningGroups = filterZoningGroups(OTHER_ZONING_FILTER_GROUPS);
  const hasZoningSearch = zoningSearch.trim().length > 0;
  const activeFilterCount = [
    mapFilters.listingType !== "all",
    Boolean(mapFilters.priceMin || mapFilters.priceMax || mapFilters.monthlyPaymentMin || mapFilters.monthlyPaymentMax || mapFilters.priceCurrency !== "RWF"),
    mapFilters.propertyTypes.length > 0,
    mapFilters.zoningCodes.length > 0,
    Boolean(mapFilters.measurementMin || mapFilters.measurementMax || mapFilters.measurementBasis !== "plot"),
    Boolean(mapFilters.bedroomsMin || mapFilters.bathroomsMin || mapFilters.bedroomsExact || mapFilters.bathroomsExact)
  ].filter(Boolean).length;
  const priceSummary = (() => {
    const listSelected = Boolean(mapFilters.priceMin || mapFilters.priceMax);
    const monthlySelected = Boolean(mapFilters.monthlyPaymentMin || mapFilters.monthlyPaymentMax);
    if (listSelected && monthlySelected) return "Price · 2 ranges";
    if (listSelected) return "List " + listPriceSummary;
    if (monthlySelected) return "Monthly " + monthlyPaymentSummary;
    return mapFilters.priceCurrency === "USD" ? "Price · USD" : "Price";
  })();
  const measurementSummary = mapFilters.measurementMin || mapFilters.measurementMax
    ? (mapFilters.measurementBasis === "plot" ? "Plot " : "Interior ") + formatGroupedInput(mapFilters.measurementMin || "0") + "–" + (mapFilters.measurementMax ? formatGroupedInput(mapFilters.measurementMax) : "∞") + " m²"
    : "Measurement";
  const bedsBathsSummary = [
    mapFilters.bedroomsMin ? mapFilters.bedroomsMin + (mapFilters.bedroomsExact ? " bd" : "+ bd") : "",
    mapFilters.bathroomsMin ? mapFilters.bathroomsMin + (mapFilters.bathroomsExact ? " ba" : "+ ba") : ""
  ].filter(Boolean).join(" · ") || "Beds / Baths";
  const resetMapFilters = () => {
    setMapFilters({
      listingType: "all",
      priceCurrency: "RWF",
      priceMin: "",
      priceMax: "",
      monthlyPaymentMin: "",
      monthlyPaymentMax: "",
      propertyTypes: [],
      zoningCodes: [],
      measurementMin: "",
      measurementMax: "",
      measurementPreset: "",
      measurementBasis: "plot",
      bedroomsMin: "",
      bathroomsMin: "",
      bedroomsExact: false,
      bathroomsExact: false
    });
    setActiveFilterMenu(null);
    setZoningSearch("");
    setZoningInfoOpen(false);
    setOtherZoningOpen(false);
  };
  const updatePriceSlider = (basis: "list" | "monthly", bound: "min" | "max", rawValue: string) => {
    const value = Math.max(0, Number(rawValue) || 0);
    setMapFilters((current) => {
      const minKey = basis === "list" ? "priceMin" : "monthlyPaymentMin";
      const maxKey = basis === "list" ? "priceMax" : "monthlyPaymentMax";
      const minimum = current[minKey] ? Number(current[minKey]) : 0;
      const maximum = current[maxKey] ? Number(current[maxKey]) : sliderLimit;
      return bound === "min"
        ? { ...current, [minKey]: String(Math.min(value, maximum)) }
        : { ...current, [maxKey]: String(Math.max(value, minimum)) };
    });
  };
  const [showLayers, setShowLayers] = useState<MapOverlayCategory[]>(["landmarks"]);
  const [showZoning, setShowZoning] = useState(false);
  const [directoryTab, setDirectoryTab] = useState<DirectoryTab>("developers");
  const [directorySearch, setDirectorySearch] = useState("");
  const [debouncedDirectorySearch, setDebouncedDirectorySearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [recentMapSearches, setRecentMapSearches] = useState<string[]>([]);
  const [recentMapSearchesReady, setRecentMapSearchesReady] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchResults, setGlobalSearchResults] = useState<GlobalSearchResult[]>([]);
  const [globalSearchStatus, setGlobalSearchStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [selectedBuyerListing, setSelectedBuyerListing] = useState<{ listing: BuyerListingRecord; link: BuyerVerifiedParcelLink } | null>(null);
  const [landPriceRows, setLandPriceRows] = useState<LandPriceRow[]>([]);
  const [landPriceLoadStatus, setLandPriceLoadStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [cellParcels, setCellParcels] = useState<CellParcelRecord[]>([]);
  const [cellParcelsLookupKey, setCellParcelsLookupKey] = useState<string | null>(null);
  const [cellParcelsStatus, setCellParcelsStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [cellParcelsTotal, setCellParcelsTotal] = useState(0);
  const [cellParcelsPage, setCellParcelsPage] = useState(1);
  const [cellParcelsHasMore, setCellParcelsHasMore] = useState(false);
  const [cellParcelsLoadingMore, setCellParcelsLoadingMore] = useState(false);
  const [cellParcelsMoreError, setCellParcelsMoreError] = useState(false);
  const cellParcelsMoreRequestRef = useRef<AbortController | null>(null);
  const [metricInfoOpen, setMetricInfoOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareSearch, setCompareSearch] = useState("");
  const [comparisonSearchResults, setComparisonSearchResults] = useState<AreaSearchResult[]>([]);
  const [comparisonSearchStatus, setComparisonSearchStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [comparedAreas, setComparedAreas] = useState<ComparisonItem[]>([]);
  const [comparisonFeedback, setComparisonFeedback] = useState("");
  const [nearbyAccessSnapshot, setNearbyAccessSnapshot] = useState<{ key: string; value: Exclude<NearbyAccessState, null> } | null>(null);
  const [compareProjectName, setCompareProjectName] = useState("");
  const [compareProjectUrl, setCompareProjectUrl] = useState("");
  const [selectedTransactionEstimate, setSelectedTransactionEstimate] = useState<TransactionEstimateResponse | null>(null);
  const [selectedTransactionEstimateKey, setSelectedTransactionEstimateKey] = useState<string | null>(null);
  const [selectedTransactionEstimateStatus, setSelectedTransactionEstimateStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [mapInstance, setMapInstance] = useState<MapLibreMapInstance | null>(
    null
  );
  const manualBasemapChoiceRef = useRef<BasemapMode | null>(null);
  const [basemapStatus, setBasemapStatus] =
    useState<BasemapStatus>("loading");
  const [boundaryStatus, setBoundaryStatus] =
    useState<BoundaryStatus>("loading");
  const [selectedArea, setSelectedArea] = useState<SelectedArea | null>(null);
  const [parcelActivityMode, setParcelActivityMode] = useState<"history" | "transactions" | null>(null);
  const [parcelHistoryYear, setParcelHistoryYear] = useState(new Date().getFullYear());
  const [parcelListingHistory, setParcelListingHistory] = useState<{
    events: Array<{
      eventType: string;
      occurredAt: string;
      description: string;
      askingAmount: string;
      currency: string;
      previousAskingAmount: string | null;
      listingStatus: string;
    }>;
    historyBasis: "source_observations" | "no_observations";
    note: string;
  } | null>(null);
  const [parcelListingHistoryStatus, setParcelListingHistoryStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [compactParcelPriceKey, setCompactParcelPriceKey] = useState<string | null>(null);
  const parcelPriceIdentity = selectedArea?.level === "parcel" ? (selectedArea.upi ?? selectedArea.name) : null;
  const isCompactParcelPrice = parcelPriceIdentity !== null && compactParcelPriceKey === parcelPriceIdentity;
  const selectedParcelProject = selectedArea?.level === "parcel" && selectedArea.upi
    ? RWANDA_PROJECT_RECORDS.find((project) =>
        Boolean(project.parcelUpi) &&
        project.parcelUpi?.replace(/\D/g, "") === selectedArea.upi?.replace(/\D/g, "")
      ) ?? null
    : null;
  const selectedProject = selectedProjectId
    ? RWANDA_PROJECT_RECORDS.find((project) => project.id === selectedProjectId) ?? null
    : null;
  const normalizedProjectSearch = debouncedProjectSearch.trim().toLocaleLowerCase("en");
  const projectCandidates = selectedProjectDeveloperId
    ? RWANDA_PROJECT_RECORDS.filter((project) => developerIdentityKey(project.developer) === selectedProjectDeveloperId)
    : RWANDA_PROJECT_RECORDS;
  const filteredProjects = searchRwandaProjects(projectCandidates, normalizedProjectSearch);
  const filteredProjectDevelopers = UNIFIED_DEVELOPER_DIRECTORY.filter((developer) =>
    !normalizedProjectSearch ||
    [developer.name, developer.base, developer.focus].filter(Boolean).join(" ")
      .toLocaleLowerCase("en").includes(normalizedProjectSearch)
  );
  const visibleProjects = filteredProjects.slice(0, projectVisibleCount);
  const visibleProjectDevelopers = filteredProjectDevelopers.slice(0, projectDeveloperVisibleCount);
  const globalSearchMarkerRef = useRef<Marker | null>(null);
  const globalSearchSequenceRef = useRef(0);
  const nearbyAreaLevel = selectedArea?.level ?? null;
  const nearbyAreaLongitude = selectedArea?.center?.[0] ?? null;
  const nearbyAreaLatitude = selectedArea?.center?.[1] ?? null;
  const nearbyAreaDistrict = selectedArea?.district ?? null;
  const nearbyAreaUpi = selectedArea?.upi ?? null;
  const nearbyAreaName = selectedArea?.name ?? null;
  const nearbyAccessKey = nearbyAreaLevel === "parcel" &&
    nearbyAreaLongitude !== null &&
    nearbyAreaLatitude !== null
      ? [nearbyAreaUpi ?? nearbyAreaName ?? "", nearbyAreaLongitude, nearbyAreaLatitude, nearbyAreaDistrict ?? ""].join("|")
      : null;
  const nearbyAccess: NearbyAccessState = nearbyAccessKey === null
    ? null
    : nearbyAccessSnapshot?.key === nearbyAccessKey
      ? nearbyAccessSnapshot.value
      : {
          status: "loading",
          items: [],
          source: "Valhalla · OpenStreetMap road graph",
          note: "Estimated road routes; not live traffic."
        };
  const toolbarRef = useRef<HTMLDivElement>(null);
  const areaPanelRef = useRef<HTMLElement>(null);

  const handleMapReady = useCallback(
    (map: MapLibreMapInstance | null) => {
      if (!map) {
        globalSearchMarkerRef.current?.remove();
        globalSearchMarkerRef.current = null;
      }
      setMapInstance(map);
    },
    []
  );

  const focusProjectOnMap = async (project: RwandaProjectRecord) => {
    posthog.capture("project_profile_opened", { project_id: project.id, selection_method: "directory" });
    setSelectedArea(null);
    setSelectedProjectId(project.id);
    setWorkspaceMode("projects");
    setProjectsOpen(true);
    setProjectDirectoryTab("projects");
    setGlobalSearchOpen(false);
    setMetricsOpen(false);
    setDevelopersOpen(false);
    setSourcesOpen(false);
    setShowOpen(false);
    setMetricInfoOpen(false);

    if (!mapInstance) return;

    // Resolve the most precise existing geography record for this project.
    // Inzovu Mall's UPI is checked first; other projects use their known area.
    const areaQuery = [project.sector, project.district].filter(Boolean).join(" ");
    const query = project.parcelUpi ?? (areaQuery || project.district || project.name);
    try {
      const response = await fetch("/api/geography/areas/search?q=" + encodeURIComponent(query));
      if (!response.ok) throw new Error("Project area search failed.");
      const payload = await response.json() as AreaSearchResponse;
      const normalize = (value: string | null | undefined) => (value ?? "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
      const exactParcel = project.parcelUpi
        ? (payload.areas ?? []).find((area) =>
            area.level === "parcel" &&
            normalize(area.upi) === normalize(project.parcelUpi)
          )
        : undefined;
      const exactSector = project.sector && !/[\/&]|corridor|multiple/i.test(project.sector)
        ? (payload.areas ?? []).find((area) =>
            area.level === "sector" &&
            normalize(area.district) === normalize(project.district) &&
            normalize(area.name) === normalize(project.sector)
          )
        : undefined;
      const districtArea = (payload.areas ?? []).find((area) =>
        area.level === "district" && normalize(area.name) === normalize(project.district)
      );
      const target = exactParcel ?? exactSector ?? districtArea;
      if (target) {
        setSelectedArea(target);
        if (target.bounds) {
          const [west, south, east, north] = target.bounds;
          mapInstance.fitBounds([[west, south], [east, north]], {
            padding: { top: 132, bottom: 100, left: 340, right: 90 },
            maxZoom: target.level === "parcel" ? 19.3 : target.level === "sector" ? 14.8 : 11.7,
            duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650
          });
        } else if (target.center) {
          mapInstance.flyTo({ center: target.center, zoom: target.level === "parcel" ? 19 : 14, duration: 650 });
        }
      } else if (typeof project.latitude === "number" && typeof project.longitude === "number") {
        mapInstance.flyTo({ center: [project.longitude, project.latitude], zoom: 16.8, duration: 650 });
      }
    } catch {
      // MapView's project layer still shows the best available district/sector marker.
    }
  };

  const handleProjectMarkerSelected = useCallback((project: RwandaProjectRecord) => {
    posthog.capture("project_profile_opened", { project_id: project.id, selection_method: "map_marker" });
    setSelectedArea(null);
    setSelectedProjectId(project.id);
    setWorkspaceMode("projects");
    setProjectsOpen(true);
    setProjectDirectoryTab("projects");
  }, []);

  const handleAreaSelected = useCallback(
    (area: SelectedArea | null) => {
      globalSearchMarkerRef.current?.remove();
      globalSearchMarkerRef.current = null;
      setGlobalSearchOpen(false);
      setSelectedProjectId(null);
      setSelectedBuyerListing(null);
      setParcelActivityMode(null);
      setParcelListingHistory(null);
      setParcelListingHistoryStatus("idle");
      if (area) posthog.capture(area.level === "parcel" ? "parcel_profile_opened" : "map_area_selected", { area_level: area.level, selection_method: "map" });
      setSelectedArea(area);
    },
    []
  );
  const handleBasemapStatus = useCallback(
    (status: BasemapStatus) => setBasemapStatus(status),
    []
  );
  const handleBoundaryStatus = useCallback(
    (status: BoundaryStatus) => setBoundaryStatus(status),
    []
  );

  useEffect(() => {
    if (!mapInstance) return;
    const applyVillageBasemapDefault = () => {
      if (manualBasemapChoiceRef.current !== null) return;
      const next: BasemapMode = mapInstance.getZoom() >= 16.2 ? "satellite" : "map";
      setBasemapMode((current) => current === next ? current : next);
    };
    mapInstance.on("zoomend", applyVillageBasemapDefault);
    applyVillageBasemapDefault();
    return () => {
      mapInstance.off("zoomend", applyVillageBasemapDefault);
    };
  }, [mapInstance]);

  const searchGlobalAddress = async (query: string) => {
    const requestId = ++globalSearchSequenceRef.current;
    if (query.trim().length < 4) {
      setGlobalSearchStatus("ready");
      return;
    }
    setGlobalSearchStatus("loading");
    try {
      const response = await fetch(
        "/api/geography/areas/search?addressOnly=1&q=" + encodeURIComponent(query.trim())
      );
      if (!response.ok) throw new Error("Address search failed (" + response.status + ")");
      const payload = await response.json() as AreaSearchResponse;
      if (requestId !== globalSearchSequenceRef.current) return;
      const addresses = payload.addresses ?? [];
      setGlobalSearchResults((current) => [
        ...current.filter((item) => !("kind" in item && item.kind === "address")),
        ...addresses
      ]);
      setGlobalSearchStatus("ready");
    } catch {
      setGlobalSearchStatus("error");
    }
  };

  const selectGlobalSearchResult = async (result: GlobalSearchResult) => {
    const isAddressResult = "kind" in result && result.kind === "address";
    const resultLevel = isAddressResult ? null : (result as AreaSearchResult).level;
    posthog.capture("map_search_result_selected", { result_type: isAddressResult ? "address" : resultLevel === "parcel" ? "parcel" : "administrative_area", ...(resultLevel ? { area_level: resultLevel } : {}) });
    if (resultLevel === "parcel") posthog.capture("parcel_profile_opened", { selection_method: "global_search" });
    const recentLabel = isAddressResult ? result.name : (result as AreaSearchResult).upi ?? result.name;
    setRecentMapSearches((current) => [recentLabel, ...current.filter((item) => item.toLocaleLowerCase("en") !== recentLabel.toLocaleLowerCase("en"))].slice(0, 6));
    setSelectedBuyerListing(null);
    setWorkspaceMode("areas");
    setGlobalSearchOpen(false);
    setGlobalSearch("");
    setGlobalSearchResults([]);
    setGlobalSearchStatus("idle");
    setSourcesOpen(false);
    setShowOpen(false);
    setMetricInfoOpen(false);
    setMetricsOpen(false);
    setDevelopersOpen(false);
    setProjectsOpen(false);

    if ("kind" in result && result.kind === "address") {
      setSelectedArea(null);
      if (mapInstance) {
        globalSearchMarkerRef.current?.remove();
        globalSearchMarkerRef.current = new Marker({ color: "#00CFE8", scale: 1.05 })
          .setLngLat([result.longitude, result.latitude])
          .addTo(mapInstance);
        mapInstance.flyTo({
          center: [result.longitude, result.latitude],
          zoom: 17.2,
          duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650
        });
      }
      return;
    }

    let area = result as AreaSearchResult;
    globalSearchMarkerRef.current?.remove();
    globalSearchMarkerRef.current = null;

    // Autocomplete deliberately returns attributes only. Resolve geometry for
    // this one selected feature so typing a name never downloads dozens of full
    // polygons, while selecting the result still takes the user to its exact area.
    if (
      area.level !== "parcel" &&
      !area.bounds &&
      area.mapSourceId &&
      area.sourceObjectId
    ) {
      const params = new URLSearchParams({
        resolveGeometry: "1",
        source: area.mapSourceId,
        level: area.level,
        name: area.name,
        district: area.district
      });
      if (area.sector) params.set("sector", area.sector);
      if (area.cell) params.set("cell", area.cell);
      if (area.village) params.set("village", area.village);
      if (area.districtId) params.set("districtId", area.districtId);
      if (area.sectorId) params.set("sectorId", area.sectorId);
      if (area.cellId) params.set("cellId", area.cellId);
      if (area.villageId) params.set("villageId", area.villageId);
      try {
        const response = await fetch("/api/geography/areas/search?" + params.toString());
        if (!response.ok) throw new Error("Selected boundary could not be loaded.");
        const geometry = await response.json() as {
          bounds?: [number, number, number, number] | null;
          center?: [number, number] | null;
        };
        area = {
          ...area,
          bounds: geometry.bounds ?? null,
          center: geometry.center ?? null
        };
      } catch {
        // Keep the selected record visible in its details panel, but do not
        // invent a location if the map's own source cannot return its geometry.
        area = { ...area, bounds: null, center: null };
      }
    }

    setSelectedArea(area);
    if (!mapInstance) return;

    const mobile = window.matchMedia("(max-width: 720px)").matches;
    const padding = mobile
      ? { top: 168, bottom: 138, left: 20, right: 20 }
      : { top: 126, bottom: 78, left: 340, right: 78 };
    const maxZoom: Record<SelectedArea["level"], number> = {
      district: 11.7,
      sector: 14.8,
      cell: 16,
      village: 16.8,
      parcel: 19.3
    };

    if (area.bounds) {
      const [west, south, east, north] = area.bounds;
      mapInstance.fitBounds([[west, south], [east, north]], {
        padding,
        maxZoom: maxZoom[area.level],
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650
      });
    } else if (area.center) {
      mapInstance.flyTo({
        center: area.center,
        zoom: maxZoom[area.level],
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650
      });
    }
  };

  const openBuyerListingParcel = async (
    upi: string,
    listing: BuyerListingRecord,
    link: BuyerVerifiedParcelLink
  ): Promise<boolean> => {
    try {
      const response = await fetch(
        "/api/geography/areas/search?q=" + encodeURIComponent(upi),
        { cache: "no-store" }
      );
      if (!response.ok) return false;
      const payload = await response.json() as AreaSearchResponse;
      const exactMatches = (payload.areas ?? []).filter((area) =>
        area.level === "parcel" &&
        area.upi?.trim().toLocaleUpperCase("en") === upi.trim().toLocaleUpperCase("en")
      );

      // The listing relationship proves the UPI association, not that a
      // cadastral polygon is currently available in the map's pilot sources.
      // Open only one exact UPI result; never fall back to address or proximity.
      if (exactMatches.length !== 1) return false;

      await selectGlobalSearchResult(exactMatches[0]);
      setSelectedBuyerListing({ listing, link });
      return true;
    } catch {
      return false;
    }
  };

  const fetchTransactionEstimate = async (area: SelectedArea, signal?: AbortSignal): Promise<TransactionEstimateResponse | null> => {
    if (area.level === "parcel") return null;
    const params = new URLSearchParams({ district: area.district, level: area.level });
    if (area.sector) params.set("sector", area.sector);
    if (area.cell) params.set("cell", area.cell);
    if (area.village) params.set("village", area.village);
    try {
      const response = await fetch("/api/geography/transaction-estimate?" + params.toString(), { signal });
      if (!response.ok) throw new Error("Transaction estimate request failed (" + response.status + ")");
      return await response.json() as TransactionEstimateResponse;
    } catch {
      if (signal?.aborted) return null;
      return { estimate: null, status: "unavailable", method: "No usable estimate was returned." };
    }
  };

  const addAreaToComparison = (areaToAdd: SelectedArea) => {
    const item: ComparisonItem = {
      ...areaToAdd, comparisonKind: "area", transactionEstimate: null,
      comparisonZoningStatus: areaToAdd.level === "parcel" ? "loading" : undefined
    };
    const itemKey = comparisonItemKey(item);
    const exists = comparedAreas.some((area) => comparisonItemKey(area) === itemKey);
    if (exists) {
      setComparisonFeedback(areaToAdd.name + " is already on your comparison list.");
      setSourcesOpen(false); setMetricInfoOpen(false); setCompareOpen(true); return;
    }
    setComparedAreas((areas) => [...areas, item]);
    setComparisonFeedback(areaToAdd.name + " added to comparison.");
    setSourcesOpen(false); setMetricInfoOpen(false); setCompareOpen(true);
    if (areaToAdd.level !== "parcel") {
      void fetchTransactionEstimate(areaToAdd).then((estimate) => {
        if (!estimate) return;
        setComparedAreas((areas) => areas.map((area) =>
          comparisonItemKey(area) === itemKey ? { ...area, transactionEstimate: estimate } : area
        ));
      });
    } else if (areaToAdd.upi) {
      const params = new URLSearchParams({ district: areaToAdd.district, upi: areaToAdd.upi });
      void fetch("/api/geography/parcel-zoning?" + params.toString())
        .then(async (response) => {
          const payload = await response.json() as ComparisonZoningResponse;
          if (!response.ok) throw new Error(payload.error ?? "Parcel zoning is unavailable.");
          setComparedAreas((areas) => areas.map((area) => comparisonItemKey(area) === itemKey
            ? { ...area, comparisonZoningStatus: payload.status === "found" ? "found" : "not-covered", comparisonZoning: payload.zones ?? [] }
            : area));
        })
        .catch(() => setComparedAreas((areas) => areas.map((area) => comparisonItemKey(area) === itemKey
          ? { ...area, comparisonZoningStatus: "error", comparisonZoning: [] } : area)));
    } else {
      setComparedAreas((areas) => areas.map((area) => comparisonItemKey(area) === itemKey
        ? { ...area, comparisonZoningStatus: "error", comparisonZoning: [] } : area));
    }
  };

  const addManualProjectToComparison = () => {
    const name = compareProjectName.trim();
    if (!name) {
      setComparisonFeedback("Enter a project name first.");
      return;
    }

    let sourceUrl: string | null = null;
    if (compareProjectUrl.trim()) {
      try {
        const parsed = new URL(compareProjectUrl.trim());
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("unsupported protocol");
        sourceUrl = parsed.toString();
      } catch {
        setComparisonFeedback("Use a valid project page URL beginning with http:// or https://, or leave it blank.");
        return;
      }
    }

    const item: ComparisonItem = {
      level: "district",
      name,
      province: null,
      district: "Project",
      districtId: null,
      sector: null,
      sectorId: null,
      cell: null,
      cellId: null,
      village: null,
      villageId: null,
      averageLandPricePerM2: null,
      sourceLabel: "Project added by the user. Project-specific metrics require a connected, verified project dataset.",
      comparisonKind: "project",
      projectSourceUrl: sourceUrl,
      transactionEstimate: null
    };
    const itemKey = comparisonItemKey(item);
    const existing = comparedAreas.some((area) => comparisonItemKey(area) === itemKey);

    if (existing) {
      if (sourceUrl) {
        setComparedAreas((areas) => areas.map((area) =>
          comparisonItemKey(area) === itemKey ? { ...area, projectSourceUrl: sourceUrl } : area
        ));
        setComparisonFeedback("Updated the source page for " + name + ".");
      } else {
        setComparisonFeedback(name + " is already on your comparison list.");
      }
    } else {
      setComparedAreas((areas) => [...areas, item]);
      setComparisonFeedback(sourceUrl
        ? name + " added. The project-specific source link is saved for reference; project metrics still need a verified data source."
        : name + " added. You can add a project-specific source page later; project metrics are not yet connected.");
    }

    setCompareProjectName("");
    setCompareProjectUrl("");
    setSourcesOpen(false);
    setMetricInfoOpen(false);
    setCompareOpen(true);
  };

  const addSelectedAreaToComparison = () => {
    if (!selectedArea) return;
    addAreaToComparison(selectedArea);
  };

  const removeComparedArea = (areaToRemove: ComparisonItem) => {
    const removeKey = comparisonItemKey(areaToRemove);
    setComparedAreas((areas) => areas.filter((area) => comparisonItemKey(area) !== removeKey));
    setComparisonFeedback("");
  };

  const visibleMarketMetrics = propertyScope === "land"
    ? MARKET_METRICS.filter((metric) => metric.id !== "marketSupply" && metric.id !== "upcomingSupply")
    : MARKET_METRICS;
  const effectiveSelectedMetric = visibleMarketMetrics.some((metric) => metric.id === selectedMetric)
    ? selectedMetric
    : visibleMarketMetrics[0].id;
  const activeMetric =
    visibleMarketMetrics.find((metric) => metric.id === effectiveSelectedMetric) ??
    visibleMarketMetrics[0];
  const selectedLandPrice = selectedArea
    ? lookupLandPriceForArea(landPriceRows, selectedArea)
    : null;
  const activeCellParcelKey = selectedArea?.level === "cell" && selectedArea.sector
    ? [selectedArea.district, selectedArea.sector, selectedArea.name].join("|")
    : null;
  const activeCellParcelsStatus = activeCellParcelKey && cellParcelsLookupKey === activeCellParcelKey
    ? cellParcelsStatus
    : activeCellParcelKey
      ? "loading"
      : "idle";
  const landPriceDiagnostics = getLandPriceDiagnostics(landPriceRows);
  const normalizedComparisonSearch = compareSearch.trim().toLocaleLowerCase();
  const visibleComparisonSearchResults = comparisonSearchResults;
  const normalizedDirectorySearch = debouncedDirectorySearch.trim().toLocaleLowerCase();
  const visibleDeveloperCandidates = UNIFIED_DEVELOPER_DIRECTORY.filter((developer) =>
    [developer.name, developer.focus, developer.base].filter(Boolean).join(" ")
      .toLocaleLowerCase("en").includes(normalizedDirectorySearch)
  );
  const visibleAgencies = [
    { id: "taiseel-resident", name: "Taiseel Resident" },
    ...RWANDA_REAL_ESTATE_AGENCIES
  ].filter((candidate) => candidate.name.toLocaleLowerCase().includes(normalizedDirectorySearch));
  const visibleAgents = [
    { id: "carissa-taiseel", name: "Carissa Taiseel" },
    ...RWANDA_PUBLIC_AGENT_CANDIDATES
  ].filter((candidate) => candidate.name.toLocaleLowerCase().includes(normalizedDirectorySearch));
  const activeTransactionEstimateKey = selectedArea ? transactionEstimateKeyForArea(selectedArea) : null;
  const transactionEstimateForSelected = activeTransactionEstimateKey === selectedTransactionEstimateKey
    ? selectedTransactionEstimate
    : null;
  const comparisonUnitPrices = comparedAreas.map((area) => ({
    area,
    estimate: area.comparisonKind === "project"
      ? { pricePerM2: null, kind: "unavailable" as const, explanation: "Project price data is not connected." }
      : getUnitPriceEstimate(landPriceRows, area)
  }));
  const comparisonPrices = comparisonUnitPrices
    .filter(({ estimate }) => estimate.pricePerM2 !== null)
    .map(({ estimate }) => estimate.pricePerM2 as number);
  const lowestComparisonPrice = comparisonPrices.length > 1 ? Math.min(...comparisonPrices) : null;
  const comparisonParcelAskingPrices = comparedAreas.map((area) => {
    if (area.comparisonKind === "project" || area.level !== "parcel") {
      return { key: comparisonItemKey(area), area, askingPrice: null as number | null };
    }
    const suppliedPrice = isParcelPriceType(area.parcelPriceType) &&
      typeof area.parcelPriceValue === "number" &&
      Number.isFinite(area.parcelPriceValue) &&
      area.parcelPriceValue > 0 &&
      Boolean(area.parcelPriceSource?.trim());
    // An area average is context, not proof of this parcel price.
    const askingPrice = suppliedPrice ? area.parcelPriceValue! : null;
    return { key: comparisonItemKey(area), area, askingPrice };
  });
  const comparableAskingPrices = comparisonParcelAskingPrices
    .map((item) => item.askingPrice)
    .filter((price): price is number => price !== null && Number.isFinite(price) && price > 0);
  const lowestComparisonAskingPrice = comparableAskingPrices.length > 1
    ? Math.min(...comparableAskingPrices)
    : null;
  const comparisonParcelAreas = comparedAreas
    .filter((area) => area.comparisonKind !== "project" && area.level === "parcel" &&
      typeof area.parcelSizeM2 === "number" && Number.isFinite(area.parcelSizeM2) && area.parcelSizeM2 > 0)
    .map((area) => area.parcelSizeM2 as number);
  const largestComparisonParcelArea = comparisonParcelAreas.length > 1 ? Math.max(...comparisonParcelAreas) : null;
  const linkedBuyerListing = selectedBuyerListing &&
    selectedArea?.level === "parcel" &&
    selectedArea.upi &&
    selectedBuyerListing.link.upi.trim().toLocaleUpperCase("en") === selectedArea.upi.trim().toLocaleUpperCase("en")
      ? selectedBuyerListing.listing
      : null;
  const linkedBuyerListingParcelLink = linkedBuyerListing && selectedBuyerListing
    ? selectedBuyerListing.link
    : null;
  // For a parcel, show only a price that comes from a named source record.
  // Cell/district benchmarks remain context and are never multiplied into a parcel valuation.
  const parcelUnitPriceEstimate = selectedArea?.level === "parcel"
    ? getUnitPriceEstimate(landPriceRows, selectedArea, true)
    : null;
  const estimatedParcelValue = selectedArea?.level === "parcel" &&
    parcelUnitPriceEstimate?.pricePerM2 !== null &&
    parcelUnitPriceEstimate?.pricePerM2 !== undefined &&
    typeof selectedArea.parcelSizeM2 === "number" &&
    selectedArea.parcelSizeM2 > 0
      ? Math.round((parcelUnitPriceEstimate.pricePerM2 * selectedArea.parcelSizeM2) / 10_000) * 10_000
      : null;
  const hasSourcedParcelPrice = selectedArea?.level === "parcel" &&
    isParcelPriceType(selectedArea.parcelPriceType) &&
    typeof selectedArea.parcelPriceValue === "number" &&
    Number.isFinite(selectedArea.parcelPriceValue) &&
    selectedArea.parcelPriceValue > 0 &&
    typeof selectedArea.parcelPriceSource === "string" &&
    selectedArea.parcelPriceSource.trim().length > 0;
  const displayedParcelValue = hasSourcedParcelPrice ? selectedArea?.parcelPriceValue ?? null : null;
  const displayedParcelPriceType = hasSourcedParcelPrice && isParcelPriceType(selectedArea?.parcelPriceType)
    ? selectedArea.parcelPriceType
    : null;
  const displayedParcelPriceTypeLabel = displayedParcelPriceType
    ? parcelPriceTypeLabel(displayedParcelPriceType)
    : "Parcel-specific price evidence";
  const parcelPriceDisplayLabel = hasSourcedParcelPrice
    ? displayedParcelPriceTypeLabel
    : linkedBuyerListing
      ? "Source listing linked"
      : "Parcel-specific price evidence";

  useEffect(() => {
    if (
      nearbyAccessKey === null ||
      nearbyAreaLongitude === null ||
      nearbyAreaLatitude === null ||
      nearbyAreaDistrict === null
    ) {
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({
      lat: String(nearbyAreaLatitude),
      lon: String(nearbyAreaLongitude),
      district: nearbyAreaDistrict
    });
    fetch("/api/geography/nearby-access?" + params.toString(), { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as NearbyAccessResponse;
        if (!response.ok) throw new Error(payload.message ?? "Road access estimates are unavailable.");
        if (!controller.signal.aborted) {
          setNearbyAccessSnapshot({ key: nearbyAccessKey, value: payload });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setNearbyAccessSnapshot({
            key: nearbyAccessKey,
            value: {
              status: "error",
              items: [],
              source: "Valhalla · OpenStreetMap road graph",
              note: "Road-route estimates are not available for this parcel right now."
            }
          });
        }
      });
    return () => controller.abort();
  }, [nearbyAccessKey, nearbyAreaLongitude, nearbyAreaLatitude, nearbyAreaDistrict]);

  useEffect(() => {
    let active = true;
    const loadLandPriceTransactionPrices = async () => {
      try {
        const response = await fetch("/land-price-transaction.tsv");
        if (!response.ok) throw new Error("Land transaction-price snapshot could not be loaded.");
        const text = await response.text();
        if (!active) return;
        setLandPriceRows(parseLandPriceTransactionPrices(text));
        setLandPriceLoadStatus("loaded");
      } catch {
        if (active) setLandPriceLoadStatus("error");
      }
    };
    void loadLandPriceTransactionPrices();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("rli.recent-map-searches");
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) setRecentMapSearches(parsed.filter((item): item is string => typeof item === "string").slice(0, 6));
      }
    } catch {
      // Recent searches are optional; map search remains usable without storage.
    }
    setRecentMapSearchesReady(true);
  }, []);

  useEffect(() => {
    if (!recentMapSearchesReady) return;
    try {
      window.localStorage.setItem("rli.recent-map-searches", JSON.stringify(recentMapSearches.slice(0, 6)));
    } catch {
      // Storage can be disabled or full; do not block map search.
    }
  }, [recentMapSearches, recentMapSearchesReady]);

  useEffect(() => {
    const requestId = ++globalSearchSequenceRef.current;
    const query = globalSearch.trim();
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGlobalSearchStatus("loading");
      try {
        const url = "/api/geography/areas/search?q=" + encodeURIComponent(query);
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("Place search failed (" + response.status + ")");
        const payload = await response.json() as AreaSearchResponse;
        if (controller.signal.aborted || requestId !== globalSearchSequenceRef.current) return;
        const results: GlobalSearchResult[] = [...(payload.areas ?? [])];
        setGlobalSearchResults(results);
        setGlobalSearchStatus("ready");
      } catch {
        if (controller.signal.aborted || requestId !== globalSearchSequenceRef.current) return;
        setGlobalSearchResults([]);
        setGlobalSearchStatus("error");
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [globalSearch]);

  useEffect(() => {
    const query = compareSearch.trim();
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setComparisonSearchStatus("loading");
      try {
        const response = await fetch(
          "/api/geography/areas/search?q=" + encodeURIComponent(query),
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("Area search failed (" + response.status + ")");
        const payload = await response.json() as AreaSearchResponse;
        if (controller.signal.aborted) return;
        setComparisonSearchResults(payload.areas ?? []);
        setComparisonSearchStatus("ready");
      } catch {
        if (controller.signal.aborted) return;
        setComparisonSearchResults([]);
        setComparisonSearchStatus("error");
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [compareSearch]);

  useEffect(() => {
    if (!selectedArea || selectedArea.level === "parcel") return;

    const area = selectedArea;
    const areaKey = transactionEstimateKeyForArea(area);
    const controller = new AbortController();

    const params = new URLSearchParams({ district: area.district, level: area.level });
    if (area.sector) params.set("sector", area.sector);
    if (area.cell) params.set("cell", area.cell);
    if (area.village) params.set("village", area.village);

    const loadEstimate = async () => {
      try {
        const response = await fetch("/api/geography/transaction-estimate?" + params.toString(), {
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Transaction estimate request failed (" + response.status + ")");
        const payload = await response.json() as TransactionEstimateResponse;
        if (controller.signal.aborted) return;
        setSelectedTransactionEstimate(payload);
        setSelectedTransactionEstimateKey(areaKey);
        setSelectedTransactionEstimateStatus("ready");
      } catch {
        if (controller.signal.aborted) return;
        setSelectedTransactionEstimate(null);
        setSelectedTransactionEstimateKey(areaKey);
        setSelectedTransactionEstimateStatus("error");
      }
    };
    void loadEstimate();
    return () => controller.abort();
  }, [selectedArea]);

  useEffect(() => {
    if (selectedArea?.level !== "parcel") return;

    const district = selectedArea.district;
    const upi = selectedArea.upi?.trim() ?? "";
    const matchesSelectedParcel = (current: SelectedArea | null): current is SelectedArea =>
      current !== null &&
      current.level === "parcel" &&
      current.district === district &&
      (current.upi?.trim() ?? "") === upi;

    // Render the initial checking/missing-UPI state from the current parcel.
    // Avoid a synchronous state update in this effect; only async results mutate state.
    if (!upi) return;

    const controller = new AbortController();

    const loadParcelZoning = async () => {
      try {
        const params = new URLSearchParams({ district, upi });
        const response = await fetch("/api/geography/parcel-zoning?" + params.toString(), {
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Parcel zoning lookup failed (" + response.status + ")");
        const payload = await response.json() as {
          status: "found" | "not-covered";
          zones: NonNullable<SelectedArea["zoning"]>;
          source: string | null;
        };
        if (controller.signal.aborted) return;
        setSelectedArea((current) => matchesSelectedParcel(current)
          ? {
              ...current,
              zoning: payload.zones ?? [],
              zoningStatus: payload.status,
              zoningSource: payload.source ?? null
            }
          : current);
      } catch {
        if (controller.signal.aborted) return;
        setSelectedArea((current) => matchesSelectedParcel(current)
          ? { ...current, zoning: [], zoningStatus: "error", zoningSource: null }
          : current);
      }
    };

    void loadParcelZoning();
    return () => controller.abort();
  }, [selectedArea?.level, selectedArea?.district, selectedArea?.upi]);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedProjectSearch(projectSearch), 180);
    return () => window.clearTimeout(handle);
  }, [projectSearch]);

  useEffect(() => {
    const query = debouncedProjectSearch.trim();
    if (!projectsOpen || query.length < 2) return;
    posthog.capture("project_search_used", {
      directory_tab: projectDirectoryTab,
      query_length: Math.min(query.length, 100),
      result_count: projectDirectoryTab === "projects" ? filteredProjects.length : filteredProjectDevelopers.length
    });
  }, [debouncedProjectSearch, filteredProjectDevelopers.length, filteredProjects.length, projectDirectoryTab, projectsOpen]);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedDirectorySearch(directorySearch), 180);
    return () => window.clearTimeout(handle);
  }, [directorySearch]);

  useEffect(() => {
    const level = selectedArea?.level;
    const district = selectedArea?.district;
    const sector = selectedArea?.sector;
    const cell = selectedArea?.level === "cell" ? selectedArea.name : null;
    if (level !== "cell" || !district || !sector || !cell) return;

    const controller = new AbortController();
    const lookupKey = [district, sector, cell].join("|");
    cellParcelsMoreRequestRef.current?.abort();
    cellParcelsMoreRequestRef.current = null;
    const loadCellParcels = async () => {
      try {
        const params = new URLSearchParams({ district, sector, cell, page: "1", pageSize: "100" });
        const response = await fetch("/api/geography/cell-parcels?" + params.toString(), {
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Cell parcel list request failed.");
        const payload = await response.json() as CellParcelResponse;
        if (controller.signal.aborted) return;
        setCellParcels(payload.parcels ?? []);
        setCellParcelsTotal(payload.totalSourceRecords ?? payload.returnedRecords ?? 0);
        setCellParcelsLookupKey(lookupKey);
        setCellParcelsPage(payload.page ?? 1);
        setCellParcelsHasMore(payload.hasMore ?? false);
        setCellParcelsMoreError(false);
        setCellParcelsStatus("loaded");
      } catch {
        if (controller.signal.aborted) return;
        setCellParcelsLookupKey(lookupKey);
        setCellParcelsStatus("error");
      }
    };
    void loadCellParcels();
    return () => {
      controller.abort();
      cellParcelsMoreRequestRef.current?.abort();
      cellParcelsMoreRequestRef.current = null;
    };
  }, [selectedArea?.level, selectedArea?.district, selectedArea?.sector, selectedArea?.name]);

  const loadMoreCellParcels = useCallback(async () => {
    const selectedCell = selectedArea?.level === "cell" ? selectedArea : null;
    if (
      !selectedCell ||
      !selectedCell.district ||
      !selectedCell.sector ||
      !cellParcelsHasMore ||
      cellParcelsLoadingMore
    ) return;

    const nextPage = cellParcelsPage + 1;
    const controller = new AbortController();
    cellParcelsMoreRequestRef.current?.abort();
    cellParcelsMoreRequestRef.current = controller;
    setCellParcelsLoadingMore(true);
    setCellParcelsMoreError(false);

    try {
      const params = new URLSearchParams({
        district: selectedCell.district,
        sector: selectedCell.sector,
        cell: selectedCell.name,
        page: String(nextPage),
        pageSize: "100"
      });
      const response = await fetch("/api/geography/cell-parcels?" + params.toString(), {
        signal: controller.signal
      });
      if (!response.ok) throw new Error("Cell parcel page request failed.");
      const payload = await response.json() as CellParcelResponse;
      if (controller.signal.aborted) return;
      setCellParcels((current) => {
        const records = new Map(current.map((parcel) => [parcel.id, parcel]));
        for (const parcel of payload.parcels ?? []) records.set(parcel.id, parcel);
        return [...records.values()];
      });
      setCellParcelsPage(payload.page ?? nextPage);
      setCellParcelsHasMore(payload.hasMore ?? false);
    } catch {
      if (controller.signal.aborted) return;
      setCellParcelsMoreError(true);
    } finally {
      if (cellParcelsMoreRequestRef.current === controller) {
        cellParcelsMoreRequestRef.current = null;
      }
      setCellParcelsLoadingMore(false);
    }
  }, [
    selectedArea?.level,
    selectedArea?.district,
    selectedArea?.sector,
    selectedArea,
    cellParcelsPage,
    cellParcelsHasMore,
    cellParcelsLoadingMore
  ]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = gsap.context(() => {
      gsap.fromTo(
        [toolbarRef.current],
        { y: -9, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.42,
          stagger: 0.07,
          ease: "power2.out",
          clearProps: "transform"
        }
      );
    });

    return () => context.revert();
  }, []);

  useEffect(() => {
    if (!compareOpen && !metricInfoOpen && !metricsOpen && !developersOpen && !projectsOpen && !sourcesOpen && !showOpen && !filtersOpen && !activeFilterMenu && !selectedArea) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      // Close the topmost interaction first, leaving the selected map area intact.
      if (activeFilterMenu) {
        setActiveFilterMenu(null);
        activeFilterAnchorRef.current?.focus();
        return;
      }
      if (filtersOpen) {
        closeFilterMenus();
        filtersTriggerRef.current?.focus();
        return;
      }
      if (compareOpen) {
        setCompareOpen(false);
        return;
      }
      if (metricInfoOpen || metricsOpen || developersOpen || projectsOpen || sourcesOpen || showOpen) {
        setMetricInfoOpen(false);
        setMetricsOpen(false);
        setDevelopersOpen(false);
        setProjectsOpen(false);
        setSourcesOpen(false);
        setShowOpen(false);
        return;
      }
      if (selectedArea) setSelectedArea(null);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [compareOpen, metricInfoOpen, metricsOpen, developersOpen, projectsOpen, sourcesOpen, showOpen, filtersOpen, activeFilterMenu, selectedArea, closeFilterMenus]);

  useEffect(() => {
    if (!filtersOpen || !activeFilterMenu) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !filterSubnavRef.current?.contains(event.target) &&
        !filterPopoverRef.current?.contains(event.target)
      ) {
        setActiveFilterMenu(null);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [filtersOpen, activeFilterMenu]);

  useEffect(() => {
    if (!selectedArea || !areaPanelRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = gsap.context(() => {
      gsap.fromTo(
        areaPanelRef.current,
        { x: -12, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.28, ease: "power2.out" }
      );
    }, areaPanelRef);

    return () => context.revert();
  }, [selectedArea]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const areaSearch = params.get("areaSearch");
    if (!areaSearch) return;

    const timer = window.setTimeout(() => {
      setWorkspaceMode("areas");
      setSelectedArea(null);
      setGlobalSearch(areaSearch);
      setGlobalSearchOpen(true);
    }, 0);

    params.delete("areaSearch");
    const remainingQuery = params.toString();
    const cleanUrl = window.location.pathname +
      (remainingQuery ? "?" + remainingQuery : "") +
      window.location.hash;
    window.history.replaceState(window.history.state, "", cleanUrl);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="app-shell">
      <header className="topbar">
        <Link aria-label="Rwanda Land Intelligence home" className="brand" href="/">
          <BrandMark />
          <span className="brand-copy">
            <span className="brand-name">Taisir</span>
            <span className="brand-country">RWANDA</span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="primary-navigation">
          <button
            aria-expanded={compareOpen}
            className="compare-control"
            onClick={() => {
              setGlobalSearchOpen(false);
              setGlobalSearchResults([]);
              setGlobalSearchStatus("idle");
              setSourcesOpen(false);
              setMetricInfoOpen(false);
              setCompareOpen((open) => !open);
            }}
            type="button"
          >
            <GitCompareArrows aria-hidden="true" size={18} strokeWidth={1.8} />
            Compare{comparedAreas.length > 0 ? ` · ${comparedAreas.length}` : ""}
          </button>
          <Link className="compare-control" href="/explorer">
            Explorer
          </Link>
          <Link className="compare-control" href="/data-sources">
            Data sources
          </Link>
        </nav>

        <div aria-label="Application modes" className="topbar-actions">
          <button
            aria-pressed={workspaceMode === "areas"}
            className={workspaceMode === "areas" ? "mode-chip mode-chip-active" : "mode-chip"}
            onClick={() => {
              setWorkspaceMode("areas");
              setSelectedArea(null);
            }}
            type="button"
          >
            Areas
          </button>
          <button
            aria-pressed={workspaceMode === "projects"}
            className={workspaceMode === "projects" ? "mode-chip mode-chip-active" : "mode-chip"}
            onClick={() => {
              setWorkspaceMode("projects");
              setSelectedArea(null);
              setSelectedProjectId(null);
              setProjectSearch("");
              setProjectDirectoryTab("projects");
              setProjectsOpen(true);
            }}
            type="button"
          >
            Projects
          </button>
        </div>
      </header>

      <section aria-label="Map workspace" className="map-workspace">
        <MapView
          basemapMode={basemapMode}
          showLandPriceHeatmap={effectiveSelectedMetric === "averageLandPricePerM2"}
          selectedMetric={effectiveSelectedMetric}
          showLayers={showLayers}
          showZoning={showZoning}
          showScope="pilot"
          onMapReady={handleMapReady}
          onStatusChange={handleBasemapStatus}
          onBoundaryStatusChange={handleBoundaryStatus}
          onAreaSelected={handleAreaSelected}
          selectedArea={selectedArea}
          parcelFilters={parcelMapFilters}
          onParcelFilterResults={setParcelFilterResults}
          marketListings={marketMapListings}
          projects={RWANDA_PROJECT_RECORDS}
          showProjects={workspaceMode === "projects" || projectsOpen}
          selectedProjectId={selectedProjectId}
          onProjectSelected={handleProjectMarkerSelected}
        />

        <div className="map-vignette" aria-hidden="true" />


        <div className="basemap-switcher" role="group" aria-label="Basemap view">
          <button
            aria-pressed={basemapMode === "map"}
            className={basemapMode === "map" ? "basemap-button basemap-button-active" : "basemap-button"}
            onClick={() => { manualBasemapChoiceRef.current = "map"; setBasemapMode("map"); }}
            type="button"
          >
            <MapIcon aria-hidden="true" size={16} strokeWidth={1.8} />
            Map
          </button>
          <button
            aria-pressed={basemapMode === "satellite"}
            className={basemapMode === "satellite" ? "basemap-button basemap-button-active" : "basemap-button"}
            onClick={() => { manualBasemapChoiceRef.current = "satellite"; setBasemapMode("satellite"); }}
            type="button"
          >
            <Satellite aria-hidden="true" size={16} strokeWidth={1.8} />
            Satellite
          </button>
          <button aria-pressed={basemapMode === "hybrid"}
            className={basemapMode === "hybrid" ? "basemap-button basemap-button-active" : "basemap-button"}
            onClick={() => { manualBasemapChoiceRef.current = "hybrid"; setBasemapMode("hybrid"); }} type="button">
            <Layers aria-hidden="true" size={16} strokeWidth={1.8} />
            Hybrid
          </button>
        </div>

        <div className="map-status-card" aria-label="Map connection status">
          <span
            aria-label={getBasemapLabel(basemapStatus)}
            title={getBasemapLabel(basemapStatus)}
            className={`status-dot status-dot-${basemapStatus}`}
          />
          {basemapStatus !== "ready" ? (
            <span aria-live="polite">{getBasemapLabel(basemapStatus)}</span>
          ) : null}
          <span className="status-divider" aria-hidden="true" />
          <span
            aria-label={getBoundaryLabel(boundaryStatus)}
            title={getBoundaryLabel(boundaryStatus)}
            className={`status-dot status-dot-${boundaryStatus}`}
          />
          {boundaryStatus !== "ready" ? (
            <span aria-live="polite" className="status-secondary">{getBoundaryLabel(boundaryStatus)}</span>
          ) : null}
        </div>

        <div className={compareOpen ? "map-floating-toolbar map-floating-toolbar-hidden" : "map-floating-toolbar"} ref={toolbarRef}>
          <div aria-label="Investment map actions" className="map-toolbar investment-toolbar">
            <div className="global-area-search">
              {parcelActivityMode && typeof document !== "undefined" ? createPortal((
                <section className="parcel-activity-popover" aria-label={parcelActivityMode === "history" ? "Historical parcel records" : "Parcel transaction and listing history"}>
                  <div className="parcel-activity-header">
                    <div>
                      <span>{parcelActivityMode === "history" ? "PARCEL RECORDS" : "LISTING HISTORY"}</span>
                      <strong>{parcelActivityMode === "history" ? "Historical land view" : "Listing & price history"}</strong>
                    </div>
                    <button type="button" aria-label="Close parcel activity" onClick={() => setParcelActivityMode(null)}><X size={16} /></button>
                  </div>
                  {parcelActivityMode === "history" ? (
                    <>
                      <div className="parcel-history-year">
                        <span>Selected year</span>
                        <strong>{parcelHistoryYear}</strong>
                      </div>
                      <input
                        className="parcel-history-range"
                        type="range"
                        min={2008}
                        max={new Date().getFullYear()}
                        step={1}
                        value={parcelHistoryYear}
                        onChange={(event) => setParcelHistoryYear(Number(event.target.value))}
                        aria-label="Choose historical parcel year"
                      />
                      <div className="parcel-history-range-labels"><span>2008</span><span>{new Date().getFullYear()}</span></div>
                      <div className="parcel-history-unavailable">
                        <strong>No verified land record for {parcelHistoryYear}</strong>
                        <p>The historical parcel boundaries and planning designation for this year are not connected yet. The map is still showing the current record.</p>
                      </div>
                    </>
                  ) : (
                    <>
                      {linkedBuyerListing ? (
                        <>
                          {parcelListingHistoryStatus === "loading" ? (
                            <p className="parcel-activity-message">Loading dated source observations…</p>
                          ) : parcelListingHistoryStatus === "error" ? (
                            <p className="parcel-activity-message">The source listing history could not be loaded.</p>
                          ) : parcelListingHistory?.events.length ? (
                            <ol className="parcel-transaction-timeline">
                              {parcelListingHistory.events.slice(-20).reverse().map((event, index) => {
                                const currentAmount = Number(event.askingAmount);
                                const previousAmount = event.previousAskingAmount === null ? null : Number(event.previousAskingAmount);
                                const priceDirection = event.eventType === "asking_price_changed" && previousAmount !== null && Number.isFinite(previousAmount) && Number.isFinite(currentAmount)
                                  ? currentAmount > previousAmount ? "up" : currentAmount < previousAmount ? "down" : "same"
                                  : "same";
                                const isStatus = event.eventType === "first_observed" || event.eventType === "status_changed" || event.eventType === "relisted_by_source";
                                const eventTitle = event.eventType === "first_observed"
                                  ? "First observed by source"
                                  : event.eventType === "relisted_by_source"
                                    ? "Listing active again at source"
                                    : event.listingStatus === "withdrawn"
                                      ? "No longer active at source"
                                      : event.listingStatus === "expired"
                                        ? "Listing expired at source"
                                        : event.listingStatus === "sold_or_leased"
                                          ? "Marked sold or leased by source"
                                          : event.description;
                                const eventDate = new Intl.DateTimeFormat("en-GB", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                  timeZone: "UTC"
                                }).format(new Date(event.occurredAt));
                                return (
                                  <li className={isStatus ? "parcel-transaction-status-row" : "parcel-transaction-price-row"} key={event.occurredAt + "-" + event.eventType + "-" + index}>
                                    {isStatus ? (
                                      <div className="parcel-transaction-status">
                                        <strong>{eventTitle}</strong>
                                        <time>{eventDate}</time>
                                      </div>
                                    ) : (
                                      <>
                                        <time>{eventDate}</time>
                                        {Number.isFinite(currentAmount) ? (
                                          <span className="parcel-transaction-amount">
                                            {event.currency} {new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(currentAmount)}
                                            {priceDirection !== "same" ? <em aria-label={priceDirection === "up" ? "Increase" : "Decrease"} className={priceDirection === "up" ? "parcel-price-change-up" : "parcel-price-change-down"}>{priceDirection === "up" ? "↑" : "↓"}</em> : null}
                                          </span>
                                        ) : null}
                                      </>
                                    )}
                                  </li>
                                );
                              })}
                            </ol>
                          ) : (
                            <p className="parcel-activity-message">No dated listing history available.</p>
                          )}
                        </>
                      ) : (
                        <p className="parcel-activity-message">No dated listing history available.</p>
                      )}
                    </>
                  )}
                </section>
              ), document.body) : null}
              <div className="global-area-search-field">
                <Search aria-hidden="true" size={17} strokeWidth={1.8} />
                <input
                  aria-label="Search addresses, districts, sectors, cells, villages and parcels"
                  aria-expanded={globalSearchOpen}
                  aria-controls="global-area-search-results"
                  autoComplete="off"
                  className="global-area-search-input"
                  onChange={(event) => {
                    const value = event.target.value;
                    setGlobalSearch(value);
                    setGlobalSearchOpen(true);
                    setGlobalSearchResults([]);
                    setGlobalSearchStatus(value.trim().length < 2 ? "idle" : "loading");
                  }}
                  onFocus={() => setGlobalSearchOpen(true)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setGlobalSearchOpen(false);
                    if (event.key === "Enter") {
                      event.preventDefault();
                      if (globalSearchStatus === "loading") return;
                      const query = globalSearch.trim();
                      const isFullUpi = isFullUpiQuery(query);
                      const administrativeResult = globalSearchResults.find(
                        (result) => !("kind" in result && result.kind === "address")
                      );
                      const looksLikeAddress = !isFullUpi && !administrativeResult && (
                        query.includes(",") ||
                        /\b(?:road|street|avenue|drive|close|lane|boulevard|rd|st|ave)\b/i.test(query) ||
                        /^(?:kn|kg|kk)\s*[- ]?\s*\d+/i.test(query)
                      );
                      const addressResult = globalSearchResults.find(
                        (result) => "kind" in result && result.kind === "address"
                      );
                      if (looksLikeAddress && addressResult) {
                        selectGlobalSearchResult(addressResult);
                      } else if (looksLikeAddress || (globalSearchResults.length === 0 && !isFullUpi)) {
                        void searchGlobalAddress(query);
                      } else if (globalSearchResults.length > 0) {
                        selectGlobalSearchResult(globalSearchResults[0]);
                      }
                    }
                  }}
                  placeholder="Search address, area, UPI…"
                  aria-autocomplete="list"
                  role="combobox"
                  type="search"
                  value={globalSearch}
                />
                {globalSearch.trim() ? (
                  <button
                    aria-label="Clear map search"
                    className="global-area-search-clear"
                    onClick={() => {
                      setGlobalSearch("");
                      setGlobalSearchResults([]);
                      setGlobalSearchStatus("idle");
                      setGlobalSearchOpen(true);
                    }}
                    type="button"
                  >
                    <X aria-hidden="true" size={16} strokeWidth={1.8} />
                  </button>
                ) : null}
              </div>
              {globalSearchOpen ? (
                <div aria-label="Search results" className="global-area-search-results" id="global-area-search-results" role="listbox">
                  {globalSearch.trim().length < 2 ? (
                    recentMapSearches.length ? (
                      <>
                        <div className="global-area-search-recent-heading">
                          <span>Recent searches</span>
                          <button type="button" onClick={() => setRecentMapSearches([])}>Clear</button>
                        </div>
                        {recentMapSearches.map((query) => (
                          <button
                            className="global-area-search-result"
                            key={query}
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => {
                              setGlobalSearch(query);
                              setGlobalSearchOpen(true);
                              setGlobalSearchResults([]);
                              setGlobalSearchStatus("loading");
                            }}
                          >
                            <span className="global-area-search-symbol" aria-hidden="true"><History size={17} /></span>
                            <span className="global-area-search-copy"><strong>{query}</strong><small>Recent search · tap to search again</small></span>
                            <span className="global-area-search-type">Recent</span>
                          </button>
                        ))}
                      </>
                    ) : (
                      <p className="global-area-search-message">Search an address, district, sector, cell, village, parcel number or full UPI.</p>
                    )
                  ) : globalSearchStatus === "loading" && globalSearchResults.length === 0 ? (
                    <p className="global-area-search-message" role="status">Searching Rwanda…</p>
                  ) : globalSearchStatus === "error" && globalSearchResults.length === 0 ? (
                    <p className="global-area-search-message" role="status">Search is temporarily unavailable.</p>
                  ) : globalSearchResults.length > 0 ? (
                    globalSearchResults.map((result) => {
                      const isAddress = "kind" in result && result.kind === "address";
                      const level = isAddress ? null : (result as AreaSearchResult).level;
                      const area = isAddress ? null : result as AreaSearchResult;
                      return (
                        <button
                          aria-label={isAddress ? "Find address " + result.name : "Find " + level + " " + result.name}
                          aria-selected={false}
                          className="global-area-search-result"
                          key={result.id}
                          onClick={() => selectGlobalSearchResult(result)}
                          role="option"
                          type="button"
                        >
                          <span className={isAddress ? "global-area-search-symbol global-area-search-address" : "global-area-search-symbol"} aria-hidden="true">
                            {isAddress ? (
                              <MapPin aria-hidden="true" size={18} strokeWidth={1.8} />
                            ) : level === "parcel" ? (
                              <LandPlot aria-hidden="true" size={18} strokeWidth={1.8} />
                            ) : (
                              <MapPinned aria-hidden="true" size={18} strokeWidth={1.8} />
                            )}
                          </span>
                          <span className="global-area-search-copy">
                            <strong>{result.name}</strong>
                            <small>
                              {isAddress
                                ? (result as AddressSearchResult).district + " District · " + (result as AddressSearchResult).displayName
                                : [
                                    areaLevelLabel((area as AreaSearchResult).level),
                                    (area as AreaSearchResult).district,
                                    (area as AreaSearchResult).sector,
                                    (area as AreaSearchResult).cell,
                                    (area as AreaSearchResult).village,
                                    (area as AreaSearchResult).level === "parcel" && (area as AreaSearchResult).upi
                                      ? "UPI " + (area as AreaSearchResult).upi
                                      : null
                                  ].filter(Boolean).join(" · ")}
                            </small>
                          </span>
                          <span className="global-area-search-type">
                            {isAddress ? "Address" : areaLevelLabel((area as AreaSearchResult).level)}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="global-area-search-message">
                      {globalSearchStatus === "ready"
                        ? (isFullUpiQuery(globalSearch)
                          ? "No matching parcel UPI was found in the connected cadastral sources."
                          : "No matching area. Press Enter to search this as an address.")
                        : "No matching place found. Try a shorter name or paste the full UPI."}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
            <BuyerListingLookup onParcelSelected={openBuyerListingParcel} />
            <button
              aria-expanded={developersOpen}
              className={developersOpen ? "toolbar-action toolbar-action-active" : "toolbar-action"}
              onClick={() => {
                setMetricsOpen(false);
                setProjectsOpen(false);
                setSourcesOpen(false);
                setShowOpen(false);
                closeFilterMenus();
                setMetricInfoOpen(false);
                setDirectoryTab("developers");
                setDevelopersOpen((open) => !open);
              }}
              type="button"
            >
              Developers <span className="toolbar-count">{UNIFIED_DEVELOPER_DIRECTORY.length}</span>
            </button>
            <button
              aria-expanded={projectsOpen}
              className={projectsOpen ? "toolbar-action toolbar-action-active" : "toolbar-action"}
              onClick={() => {
                setWorkspaceMode("projects");
                setSelectedArea(null);
                setMetricsOpen(false);
                setDevelopersOpen(false);
                setSourcesOpen(false);
                setShowOpen(false);
                closeFilterMenus();
                setMetricInfoOpen(false);
                setProjectsOpen((open) => {
                  const next = !open;
                  if (next) setSelectedProjectId(null);
                  return next;
                });
              }}
              type="button"
            >
              Projects
            </button>
            <button
              aria-label="Market metric"
              aria-expanded={metricsOpen}
              className={metricsOpen ? "toolbar-action toolbar-action-active metrics-trigger" : "toolbar-action metrics-trigger"}
              onClick={() => {
                setDevelopersOpen(false);
                setProjectsOpen(false);
                setSourcesOpen(false);
                setShowOpen(false);
                closeFilterMenus();
                setMetricInfoOpen(false);
                setMetricsOpen((open) => !open);
              }}
              type="button"
            >
              Metrics <span className="metrics-trigger-value">{activeMetric.shortLabel}</span><span aria-hidden="true">⌄</span>
            </button>
            <button
              aria-label="Show map overlays"
              aria-expanded={showOpen}
              className={showOpen ? "toolbar-action toolbar-action-active" : "toolbar-action"}
              onClick={() => {
                setMetricsOpen(false);
                setDevelopersOpen(false);
                setProjectsOpen(false);
                setSourcesOpen(false);
                closeFilterMenus();
                setMetricInfoOpen(false);
                setShowOpen((open) => !open);
              }}
              type="button"
            >
              Show <span aria-hidden="true">⌄</span>
            </button>
            <button
              aria-label="Filters"
              ref={filtersTriggerRef}
              aria-controls="map-filter-subnav"
              aria-expanded={filtersOpen}
              title="Filters"
              className={filtersOpen ? "toolbar-action toolbar-filter-icon toolbar-action-active" : "toolbar-action toolbar-filter-icon"}
              onClick={() => {
                setMetricsOpen(false);
                setDevelopersOpen(false);
                setProjectsOpen(false);
                setSourcesOpen(false);
                setShowOpen(false);
                setMetricInfoOpen(false);
                if (filtersOpen) {
                  closeFilterMenus();
                } else {
                  setFiltersOpen(true);
                  setActiveFilterMenu(null);
                }
              }}
              type="button"
            >
              <SlidersHorizontal aria-hidden="true" size={18} strokeWidth={1.9} />
              {activeFilterCount > 0 ? (
                <span className="toolbar-filter-count" aria-hidden="true">{activeFilterCount}</span>
              ) : null}
            </button>
            <button
              aria-label="Sources and map information"
              aria-expanded={sourcesOpen || metricInfoOpen}
              title="Sources and map information"
              className={sourcesOpen || metricInfoOpen ? "toolbar-action toolbar-action-active metric-info-trigger" : "toolbar-action metric-info-trigger"}
              onClick={() => {
                setMetricsOpen(false);
                setDevelopersOpen(false);
                setProjectsOpen(false);
                setShowOpen(false);
                closeFilterMenus();
                if (sourcesOpen || metricInfoOpen) {
                  setSourcesOpen(false);
                  setMetricInfoOpen(false);
                } else {
                  setSourcesOpen(true);
                  setMetricInfoOpen(false);
                }
              }}
              type="button"
            >
              <span aria-hidden="true">i</span>
            </button>
          </div>
          {filtersOpen ? (
            <div aria-label="Map filters" className="map-filter-subnav" id="map-filter-subnav" ref={filterSubnavRef} role="group">
              <div className="map-filter-control">
                <button
                  aria-expanded={activeFilterMenu === "sale"}
                  aria-haspopup="dialog"
                  className={activeFilterMenu === "sale" || mapFilters.listingType !== "all" ? "map-filter-trigger map-filter-trigger-active" : "map-filter-trigger"}
                  onClick={(event) => {
                    activeFilterAnchorRef.current = event.currentTarget;
                    setActiveFilterMenu((current) => current === "sale" ? null : "sale");
                  }}
                  type="button"
                >
                  {mapFilters.listingType === "all" ? "Sale / Rent" : mapFilters.listingType === "sale" ? "For sale" : mapFilters.listingType === "rent" ? "For rent" : "Sold out"} <span aria-hidden="true">⌄</span>
                </button>
                {activeFilterMenu === "sale" ? (
                  <FilterPopoverPortal
                    anchorRef={activeFilterAnchorRef}
                    popoverRef={filterPopoverRef}
                    ariaLabel="Sale, rent or sold-out status"
                    className="map-filter-popover map-filter-popover-sale"
                  >
                    <div className="map-filter-popover-heading">
                      <div><strong>Listing status</strong><small>Choose the property&apos;s market status</small></div>
                      <span className="map-filter-count">{mapFilters.listingType === "all" ? "Any" : mapFilters.listingType === "sold" ? "Sold out" : mapFilters.listingType === "sale" ? "For sale" : "For rent"}</span>
                    </div>
                    <div className="map-filter-choice-stack">
                      {([
                        { value: "all" as const, label: "Any status", detail: "Show every status" },
                        { value: "sale" as const, label: "For sale", detail: "Available to purchase" },
                        { value: "rent" as const, label: "For rent", detail: "Available to rent" },
                        { value: "sold" as const, label: "Sold out", detail: "Historical listing status; verified sold records are not connected" }
                      ]).map((option) => (
                        <button
                          aria-pressed={mapFilters.listingType === option.value}
                          className={mapFilters.listingType === option.value ? "map-filter-choice map-filter-choice-active" : "map-filter-choice"}
                          key={option.value}
                          onClick={() => setMapFilters((current) => ({ ...current, listingType: option.value }))}
                          type="button"
                        >
                          <span className="map-filter-choice-mark" aria-hidden="true" />
                          <span><strong>{option.label}</strong><small>{option.detail}</small></span>
                        </button>
                      ))}
                    </div>
                    <p className="map-filter-note">Status filters become active when verified first-party and source-observed listing records are connected.</p>
                  </FilterPopoverPortal>
                ) : null}
              </div>

              <div className="map-filter-control">
                <button
                  aria-expanded={activeFilterMenu === "price"}
                  aria-haspopup="dialog"
                  className={activeFilterMenu === "price" || mapFilters.priceMin || mapFilters.priceMax || mapFilters.monthlyPaymentMin || mapFilters.monthlyPaymentMax ? "map-filter-trigger map-filter-trigger-active" : "map-filter-trigger"}
                  onClick={(event) => {
                    activeFilterAnchorRef.current = event.currentTarget;
                    setActiveFilterMenu((current) => current === "price" ? null : "price");
                  }}
                  type="button"
                >
                  {priceSummary} <span aria-hidden="true">⌄</span>
                </button>
                {activeFilterMenu === "price" ? (
                  <FilterPopoverPortal
                    anchorRef={activeFilterAnchorRef}
                    popoverRef={filterPopoverRef}
                    ariaLabel="List price and monthly payment"
                    className="map-filter-popover map-filter-popover-price"
                  >
                    <div className="map-filter-popover-heading">
                      <div><strong>Price range</strong><small>Set a budget that works for you</small></div>
                      <select
                        aria-label="Price currency"
                        className="map-filter-currency"
                        onChange={(event) => setMapFilters((current) => ({
                          ...current,
                          priceCurrency: event.target.value as "RWF" | "USD",
                          priceMin: "",
                          priceMax: "",
                          monthlyPaymentMin: "",
                          monthlyPaymentMax: ""
                        }))}
                        value={mapFilters.priceCurrency}
                      >
                        <option value="RWF">RWF · Rwanda francs</option>
                        <option value="USD">USD · US dollars</option>
                      </select>
                    </div>
                                        <div className="map-filter-price-tabs" role="tablist" aria-label="Price range type">
                      <button aria-pressed={activePriceTab === "list"} className={activePriceTab === "list" ? "map-filter-price-tab map-filter-price-tab-active" : "map-filter-price-tab"} onClick={() => setActivePriceTab("list")} type="button">List price</button>
                      <button aria-pressed={activePriceTab === "monthly"} className={activePriceTab === "monthly" ? "map-filter-price-tab map-filter-price-tab-active" : "map-filter-price-tab"} onClick={() => setActivePriceTab("monthly")} type="button">Monthly payment</button>
                    </div>
                    <div className="map-filter-price-content">
                      {activePriceTab === "list" ? (
                        (() => {
                          const minimum = Math.min(sliderLimit, Math.max(0, Number(mapFilters.priceMin) || 0));
                          const maximum = Math.max(minimum, Math.min(sliderLimit, mapFilters.priceMax ? Number(mapFilters.priceMax) : sliderLimit));
                          const rangeInvalid = Boolean(mapFilters.priceMin && mapFilters.priceMax && Number(mapFilters.priceMin) > Number(mapFilters.priceMax));
                          const histogram = marketInventory?.histogram ?? [];
                          const largestBin = Math.max(1, ...histogram.map((bin) => bin.count));
                          const draggedValue = activePriceDrag === "min" ? minimum : maximum;
                          const draggedPosition = Math.max(0, Math.min(100, draggedValue / sliderLimit * 100));
                          return (
                            <section className="map-filter-price-section map-filter-list-price-section">
                              <div className="map-filter-price-section-heading">
                                <div><strong>List price</strong><small>{listPriceSummary}</small></div>
                                <span>{mapFilters.priceCurrency}</span>
                              </div>
                              <div className="map-filter-histogram" aria-label="List-price distribution by number of properties">
                                {histogram.length > 0 ? (
                                  <div className="map-filter-histogram-bars" aria-hidden="true">
                                    {Array.from({ length: 24 }, (_, index) => {
                                      const count = histogram.find((bin) => bin.bucket === index + 1)?.count ?? 0;
                                      return <span className="map-filter-histogram-bar" key={index} style={{ height: Math.max(2, count / largestBin * 100) + "%" }} />;
                                    })}
                                  </div>
                                ) : (
                                  <div className="map-filter-histogram-empty">
                                    <BarChart3 aria-hidden="true" size={20} strokeWidth={1.6} />
                                    <span>{marketInventoryLoading ? "Loading price distribution" : "Price distribution"}</span>
                                    <small>{marketInventory?.message ?? "No current, source-authorized asking-price records are connected for this map area yet."}</small>
                                  </div>
                                )}
                                <div className="map-filter-histogram-axis">
                                  <span>{mapFilters.priceCurrency === "USD" ? "$0" : "RWF 0"}</span>
                                  <span>{formatFilterAmount(sliderLimit, mapFilters.priceCurrency)}</span>
                                </div>
                              </div>
                              <div className="map-filter-price-values">
                                <span><small>Minimum</small><strong>{mapFilters.priceMin ? formatFilterAmount(minimum, mapFilters.priceCurrency) : "No min"}</strong></span>
                                <span><small>Maximum</small><strong>{mapFilters.priceMax ? formatFilterAmount(maximum, mapFilters.priceCurrency) : "No max"}</strong></span>
                              </div>
                              <div className="map-filter-dual-slider" aria-label="List price minimum and maximum">
                                <div className="map-filter-dual-slider-track" aria-hidden="true" />
                                <div className="map-filter-dual-slider-range" aria-hidden="true" style={{
                                  left: (minimum / sliderLimit * 100) + "%",
                                  width: (Math.max(0, maximum - minimum) / sliderLimit * 100) + "%"
                                }} />
                                {activePriceDrag ? (
                                  <output className="map-filter-slider-value" style={{ left: draggedPosition + "%" }}>
                                    {formatFilterAmount(draggedValue, mapFilters.priceCurrency)}
                                  </output>
                                ) : null}
                                <input
                                  aria-label="List price minimum slider"
                                  className={activePriceDrag === "min" ? "map-filter-dual-slider-input map-filter-dual-slider-min map-filter-slider-active" : "map-filter-dual-slider-input map-filter-dual-slider-min"}
                                  max={sliderLimit}
                                  min="0"
                                  onBlur={() => setActivePriceDrag(null)}
                                  onChange={(event) => updatePriceSlider("list", "min", event.target.value)}
                                  onFocus={() => setActivePriceDrag("min")}
                                  onPointerDown={() => setActivePriceDrag("min")}
                                  onPointerUp={() => setActivePriceDrag(null)}
                                  step={activePriceStep}
                                  type="range"
                                  value={minimum}
                                />
                                <input
                                  aria-label="List price maximum slider"
                                  className={activePriceDrag === "max" ? "map-filter-dual-slider-input map-filter-dual-slider-max map-filter-slider-active" : "map-filter-dual-slider-input map-filter-dual-slider-max"}
                                  max={sliderLimit}
                                  min="0"
                                  onBlur={() => setActivePriceDrag(null)}
                                  onChange={(event) => updatePriceSlider("list", "max", event.target.value)}
                                  onFocus={() => setActivePriceDrag("max")}
                                  onPointerDown={() => setActivePriceDrag("max")}
                                  onPointerUp={() => setActivePriceDrag(null)}
                                  step={activePriceStep}
                                  type="range"
                                  value={maximum}
                                />
                              </div>
                              <div className="map-filter-range-fields">
                                <label>
                                  <span>Minimum</span>
                                  <GroupedNumericInput ariaLabel="List price minimum" onChange={(value) => setMapFilters((current) => ({ ...current, priceMin: value }))} placeholder="No min" value={mapFilters.priceMin} />
                                </label>
                                <label>
                                  <span>Maximum</span>
                                  <GroupedNumericInput ariaLabel="List price maximum" onChange={(value) => setMapFilters((current) => ({ ...current, priceMax: value }))} placeholder="No max" value={mapFilters.priceMax} />
                                </label>
                              </div>
                              {rangeInvalid ? <p className="map-filter-validation" role="alert">Maximum must be greater than minimum.</p> : null}
                              <p className="map-filter-note">{activePriceLimit ? "Highest verified asking price in this map area: " + formatFilterAmount(activePriceLimit, mapFilters.priceCurrency) + "." : "No verified inventory maximum is connected. The range slider remains usable on an adjustable scale; this scale is not a market maximum."}</p>
                            </section>
                          );
                        })()
                      ) : (
                        <div className="map-filter-monthly-content">
                          <div className="map-filter-finance-terms">
                            <div className="map-filter-finance-heading">
                              <strong>Estimate your monthly payment</strong>
                              <small>Enter lender terms or an assumption. No bank rate is preselected.</small>
                            </div>
                            <div className="map-filter-finance-fields">
                              <label>
                                <span>Down payment ({mapFilters.priceCurrency})</span>
                                <GroupedNumericInput ariaLabel="Down payment amount" onChange={(value) => setFinanceTerms((current) => ({ ...current, downPayment: value }))} placeholder="Enter amount" value={financeTerms.downPayment} />
                              </label>
                              <label>
                                <span>Annual interest rate (%)</span>
                                <input inputMode="decimal" min="0" max="30" onChange={(event) => setFinanceTerms((current) => ({ ...current, annualRate: event.target.value }))} placeholder="Enter rate" type="number" value={financeTerms.annualRate} />
                              </label>
                              <label>
                                <span>Loan term (months)</span>
                                <input inputMode="numeric" min="1" max="360" onChange={(event) => setFinanceTerms((current) => ({ ...current, loanMonths: event.target.value }))} placeholder="e.g. 240" type="number" value={financeTerms.loanMonths} />
                              </label>
                            </div>
                            <p className="map-filter-note">Estimated principal and interest only. Taxes, insurance, fees, lender approval and partner-specific charges are not included.</p>
                          </div>
                          <section className="map-filter-price-section map-filter-monthly-range">
                            <div className="map-filter-price-section-heading">
                              <div><strong>Monthly payment range</strong><small>{monthlyPaymentSummary}</small></div>
                              <span>{mapFilters.priceCurrency} / month</span>
                            </div>
                            <div className="map-filter-range-fields">
                              <label>
                                <span>Minimum per month</span>
                                <GroupedNumericInput ariaLabel="Monthly payment minimum" onChange={(value) => setMapFilters((current) => ({ ...current, monthlyPaymentMin: value }))} placeholder="No min" value={mapFilters.monthlyPaymentMin} />
                              </label>
                              <label>
                                <span>Maximum per month</span>
                                <GroupedNumericInput ariaLabel="Monthly payment maximum" onChange={(value) => setMapFilters((current) => ({ ...current, monthlyPaymentMax: value }))} placeholder="No max" value={mapFilters.monthlyPaymentMax} />
                              </label>
                            </div>
                            {mapFilters.monthlyPaymentMin && mapFilters.monthlyPaymentMax && Number(mapFilters.monthlyPaymentMin) > Number(mapFilters.monthlyPaymentMax) ? (
                              <p className="map-filter-validation" role="alert">Maximum must be greater than minimum.</p>
                            ) : null}
                          </section>
                        </div>
                      )}
                    </div>
                    <div className="map-filter-result-footer">
                      <div>
                        <strong>
                          {priceResultsLoading
                            ? "Loading map results"
                            : priceResultCount === null
                              ? "Results unavailable"
                              : priceResultCount.toLocaleString() + (priceUsesParcelMapEstimate ? " matching parcels" : " matching listings")}
                        </strong>
                        <small>
                          {priceUsesParcelMapEstimate
                            ? "Parcel price filters include only source-confirmed asking prices for parcels marked available. Area averages are never converted into parcel prices."
                            : marketInventory?.message ?? (marketInventory?.dataStatus === "available"
                              ? "Counts include current, source-authorized listings inside the visible map bounds."
                              : "Listing counts use current source-authorized asking-price records inside the visible map bounds.")}
                          {priceUsesParcelMapEstimate && marketInventory
                            ? " " + marketInventory.matching.toLocaleString() + " matching source-authorized listings in the same view."
                            : ""}
                        </small>
                      </div>
                      <button disabled={priceResultsLoading || priceResultCount === null} onClick={closeFilterMenus} type="button">
                        {priceResultsLoading ? "Loading results…" : "See " + (priceResultCount ?? 0).toLocaleString() + " results"}
                      </button>
                    </div>
                  </FilterPopoverPortal>
                ) : null}
              </div>

              <div className="map-filter-control">
                <button
                  aria-expanded={activeFilterMenu === "property"}
                  aria-haspopup="dialog"
                  className={activeFilterMenu === "property" || mapFilters.propertyTypes.length > 0 ? "map-filter-trigger map-filter-trigger-active" : "map-filter-trigger"}
                  onClick={(event) => {
                    activeFilterAnchorRef.current = event.currentTarget;
                    setActiveFilterMenu((current) => current === "property" ? null : "property");
                  }}
                  type="button"
                >
                  {mapFilters.propertyTypes.length === 0 ? "Property type" : mapFilters.propertyTypes.length === 1 ? PROPERTY_FILTER_OPTIONS.find((option) => option.value === mapFilters.propertyTypes[0])?.label ?? "1 type" : mapFilters.propertyTypes.length + " types"} <span aria-hidden="true">⌄</span>
                </button>
                {activeFilterMenu === "property" ? (
                  <FilterPopoverPortal
                    anchorRef={activeFilterAnchorRef}
                    popoverRef={filterPopoverRef}
                    ariaLabel="Property type"
                    className="map-filter-popover map-filter-popover-property"
                  >
                    <div className="map-filter-popover-heading">
                      <div><strong>Property type</strong><small>Select one or more property categories</small></div>
                      <span className="map-filter-count">{mapFilters.propertyTypes.length || "Any"}</span>
                    </div>
                    <div className="map-filter-property-grid">
                      <button
                        aria-pressed={mapFilters.propertyTypes.length === 0}
                        className={mapFilters.propertyTypes.length === 0 ? "map-filter-property-card map-filter-property-card-active" : "map-filter-property-card"}
                        onClick={() => setMapFilters((current) => ({ ...current, propertyTypes: [] }))}
                        type="button"
                      >
                        <Grid aria-hidden="true" size={21} />
                        <span>Any</span>
                      </button>
                      {PROPERTY_FILTER_OPTIONS.map((option) => {
                        const Icon = option.Icon;
                        const active = mapFilters.propertyTypes.includes(option.value);
                        return (
                          <button
                            aria-pressed={active}
                            className={active ? "map-filter-property-card map-filter-property-card-active" : "map-filter-property-card"}
                            key={option.value}
                            onClick={() => setMapFilters((current) => {
                              const isLand = option.value === "land";
                              const withoutOtherKind = current.propertyTypes.filter((value) =>
                                isLand
                                  ? value === "land"
                                  : value !== "land"
                              );
                              const nextTypes = withoutOtherKind.includes(option.value)
                                ? withoutOtherKind.filter((value) => value !== option.value)
                                : [...withoutOtherKind, option.value];
                              const landOnly = nextTypes.length > 0 && nextTypes.every((value) => value === "land");
                              const nextMeasurementBasis = landOnly ? "plot" : nextTypes.length > 0 ? "interior" : current.measurementBasis;
                              const measurementBasisChanged = nextMeasurementBasis !== current.measurementBasis;
                              return {
                                ...current,
                                propertyTypes: nextTypes,
                                measurementBasis: nextMeasurementBasis,
                                measurementMin: measurementBasisChanged ? "" : current.measurementMin,
                                measurementMax: measurementBasisChanged ? "" : current.measurementMax,
                                measurementPreset: measurementBasisChanged ? "" : current.measurementPreset,
                                bedroomsMin: landOnly ? "" : current.bedroomsMin,
                                bathroomsMin: landOnly ? "" : current.bathroomsMin,
                                bedroomsExact: landOnly ? false : current.bedroomsExact,
                                bathroomsExact: landOnly ? false : current.bathroomsExact
                              };
                            })}
                            type="button"
                          >
                            <Icon aria-hidden="true" size={21} strokeWidth={1.7} />
                            <span>{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="map-filter-note">Property categories are selectable now; matching requires verified building and listing records.</p>
                  </FilterPopoverPortal>
                ) : null}
              </div>

              <div className="map-filter-control">
                <button
                  aria-expanded={activeFilterMenu === "zoning"}
                  aria-haspopup="dialog"
                  className={activeFilterMenu === "zoning" || mapFilters.zoningCodes.length > 0 ? "map-filter-trigger map-filter-trigger-active" : "map-filter-trigger"}
                  onClick={(event) => {
                    activeFilterAnchorRef.current = event.currentTarget;
                    setActiveFilterMenu((current) => current === "zoning" ? null : "zoning");
                  }}
                  type="button"
                >
                  {zoningSummary} <span aria-hidden="true">⌄</span>
                </button>
                {activeFilterMenu === "zoning" ? (
                  <FilterPopoverPortal
                    anchorRef={activeFilterAnchorRef}
                    popoverRef={filterPopoverRef}
                    ariaLabel="Rwanda zoning classifications"
                    className="map-filter-popover map-filter-popover-zoning"
                  >
                    <div className="map-filter-popover-heading">
                      <div><strong>Zoning classifications</strong><small>Codes verified in published district-plan legends</small></div>
                      <button aria-label="Zoning information" aria-expanded={zoningInfoOpen} className="map-filter-icon-button" onClick={() => setZoningInfoOpen((open) => !open)} type="button"><Info size={17} /></button>
                    </div>
                    <div className="map-filter-zoning-toolbar">
                      <button aria-pressed={mapFilters.zoningCodes.length === 0} className={mapFilters.zoningCodes.length === 0 ? "map-filter-all-zones map-filter-all-zones-active" : "map-filter-all-zones"} onClick={() => setMapFilters((current) => ({ ...current, zoningCodes: [] }))} type="button">All zoning</button>
                      <span aria-live="polite">{mapFilters.zoningCodes.length ? selectedZoneCodes.join(", ") : "No zoning restriction"}</span>
                    </div>
                    <label className="map-filter-zone-search">
                      <Search aria-hidden="true" size={15} />
                      <input
                        aria-label="Search zoning codes"
                        onChange={(event) => setZoningSearch(event.target.value)}
                        placeholder="Search zoning codes"
                        type="search"
                        value={zoningSearch}
                      />
                      {zoningSearch ? <button aria-label="Clear zoning search" onClick={() => setZoningSearch("")} type="button"><X size={14} /></button> : null}
                    </label>
                    {zoningInfoOpen ? (
                      <div className="map-filter-info-panel">
                        {selectedZoneCodes.length > 0 ? (
                          <>
                            <strong>Planning standards · {selectedZoneCodes.join(", ")}</strong>
                            {selectedZoneCodes.map((code) => {
                              const isKigaliDistrict = ["Gasabo", "Kicukiro", "Nyarugenge"].includes(inventoryScope?.district ?? selectedArea?.district ?? "");
                              const kigaliRule = KIGALI_ZONE_PLOT_RULES[code];
                              return (
                                <div className="map-filter-zone-rule" key={code}>
                                  <strong>{code} · {ZONING_FILTER_DESCRIPTIONS[code] ?? "Local plan classification"}</strong>
                                  <p>{isKigaliDistrict && kigaliRule
                                    ? kigaliRule
                                    : isKigaliDistrict
                                      ? "The Kigali regulation does not state one universal plot-size range for this code. Check the applicable land-use and development conditions."
                                      : "No verified plot-size rule is indexed for this district plan and zoning code yet. Kigali measurements must not be copied here."}</p>
                                </div>
                              );
                            })}
                          </>
                        ) : (
                          <>
                            <strong>How zoning standards work</strong>
                            <p>The governing district plan, plan version, land-use subtype and housing form determine the applicable rules. A code in this catalogue does not mean it applies everywhere.</p>
                            <p>Choose a zone to see any indexed standard for the current map district. Where no local standard is indexed, the panel says so rather than guessing.</p>
                          </>
                        )}
                        <div className="map-filter-source-links">
                          <a href="https://www.lands.rw/publications/master-plans" rel="noreferrer" target="_blank">National Land Authority master plans <span aria-hidden="true">↗</span></a>
                          <a href="https://www.bpmis.gov.rw/asset_uplds/kigali_master_plan/4_Kigali%20Master%20Plan_Zoning%20RegulationsLowRes.pdf" rel="noreferrer" target="_blank">Kigali zoning regulations (2020) <span aria-hidden="true">↗</span></a>
                        </div>
                      </div>
                    ) : null}
                    {visibleZoningGroups.map((group) => (
                      <section className="map-filter-zone-group" key={group.label}>
                        {group.label !== "Main zoning" ? <h3>{group.label}</h3> : null}
                        <div className="map-filter-zoning-grid map-filter-zoning-grid-primary">
                          {group.codes.map((code) => (
                            <button aria-pressed={mapFilters.zoningCodes.includes(code)} className={mapFilters.zoningCodes.includes(code) ? "map-filter-chip map-filter-chip-active" : "map-filter-chip"} key={code} onClick={() => toggleFilterOption("zoningCodes", code)} type="button">{code}</button>
                          ))}
                        </div>
                      </section>
                    ))}
                    {(hasZoningSearch || visibleOtherZoningGroups.length > 0) ? (
                      <div className="map-filter-other-zoning">
                        <button aria-expanded={hasZoningSearch || otherZoningOpen} className="map-filter-other-zoning-trigger" onClick={() => setOtherZoningOpen((open) => !open)} type="button">
                          <span>Other zoning</span><span aria-hidden="true">⌄</span>
                        </button>
                        {(hasZoningSearch || otherZoningOpen) ? visibleOtherZoningGroups.map((group) => (
                          <section className="map-filter-zone-group" key={group.label}>
                            <h3>{group.label}</h3>
                            <div className="map-filter-zoning-grid">
                              {group.codes.map((code) => (
                                <button aria-pressed={mapFilters.zoningCodes.includes(code)} className={mapFilters.zoningCodes.includes(code) ? "map-filter-chip map-filter-chip-active" : "map-filter-chip"} key={code} onClick={() => toggleFilterOption("zoningCodes", code)} type="button">{code}</button>
                              ))}
                            </div>
                          </section>
                        )) : null}
                      </div>
                    ) : null}
                    {visibleZoningGroups.length === 0 && visibleOtherZoningGroups.length === 0 ? <p className="map-filter-disabled-note">No zoning codes match “{zoningSearch}”.</p> : null}
                    <p className="map-filter-note">
                      {selectedZoneCodes.length > 0
                        ? "Selections match parcel polygons against zoning polygons connected in this map area. The information icon shows plan-specific standards when indexed."
                        : "Choose a code to filter cadastral parcels. Coverage is currently limited to the connected Kigali and Bugesera zoning layers."}
                    </p>
                    <div className="map-filter-result-footer">
                      <div><strong>{filterResultCount === null ? "Loading map parcels" : filterResultCount.toLocaleString() + " matching parcels"}</strong><small>{filterResultCount === null ? filterResultNote : filterResultNote}</small></div>
                      <button disabled={filterResultCount === null} onClick={closeFilterMenus} type="button">{filterResultCount === null ? "Loading parcels" : "Show " + filterResultCount.toLocaleString() + " parcels"}</button>
                    </div>
                  </FilterPopoverPortal>
                ) : null}
              </div>

              <div className="map-filter-control">
                <button
                  aria-expanded={activeFilterMenu === "measurement"}
                  aria-haspopup="dialog"
                  className={activeFilterMenu === "measurement" || mapFilters.measurementMin || mapFilters.measurementMax ? "map-filter-trigger map-filter-trigger-active" : "map-filter-trigger"}
                  onClick={(event) => {
                    activeFilterAnchorRef.current = event.currentTarget;
                    setActiveFilterMenu((current) => current === "measurement" ? null : "measurement");
                  }}
                  type="button"
                >
                  {measurementSummary} <span aria-hidden="true">⌄</span>
                </button>
                {activeFilterMenu === "measurement" ? (
                  <FilterPopoverPortal
                    anchorRef={activeFilterAnchorRef}
                    popoverRef={filterPopoverRef}
                    ariaLabel="Plot or floor area measurement"
                    className="map-filter-popover map-filter-popover-measurement"
                  >
                    <div className="map-filter-popover-heading">
                      <div><strong>Area measurement</strong><small>Choose the area basis before setting the range</small></div>
                      <span className="map-filter-unit">m²</span>
                    </div>
                    <div aria-label="Area measurement basis" className="map-filter-segmented" role="group">
                      <button
                        aria-pressed={mapFilters.measurementBasis === "plot"}
                        className={mapFilters.measurementBasis === "plot" ? "map-filter-segment map-filter-segment-active" : "map-filter-segment"}
                        onClick={() => setMapFilters((current) => ({ ...current, measurementBasis: "plot", measurementMin: "", measurementMax: "", measurementPreset: "" }))}
                        type="button"
                      >Plot area</button>
                      <button
                        aria-pressed={mapFilters.measurementBasis === "interior"}
                        className={mapFilters.measurementBasis === "interior" ? "map-filter-segment map-filter-segment-active" : "map-filter-segment"}
                        onClick={() => setMapFilters((current) => ({ ...current, measurementBasis: "interior", measurementMin: "", measurementMax: "", measurementPreset: "" }))}
                        type="button"
                      >Interior area</button>
                    </div>
                    <div className="map-filter-area-basis-note">
                      {mapFilters.measurementBasis === "plot"
                        ? "Measures the land parcel, not the building floor area."
                        : "Measures the unit or building's internal floor area, not the plot."}
                    </div>
                    <div className="map-filter-area-presets">
                      {[
                        { value: "0-300", label: "0–300", min: "0", max: "300" },
                        { value: "300-500", label: "300–500", min: "300", max: "500" },
                        { value: "500-700", label: "500–700", min: "500", max: "700" },
                        { value: "700-800", label: "700–800", min: "700", max: "800" },
                        { value: "800-plus", label: "800+", min: "800", max: "" }
                      ].map((preset) => (
                        <button
                          aria-pressed={mapFilters.measurementPreset === preset.value}
                          className={mapFilters.measurementPreset === preset.value ? "map-filter-area-preset map-filter-area-preset-active" : "map-filter-area-preset"}
                          key={preset.value}
                          onClick={() => setMapFilters((current) => current.measurementPreset === preset.value
                            ? { ...current, measurementPreset: "", measurementMin: "", measurementMax: "" }
                            : { ...current, measurementPreset: preset.value, measurementMin: preset.min, measurementMax: preset.max })}
                          type="button"
                        >
                          <strong>{preset.label}</strong><small>m²</small>
                        </button>
                      ))}
                    </div>
                    <div className="map-filter-range-fields">
                      <label>
                        <span>Minimum m²</span>
                        <GroupedNumericInput ariaLabel="Minimum area in square metres" onChange={(value) => setMapFilters((current) => ({ ...current, measurementMin: value, measurementPreset: "" }))} placeholder="0" value={mapFilters.measurementMin} />
                      </label>
                      <label>
                        <span>Maximum m²</span>
                        <GroupedNumericInput ariaLabel="Maximum area in square metres" onChange={(value) => setMapFilters((current) => ({ ...current, measurementMax: value, measurementPreset: "" }))} placeholder="No limit" value={mapFilters.measurementMax} />
                      </label>
                    </div>
                    {mapFilters.measurementMin && mapFilters.measurementMax && Number(mapFilters.measurementMin) > Number(mapFilters.measurementMax) ? (
                      <p className="map-filter-validation" role="alert">Maximum must be greater than minimum.</p>
                    ) : null}
                    {(mapFilters.measurementMin || mapFilters.measurementMax) && !mapFilters.measurementPreset ? (
                      <button className="map-filter-clear-local" onClick={() => setMapFilters((current) => ({ ...current, measurementMin: "", measurementMax: "", measurementPreset: "" }))} type="button">
                        <X aria-hidden="true" size={13} /> Clear entered measurements
                      </button>
                    ) : null}
                    <p className="map-filter-note">These are search-size bands, not legal zoning standards. The area basis stays separate so plot measurements are never compared with interior floor area.</p>
                    <div className="map-filter-result-footer">
                      <div>
                        <strong>{measurementResultsLoading ? "Loading measurement results" : measurementResultCount === null ? "Results unavailable" : measurementResultCount.toLocaleString("en-US") + " matching results"}</strong>
                        <small>{mapFilters.measurementBasis === "plot"
                          ? filterResultNote
                          : marketInventory?.message ?? "Interior-area results use verified building and project-unit records."}</small>
                      </div>
                      <button disabled={measurementResultsLoading || measurementResultCount === null} onClick={closeFilterMenus} type="button">
                        {measurementResultsLoading ? "Loading results" : "See " + (measurementResultCount ?? 0).toLocaleString("en-US") + " results"}
                      </button>
                    </div>
                  </FilterPopoverPortal>
                ) : null}
              </div>

              <div className="map-filter-control">
                <button
                  aria-expanded={activeFilterMenu === "bedsBaths"}
                  aria-haspopup="dialog"
                  className={activeFilterMenu === "bedsBaths" || mapFilters.bedroomsMin || mapFilters.bathroomsMin ? "map-filter-trigger map-filter-trigger-active" : "map-filter-trigger"}
                  onClick={(event) => {
                    activeFilterAnchorRef.current = event.currentTarget;
                    setActiveFilterMenu((current) => current === "bedsBaths" ? null : "bedsBaths");
                  }}
                  type="button"
                >
                  {bedsBathsSummary} <span aria-hidden="true">⌄</span>
                </button>
                {activeFilterMenu === "bedsBaths" ? (
                  <FilterPopoverPortal
                    anchorRef={activeFilterAnchorRef}
                    popoverRef={filterPopoverRef}
                    ariaLabel="Bedrooms and bathrooms"
                    className="map-filter-popover map-filter-popover-beds"
                  >
                    <div className="map-filter-popover-heading">
                      <div><strong>Beds & baths</strong><small>Choose the minimum or an exact count</small></div>
                    </div>
                    <div className="map-filter-beds-columns">
                      <section className="map-filter-beds-section">
                        <h3>Bedrooms</h3>
                        <div className="map-filter-bed-options">
                          {["", "1", "2", "3", "4", "5"].map((value, index) => (
                            <button
                              aria-pressed={mapFilters.bedroomsMin === value}
                              className={mapFilters.bedroomsMin === value ? "map-filter-bed-option map-filter-bed-option-active" : "map-filter-bed-option"}
                              key={value || "any"}
                              onClick={() => setMapFilters((current) => ({ ...current, bedroomsMin: value, bedroomsExact: value ? current.bedroomsExact : false }))}
                              type="button"
                            >{index === 0 ? "Any" : value + "+"}</button>
                          ))}
                        </div>
                        <label className="map-filter-exact-toggle">
                          <input checked={mapFilters.bedroomsExact} disabled={!mapFilters.bedroomsMin} onChange={(event) => setMapFilters((current) => ({ ...current, bedroomsExact: event.target.checked }))} type="checkbox" />
                          <span>Use exact match</span>
                        </label>
                      </section>
                      <section className="map-filter-beds-section">
                        <h3>Bathrooms</h3>
                        <div className="map-filter-bed-options">
                          {["", "1", "1.5", "2", "2.5", "3", "3.5", "4"].map((value, index) => (
                            <button
                              aria-pressed={mapFilters.bathroomsMin === value}
                              className={mapFilters.bathroomsMin === value ? "map-filter-bed-option map-filter-bed-option-active" : "map-filter-bed-option"}
                                                            key={value || "any"}
                              onClick={() => setMapFilters((current) => ({ ...current, bathroomsMin: value, bathroomsExact: value ? current.bathroomsExact : false }))}
                              type="button"
                            >{index === 0 ? "Any" : value + "+"}</button>
                          ))}
                        </div>
                        <label className="map-filter-exact-toggle">
                          <input checked={mapFilters.bathroomsExact} disabled={!mapFilters.bathroomsMin} onChange={(event) => setMapFilters((current) => ({ ...current, bathroomsExact: event.target.checked }))} type="checkbox" />
                          <span>Use exact match</span>
                        </label>
                      </section>
                    </div>
                    <p className="map-filter-note">Bedroom and bathroom choices apply to verified building, project-unit and property listings. Exact match replaces the “or more” rule.</p>
                    <div className="map-filter-result-footer">
                      <div><strong>{marketInventoryLoading ? "Loading building and unit records" : (marketInventory?.total ?? 0).toLocaleString("en-US") + " matching listings"}</strong><small>{marketInventory?.message ?? "Bedroom and bathroom results use source-authorized building and project-unit records."}</small></div>
                      <button disabled={marketInventoryLoading || !marketInventory} onClick={closeFilterMenus} type="button">
                        {marketInventoryLoading ? "Loading results" : "See " + (marketInventory?.total ?? 0).toLocaleString("en-US") + " results"}
                      </button>
                    </div>
                  </FilterPopoverPortal>
                ) : null}
              </div>
              {activeFilterCount > 0 ? (
                <button className="map-filter-reset" onClick={resetMapFilters} type="button">
                  <X aria-hidden="true" size={14} />
                  Reset all
                </button>
              ) : null}
            </div>
          ) : null}
        </div>


        {showOpen ? (
          <aside aria-label="Show map layers" className="show-menu">
            <div className="show-menu-header">
              <h2>Show</h2>
              <button aria-label="Close map layers" className="panel-close" onClick={() => setShowOpen(false)} type="button">×</button>
            </div>
            <div className="show-option-list">
              {([
                { id: "landmarks" as const, title: "Landmarks" },
                { id: "healthEducation" as const, title: "Medical & schools" },
                { id: "transportation" as const, title: "Transportation" },
                { id: "nature" as const, title: "Nature" }
              ]).map((layer) => {
                const checked = showLayers.includes(layer.id);
                return (
                  <label className={checked ? "show-toggle show-toggle-active" : "show-toggle"} key={layer.id}>
                    <span>{layer.title}</span>
                    <input
                      aria-label={layer.title}
                      checked={checked}
                      onChange={() => {
                        setShowLayers((current) =>
                          current.includes(layer.id)
                            ? current.filter((item) => item !== layer.id)
                            : [...current, layer.id]
                        );
                      }}
                      type="checkbox"
                    />
                    <span className="show-toggle-track" aria-hidden="true"><span /></span>
                    <span className="show-toggle-state">{checked ? "On" : "Off"}</span>
                  </label>
                );
              })}
              <label className={showZoning ? "show-toggle show-toggle-active" : "show-toggle"}>
                <span>Zoning</span>
                <input
                  aria-label="Zoning"
                  checked={showZoning}
                  onChange={() => setShowZoning((value) => !value)}
                  type="checkbox"
                />
                <span className="show-toggle-track" aria-hidden="true"><span /></span>
                <span className="show-toggle-state">{showZoning ? "On" : "Off"}</span>
              </label>
            </div>
          </aside>
        ) : null}

        {metricsOpen ? (
          <aside aria-label="Market metrics menu" className="metrics-menu">
            <div className="metrics-menu-header">
              <div>
                <p className="panel-eyebrow">LAND MARKET / RWANDA</p>
                <h2>Metrics</h2>
              </div>
              <button aria-label="Close metrics menu" className="panel-close" onClick={() => setMetricsOpen(false)} type="button">×</button>
            </div>
            <div className="metrics-menu-section">
              <span className="metrics-section-label">Property type</span>
              <div aria-label="Property type" className="metric-scope-switch" role="group">
                {PROPERTY_SCOPES.map((scope) => {
                  const futureOnly = scope.value === "apartment" || scope.value === "villa";
                  return (
                    <button
                      aria-pressed={propertyScope === scope.value}
                      className={propertyScope === scope.value ? "metric-scope-option metric-scope-option-active" : "metric-scope-option"}
                      disabled={futureOnly}
                      key={scope.value}
                      onClick={() => setPropertyScope(scope.value)}
                      title={futureOnly ? "Building-level datasets are not connected yet." : undefined}
                      type="button"
                    >
                      {scope.label}
                    </button>
                  );
                })}
              </div>
              <p className="metrics-menu-note">This pilot is land-first. Apartment and villa metrics will become available when verified building data is connected; “All” currently shows the available land data.</p>
            </div>
            <div className="metrics-menu-section metrics-menu-period-section">
              <span className="metrics-section-label">Period</span>
              <div aria-label="Analysis period" className="metric-period-switch" role="group">
                {ANALYSIS_PERIODS.map((period) => (
                  <button
                    aria-pressed={analysisPeriod === period.value}
                    className={analysisPeriod === period.value ? "metric-period-option metric-period-option-active" : "metric-period-option"}
                    disabled
                    key={period.value}
                    title="A validated dated series is not connected, so this period cannot filter values yet."
                    type="button"
                  >
                    {period.shortLabel}
                  </button>
                ))}
              </div>
              <p className="metrics-menu-note">Time windows are shown for the reference layout, but are disabled until a dated land-market series is validated.</p>
            </div>
            <div className="metrics-menu-section metrics-options-section">
              <span className="metrics-section-label">Market indicators</span>
              <div className="metrics-option-list">
                {visibleMarketMetrics.map((metric) => (
                  <button
                    aria-pressed={effectiveSelectedMetric === metric.id}
                    className={effectiveSelectedMetric === metric.id ? "metrics-option metrics-option-active" : "metrics-option"}
                    key={metric.id}
                    onClick={() => {
                      setSelectedMetric(metric.id);
                      setPropertyScope("land");
                      setMetricsOpen(false);
                    }}
                    type="button"
                  >
                    <span className="metrics-option-copy">
                      <strong>{metric.label}</strong>
                      <small>
                        {metric.id === "averageLandPricePerM2"
                          ? "Average transaction price per square metre"
                          : metric.id === "marketSupply"
                            ? "Plots currently listed and ready for sale"
                            : metric.id === "upcomingSupply"
                              ? "Potential future plots not yet ready to enter the market"
                              : metric.description}
                      </small>
                    </span>
                    <span className={metric.id === "averageLandPricePerM2" ? "metric-data-pill metric-data-pill-available" : "metric-data-pill"}>
                      {metric.id === "averageLandPricePerM2"
                        ? "Snapshot only"
                        : metric.id === "transactionVolume"
                          ? "Dashboard only"
                          : "Pending"}
                    </span>
                  </button>
                ))}
              </div>
              <p className="metrics-menu-supply-note"><strong>Supply definitions:</strong> Market supply means plots currently available for sale and ready to transact. Upcoming supply covers a future pipeline that is not yet ready, potentially because subdivision, planning, negotiation or legal/administrative steps remain. No such constraints are inferred or published by this pilot.</p>
              <p className="metrics-menu-quality"><strong>Price-source status:</strong> district values are a provisional dashboard snapshot; effective date and calculation method are not exposed. Cell prices remain provisional until the duplicate keys are reconciled against the full /reference geography and source schema.</p>
              <p className="metrics-menu-quality">
                {landPriceLoadStatus === "loaded"
                  ? `Supplied file diagnostics: ${landPriceDiagnostics.usableRows} usable rows · ${landPriceDiagnostics.malformedRows} malformed rows · ${landPriceDiagnostics.conflictingLocations} conflicting locations. Observation date not supplied.`
                  : landPriceLoadStatus === "error"
                    ? "Supplied file diagnostics unavailable because the file could not be loaded."
                    : "Loading supplied cell-price data and checking source-row quality…"}
              </p>
            </div>
          </aside>
        ) : null}

        {developersOpen ? (
          <aside aria-label="Developer and agent directory" className="directory-drawer">
            <div className="directory-drawer-header">
              <div>
                <p className="panel-eyebrow">RWANDA REAL ESTATE DIRECTORY</p>
                <h2>Developers &amp; agents</h2>
              </div>
              <button aria-label="Close developer directory" className="panel-close" onClick={() => setDevelopersOpen(false)} type="button">×</button>
            </div>
            <div aria-label="Directory category" className="directory-tabs" role="tablist">
              <button aria-selected={directoryTab === "developers"} className={directoryTab === "developers" ? "directory-tab directory-tab-active" : "directory-tab"} onClick={() => { setDirectoryTab("developers"); setDirectorySearch(""); }} role="tab" type="button">Developers</button>
              <button aria-selected={directoryTab === "agencies"} className={directoryTab === "agencies" ? "directory-tab directory-tab-active" : "directory-tab"} onClick={() => { setDirectoryTab("agencies"); setDirectorySearch(""); }} role="tab" type="button">Agencies</button>
              <button aria-selected={directoryTab === "agents"} className={directoryTab === "agents" ? "directory-tab directory-tab-active" : "directory-tab"} onClick={() => { setDirectoryTab("agents"); setDirectorySearch(""); }} role="tab" type="button">Agents</button>
            </div>
            <input aria-label={"Search " + directoryTab} className="directory-search"
              onChange={(event) => setDirectorySearch(event.target.value)} placeholder="Search by name"
              type="search" value={directorySearch} />
            {directoryTab === "developers" ? (
              <>
                <div className="directory-record-list" role="tabpanel">
                  {visibleDeveloperCandidates.map((candidate) => (
                    <article className="directory-record" key={candidate.id}>
                      <BrandImage
                        name={candidate.name}
                        source={candidate.logoUrl ?? websiteFaviconUrl(candidate.website)}
                        className="directory-monogram"
                        width={96}
                        height={96}
                      />
                      <div className="directory-record-copy">
                        <div className="directory-record-title">
                          <strong>{candidate.name}</strong>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ) : null}
            {directoryTab === "agencies" ? (
              <div className="directory-record-list" role="tabpanel">
                {visibleAgencies.map((agency) => (
                  <article className="directory-record" key={agency.id}>
                    <div aria-label="Agency initials" className="directory-monogram">{initialsForName(agency.name)}</div>
                    <div className="directory-record-copy">
                      <div className="directory-record-title"><strong>{agency.name}</strong></div>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
            {directoryTab === "agents" ? (
              <div className="directory-record-list" role="tabpanel">
                {visibleAgents.map((agent) => (
                  <article className="directory-record" key={agent.id}>
                    <div aria-label="Agent initials" className="directory-monogram">{initialsForName(agent.name)}</div>
                    <div className="directory-record-copy">
                      <div className="directory-record-title"><strong>{agent.name}</strong></div>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </aside>
        ) : null}

        {projectsOpen ? (
          <aside aria-label="Projects and developers on the map" className="directory-drawer projects-drawer">
            <div className="directory-drawer-header">
              <div>
                <p className="panel-eyebrow">TAISEEL / PROJECT INTELLIGENCE</p>
                <h2>Projects on the map</h2>
              </div>
              <button aria-label="Close projects panel" className="panel-close" onClick={() => setProjectsOpen(false)} type="button">×</button>
            </div>

            <label className="project-directory-search">
              <span className="sr-only">Search projects or developers</span>
              <input
                aria-label="Search projects by name, developer, location or project ID"
                onChange={(event) => {
                  setProjectSearch(event.target.value);
                  setProjectVisibleCount(24);
                  setProjectDeveloperVisibleCount(24);
                  setSelectedProjectDeveloperId(null);
                  setSelectedProjectId(null);
                }}
                placeholder="Search name, developer, district or project ID"
                type="search"
                value={projectSearch}
              />
            </label>

            <div className="project-directory-tabs" role="tablist" aria-label="Project directory sections">
              <button aria-selected={projectDirectoryTab === "projects"} className={projectDirectoryTab === "projects" ? "project-directory-tab is-active" : "project-directory-tab"} onClick={() => { setProjectDirectoryTab("projects"); setProjectVisibleCount(24); setProjectDeveloperVisibleCount(24); setSelectedProjectDeveloperId(null); setSelectedProjectId(null); }} role="tab" type="button">Projects</button>
              <button aria-selected={projectDirectoryTab === "developers"} className={projectDirectoryTab === "developers" ? "project-directory-tab is-active" : "project-directory-tab"} onClick={() => { setProjectDirectoryTab("developers"); setProjectVisibleCount(24); setProjectDeveloperVisibleCount(24); setSelectedProjectDeveloperId(null); setSelectedProjectId(null); }} role="tab" type="button">Developers</button>
            </div>

            {projectDirectoryTab === "projects" ? (
              <>
                
                <div className="project-record-list">
                {visibleProjects.map((project) => (
                  <button className="project-record-item" key={project.id} onClick={() => void focusProjectOnMap(project)} type="button">
                    <BrandImage
                      name={project.name}
                      source={project.imageUrl ?? developerBrandImage(project.developer)}
                      className="project-record-monogram"
                      fit={project.imageUrl ? "cover" : "contain"}
                      width={120}
                      height={96}
                    />
                    <span className="project-record-copy">
                      <strong>{project.name}</strong>
                      <small>{project.developer}</small>
                      <small>{[project.sector, project.district].filter(Boolean).join(" · ") || project.category}</small>
                    </span>
                    <span className="project-record-arrow">↗</span>
                  </button>
                ))}
                {filteredProjects.length === 0 ? <p className="project-directory-empty">No project matches that search.</p> : null}
                {visibleProjects.length < filteredProjects.length ? (
                  <button
                    className="project-load-more"
                    onClick={() => setProjectVisibleCount((count) => count + 24)}
                    type="button"
                  >
                    Load 24 more projects
                  </button>
                ) : null}
                </div>
              </>
            ) : (
              <div className="project-developer-list">
                {visibleProjectDevelopers.map((developer) => (
                  <button className="project-developer-item" key={developer.id} onClick={() => { setProjectSearch(""); setProjectVisibleCount(24); setProjectDeveloperVisibleCount(24); setSelectedProjectDeveloperId(developer.id); setProjectDirectoryTab("projects"); setSelectedProjectId(null); }} type="button">
                    <BrandImage
                      name={developer.name}
                      source={developer.imageUrl}
                      className="project-developer-monogram"
                      width={120}
                      height={96}
                    />
                    <span><strong>{developer.name}</strong><small>{developer.projectIds.length ? developer.projectIds.length + " linked projects" : developer.focus || developer.base || "Developer record"}</small></span>
                    <span className="project-record-arrow">→</span>
                  </button>
                ))}
                {filteredProjectDevelopers.length === 0 ? <p className="project-directory-empty">No developer matches that search.</p> : null}
                {visibleProjectDevelopers.length < filteredProjectDevelopers.length ? (
                  <button
                    className="project-load-more"
                    onClick={() => setProjectDeveloperVisibleCount((count) => count + 24)}
                    type="button"
                  >
                    Load 24 more developers
                  </button>
                ) : null}
              </div>
            )}
          </aside>
        ) : null}

        {selectedProject ? (
          <ProjectReportModal
            projectName={selectedProject.name}
            projectId={selectedProject.id}
            developer={selectedProject.developer}
            district={selectedProject.district}
            city={selectedProject.city ?? null}
            sector={selectedProject.sector}
            status={selectedProject.status}
            units={selectedProject.units}
            category={selectedProject.category}
            sourceUrl={selectedProject.sourceUrl}
            completion={selectedProject.completion}
            owner={selectedProject.owner}
            cell={selectedProject.cell ?? null}
            landHa={selectedProject.landHa}
            landLabel={selectedProject.landLabel ?? null}
            unitsLabel={selectedProject.unitsLabel ?? null}
            start={selectedProject.start}
            route={selectedProject.route}
            parcelUpi={selectedProject.parcelUpi}
            latitude={selectedProject.latitude}
            longitude={selectedProject.longitude}
            imageUrl={selectedProject.imageUrl}
            locationPrecision={selectedProject.locationPrecision}
            secondarySourceUrl={selectedProject.secondarySourceUrl ?? null}
            thirdSourceUrl={selectedProject.thirdSourceUrl ?? null}
            latestStatusSourceUrl={selectedProject.latestStatusSourceUrl ?? null}
            onClose={() => setSelectedProjectId(null)}
          />
        ) : null}

        {metricInfoOpen ? (
          <aside
            aria-label={workspaceMode === "projects" ? "Project mode information" : "Metric description for " + activeMetric.label}
            className="metric-info-panel"
          >
            <button
              aria-label="Close metric description"
              className="panel-close"
              onClick={() => setMetricInfoOpen(false)}
              type="button"
            >
              ×
            </button>
            <p className="panel-eyebrow">
              {workspaceMode === "projects" ? "PROJECT MODE" : "METRIC DESCRIPTION"}
            </p>
            <h2>{workspaceMode === "projects" ? "Projects mode" : activeMetric.label}</h2>
            <div className="info-panel-tabs" role="tablist" aria-label="Map information sections">
              <button aria-selected={!metricInfoOpen} className={!metricInfoOpen ? "info-panel-tab info-panel-tab-active" : "info-panel-tab"} onClick={() => { setMetricInfoOpen(false); setSourcesOpen(true); }} role="tab" type="button">Sources</button>
              <button aria-selected={metricInfoOpen} className={metricInfoOpen ? "info-panel-tab info-panel-tab-active" : "info-panel-tab"} onClick={() => { setSourcesOpen(false); setMetricInfoOpen(true); }} role="tab" type="button">Map info</button>
            </div>
            <p className="metric-info-description">
              {workspaceMode === "projects"
                ? "Explore the Rwanda project register on the map. Select any development to see its developer, recorded location and source."
                : activeMetric.description}
            </p>
            {workspaceMode === "projects" ? (
              <div className="metric-info-status">
                <strong>Project register</strong>
                <p>
                  Project and developer profiles share one directory. Pins use parcel, address, sector or district precision according to each project record.
                </p>
                <p>
                  Select Projects in the map toolbar to search and inspect the full register without leaving the map.
                </p>
              </div>
            ) : (
              <>
                <div className="metric-info-unit">
                  <span>Expected unit</span>
                  <strong>
                    {effectiveSelectedMetric === "averageLandPricePerM2"
                      ? "RWF per m²"
                      : effectiveSelectedMetric === "transactionVolume"
                        ? "Count of registered land transactions"
                        : effectiveSelectedMetric === "capitalAppreciation" || effectiveSelectedMetric === "rentalYield"
                          ? "Percent (%)"
                          : effectiveSelectedMetric === "marketSupply"
                            ? "Count of active sale/rent listings"
                            : "Count of expected units from verified projects"}
                  </strong>
                </div>
                <div className="metric-info-status">
                  <strong>Data status</strong>
                  <p>{activeMetric.dataStatus}</p>
                </div>
                {effectiveSelectedMetric === "transactionVolume" ? (
                  <div className="transaction-types-note">
                    <strong>Transaction types to track</strong>
                    <p>
                      Voluntary sale, succession, expropriation, exchange, donation, court decisions and auctions, subdivision, public-land title, parcel merge, and change of land use. Keep counts by type and month so different legal events are not treated as identical market demand.
                    </p>
                    <p>
                      Prioritize Bugesera, Kicukiro, Gasabo and Nyarugenge. Sector, cell and village figures in this app are explicitly labelled parcel-share models, not official transaction counts. The public summary dataset offers finer-level counts but requires approved access before direct integration.
                    </p>
                    <a className="metric-info-source" href={TRANSACTION_DASHBOARD_SOURCE} target="_blank" rel="noreferrer">
                      Open district transaction and type tables ↗
                    </a>
                    <a className="metric-info-source" href={TRANSACTION_BENCHMARK_SOURCE} target="_blank" rel="noreferrer">
                      Open NISR 2025 Statistical Yearbook (2023 historical totals) ↗
                    </a>
                    <a className="metric-info-source" href="https://data.gov.rw/datasets/3cee397e-8da0-418f-a382-b97feffba7ed" target="_blank" rel="noreferrer">
                      Transaction summary dataset · approved access required ↗
                    </a>
                  </div>
                ) : null}
                <div className="metric-info-status">
                  <strong>Map interpretation</strong>
                  <p>
                    Current filters: {effectiveSelectedMetric === "averageLandPricePerM2" ? (PROPERTY_SCOPES.find((item) => item.value === propertyScope)?.label ?? "Land") + " · static district/cell transaction-price snapshot" : (PROPERTY_SCOPES.find((item) => item.value === propertyScope)?.label ?? "All") + " · " + (ANALYSIS_PERIODS.find((item) => item.value === analysisPeriod)?.label ?? "1 year")}.
                    {effectiveSelectedMetric === "averageLandPricePerM2"
                      ? " District polygons are shaded by the sourced land-price snapshot. Period filtering is not applied because the source observation date is not exposed; prices for sectors, cells, villages or individual plots are not inferred."
                      : " The map keeps administrative colors for this metric until verified market data can be joined to the polygons."}
                  </p>
                </div>
                {effectiveSelectedMetric === "averageLandPricePerM2" ? (
                  <div className="land-price-legend" aria-label="Land price heatmap legend">
                    <span>RWF/m²</span>
                    <div className="land-price-legend-scale" />
                    <div className="land-price-legend-labels"><span>Lower</span><span>Higher</span></div>
                  </div>
                ) : null}
                {effectiveSelectedMetric === "averageLandPricePerM2" ? (
                  <a className="metric-info-source" href={LAND_PRICE_PRICES_CROSSCHECK_SOURCE} target="_blank" rel="noreferrer">
                    Open Rwanda Land Dashboard ↗
                  </a>
                ) : effectiveSelectedMetric === "transactionVolume" ? (
                  <a className="metric-info-source" href={TRANSACTION_DASHBOARD_SOURCE} target="_blank" rel="noreferrer">
                    Open official transaction dashboard ↗
                  </a>
                ) : effectiveSelectedMetric === "capitalAppreciation" ? (
                  <a className="metric-info-source" href="https://data.gov.rw/datasets/3cee397e-8da0-418f-a382-b97feffba7ed" target="_blank" rel="noreferrer">
                    Review annual transaction dataset and access terms ↗
                  </a>
                ) : (
                  <p className="metric-info-no-source">No validated Rwanda source is connected for this metric yet.</p>
                )}
                <p className="data-source-note">
                  Administrative boundaries: Kigali City Master Plan and Geodata Rwanda Bugesera Masterplan.
                  Individual parcel polygons: City of Kigali parcel layer for Kigali and an NLA-hosted
                  LAIS Bugesera_Parcels service for Bugesera. Bugesera reuse terms, completeness and
                  current survey accuracy still need confirmation; zoning layers remain separate.
                </p>
              </>
            )}
            {boundaryStatus === "error" ? (
              <p className="metric-info-no-source" role="status">
                Boundary service unavailable. Administrative boundaries may not refresh until the service is restored.
              </p>
            ) : null}
          </aside>
        ) : null}

        {selectedArea ? (
          <aside
            aria-label="Selected administrative area"
            aria-live="polite"
            className="selected-area-panel"
            ref={areaPanelRef}
          >
            <button
              aria-label="Close selected area panel"
              className="panel-close"
              onClick={() => setSelectedArea(null)}
              type="button"
            >
              ×
            </button>
            <p className="panel-eyebrow">{selectedArea.level.toUpperCase()}</p>
            {selectedArea.level !== "parcel" ? (
              <div className="selected-area-title-row">
                <h2>{selectedArea.name}</h2>
              </div>
            ) : null}
            {selectedArea.level === "parcel" ? (
              <section className="parcel-price-kpi" aria-label="Parcel price evidence">
                <div className="parcel-price-kpi-header">
                  <span className="parcel-asking-label">{parcelPriceDisplayLabel}</span>
                  {selectedArea.parcelMarketStatus ? (
                    <span
                      className={"parcel-market-status-inline parcel-market-status-inline-" + selectedArea.parcelMarketStatus}
                      title="Status supplied by the connected listing source."
                      aria-label={selectedArea.parcelMarketStatus === "available"
                        ? "Land for sale — status supplied by the connected listing source"
                        : "Off the market — status supplied by the connected listing source"}
                    >
                      {selectedArea.parcelMarketStatus === "available" ? "For sale" : "Off market"}
                    </span>
                  ) : (
                    <span
                      className="parcel-market-status-inline parcel-market-status-inline-unverified"
                      title="Cadastral parcel geometry does not establish whether land is listed for sale."
                      aria-label="Sale status not confirmed; this parcel is not a verified listing"
                    >
                      Sale status not confirmed
                    </span>
                  )}
                </div>
                <div className="parcel-price-headline" aria-label={parcelPriceDisplayLabel}>
                  {displayedParcelValue !== null ? (
                    <button
                      aria-label={isCompactParcelPrice ? "Show full price amount" : "Show rounded price amount"}
                      className="parcel-price-value-button"
                      onClick={() => {
                        if (!parcelPriceIdentity) return;
                        setCompactParcelPriceKey(isCompactParcelPrice ? null : parcelPriceIdentity);
                      }}
                      title={isCompactParcelPrice ? "Click to show the full amount" : "Click to round the amount"}
                      type="button"
                    >
                      <strong className="parcel-price-value parcel-price-value-animate" key={isCompactParcelPrice ? "compact" : "exact"}>
                        RWF {isCompactParcelPrice
                          ? formatShortMoney(displayedParcelValue)
                          : new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(displayedParcelValue)}
                      </strong>
                    </button>
                  ) : (
                    <strong className="parcel-price-value parcel-price-value-missing">{linkedBuyerListing ? "See linked source listing below" : "No parcel-specific price evidence"}</strong>
                  )}
                </div>
              </section>
            ) : null}
            {selectedArea.level === "parcel" && hasSourcedParcelPrice && selectedArea.parcelPriceSource ? (
              <p className="parcel-price-source">
                Source: {selectedArea.parcelPriceSource}
                {selectedArea.parcelPriceDate ? " · Observed " + selectedArea.parcelPriceDate : ""}
                {selectedArea.parcelPriceNote ? " · " + selectedArea.parcelPriceNote : ""}
              </p>
            ) : null}

            {selectedArea.level === "parcel" ? (
              <>
              <div className="parcel-details" aria-label="Selected parcel information">
                {selectedParcelProject ? (
                  <div className="project-identity-inline">
                    {selectedParcelProject.imageUrl ? (
                      <img src={selectedParcelProject.imageUrl} alt={selectedParcelProject.name + " project image"} loading="lazy" />
                    ) : (
                      <span className="project-identity-monogram">{initialsForName(selectedParcelProject.name)}</span>
                    )}
                    <div className="project-identity-copy">
                      <span>Development on this parcel</span>
                      <strong>{selectedParcelProject.name}</strong>
                      <small>{selectedParcelProject.developer}</small>
                      <small>Project directory match only · registration and approvals are not verified here.</small>
                    </div>
                  </div>
                ) : null}
                <div className="parcel-overview-grid" aria-label="Parcel identity and size">
                  <div className="parcel-fact parcel-fact-upi">
                    <ParcelFactIcon name="identifier" />
                    <div className="parcel-fact-copy">
                      <span>Unique parcel identifier (UPI)</span>
                      <strong>{selectedArea.upi ?? "Not published"}</strong>
                    </div>
                    <div className="parcel-identity-actions" aria-label="Parcel history and transactions">
                      <button
                        type="button"
                        className={parcelActivityMode === "history" ? "parcel-identity-action parcel-identity-action-active" : "parcel-identity-action"}
                        aria-label="Open parcel history"
                        aria-pressed={parcelActivityMode === "history"}
                        title="Parcel history"
                        onClick={() => {
                          setParcelActivityMode((current) => current === "history" ? null : "history");
                          setParcelHistoryYear(new Date().getFullYear());
                        }}
                      >
                        <History aria-hidden="true" size={17} />
                      </button>
                      <button
                        type="button"
                        className={parcelActivityMode === "transactions" ? "parcel-identity-action parcel-identity-action-active" : "parcel-identity-action"}
                        aria-label="Open parcel transactions and listing activity"
                        aria-pressed={parcelActivityMode === "transactions"}
                        title="Transactions and listing activity"
                        onClick={() => {
                          const nextMode = parcelActivityMode === "transactions" ? null : "transactions";
                          setParcelActivityMode(nextMode);
                          if (nextMode === "transactions" && linkedBuyerListing?.historyId) {
                            setParcelListingHistoryStatus("loading");
                            setParcelListingHistory(null);
                            fetch("/api/market/listings/" + encodeURIComponent(linkedBuyerListing.historyId) + "/history", { cache: "no-store" })
                              .then(async (response) => {
                                const payload = await response.json();
                                if (!response.ok || !payload.ok) throw new Error(payload.message ?? "Listing history unavailable.");
                                setParcelListingHistory({
                                  events: payload.events ?? [],
                                  historyBasis: payload.historyBasis ?? "no_observations",
                                  note: payload.note ?? "No dated listing observations are available."
                                });
                                setParcelListingHistoryStatus("ready");
                              })
                              .catch(() => setParcelListingHistoryStatus("error"));
                          }
                        }}
                      >
                        <ReceiptText aria-hidden="true" size={17} />
                      </button>
                    </div>
                  </div>
                  <div className="parcel-fact">
                    <ParcelFactIcon name="number" />
                    <div className="parcel-fact-copy">
                      <span>Parcel number</span>
                      <strong>{selectedArea.parcelNumber ?? "Not published"}</strong>
                    </div>
                  </div>
                  <div className="parcel-fact parcel-fact-area">
                    <ParcelFactIcon name="area" />
                    <div className="parcel-fact-copy">
                      <span>{selectedArea.parcelSizeSource === "geometry-estimate" ? "Approx. area from mapped boundary" : "Parcel area"}</span>
                      <strong>
                        {typeof selectedArea.parcelSizeM2 === "number"
                          ? new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(selectedArea.parcelSizeM2) + " m²"
                          : "Not published"}
                      </strong>
                    </div>
                  </div>
                </div>
                <section className="parcel-admin-section" aria-label="Administrative location">
                  <div className="parcel-section-heading">
                    <strong>Administrative location</strong>
                    <span>Parcel hierarchy</span>
                  </div>
                  <div className="parcel-admin-grid">
                    <div className="parcel-fact">
                      <ParcelFactIcon name="district" />
                      <div className="parcel-fact-copy">
                        <span>District</span>
                        <strong>{selectedArea.district}{selectedArea.districtId ? " · ID " + selectedArea.districtId : ""}</strong>
                      </div>
                    </div>
                    <div className="parcel-fact">
                      <ParcelFactIcon name="sector" />
                      <div className="parcel-fact-copy">
                        <span>Sector</span>
                        <strong>{selectedArea.sector ?? "Not published"}{selectedArea.sectorId ? " · ID " + selectedArea.sectorId : ""}</strong>
                      </div>
                    </div>
                    <div className="parcel-fact">
                      <ParcelFactIcon name="cell" />
                      <div className="parcel-fact-copy">
                        <span>Cell</span>
                        <strong>{selectedArea.cell ?? "Not published"}{selectedArea.cellId ? " · ID " + selectedArea.cellId : ""}</strong>
                      </div>
                    </div>
                    <div className="parcel-fact">
                      <ParcelFactIcon name="village" />
                      <div className="parcel-fact-copy">
                        <span>Village</span>
                        <strong>{selectedArea.village ?? "Not published"}{selectedArea.villageId ? " · ID " + selectedArea.villageId : ""}</strong>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
              <section className="parcel-planning-panel" aria-label="Planning and restrictions">
                <div className="parcel-section-heading">
                  <div>
                    <span>ZONING / PLANNING DESIGNATION</span>
                    <strong>Planning & restrictions</strong>
                  </div>
                  <span>{selectedArea.zoningStatus === "found" ? "Mapped record" : "Evidence status"}</span>
                </div>
                {!selectedArea.upi ? (
                  <p className="parcel-panel-message">Zoning cannot be checked because this parcel has no UPI.</p>
                ) : selectedArea.zoningStatus === "loading" || !selectedArea.zoningStatus ? (
                  <p className="parcel-panel-message" role="status">Checking the published planning layers…</p>
                ) : selectedArea.zoningStatus === "found" && selectedArea.zoning?.length ? (
                  <div className="parcel-zone-list">
                    {selectedArea.zoning.map((zone, index) => (
                      <article className="parcel-zone-item" key={(zone.code ?? zone.name) + "-" + index}>
                        <strong>{zoningEntryLabel(zone)}</strong>
                        {zone.wetlandName ? <p><b>Wetland overlay</b> {zone.wetlandName}</p> : null}
                        {zone.condition?.trim() ? <p><b>Conditions</b> {zone.condition}</p> : null}
                        {zone.prohibited?.trim() ? <p><b>Prohibited</b> {zone.prohibited}</p> : null}
                        {zone.buffer?.trim() ? <p><b>Buffer / setback</b> {zone.buffer}</p> : null}
                        {!zone.condition?.trim() && !zone.prohibited?.trim() && !zone.buffer?.trim() ? (
                          <p>Detailed conditions, prohibited uses and buffers were not supplied in this source record. Check the governing plan.</p>
                        ) : null}
                        {selectedArea.province?.toLowerCase().includes("kigali") && zone.code && KIGALI_ZONE_PLOT_RULES[zone.code] ? (
                          <p><b>Kigali plot rule</b> {KIGALI_ZONE_PLOT_RULES[zone.code]}</p>
                        ) : null}
                      </article>
                    ))}
                    {selectedArea.zoning.some((zone) => zone.sourceListsMultipleCodes) ? (
                      <p className="parcel-panel-message">Multiple mapped designations are recorded together in the source. Confirm which designation and conditions apply with the planning authority.</p>
                    ) : selectedArea.zoning.length > 1 ? (
                      <p className="parcel-panel-message">Multiple mapped planning areas intersect this parcel. This map cannot decide which rule takes precedence.</p>
                    ) : null}
                  </div>
                ) : selectedArea.zoningStatus === "not-covered" ? (
                  <p className="parcel-panel-message">No zoning designation mapped for this parcel. This does not mean the land has no planning restrictions.</p>
                ) : (
                  <p className="parcel-panel-message">Planning data could not be confirmed from the connected source.</p>
                )}
                <p className="parcel-risk-note">A zoning map is not a building permit. Confirm title, encumbrances, easements, road reserves and buildability with the relevant authorities before paying.</p>
                <a className="parcel-source-link" href="https://www.lands.rw/land-use-and-mapping" rel="noreferrer" target="_blank">National Land Authority: land-use changes and rezoning ↗</a>
                {selectedArea.zoningSource || typeof selectedArea.lastUpdatedOn === "number" ? (
                  <small className="parcel-source-line">
                    {selectedArea.zoningSource ? "Planning source: " + selectedArea.zoningSource : "Planning source not supplied"}
                    {typeof selectedArea.lastUpdatedOn === "number"
                      ? " · Last updated " + new Date(selectedArea.lastUpdatedOn).toLocaleDateString("en-RW")
                      : " · Source update date not supplied"}
                  </small>
                ) : null}
              </section>
              <section className="parcel-access-panel" aria-label="Nearby places and road access">
                <div className="parcel-section-heading">
                  <div>
                    <span>LOCATION</span>
                    <strong>Road access & nearby places</strong>
                  </div>
                  <span>Nearest mapped</span>
                </div>
                {nearbyAccess?.status === "loading" ? (
                  <p className="parcel-access-message" role="status">Finding the nearest main road, hospitals, fuel stations, schools, major developments and other nearby places…</p>
                ) : nearbyAccess?.status === "error" ? (
                  <p className="parcel-access-message" role="status">Could not retrieve nearby access information. This does not mean the parcel has no road access.</p>
                ) : nearbyAccess?.items.length ? (
                  <ul className="parcel-access-list">
                    {nearbyAccess.items.map((item) => (
                      <li key={item.id}>
                        {(() => {
                          const CategoryIcon = NEARBY_ACCESS_ICONS[item.category] ?? MapPin;
                          return <span className="parcel-access-category"><CategoryIcon aria-hidden="true" size={15} /><span>{item.category === "Road access" ? "Nearest main road" : item.category}</span></span>;
                        })()}
                        <strong>{item.name}</strong>
                        <small>
                          {item.category === "Road access" && item.distanceKm !== null
                            ? item.distanceKm < 1
                              ? "~" + Math.round(item.distanceKm * 1000) + " m from parcel centre · straight-line"
                              : "~" + item.distanceKm.toFixed(1) + " km from parcel centre · straight-line"
                            : item.routeStatus === "routed" && item.distanceKm !== null && item.timeMinutes !== null
                              ? (item.distanceKm < 1 ? Math.round(item.distanceKm * 1000) + " m" : item.distanceKm.toFixed(1) + " km") + " by road · about " + Math.max(1, Math.round(item.timeMinutes)) + " min"
                              : item.routeStatus === "straight-line" && item.distanceKm !== null
                                ? (item.distanceKm < 1 ? Math.round(item.distanceKm * 1000) + " m" : item.distanceKm.toFixed(1) + " km") + " straight-line"
                                : "Distance unavailable"}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="parcel-access-message" role="status">No nearby places or roads were returned by the connected map source. Coverage may be incomplete; this does not prove that none exist.</p>
                )}
                <small className="parcel-access-note">
                  Road distance does not confirm legal access.
                </small>
              </section>
              <section className="parcel-price-evidence" aria-label="Estimated land value">
                <div className="parcel-section-heading">
                  <strong>Estimated land value</strong>
                </div>
                <div className="parcel-estimated-value">
                  <strong>{estimatedParcelValue !== null
                    ? "~" + new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(estimatedParcelValue) + " RWF"
                    : "Not enough local data"}</strong>
                  {estimatedParcelValue !== null && parcelUnitPriceEstimate?.pricePerM2 !== null && parcelUnitPriceEstimate?.pricePerM2 !== undefined && selectedArea.parcelSizeM2 ? (
                    <small>
                      {new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(parcelUnitPriceEstimate.pricePerM2)} RWF/m² × {new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(selectedArea.parcelSizeM2)} m²
                    </small>
                  ) : (
                    <small>A local transaction-price reference and mapped parcel area are required.</small>
                  )}
                </div>
                <a className="parcel-source-link" href={LAND_PRICE_BENCHMARK_SOURCE} target="_blank" rel="noreferrer">Price data source ↗</a>
              </section>
<BuyerListingEvidence
                linkedListing={linkedBuyerListing}
                listingParcelLink={linkedBuyerListingParcelLink}
              />

              <section className="parcel-risk-panel" aria-label="Buyer checks">
                <div className="parcel-section-heading">
                  <strong>Buyer checks</strong>
                </div>
                <ul className="parcel-buyer-checks">
                  <li>{selectedArea.sourceType === "cadastral-parcel" && Boolean(selectedArea.bounds) ? <Check className="buyer-check-available" aria-label="Mapped" size={16} /> : <CircleHelp className="buyer-check-unverified" aria-label="Not verified" size={16} />}<span>Parcel boundary</span></li>
                  <li>{selectedArea.zoningStatus === "found" && Boolean(selectedArea.zoning?.length) ? <Check className="buyer-check-available" aria-label="Mapped" size={16} /> : <CircleHelp className="buyer-check-unverified" aria-label="Not verified" size={16} />}<span>Zoning</span></li>
                  <li>{nearbyAccess?.status === "ready" && nearbyAccess.items.some((item) => item.category === "Road access") ? <Check className="buyer-check-available" aria-label="Mapped" size={16} /> : <CircleHelp className="buyer-check-unverified" aria-label="Not verified" size={16} />}<span>Nearby road</span></li>
                  <li>{nearbyAccess?.status === "ready" && nearbyAccess.items.some((item) => item.category !== "Road access") ? <Check className="buyer-check-available" aria-label="Mapped" size={16} /> : <CircleHelp className="buyer-check-unverified" aria-label="Not verified" size={16} />}<span>Nearby services</span></li>
                  <li><CircleHelp className="buyer-check-unverified" aria-label="Not verified" size={16} /><span>Title &amp; encumbrances</span></li>
                  <li><CircleHelp className="buyer-check-unverified" aria-label="Not verified" size={16} /><span>Water &amp; power</span></li>
                  <li className="buyer-check-tax" title="Indicative land component only. The district or City Council sets the actual rate between RWF 0 and RWF 80 per m² each year. Building tax is calculated separately on assessed market value.">
                    <ReceiptText className="buyer-check-unverified" aria-hidden="true" size={16} />
                    <span>Annual land tax<small>RWF 0–80/m² · district-set rate</small></span>
                    <strong>{selectedArea.parcelSizeM2 && selectedArea.parcelSizeM2 > 0
                      ? `RWF 0–${new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(selectedArea.parcelSizeM2 * 80)}`
                      : "Area unavailable"}</strong>
                  </li>
                </ul>
                <details className="parcel-tax-details">
                  <summary>Property tax rules</summary>
                  <div>
                    <p><b>Land:</b> RWF 0–80 per m² per year. The district or City of Kigali sets the actual rate based on location and land use.</p>
                    <p><b>Buildings and related plot:</b> 0.5% residential, 0.3% commercial, and 0.1% industrial or qualifying micro/small business property, based on assessed market value. Residential property with three floors is 0.25%; more than three floors is 0.1%.</p>
                    <p><b>Exemptions:</b> qualifying agricultural, livestock or forestry land up to 20,000 m²; qualifying undeveloped residential land without basic infrastructure; and the building used as the owner&apos;s principal dwelling. The principal-dwelling exemption does not automatically exempt its plot.</p>
                    <p><b>Payment deadline:</b> 31 December of the tax year. This parcel estimate covers the land component only; it is not a tax assessment.</p>
                    <a href="https://www.rra.gov.rw/fileadmin/Folder_for_2025/RRA_Tax_Handbook_2025_Final.pdf" target="_blank" rel="noreferrer">RRA Tax Handbook ↗</a>
                  </div>
                </details>
              </section>
              </>
            ) : (
              <>
                <div aria-label="Selected area market metrics" className="area-market-grid">
                  <article className="area-market-card area-market-card-featured">
                    <span>{selectedArea.level === "sector" && selectedArea.averageLandPriceKind === "derived-unweighted-cell-mean" ? "Indicative transaction-price mean / m²" : "Average transaction price / m²"}</span>
                    <strong>
                      {selectedArea.level === "district" && selectedArea.averageLandPricePerM2 !== null
                        ? `${new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(selectedArea.averageLandPricePerM2)} RWF`
                        : selectedArea.level === "sector" && selectedArea.averageLandPricePerM2 !== null
                          ? `${new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(selectedArea.averageLandPricePerM2)} RWF`
                          : selectedArea.level === "cell" && selectedLandPrice?.status === "found" && selectedLandPrice.price !== null
                            ? `${new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(selectedLandPrice.price)} RWF`
                            : selectedLandPrice?.status === "ambiguous"
                            ? "Conflicting source values"
                            : selectedArea.level === "sector"
                              ? "Sector average not supplied"
                              : "Not available"}
                    </strong>
                    <small>
                      {selectedArea.level === "district" && selectedArea.averageLandPricePerM2 !== null
                        ? "Rwanda Land Dashboard /reference · explicitly labelled Avg Transaction Price; reviewed 25 Oct 2026. Observation date and weighting method are not disclosed; /prices differs for Nyarugenge."
                        : selectedArea.level === "sector" && selectedArea.averageLandPriceKind === "derived-unweighted-cell-mean"
                          ? `Indicative arithmetic mean of ${selectedArea.averageLandPriceSampleSize ?? 0} unambiguous cell-level weighted-average transaction-price snapshots, rounded to RWF. This is not an official sector weighted average. ${selectedArea.averageLandPriceConflictingCells ?? 0} conflicting cell values were excluded; source dates and methodology remain unverified.`
                          : landPriceLoadStatus === "loading"
                            ? "Loading the supplied sector/cell transaction-price table…"
                            : landPriceLoadStatus === "error"
                              ? "The supplied transaction-price table could not be loaded; no value is inferred."
                              : selectedArea.level === "sector"
                                ? `No defensible sector estimate is available. The source file contains cell-level transaction-price values, not an official sector weighted transaction price.`
                                : selectedArea.level === "cell" && selectedLandPrice?.status === "found"
                                ? `Supplied cell-level weighted-average transaction-price snapshot · observation date and calculation method not supplied; not yet reconciled with the dashboard output. Source row ${selectedLandPrice.sourceLines.join(", ")}.`
                                : selectedArea.level === "cell" && selectedLandPrice?.status === "ambiguous"
                                  ? `Conflicting values on source rows ${selectedLandPrice.sourceLines.join(", ")}. The dashboard /prices table also repeats some location keys; no value is selected until the publisher clarifies row identity.`
                                  : selectedArea.level === "cell"
                                    ? "No exact district + sector + cell match in the supplied file. District-level land prices are not a valid substitute; No district average is substituted and no price is inferred."
                                    : "This source is at cell level; no village or individual-parcel price is inferred."}
                    </small>
                  </article>
                  <article className="area-market-card">
                    <span>Transaction volume · monthly indicator</span>
                    <strong>
                      {activeTransactionEstimateKey !== selectedTransactionEstimateKey || selectedTransactionEstimateStatus === "loading"
                        ? "Loading…"
                        : transactionEstimateForSelected?.estimate !== null && transactionEstimateForSelected?.estimate !== undefined
                          ? transactionEstimateForSelected.status === "reported-current-month-unverified"
                            ? new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(transactionEstimateForSelected.estimate) + "*"
                            : "≈ " + new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(transactionEstimateForSelected.estimate)
                          : "Unavailable"}
                    </strong>
                    <small>
                      {transactionEstimateForSelected?.status === "reported-current-month-unverified"
                        ? "User-reported Bugesera month-to-date dashboard reading, observed 24 Oct 2026 and not independently reconciled. An indexed overview separately showed 4,031; 4,350 is not a live verified feed."
                        : transactionEstimateForSelected?.status === "historical-monthly-baseline"
                          ? "Historical baseline: official 2023 annual district transactions ÷ 12. This is not the current month's count."
                          : transactionEstimateForSelected?.status === "parcel-share-model"
                            ? transactionEstimateForSelected.method
                            : activeTransactionEstimateKey !== selectedTransactionEstimateKey || selectedTransactionEstimateStatus === "loading"
                              ? "Calculating a sourced activity indicator…"
                              : "No current verified count is available for this area."}
                    </small>
                    <a className="metric-info-source" href={TRANSACTION_DASHBOARD_SOURCE} target="_blank" rel="noreferrer">
                      Official dashboard ↗
                    </a>
                  </article>
                  <article className="area-market-card">
                    <span>Rental yield</span>
                    <strong>Not connected</strong>
                    <small>Verified rental and comparable value records are required.</small>
                  </article>
                  <article className="area-market-card">
                    <span>New projects</span>
                    <strong>Not connected</strong>
                    <small>No verified developer/project inventory is connected yet.</small>
                  </article>
                  <article className="area-market-card">
                    <span>Capital appreciation</span>
                    <strong>Not connected</strong>
                    <small>A validated comparable land-price time series is not connected.</small>
                  </article>
                  <article className="area-market-card">
                    <span>Upcoming supply</span>
                    <strong>Not connected</strong>
                    <small>Verified project stages and future unit counts are not available.</small>
                  </article>
                </div>
                {selectedArea.level === "cell" ? (
                  <section aria-label="Land parcels inside selected cell" className="cell-parcel-list">
                    <div className="cell-parcel-list-heading">
                      <div>
                        <h3>Land parcels in {selectedArea.name}</h3>
                        <p>Parcel records for this cell. Select a row to zoom to the plot.</p>
                      </div>
                      <span>
                        {activeCellParcelsStatus === "loaded"
                          ? cellParcels.length.toLocaleString("en-RW")
                          : activeCellParcelsStatus === "loading"
                            ? "Loading…"
                            : "UPI"}
                      </span>
                    </div>
                    {activeCellParcelsStatus === "loading" ? (
                      <div className="cell-parcel-skeleton-list" role="status" aria-label="Loading parcel records">
                        {Array.from({ length: 5 }, (_, index) => (
                          <div className="cell-parcel-skeleton-row" key={index}>
                            <span />
                            <span />
                          </div>
                        ))}
                      </div>
                    ) : activeCellParcelsStatus === "error" ? (
                      <p className="cell-parcel-message" role="status">The parcel list could not be loaded. The administrative cell and its market indicators remain available.</p>
                    ) : activeCellParcelsStatus === "loaded" && cellParcels.length === 0 ? (
                      <p className="cell-parcel-message" role="status">No matching parcel records were returned for this exact cell name. Try the map at parcel zoom, and verify the source&#39;s administrative names.</p>
                    ) : activeCellParcelsStatus === "loaded" ? (
                      <>
                        <div className="cell-parcel-table-head">
                          <span>Parcel / UPI</span>
                          <span>Area</span>
                        </div>
                        <div className="cell-parcel-rows">
                          {cellParcels.map((parcel) => (
                            <button
                              className="cell-parcel-row"
                              onClick={() => {
                                const [west, south, east, north] = parcel.bounds;
                                const mobile = window.matchMedia("(max-width: 720px)").matches;
                                if (mapInstance) {
                                  mapInstance.fitBounds(
                                    [[west, south], [east, north]],
                                    {
                                      padding: mobile
                                        ? { top: 150, bottom: 150, left: 18, right: 18 }
                                        : { top: 120, bottom: 70, left: 336, right: 72 },
                                      maxZoom: 19.4,
                                      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 620
                                    }
                                  );
                                }
                                setSelectedArea({
                                  level: "parcel",
                                  name: parcel.parcelNumber ? "Parcel " + parcel.parcelNumber : "Parcel " + parcel.upi,
                                  province: selectedArea.province,
                                  district: parcel.district,
                                  districtId: selectedArea.districtId,
                                  sector: parcel.sector,
                                  sectorId: selectedArea.sectorId,
                                  cell: parcel.cell,
                                  cellId: selectedArea.cellId,
                                  village: parcel.village,
                                  villageId: null,
                                  averageLandPricePerM2: null,
                                  sourceLabel: parcel.district.toLowerCase() === "bugesera"
                                    ? "National Land Authority · LAIS Bugesera_Parcels FeatureServer (reuse permission pending)"
                                    : "City of Kigali Master Plan · Kigali Parcels layer (1 June 2026)",
                                  sourceType: "cadastral-parcel",
                                  upi: parcel.upi,
                                  parcelNumber: parcel.parcelNumber,
                                  parcelSizeM2: parcel.areaM2,
                                  wetlandAreaM2: parcel.wetlandAreaM2,
                                  lastUpdatedOn: parcel.lastUpdatedOn,
                                  bounds: parcel.bounds
                                });
                              }}
                              key={parcel.id}
                              type="button"
                              title={"Zoom to UPI " + parcel.upi}
                            >
                              <span className="cell-parcel-row-main">
                                <strong>{parcel.parcelNumber ? "Parcel " + parcel.parcelNumber : "Parcel record"}</strong>
                                <small>{parcel.upi}</small>
                                {parcel.village ? <small>{parcel.village} Village</small> : null}
                              </span>
                              <span className="cell-parcel-area">
                                {typeof parcel.areaM2 === "number"
                                  ? new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(parcel.areaM2) + " m²"
                                  : "Area unavailable"}
                              </span>
                            </button>
                          ))}
                        </div>
                        <p className="cell-parcel-message">
                          Showing {cellParcels.length.toLocaleString("en-RW")} of {cellParcelsTotal.toLocaleString("en-RW")} parcel records matched to this cell.
                          Parcel shapes identify land records but do not prove legal title or current ownership.
                        </p>
                        {cellParcelsMoreError ? (
                          <p className="cell-parcel-message" role="alert">The next page could not be loaded. Your current parcel records are still available; try again.</p>
                        ) : null}
                        {cellParcelsHasMore ? (
                          <button
                            className="cell-parcel-load-more"
                            disabled={cellParcelsLoadingMore}
                            onClick={() => void loadMoreCellParcels()}
                            type="button"
                          >
                            {cellParcelsLoadingMore ? "Loading parcels…" : "Load more parcels"}
                          </button>
                        ) : null}
                      </>
                    ) : null}
                  </section>
                ) : null}
                <section aria-label="Projects in selected area" className="area-projects-empty">
                  <div className="area-projects-empty-heading">
                    <h3>Projects</h3>
                    <span>Not connected</span>
                  </div>
                  <p>
                    No verified developer or project inventory is connected yet. Project names,
                    prices, availability, sales progress and completion figures will appear only
                    when a permitted, current source is connected.
                  </p>
                  <div className="directory-route-links">
                    <Link href="/projects">Open project directory ↗</Link>
                    <Link href="/developers">Developers &amp; agents directory ↗</Link>
                  </div>
                </section>
              </>
            )}
            {getAreaParent(selectedArea) ? (
              <p className="panel-parent">Within {getAreaParent(selectedArea)}</p>
            ) : null}
            <button
              className="add-comparison-button"
              onClick={addSelectedAreaToComparison}
              type="button"
            >
              <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
              Add to comparison
            </button>
            <div className="panel-divider" />
            <div className="source-status">
              <span className="source-status-mark" />
              {selectedArea.level === "parcel" ? "Land parcel identification" : "Administrative boundary"}
            </div>
            <p className="panel-copy">
              {selectedArea.sourceLabel ?? "Official administrative GIS source"}
            </p>
            <div className="panel-notice">
              <strong>
                {selectedArea.level === "parcel"
                  ? "Verify legal title before a transaction"
                  : "Area boundaries are not individual plots"}
              </strong>
              <p>
                {selectedArea.level === "parcel"
                  ? `The selected UPI and parcel outline come from: ${selectedArea.sourceLabel ?? "the connected cadastral source"}. Some attributes, including parcel area, may not be available for every district. This map identifies the plot; it does not prove legal title, ownership, restrictions or current survey accuracy. Confirm those details with the competent land authority before a transaction.`
                  : "Zoom further to see individual parcel outlines from the connected cadastral feeds. Kigali and Bugesera parcel polygons are connected; the map will not invent plot edges from roads, satellite imagery or zoning."}
              </p>
            </div>
          </aside>
        ) : null}

        {sourcesOpen ? (
          <aside aria-label="Market data sources" className="sources-panel">
            <button
              aria-label="Close data sources"
              className="panel-close"
              onClick={() => setSourcesOpen(false)}
              type="button"
            >
              ×
            </button>
            <p className="panel-eyebrow">MAP INFORMATION</p>
            <h2>Sources &amp; map details</h2>
            <div className="info-panel-tabs" role="tablist" aria-label="Map information sections">
              <button aria-selected={!metricInfoOpen} className={!metricInfoOpen ? "info-panel-tab info-panel-tab-active" : "info-panel-tab"} onClick={() => { setMetricInfoOpen(false); setSourcesOpen(true); }} role="tab" type="button">Sources</button>
              <button aria-selected={metricInfoOpen} className={metricInfoOpen ? "info-panel-tab info-panel-tab-active" : "info-panel-tab"} onClick={() => { setSourcesOpen(false); setMetricInfoOpen(true); }} role="tab" type="button">Map info</button>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-connected" />
              <div>
                <strong>Administrative boundaries</strong>
                <p>Connected · Kigali City Master Plan + Geodata Rwanda Bugesera Masterplan</p>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-connected" />
              <div>
                <strong>Individual land parcels</strong>
                <p>Parcel geometry, UPI, parcel number, area and sector/cell/village names are connected for both. Bugesera district/sector/cell IDs come from UPI codes; village IDs are joined only on an unambiguous cell + exact-name match. Reuse permission, completeness and survey accuracy still need confirmation.</p>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-connected" />
              <div>
                <strong>Planning and zoning</strong>
                <p>Parcel zoning is looked up against the published Kigali proposed-zoning layer and Bugesera District Land Use Plan. A parcel can intersect more than one mapped designation; confirm interpretation with the relevant planning authority.</p>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-pending" />
              <div>
                <strong>Land transaction summaries</strong>
                <p>Source identified · normalized feed not connected; approved-use terms still apply</p>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-pending" />
              <div>
                <strong>Show contextual place overlays</strong>
                <p>OpenStreetMap / Overpass · landmarks, health and education, primary roads and bus stops, parks, nature reserves, lakes and waterfalls. Coverage depends on mapping completeness; results are clipped to the pilot district boundaries.</p>
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap attribution and licence ↗</a>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-pending" />
              <div>
                <strong>Average district land prices</strong>
                <p>The /reference comparison explicitly separates average transaction price from average reference price. Valuations use transaction price; reference prices are shown only as a separate benchmark. Nyarugenge is 50,865 RWF/m² on /reference versus 50,771 on /prices; discrepancy remains unresolved. The supplied cell snapshot has 2 malformed rows and 10 conflicting keys; conflicting cell prices are withheld.</p>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-pending" />
              <div>
                <strong>Rental yields and house-sale prices</strong>
                <p>Verified house-price and rent records still required</p>
              </div>
            </div>
            <div className="source-register-item">
              <span className="source-register-status source-register-pending" />
              <div>
                <strong>Projects and upcoming supply</strong>
                <p>Developer and construction pipeline required</p>
              </div>
            </div>
            <a
              className="source-register-link"
              href="https://masterplan.kigalicity.gov.rw/server/rest/services/Masterplan2020/Masterplan2020_22Apr2026/MapServer/117"
              rel="noreferrer"
              target="_blank"
            >
              Open Kigali zoning layer ↗
            </a>
            <a
              className="source-register-link"
              href="https://geodata.rw/server/rest/services/masterplan/Bugesera_DLUP/FeatureServer/0"
              rel="noreferrer"
              target="_blank"
            >
              Open Bugesera zoning layer ↗
            </a>
            <a
              className="source-register-link"
              href="https://masterplan.kigalicity.gov.rw/portal/apps/webappviewer/index.html?id=fdd2e30cbc15401d9daee5f68982d755"
              rel="noreferrer"
              target="_blank"
            >
              Open Kigali Master Plan map ↗
            </a>
            <a
              className="source-register-link"
              href="https://geodata.rw/portal/apps/experiencebuilder/experience/?id=8b259ba9599747898ca728dba4e6d215"
              rel="noreferrer"
              target="_blank"
            >
              Open Bugesera Masterplan map ↗
            </a>
            <a
              className="source-register-link"
              href="https://services7.arcgis.com/htgaiKX6RV2DDGgK/arcgis/rest/services/Bugesera_Parcels/FeatureServer/0"
              rel="noreferrer"
              target="_blank"
            >
              Open NLA Bugesera parcel layer ↗
            </a>
            <a
              className="source-register-link"
              href={LAND_PRICE_PRICES_CROSSCHECK_SOURCE}
              rel="noreferrer"
              target="_blank"
            >
              Open National Land Dashboard prices ↗
            </a>
            <a className="source-register-link" href={LAND_PRICE_BENCHMARK_SOURCE} rel="noreferrer" target="_blank">
              Open National Land Dashboard average transaction/reference prices ↗
            </a>
            <a className="source-register-link" href={TRANSACTION_DASHBOARD_SOURCE} rel="noreferrer" target="_blank">
              Open National Land Dashboard transaction analysis ↗
            </a>
            <a className="source-register-link" href="https://rwandalanddashboard.lands.rw/ownership" rel="noreferrer" target="_blank">
              Open National Land Dashboard ownership ↗
            </a>
            <a className="source-register-link" href="https://rwandalanddashboard.lands.rw/land-use" rel="noreferrer" target="_blank">
              Open National Land Dashboard land use ↗
            </a>
            <a className="source-register-link" href="https://rwandalanddashboard.lands.rw/" rel="noreferrer" target="_blank">
              Open National Land Dashboard overview ↗
            </a>
            <a
              className="source-register-link"
              href="https://data.gov.rw/datasets/3cee397e-8da0-418f-a382-b97feffba7ed"
              rel="noreferrer"
              target="_blank"
            >
              Open transaction-volume dataset metadata ↗
            </a>
            <a
              className="source-register-link"
              href="https://data.gov.rw/datasets"
              rel="noreferrer"
              target="_blank"
            >
              Open Rwanda Data Sharing Platform ↗
            </a>
            <p className="data-source-note">
              Public land-summary datasets describe aggregated records, not
              individual title documents. The Bugesera layer exposes parcel IDs, area and administrative names, but its ArcGIS licence-information field is blank. Written permission to reuse/redistribute, data completeness and current survey accuracy must be confirmed before commercial reliance.
            </p>
          </aside>
        ) : null}

        {compareOpen ? (
          <button
            aria-label="Close comparison dialog"
            className="comparison-modal-backdrop"
            onClick={() => setCompareOpen(false)}
            type="button"
          />
        ) : null}

        {compareOpen ? (
          <aside
            aria-label="Area comparison dialog"
            aria-labelledby="comparison-title"
            aria-modal="true"
            className="comparison-panel"
            role="dialog"
          >
            <button
              aria-label="Close area comparison"
              className="panel-close"
              onClick={() => setCompareOpen(false)}
              type="button"
            >
              ×
            </button>
            <p className="panel-eyebrow">COMPARISON</p>
            <div className="comparison-title-row">
              <div>
                <h2 id="comparison-title">Compare</h2>
                <p className="comparison-subtitle">Compare districts, sectors, cells, villages, cadastral parcels and projects.</p>
              </div>
              <span>{comparedAreas.length} selected</span>
            </div>
            <label className="comparison-search-label" htmlFor="comparison-area-search">Find an area, parcel or UPI</label>
            <input autoComplete="off" className="comparison-search" id="comparison-area-search"
              onChange={(event) => {
                const value = event.target.value;
                setCompareSearch(value);
                setComparisonSearchResults([]);
                setComparisonSearchStatus(value.trim().length < 2 ? "idle" : "loading");
              }}
              placeholder="District, sector, cell, village, parcel number or UPI" type="search" value={compareSearch} />
            <p className="comparison-search-help">Search across all levels. Add any mix of districts, sectors, cells, villages and parcels to one comparison.</p>
            {normalizedComparisonSearch.length >= 2 ? (
              <div aria-label="Matching areas and parcels" className="comparison-search-results" role="listbox">
                {comparisonSearchStatus === "loading" && comparisonSearchResults.length === 0 ? (
                  <p className="comparison-no-results" role="status">Searching districts, sectors, cells, villages and parcels…</p>
                ) : comparisonSearchStatus === "error" && comparisonSearchResults.length === 0 ? (
                  <p className="comparison-no-results" role="status">Search is temporarily unavailable.</p>
                ) : visibleComparisonSearchResults.length > 0 ? (
                  <>
                    {visibleComparisonSearchResults.map((area) => {
                      const candidate: ComparisonItem = { ...area, comparisonKind: "area" };
                      const isAdded = comparedAreas.some((existing) => comparisonItemKey(existing) === comparisonItemKey(candidate));
                      return (
                        <button aria-selected={isAdded} className="comparison-search-result" disabled={isAdded} key={area.id}
                          onClick={() => {
                            addAreaToComparison(area);
                            if (!isAdded) {
                              setCompareSearch("");
                              
                              setComparisonSearchResults([]);
                              setComparisonSearchStatus("idle");
                              
                            }
                          }}
                          role="option" type="button">
                          <span className="comparison-search-dot" aria-hidden="true" />
                          <span className="comparison-search-result-copy">
                            <strong>{area.name}</strong>
                            <small>
                              {areaLevelLabel(area.level)} · {area.district}
                              {area.sector ? " · " + area.sector : ""}{area.cell ? " · " + area.cell : ""}
                              {area.village ? " · " + area.village : ""}
                              {area.level === "parcel" ? " · " + (area.parcelNumber ? "Parcel " + area.parcelNumber : "Parcel") + " · UPI " + (area.upi ?? "not supplied") : ""}
                            </small>
                          </span>
                          <span className="comparison-search-result-action">{isAdded ? "Added" : "Add"}</span>
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <p className="comparison-no-results">{comparisonSearchStatus === "ready" ? "No matching district, sector, cell, village, parcel or UPI found. Try a shorter name or check the spelling." : "Enter at least two characters to search."}</p>
                )}
              </div>
            ) : null}
            <div className="comparison-project-add">
              <span className="comparison-project-add-title">Add a project</span>
              <input
                aria-label="Project name"
                autoComplete="off"
                className="comparison-search"
                list="comparison-project-name-candidates"
                onChange={(event) => setCompareProjectName(event.target.value)}
                placeholder="Project name"
                type="text"
                value={compareProjectName}
              />
              <datalist id="comparison-project-name-candidates">
                {PROJECT_NAME_SUGGESTIONS.map((projectName) => (
                  <option key={projectName} value={projectName} />
                ))}
              </datalist>
              <label className="comparison-project-source-label" htmlFor="comparison-project-source-url">Project page URL (optional)</label>
              <input
                aria-label="Project-specific source page URL (optional)"
                autoComplete="url"
                className="comparison-search"
                id="comparison-project-source-url"
                onChange={(event) => setCompareProjectUrl(event.target.value)}
                placeholder="Link to this development"
                type="url"
                value={compareProjectUrl}
              />
              <button className="comparison-project-add-button" onClick={addManualProjectToComparison} type="button">
                Add project to comparison
              </button>
              <small>
                Use a page about this exact development, such as its official project page or brochure. A general company homepage is useful only when it directly identifies this project. The link is stored as a source reference; project metrics are not automatically verified from the URL.
              </small>
            </div>
            {comparisonFeedback ? (
              <p aria-live="polite" className="comparison-feedback">{comparisonFeedback}</p>
            ) : null}
            {comparedAreas.length === 0 ? (
              <div className="comparison-empty">
                <span aria-hidden="true" className="comparison-empty-pin"><MapPinned size={20} strokeWidth={1.7} /></span>
                <strong>No areas selected</strong>
                <p>Search a pilot district above or select a smaller area on the map and choose “Add to comparison”.</p>
              </div>
            ) : (
              <>
                <div className="comparison-area-list">
                  <div className="comparison-selected-chips">
                    {comparedAreas.map((area) => (
                      <span
                        className="comparison-chip"
                        key={comparisonItemKey(area)}
                      >
                        <span>{area.comparisonKind === "project" ? "Project · " + area.name : areaLevelLabel(area.level) + " · " + area.name}</span>
                        <button
                          aria-label={`Remove ${area.name} from comparison`}
                          className="comparison-chip-remove"
                          onClick={() => removeComparedArea(area)}
                          type="button"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <button
                    className="comparison-clear-inline"
                    disabled={comparedAreas.length === 0}
                    onClick={() => {
                      setComparedAreas([]);
                      setComparisonFeedback("");
                    }}
                    type="button"
                  >
                    Clear all
                  </button>
                </div>
                <div className="comparison-table-scroll">
                  <table className="comparison-table">
                    <thead>
                      <tr>
                        <th scope="col">Metric</th>
                        {comparedAreas.map((area) => (
                          <th
                            scope="col"
                            key={comparisonItemKey(area)}
                          >
                            <span>{area.comparisonKind === "project" ? area.name : area.name}</span>
                            <small>{area.comparisonKind === "project"
                              ? area.projectSourceUrl ? "Project · source page supplied" : "Project · source page not supplied"
                              : areaLevelLabel(area.level) + " · " + area.district}</small>
                            {area.comparisonKind === "project" && area.projectSourceUrl ? (
                              <a className="comparison-project-source-link" href={area.projectSourceUrl} rel="noreferrer" target="_blank">Open source page ↗</a>
                            ) : null}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {comparedAreas.some((area) => area.comparisonKind !== "project" && area.level === "parcel") ? (
                        <>
                          <tr key="parcel-asking-price">
                            <th scope="row">Asking price</th>
                            {comparedAreas.map((area) => {
                              const item = comparisonParcelAskingPrices.find((entry) => entry.key === comparisonItemKey(area));
                              const price = item?.askingPrice ?? null;
                              const isLowestAsk = price !== null && lowestComparisonAskingPrice !== null && price === lowestComparisonAskingPrice;
                              return <td key={"parcel-asking-price-" + comparisonItemKey(area)}>
                                {area.comparisonKind === "project" ? <span>No verified project data</span>
                                : area.level !== "parcel" ? <span>Not a parcel</span>
                                : price !== null ? (
                                  <div className="comparison-price-cell">
                                    <span>RWF {new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(price)}</span>
                                    {isLowestAsk ? <span className="comparison-row-leader" aria-label="Lowest comparable asking price"><span aria-hidden="true">★</span> Lowest ask</span> : null}
                                    {item?.area.parcelPriceSource ? <small>Source-supplied price</small> : <small>Estimated from area × price/m²</small>}
                                  </div>
                                ) : <span>Price unavailable</span>}
                              </td>;
                            })}
                          </tr>
                          <tr key="parcel-area">
                            <th scope="row">Parcel area (m²)</th>
                            {comparedAreas.map((area) => {
                              const size = area.comparisonKind !== "project" && area.level === "parcel" &&
                                typeof area.parcelSizeM2 === "number" && Number.isFinite(area.parcelSizeM2)
                                  ? area.parcelSizeM2 : null;
                              const isLargest = size !== null && largestComparisonParcelArea !== null && size === largestComparisonParcelArea;
                              return <td key={"parcel-area-" + comparisonItemKey(area)}>
                                {size !== null ? <div className="comparison-price-cell">
                                  <span>{new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(size)} m²</span>
                                  {isLargest ? <span className="comparison-row-leader" aria-label="Largest compared parcel"><span aria-hidden="true">★</span> Largest area</span> : null}
                                </div> : <span>{area.comparisonKind === "project" ? "No verified project data" : area.level === "parcel" ? "Area not supplied" : "Not a parcel"}</span>}
                              </td>;
                            })}
                          </tr>
                          <tr key="parcel-zoning">
                            <th scope="row">Zoning</th>
                            {comparedAreas.map((area) => {
                              const zoningStatus = area.comparisonZoningStatus;
                              const zones = area.comparisonZoning ?? [];
                              return <td key={"parcel-zoning-" + comparisonItemKey(area)}>
                                {area.comparisonKind === "project" ? <span>No verified project data</span>
                                : area.level !== "parcel" ? <span>Not a parcel</span>
                                : zoningStatus === "loading" ? <span>Loading…</span>
                                : zoningStatus === "found" && zones.length > 0 ? <div className="comparison-price-cell">
                                  <span>{zones.map((zone) => zone.code && !zone.name.toLowerCase().startsWith(zone.code.toLowerCase()) ? zone.code + " — " + zone.name : zone.name).join(", ")}</span>
                                </div>
                                : zoningStatus === "not-covered" ? <span>No mapped zoning</span>
                                : <span>Zoning unavailable</span>}
                              </td>;
                            })}
                          </tr>
                        </>
                      ) : null}
                      {visibleMarketMetrics.map((metric) => (
                        <tr key={metric.id}>
                          <th scope="row">{metric.shortLabel}</th>
                          {comparedAreas.map((area) => {
                            const key = comparisonItemKey(area);
                            const unitPrice = area.comparisonKind === "project" ? null : getUnitPriceEstimate(landPriceRows, area);
                            const landPrice = metric.id === "averageLandPricePerM2" ? unitPrice?.pricePerM2 ?? null : null;
                            const transaction = area.transactionEstimate;
                            const isPriceLeader = landPrice !== null && lowestComparisonPrice !== null && landPrice === lowestComparisonPrice;
                            return (
                              <td key={metric.id + "-" + key}>
                                {metric.id === "averageLandPricePerM2" ? (
                                  landPrice !== null ? (
                                    <div className="comparison-price-cell">
                                      <span>{new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(landPrice)} RWF/m²</span>
                                      {isPriceLeader ? (
                                        <span className="comparison-row-leader" aria-label="Lowest comparable price per square metre">
                                          <span aria-hidden="true">★</span> Lowest RWF/m²
                                        </span>
                                      ) : null}
                                      <small>{unitPrice?.explanation}</small>
                                    </div>
                                  ) : (
                                    <span>{area.comparisonKind === "project"
                                      ? "No verified project data"
                                      : unitPrice?.kind === "conflicting"
                                        ? "Conflicting reference values"
                                        : "No comparable price"}</span>
                                  )
                                ) : metric.id === "transactionVolume" ? (
                                  transaction?.estimate !== null && transaction?.estimate !== undefined ? (
                                    <div className="comparison-price-cell">
                                      <span>
                                        {transaction.status === "reported-current-month-unverified"
                                          ? new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(transaction.estimate) + "*"
                                          : "≈ " + new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(transaction.estimate)}
                                      </span>
                                      <small>
                                        {transaction.status === "reported-current-month-unverified"
                                          ? "User-reported current month; unverified"
                                          : transaction.status === "historical-monthly-baseline"
                                            ? "2023 annual count ÷ 12; historical baseline"
                                            : "Modelled from parcel-count share; not official"}
                                      </small>
                                    </div>
                                  ) : (
                                    <span>{area.comparisonKind === "project"
                                      ? "No verified project data"
                                      : area.level === "parcel"
                                        ? "Not applicable to a parcel"
                                        : transaction?.method ?? "Loading / no verified estimate"}</span>
                                  )
                                ) : (
                                  <span>{area.comparisonKind === "project" ? "No verified project data" : "Pending verified data"}</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="data-source-note">
                  The district land-price snapshot is populated where available.
                  Other metrics are pending validated data feeds; finer-level
                  prices are not inferred from district averages.
                </p>
                <button
                  className="comparison-clear"
                  onClick={() => {
                    setComparedAreas([]);
                    setComparisonFeedback("");
                  }}
                  type="button"
                >
                  Clear shortlist
                </button>
              </>
            )}
          </aside>
        ) : null}
      </section>
    </main>
  );
}
