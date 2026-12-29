export let english =
  typeof document !== "undefined" &&
  localStorage.getItem("netkit.lang") === "en";
export function language(value: boolean) {
  english = value;
  document.documentElement.lang = value ? "en" : "de";
  document.title = value
    ? "NetKit – Network toolkit"
    : "NetKit – Netzwerkrechner";
  localStorage.setItem("netkit.lang", document.documentElement.lang);
}
export const t = (de: string, en: string) => (english ? en : de);
export const fmt = (n: number | bigint) =>
  n.toLocaleString(t("de-DE", "en-US"));
