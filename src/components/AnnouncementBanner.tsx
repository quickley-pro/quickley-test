import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Megaphone, X } from "lucide-react";

interface Announcement {
  id: string;
  message: string;
  created_at: string;
}

export function AnnouncementBanner() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    let mounted = true;
    supabase
      .from("announcements")
      .select("id, message, created_at")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(3)
      .then(({ data }) => {
        if (!mounted) return;
        setItems((data as Announcement[]) ?? []);
      });
    try {
      const raw = localStorage.getItem("dismissed_announcements");
      if (raw) setDismissed(new Set(JSON.parse(raw)));
    } catch {}
    return () => { mounted = false; };
  }, []);

  function dismiss(id: string) {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    try { localStorage.setItem("dismissed_announcements", JSON.stringify([...next])); } catch {}
  }

  const visible = items.filter(i => !dismissed.has(i.id));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      {visible.map(a => (
        <div key={a.id} className="flex items-start gap-3 rounded-2xl border border-cyber/30 bg-cyber/5 p-3 text-sm">
          <Megaphone className="h-5 w-5 shrink-0 text-cyber" />
          <p className="flex-1 whitespace-pre-wrap text-foreground">{a.message}</p>
          <button onClick={() => dismiss(a.id)} className="text-muted-foreground hover:text-foreground" aria-label="إغلاق">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
