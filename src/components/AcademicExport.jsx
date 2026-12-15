import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import html2canvas from "html2canvas";
import { PDFDocument } from "pdf-lib";
import AcademicCard from "./AcademicCard";

export async function exportResults(base, rows, mode, preview) {
  const host = document.createElement("div");
  host.className = "academic-export";
  document.body.append(host);
  const root = createRoot(host);
  const files = {};
  let doc = await PDFDocument.create();
  try {
    const step = mode === "class" ? (rows[0].details.length > 9 ? 5 : 9) : 1;
    for (let i = 0; i < rows.length; i += step) {
      const props =
        step === 1
          ? { row: rows[i] }
          : {
              group: rows.slice(i, i + step),
              page: i / step + 1 + " / " + Math.ceil(rows.length / step),
            };
      flushSync(() => root.render(<AcademicCard {...base} {...props} />));
      const paper = host.firstElementChild;
      paper.getBoundingClientRect();
      await document.fonts.ready;
      if (
        paper.scrollHeight > paper.clientHeight + 2 ||
        paper.scrollWidth > paper.clientWidth + 2
      )
        throw Error("Overflow");
      const canvas = await html2canvas(paper, {
        scale: 2,
        backgroundColor: "#fff",
        logging: false,
      });
      const photo = await doc.embedJpg(canvas.toDataURL("image/jpeg", 0.95));
      const page = doc.addPage([595.28, 841.89]);
      page.drawImage(photo, {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: page.getHeight(),
      });
      canvas.width = canvas.height = 0;
      if (mode === "zip") {
        files[rows[i].student_code + ".pdf"] = await doc.save();
        doc = await PDFDocument.create();
      }
    }
    const zip = mode === "zip";
    const bytes = zip
      ? (await import("fflate")).zipSync(files, { level: 0 })
      : await doc.save();
    const url = URL.createObjectURL(
      new Blob([bytes], { type: zip ? "application/zip" : "application/pdf" }),
    );
    const link = document.createElement("a");
    link.href = url;
    if (preview) {
      preview.opener = null;
      preview.location.replace(url);
    } else
      link.download =
        (zip
          ? "marksheets"
          : mode === "class"
            ? "class-results"
            : rows.length === 1
              ? rows[0].student_code
              : "results") + (zip ? ".zip" : ".pdf");
    if (!preview) link.click();
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } finally {
    root.unmount();
    host.remove();
  }
}
