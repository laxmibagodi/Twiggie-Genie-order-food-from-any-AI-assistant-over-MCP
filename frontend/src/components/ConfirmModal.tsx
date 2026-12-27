"use client";

import { Leaf, MapPin } from "lucide-react";
import { OrderPreview } from "@/lib/api";

interface ConfirmModalProps {
  preview: OrderPreview;
  highValueChecked: boolean;
  onToggleHighValue: (v: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
  placing?: boolean;
}

const PHOTOS = ["/food/thali.jpg", "/food/paneer.jpg", "/food/dosa.jpg"];

export function ConfirmModal({
  preview,
  highValueChecked,
  onToggleHighValue,
  onCancel,
  onConfirm,
  placing = false,
}: ConfirmModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <img
        src="/food/hero-biryani.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-md"
      />
      <div className="absolute inset-0 bg-[#050A07]/80 backdrop-blur-sm" />

      <div
        role="dialog"
        aria-modal="true"
        className="tg-card relative z-10 flex w-full max-w-lg flex-col gap-5 p-6 shadow-[0_0_48px_rgba(34,197,94,0.22)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#1B3325] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
              <Leaf className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#F5F7F5]">
                Confirm your order
              </h2>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#8FA596]">
                <MapPin className="h-3 w-3 text-[#22C55E]" />
                {preview.delivery_address} pe order bhej dein?
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 px-3 py-1 font-mono text-[11px] font-semibold text-[#22C55E]">
            5m • {preview.confirmation_id}
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          {preview.items.map((it, idx) => (
            <div
              key={it.dish_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#1B3325] bg-[#050A07] p-3"
            >
              <div className="flex items-center gap-3">
                <img
                  src={PHOTOS[idx % PHOTOS.length]}
                  alt={it.name}
                  className="h-12 w-12 shrink-0 rounded-lg border border-[#1B3325] object-cover"
                />
                <div>
                  <div className="text-sm font-semibold text-[#F5F7F5]">
                    {it.quantity} × {it.name}
                  </div>
                  <div className="text-xs text-[#8FA596]">
                    {it.veg_type.toUpperCase()} • Spice {it.spice_level}/5
                  </div>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-[#F5F7F5]">
                ₹{it.line_total}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-[#1B3325] bg-[#050A07] p-4 text-xs">
          <div className="flex justify-between text-[#8FA596]">
            <span>Subtotal ({preview.items.reduce((s, i) => s + i.quantity, 0)} items)</span>
            <span className="font-mono">₹{preview.subtotal}</span>
          </div>
          <div className="flex justify-between text-[#8FA596]">
            <span>Delivery & packaging</span>
            <span className="font-mono text-[#22C55E]">FREE</span>
          </div>
          <div className="flex justify-between border-t border-[#1B3325] pt-2 text-sm font-bold text-[#F5F7F5]">
            <span>Total Payable</span>
            <span className="font-mono text-[#22C55E]">₹{preview.total_amount}</span>
          </div>
        </div>

        {preview.requires_high_value_confirmation && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-3.5 text-xs text-[#F5F7F5]">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => onToggleHighValue(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#22C55E]"
            />
            <span>
              This order is above ₹2,000. I confirm the items, delivery address,
              and ₹{preview.total_amount} total.
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#1B3325] bg-[#050A07] px-4 py-2.5 text-xs font-semibold text-[#F5F7F5] hover:border-[#22C55E]"
          >
            Back to chat
          </button>
          <button
            type="button"
            disabled={placing}
            onClick={onConfirm}
            className="tg-btn rounded-xl px-6 py-2.5 text-xs disabled:opacity-50"
          >
            {placing ? "Placing..." : "Yes, place order"}
          </button>
        </div>
      </div>
    </div>
  );
}
