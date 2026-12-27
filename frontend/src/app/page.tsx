"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  User as UserIcon,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import {
  API_BASE,
  apiFetch,
  Cart,
  Order,
  OrderPreview,
  streamChat,
  ToolTraceItem,
  UserProfile,
} from "@/lib/api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools?: ToolTraceItem[];
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];
const ALLERGEN_OPTIONS = [
  "peanut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "tree_nut",
  "shellfish",
];
const ORDER_STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

const STARTERS = [
  "Order something spicy under ₹300 in 30 mins",
  "Get me a light Jain lunch",
  "Chicken biryani for two",
  "Something nice",
];

export default function TwiggyGeniePage() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart>({
    restaurant_id: null,
    restaurant_name: null,
    is_open: null,
    items: [],
    subtotal: 0,
    delivery_fee: 0,
    total_amount: 0,
    item_count: 0,
    eta_minutes: null,
  });
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Namaste! I'm **Genie**, your Twiggy AI food assistant. Tell me what you're craving (in English or Hinglish), and I'll handle diet, allergen, and budget checks before confirming your order.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<"quick" | "login" | "signup">("quick");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [listening, setListening] = useState(false);
  const [pendingHighValueAck, setPendingHighValueAck] = useState(false);

  // Quick / Signup form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("Aarav");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>(["peanut"]);
  const [budget, setBudget] = useState<string>("500");

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      setToken(saved);
      loadSession(saved);
    } else {
      setShowAuthModal(true);
    }
  }, []);

  // SSE live order tracking (G3)
  useEffect(() => {
    if (
      !token ||
      !activeOrder ||
      activeOrder.status === "DELIVERED" ||
      activeOrder.status === "CANCELLED"
    ) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const updated = await apiFetch<Order>(
          `/api/orders/${activeOrder.order_id}`,
          token
        );
        setActiveOrder(updated);
      } catch {
        // ignore polling blip
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [token, activeOrder?.order_id, activeOrder?.status]);

  async function loadSession(tok: string) {
    try {
      const [me, c, orders] = await Promise.all([
        apiFetch<UserProfile>("/api/auth/me", tok),
        apiFetch<Cart>("/api/cart", tok),
        apiFetch<Order[]>("/api/orders", tok),
      ]);
      setUser(me);
      setCart(c);
      if (orders.length > 0) setActiveOrder(orders[0]);
    } catch {
      localStorage.removeItem("twiggy_token");
      setToken(null);
      setShowAuthModal(true);
    }
  }

  async function handleQuickProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ token: string }>("/api/eval/token", null, {
        method: "POST",
        body: JSON.stringify({
          diet,
          allergens,
          city,
          budget: budget ? Number(budget) : 500,
        }),
      });
      localStorage.setItem("twiggy_token", res.token);
      setToken(res.token);
      await loadSession(res.token);
      setShowAuthModal(false);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const endpoint =
        authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const body =
        authMode === "login"
          ? { email, password }
          : {
              email,
              password,
              name,
              city,
              diet,
              allergens,
              default_budget: budget ? Number(budget) : null,
            };
      const res = await apiFetch<{ token: string; user: UserProfile }>(
        endpoint,
        null,
        { method: "POST", body: JSON.stringify(body) }
      );
      localStorage.setItem("twiggy_token", res.token);
      setToken(res.token);
      setUser(res.user);
      setShowAuthModal(false);
      await loadSession(res.token);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function sendMessage(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || !token || sending) return;

    setError(null);
    if (!textOverride) setInput("");

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
    };
    const assistantId = `a_${Date.now()}`;
    const history = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "", tools: [] },
    ]);
    setSending(true);

    try {
      await streamChat(
        token,
        {
          message: text,
          history,
          pending_high_value_ack: pendingHighValueAck,
        },
        {
          onTool: (tc) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, tools: [...(m.tools || []), tc] }
                  : m
              )
            );
          },
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + chunk } : m
              )
            );
          },
          onDone: (result) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: result.reply,
                      tools: result.tool_trace,
                    }
                  : m
              )
            );
            setCart(result.cart);
            if (result.preview) {
              setPreview(result.preview);
              setPendingHighValueAck(
                result.preview.requires_high_value_confirmation
              );
            }
            if (result.order) {
              setActiveOrder(result.order);
              setPreview(null);
              setPendingHighValueAck(false);
            }
            if (voiceOut && typeof window !== "undefined" && "speechSynthesis" in window) {
              const utter = new SpeechSynthesisUtterance(result.reply);
              window.speechSynthesis.cancel();
              window.speechSynthesis.speak(utter);
            }
          },
        }
      );
    } catch (err) {
      setError((err as Error).message);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: `Sorry, something went wrong: ${(err as Error).message}`,
              }
            : m
        )
      );
    } finally {
      setSending(false);
    }
  }

  function toggleVoiceInput() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input requires Chrome or Edge Web Speech API.");
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRec as any)();
    rec.lang = "en-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => {
      const transcript = e.results[0][0].transcript;
      setInput(transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function updateQty(dishId: string, qty: number) {
    if (!token) return;
    try {
      const updated = await apiFetch<Cart>(`/api/cart/items/${dishId}`, token, {
        method: "PATCH",
        body: JSON.stringify({ quantity: qty }),
      });
      setCart(updated);
      setPreview(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleClearCart() {
    if (!token) return;
    const updated = await apiFetch<Cart>("/api/cart", token, {
      method: "DELETE",
    });
    setCart(updated);
    setPreview(null);
  }

  async function handlePreviewClick() {
    if (!token) return;
    try {
      const p = await apiFetch<OrderPreview>("/api/orders/preview", token, {
        method: "POST",
      });
      setPreview(p);
      setPendingHighValueAck(p.requires_high_value_confirmation);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handlePlaceOrderClick() {
    if (!token || !preview) return;
    try {
      const ord = await apiFetch<Order>("/api/orders", token, {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          acknowledge_high_value: preview.requires_high_value_confirmation,
        }),
      });
      setActiveOrder(ord);
      setPreview(null);
      setPendingHighValueAck(false);
      setCart({
        restaurant_id: null,
        restaurant_name: null,
        is_open: null,
        items: [],
        subtotal: 0,
        delivery_fee: 0,
        total_amount: 0,
        item_count: 0,
        eta_minutes: null,
      });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCancelOrder() {
    if (!token || !activeOrder) return;
    try {
      const ord = await apiFetch<Order>(
        `/api/orders/${activeOrder.order_id}/cancel`,
        token,
        { method: "POST" }
      );
      setActiveOrder(ord);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const CartSidebarContent = (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-orange-400" />
          <h2 className="font-semibold text-white">Live Cart</h2>
          {cart.item_count > 0 && (
            <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-xs font-medium text-orange-300">
              {cart.item_count}
            </span>
          )}
        </div>
        {cart.items.length > 0 && (
          <button
            onClick={handleClearCart}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      {cart.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-400">
          <ChefHat className="mb-2 h-8 w-8 text-orange-500/50" />
          Your cart is empty. Ask Genie for spicy, Jain, or budget-friendly dishes!
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
          <div className="rounded-lg bg-white/5 px-3 py-2 text-xs text-slate-300">
            <div className="font-medium text-orange-300">
              {cart.restaurant_name}
            </div>
            {cart.eta_minutes && (
              <div className="mt-0.5 flex items-center gap-1 text-slate-400">
                <Clock className="h-3 w-3" /> Est. {cart.eta_minutes} mins
              </div>
            )}
          </div>

          {cart.items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#1b1f2e] p-3"
            >
              <div className="min-w-0 flex-1 pr-2">
                <div className="truncate text-sm font-medium text-white">
                  {item.name}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                  <span>₹{item.unit_price}</span>
                  <span>•</span>
                  <span className="uppercase">{item.veg_type}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                  className="rounded-lg border border-white/10 p-1 text-slate-300 hover:bg-white/10"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-5 text-center text-sm font-medium">
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                  className="rounded-lg border border-white/10 p-1 text-slate-300 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}

          <div className="mt-auto rounded-xl border border-white/10 bg-[#1b1f2e] p-3 text-sm">
            <div className="flex justify-between text-slate-400">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="mt-1 flex justify-between text-slate-400">
              <span>Delivery</span>
              <span className="text-emerald-400">FREE</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-white/10 pt-2 font-semibold text-white">
              <span>Total</span>
              <span className="text-orange-400">₹{cart.total_amount}</span>
            </div>
            {!preview && (
              <button
                onClick={handlePreviewClick}
                className="mt-3 w-full rounded-xl bg-orange-500 py-2 text-xs font-semibold text-white hover:bg-orange-600"
              >
                Preview Order
              </button>
            )}
          </div>
        </div>
      )}

      {preview && (
        <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-3.5 text-xs">
          <div className="flex items-center justify-between font-semibold text-orange-300">
            <span>Order Confirmation</span>
            <span className="font-mono text-[11px]">{preview.confirmation_id}</span>
          </div>
          {preview.warning && (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-500/15 p-2 text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{preview.warning}</span>
            </div>
          )}
          <button
            onClick={handlePlaceOrderClick}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 py-2 font-semibold text-white shadow-lg shadow-orange-500/20 hover:opacity-95"
          >
            {preview.requires_high_value_confirmation
              ? `Confirm High-Value Order (₹${preview.total_amount})`
              : `Yes, Place Order (₹${preview.total_amount})`}
          </button>
        </div>
      )}

      {activeOrder && (
        <div className="rounded-xl border border-white/10 bg-[#1b1f2e] p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">
              Order {activeOrder.order_id}
            </span>
            <span className="rounded-full bg-orange-500/20 px-2 py-0.5 font-medium text-orange-300">
              {activeOrder.status}
            </span>
          </div>
          <div className="mt-1 text-slate-400">
            {activeOrder.restaurant_name} • ₹{activeOrder.total_amount}
          </div>
          {activeOrder.status !== "CANCELLED" && (
            <div className="mt-3 flex items-center justify-between gap-1">
              {ORDER_STEPS.map((st, idx) => {
                const curIdx = ORDER_STEPS.indexOf(activeOrder.status);
                const done = idx <= curIdx;
                return (
                  <div key={st} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className={`h-1.5 w-full rounded-full ${
                        done ? "bg-orange-500" : "bg-white/10"
                      }`}
                    />
                    <span className="text-[9px] text-slate-400">
                      {st.split("_")[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {(activeOrder.status === "PLACED" ||
            activeOrder.status === "ACCEPTED") && (
            <button
              onClick={handleCancelOrder}
              className="mt-3 w-full rounded-lg border border-red-500/30 py-1.5 text-red-300 hover:bg-red-500/10"
            >
              Cancel Order
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d12] text-slate-100">
      {/* Header / Hero Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0d12]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-500/25">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Twiggy Genie
                </h1>
                <span className="rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 text-[10px] font-medium text-orange-300">
                  MCP Powered
                </span>
              </div>
              <p className="text-xs text-slate-400">
                120 restaurants • 3,000 dishes • Guardrails in code
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#131620] px-3 py-1.5 text-xs md:flex">
                <MapPin className="h-3.5 w-3.5 text-orange-400" />
                <span>{user.city}</span>
                <span className="text-slate-600">|</span>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span className="uppercase">{user.diet}</span>
                {user.allergens.length > 0 && (
                  <>
                    <span className="text-slate-600">|</span>
                    <span className="text-amber-300">
                      No {user.allergens.join(", ")}
                    </span>
                  </>
                )}
              </div>
            )}

            <button
              onClick={() => setVoiceOut((v) => !v)}
              title="Toggle voice replies"
              className="rounded-xl border border-white/10 bg-[#131620] p-2 text-slate-300 hover:bg-white/10"
            >
              {voiceOut ? (
                <Volume2 className="h-4 w-4 text-orange-400" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            <button
              onClick={() => setShowAuthModal(true)}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#131620] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <UserIcon className="h-3.5 w-3.5 text-orange-400" />
              <span>{user ? "Profile" : "Sign In"}</span>
            </button>

            <button
              onClick={() => setMobileCartOpen(true)}
              className="relative flex items-center gap-1.5 rounded-xl bg-orange-500 px-3 py-2 text-xs font-semibold text-white lg:hidden"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{cart.item_count}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Chat Column */}
        <section className="flex h-[calc(100vh-6.5rem)] flex-col rounded-2xl border border-white/10 bg-[#131620] lg:col-span-8">
          {error && (
            <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-200">
              <span>{error}</span>
              <button onClick={() => setError(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-orange-500 text-white"
                      : "border border-white/10 bg-[#1b1f2e] text-slate-100"
                  }`}
                >
                  {m.tools && m.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1">
                      {m.tools.map((tc, i) => (
                        <span
                          key={i}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] ${
                            tc.ok
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          <Wrench className="h-3 w-3" />
                          {tc.tool}
                          {tc.ok ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">
                    {m.content || (sending ? "Thinking..." : "")}
                  </div>
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Starter chips */}
          <div className="flex gap-2 overflow-x-auto border-t border-white/5 px-4 py-2">
            {STARTERS.map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                disabled={!token || sending}
                className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 hover:border-orange-500/50 hover:text-orange-300 disabled:opacity-40"
              >
                <Sparkles className="mr-1 inline h-3 w-3 text-orange-400" />
                {s}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-white/10 p-3"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`rounded-xl border border-white/10 p-2.5 ${
                listening
                  ? "bg-red-500/20 text-red-400"
                  : "bg-[#1b1f2e] text-slate-300 hover:bg-white/10"
              }`}
              title="Voice input"
            >
              {listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Genie: 'spicy veg under 300 in 30 mins' or 'yes'..."
              className="flex-1 rounded-xl border border-white/10 bg-[#1b1f2e] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!token || sending || !input.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </section>

        {/* Desktop Cart & Tracking Sidebar */}
        <aside className="hidden h-[calc(100vh-6.5rem)] rounded-2xl border border-white/10 bg-[#131620] p-4 lg:col-span-4 lg:block">
          {CartSidebarContent}
        </aside>
      </main>

      {/* Mobile Bottom Sheet Cart */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 lg:hidden">
          <div className="max-h-[85vh] w-full rounded-t-3xl border-t border-white/10 bg-[#131620] p-5">
            <div className="mb-3 flex justify-end">
              <button
                onClick={() => setMobileCartOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {CartSidebarContent}
          </div>
        </div>
      )}

      {/* Auth / Profile Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#131620] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Twiggy Genie Profile
              </h2>
              {token && (
                <button
                  onClick={() => setShowAuthModal(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Your diet, allergens, and budget are enforced in code on{" "}
              <code className="text-orange-300">{API_BASE}/mcp</code>.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#0b0d12] p-1 text-xs">
              {(["quick", "login", "signup"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setAuthMode(m)}
                  className={`rounded-lg py-1.5 font-medium capitalize ${
                    authMode === m
                      ? "bg-orange-500 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {m === "quick" ? "Quick Demo" : m}
                </button>
              ))}
            </div>

            {authMode === "quick" ? (
              <form onSubmit={handleQuickProfile} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400">City</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/10 bg-[#1b1f2e] px-3 py-2 text-sm text-white"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/10 bg-[#1b1f2e] px-3 py-2 text-sm text-white"
                    >
                      {DIETS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400">Allergens</label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          type="button"
                          key={a}
                          onClick={() =>
                            setAllergens((prev) =>
                              active
                                ? prev.filter((x) => x !== a)
                                : [...prev, a]
                            )
                          }
                          className={`rounded-full px-2.5 py-1 text-xs ${
                            active
                              ? "bg-orange-500 text-white"
                              : "border border-white/10 bg-[#1b1f2e] text-slate-300"
                          }`}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400">
                    Default Budget (₹)
                  </label>
                  <input
                    type="number"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#1b1f2e] px-3 py-2 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-orange-500 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
                >
                  Start Ordering with Genie
                </button>
              </form>
            ) : (
              <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
                {authMode === "signup" && (
                  <input
                    required
                    placeholder="Full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#1b1f2e] px-3 py-2 text-sm text-white"
                  />
                )}
                <input
                  required
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#1b1f2e] px-3 py-2 text-sm text-white"
                />
                <input
                  required
                  type="password"
                  placeholder="Password (min 6 chars)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#1b1f2e] px-3 py-2 text-sm text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-orange-500 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
                >
                  {authMode === "login" ? "Log In" : "Create Account"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
