"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "./Locale";
import { institutionMobile } from "@/lib/student-policy.mjs";
export default function InstitutionForm({ contact }) {
  const { pick: p } = useLocale(),
    router = useRouter();
  const [number, setNumber] = useState(contact.head_mobile ?? ""),
    [version, setVersion] = useState(contact.version),
    [state, setState] = useState("idle");
  const busy = state === "busy",
    invalid = institutionMobile(number) === undefined;
  async function submit(event) {
    event.preventDefault();
    if (busy || invalid) return;
    setState("busy");
    try {
      const res = await fetch("/api/institution-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: number, version }),
      });
      if (!res.ok) {
        setState(res.status === 409 ? "stale" : "failed");
        return;
      }
      const saved = await res.json();
      setNumber(saved.mobile ?? "");
      setVersion(saved.version);
      setState("saved");
    } catch {
      setState("failed");
    }
  }
  return (
    <form className="dash-form" onSubmit={submit} style={{ maxWidth: 580 }}>
      <fieldset disabled={busy}>
        <legend>{p("শিক্ষার্থী পরিচয়পত্র", "Student ID card")}</legend>
        <label>
          {p("প্রধান শিক্ষকের মোবাইল নম্বর", "Head teacher mobile number")}
          <input
            type="tel"
            value={number}
            autoComplete="off"
            placeholder="01XXXXXXXXX"
            maxLength={24}
            aria-invalid={invalid}
            aria-describedby="contact-help"
            onChange={(e) => {
              setNumber(e.target.value);
              setState("idle");
            }}
          />
        </label>
        <p id="contact-help" className="dash-muted">
          {invalid
            ? p(
                "বাংলাদেশের সঠিক মোবাইল নম্বর দিন।",
                "Enter a valid Bangladesh mobile number.",
              )
            : p(
                "এই নম্বর সব শিক্ষার্থীর কার্ডের পেছনে ছাপা হবে। নম্বর সরাতে ঘর খালি রেখে সংরক্ষণ করুন।",
                "Printed on the back of all student IDs. Clear and save to remove it.",
              )}
        </p>
        <div className="task-links">
          <button className="dash-button primary" disabled={busy || invalid}>
            {busy ? p("সংরক্ষণ হচ্ছে…", "Saving…") : p("সংরক্ষণ করুন", "Save")}
          </button>
          <Link href="/dashboard/cards/id" prefetch={false}>
            {p("পরিচয়পত্র দেখুন", "View ID cards")}
          </Link>
        </div>
      </fieldset>
      {state === "saved" && (
        <p role="status">{p("নম্বর সংরক্ষিত হয়েছে।", "Contact saved.")}</p>
      )}
      {state === "failed" && (
        <p role="alert">
          {p(
            "সংরক্ষণ নিশ্চিত করা যায়নি। পেজ রিফ্রেশ করুন।",
            "Save not confirmed. Refresh to check.",
          )}
        </p>
      )}
      {state === "stale" && (
        <p role="alert">
          {p("তথ্য পরিবর্তিত হয়েছে।", "Settings changed.")}{" "}
          <button
            className="dash-button"
            type="button"
            onClick={() => router.refresh()}
          >
            {p("আবার লোড করুন", "Reload")}
          </button>
        </p>
      )}
    </form>
  );
}
