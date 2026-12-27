"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Leaf, LogOut } from "lucide-react";
import { UserProfile } from "@/lib/api";

interface TopBarProps {
  user?: UserProfile | null;
  rightBadge?: string;
  showNav?: boolean;
}

export function TopBar({ user, rightBadge, showNav = false }: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();

  function handleLogout() {
    localStorage.removeItem("twiggy_token");
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#1B3325] bg-[#050A07]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#22C55E]/40 bg-[#0C1510] text-[#22C55E] shadow-[0_0_16px_rgba(34,197,94,0.22)]">
              <Leaf className="h-4 w-4" />
            </span>
            <span className="text-base font-bold tracking-tight text-[#F5F7F5]">
              Twiggy Genie
            </span>
          </Link>

          {showNav && (
            <nav className="hidden items-center gap-1.5 md:flex">
              {[
                { href: "/chat", label: "Chat" },
                { href: "/track", label: "Live Tracking" },
                { href: "/history", label: "Orders & MCP" },
                { href: "/profile", label: "Profile" },
              ].map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#22C55E]/15 text-[#22C55E] ring-1 ring-[#22C55E]/40"
                        : "text-[#8FA596] hover:text-[#F5F7F5]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-3">
          {rightBadge && (
            <span className="hidden items-center gap-2 rounded-full border border-[#1B3325] bg-[#0C1510] px-3 py-1 text-xs text-[#8FA596] sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              {rightBadge}
            </span>
          )}

          {user ? (
            <>
              <span className="hidden items-center gap-1.5 rounded-full border border-[#1B3325] bg-[#0C1510] px-3 py-1 text-xs text-[#22C55E] sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                <span className="capitalize">{user.diet}</span>
                {user.allergens.length > 0 && (
                  <span>• No {user.allergens.join(", ")}</span>
                )}
                <span>• {user.city}</span>
              </span>
              <button
                onClick={handleLogout}
                title="Log out"
                className="rounded-lg border border-[#1B3325] bg-[#0C1510] p-2 text-[#8FA596] hover:border-[#EF4444]/50 hover:text-[#EF4444]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                href="/auth"
                className="rounded-lg border border-[#1B3325] bg-[#0C1510] px-4 py-2 text-xs font-semibold text-[#F5F7F5] hover:border-[#22C55E]"
              >
                Log in
              </Link>
              <Link
                href="/chat"
                className="tg-btn rounded-lg px-4 py-2 text-xs"
              >
                Order with Genie
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
