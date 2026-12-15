"use client";
import { useState, useEffect, useRef } from "react";
import { useLocale } from "./Locale";

export async function posRequest(action, data, signal) {
  const response = await fetch("/api/canteen/pos", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export function Identity({ row }) {
  const { pick } = useLocale();
  const [failed, hide] = useState(false);
  return (
    <span className="pos-id">
      {row.photo && !failed ? (
        <img
          alt=""
          onError={() => hide(true)}
          width="42"
          height="42"
          src={"/api/students/" + row.student_id + "/photo"}
        />
      ) : (
        <span aria-hidden="true" className="student-initial">
          {row.student_name?.[0]}
        </span>
      )}
      <span>
        <strong>{row.student_name}</strong>
        <small>
          {row.class_name || "—"} · {pick("রোল", "Roll")} {row.roll ?? "—"} ·{" "}
          {row.student_code}
        </small>
      </span>
    </span>
  );
}

export default function Lookup({
  classes,
  onSelect,
  input,
  collection = false,
}) {
  const { pick: p } = useLocale();
  const [q, query] = useState(""),
    [classId, choose] = useState(""),
    [rows, list] = useState([]),
    [active, highlight] = useState(0),
    [status, set] = useState(""),
    [open, show] = useState(false);
  const selection = useRef();
  useEffect(() => () => selection.current?.abort(), []);
  useEffect(() => {
    list([]);
    highlight(0);
    set("");
    if (!classId && !q.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        set("busy");
        try {
          const result = await posRequest(
            "lookup",
            classId ? { classId, collection } : { q, collection },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          list(result);
          set(result.length ? "" : "empty");
        } catch {
          if (!controller.signal.aborted) set("error");
        }
      },
      classId ? 0 : 170,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, classId, collection]);
  async function select(student) {
    if (!student) return;
    selection.current?.abort();
    const controller = (selection.current = new AbortController());
    show(false);
    set("select");
    try {
      const row = await posRequest(
        "lookup",
        { student, collection },
        controller.signal,
      );
      if (!row) throw Error();
      if (!controller.signal.aborted) onSelect(row);
    } catch {
      if (!controller.signal.aborted) set("error");
    }
  }
  const visible = !!(open && !classId && rows.length);
  useEffect(() => {
    if (visible)
      document
        .getElementById("pos-option-" + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, visible]);
  return (
    <div className="pos-find">
      <div style={{ position: "relative" }}>
        <input
          id="pos-search"
          ref={input}
          type="search"
          maxLength={80}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-controls="pos-results"
          aria-expanded={visible}
          aria-activedescendant={visible ? "pos-option-" + active : undefined}
          disabled={status === "select"}
          aria-label={p("শিক্ষার্থী খুঁজুন", "Search student")}
          placeholder={p("নাম, আইডি বা রোল লিখুন", "Name, ID or roll")}
          value={q}
          onFocus={() => show(true)}
          onBlur={() => show(false)}
          onChange={(e) => {
            list([]);
            choose("");
            query(e.target.value);
            show(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              show(false);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              show(true);
              if (visible)
                highlight(
                  (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
                    rows.length,
                );
            }
            if (e.key === "Enter" && visible) {
              e.preventDefault();
              select(rows[active].student_id);
            }
          }}
        />
        <div
          id="pos-results"
          role="listbox"
          aria-label={p("ফলাফল", "Matches")}
          hidden={!visible}
        >
          {!classId &&
            rows.map((row, i) => (
              <div
                key={row.student_id}
                id={"pos-option-" + i}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(row.student_id)}
              >
                <Identity row={row} />
              </div>
            ))}
        </div>
      </div>
      <select
        disabled={status === "select"}
        aria-label={p("ক্লাস", "Class")}
        value={classId}
        onChange={(e) => {
          query("");
          list([]);
          choose(e.target.value);
        }}
      >
        <option value="">{p("অথবা ক্লাস", "Or class")}</option>
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {classId && (
        <select
          disabled={status === "select"}
          aria-label={p("শিক্ষার্থী", "Student")}
          value=""
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{p("শিক্ষার্থী", "Student")}</option>
          {rows.map((r) => (
            <option key={r.student_id} value={r.student_id}>
              {r.roll} · {r.student_name} · {r.student_code}
            </option>
          ))}
        </select>
      )}
      <small role="status">
        {status === "empty"
          ? p("কাউকে পাওয়া যায়নি", "No matches")
          : status === "error"
            ? p("তথ্য পাওয়া যায়নি। আবার খুঁজুন।", "Unavailable. Search again.")
            : status
              ? p("অপেক্ষা করুন…", "Loading…")
              : ""}
      </small>
    </div>
  );
}
