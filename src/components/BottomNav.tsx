import { Link, useLocation } from "@tanstack/react-router";
import { Home, ListChecks, Bell, User, MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";

export function BottomNav() {
  const loc = useLocation();
  const { role } = useAuth();
  const { t } = useLanguage();
  const dashHref =
    role === "admin" ? "/admin" : role === "technician" ? "/technician" : "/customer";

  const items = [
    { to: "/", label: t("الرئيسية", "Home"), icon: Home, match: (p: string) => p === "/" },
    {
      to: dashHref,
      label: t("طلباتي", "My requests"),
      icon: ListChecks,
      match: (p: string) => p === dashHref,
    },
    {
      to: "/chats",
      label: t("المحادثات", "Chats"),
      icon: MessageCircle,
      match: (p: string) => p.startsWith("/chats") || p.startsWith("/chat/"),
    },
    {
      to: "/notifications",
      label: t("الإشعارات", "Notifications"),
      icon: Bell,
      match: (p: string) => p === "/notifications",
    },
    {
      to: "/account",
      label: t("الحساب", "Profile"),
      icon: User,
      match: (p: string) => p === "/account",
    },
  ];

  return (
    <nav
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-50 -translate-x-1/2 w-[min(94%,520px)]"
      aria-label={t("التنقل السفلي", "Bottom navigation")}
    >
      <div className="rounded-3xl px-2 py-2 flex items-center justify-around bg-card/90 backdrop-blur-xl border border-border shadow-[var(--shadow-elegant)]">
        {items.map((it) => {
          const active = it.match(loc.pathname);
          const Icon = it.icon;
          return (
            <Link
              key={it.to}
              to={it.to}
              className={`relative flex flex-col items-center gap-1 px-4 py-2 rounded-2xl text-[11px] transition-all duration-200 ${
                active
                  ? "text-white font-bold shadow-[var(--shadow-glow)]"
                  : "text-muted-foreground hover:text-primary hover:bg-secondary"
              }`}
              style={active ? { background: "var(--gradient-accent)" } : undefined}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 2} />
              <span>{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
