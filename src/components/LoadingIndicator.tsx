import { useLanguage } from "@/hooks/useLanguage";

interface LoadingIndicatorProps {
  fullscreen?: boolean;
}

export function LoadingIndicator({ fullscreen = false }: LoadingIndicatorProps) {
  const { t } = useLanguage();

  return (
    <div
      className={`engezny-loader-container${fullscreen ? " engezny-loader-container--fullscreen" : ""}`}
      role="status"
      aria-label={t("جارٍ التحميل", "Loading")}
    >
      <svg className="engezny-loader" viewBox="0 0 320 120" aria-hidden="true">
        <g className="engezny-loader__pins">
          <path d="M120 32V22 M140 32V22 M160 32V22 M180 32V22 M200 32V22" />
          <path d="M120 88V98 M140 88V98 M160 88V98 M180 88V98 M200 88V98" />
          <path d="M110 46H100 M110 60H100 M110 74H100" />
          <path d="M210 46H220 M210 60H220 M210 74H220" />
        </g>
        <rect className="engezny-loader__chip" x="110" y="32" width="100" height="56" rx="18" />
        <path className="engezny-loader__trace engezny-loader__trace--yellow" d="M16 60H100L120 40H200L220 60H304" />
        <path className="engezny-loader__trace engezny-loader__trace--blue" d="M28 78H92L118 52H202L228 78H292" />
        <path className="engezny-loader__trace engezny-loader__trace--green" d="M28 42H88L112 66H208L232 42H292" />
        <path className="engezny-loader__trace engezny-loader__trace--purple" d="M16 96H82L112 72H208L238 96H304" />
        <path className="engezny-loader__trace engezny-loader__trace--red" d="M16 24H82L112 48H208L238 24H304" />
        <text className="engezny-loader__text" x="160" y="64" textAnchor="middle">
          QUICKLEY
        </text>
      </svg>
      <span className="sr-only">{t("جارٍ التحميل", "Loading")}</span>
    </div>
  );
}
