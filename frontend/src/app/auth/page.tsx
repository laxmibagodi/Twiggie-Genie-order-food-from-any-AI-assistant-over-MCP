"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { apiFetch, UserProfile } from "@/lib/api";

export default function AuthPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = tab === "login" ? "/api/auth/login" : "/api/auth/signup";
      const body =
        tab === "login"
          ? { email, password }
          : {
              name: name || "Twiggy User",
              email,
              password,
              city: "Bengaluru",
              diet: "veg",
              allergens: [],
              default_budget: 500,
            };
      const res = await apiFetch<{ token: string; user: UserProfile }>(
        endpoint,
        null,
        { method: "POST", body: JSON.stringify(body) }
      );
      localStorage.setItem("twiggy_token", res.token);
      router.push(tab === "signup" ? "/profile" : "/chat");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050A07] text-[#F5F7F5]">
      <TopBar rightBadge="Sign Up & Log In" />

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 px-6 py-10 lg:grid-cols-12">
        {/* Left: tall food photo with caption */}
        <div className="relative hidden min-h-[560px] flex-col justify-end overflow-hidden rounded-2xl border border-[#1B3325] p-8 lg:col-span-6 lg:flex">
          <img
            src="/food/thali.jpg"
            alt="Royal Indian Vegetarian Thali"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050A07] via-[#050A07]/60 to-transparent" />
          <div className="tg-card relative z-10 p-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#22C55E]">
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              Personalized Culinary Concierge
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#F5F7F5]">
              Har craving ka hisaab, bina allergy tension ke.
            </h2>
            <p className="mt-1.5 text-xs text-[#8FA596]">
              Save your dietary rules once — phir bas bolo aur mangwao across 6
              Indian cities.
            </p>
          </div>
        </div>

        {/* Right: Aao, shuru karein form */}
        <div className="flex justify-center lg:col-span-6">
          <div className="tg-card flex w-full max-w-md flex-col gap-6 p-8 shadow-[0_0_48px_rgba(34,197,94,0.12)]">
            <div className="text-center">
              <h1 className="text-3xl font-bold text-[#F5F7F5]">
                Aao, shuru karein
              </h1>
              <p className="mt-1.5 text-xs text-[#8FA596]">
                Log in or sign up to save your diet, address, aur allergen
                profile.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#1B3325] bg-[#050A07] p-1 text-xs">
              {(["login", "signup"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-lg py-2 font-bold ${
                    tab === t
                      ? "bg-[#22C55E] text-[#050A07]"
                      : "text-[#8FA596] hover:text-[#F5F7F5]"
                  }`}
                >
                  {t === "login" ? "Log in" : "Sign up"}
                </button>
              ))}
            </div>

            {error && (
              <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {tab === "signup" && (
                <label className="flex flex-col gap-1.5 text-xs">
                  <span className="text-[#F5F7F5]">Full name</span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="rounded-xl border border-[#1B3325] bg-[#050A07] px-3.5 py-2.5 text-sm text-[#F5F7F5] focus:border-[#22C55E] focus:outline-none"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="text-[#F5F7F5]">Email address</span>
                <div className="relative flex items-center">
                  <Mail className="absolute left-3.5 h-4 w-4 text-[#8FA596]" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav@example.com"
                    className="w-full rounded-xl border border-[#1B3325] bg-[#050A07] py-2.5 pl-10 pr-4 text-sm text-[#F5F7F5] focus:border-[#22C55E] focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="text-[#F5F7F5]">Password</span>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3.5 h-4 w-4 text-[#8FA596]" />
                  <input
                    required
                    type={showPw ? "text" : "password"}
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-[#1B3325] bg-[#050A07] py-2.5 pl-10 pr-10 text-sm text-[#F5F7F5] focus:border-[#22C55E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-3.5 text-[#8FA596] hover:text-[#F5F7F5]"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="tg-btn mt-2 w-full rounded-xl py-3 text-sm disabled:opacity-50"
              >
                {loading
                  ? "Please wait..."
                  : tab === "login"
                  ? "Log in to Genie"
                  : "Create account & set diet"}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
