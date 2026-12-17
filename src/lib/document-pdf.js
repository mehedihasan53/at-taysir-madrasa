import { PDFDocument, rgb } from "pdf-lib";
import { textEngine } from "./pdf-text";
import { artwork, placements, sheet } from "./document-layout.mjs";

async function raster(doc, source, w, h) {
  const img = new Image();
  img.src = source;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = w * 3;
  canvas.height = h * 3;
  const ctx = canvas.getContext("2d");
  const scale = Math.max(
    canvas.width / img.naturalWidth,
    canvas.height / img.naturalHeight,
  );
  const width = img.naturalWidth * scale,
    height = img.naturalHeight * scale;
  ctx.drawImage(
    img,
    (canvas.width - width) / 2,
    (canvas.height - height) / 2,
    width,
    height,
  );
  return doc.embedPng(canvas.toDataURL());
}
export async function documentPDF(options, students, logo, progress) {
  const doc = await PDFDocument.create();
  const mark = logo.cloneNode(true);
  mark.setAttribute("width", 180);
  mark.setAttribute("height", 180);
  const logoImage = await raster(
    doc,
    "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(mark)),
    60,
    60,
  );
  const font = await textEngine(doc);

  const colors = new Map();
  let page;
  for (const { i, back, newPage, left, top } of placements(
    students.length,
    options.admit,
    options.duplex,
  )) {
    const student = students[i];
    if (newPage) page = doc.addPage([sheet.width * 0.75, sheet.height * 0.75]);

    for (const item of artwork({ ...options, back }, student)) {
      const { width, height, fill, source, value, size } = item;
      const x = left + item.x,
        y = top + item.y;
      const bounds = {
        x: x * 0.75,
        y: (sheet.height - y - height) * 0.75,
        width: width * 0.75,
        height: height * 0.75,
      };
      if (source) {
        const image =
          source === "logo"
            ? logoImage
            : await raster(
                doc,
                "/api/students/" + student.id + "/photo",
                width,
                height,
              );
        page.drawImage(image, bounds);
        continue;
      }
      if (!colors.has(fill))
        colors.set(
          fill,
          fill
            .slice(1)
            .match(/../g)
            .map((v) => parseInt(v, 16) / 255),
        );
      const color = colors.get(fill);
      if (value !== undefined)
        font.draw(page, value, x, y, size, color.join(" "), width);
      else page.drawRectangle({ ...bounds, color: rgb(...color) });
    }
    if (!options.duplex || back) progress(i + 1);
    if (newPage) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  font.finish();
  return new Blob([await doc.save()], { type: "application/pdf" });
}
