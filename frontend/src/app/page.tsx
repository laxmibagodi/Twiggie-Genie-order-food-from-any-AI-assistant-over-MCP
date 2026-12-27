"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  History,
  Leaf,
  Loader2,
  LogOut,
  MapPin,
  Mic,
  MicOff,
  Minus,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import {
  API_BASE,
  apiFetch,
  Cart,
  DishCardItem,
  Order,
  OrderPreview,
  streamChat,
  ToolTraceItem,
  UserProfile,
} from "@/lib/api";

type Screen = "landing" | "auth" | "profile" | "chat" | "tracking" | "orders";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools?: ToolTraceItem[];
  dishCards?: DishCardItem[];
  allergenBlocked?: { code?: string; message?: string } | null;
}

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  { value: "veg", label: "Veg", desc: "Pure vegetarian" },
  { value: "jain", label: "Jain", desc: "No onion, no garlic" },
  { value: "eggetarian", label: "Eggetarian", desc: "Veg + eggs" },
  { value: "nonveg", label: "Non-veg", desc: "All meats & seafood" },
];
const ALLERGEN_OPTIONS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];
const ORDER_STEPS = [
  { key: "PLACED", label: "Placed", sub: "Order confirmed" },
  { key: "ACCEPTED", label: "Accepted", sub: "Kitchen verified" },
  { key: "PREPARING", label: "Preparing", sub: "Cooking fresh" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery", sub: "Partner assigned" },
  { key: "DELIVERED", label: "Delivered", sub: "Enjoy your meal" },
];

const LANDING_CHIPS = [
  "Jain thali under ₹300",
  "Spicy veg under ₹300 in 30 mins",
  "Chicken biryani for two",
];

export default function TwiggyGenieApp() {
  const [screen, setScreen] = useState<Screen>("landing");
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
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Namaste! I'm **Genie**, your Twiggy AI food assistant. Tell me what you're craving in English or Hinglish, and I'll enforce your diet, allergen, and budget rules before confirming.",
    },
  ]);
  const [input, setInput] = useState("");
  const [landingPrompt, setLandingPrompt] = useState("Kuch teekha under ₹300, no peanuts");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [listening, setListening] = useState(false);
  const [pendingHighValueAck, setPendingHighValueAck] = useState(false);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Auth & Profile state
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("42 Indiranagar 100ft Road, Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>(["peanut"]);
  const [budget, setBudget] = useState<number>(450);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      setToken(saved);
      loadSession(saved, true);
    }
  }, []);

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
        setOrders((prev) =>
          prev.map((o) => (o.order_id === updated.order_id ? updated : o))
        );
      } catch {
        // ignore polling blip
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [token, activeOrder?.order_id, activeOrder?.status]);

  async function loadSession(tok: string, goToChat = false) {
    try {
      const [me, c, ordList] = await Promise.all([
        apiFetch<UserProfile>("/api/auth/me", tok),
        apiFetch<Cart>("/api/cart", tok),
        apiFetch<Order[]>("/api/orders", tok),
      ]);
      setUser(me);
      setCity(me.city);
      setAddress(me.address);
      setDiet(me.diet);
      setAllergens(me.allergens);
      setBudget(me.default_budget || 450);
      setCart(c);
      setOrders(ordList);
      if (ordList.length > 0) setActiveOrder(ordList[0]);
      if (goToChat) setScreen("chat");
    } catch {
      localStorage.removeItem("twiggy_token");
      setToken(null);
      setUser(null);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const endpoint = authTab === "login" ? "/api/auth/login" : "/api/auth/signup";
      const body =
        authTab === "login"
          ? { email, password }
          : {
              email,
              password,
              name: name || "Twiggy User",
              city,
              address,
              diet,
              allergens,
              default_budget: budget,
            };
      const res = await apiFetch<{ token: string; user: UserProfile }>(
        endpoint,
        null,
        { method: "POST", body: JSON.stringify(body) }
      );
      localStorage.setItem("twiggy_token", res.token);
      setToken(res.token);
      await loadSession(res.token, false);
      setScreen(authTab === "signup" ? "profile" : "chat");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      const updated = await apiFetch<UserProfile>("/api/auth/me", token, {
        method: "PATCH",
        body: JSON.stringify({
          city,
          address,
          diet,
          allergens,
          default_budget: budget,
        }),
      });
      setUser(updated);
      setScreen("chat");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleLogout() {
    localStorage.removeItem("twiggy_token");
    setToken(null);
    setUser(null);
    setPreview(null);
    setActiveOrder(null);
    setScreen("landing");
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
                      dishCards: result.dish_cards,
                      allergenBlocked: result.allergen_blocked,
                    }
                  : m
              )
            );
            setCart(result.cart);
            if (result.preview) {
              setPreview(result.preview);
              setHighValueChecked(false);
              setPendingHighValueAck(
                result.preview.requires_high_value_confirmation
              );
            }
            if (result.order) {
              setActiveOrder(result.order);
              setOrders((prev) => [result.order!, ...prev]);
              setPreview(null);
              setPendingHighValueAck(false);
              setScreen("tracking");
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
    } finally {
      setSending(false);
    }
  }

  async function addDishDirect(dishId: string, replaceCart = false) {
    if (!token) return;
    setError(null);
    try {
      const updated = await apiFetch<Cart>("/api/cart/items", token, {
        method: "POST",
        body: JSON.stringify({ dish_id: dishId, quantity: 1, replace_cart: replaceCart }),
      });
      setCart(updated);
      setPreview(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function updateQty(dishId: string, qty: number) {
    if (!token) return;
    setError(null);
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
    const updated = await apiFetch<Cart>("/api/cart", token, { method: "DELETE" });
    setCart(updated);
    setPreview(null);
  }

  async function handlePreviewClick() {
    if (!token) return;
    setError(null);
    try {
      const p = await apiFetch<OrderPreview>("/api/orders/preview", token, {
        method: "POST",
      });
      setPreview(p);
      setHighValueChecked(false);
      setPendingHighValueAck(p.requires_high_value_confirmation);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handlePlaceOrderClick() {
    if (!token || !preview) return;
    if (preview.requires_high_value_confirmation && !highValueChecked) {
      setError("Please check the >₹2,000 confirmation box before placing this order.");
      return;
    }
    setError(null);
    try {
      const ord = await apiFetch<Order>("/api/orders", token, {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          acknowledge_high_value: preview.requires_high_value_confirmation && highValueChecked,
        }),
      });
      setActiveOrder(ord);
      setOrders((prev) => [ord, ...prev]);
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
      setScreen("tracking");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCancelOrder() {
    if (!token || !activeOrder) return;
    setError(null);
    try {
      const ord = await apiFetch<Order>(
        `/api/orders/${activeOrder.order_id}/cancel`,
        token,
        { method: "POST" }
      );
      setActiveOrder(ord);
      setOrders((prev) =>
        prev.map((o) => (o.order_id === ord.order_id ? ord : o))
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleReorder(ord: Order) {
    if (!token) return;
    setError(null);
    try {
      await apiFetch<Cart>("/api/cart", token, { method: "DELETE" });
      for (const item of ord.items) {
        await apiFetch<Cart>("/api/cart/items", token, {
          method: "POST",
          body: JSON.stringify({ dish_id: item.dish_id, quantity: item.quantity }),
        });
      }
      const c = await apiFetch<Cart>("/api/cart", token);
      setCart(c);
      setScreen("chat");
    } catch (err) {
      setError((err as Error).message);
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
      setInput(e.results[0][0].transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  function handleLandingStart(promptText?: string) {
    if (promptText) setInput(promptText);
    if (token && user) {
      setScreen("chat");
      if (promptText) setTimeout(() => sendMessage(promptText), 50);
    } else {
      setAuthTab("signup");
      setScreen("auth");
    }
  }

  // Top Navigation Bar (authenticated workspace)
  const TopNav = (
    <header className="sticky top-0 z-30 border-b border-emerald-950/60 bg-[#080d0a]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setScreen(user ? "chat" : "landing")}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Leaf className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-white">
              Twiggy Genie
            </span>
          </button>

          {user && (
            <nav className="hidden items-center gap-1 md:flex">
              {(
                [
                  { id: "chat", label: "Chat" },
                  { id: "tracking", label: "Live Tracking" },
                  { id: "orders", label: "Orders & MCP" },
                  { id: "profile", label: "Profile" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setScreen(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    screen === tab.id
                      ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <div className="hidden items-center gap-2 rounded-full border border-emerald-500/25 bg-[#0f1612] px-3 py-1.5 text-xs text-emerald-300 sm:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="capitalize">{user.diet}</span>
                {user.allergens.length > 0 && (
                  <span>• No {user.allergens.join(", ")}</span>
                )}
                <span>• {user.city}</span>
              </div>
              <button
                onClick={() => setVoiceOut((v) => !v)}
                title="Toggle voice replies"
                className="rounded-lg border border-white/10 bg-[#0f1612] p-2 text-slate-300 hover:text-white"
              >
                {voiceOut ? (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
              <button
                onClick={handleLogout}
                title="Log out"
                className="rounded-lg border border-white/10 bg-[#0f1612] p-2 text-slate-400 hover:text-red-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
              {screen === "chat" && (
                <button
                  onClick={() => setMobileCartOpen(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-black lg:hidden"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{cart.item_count}</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  setAuthTab("login");
                  setScreen("auth");
                }}
                className="rounded-lg border border-white/15 px-4 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5"
              >
                Log in
              </button>
              <button
                onClick={() => {
                  setAuthTab("signup");
                  setScreen("auth");
                }}
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-black hover:bg-emerald-400"
              >
                Start with Genie
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );

  // Screen 1: Landing
  if (screen === "landing") {
    return (
      <div className="min-h-screen bg-[#080d0a] text-slate-100">
        {TopNav}
        <main className="mx-auto max-w-6xl px-4 py-12">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Allergen-Safe & Diet-Locked AI Ordering
              </div>
              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                Hungry? Just say it.
              </h1>
              <p className="max-w-xl text-base text-slate-400">
                Speak or type in English or Hinglish. Twiggy Genie searches 120
                restaurants and 3,000 dishes, blocks allergens in code, and
                never places an order without your explicit preview &ldquo;yes&rdquo;.
              </p>

              <div className="flex flex-col gap-2 rounded-2xl border border-emerald-500/25 bg-[#0f1612] p-2 sm:flex-row sm:items-center">
                <input
                  value={landingPrompt}
                  onChange={(e) => setLandingPrompt(e.target.value)}
                  className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none"
                />
                <button
                  onClick={() => handleLandingStart(landingPrompt)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400"
                >
                  Order with Genie <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Try saying:</span>
                {LANDING_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleLandingStart(chip)}
                    className="rounded-full border border-white/10 bg-[#0f1612] px-3 py-1 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-emerald-500/20 bg-[#0f1612] shadow-2xl shadow-emerald-950/50">
                <img
                  src="/images/landing_hero.png"
                  alt="Twiggy Genie Hero"
                  className="h-72 w-full object-cover"
                />
                <div className="border-t border-white/10 p-4 text-xs text-slate-300">
                  <div className="font-semibold text-emerald-400">
                    Peanut-free Verified • 120 Restaurants
                  </div>
                  <div className="mt-1 text-slate-400">
                    Streamable HTTP MCP server at <code className="text-emerald-300">/mcp</code>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-5">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h3 className="mt-3 font-semibold text-white">Hard Allergen Guard</h3>
              <p className="mt-1 text-xs text-slate-400">
                Blocks unsafe dishes and missing-allergen items in Python service code, not just prompts.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-5">
              <Clock className="h-5 w-5 text-emerald-400" />
              <h3 className="mt-3 font-semibold text-white">Live ETA & Tracking</h3>
              <p className="mt-1 text-xs text-slate-400">
                Prep time + Haversine travel ETA, plus real-time PLACED → DELIVERED status updates.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-5">
              <Terminal className="h-5 w-5 text-emerald-400" />
              <h3 className="mt-3 font-semibold text-white">MCP Ready</h3>
              <p className="mt-1 text-xs text-slate-400">
                Connect Claude Desktop, Cursor, or MCP Inspector with your personal Bearer token.
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Screen 2: Auth
  if (screen === "auth") {
    return (
      <div className="min-h-screen bg-[#080d0a] text-slate-100">
        {TopNav}
        <main className="mx-auto grid max-w-5xl gap-8 px-4 py-12 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-emerald-500/20 bg-[#0f1612]">
            <img
              src="/images/twiggy_genie_storyboard.jpg"
              alt="Twiggy Genie Journey"
              className="h-64 w-full object-cover"
            />
            <div className="p-6">
              <span className="text-xs font-medium text-emerald-400">
                Personalized Culinary Concierge
              </span>
              <h2 className="mt-2 text-2xl font-bold text-white">
                Har craving ka hisaab, bina allergy tension ke.
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Save your dietary rules, allergens, and budget once — then order across 6 cities with full guardrail protection.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/25 bg-[#0f1612] p-6">
            <h2 className="text-2xl font-bold text-white">Aao, shuru karein</h2>
            <p className="mt-1 text-xs text-slate-400">
              Log in or sign up to save your diet, address, and allergen profile.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#080d0a] p-1 text-xs">
              {(["login", "signup"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setAuthTab(tab)}
                  className={`rounded-lg py-2 font-semibold capitalize ${
                    authTab === tab
                      ? "bg-emerald-500 text-black"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {tab === "login" ? "Log in" : "Sign up"}
                </button>
              ))}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
              {authTab === "signup" && (
                <div>
                  <label className="text-xs text-slate-400">Full name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white"
                  />
                </div>
              )}
              <div>
                <label className="text-xs text-slate-400">Email address</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aarav.mehta@gmail.com"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="mt-2 w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400"
              >
                {authTab === "login" ? "Log in to Genie" : "Create account & set profile"}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // Screen 3: Profile Setup
  if (screen === "profile") {
    return (
      <div className="min-h-screen bg-[#080d0a] text-slate-100">
        {TopNav}
        <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-5 rounded-2xl border border-emerald-500/20 bg-[#0f1612] p-6 lg:col-span-8"
          >
            <div>
              <h2 className="text-2xl font-bold text-white">
                Set up your food profile
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Genie har order mein aapke rules yaad rakhega — diet, allergens aur default budget.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-400">Delivery address</label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2 text-sm text-white"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400">Dietary preference</label>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {DIETS.map((d) => (
                  <button
                    type="button"
                    key={d.value}
                    onClick={() => setDiet(d.value)}
                    className={`rounded-xl border p-3 text-left transition ${
                      diet === d.value
                        ? "border-emerald-500 bg-emerald-500/15 text-white"
                        : "border-white/10 bg-[#080d0a] text-slate-300 hover:border-white/25"
                    }`}
                  >
                    <div className="text-sm font-semibold">{d.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {d.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-400">
                  Allergens to strictly block
                </label>
                <span className="text-[11px] text-red-400">
                  Hard block active
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALLERGEN_OPTIONS.map((a) => {
                  const active = allergens.includes(a);
                  return (
                    <button
                      type="button"
                      key={a}
                      onClick={() =>
                        setAllergens((prev) =>
                          active ? prev.filter((x) => x !== a) : [...prev, a]
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize ${
                        active
                          ? "border-red-500/60 bg-red-500/15 text-red-200"
                          : "border-white/10 bg-[#080d0a] text-slate-300"
                      }`}
                    >
                      {active ? `⚠ ${a}` : a}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Default per-meal budget</span>
                <span className="font-semibold text-emerald-400">₹{budget}</span>
              </div>
              <input
                type="range"
                min={150}
                max={2500}
                step={50}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="mt-2 w-full accent-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setScreen("chat")}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                Skip for now
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
              >
                Save & start ordering
              </button>
            </div>
          </form>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-emerald-500/20 bg-[#0f1612] p-5">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                Safe Match Preview
              </span>
              <h3 className="mt-3 text-base font-bold text-white">
                Active Guardrail Summary
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                <li>• City: <strong className="text-white">{city}</strong></li>
                <li>• Diet lock: <strong className="uppercase text-emerald-400">{diet}</strong></li>
                <li>• Blocked allergens: <strong className="text-red-300">{allergens.join(", ") || "None"}</strong></li>
                <li>• Default budget: <strong className="text-emerald-400">₹{budget}</strong></li>
              </ul>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Screen 7: Live Tracking
  if (screen === "tracking") {
    const curIdx = activeOrder
      ? ORDER_STEPS.findIndex((s) => s.key === activeOrder.status)
      : -1;
    return (
      <div className="min-h-screen bg-[#080d0a] text-slate-100">
        {TopNav}
        <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
          {!activeOrder ? (
            <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-10 text-center">
              <Truck className="mx-auto h-10 w-10 text-emerald-400/60" />
              <h2 className="mt-3 text-lg font-semibold text-white">
                No active order yet
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Place an order from Chat to track live status here.
              </p>
              <button
                onClick={() => setScreen("chat")}
                className="mt-4 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-black"
              >
                Go to Chat
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/25 bg-[#0f1612] p-6">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Live Kitchen Update • {activeOrder.order_id}
                  </div>
                  <h2 className="mt-1 text-2xl font-bold text-white">
                    {activeOrder.status === "CANCELLED"
                      ? "Order cancelled"
                      : activeOrder.status === "DELIVERED"
                      ? "Order delivered!"
                      : `Bas ${activeOrder.eta_minutes} min mein aa raha hai!`}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {activeOrder.restaurant_name} • {activeOrder.delivery_address}
                  </p>
                </div>
                {(activeOrder.status === "PLACED" ||
                  activeOrder.status === "ACCEPTED") && (
                  <button
                    onClick={handleCancelOrder}
                    className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                  >
                    Cancel order
                  </button>
                )}
              </div>

              {activeOrder.status !== "CANCELLED" && (
                <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-5">
                  <div className="mb-3 text-sm font-semibold text-white">
                    Delivery progress
                  </div>
                  <div className="grid gap-3 sm:grid-cols-5">
                    {ORDER_STEPS.map((st, idx) => {
                      const done = idx <= curIdx;
                      const current = idx === curIdx;
                      return (
                        <div
                          key={st.key}
                          className={`rounded-xl border p-3 ${
                            current
                              ? "border-emerald-400 bg-emerald-500/15"
                              : done
                              ? "border-emerald-500/30 bg-[#080d0a]"
                              : "border-white/10 bg-[#080d0a] opacity-55"
                          }`}
                        >
                          <div className="text-xs font-semibold text-white">
                            {st.label}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            {st.sub}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-5 md:col-span-2">
                  <div className="text-xs font-semibold text-slate-400">Items</div>
                  <div className="mt-2 space-y-2">
                    {activeOrder.items.map((it) => (
                      <div
                        key={it.dish_id}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="text-white">
                          {it.quantity} × {it.name}
                        </span>
                        <span className="font-semibold text-emerald-400">
                          ₹{it.line_total}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex justify-between border-t border-white/10 pt-3 text-sm font-bold text-white">
                    <span>Total Paid</span>
                    <span className="text-emerald-400">
                      ₹{activeOrder.total_amount}
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-500/20 bg-[#0f1612] p-5 text-xs text-slate-300">
                  <div className="flex items-center gap-2 font-semibold text-emerald-400">
                    <ShieldCheck className="h-4 w-4" /> Safety & Packing
                  </div>
                  <p className="mt-2 text-slate-400">
                    Verified against {user?.diet} diet and{" "}
                    {user?.allergens.length
                      ? `allergen-free (${user.allergens.join(", ")})`
                      : "all profile checks"}
                    .
                  </p>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    );
  }

  // Screen 8: Orders & MCP Token Page
  if (screen === "orders") {
    const mcpConfigJson = JSON.stringify(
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
      <div className="min-h-screen bg-[#080d0a] text-slate-100">
        {TopNav}
        <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-12">
          <section className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-xl font-bold text-white">
                <History className="h-5 w-5 text-emerald-400" /> Order History
              </h2>
              <span className="text-xs text-slate-400">
                {orders.length} orders
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0f1612] p-8 text-center text-sm text-slate-400">
                No past orders yet.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.order_id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0f1612] p-4"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {ord.order_id} • {ord.restaurant_name} • {ord.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-emerald-400">
                      ₹{ord.total_amount}
                    </span>
                    <button
                      onClick={() => handleReorder(ord)}
                      className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-emerald-500/25 bg-[#0f1612] p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-white">
                  <Terminal className="h-4 w-4 text-emerald-400" /> MCP Token & Client Config
                </h3>
                <button
                  onClick={() => {
                    if (token) {
                      navigator.clipboard.writeText(token);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-black"
                >
                  {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedToken ? "Copied" : "Copy Token"}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Use this config in Claude Desktop, Cursor, or MCP Inspector:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-[#080d0a] p-3 text-[11px] text-emerald-300">
                {mcpConfigJson}
              </pre>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // Screen 4 & 5 & 6: Main Chat & Live Cart + Order Preview Modal
  const CartPanel = (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-emerald-400" />
          <h2 className="font-semibold text-white">Live Cart</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs text-emerald-300">
            {cart.item_count} items
          </span>
          {cart.items.length > 0 && (
            <button
              onClick={handleClearCart}
              className="text-xs text-slate-400 hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {cart.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
          <ChefHat className="mb-2 h-8 w-8 text-emerald-500/50" />
          Your cart is empty. Ask Genie or click &ldquo;+ Add&rdquo; on any safe dish card!
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
          {cart.items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080d0a] p-3"
            >
              <div className="min-w-0 flex-1 pr-2">
                <div className="truncate text-sm font-medium text-white">
                  {item.name}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {cart.restaurant_name} • {cart.eta_minutes} min
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className="text-sm font-semibold text-white">
                  ₹{item.line_total}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                    className="rounded-md border border-white/10 p-1 text-slate-300 hover:bg-white/10"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-4 text-center text-xs font-semibold">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                    className="rounded-md border border-white/10 p-1 text-slate-300 hover:bg-white/10"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> Safety checks passed
            </div>
            <div className="mt-1 space-y-0.5 text-[11px] text-emerald-200/80">
              <div>✓ {user?.diet?.toUpperCase()} verified</div>
              <div>
                ✓{" "}
                {user?.allergens.length
                  ? `${user.allergens.join(", ")}-free verified`
                  : "No allergen conflicts"}
              </div>
            </div>
          </div>

          <div className="mt-auto space-y-2 rounded-xl border border-white/10 bg-[#080d0a] p-3 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Item total</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Delivery & taxes</span>
              <span className="text-emerald-400">FREE</span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white">
              <span>To Pay</span>
              <span className="text-emerald-400">₹{cart.total_amount}</span>
            </div>
            <button
              onClick={handlePreviewClick}
              className="mt-2 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-semibold text-black hover:bg-emerald-400"
            >
              Preview & place order
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#080d0a] text-slate-100">
      {TopNav}

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        <section className="flex h-[calc(100vh-6rem)] flex-col rounded-2xl border border-white/10 bg-[#0f1612] lg:col-span-8">
          {error && (
            <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-200">
              <span>{error}</span>
              <button onClick={() => setError(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[88%] space-y-3 rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "bg-emerald-900/50 text-white ring-1 ring-emerald-500/30"
                      : "border border-white/10 bg-[#151e19] text-slate-100"
                  }`}
                >
                  {m.tools && m.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tools.map((tc, idx) => (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                            tc.ok
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              : "border-red-500/30 bg-red-500/10 text-red-300"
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

                  {m.allergenBlocked && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                      <div className="flex items-center gap-1.5 font-semibold text-red-300">
                        <ShieldAlert className="h-4 w-4" />
                        Blocked ({m.allergenBlocked.code})
                      </div>
                      <p className="mt-1">{m.allergenBlocked.message}</p>
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed">
                    {m.content || (sending ? "Thinking..." : "")}
                  </div>

                  {m.dishCards && m.dishCards.length > 0 && (
                    <div className="grid gap-2.5 pt-1 sm:grid-cols-3">
                      {m.dishCards.slice(0, 3).map((d) => (
                        <div
                          key={d.id}
                          className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#080d0a] p-3 text-xs"
                        >
                          <div>
                            <div className="flex items-center justify-between text-[11px] text-emerald-400">
                              <span className="uppercase">{d.veg_type}</span>
                              <span className="font-bold text-white">
                                ₹{d.price}
                              </span>
                            </div>
                            <div className="mt-1 font-semibold text-white">
                              {d.name}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {d.restaurant_name}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                              <span className="flex items-center gap-0.5 text-amber-300">
                                <Star className="h-3 w-3 fill-current" />{" "}
                                {d.rating}
                              </span>
                              <span>• {d.eta_minutes ?? d.prep_minutes}m</span>
                              <span>• Spice {d.spice_level}/5</span>
                            </div>
                          </div>
                          <button
                            onClick={() => addDishDirect(d.id)}
                            className="mt-2.5 w-full rounded-lg bg-emerald-500 py-1.5 font-semibold text-black hover:bg-emerald-400"
                          >
                            Add
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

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
                  : "bg-[#080d0a] text-slate-300 hover:text-white"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Genie se pucho — teekha kam karein, naan add karein..."
              className="flex-1 rounded-xl border border-white/10 bg-[#080d0a] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!token || sending || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>Send</span>
                  <Send className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>
        </section>

        <aside className="hidden h-[calc(100vh-6rem)] rounded-2xl border border-white/10 bg-[#0f1612] p-4 lg:col-span-4 lg:block">
          {CartPanel}
        </aside>
      </main>

      {/* Mobile Bottom Sheet Cart */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 lg:hidden">
          <div className="max-h-[85vh] w-full rounded-t-3xl border-t border-white/10 bg-[#0f1612] p-5">
            <div className="mb-3 flex justify-end">
              <button onClick={() => setMobileCartOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {CartPanel}
          </div>
        </div>
      )}

      {/* Screen 5: Order Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-emerald-500/35 bg-[#0f1612] p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Confirm your order
                </h3>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                  <MapPin className="h-3 w-3 text-emerald-400" />
                  {preview.delivery_address}
                </p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                {preview.confirmation_id}
              </span>
            </div>

            <div className="mt-4 space-y-2">
              {preview.items.map((it) => (
                <div
                  key={it.dish_id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080d0a] px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {it.quantity} × {it.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {it.veg_type.toUpperCase()} • Spice {it.spice_level}/5
                    </div>
                  </div>
                  <span className="font-semibold text-white">
                    ₹{it.line_total}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1.5 rounded-xl border border-white/10 bg-[#080d0a] p-3 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span>₹{preview.subtotal}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Delivery</span>
                <span className="text-emerald-400">FREE</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white">
                <span>Total Payable</span>
                <span className="text-emerald-400">
                  ₹{preview.total_amount}
                </span>
              </div>
            </div>

            {preview.warning && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{preview.warning}</span>
              </div>
            )}

            {preview.requires_high_value_confirmation && (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                <input
                  type="checkbox"
                  checked={highValueChecked}
                  onChange={(e) => setHighValueChecked(e.target.checked)}
                  className="mt-0.5 accent-emerald-500"
                />
                <span>
                  This order is above ₹2,000. I confirm the items, delivery
                  address, and ₹{preview.total_amount} total.
                </span>
              </label>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setPreview(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                Back to chat
              </button>
              <button
                onClick={handlePlaceOrderClick}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
              >
                Yes, place order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
