import { jsPDF } from "jspdf";
import font from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import { t } from "./language";
import type { Rows } from "./net";
export async function report(title: string, inputs: Rows, rows: Rows) {
  const doc = new jsPDF({
    unit: "mm",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  const data = new Uint8Array(await (await fetch(font)).arrayBuffer());
  let binary = "";
  for (let i = 0; i < data.length; i += 8192)
    binary += String.fromCharCode(...data.subarray(i, i + 8192));
  doc.addFileToVFS("Net.ttf", btoa(binary));
  doc.addFont("Net.ttf", "Net", "normal");
  doc.setFont("Net");
  doc.setProperties({ title: "NetKit | " + title, creator: "NetKit" });
  const stamp = new Date().toLocaleString(t("de-DE", "en-US"));
  let y = 0;
  function page() {
    if (y) doc.addPage();
    doc.setFillColor("#12192e").rect(0, 0, 210, 22, "F");
    doc.setTextColor("#ffffff").setFontSize(15).text("NetKit", 16, 14);
    doc.setFontSize(9).text(stamp, 194, 13, { align: "right" });
    doc.setTextColor("#19223e").setFontSize(17).text(title, 16, 36);
    y = 43;
  }
  function group(label: string, list: Rows) {
    if (!list.length) return;
    function head() {
      if (y > 248) page();
      doc.setFillColor("#6054ea").rect(16, y, 178, 10, "F");
      doc
        .setTextColor("#ffffff")
        .setFontSize(10)
        .text(label, 19, y + 6.6);
      y += 10;
    }
    head();
    list.forEach(([k, v], i) => {
      doc.setFontSize(9);
      const l: string[] = doc.splitTextToSize(k, 57),
        r: string[] = doc.splitTextToSize(v, 107);
      const len = Math.max(l.length, r.length, 1);
      for (let j = 0; j < len;) {
        if (y + 10 > 275 || (!j && len < 38 && y + len * 5 + 5 > 275)) {
          page();
          head();
          doc.setFontSize(9);
        }
        const n = Math.min(len - j, Math.floor((275 - y - 5) / 5));
        doc
          .setFillColor(i % 2 ? "#ffffff" : "#f1f4fb")
          .rect(16, y, 178, n * 5 + 5, "F");
        for (let z = 0; z < n; z++) {
          doc.setTextColor("#475774").text(l[j + z] || "", 19, y + 6 + z * 5);
          doc.setTextColor("#141e39").text(r[j + z] || "", 82, y + 6 + z * 5);
        }
        y += n * 5 + 5;
        j += n;
      }
    });
    y += 6;
  }
  page();
  group(t("Eingaben", "Inputs"), inputs);
  group(t("Netzwerkdokumentation", "Network documentation"), rows);
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i);
    doc.setDrawColor("#d2d7e5").line(16, 281, 194, 281);
    doc
      .setFontSize(8)
      .setTextColor("#54617a")
      .text("NetKit   /   " + t("Lokal erstellt", "Generated locally"), 16, 288)
      .text(i + " / " + doc.getNumberOfPages(), 194, 288, { align: "right" });
  }
  return doc.output("blob");
}
