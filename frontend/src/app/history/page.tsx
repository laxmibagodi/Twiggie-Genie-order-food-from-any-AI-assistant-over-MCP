"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, History, Terminal } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { API_BASE, apiFetch, Cart, Order, UserProfile } from "@/lib/api";
import { getDishPhoto } from "@/lib/photos";

const PHOTOS = ["/food/thali.jpg", "/food/dosa.jpg", "/food/paneer.jpg"];

export default function HistoryPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const tok = localStorage.getItem("twiggy_token");
    if (!tok) {
      router.push("/auth");
      return;
    }
    setToken(tok);
    Promise.all([
      apiFetch<UserProfile>("/api/auth/me", tok),
      apiFetch<Order[]>("/api/orders", tok),
    ])
      .then(([me, list]) => {
        setUser(me);
        setOrders(list);
      })
      .catch(() => router.push("/auth"));
  }, [router]);

  async function handleReorder(ord: Order) {
    if (!token) return;
    await apiFetch<Cart>("/api/cart", token, { method: "DELETE" });
    for (const it of ord.items) {
      await apiFetch<Cart>("/api/cart/items", token, {
        method: "POST",
        body: JSON.stringify({ dish_id: it.dish_id, quantity: it.quantity }),
      });
    }
    router.push("/chat");
  }

  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: `${API_BASE}/mcp`,
          headers: {
            Authorization: `Bearer ${token || "<YOUR_TOKEN>"}`,
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#050A07] text-[#F5F7F5]">
      <TopBar user={user} showNav />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8 lg:flex-row lg:items-start">
        {/* Left 65%: Past orders */}
        <section className="space-y-4 lg:w-[65%]">
          <div className="flex items-center justify-between">
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <History className="h-5 w-5 text-[#22C55E]" /> Order History
            </h1>
            <span className="text-xs text-[#8FA596]">
              {orders.length} past orders
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="tg-card p-8 text-center text-sm text-[#8FA596]">
              No past orders yet.
            </div>
          ) : (
            orders.map((ord) => {
              const photo = getDishPhoto(ord.items[0]?.name || "", undefined, ord.items[0]?.veg_type);
              return (
                <div
                  key={ord.order_id}
                  className="tg-card flex flex-wrap items-center justify-between gap-4 p-4"
                >
                  <div className="flex items-center gap-3.5">
                    {photo ? (
                      <img
                        src={photo}
                        alt={ord.restaurant_name}
                        className="h-14 w-14 shrink-0 rounded-xl border border-[#1B3325] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#1B3325] bg-gradient-to-br from-[#0C1510] to-[#1B3325] text-[10px] font-bold text-[#22C55E]">
                        ORDER
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-bold text-[#F5F7F5]">
                        {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                      </div>
                      <div className="mt-1 text-xs text-[#8FA596]">
                        {ord.order_id} • {ord.restaurant_name} • {ord.status}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-[#22C55E]">
                      ₹{ord.total_amount}
                    </span>
                    <button
                      onClick={() => handleReorder(ord)}
                      className="tg-btn rounded-lg px-3.5 py-1.5 text-xs"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Right 35%: Connect MCP */}
        <section className="lg:w-[35%]">
          <div className="tg-card flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Terminal className="h-4 w-4 text-[#22C55E]" /> Connect MCP
              </h2>
              <button
                onClick={() => {
                  if (token) {
                    navigator.clipboard.writeText(token);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }
                }}
                className="tg-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Token"}
              </button>
            </div>
            <p className="text-xs text-[#8FA596]">
              Paste into Claude Desktop, Cursor, or MCP Inspector:
            </p>
            <pre className="overflow-x-auto rounded-xl border border-[#1B3325] bg-[#050A07] p-3 font-mono text-[11px] text-[#22C55E]">
              {mcpConfig}
            </pre>
          </div>
        </section>
      </main>
    </div>
  );
}
