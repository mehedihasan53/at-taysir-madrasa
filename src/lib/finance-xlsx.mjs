import { zipSync, strToU8 } from "fflate";
const ns = "http://schemas.openxmlformats.org/";
const rel = ns + "officeDocument/2006/relationships";
const sheet = ns + "spreadsheetml/2006/main";
const escape = (v) =>
  String(v)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function link(kind, target) {
  return (
    '<Relationships xmlns="' +
    ns +
    'package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel +
    "/" +
    kind +
    '" Target="' +
    target +
    '"/></Relationships>'
  );
}
export function workbook(rows) {
  const body = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((v, j) => {
            const ref = String.fromCharCode(65 + j) + (i + 1);
            return Number.isFinite(v)
              ? '<c r="' + ref + '"><v>' + v + "</v></c>"
              : '<c r="' +
                  ref +
                  '" t="inlineStr"><is><t>' +
                  escape(v) +
                  "</t></is></c>";
          })
          .join("") +
        "</row>",
    )
    .join("");
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="' +
        ns +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(link("officeDocument", "xl/workbook.xml")),
    "xl/workbook.xml": strToU8(
      '<workbook xmlns="' +
        sheet +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Finance" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      link("worksheet", "worksheets/sheet1.xml"),
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      '<worksheet xmlns="' +
        sheet +
        '"><cols><col min="1" max="1" width="56" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/></cols><sheetData>' +
        body +
        "</sheetData></worksheet>",
    ),
  });
}
