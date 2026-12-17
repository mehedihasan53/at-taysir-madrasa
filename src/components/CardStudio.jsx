"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Logo from "./Logo";
import { useLocale } from "./Locale";
import { examName } from "@/lib/exam-selection.mjs";
import { artwork, grid } from "@/lib/document-layout.mjs";

function Preview({ student, options, failed }) {
  const { w, h } = grid(options.admit);
  return (
    <svg
      viewBox={"0 0 " + w + " " + h}
      className="card-proof"
      role="img"
      aria-label={student.name + " · " + student.code}
    >
      {artwork(options, student).map(({ source, value, size, ...props }, i) => {
        if (source === "logo")
          return (
            <svg key={i} {...props} viewBox="0 0 120 120">
              <Logo />
            </svg>
          );
        if (source)
          return (
            <image
              key={i}
              {...props}
              href={"/api/students/" + student.id + "/photo"}
              preserveAspectRatio="xMidYMid slice"
              onError={failed}
            />
          );
        if (value !== undefined)
          return (
            <text
              key={i}
              x={props.x}
              y={props.y}
              fill={props.fill}
              fontSize={size}
              ref={(node) => {
                if (node) {
                  node.setAttribute("font-size", size);
                  const length = node.getComputedTextLength();
                  if (length > props.width)
                    node.setAttribute(
                      "font-size",
                      (size * props.width) / length,
                    );
                }
              }}
            >
              {value}
            </text>
          );
        return <rect key={i} {...props} />;
      })}
    </svg>
  );
}
export default function CardStudio({
  admit,
  years,
  year,
  exams,
  exam,
  classes,
  klass,
  students,
  institution,
  overflow,
}) {
  const { pick: p, t, lang } = useLocale(),
    router = useRouter();
  const [pending, start] = useTransition(),
    [id, choose] = useState(""),
    [index, move] = useState(0),
    [busy, setBusy] = useState(false),
    [count, setCount] = useState(0),
    [error, fail] = useState(false),
    [zoom, setZoom] = useState(false),
    [duplex, setDuplex] = useState(!admit),
    [back, setBack] = useState(false),
    [expiry, setExpiry] = useState(year?.end || "");
  const logo = useRef(null);
  const selected = id ? students.filter((r) => r.id === id) : students;
  const student = selected[index] || selected[0];
  const options = {
    duplex,
    expiry,
    institution: institution && {
      ...institution,
      address: t(institution.address),
    },
    admit,
    lang,
    year: year?.name,
    exam: exam && examName(exam.name, p),
    klass: klass && t(klass.name),
  };
  const path = "/dashboard/cards/" + (admit ? "admit" : "id");
  function navigate(data) {
    start(() =>
      router.replace(path + "?" + new URLSearchParams(data), { scroll: false }),
    );
  }
  function preview(i) {
    fail(false);
    move(i);
  }
  async function output(print) {
    if (busy || !selected.length) return;
    const win = print ? window.open("", "_blank") : null;
    if (print && !win) {
      alert(p("প্রিন্টের জন্য PDF ডাউনলোড করুন।", "Download the PDF to print."));
      return;
    }
    if (win) {
      win.opener = null;
      win.document.body.textContent = p(
        "প্রিন্ট প্রস্তুত হচ্ছে…",
        "Preparing to print…",
      );
    }
    setBusy(true);
    setCount(0);
    fail(false);
    try {
      const pdf = await (
        await import("@/lib/document-pdf")
      ).documentPDF(
        options,
        selected,
        logo.current.querySelector("svg"),
        setCount,
      );
      const url = URL.createObjectURL(pdf);
      if (win) {
        const frame = win.document.createElement("iframe");
        frame.title = "A4 PDF";
        frame.style.cssText =
          "position:fixed;inset:0;width:100%;height:100%;border:0";
        frame.onload = () => {
          try {
            frame.contentWindow.focus();
            frame.contentWindow.print();
          } catch {
            win.location.replace(url);
          }
        };
        frame.src = url;
        win.document.body.replaceChildren(frame);
      } else {
        const a = document.createElement("a");
        a.download =
          (admit ? "Admit-" : "ID-") +
          (id ? student.code : klass.name) +
          ".pdf";
        a.href = url;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch {
      win?.close();
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  const placeholder = p("বেছে নিন", "Select");
  return (
    <div className="doc-studio">
      <header className="dash-heading">
        <h1>{p("কার্ড ও নথি", "Cards & Documents")}</h1>
      </header>
      <nav aria-label={p("কার্ডের ধরন", "Card type")}>
        {[
          ["id", "শিক্ষার্থী পরিচয়পত্র", "Student ID"],
          ["admit", "পরীক্ষার প্রবেশপত্র", "Exam admit card"],
        ].map(([slug, bn, en]) => (
          <Link
            key={slug}
            href={"/dashboard/cards/" + slug}
            aria-current={path.endsWith("/" + slug) ? "page" : undefined}
          >
            {p(bn, en)}
          </Link>
        ))}
      </nav>
      <section className="dash-panel" aria-busy={pending || busy}>
        <fieldset disabled={pending || busy}>
          {admit ? (
            <label>
              {p("পরীক্ষা", "Examination")}
              <select
                value={exam?.id || ""}
                onChange={(e) => navigate({ exam: e.target.value })}
              >
                <option disabled value="">
                  {placeholder}
                </option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {examName(e.name, p)} · {e.academic_years.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            years.length > 1 && (
              <label>
                {p("শিক্ষাবর্ষ", "Academic year")}
                <select
                  value={year?.id || ""}
                  onChange={(e) => navigate({ year: e.target.value })}
                >
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </select>
              </label>
            )
          )}
          <label>
            {p("শ্রেণি", "Class")}
            <select
              disabled={!year}
              value={klass?.id || ""}
              onChange={(e) =>
                navigate({
                  ...(admit ? { exam: exam.id } : { year: year.id }),
                  class: e.target.value,
                })
              }
            >
              <option value="" disabled>
                {placeholder}
              </option>
              {classes.map((c) => (
                <option value={c.id} key={c.id}>
                  {t(c.name)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {p("শিক্ষার্থী", "Student")}
            <select
              disabled={!students.length}
              value={id}
              onChange={(e) => {
                choose(e.target.value);
                preview(0);
              }}
            >
              <option value="">
                {students.length
                  ? p("সব শিক্ষার্থী", "All students") +
                    " (" +
                    students.length +
                    ")"
                  : placeholder}
              </option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.roll} · {s.name} · {s.code}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <span hidden ref={logo}>
          <Logo />
        </span>
        {pending ? (
          <p role="status">{p("তথ্য আসছে…", "Loading…")}</p>
        ) : !student ? (
          <p className="dash-muted">
            {overflow
              ? p(
                  "২০০ জনের বেশি শিক্ষার্থী। অসম্পূর্ণ তালিকা ছাপানো যাবে না।",
                  "Over 200 students. Partial printing is disabled.",
                )
              : admit && !exams.length
                ? p("কোনো পরীক্ষা পাওয়া যায়নি।", "No configured exams.")
                : !admit && !years.length
                  ? p("সক্রিয় শিক্ষাবর্ষ নেই।", "No active academic year.")
                  : !year
                    ? p("পরীক্ষা বেছে নিন।", "Choose an exam.")
                    : !klass
                      ? p(
                          "কার্ড দেখতে শ্রেণি বেছে নিন।",
                          "Select a class to preview cards.",
                        )
                      : p(
                          "এই শ্রেণিতে শিক্ষার্থী নেই।",
                          "No eligible students in this class.",
                        )}
          </p>
        ) : (
          <>
            {!admit && (
              <div className="doc-sides">
                <label>
                  <input
                    type="checkbox"
                    checked={duplex}
                    disabled={busy}
                    onChange={(e) => {
                      setDuplex(e.target.checked);
                      setBack(false);
                    }}
                  />
                  {p("দুই পাশ", "Double-sided")}
                </label>
                {duplex && (
                  <>
                    <label>
                      {p("মেয়াদ শেষ", "Valid until")}
                      <input
                        type="date"
                        required
                        disabled={busy}
                        value={expiry}
                        onChange={(e) => setExpiry(e.target.value)}
                      />
                    </label>
                    <div role="group" aria-label={p("প্রিভিউ", "Preview")}>
                      {[false, true].map((side) => (
                        <button
                          type="button"
                          key={String(side)}
                          aria-pressed={back === side}
                          onClick={() => setBack(side)}
                        >
                          {side ? p("পেছন", "Back") : p("সামনে", "Front")}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="doc-proof" data-admit={admit}>
              <div
                key={student.id}
                className="card-viewport"
                data-zoom={admit && zoom}
                tabIndex={admit && zoom ? 0 : undefined}
              >
                <Preview
                  key={student.id}
                  student={student}
                  options={{ ...options, back }}
                  failed={() => fail(true)}
                />
              </div>
              {admit && (
                <button
                  className="card-zoom dash-button"
                  type="button"
                  aria-pressed={zoom}
                  onClick={() => setZoom(!zoom)}
                >
                  {zoom
                    ? p("সম্পূর্ণ কার্ড", "Fit card")
                    : p("বড় করে দেখুন", "Enlarge preview")}
                </button>
              )}
              {selected.length > 1 && (
                <div className="doc-actions">
                  <button
                    className="dash-button"
                    disabled={busy || !index}
                    onClick={() => preview(index - 1)}
                  >
                    {p("আগের", "Previous")}
                  </button>
                  <span aria-live="polite">
                    {index + 1} / {selected.length}
                  </span>
                  <button
                    className="dash-button"
                    disabled={busy || index + 1 === selected.length}
                    onClick={() => preview(index + 1)}
                  >
                    {p("পরের", "Next")}
                  </button>
                </div>
              )}
            </div>
            <div className="doc-actions">
              <span>
                {selected.length} {p("টি কার্ড", "card(s)")} · A4 ×{" "}
                {Math.ceil(selected.length / grid(admit).capacity) *
                  (duplex ? 2 : 1)}
              </span>
              <button
                disabled={busy || (duplex && !expiry)}
                className="dash-button primary"
                onClick={() => output(false)}
              >
                {busy
                  ? count + " / " + selected.length
                  : p("PDF ডাউনলোড", "Download PDF")}
              </button>
              <button
                disabled={busy || (duplex && !expiry)}
                className="dash-button"
                onClick={() => output(true)}
              >
                {p("প্রিন্ট", "Print")}
              </button>
            </div>
            {duplex && (
              <small className="doc-instructions">
                {!expiry
                  ? p("মেয়াদ শেষের তারিখ বেছে নিন।", "Choose an expiry date.")
                  : p(
                      "প্রিন্ট সেটিংস · A4 · ১০০% · দুই পাশ · লম্বা দিক ধরে উল্টান (Long edge)।",
                      "A4 · Actual size (100%) · Print on both sides · Flip on long edge.",
                    )}
              </small>
            )}
            {error && (
              <p role="alert">
                {p(
                  "ছবি বা ফন্ট লোড করা যায়নি। সংযোগ যাচাই করে আবার চেষ্টা করুন।",
                  "Could not load a photo or font. Check your connection and retry.",
                )}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
