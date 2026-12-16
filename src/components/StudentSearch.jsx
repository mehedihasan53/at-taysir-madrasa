"use client";
import { useState, useEffect, useId, useRef, useMemo } from "react";
import { useLocale } from "./Locale";
import { Identity } from "./POSLookup";
import { indexStudent, suggestions } from "@/lib/pos.mjs";

function identity(row, klass) {
  const s = row.students || row;
  return {
    student_name: s.student_name ?? s.name,
    student_code: s.student_code ?? s.student_id,
    student_id: s.uuid ?? (s.student_code ? s.student_id : s.id),
    photo: s.hasPhoto,
    roll: row.roll,
    class_name: row.class_name || klass,
  };
}
export default function StudentSearch({
  scope,
  initial = "",
  students,
  klass,
  onChange,
  onSelect,
}) {
  const { pick: p } = useLocale(),
    id = useId(),
    ref = useRef();
  const [q, set] = useState(initial),
    [open, show] = useState(false),
    [rows, list] = useState([]),
    [active, move] = useState(0),
    [state, status] = useState("");
  const pending = useRef(false);
  const index = useMemo(
    () => students?.map((r) => indexStudent(identity(r, klass))),
    [students, klass],
  );
  const [version, refresh] = useState(0);
  useEffect(() => {
    const form = ref.current.form;
    if (!scope || !form) return;
    const update = (e) => {
      if (e.target !== ref.current) {
        refresh((n) => n + 1);
        show(false);
      }
    };
    form.addEventListener("change", update);
    return () => form.removeEventListener("change", update);
  }, [scope]);
  useEffect(() => {
    if (!open || !q.trim()) {
      pending.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          let result;
          if (index) result = suggestions(index, q);
          else {
            status("loading");
            const fields = new FormData(ref.current.form);
            const response = await fetch("/api/students/search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                q,
                scope,
                year: fields.get("year"),
                klass: fields.get("class"),
                status: fields.get("status"),
                mode: fields.get("mode"),
              }),
            });
            if (!response.ok) throw Error();
            result = await response.json();
          }
          if (controller.signal.aborted) return;
          const submit = pending.current;
          pending.current = false;
          if (submit && result.length) {
            choose(result[0]);
            return;
          }
          list(result);
          move(0);
          status(result.length ? "" : "empty");
        } catch {
          if (!controller.signal.aborted) {
            pending.current = false;
            status("error");
          }
        }
      },
      index ? 0 : 180,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, q, index, scope, version]);
  const expanded = open && !!rows.length;
  function choose(row) {
    pending.current = false;
    const code = row.student_code;
    set(code);
    show(false);
    list([]);
    onChange?.(code);
    onSelect?.(row);
    if (scope) {
      ref.current.value = code;
      ref.current.form.requestSubmit();
    }
  }
  return (
    <div
      className="student-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
    >
      <label htmlFor={id}>{p("শিক্ষার্থী খুঁজুন", "Find student")}</label>
      <input
        id={id}
        ref={ref}
        type="search"
        name={scope ? "q" : undefined}
        autoComplete="off"
        role="combobox"
        aria-expanded={expanded}
        aria-autocomplete="list"
        aria-controls={id + "-list"}
        aria-activedescendant={expanded ? id + "-" + active : undefined}
        maxLength={100}
        placeholder={p("নাম, আইডি বা রোল", "Name, ID or roll")}
        value={q}
        onFocus={() => {
          pending.current = false;
          status("");
          list([]);
          show(true);
        }}
        onChange={(e) => {
          pending.current = false;
          const v = e.target.value;
          set(v);
          list([]);
          move(0);
          show(true);
          status("");
          onChange?.(v);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            show(false);
          }
          if (["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            show(true);
            if (expanded) {
              const next =
                (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
                rows.length;
              move(next);
              document
                .getElementById(id + "-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }
          if (
            e.key === "Enter" &&
            open &&
            q.trim() &&
            !expanded &&
            (!state || state === "loading")
          ) {
            e.preventDefault();
            pending.current = true;
            return;
          }
          if (e.key === "Enter" && (expanded || !scope)) {
            e.preventDefault();
            if (expanded) choose(rows[active]);
          }
        }}
      />
      <div
        id={id + "-list"}
        role="listbox"
        aria-label={p("শিক্ষার্থী", "Students")}
        hidden={!expanded}
      >
        {expanded &&
          rows.map((r, i) => (
            <div
              key={r.student_code}
              id={id + "-" + i}
              role="option"
              aria-selected={active === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(r)}
            >
              <Identity row={r} />
            </div>
          ))}
      </div>
      {open && q.trim() && state && (
        <small role="status">
          {state === "loading"
            ? p("খোঁজা হচ্ছে…", "Searching…")
            : state === "error"
              ? p("আবার চেষ্টা করুন", "Try again")
              : p("কাউকে পাওয়া যায়নি", "No matches")}
        </small>
      )}
    </div>
  );
}
