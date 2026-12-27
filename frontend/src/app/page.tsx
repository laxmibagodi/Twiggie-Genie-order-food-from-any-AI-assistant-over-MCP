"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  History,
  Languages,
  Leaf,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Sun,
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
  FeaturedDish,
  fetchFeaturedDishes,
  Order,
  OrderPreview,
  streamChat,
  ToolTraceItem,
  UserProfile,
} from "@/lib/api";

type Screen = "landing" | "auth" | "profile" | "chat" | "tracking" | "orders";
type ThemeMode = "light" | "dark";
type LangMode = "hinglish" | "en";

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
  { key: "peanut", label: "Peanut / Moongphali" },
  { key: "tree_nut", label: "Tree Nut / Kaju" },
  { key: "dairy", label: "Dairy / Doodh" },
  { key: "gluten", label: "Gluten / Gehun" },
  { key: "soy", label: "Soy" },
  { key: "egg", label: "Egg / Anda" },
  { key: "shellfish", label: "Shellfish / Jhinga" },
];
const ORDER_STEPS = [
  { key: "PLACED", label: "Placed", sub: "Order confirmed" },
  { key: "ACCEPTED", label: "Accepted", sub: "Kitchen verified" },
  { key: "PREPARING", label: "Preparing", sub: "Cooking fresh" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery", sub: "Partner assigned" },
  { key: "DELIVERED", label: "Delivered", sub: "Enjoy your meal" },
];

const FOOD_PHOTOS = [
  "/food/hero-bowl.png",
  "/food/paneer.jpg",
  "/food/thali.jpg",
  "/food/dosa.jpg",
];

const COPY = {
  hinglish: {
    heroLine1: "Aaj kya",
    heroLine2: "khaoge?",
    heroSub:
      "Bina allergy tension ke ghar jaisa garma-garam khana. Bas bolo ya type karo — Genie diet, budget aur delivery time sab check karega.",
    orderNow: "Order Now",
    askGenie: "Chat with Genie",
    totalOrder: "Total order",
    welcome:
      "Namaste! Main **Genie** hoon, aapka Twiggy AI food assistant. English, Hindi ya Hinglish mein bataiye kya khana hai — main diet, allergen aur budget check karke hi order preview dikhaunga.",
    chatPlaceholder: "Genie se pucho — teekha kam karein, moongphali mat daalna...",
    authTitle: "Aao, shuru karein",
    authSub: "Apna diet, address aur allergen profile save karne ke liye log in ya sign up karein.",
    profileTitle: "Apna food profile set karein",
    profileSub: "Genie har order mein aapke rules yaad rakhega — diet, allergens aur budget.",
  },
  en: {
    heroLine1: "Order your",
    heroLine2: "favourite Foods",
    heroSub:
      "Safe, fast ordering across 6 Indian cities. Say or type what you crave — Genie enforces your diet, allergens, and budget in code.",
    orderNow: "Order Now",
    askGenie: "Chat with Genie",
    totalOrder: "Total order",
    welcome:
      "Hello! I'm **Genie**, your Twiggy AI food assistant. Tell me what you're craving in English, Hindi, or Hinglish and I'll verify diet, allergens, and budget before previewing.",
    chatPlaceholder: "Ask Genie — spicy veg under ₹300, no peanuts...",
    authTitle: "Let's get started",
    authSub: "Log in or sign up to save your diet, address, and allergen profile.",
    profileTitle: "Set up your food profile",
    profileSub: "Genie remembers your diet, allergens, and default budget on every order.",
  },
};

export default function TwiggyGenieApp() {
  const [screen, setScreen] = useState<Screen>("landing");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [lang, setLang] = useState<LangMode>("hinglish");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [featured, setFeatured] = useState<FeaturedDish[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [heroQty, setHeroQty] = useState(1);

  // 3D mouse tilt state
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0 });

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
    { id: "welcome", role: "assistant", content: COPY.hinglish.welcome },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [pendingHighValueAck, setPendingHighValueAck] = useState(false);
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Voice state
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [listening, setListening] = useState(false);
  const [liveCaption, setLiveCaption] = useState("");
  const [noHindiVoiceNotice, setNoHindiVoiceNotice] = useState(false);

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

  // Theme init: saved choice -> system preference
  useEffect(() => {
    const savedTheme = localStorage.getItem("twiggy_theme") as ThemeMode | null;
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.setAttribute("data-theme", savedTheme);
    } else {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const sysTheme: ThemeMode = prefersDark ? "dark" : "light";
      setTheme(sysTheme);
      document.documentElement.setAttribute("data-theme", sysTheme);
    }
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("twiggy_theme", next);
    document.documentElement.setAttribute("data-theme", next);
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    fetchFeaturedDishes(city)
      .then((items) => setFeatured(items))
      .catch(() => {});
  }, [city]);

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      setToken(saved);
      loadSession(saved, false);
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

  function speakText(text: string) {
    if (voiceMuted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (voiceLang === "hi-IN") {
      const hasHindi = voices.some((v) => v.lang.toLowerCase().startsWith("hi"));
      setNoHindiVoiceNotice(!hasHindi);
    } else {
      setNoHindiVoiceNotice(false);
    }
    const utter = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ""));
    utter.lang = voiceLang;
    const matchVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(voiceLang.split("-")[0])
    );
    if (matchVoice) utter.voice = matchVoice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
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
    rec.lang = voiceLang;
    rec.interimResults = true;
    setListening(true);
    setLiveCaption("Listening...");
    rec.onresult = (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => {
      const last = e.results[e.results.length - 1];
      const transcript = last[0].transcript;
      setLiveCaption(transcript);
      if (last.isFinal) {
        setInput(transcript);
        setListening(false);
        setLiveCaption("");
      }
    };
    rec.onerror = () => {
      setListening(false);
      setLiveCaption("");
    };
    rec.onend = () => {
      setListening(false);
    };
    rec.start();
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

  function handleLogout() {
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
            speakText(result.reply);
          },
        }
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function addDishDirect(dishId: string, qty = 1, replaceCart = false) {
    if (!token) {
      setAuthTab("signup");
      setScreen("auth");
      return;
    }
    setError(null);
    try {
      const updated = await apiFetch<Cart>("/api/cart/items", token, {
        method: "POST",
        body: JSON.stringify({ dish_id: dishId, quantity: qty, replace_cart: replaceCart }),
      });
      setCart(updated);
      setPreview(null);
      setScreen("chat");
    } catch (err) {
      setError((err as Error).message);
      setScreen("chat");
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

  const t = COPY[lang];
  const isLight = theme === "light";
  const heroDish = featured[selectedIdx] || null;

  // Shared Top Navigation
  const TopNav = (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: isLight ? "rgba(255,255,255,0.9)" : "rgba(7,11,8,0.9)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setScreen("landing")}
            className="flex items-center gap-2.5 text-left"
          >
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-full ${
                isLight
                  ? "bg-amber-400 text-gray-900"
                  : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
              }`}
            >
              <Leaf className="h-4 w-4" />
            </div>
            <span className="text-lg font-extrabold tracking-tight">
              Twiggy Genie
            </span>
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {[
              { id: "landing" as const, label: "Home" },
              { id: "chat" as const, label: "Genie Chat" },
              { id: "tracking" as const, label: "Tracking" },
              { id: "orders" as const, label: "Orders & MCP" },
              ...(user ? [{ id: "profile" as const, label: "Profile" }] : []),
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  if (tab.id !== "landing" && !user) {
                    setScreen("auth");
                  } else {
                    setScreen(tab.id);
                  }
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  screen === tab.id
                    ? isLight
                      ? "bg-gray-900 text-white"
                      : "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLang((l) => (l === "hinglish" ? "en" : "hinglish"))}
            title="Switch Hinglish / English"
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{lang === "hinglish" ? "Hinglish" : "EN"}</span>
          </button>

          <button
            onClick={toggleTheme}
            title="Toggle Light / Dark theme"
            className="rounded-full border p-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-300" />}
          </button>

          <button
            onClick={() => {
              if (!user) setScreen("auth");
              else if (screen === "chat") setMobileCartOpen(true);
              else setScreen("chat");
            }}
            className="relative rounded-full border p-2"
            style={{ borderColor: "var(--border-subtle)" }}
            title="Cart"
          >
            <ShoppingBag className="h-4 w-4" />
            {cart.item_count > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                {cart.item_count}
              </span>
            )}
          </button>

          {user ? (
            <button
              onClick={handleLogout}
              title="Log out"
              className="rounded-full border p-2 text-red-500 hover:bg-red-500/10"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setAuthTab("signup");
                  setScreen("auth");
                }}
                className="hidden rounded-full border px-3.5 py-1.5 text-xs font-semibold sm:inline-block"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Sign in
              </button>
              <button
                onClick={() => {
                  setAuthTab("login");
                  setScreen("auth");
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                  isLight
                    ? "bg-amber-300 text-gray-900 hover:bg-amber-400"
                    : "bg-emerald-500 text-black hover:bg-emerald-400"
                }`}
              >
                Log in
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );

  // Screen 1: Landing Hero (Light & Dark 3D Reference Layout)
  if (screen === "landing") {
    return (
      <div
        className="relative min-h-screen overflow-hidden"
        onMouseMove={(e) => {
          const nx = (e.clientX / window.innerWidth - 0.5) * 2;
          const ny = (e.clientY / window.innerHeight - 0.5) * 2;
          setTilt({
            rx: -ny * 7,
            ry: nx * 7,
            px: nx * 12,
            py: ny * 12,
          });
        }}
      >
        {TopNav}

        {/* Right curved charcoal backdrop (Reference 1 Light / Reference 2 Dark) */}
        <div
          className="pointer-events-none absolute right-0 top-0 hidden h-full w-[42%] rounded-l-[45%] lg:block"
          style={{ backgroundColor: "var(--bg-curve)" }}
        />

        <main className="relative z-10 mx-auto max-w-7xl px-4 py-10 lg:py-14">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Column: Two-weight headline, price, stepper, CTA */}
            <div className="space-y-6 lg:col-span-6">
              <div
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold ${
                  isLight
                    ? "bg-amber-100 text-orange-700"
                    : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {user
                  ? `${user.diet.toUpperCase()} • ${user.city} • Guardrails Active`
                  : "120 Restaurants • 3,000 Dishes • MCP Ready"}
              </div>

              <h1 className="text-5xl leading-[1.08] tracking-tight sm:text-6xl">
                <span className="block font-extrabold">{t.heroLine1}</span>
                <span
                  className={`block font-light ${
                    isLight ? "text-gray-700" : "text-red-500 font-bold"
                  }`}
                >
                  {t.heroLine2}
                </span>
              </h1>

              <p className="max-w-lg text-sm leading-relaxed opacity-75">
                {t.heroSub}
              </p>

              <div className="flex items-baseline gap-3">
                <span className="text-sm opacity-70">{t.totalOrder} :</span>
                <span className="text-2xl font-extrabold">
                  ₹{heroDish ? heroDish.price * heroQty : 240 * heroQty}
                </span>
              </div>

              {/* Quantity Stepper + Primary Order Button + One-click Chat */}
              <div className="flex flex-wrap items-center gap-4">
                <div
                  className="inline-flex items-center gap-3 rounded-full border px-4 py-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    onClick={() => setHeroQty((q) => Math.max(1, q - 1))}
                    className="opacity-70 hover:opacity-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold">
                    {heroQty}
                  </span>
                  <button
                    onClick={() => setHeroQty((q) => Math.min(20, q + 1))}
                    className="opacity-70 hover:opacity-100"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  onClick={() => {
                    if (heroDish) addDishDirect(heroDish.id, heroQty);
                    else setScreen(user ? "chat" : "auth");
                  }}
                  className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold shadow-lg transition hover:scale-[1.02] ${
                    isLight
                      ? "bg-gray-900 text-white"
                      : "bg-red-500 text-white shadow-red-500/25"
                  }`}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {t.orderNow}
                </button>

                <button
                  onClick={() => setScreen(user ? "chat" : "auth")}
                  className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold transition ${
                    isLight
                      ? "border-gray-900/20 hover:bg-gray-100"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  }`}
                >
                  <MessageSquare className="h-4 w-4" />
                  {t.askGenie}
                </button>
              </div>
            </div>

            {/* Right Column: 3D Floating Food Bowl + Parallax Garnishes */}
            <div className="relative flex flex-col items-center justify-center lg:col-span-6">
              {/* Floating CSS garnishes with mouse parallax */}
              <span
                className="garnish-float pointer-events-none absolute -left-2 top-8 text-2xl sm:left-8"
                style={{ transform: `translate3d(${tilt.px}px, ${tilt.py}px, 0)` }}
              >
                🍅
              </span>
              <span
                className="garnish-float pointer-events-none absolute right-6 top-6 text-2xl"
                style={{ transform: `translate3d(${-tilt.px}px, ${tilt.py}px, 0)` }}
              >
                🌿
              </span>
              <span
                className="garnish-float pointer-events-none absolute bottom-14 right-4 text-2xl"
                style={{ transform: `translate3d(${tilt.px * 0.8}px, ${-tilt.py}px, 0)` }}
              >
                🌶️
              </span>

              <div
                className="bowl-float relative"
                style={{
                  transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                }}
              >
                <div className="bowl-shadow h-72 w-72 overflow-hidden rounded-full border-4 border-white/15 sm:h-88 sm:w-88">
                  <img
                    src={FOOD_PHOTOS[selectedIdx % FOOD_PHOTOS.length]}
                    alt={heroDish?.name || "Featured Dish"}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Floating Info Card below Bowl (Reference 1) */}
              {heroDish && (
                <div
                  className={`-mt-6 rounded-2xl px-6 py-4 shadow-xl ${
                    isLight
                      ? "bg-orange-500 text-white"
                      : "border border-emerald-500/30 bg-[#0f1612]/90 text-white backdrop-blur-md"
                  }`}
                >
                  <div className="flex items-center justify-between gap-6">
                    <span className="font-bold">{heroDish.name}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold">
                      <Star className="h-3.5 w-3.5 fill-current text-amber-300" />
                      {heroDish.rating}
                    </span>
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/80 px-3 py-1 text-xs text-white">
                    <Clock className="h-3 w-3" />
                    {heroDish.eta_minutes} mins • {heroDish.restaurant_name}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Dish Carousel (Real Dataset) */}
          <div className="mt-12 flex items-center gap-3">
            <button
              onClick={() =>
                setSelectedIdx((i) =>
                  featured.length ? (i - 1 + featured.length) % featured.length : 0
                )
              }
              className="rounded-full border p-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex flex-1 gap-4 overflow-x-auto py-2">
              {featured.map((item, idx) => {
                const active = idx === selectedIdx;
                const pillVars = ["var(--pill-bg-1)", "var(--pill-bg-2)", "var(--pill-bg-3)"];
                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedIdx(idx)}
                    style={{
                      backgroundColor: pillVars[idx % 3],
                      borderColor: active ? "var(--accent-highlight)" : "var(--border-subtle)",
                    }}
                    className={`card-lift flex min-w-[140px] flex-col items-center rounded-full border px-4 py-4 text-center ${
                      active ? "ring-2 ring-orange-400/50" : ""
                    }`}
                  >
                    <img
                      src={FOOD_PHOTOS[idx % FOOD_PHOTOS.length]}
                      alt={item.name}
                      className="h-14 w-14 rounded-full object-cover shadow"
                    />
                    <span className="mt-2 line-clamp-1 text-xs font-bold">
                      {item.name}
                    </span>
                    <span className="mt-0.5 text-xs font-semibold text-orange-500">
                      ₹{item.price}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() =>
                setSelectedIdx((i) =>
                  featured.length ? (i + 1) % featured.length : 0
                )
              }
              className="rounded-full border p-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Screen 2: Auth
  if (screen === "auth") {
    return (
      <div className="min-h-screen">
        {TopNav}
        <main className="mx-auto grid max-w-5xl gap-8 px-4 py-12 lg:grid-cols-2">
          <div
            className="overflow-hidden rounded-2xl border"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <img
              src="/images/twiggy_genie_storyboard.jpg"
              alt="Twiggy Genie Journey"
              className="h-64 w-full object-cover"
            />
            <div className="p-6">
              <span className="text-xs font-semibold text-emerald-500">
                Personalized Culinary Concierge
              </span>
              <h2 className="mt-2 text-2xl font-bold">
                Har craving ka hisaab, bina allergy tension ke.
              </h2>
              <p className="mt-2 text-sm opacity-75">
                Save your dietary rules, allergens, and budget once — then order across 6 cities with full guardrail protection.
              </p>
            </div>
          </div>

          <div
            className="rounded-2xl border p-6"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-2xl font-bold">{t.authTitle}</h2>
            <p className="mt-1 text-xs opacity-70">{t.authSub}</p>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border p-1 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
              {(["login", "signup"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setAuthTab(tab)}
                  className={`rounded-lg py-2 font-semibold capitalize ${
                    authTab === tab
                      ? isLight
                        ? "bg-gray-900 text-white"
                        : "bg-emerald-500 text-black"
                      : "opacity-60 hover:opacity-100"
                  }`}
                >
                  {tab === "login" ? "Log in" : "Sign up"}
                </button>
              ))}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {error}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
              {authTab === "signup" && (
                <div>
                  <label className="text-xs opacity-70">Full name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2.5 text-sm"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                </div>
              )}
              <div>
                <label className="text-xs opacity-70">Email address</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aarav@example.com"
                  className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2.5 text-sm"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>
              <div>
                <label className="text-xs opacity-70">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2.5 text-sm"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>
              <button
                type="submit"
                className={`mt-2 w-full rounded-xl py-2.5 text-sm font-bold ${
                  isLight ? "bg-gray-900 text-white" : "bg-red-500 text-white"
                }`}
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
      <div className="min-h-screen">
        {TopNav}
        <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-5 rounded-2xl border p-6 lg:col-span-8"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div>
              <h2 className="text-2xl font-bold">{t.profileTitle}</h2>
              <p className="mt-1 text-xs opacity-70">{t.profileSub}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-xs opacity-70">Delivery address</label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2 text-sm"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>
              <div>
                <label className="text-xs opacity-70">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2 text-sm"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c} className="text-black">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs opacity-70">Dietary preference</label>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {DIETS.map((d) => (
                  <button
                    type="button"
                    key={d.value}
                    onClick={() => setDiet(d.value)}
                    className={`rounded-xl border p-3 text-left transition ${
                      diet === d.value
                        ? "border-emerald-500 bg-emerald-500/15"
                        : "opacity-75 hover:opacity-100"
                    }`}
                    style={{ borderColor: diet === d.value ? undefined : "var(--border-subtle)" }}
                  >
                    <div className="text-sm font-bold">{d.label}</div>
                    <div className="mt-0.5 text-[11px] opacity-70">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs opacity-70">Allergens to strictly block (English & Hindi)</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALLERGEN_OPTIONS.map((a) => {
                  const active = allergens.includes(a.key);
                  return (
                    <button
                      type="button"
                      key={a.key}
                      onClick={() =>
                        setAllergens((prev) =>
                          active ? prev.filter((x) => x !== a.key) : [...prev, a.key]
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? "border-red-500/60 bg-red-500/15 text-red-400"
                          : "opacity-75"
                      }`}
                      style={{ borderColor: active ? undefined : "var(--border-subtle)" }}
                    >
                      {active ? `⚠ ${a.label}` : a.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="opacity-70">Default per-meal budget</span>
                <span className="font-bold text-emerald-500">₹{budget}</span>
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
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Skip for now
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-black hover:bg-emerald-400"
              >
                Save & start ordering
              </button>
            </div>
          </form>

          <div
            className="rounded-2xl border p-5 lg:col-span-4"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-500">
              Safe Match Preview
            </span>
            <h3 className="mt-3 text-base font-bold">Active Guardrail Summary</h3>
            <ul className="mt-3 space-y-2 text-xs opacity-80">
              <li>• City: <strong>{city}</strong></li>
              <li>• Diet lock: <strong className="uppercase text-emerald-500">{diet}</strong></li>
              <li>• Blocked allergens: <strong className="text-red-400">{allergens.join(", ") || "None"}</strong></li>
              <li>• Default budget: <strong className="text-emerald-500">₹{budget}</strong></li>
            </ul>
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
      <div className="min-h-screen">
        {TopNav}
        <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
          {!activeOrder ? (
            <div
              className="rounded-2xl border p-10 text-center"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
            >
              <Truck className="mx-auto h-10 w-10 text-emerald-500/60" />
              <h2 className="mt-3 text-lg font-semibold">No active order yet</h2>
              <button
                onClick={() => setScreen("chat")}
                className="mt-4 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-black"
              >
                Go to Chat
              </button>
            </div>
          ) : (
            <>
              <div
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-6"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                    Live Kitchen Update • {activeOrder.order_id}
                  </div>
                  <h2 className="mt-1 text-2xl font-bold">
                    {activeOrder.status === "CANCELLED"
                      ? "Order cancelled"
                      : activeOrder.status === "DELIVERED"
                      ? "Order delivered!"
                      : `Bas ${activeOrder.eta_minutes} min mein aa raha hai!`}
                  </h2>
                  <p className="mt-1 text-xs opacity-70">
                    {activeOrder.restaurant_name} • {activeOrder.delivery_address}
                  </p>
                </div>
                {(activeOrder.status === "PLACED" || activeOrder.status === "ACCEPTED") && (
                  <button
                    onClick={handleCancelOrder}
                    className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-400"
                  >
                    Cancel order
                  </button>
                )}
              </div>

              {activeOrder.status !== "CANCELLED" && (
                <div
                  className="rounded-2xl border p-5"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="mb-3 text-sm font-semibold">Delivery progress</div>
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
                              ? "border-emerald-500/30"
                              : "opacity-50"
                          }`}
                          style={{ borderColor: current || done ? undefined : "var(--border-subtle)" }}
                        >
                          <div className="text-xs font-bold">{st.label}</div>
                          <div className="mt-1 text-[11px] opacity-70">{st.sub}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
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
      <div className="min-h-screen">
        {TopNav}
        <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-12">
          <section className="space-y-4 lg:col-span-7">
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <History className="h-5 w-5 text-emerald-500" /> Order History
            </h2>
            {orders.length === 0 ? (
              <div
                className="rounded-2xl border p-8 text-center text-sm opacity-70"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
              >
                No past orders yet.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.order_id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
                >
                  <div>
                    <div className="text-sm font-semibold">
                      {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </div>
                    <div className="mt-1 text-xs opacity-70">
                      {ord.order_id} • {ord.restaurant_name} • {ord.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-emerald-500">₹{ord.total_amount}</span>
                    <button
                      onClick={() => handleReorder(ord)}
                      className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-400"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="lg:col-span-5">
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <Terminal className="h-4 w-4 text-emerald-500" /> MCP Token & Config
                </h3>
                <button
                  onClick={() => {
                    if (token) {
                      navigator.clipboard.writeText(token);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-bold text-black"
                >
                  {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedToken ? "Copied" : "Copy Token"}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-black/80 p-3 text-[11px] text-emerald-300">
                {mcpConfigJson}
              </pre>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // Screen 4, 5, 6: Main Chat & Live Cart + Order Preview Modal
  const CartPanel = (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-emerald-500" />
          <h2 className="font-bold">Live Cart</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
            {cart.item_count} items
          </span>
          {cart.items.length > 0 && (
            <button onClick={handleClearCart} className="text-red-400 hover:text-red-300">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {cart.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center text-xs opacity-70" style={{ borderColor: "var(--border-subtle)" }}>
          <ChefHat className="mb-2 h-8 w-8 text-emerald-500/60" />
          Your cart is empty. Ask Genie or click Add on any safe dish card!
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
          {cart.items.map((item) => (
            <div
              key={item.dish_id}
              className="flex items-center justify-between rounded-xl border p-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="min-w-0 flex-1 pr-2">
                <div className="truncate text-sm font-semibold">{item.name}</div>
                <div className="mt-0.5 text-xs opacity-70">
                  {cart.restaurant_name} • {cart.eta_minutes} min
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className="text-sm font-bold">₹{item.line_total}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                    className="rounded-md border p-1"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-4 text-center text-xs font-bold">{item.quantity}</span>
                  <button
                    onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                    className="rounded-md border p-1"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}

          <div className="mt-auto space-y-2 rounded-xl border p-3 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="flex justify-between opacity-75">
              <span>Item total</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between opacity-75">
              <span>Delivery</span>
              <span className="font-semibold text-emerald-500">FREE</span>
            </div>
            <div className="flex justify-between border-t pt-2 text-sm font-bold" style={{ borderColor: "var(--border-subtle)" }}>
              <span>To Pay</span>
              <span className="text-emerald-500">₹{cart.total_amount}</span>
            </div>
            <button
              onClick={handlePreviewClick}
              className={`mt-2 w-full rounded-xl py-2.5 text-xs font-bold ${
                isLight ? "bg-gray-900 text-white" : "bg-red-500 text-white"
              }`}
            >
              Preview & place order
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col">
      {TopNav}

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        <section
          className="flex h-[calc(100vh-6rem)] flex-col rounded-2xl border lg:col-span-8"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
        >
          {error && (
            <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-400">
              <span>{error}</span>
              <button onClick={() => setError(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {noHindiVoiceNotice && (
            <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-[11px] text-amber-400">
              No Hindi (hi-IN) speech voice found in this browser — using fallback voice.
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-500">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[88%] space-y-3 rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? isLight
                        ? "bg-gray-900 text-white"
                        : "bg-emerald-900/50 text-white ring-1 ring-emerald-500/30"
                      : "border"
                  }`}
                  style={{
                    borderColor: m.role === "assistant" ? "var(--border-subtle)" : undefined,
                  }}
                >
                  {m.tools && m.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tools.map((tc, idx) => (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                            tc.ok
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                              : "border-red-500/30 bg-red-500/10 text-red-400"
                          }`}
                        >
                          <Wrench className="h-3 w-3" />
                          {tc.tool}
                          {tc.ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.allergenBlocked && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
                      <div className="flex items-center gap-1.5 font-bold">
                        <ShieldAlert className="h-4 w-4" />
                        Blocked ({m.allergenBlocked.code})
                      </div>
                      <p className="mt-1">{m.allergenBlocked.message}</p>
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed">
                    {m.content || (sending ? "Thinking..." : "")}
                  </div>

                  {m.role === "assistant" && m.content && (
                    <button
                      onClick={() => speakText(m.content)}
                      className="inline-flex items-center gap-1 text-[11px] opacity-60 hover:opacity-100"
                    >
                      <RotateCcw className="h-3 w-3" /> Replay
                    </button>
                  )}

                  {m.dishCards && m.dishCards.length > 0 && (
                    <div className="grid gap-2.5 pt-1 sm:grid-cols-3">
                      {m.dishCards.slice(0, 3).map((d, idx) => (
                        <div
                          key={d.id}
                          className="card-lift flex flex-col justify-between rounded-xl border p-3 text-xs"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <div>
                            <img
                              src={FOOD_PHOTOS[(idx + 1) % FOOD_PHOTOS.length]}
                              alt={d.name}
                              className="mb-2 h-20 w-full rounded-lg object-cover"
                            />
                            <div className="flex items-center justify-between text-[11px] text-emerald-500">
                              <span className="uppercase">{d.veg_type}</span>
                              <span className="font-bold">₹{d.price}</span>
                            </div>
                            <div className="mt-1 font-bold">{d.name}</div>
                            <div className="mt-0.5 text-[11px] opacity-70">
                              {d.restaurant_name}
                            </div>
                          </div>
                          <button
                            onClick={() => addDishDirect(d.id, 1)}
                            className={`mt-2.5 w-full rounded-lg py-1.5 font-bold ${
                              isLight ? "bg-gray-900 text-white" : "bg-emerald-500 text-black"
                            }`}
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

          {liveCaption && (
            <div className="border-t px-4 py-1.5 text-xs text-emerald-500" style={{ borderColor: "var(--border-subtle)" }}>
              🎙 {liveCaption}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex flex-wrap items-center gap-2 border-t p-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setVoiceLang((v) => (v === "en-IN" ? "hi-IN" : "en-IN"))}
              className="rounded-xl border px-2.5 py-2 text-xs font-semibold"
              style={{ borderColor: "var(--border-subtle)" }}
              title="Voice language"
            >
              {voiceLang === "hi-IN" ? "HI" : "EN"}
            </button>
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`rounded-xl border p-2.5 ${listening ? "bg-red-500/20 text-red-400" : ""}`}
              style={{ borderColor: "var(--border-subtle)" }}
              title="Voice input"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setVoiceMuted((m) => !m)}
              className="rounded-xl border p-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
              title="Mute/Unmute voice output"
            >
              {voiceMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4 text-emerald-500" />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.chatPlaceholder}
              className="min-w-[180px] flex-1 rounded-xl border bg-transparent px-4 py-2.5 text-sm focus:outline-none"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <button
              type="submit"
              disabled={!token || sending || !input.trim()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50 ${
                isLight ? "bg-gray-900 text-white" : "bg-red-500 text-white"
              }`}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </section>

        <aside
          className="hidden h-[calc(100vh-6rem)] rounded-2xl border p-4 lg:col-span-4 lg:block"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
        >
          {CartPanel}
        </aside>
      </main>

      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 lg:hidden">
          <div
            className="max-h-[85vh] w-full rounded-t-3xl border-t p-5"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div className="mb-3 flex justify-end">
              <button onClick={() => setMobileCartOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {CartPanel}
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold">Confirm your order</h3>
                <p className="mt-0.5 flex items-center gap-1 text-xs opacity-70">
                  <MapPin className="h-3 w-3 text-emerald-500" />
                  {preview.delivery_address}
                </p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-500">
                {preview.confirmation_id}
              </span>
            </div>

            <div className="mt-4 space-y-2">
              {preview.items.map((it) => (
                <div
                  key={it.dish_id}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div>
                    <div className="font-bold">
                      {it.quantity} × {it.name}
                    </div>
                    <div className="text-[11px] opacity-70">
                      {it.veg_type.toUpperCase()} • Spice {it.spice_level}/5
                    </div>
                  </div>
                  <span className="font-bold">₹{it.line_total}</span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-between border-t pt-3 text-sm font-bold" style={{ borderColor: "var(--border-subtle)" }}>
              <span>Total Payable</span>
              <span className="text-emerald-500">₹{preview.total_amount}</span>
            </div>

            {preview.warning && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-400">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{preview.warning}</span>
              </div>
            )}

            {preview.requires_high_value_confirmation && (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={highValueChecked}
                  onChange={(e) => setHighValueChecked(e.target.checked)}
                  className="mt-0.5 accent-emerald-500"
                />
                <span>
                  This order is above ₹2,000. I confirm the items, delivery address, and ₹{preview.total_amount} total.
                </span>
              </label>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setPreview(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Back to chat
              </button>
              <button
                onClick={handlePlaceOrderClick}
                className={`rounded-xl px-5 py-2 text-xs font-bold ${
                  isLight ? "bg-gray-900 text-white" : "bg-red-500 text-white"
                }`}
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
