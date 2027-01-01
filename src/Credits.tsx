import { ArrowUpRight, BadgeCheck } from "lucide-react";
import { t } from "./language";

export function Profile() {
  const label = t(
    "GitHub-Profil von @wm87 öffnen (neuer Tab)",
    "Open @wm87’s GitHub profile (new tab)",
  );
  return (
    <a
      className="author-link"
      href="https://github.com/wm87"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
    >
      GitHub · @wm87 <ArrowUpRight aria-hidden="true" />
    </a>
  );
}

export function LicenseNotice() {
  return (
    <div className="usage-notice">
      <div>
        <a
          href={import.meta.env.BASE_URL + "license.txt"}
          target="_blank"
          rel="noopener noreferrer"
        >
          <BadgeCheck aria-hidden="true" />
          {t("Private Tests kostenlos", "Free for private testing")}
        </a>
        <span>
          {t(
            "Kommerzielle Nutzung nur mit einer kostenpflichtigen, schriftlich vereinbarten Lizenz.",
            "Commercial use requires a separate paid license agreed in writing.",
          )}
        </span>
      </div>
      <Profile />
    </div>
  );
}
