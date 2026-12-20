import { Globe } from "lucide-react";
import { LANGUAGES, useLanguage, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  dark = false,
  className,
}: {
  dark?: boolean;
  className?: string;
}) {
  const { lang, setLang, hint } = useLanguage();
  return (
    <label
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 min-h-11 text-sm font-medium shrink-0",
        dark
          ? "bg-white/10 border-white/20 text-white"
          : "bg-background border-border text-foreground",
        className,
      )}
      title={hint("Language")}
    >
      <Globe size={16} aria-hidden className="shrink-0 opacity-85" />
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => setLang(e.target.value as Language)}
        className={cn(
          "bg-transparent border-0 p-0 pr-1 min-h-0 text-sm font-semibold focus:outline-none",
          dark ? "text-white [&_option]:text-foreground" : "text-foreground",
        )}
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}
