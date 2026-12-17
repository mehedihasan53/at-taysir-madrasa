"use client";
import { saveRequest } from "@/lib/save-request.mjs";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { useLocale } from "./Locale";
import { institutionMobile } from "@/lib/student-policy.mjs";
export default function InstitutionForm({ contact }) {
  const { pick: p } = useLocale(),
    router = useRouter();
  const [number, setNumber] = useState(contact.head_mobile ?? ""),
    [savedNumber, setSavedNumber] = useState(contact.head_mobile ?? ""),
    [version, setVersion] = useState(contact.version),
    [state, setState] = useState("idle");
  const busy = state === "busy",
    invalid = institutionMobile(number) === undefined;
  const dirty = number !== savedNumber;
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const entered = new FormData(event.currentTarget).get("mobile");
    const mobile = institutionMobile(entered);
    if (mobile === undefined) {
      setNumber(entered ?? "");
      return;
    }
    const view = event.nativeEvent.submitter?.value === "cards";
    if (view && entered === savedNumber) {
      window.location.assign("/dashboard/cards/id");
      return;
    }
    setState("busy");
    try {
      const res = await saveRequest("/api/institution-settings", "POST", {
        mobile: entered,
        version,
      });
      if (!res.ok) {
        setState(
          { 403: "denied", 429: "limited", 409: "stale" }[res.status] ||
            "failed",
        );
        return;
      }
      const saved = await res.json();
      if (!saved.version || saved.mobile !== mobile)
        throw Error("Unconfirmed save");
      setSavedNumber(saved.mobile ?? "");
      setNumber(saved.mobile ?? "");
      setVersion(saved.version);
      setState("saved");
      if (view) window.location.assign("/dashboard/cards/id");
    } catch {
      setState("failed");
    }
  }
  return (
    <form
      method="post"
      className="dash-form"
      onSubmit={submit}
      style={{ maxWidth: 580 }}
    >
      <fieldset disabled={busy}>
        <legend>{p("শিক্ষার্থী পরিচয়পত্র", "Student ID card")}</legend>
        <label>
          {p("প্রধান শিক্ষকের মোবাইল নম্বর", "Head teacher mobile number")}
          <input
            type="tel"
            name="mobile"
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
          <button
            type="submit"
            value="cards"
            className="dash-button"
            disabled={busy || invalid}
          >
            {dirty
              ? p("সংরক্ষণ করে কার্ড দেখুন", "Save & view ID cards")
              : p("পরিচয়পত্র দেখুন", "View ID cards")}
          </button>
        </div>
      </fieldset>
      {state === "denied" && (
        <p role="alert">
          {p("সেশন ও অনুমতি যাচাই করুন।", "Check your session and permissions.")}
        </p>
      )}
      {state === "limited" && (
        <p role="alert">
          {p("এক মিনিট পর আবার চেষ্টা করুন।", "Try again in one minute.")}
        </p>
      )}
      {dirty && !invalid && state === "idle" && (
        <p role="status">
          {p("নম্বরটি এখনো সংরক্ষিত হয়নি।", "Number not saved yet.")}
        </p>
      )}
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
