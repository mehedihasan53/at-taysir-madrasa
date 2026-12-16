import { textEngine } from "./pdf-text";
import { PDFDocument, rgb } from "pdf-lib";

export async function downloadPDF({
  logo,
  title,
  period,
  generated,
  lines,
  filename = "At-Taysir-Canteen.pdf",
}) {
  const doc = await PDFDocument.create();
  const image = new Image();
  const svg = logo.cloneNode(true);
  svg.setAttribute("width", "120");
  svg.setAttribute("height", "120");
  image.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 120;
  canvas.getContext("2d").drawImage(image, 0, 0, 120, 120);
  const mark = await doc.embedPng(canvas.toDataURL());
  const { draw, chars, finish } = await textEngine(doc);
  const pages = [[]];
  let y = 168;
  for (const [value, bold] of lines) {
    const size = bold ? 17 : 15;
    const width = (s) =>
      (chars(s).reduce((n, c) => n + c.width, 0) * size) / 1000;
    let line = "";
    function push() {
      if (y > 1036) {
        pages.push([]);
        y = 168;
      }
      pages.at(-1).push({ line, bold, y });
      y += bold ? 38 : 28;
      line = "";
    }
    for (const word of value.split(/\s+/)) {
      if (line && width(line + " " + word) > 676) push();
      for (const c of new Intl.Segmenter("bn").segment(word)) {
        if (width(line + c.segment) > 680) push();
        line += c.segment;
      }
      line += " ";
    }
    if (line.trim()) push();
    y += 5;
  }
  for (const [i, rows] of pages.entries()) {
    const page = doc.addPage([595.28, 841.89]);
    const green = "0.04 0.31 0.24",
      ink = "0.08 0.19 0.16";
    page.drawImage(mark, {
      x: 34.5,
      y: page.getHeight() - 84,
      width: 57,
      height: 57,
    });
    draw(page, "আত্-তাইসির হিফজ মাদ্রাসা", 139, 65, 24, green);
    draw(page, title + " · " + period, 139, 99, 18, green, 590);
    page.drawRectangle({
      x: 34.5,
      y: page.getHeight() - 95,
      width: 526,
      height: 1.5,
      color: rgb(0.72, 0.54, 0.17),
    });
    for (const row of rows) {
      if (row.bold)
        page.drawRectangle({
          x: 34.5,
          y: page.getHeight() - (row.y + 10) * 0.75,
          width: 526,
          height: 25.5,
          color: rgb(0.89, 0.95, 0.92),
        });
      draw(page, row.line.trim(), 56, row.y, row.bold ? 17 : 15, ink, 681);
    }
    draw(page, "Asia/Dhaka · " + generated, 46, 1080, 14, ink);
    draw(page, i + 1 + " / " + pages.length, 676, 1080, 14, ink);
  }
  finish();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([await doc.save()], { type: "application/pdf" }),
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
