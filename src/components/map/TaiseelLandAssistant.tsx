"use client";

import { useEffect, useRef, useState, type PointerEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, ChevronRight, Grip, MapPin, Sparkles, X } from "lucide-react";
import type { SelectedArea } from "@/components/map/MapView";
import styles from "./taiseel-land-assistant.module.css";

type Props = {
  parcel: SelectedArea;
  estimatedValueRwf: number | null;
  askingPriceRwf: number | null;
};

function money(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return "Not available";
  return new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(value) + " RWF";
}

export function TaiseelLandAssistant({ parcel, estimatedValueRwf, askingPriceRwf }: Props) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const parcelLabel = [parcel.name, parcel.cell, parcel.sector, parcel.district].filter(Boolean).join(", ");
  const zoning = parcel.zoning?.map((z) => [z.code, z.name].filter(Boolean).join(" ")).filter(Boolean).join(", ") || "Not verified";
  const isParcel = parcel.level === "parcel";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(max-width: 700px)").matches || (event.target as HTMLElement).closest("button")) return;
    const rect = dialogRef.current?.getBoundingClientRect();
    if (!rect) return;
    drag.current = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const width = dialogRef.current?.offsetWidth ?? 520;
    const height = dialogRef.current?.offsetHeight ?? 620;
    const x = Math.max(12, Math.min(window.innerWidth - width - 12, drag.current.left + event.clientX - drag.current.x));
    const y = Math.max(12, Math.min(window.innerHeight - height - 12, drag.current.top + event.clientY - drag.current.y));
    setPosition({ x, y });
  };

  const stopDrag = () => { drag.current = null; };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) return;
    setNotice("The parcel details are attached. Taiseel AI's answer service is not connected in this build yet.");
  };

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => { setOpen(true); setNotice(""); }}>
        <span className={styles.spark}><Sparkles size={17} /></span>
        <span className={styles.triggerText}>
          <strong>Ask Taiseel about this land</strong>
          <small>Ask about price, zoning, access and buyer checks</small>
        </span>
        <ChevronRight size={18} className={styles.chevron} />
      </button>
      {open && typeof document !== "undefined" ? createPortal(
        <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section
            aria-label="Ask Taiseel about this land"
            aria-modal="true"
            className={styles.dialog}
            ref={dialogRef}
            role="dialog"
            style={position ? { left: position.x, top: position.y, transform: "none" } : undefined}
          >
            <div className={styles.header} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}>
              <div className={styles.brandMark}><Sparkles size={17} /></div>
              <div className={styles.heading}><strong>Taiseel AI</strong><small>Land intelligence assistant</small></div>
              <span className={styles.dragHint}><Grip size={16} /></span>
              <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close Taiseel AI"><X size={18} /></button>
            </div>
            <div className={styles.content}>
              <div className={styles.intro}>
                <span className={styles.eyebrow}>YOUR SELECTED LAND</span>
                <strong>{parcelLabel || "Selected parcel"}</strong>
                <small><MapPin size={13} /> {[parcel.cell, parcel.sector, parcel.district].filter(Boolean).join(" · ") || "Location details unavailable"}</small>
                <div className={styles.facts}>
                  <div><small>Parcel size</small><b>{parcel.parcelSizeM2 ? new Intl.NumberFormat("en-RW").format(parcel.parcelSizeM2) + " m²" : "Not available"}</b></div>
                  <div><small>Estimated value</small><b>{money(estimatedValueRwf)}</b></div>
                  <div><small>Asking price</small><b>{money(askingPriceRwf)}</b></div>
                  <div><small>Zoning</small><b>{zoning}</b></div>
                </div>
                {!isParcel && <p className={styles.caveat}>This selection is an area, not an individually mapped parcel. Parcel-level conclusions are not available.</p>}
              </div>
              <div className={styles.welcome}>
                <div className={styles.assistantIcon}><Sparkles size={15} /></div>
                <div><strong>What would you like to know?</strong><p>Taiseel can use the selected land details as context for your question.</p></div>
              </div>
              <div className={styles.prompts}>
                {["Is this land fairly priced?", "What does its zoning allow?", "What should I verify before buying?"].map((prompt) => (
                  <button key={prompt} type="button" onClick={() => setMessage(prompt)}>{prompt}<ChevronRight size={14} /></button>
                ))}
              </div>
              {notice && <p className={styles.notice} role="status">{notice}</p>}
            </div>
            <form className={styles.composer} onSubmit={submit}>
              <textarea aria-label="Ask Taiseel a question" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ask anything about this land…" rows={2} />
              <button type="submit" disabled={!message.trim()} aria-label="Send question"><ArrowUp size={18} /></button>
            </form>
            <p className={styles.footer}>Land data shown here comes from the selected parcel record. Estimates are not legal or valuation advice.</p>
          </section>
        </div>,
        document.body
      ) : null}
    </>
  );
}
