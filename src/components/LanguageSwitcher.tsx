import { Settings2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/hooks/useLanguage";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div className={`flex items-center ${compact ? "gap-1" : "gap-2"}`}>
      <Settings2
        className={`${compact ? "h-3.5 w-3.5" : "h-4 w-4"} text-muted-foreground`}
        aria-hidden="true"
      />
      {!compact && <span className="text-sm text-muted-foreground">{t("اللغة", "Language")}</span>}
      <Select
        value={language}
        onValueChange={(value) => {
          if (value === "ar" || value === "en") setLanguage(value);
        }}
      >
        <SelectTrigger
          className={compact ? "h-10 w-[82px] rounded-xl px-2" : "h-10 w-[130px] rounded-xl"}
          aria-label={t("اختيار اللغة", "Choose language")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ar">العربية</SelectItem>
          <SelectItem value="en">English</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
