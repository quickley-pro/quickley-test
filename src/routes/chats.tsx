import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

import { MessageCircle, User } from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";

export const Route = createFileRoute("/chats")({
  component: ChatsList,
});

interface Row {
  job_id: string;
  job_title: string;
  other_id: string;
  other_name: string | null;
  last_body: string;
  last_at: string;
}

function ChatsList() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: msgs } = await supabase
        .from("messages")
        .select("job_id, sender_id, receiver_id, body, created_at")
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(500);

      // group by job + other user
      const seen = new Map<string, Row>();
      const otherIds = new Set<string>();
      const jobIds = new Set<string>();
      (msgs ?? []).forEach((m: any) => {
        const otherId = m.sender_id === user.id ? m.receiver_id : m.sender_id;
        const key = `${m.job_id}::${otherId}`;
        if (!seen.has(key)) {
          seen.set(key, {
            job_id: m.job_id,
            job_title: "",
            other_id: otherId,
            other_name: null,
            last_body: m.body,
            last_at: m.created_at,
          });
          otherIds.add(otherId);
          jobIds.add(m.job_id);
        }
      });

      if (otherIds.size) {
        const { data: profs } = await supabase.rpc("get_related_profile_names", {
          _profile_ids: Array.from(otherIds),
        });
        const pmap = new Map((profs ?? []).map((p: any) => [p.id, p.full_name]));
        seen.forEach((r) => {
          r.other_name = pmap.get(r.other_id) ?? null;
        });
      }
      if (jobIds.size) {
        const { data: jobs } = await supabase
          .from("jobs")
          .select("id, title")
          .in("id", Array.from(jobIds));
        const jmap = new Map((jobs ?? []).map((j: any) => [j.id, j.title]));
        seen.forEach((r) => {
          r.job_title = jmap.get(r.job_id) ?? "";
        });
      }

      setRows(Array.from(seen.values()));
      setLoading(false);
    })();
  }, [user]);

  if (!user) {
    return (
      <div className="p-6 text-center" dir={language === "ar" ? "rtl" : "ltr"}>
        {t("سجّل الدخول لعرض المحادثات", "Sign in to view your chats")}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-28" dir={language === "ar" ? "rtl" : "ltr"}>
      <header
        className="sticky top-[env(safe-area-inset-top)] z-40 px-4 py-3 text-white"
        style={{ background: "var(--gradient-accent)" }}
      >
        <h1 className="text-lg font-bold">{t("المحادثات", "Chats")}</h1>
      </header>
      <main className="p-3">
        {loading ? (
          <p className="text-center text-muted-foreground py-10">
            {t("جاري التحميل...", "Loading...")}
          </p>
        ) : rows.length === 0 ? (
          <div className="text-center text-muted-foreground py-16">
            <MessageCircle className="h-10 w-10 mx-auto mb-2 opacity-40" />
            <p>{t("لا توجد محادثات بعد", "No chats yet")}</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={`${r.job_id}-${r.other_id}`}>
                <Link
                  to="/chat/$jobId/$otherId"
                  params={{ jobId: r.job_id, otherId: r.other_id }}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-card border border-border hover:bg-muted/50 transition"
                >
                  <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <User className="h-6 w-6 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">
                      {r.other_name || t("مستخدم", "User")}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{r.last_body}</div>
                    {r.job_title && (
                      <div className="text-[11px] text-primary truncate">{r.job_title}</div>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
