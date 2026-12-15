"use client";
import { useState, useEffect, useRef } from "react";
import { useLocale } from "./Locale";
import Lookup, { Identity, posRequest } from "./POSLookup";
import { bill, cents, validRequest } from "@/lib/pos.mjs";
import { methods, money } from "@/lib/finance-policy.mjs";

const ledger = "/dashboard/finance/canteen";
const categories = ["Snacks", "Drinks", "Stationery"];
const bn = {
  Snacks: "নাশতা",
  Drinks: "পানীয়",
  Stationery: "শিক্ষাসামগ্রী",
  cash: "নগদ",
  bank: "ব্যাংক",
  bkash: "বিকাশ",
  nagad: "নগদ (Nagad)",
  other: "অন্যান্য",
};
const amount = (n) => "৳" + (n / 100).toFixed(2);
function Editor({ items, categories, onSave }) {
  const { pick: p } = useLocale();
  const [id, choose] = useState(""),
    [status, set] = useState("");
  const item = items.find((i) => i.id === id);
  return (
    <details className="pos-box">
      <summary>{p("পণ্য ও দাম ব্যবস্থাপনা", "Manage products & prices")}</summary>
      <select
        aria-label={p("পণ্য", "Product")}
        value={id}
        disabled={status === "busy"}
        onChange={(e) => {
          choose(e.target.value);
          set("");
        }}
      >
        <option value="">{p("নতুন পণ্য", "New product")}</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {p(i.name, i.english || i.name)} ·{" "}
            {i.active ? "৳" + i.price : p("নিষ্ক্রিয়", "Inactive")}
          </option>
        ))}
      </select>
      <form
        className="pos-fields"
        key={id + item?.revision}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const data = {
            id: item?.id,
            revision: item?.revision,
            name: f.get("name").trim(),
            english: f.get("english").trim(),
            price: money(f.get("price")),
            category: f.get("category").trim(),
            active: f.has("active"),
          };
          if (!validRequest("product", data)) return set("invalid");
          set("busy");
          try {
            const row = await posRequest("product", data);
            onSave(row);
            choose(row.id);
            set("ok");
          } catch {
            set("error");
          }
        }}
      >
        <label>
          {p("নাম", "Name")}
          <input
            required
            name="name"
            maxLength={60}
            defaultValue={item?.name}
          />
        </label>
        <label>
          {p("ইংরেজি (ঐচ্ছিক)", "English (optional)")}
          <input
            name="english"
            maxLength={60}
            defaultValue={item?.english || ""}
          />
        </label>
        <label>
          {p("বিভাগ", "Category")}
          <input
            required
            name="category"
            list="pos-categories"
            maxLength={40}
            defaultValue={item?.category}
          />
        </label>
        <datalist id="pos-categories">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
        <label>
          {p("দাম", "Price")} ৳
          <input
            name="price"
            required
            inputMode="decimal"
            defaultValue={item?.price ?? ""}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="active"
            defaultChecked={item?.active ?? true}
          />{" "}
          {p("সক্রিয়", "Active")}
        </label>
        <button disabled={status === "busy"}>
          {p("পণ্য সংরক্ষণ", "Save product")}
        </button>
      </form>
      <small role="status">
        {status === "invalid"
          ? p("নাম, বিভাগ ও দাম যাচাই করুন", "Check name, category and price")
          : status === "ok"
            ? p("সংরক্ষিত", "Saved")
            : status === "error"
              ? p(
                  "নিশ্চিত হয়নি। পেজ রিফ্রেশ করুন।",
                  "Unconfirmed. Reload to check.",
                )
              : ""}
      </small>
    </details>
  );
}

export default function POS({ actor, products, classes }) {
  const { pick: p } = useLocale();
  const [items, update] = useState(products || []),
    [student, select] = useState(null),
    [cat, filter] = useState(""),
    [cart, change] = useState([]),
    [mode, pay] = useState("credit"),
    [partial, input] = useState(""),
    [method, via] = useState("cash"),
    [reference, ref] = useState(""),
    [pending, hold] = useState(null),
    [busy, setBusy] = useState(false),
    [message, tell] = useState("");
  const search = useRef(),
    lock = useRef(false);
  const key = "canteen-pos:" + actor;
  useEffect(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key));
      if (data) {
        hold(data);
        tell("retry");
      }
    } catch {
      tell("storage");
    }
  }, [key]);
  const name = (i) => p(i.name, i.english || i.name);
  const groups = [...new Set([...categories, ...items.map((i) => i.category)])];
  const [frequency, rank] = useState({});
  useEffect(() => {
    try {
      rank(JSON.parse(localStorage.getItem("pos-popular") || "{}") || {});
    } catch {}
  }, []);
  const available = items
    .filter((i) => i.active)
    .sort((a, b) => (frequency[b.id] || 0) - (frequency[a.id] || 0));
  const total = bill(cart),
    paid = mode === "full" ? total : mode === "credit" ? 0 : cents(partial);
  const valid =
    student &&
    total > 0 &&
    total < 1e12 &&
    (mode !== "partial" || (paid > 0 && paid < total));
  const stale = cart.some(
    (l) => l.id && items.find((i) => i.id === l.id)?.revision !== l.revision,
  );
  const messages = {
    ok: p("বিল সংরক্ষিত। পরবর্তী শিক্ষার্থী খুঁজুন।", "Saved. Find the next student."),
    invalid: p(
      "পণ্য, সংখ্যা ও দাম যাচাই করুন (সর্বোচ্চ ৪০টি পণ্য)।",
      "Check items, quantities and prices (40 lines max).",
    ),
    retry: p(
      "ফলাফল নিশ্চিত হয়নি। একই বিল আবার পাঠান।",
      "Unconfirmed. Retry this same bill.",
    ),
    storage: p("Session storage চালু করুন", "Enable session storage"),
    conflict: p(
      "বিল গৃহীত হয়নি। দাম ও ভর্তি যাচাই করে রিফ্রেশ করুন।",
      "Rejected. Check prices and enrollment and reload.",
    ),
  };
  function adjust(index, qty) {
    if (qty > 999) return;
    change(
      cart
        .map((l, i) => (i === index ? { ...l, qty } : l))
        .filter((l) => l.qty),
    );
  }
  function add(item) {
    tell("");
    const i = cart.findIndex((l) => l.id && l.id === item.id);
    if (i >= 0) return adjust(i, cart[i].qty + 1);
    if (cart.length >= 40 || !item.name || !money(item.price)) {
      tell("invalid");
      return false;
    }
    change([
      ...cart,
      {
        id: item.id,
        revision: item.revision,
        name: item.name,
        english: item.english,
        price: money(item.price),
        qty: 1,
      },
    ]);
    return true;
  }
  async function save() {
    if (lock.current) return;
    const data = pending || {
      request_id: crypto.randomUUID(),
      student_id: student.student_id,
      enrollment_id: student.enrollment_id,
      lines: cart,
      total: (total / 100).toFixed(2),
      paid: paid ? (paid / 100).toFixed(2) : "0",
      method,
      reference: paid ? reference.trim() : "",
    };
    if (!validRequest("sale", data)) return tell("invalid");
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch {
      return tell("storage");
    }
    lock.current = true;
    setBusy(true);
    hold(data);
    tell("");
    try {
      const result = await posRequest("sale", data);
      if (!result.duplicate) {
        const counts = { ...frequency };
        for (const l of data.lines)
          if (l.id) counts[l.id] = (counts[l.id] || 0) + 1;
        rank(counts);
        try {
          localStorage.setItem("pos-popular", JSON.stringify(counts));
        } catch {}
      }
      sessionStorage.removeItem(key);
      hold(null);
      change([]);
      select(null);
      pay("credit");
      input("");
      via("cash");
      ref("");
      tell("ok");
      requestAnimationFrame(() => search.current?.focus());
    } catch (e) {
      if (["409", "400"].includes(e.message)) {
        sessionStorage.removeItem(key);
        hold(null);
        tell("conflict");
      } else tell("retry");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="pos">
      <header>
        <h1>{p("ক্যান্টিন", "Canteen")}</h1>
        <a href={ledger}>{p("খতিয়ান ও আদায়", "Ledger & collections")}</a>
        <a href="/dashboard/canteen/report">
          {p("ক্লাসের বকেয়া", "Class dues")}
        </a>
      </header>
      {message && <strong role="status">{messages[message]}</strong>}
      {pending ? (
        <div className="pos-box">
          {p("বিল", "Bill")} ৳{pending.total} · {p("জমা", "Paid")} ৳
          {pending.paid}{" "}
          <a href={ledger + "/" + pending.student_id}>
            {p("খতিয়ান", "Ledger")}
          </a>
          <button className="pos-primary" disabled={busy} onClick={save}>
            {busy ? p("সংরক্ষণ হচ্ছে…", "Saving…") : p("আবার পাঠান", "Retry")}
          </button>
        </div>
      ) : (
        <>
          <section className="pos-box">
            {student ? (
              <div className="pos-row">
                <Identity row={student} />
                <strong>
                  {p("আগের বকেয়া", "Previous due")} ৳{student.balance}
                </strong>
                <a href={"/dashboard/students/" + student.student_id}>
                  {p("প্রোফাইল", "Profile")}
                </a>
                <a href={ledger + "/" + student.student_id}>
                  {p("আদায়", "Collect")}
                </a>
                <a
                  href={
                    "/dashboard/canteen/report?student=" + student.student_id
                  }
                >
                  {p("মাসিক বিবরণী", "Statement")}
                </a>
                <button
                  onClick={() => {
                    select(null);
                    requestAnimationFrame(() => search.current?.focus());
                  }}
                >
                  {p("পরিবর্তন", "Change")}
                </button>
              </div>
            ) : (
              <Lookup
                classes={classes}
                input={search}
                onSelect={(s) => {
                  select(s);
                  tell("");
                }}
              />
            )}
          </section>
          {!products ? (
            <p role="alert">
              {p(
                "ক্যাটালগ পাওয়া যায়নি। সংযোগ ও migration 029 যাচাই করুন।",
                "Catalog unavailable. Check connection and migration 029.",
              )}
            </p>
          ) : (
            <>
              <div className="pos-layout">
                <section className="pos-box">
                  <div className="pos-tabs">
                    {[
                      "",
                      ...groups.filter((g) =>
                        available.some((i) => i.category === g),
                      ),
                    ].map((g) => (
                      <button
                        key={g}
                        aria-pressed={cat === g}
                        onClick={() => filter(g)}
                      >
                        {g ? p(bn[g] || g, g) : p("সব", "All")}
                      </button>
                    ))}
                  </div>
                  {!available.length && (
                    <small>
                      {p(
                        "নিচে পণ্যের দাম দিয়ে সক্রিয় করুন অথবা নিজে পণ্য লিখুন।",
                        "Set prices and activate products below or add a custom item.",
                      )}
                    </small>
                  )}
                  <div className="pos-products">
                    {available
                      .filter((i) => !cat || cat === i.category)
                      .map((i) => (
                        <button key={i.id} onClick={() => add(i)}>
                          {name(i)}
                          <strong>৳{i.price}</strong>
                        </button>
                      ))}
                  </div>
                  <details>
                    <summary>＋ {p("অন্য পণ্য", "Custom item")}</summary>
                    <form
                      className="pos-fields"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        if (
                          add({
                            name: f.get("name").trim(),
                            price: f.get("price"),
                          })
                        )
                          e.currentTarget.reset();
                      }}
                    >
                      <label>
                        {p("পণ্যের নাম", "Item name")}
                        <input name="name" required maxLength={60} />
                      </label>
                      <label>
                        {p("একক দাম", "Unit price")} ৳
                        <input name="price" inputMode="decimal" required />
                      </label>
                      <button>{p("যোগ করুন", "Add")}</button>
                    </form>
                  </details>
                </section>
                <section className="pos-box">
                  <h2>{p("বর্তমান বিল", "Current bill")}</h2>
                  {!cart.length && (
                    <small>
                      {p("বিলে যোগ করতে পণ্য চাপুন", "Tap a product to add it")}
                    </small>
                  )}
                  {cart.map((l, i) => (
                    <div className="pos-line" key={i}>
                      <span>
                        {name(l)}
                        <small>৳{l.price}</small>
                      </span>
                      <button
                        aria-label={"− " + name(l)}
                        onClick={() => adjust(i, l.qty - 1)}
                      >
                        −
                      </button>
                      {l.qty}
                      <button
                        aria-label={"+ " + name(l)}
                        onClick={() => adjust(i, l.qty + 1)}
                      >
                        +
                      </button>
                      <b>{amount(cents(l.price) * l.qty)}</b>
                    </div>
                  ))}
                  {stale && (
                    <strong role="alert">
                      {p(
                        "দাম পরিবর্তিত হয়েছে। পণ্য সরিয়ে আবার যোগ করুন।",
                        "Catalog changed. Remove and re-add changed items.",
                      )}
                    </strong>
                  )}
                  <div className="pos-tabs">
                    {[
                      ["credit", "বাকি", "Credit"],
                      ["partial", "আংশিক", "Partial"],
                      ["full", "সম্পূর্ণ", "Full"],
                    ].map(([v, b, e]) => (
                      <button
                        key={v}
                        aria-pressed={mode === v}
                        onClick={() => pay(v)}
                      >
                        {p(b, e)}
                      </button>
                    ))}
                  </div>
                  {mode === "partial" && (
                    <label>
                      {p("জমা", "Paid")} ৳
                      <input
                        inputMode="decimal"
                        value={partial}
                        onChange={(e) => input(e.target.value)}
                      />
                      {(!paid || paid >= total) && (
                        <small>
                          {p(
                            "শূন্যের বেশি ও মোটের কম দিন",
                            "Enter more than zero and less than total",
                          )}
                        </small>
                      )}
                    </label>
                  )}
                  {mode !== "credit" && (
                    <div className="pos-fields">
                      <select
                        aria-label={p("মাধ্যম", "Method")}
                        value={method}
                        onChange={(e) => via(e.target.value)}
                      >
                        {methods.map((m) => (
                          <option key={m} value={m}>
                            {p(bn[m], m)}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label={p("রেফারেন্স", "Reference")}
                        placeholder={p(
                          "রেফারেন্স (ঐচ্ছিক)",
                          "Reference (optional)",
                        )}
                        maxLength={120}
                        value={reference}
                        onChange={(e) => ref(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="pos-row" aria-live="polite">
                    <b>
                      {p("মোট", "Total")} {amount(total)}
                    </b>
                    <span>
                      {p("নতুন বাকি", "New due")}{" "}
                      {amount(Math.max(0, total - paid))}
                    </span>
                  </div>
                  <button
                    className="pos-primary"
                    disabled={!valid || stale || busy}
                    onClick={save}
                  >
                    {p("সংরক্ষণ ও পরবর্তী শিক্ষার্থী", "Save & next student")}
                  </button>
                </section>
              </div>
              <Editor
                items={items}
                categories={groups}
                onSave={(row) => {
                  filter("");
                  update([row, ...items.filter((i) => i.id !== row.id)]);
                }}
              />
            </>
          )}{" "}
        </>
      )}
    </div>
  );
}
