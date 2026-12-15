import { create } from "fontkit";
import { PDFHexString, PDFName, PDFOperator } from "pdf-lib";

// One Type 3 character per shaped grapheme. ToUnicode maps the glyph back
// to the original logical order, including pre-base vowels and conjuncts.
const hex = (n) => n.toString(16).padStart(2, "0");
const unicode = (s) => PDFHexString.fromText(s).asString().slice(4);
const round = (n) => Math.round(n * 100) / 100;
function outline(glyph, dx, dy) {
  let x = 0,
    y = 0,
    path = "";
  const point = (a, b) => round(a + dx) + " " + round(b + dy) + " ";
  for (const {
    command,
    args: [a, b, c, d, e, f],
  } of glyph.path.commands) {
    switch (command) {
      case "moveTo":
      case "lineTo":
        path += point(a, b) + (command === "moveTo" ? "m" : "l");
        x = a;
        y = b;
        break;
      case "quadraticCurveTo":
        path +=
          point((x + 2 * a) / 3, (y + 2 * b) / 3) +
          point((c + 2 * a) / 3, (d + 2 * b) / 3) +
          point(c, d) +
          "c";
        x = c;
        y = d;
        break;
      case "bezierCurveTo":
        path += point(a, b) + point(c, d) + point(e, f) + "c";
        x = e;
        y = f;
        break;
      case "closePath":
        path += "h";
        break;
    }
    path += "\n";
  }
  return path;
}
function shape(text, fonts) {
  const font =
    fonts.find((f) =>
      [...text].every((c) => f.hasGlyphForCodePoint(c.codePointAt(0))),
    ) || fonts[0];
  const { glyphs, positions } = font.layout(text);
  let width = 0,
    path = "";
  glyphs.forEach((glyph, i) => {
    const pos = positions[i];
    path += outline(glyph, width + pos.xOffset, pos.yOffset);
    width += pos.xAdvance;
  });
  return { text, width, path };
}
function embed(doc, ref, chars) {
  const ctx = doc.context,
    procs = {},
    names = [],
    mappings = [];
  for (const { text, width, path, code } of chars) {
    const name = "g" + code;
    names.push(PDFName.of(name));
    procs[name] = ctx.register(ctx.flateStream(width + " 0 d0\n" + path + "f"));
    mappings.push("<" + hex(code) + "> <" + unicode(text) + ">");
  }
  const cmap =
    "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /HindUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n" +
    chars.length +
    " beginbfchar\n" +
    mappings.join("\n") +
    "\nendbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend end";
  ctx.assign(
    ref,
    ctx.obj({
      Type: "Font",
      Subtype: "Type3",
      FontBBox: [-1000, -600, 6000, 1600],
      FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
      Encoding: { Type: "Encoding", Differences: [1, ...names] },
      CharProcs: procs,
      Resources: {},
      FirstChar: 1,
      LastChar: chars.length,
      Widths: chars.map((c) => c.width),
      ToUnicode: ctx.register(ctx.flateStream(cmap)),
    }),
  );
}
export async function textEngine(doc) {
  const fonts = await Promise.all(
    ["latin", "bengali"].map(async (name) => {
      const res = await fetch("/fonts/" + name + ".woff");
      if (!res.ok) throw Error("Missing report font");
      return create(new Uint8Array(await res.arrayBuffer()));
    }),
  );
  const segmenter = new Intl.Segmenter("bn"),
    cache = new Map(),
    sets = [];
  const chars = (text) =>
    Array.from(segmenter.segment(text), ({ segment }) => {
      if (!cache.has(segment)) {
        if (!sets.length || sets.at(-1).chars.length === 100)
          sets.push({
            ref: doc.context.nextRef(),
            chars: [],
            name: "Hind" + sets.length,
          });
        const set = sets.at(-1),
          char = { ...shape(segment, fonts), set, code: set.chars.length + 1 };
        set.chars.push(char);
        cache.set(segment, char);
      }
      return cache.get(segment);
    });
  function draw(page, text, x, y, size, color, limit = 700) {
    const run = chars(text),
      width = run.reduce((sum, c) => sum + c.width, 0);
    const scale = Math.min(size, (limit * 1000) / width) * 0.75;
    const groups = [];
    for (const c of run) {
      if (groups.at(-1)?.set !== c.set) groups.push({ set: c.set, value: "" });
      groups.at(-1).value += hex(c.code);
    }
    const ops = groups.map(({ set, value }) => {
      page.node.setFontDictionary(PDFName.of(set.name), set.ref);
      return "/" + set.name + " " + scale + " Tf <" + value + "> Tj";
    });
    page.pushOperators(
      PDFOperator.of(
        "q " +
          color +
          " rg BT " +
          x * 0.75 +
          " " +
          (page.getHeight() - y * 0.75) +
          " Td " +
          ops.join(" ") +
          " ET Q",
      ),
    );
  }
  return {
    draw,
    chars,
    finish: () => sets.forEach((set) => embed(doc, set.ref, set.chars)),
  };
}
