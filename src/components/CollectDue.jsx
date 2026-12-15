"use client";
import { useState, useEffect, useRef } from "react";
import { useLocale } from "./Locale";
import Lookup, { Identity, posRequest } from "./POSLookup";
import { money } from "@/lib/finance-policy.mjs";
import { cents } from "@/lib/pos.mjs";

export default function CollectDue({ actor, classes }) {
  const { pick: p } = useLocale(),
    input = useRef(),
    lock = useRef(false);
  const key = "canteen-collect:" + actor;
  const [row, set] = useState(null),
    [value, edit] = useState(""),
    [busy, wait] = useState(false),
    [pending, hold] = useState(null),
    [status, tell] = useState("");
  useEffect(() => {
    try {
      hold(JSON.parse(sessionStorage.getItem(key)));
    } catch {
      tell("storage");
    }
  }, [key]);
  const left = cents(row?.balance) - cents(value);
  async function collect() {
    if (lock.current) return;
    const data = pending || {
      student: row.student_id,
      request: crypto.randomUUID(),
      amount: money(value),
      balance: money(row.balance),
    };
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch {
      return tell("storage");
    }
    lock.current = true;
    wait(true);
    hold(data);
    try {
      const result = await posRequest("collect", data);
      sessionStorage.removeItem(key);
      hold(null);
      set(result.student);
      edit("");
      tell("saved");
    } catch (e) {
      if (["400", "409"].includes(e.message)) {
        sessionStorage.removeItem(key);
        hold(null);
        set(null);
        tell("reload");
      }
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <section className="pos-box">
      {status && (
        <strong role="status">
          {status === "saved"
            ? p("জমা হয়েছে", "Payment received")
            : status === "storage"
              ? p("Session storage চালু করুন", "Enable session storage")
              : p(
                  "বকেয়া যাচাই করতে আবার খুঁজুন",
                  "Search again to refresh the balance",
                )}
        </strong>
      )}
      {pending ? (
        <>
          <a href={"/dashboard/canteen/report?student=" + pending.student}>
            {p("বিবরণী", "Statement")}
          </a>
          <button disabled={busy} onClick={collect}>
            {busy
              ? p("জমা হচ্ছে…", "Saving…")
              : p("নিশ্চিত হয়নি · আবার চেষ্টা করুন", "Unconfirmed · retry")}{" "}
            ৳{pending.amount}
          </button>
        </>
      ) : !row ? (
        <Lookup
          collection
          input={input}
          classes={classes}
          onSelect={(s) => {
            set(s);
            tell("");
            edit(String(s.balance || ""));
          }}
        />
      ) : (
        <>
          <div className="pos-row">
            <Identity row={row} />
            <button
              onClick={() => {
                set(null);
                tell("");
              }}
            >
              {p("পরবর্তী শিক্ষার্থী", "Next student")}
            </button>
          </div>
          <h2>
            {p("বর্তমান বকেয়া", "Outstanding")} ৳{row.balance}
          </h2>
          {Number(row.balance) > 0 && (
            <>
              <label>
                {p(
                  "নগদ জমা · আংশিক হলে পরিমাণ বদলান",
                  "Cash received · change for partial payment",
                )}
                <input
                  inputMode="decimal"
                  value={value}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    edit(e.target.value);
                    tell("");
                  }}
                />
              </label>
              <strong aria-live="polite">
                {left < 0
                  ? p("বকেয়ার বেশি দেওয়া যাবে না", "Amount exceeds balance")
                  : p("জমার পর বাকি", "Remaining") +
                    " ৳" +
                    (left / 100).toFixed(2)}
              </strong>
              <button
                className="pos-primary"
                disabled={!money(value) || left < 0 || busy}
                onClick={collect}
              >
                {p("জমা নিন", "Receive payment")} ৳{money(value) || "—"}
              </button>
            </>
          )}
          <a href={"/dashboard/canteen/report?student=" + row.student_id}>
            {p("লেনদেন দেখুন", "Transaction history")}
          </a>
        </>
      )}
    </section>
  );
}
