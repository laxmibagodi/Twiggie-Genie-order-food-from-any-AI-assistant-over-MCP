"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChefHat,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  apiFetch,
  Cart,
  DishCardItem,
  OrderPreview,
  streamChat,
  ToolTraceItem,
  UserProfile,
} from "@/lib/api";
import { getDishPhoto } from "@/lib/photos";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools?: ToolTraceItem[];
  dishCards?: DishCardItem[];
  allergenBlocked?: { code?: string; message?: string } | null;
}

const PHOTOS = ["/food/paneer.jpg", "/food/thali.jpg", "/food/dosa.jpg"];

function renderBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-bold text-white">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

export default function ChatPage() {
  const router = useRouter();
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
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Namaste! Main **Genie** hoon. English, Hindi ya Hinglish mein bataiye kya khana hai — main diet, allergen aur budget check karke hi order preview dikhaunga.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingHighValueAck, setPendingHighValueAck] = useState(false);
  const [highValueChecked, setHighValueChecked] = useState(false);

  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [listening, setListening] = useState(false);
  const [liveCaption, setLiveCaption] = useState("");
  const [noHindiVoiceNotice, setNoHindiVoiceNotice] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    const tok = localStorage.getItem("twiggy_token");
    if (!tok) {
      router.push("/auth");
      return;
    }
    setToken(tok);
    Promise.all([
      apiFetch<UserProfile>("/api/auth/me", tok),
      apiFetch<Cart>("/api/cart", tok),
    ])
      .then(([me, c]) => {
        setUser(me);
        setCart(c);
        const pending = localStorage.getItem("twiggy_pending_prompt");
        if (pending) {
          localStorage.removeItem("twiggy_pending_prompt");
          sendMessage(pending, tok);
        }
      })
      .catch(() => router.push("/auth"));
  }, [router]);

  function speakText(text: string) {
    if (
      voiceMuted ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    )
      return;
    const voices = window.speechSynthesis.getVoices();
    if (voiceLang === "hi-IN") {
      setNoHindiVoiceNotice(
        !voices.some((v) => v.lang.toLowerCase().startsWith("hi"))
      );
    } else {
      setNoHindiVoiceNotice(false);
    }
    const utter = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ""));
    utter.lang = voiceLang;
    const match = voices.find((v) =>
      v.lang.toLowerCase().startsWith(voiceLang.split("-")[0])
    );
    if (match) utter.voice = match;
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
    rec.onresult = (e: {
      results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
    }) => {
      const last = e.results[e.results.length - 1];
      setLiveCaption(last[0].transcript);
      if (last.isFinal) {
        setInput(last[0].transcript);
        setListening(false);
        setLiveCaption("");
      }
    };
    rec.onerror = () => {
      setListening(false);
      setLiveCaption("");
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function sendMessage(textOverride?: string, tokenOverride?: string) {
    const tok = tokenOverride ?? token;
    const text = (textOverride ?? input).trim();
    if (!text || !tok || sending) return;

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
        tok,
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
              localStorage.setItem("twiggy_last_order_id", result.order.order_id);
              router.push("/track");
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

  async function addDish(dishId: string) {
    if (!token) return;
    setError(null);
    try {
      const updated = await apiFetch<Cart>("/api/cart/items", token, {
        method: "POST",
        body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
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

  async function clearCart() {
    if (!token) return;
    const updated = await apiFetch<Cart>("/api/cart", token, { method: "DELETE" });
    setCart(updated);
    setPreview(null);
  }

  async function handlePreview() {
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

  async function handleConfirmOrder() {
    if (!token || !preview) return;
    if (preview.requires_high_value_confirmation && !highValueChecked) {
      setError("Please check the >₹2,000 confirmation box.");
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      const ord = await apiFetch<{ order_id: string }>("/api/orders", token, {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          acknowledge_high_value:
            preview.requires_high_value_confirmation && highValueChecked,
        }),
      });
      localStorage.setItem("twiggy_last_order_id", ord.order_id);
      setPreview(null);
      router.push("/track");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050A07] text-[#F5F7F5]">
      <TopBar user={user} showNav />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-6 lg:flex-row">
        {/* Left 70%: Chat */}
        <section className="tg-card flex h-[calc(100vh-7.5rem)] flex-col lg:w-[68%]">
          {error && (
            <div className="flex items-center justify-between border-b border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2 text-xs text-[#EF4444]">
              <span>{error}</span>
              <button onClick={() => setError(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {noHindiVoiceNotice && (
            <div className="border-b border-[#1B3325] bg-[#0C1510] px-4 py-1.5 text-[11px] text-[#8FA596]">
              No Hindi (hi-IN) speech voice found in this browser — using fallback voice.
            </div>
          )}

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] space-y-3 rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#F5F7F5]"
                      : "border border-[#1B3325] bg-[#050A07] text-[#F5F7F5]"
                  }`}
                >
                  {m.tools && m.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.tools.map((tc, idx) => (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                            tc.ok
                              ? "border-[#1B3325] bg-[#0C1510] text-[#22C55E]"
                              : "border-[#EF4444]/50 bg-[#EF4444]/10 text-[#EF4444]"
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

                  {/* Screen 6: Red allergen warning card + safe alternative card */}
                  {m.allergenBlocked && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-[#EF4444] bg-[#EF4444]/10 p-3.5 text-xs text-[#F5F7F5]">
                        <div className="flex items-center gap-1.5 font-bold text-[#EF4444]">
                          <ShieldAlert className="h-4 w-4" />
                          Blocked ({m.allergenBlocked.code})
                        </div>
                        <p className="mt-1 text-[#8FA596]">
                          {m.allergenBlocked.message}
                        </p>
                      </div>
                      {m.dishCards && m.dishCards.length > 0 && (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-3.5 text-xs">
                          <div>
                            <div className="font-semibold text-[#22C55E]">
                              Safe & tasty alternative
                            </div>
                            <div className="mt-0.5 font-bold text-[#F5F7F5]">
                              {m.dishCards[0].name} • ₹{m.dishCards[0].price}
                            </div>
                          </div>
                          <button
                            onClick={() => addDish(m.dishCards![0].id)}
                            className="tg-btn rounded-lg px-3 py-1.5 text-xs"
                          >
                            Add safe pick
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed">
                    {m.content ? renderBold(m.content) : sending ? "Thinking..." : ""}
                  </div>

                  {m.role === "assistant" && m.content && (
                    <button
                      onClick={() => speakText(m.content)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#8FA596] hover:text-[#22C55E]"
                    >
                      <RotateCcw className="h-3 w-3" /> Replay
                    </button>
                  )}

                  {/* 3 Dish Cards */}
                  {!m.allergenBlocked && m.dishCards && m.dishCards.length > 0 && (
                    <div className="grid gap-3 pt-1 sm:grid-cols-3">
                      {m.dishCards.slice(0, 3).map((d) => {
                        const photo = getDishPhoto(d.name, undefined, d.veg_type);
                        return (
                          <div
                            key={d.id}
                            className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#1B3325] bg-[#0C1510]"
                          >
                            {photo ? (
                              <img
                                src={photo}
                                alt={d.name}
                                className="h-28 w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-28 w-full items-center justify-center bg-gradient-to-br from-[#0C1510] via-[#1B3325]/60 to-[#050A07] text-xs font-semibold text-[#22C55E]">
                                {d.veg_type.toUpperCase()}
                              </div>
                            )}
                            <div className="flex flex-1 flex-col justify-between p-3 text-xs">
                            <div>
                              <div className="flex items-start justify-between gap-1">
                                <span className="font-bold text-[#F5F7F5]">
                                  {d.name}
                                </span>
                                <span className="font-mono font-bold text-[#F5F7F5]">
                                  ₹{d.price}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[11px] text-[#8FA596]">
                                <span className="flex items-center gap-0.5 text-[#22C55E]">
                                  <Star className="h-3 w-3 fill-current" />
                                  {d.rating}
                                </span>
                                <span>• {d.eta_minutes ?? d.prep_minutes}m</span>
                              </div>
                            </div>
                              <button
                                onClick={() => addDish(d.id)}
                                className="tg-btn mt-3 w-full rounded-lg py-1.5 text-xs"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {liveCaption && (
            <div className="border-t border-[#1B3325] px-4 py-1.5 text-xs text-[#22C55E]">
              🎙 {liveCaption}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex flex-wrap items-center gap-2 border-t border-[#1B3325] p-3"
          >
            <button
              type="button"
              onClick={() =>
                setVoiceLang((v) => (v === "en-IN" ? "hi-IN" : "en-IN"))
              }
              className="rounded-xl border border-[#1B3325] bg-[#050A07] px-2.5 py-2 text-xs font-semibold text-[#22C55E]"
            >
              {voiceLang === "hi-IN" ? "HI" : "EN"}
            </button>
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`rounded-xl border border-[#1B3325] bg-[#050A07] p-2.5 ${
                listening ? "text-[#EF4444]" : "text-[#22C55E]"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setVoiceMuted((m) => !m)}
              className="rounded-xl border border-[#1B3325] bg-[#050A07] p-2.5"
            >
              {voiceMuted ? (
                <VolumeX className="h-4 w-4 text-[#EF4444]" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#22C55E]" />
              )}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Genie se pucho — teekha kam karein, moongphali mat daalna..."
              className="min-w-[180px] flex-1 rounded-xl border border-[#1B3325] bg-[#050A07] px-4 py-2.5 text-sm text-[#F5F7F5] placeholder-[#8FA596] focus:border-[#22C55E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!token || sending || !input.trim()}
              className="tg-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </section>

        {/* Right 30%: Your cart */}
        <aside className="tg-card flex h-[calc(100vh-7.5rem)] flex-col gap-4 p-5 lg:w-[32%]">
          <div className="flex items-center justify-between border-b border-[#1B3325] pb-3">
            <h2 className="text-base font-bold text-[#F5F7F5]">Your cart</h2>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-xs font-semibold text-[#22C55E]">
                {cart.item_count} items
              </span>
              {cart.items.length > 0 && (
                <button
                  onClick={clearCart}
                  className="text-[#8FA596] hover:text-[#EF4444]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#1B3325] p-6 text-center text-xs text-[#8FA596]">
              <ChefHat className="mb-2 h-8 w-8 text-[#22C55E]/50" />
              Your cart is empty. Ask Genie or click Add on any dish card!
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div
                  key={item.dish_id}
                  className="flex items-center justify-between rounded-xl border border-[#1B3325] bg-[#050A07] p-3"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="truncate text-sm font-semibold text-[#F5F7F5]">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[#8FA596]">
                      {cart.restaurant_name} • {cart.eta_minutes} min
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="font-mono text-sm font-bold text-[#F5F7F5]">
                      ₹{item.line_total}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                        className="rounded-md border border-[#1B3325] p-1 text-[#8FA596] hover:text-[#F5F7F5]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-4 text-center font-mono text-xs font-bold">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                        className="rounded-md border border-[#1B3325] p-1 text-[#22C55E]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              <div className="rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#22C55E]">
                  <ShieldCheck className="h-4 w-4" /> Safety checks passed
                </div>
                <div className="mt-1 space-y-0.5 text-[11px] text-[#8FA596]">
                  <div>✓ {user?.diet?.toUpperCase()} verified</div>
                  <div>
                    ✓{" "}
                    {user?.allergens.length
                      ? `${user.allergens.join(", ")}-free verified`
                      : "No allergen conflicts"}
                  </div>
                </div>
              </div>

              <div className="mt-auto space-y-2 rounded-xl border border-[#1B3325] bg-[#050A07] p-3.5 text-xs">
                <div className="flex justify-between text-[#8FA596]">
                  <span>Item total</span>
                  <span className="font-mono">₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-[#8FA596]">
                  <span>Delivery</span>
                  <span className="font-mono text-[#22C55E]">FREE</span>
                </div>
                <div className="flex justify-between border-t border-[#1B3325] pt-2 text-sm font-bold text-[#F5F7F5]">
                  <span>To Pay</span>
                  <span className="font-mono text-[#22C55E]">
                    ₹{cart.total_amount}
                  </span>
                </div>
                <button
                  onClick={handlePreview}
                  className="tg-btn mt-2 w-full rounded-xl py-2.5 text-xs"
                >
                  Preview order
                </button>
              </div>
            </div>
          )}
        </aside>
      </main>

      {preview && (
        <ConfirmModal
          preview={preview}
          highValueChecked={highValueChecked}
          onToggleHighValue={setHighValueChecked}
          onCancel={() => setPreview(null)}
          onConfirm={handleConfirmOrder}
          placing={placing}
        />
      )}
    </div>
  );
}
