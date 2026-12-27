"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, Truck } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { apiFetch, Order, UserProfile } from "@/lib/api";

const ORDER_STEPS = [
  { key: "PLACED", label: "Placed", sub: "Order confirmed" },
  { key: "ACCEPTED", label: "Accepted", sub: "Kitchen verified" },
  { key: "PREPARING", label: "Preparing", sub: "Cooking fresh" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery", sub: "Partner assigned" },
  { key: "DELIVERED", label: "Delivered", sub: "Enjoy your meal" },
];

export default function TrackPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tok = localStorage.getItem("twiggy_token");
    if (!tok) {
      router.push("/auth");
      return;
    }
    apiFetch<UserProfile>("/api/auth/me", tok)
      .then(setUser)
      .catch(() => router.push("/auth"));

    apiFetch<Order[]>("/api/orders", tok)
      .then((list) => {
        const lastId = localStorage.getItem("twiggy_last_order_id");
        const match =
          (lastId && list.find((o) => o.order_id === lastId)) || list[0] || null;
        setOrder(match);
      })
      .catch(() => {});
  }, [router]);

  useEffect(() => {
    const tok = localStorage.getItem("twiggy_token");
    if (
      !tok ||
      !order ||
      order.status === "DELIVERED" ||
      order.status === "CANCELLED"
    )
      return;
    const timer = setInterval(() => {
      apiFetch<Order>(`/api/orders/${order.order_id}`, tok)
        .then(setOrder)
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [order?.order_id, order?.status]);

  async function handleCancel() {
    const tok = localStorage.getItem("twiggy_token");
    if (!tok || !order) return;
    setError(null);
    try {
      const updated = await apiFetch<Order>(
        `/api/orders/${order.order_id}/cancel`,
        tok,
        { method: "POST" }
      );
      setOrder(updated);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const curIdx = order
    ? ORDER_STEPS.findIndex((s) => s.key === order.status)
    : -1;

  return (
    <div className="flex min-h-screen flex-col bg-[#050A07] text-[#F5F7F5]">
      <TopBar user={user} showNav />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-6 py-8">
        {error && (
          <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-2 text-xs text-[#EF4444]">
            {error}
          </div>
        )}

        {!order ? (
          <div className="tg-card p-10 text-center">
            <Truck className="mx-auto h-10 w-10 text-[#22C55E]/60" />
            <h1 className="mt-3 text-lg font-bold">No active order yet</h1>
            <Link
              href="/chat"
              className="tg-btn mt-4 inline-block rounded-xl px-5 py-2.5 text-xs"
            >
              Order with Genie
            </Link>
          </div>
        ) : (
          <>
            {/* Banner with red cancel */}
            <div className="tg-card flex flex-wrap items-center justify-between gap-4 p-6">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#22C55E]">
                  Live Kitchen Update • {order.order_id}
                </div>
                <h1 className="mt-1 text-2xl font-bold text-[#F5F7F5]">
                  {order.status === "CANCELLED"
                    ? "Order cancelled"
                    : order.status === "DELIVERED"
                    ? "Order delivered!"
                    : `Bas ${order.eta_minutes} min mein aa raha hai!`}
                </h1>
                <p className="mt-1 text-xs text-[#8FA596]">
                  {order.restaurant_name} • {order.delivery_address}
                </p>
              </div>
              {(order.status === "PLACED" || order.status === "ACCEPTED") && (
                <button
                  onClick={handleCancel}
                  className="rounded-xl border border-[#EF4444] bg-[#EF4444]/15 px-4 py-2 text-xs font-bold text-[#EF4444] hover:bg-[#EF4444]/25"
                >
                  Cancel order
                </button>
              )}
            </div>

            {/* 5 status cards in a row, current one glowing */}
            {order.status !== "CANCELLED" && (
              <div className="tg-card p-5">
                <div className="mb-3 text-sm font-bold text-[#F5F7F5]">
                  Delivery progress
                </div>
                <div className="grid gap-3 sm:grid-cols-5">
                  {ORDER_STEPS.map((st, idx) => {
                    const done = idx <= curIdx;
                    const current = idx === curIdx;
                    return (
                      <div
                        key={st.key}
                        className={`rounded-xl border p-3.5 transition ${
                          current
                            ? "border-[#22C55E] bg-[#22C55E]/15 shadow-[0_0_24px_rgba(34,197,94,0.25)]"
                            : done
                            ? "border-[#22C55E]/40 bg-[#050A07]"
                            : "border-[#1B3325] bg-[#050A07] opacity-50"
                        }`}
                      >
                        <div className="text-xs font-bold text-[#F5F7F5]">
                          {st.label}
                        </div>
                        <div className="mt-1 text-[11px] text-[#8FA596]">
                          {st.sub}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Order summary and safety note below */}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="tg-card p-5 md:col-span-2">
                <div className="text-xs font-semibold text-[#8FA596]">
                  Order Summary
                </div>
                <div className="mt-3 space-y-2">
                  {order.items.map((it) => (
                    <div
                      key={it.dish_id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>
                        {it.quantity} × {it.name}
                      </span>
                      <span className="font-mono font-bold text-[#22C55E]">
                        ₹{it.line_total}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex justify-between border-t border-[#1B3325] pt-3 text-sm font-bold">
                  <span>Total Paid</span>
                  <span className="font-mono text-[#22C55E]">
                    ₹{order.total_amount}
                  </span>
                </div>
              </div>

              <div className="tg-card p-5 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#22C55E]">
                  <ShieldCheck className="h-4 w-4" /> Safety & Packing
                </div>
                <p className="mt-2 leading-relaxed text-[#8FA596]">
                  Verified against {user?.diet} diet and{" "}
                  {user?.allergens.length
                    ? `${user.allergens.join(", ")}-free`
                    : "all profile safety"}{" "}
                  checks.
                </p>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
