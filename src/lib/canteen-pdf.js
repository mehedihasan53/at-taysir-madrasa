import { PDFDocument } from "pdf-lib";

// Shape Bengali with the browser font engine before embedding each A4 page.
export async function downloadPDF({ logo, title, period, generated, lines }) {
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
  canvas.width = 1588;
  canvas.height = 2246;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const font = ' "Hind Siliguri","Nirmala UI","Noto Sans Bengali",sans-serif';
  const pages = [[]];
  let y = 168;
  for (const [value, bold] of lines) {
    ctx.font = (bold ? "bold 17px" : "15px") + font;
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
      if (line && ctx.measureText(line + " " + word).width > 676) push();
      for (const c of new Intl.Segmenter("bn").segment(word)) {
        if (ctx.measureText(line + c.segment).width > 680) push();
        line += c.segment;
      }
      line += " ";
    }
    if (line.trim()) push();
    y += 5;
  }
  for (const [i, rows] of pages.entries()) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 794, 1123);
    ctx.drawImage(image, 46, 36, 76, 76);
    ctx.fillStyle = "#0b4f3d";
    ctx.font = "bold 24px" + font;
    ctx.fillText("আত্-তাইসির হিফজ মাদ্রাসা", 139, 65);
    ctx.font = "bold 18px" + font;
    ctx.fillText(title + " · " + period, 139, 99, 590);
    ctx.fillStyle = "#b8892b";
    ctx.fillRect(46, 125, 702, 2);
    for (const row of rows) {
      if (row.bold) {
        ctx.fillStyle = "#e3f1ea";
        ctx.fillRect(46, row.y - 24, 702, 34);
      }
      ctx.fillStyle = "#14302a";
      ctx.font = (row.bold ? "bold 17px" : "15px") + font;
      ctx.fillText(row.line, 56, row.y);
    }
    ctx.font = "14px" + font;
    ctx.fillText("Asia/Dhaka · " + generated, 46, 1080);
    ctx.fillText(i + 1 + " / " + pages.length, 676, 1080);
    const page = doc.addPage([595.28, 841.89]);
    page.drawImage(await doc.embedJpg(canvas.toDataURL("image/jpeg", 0.94)), {
      x: 0,
      y: 0,
      width: 595.28,
      height: 841.89,
    });
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([await doc.save()], { type: "application/pdf" }),
  );
  link.download = "At-Taysir-Canteen.pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
