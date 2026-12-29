import { useEffect, useState } from "react";
import { MonitorDown } from "lucide-react";
import { t } from "./language";
type InstallEvent = Event & { prompt: () => Promise<void> };
export function Pwa() {
  const [prompt, offer] = useState<InstallEvent>(),
    [ready, set] = useState(false);
  useEffect(() => {
    function install(e: Event) {
      e.preventDefault();
      offer(e as InstallEvent);
    }
    window.addEventListener("beforeinstallprompt", install);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register(import.meta.env.BASE_URL + "sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => set(true))
        .catch(() => set(false));
    }
    return () => window.removeEventListener("beforeinstallprompt", install);
  }, []);
  return (
    <button
      onClick={() => {
        if (prompt) {
          void prompt.prompt();
          offer(undefined);
        } else
          window.alert(
            ready
              ? t(
                  "Offline verfügbar. Zum Installieren im Browsermenü „App installieren“ oder „Zum Home-Bildschirm“ wählen.",
                  "Ready offline. Choose Install app or Add to Home Screen in your browser menu.",
                )
              : t(
                  "Offlinebetrieb benötigt den Produktionsbuild über HTTPS oder localhost und einen aktiven Service Worker.",
                  "Offline use requires a production build on HTTPS or localhost and an active service worker.",
                ),
          );
      }}
    >
      <MonitorDown />
      {prompt
        ? t("App installieren", "Install app")
        : ready
          ? t("Offline verfügbar", "Offline ready")
          : t("Offline & Installation", "Offline & install")}
    </button>
  );
}
