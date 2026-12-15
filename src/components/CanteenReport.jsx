"use client";
import StudentSearch from "./StudentSearch";
import {rosterMatches as studentMatches} from '@/lib/pos.mjs';

import { useState, useRef } from "react";
import Logo from "./Logo";
import { useLocale } from "./Locale";
import { taka } from "@/lib/canteen-report.mjs";
const base = "/dashboard/canteen/report";
export default function Report({
  rows: allRows,
  range,
  today,
  classes,
  student,
  klass,
  dueOnly,
}) {
  const { pick: p, lang } = useLocale(),
    logo = useRef();
  const [monthly, toggle] = useState(!!range?.month),
    [status, set] = useState("");
  const [query, setQuery] = useState("");
  const rows = allRows.filter((r) => studentMatches(r, query));
  const labels = [
    p("শুরুর বাকি", "Opening"),
    p("কেনাকাটা", "Purchases"),
    p("জমা", "Payments"),
    p("শেষ বাকি", "Closing"),
  ];
  const keys = ["opening", "purchases", "paid", "closing"];
  const totals = keys.map((k) => rows.reduce((sum, r) => sum + r[k], 0));
  const summary = (values) =>
    values.map((v, i) => labels[i] + " " + taka(v)).join("   ·   ");
  const date = (d) =>
    new Date(d).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB", {
      timeZone: "Asia/Dhaka",
      hour12: false,
    });
  const title = student
    ? p("ক্যান্টিন বিবরণী", "Student statement")
    : dueOnly
      ? p("বর্তমান বকেয়া", "Current dues")
      : p("ক্যান্টিন লেনদেন", "Canteen transactions");
  const period = range
    ? [
        classes.find((c) => c.id === klass)?.name,
        range.from || p("শুরু", "Start"),
        "–",
        range.to,
      ]
        .filter(Boolean)
        .join(" ")
    : "";
  const detail = (e) =>
    [
      date(e.at),
      e.payment
        ? p("জমা", "Paid")
        : e.legacy
          ? p("পুরোনো বিল", "Legacy invoice")
          : p("ক্রয়", "Purchase"),
      taka(Math.round(e.amount * 100)),
      e.lines
        ?.map(
          (i) =>
            p(i.name, i.english || i.name) + " × " + i.qty + " @ ৳" + i.price,
        )
        .join(", ") || e.note,
      e.operator,
    ]
      .filter(Boolean)
      .join(" · ");
  async function download(detailed, selected = rows) {
    set("busy");
    try {
      const lines = [];
      for (const r of selected) {
        lines.push([r.label, true], [summary(keys.map((k) => r[k]))]);
        if (detailed) for (const e of r.events) lines.push([detail(e)]);
      }
      lines.push(
        [p("সর্বমোট", "Grand total"), true],
        [summary(keys.map((k) => selected.reduce((n, r) => n + r[k], 0)))],
      );
      await (
        await import("@/lib/canteen-pdf")
      ).downloadPDF({
        logo: logo.current.querySelector("svg"),
        title:
          selected !== rows ? p("ক্যান্টিন বিবরণী", "Student statement") : title,
        period,
        generated: date(Date.now()),
        lines,
      });
      set("");
    } catch {
      set("error");
    }
  }
  const pdf = (d, label, selected) => (
    <button
      type="button"
      disabled={status === "busy"}
      onClick={() => download(d, selected)}
    >
      {label}
    </button>
  );
  return (
    <article className="pos pos-report">
      <header>
        <a href="/dashboard/canteen">← {p("ক্যান্টিন", "Canteen")}</a>
        <span ref={logo}>
          <Logo />
        </span>
        <h1>{title}</h1>
      </header>
      <form className="pos-box" key={monthly}>
        {student ? (
          <input type="hidden" name="student" value={student} />
        ) : (
          <div className="pos-row">
            <select
              aria-label={p("ক্লাস", "Class")}
              defaultValue={klass}
              name="class"
            >
              <option value="">{p("সব ক্লাস", "All classes")}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              name="scope"
              aria-label={p("হিসাব", "Scope")}
              defaultValue={dueOnly ? "due" : "all"}
            >
              <option value="due">
                {p("এখন বকেয়া আছে", "Currently outstanding")}
              </option>
              <option value="all">{p("সব লেনদেন", "All transactions")}</option>
            </select>
          </div>
        )}
        <div className="pos-row">
          <button type="button" onClick={() => toggle(!monthly)}>
            {monthly
              ? p("তারিখ বেছে নিন", "Date range")
              : p("মাস বেছে নিন", "By month")}
          </button>
          {monthly ? (
            <label>
              {p("মাস", "Month")}
              <input
                required
                type="month"
                name="month"
                max={today.slice(0, 7)}
                defaultValue={range?.month || today.slice(0, 7)}
              />
            </label>
          ) : (
            <>
              <label>
                {p("থেকে", "From")}
                <input
                  type="date"
                  name="from"
                  max={today}
                  defaultValue={range?.from}
                />
              </label>
              <label>
                {p("পর্যন্ত", "To")}
                <input
                  type="date"
                  name="to"
                  max={today}
                  defaultValue={range?.to || today}
                />
              </label>
            </>
          )}
          <button className="pos-primary">{p("দেখুন", "Apply")}</button>
          <a href={base}>{p("বর্তমান বকেয়া", "Current dues")}</a>
        </div>
      </form>
      {!student && <StudentSearch students={allRows} onChange={setQuery} />}
      {!range ? (
        <p role="alert">{p("তারিখ যাচাই করুন", "Check dates")}</p>
      ) : !rows.length ? (
        <p>{p("কোনো হিসাব নেই", "No matching records")}</p>
      ) : (
        <>
          <section className="pos-box">
            <strong>
              {period} · {rows.length} {p("জন", "students")}
            </strong>
            {summary(totals)}
            <div className="pos-row">
              {!student && pdf(false, p("সারাংশ PDF", "Summary PDF"))}
              {pdf(true, p("বিস্তারিত PDF", "Detailed PDF"))}
            </div>
            {status && (
              <span role="status">
                {status === "busy"
                  ? p("তৈরি হচ্ছে…", "Preparing…")
                  : p("PDF তৈরি হয়নি। আবার চেষ্টা করুন।", "PDF failed. Retry.")}
              </span>
            )}
          </section>
          {rows.map((r) => (
            <details key={r.id} className="pos-box" open={!!student}>
              <summary>
                {r.label} · {p("শেষ বাকি", "Closing")} {taka(r.closing)}
              </summary>
              {summary(keys.map((k) => r[k]))}
              {r.events.map((e, i) => (
                <div className="pos-record" key={i}>
                  {detail(e)}
                </div>
              ))}
              {!student && (
                <div className="pos-row">
                  <a href={base + "?student=" + r.id}>
                    {p("সম্পূর্ণ বিবরণী", "Full statement")}
                  </a>
                  {pdf(true, p("শিক্ষার্থী PDF", "Student PDF"), [r])}
                </div>
              )}
            </details>
          ))}
        </>
      )}
    </article>
  );
}
