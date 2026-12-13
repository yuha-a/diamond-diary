/* Pure ledger model, amounts in integer JPY. */
(function (g) {
  const date = (s) => {
      let [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d, 12);
    },
    key = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    today = () => key(new Date()),
    add = (s, n) => {
      let d = date(s);
      d.setDate(d.getDate() + n);
      return key(d);
    },
    month = (s, n, day) => {
      let d = date(s),
        x = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
      x.setDate(
        Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()),
      );
      return key(x);
    },
    bounds = (s, day) => {
      let start = month(s, 0, day);
      if (start > s) start = month(s, -1, day);
      let next = month(start, 1, day);
      return { start, end: add(next, -1), next };
    },
    days = (b) => {
      let a = [];
      for (let d = b.start; d <= b.end; d = add(d, 1)) a.push(d);
      return a;
    },
    uid = () =>
      globalThis.crypto?.randomUUID?.() ||
      Date.now().toString(36) + Math.random().toString(36).slice(2),
    sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
  const defaults = () => ({
    startDay: 16,
    categories: [
      { id: "food", name: "食費", color: "#9eb5e1" },
      { id: "fan", name: "推し活", color: "#dca7bd" },
      { id: "travel", name: "旅行・交通", color: "#acd2d0" },
      { id: "daily", name: "日用品", color: "#e8d1a6" },
      { id: "charge", name: "チャージ", color: "#bca9d9" },
      { id: "other", name: "その他", color: "#b4b4c6" },
    ],
    accounts: [],
    methods: [],
    entries: [],
    closed: {},
    claimed: {},
    rules: [],
  });
  const get = (s, id) => s.accounts.find((a) => a.id === id),
    method = (s, id) => s.methods.find((a) => a.id === id),
    isCard = (a) => a?.type === "card",
    counted = (s, e) =>
      e.kind === "expense"
        ? e.mode === "charge"
          ? 0
          : e.amount
        : e.kind === "charge" && e.mode === "charge"
          ? e.amount
          : 0;
  function movements(e) {
    let a = e.amount;
    switch (e.kind) {
      case "expense":
        return [[e.from, -a]];
      case "income":
        return [[e.to, a]];
      case "transfer":
      case "charge":
      case "settle":
      case "saving":
        return [
          [e.from, -a],
          [e.to, a],
        ];
      case "adjust":
        return [[e.to, a]];
      default:
        return [];
    }
  }
  function balances(s, until = "9999-12-31") {
    let r = Object.fromEntries(
      s.accounts.map((a) => [a.id, a.openingDate <= until ? a.opening : 0]),
    );
    for (let e of s.entries)
      if (e.date <= until)
        for (let [id, v] of movements(e)) if (id in r) r[id] += v;
    return r;
  }
  function totals(s, b) {
    let es = s.entries.filter((e) => e.date >= b.start && e.date <= b.end),
      income = sum(
        es.filter((e) => e.kind === "income"),
        (e) => e.amount,
      ),
      expense = sum(es, (e) => counted(s, e)),
      actual = sum(
        es.filter((e) => e.kind === "expense"),
        (e) => e.amount,
      ),
      saving = sum(
        es.filter((e) => e.kind === "saving"),
        (e) => e.amount,
      );
    return { es, income, expense, actual, saving, net: income - expense };
  }
  function reward(s, d) {
    if (d > today()) return "";
    let es = s.entries.filter((e) => e.date === d);
    if (!es.length && !s.closed[d]) return "";
    return sum(es, (e) => counted(s, e)) === 0 ? "blue" : "rose";
  }
  function validate(s, e) {
    let a = get(s, e.from),
      b = get(s, e.to),
      m = method(s, e.method);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ||
      key(date(e.date)) !== e.date ||
      e.date > today() ||
      !Number.isSafeInteger(e.amount) ||
      !e.amount ||
      (e.kind !== "adjust" && e.amount < 1)
    )
      throw Error("日付・金額を確認してください。");
    if (
      ![
        "expense",
        "income",
        "charge",
        "transfer",
        "saving",
        "settle",
        "adjust",
      ].includes(e.kind)
    )
      throw Error("記録種別が不正です");
    if (
      ["expense", "charge", "transfer", "saving", "settle"].includes(e.kind) &&
      (!a || a.openingDate > e.date)
    )
      throw Error("支払元と口座の開始日を確認してください。");
    if (
      ["income", "charge", "transfer", "saving", "settle", "adjust"].includes(
        e.kind,
      ) &&
      (!b || b.openingDate > e.date)
    )
      throw Error("入金先と口座の開始日を確認してください。");
    if (
      ["expense", "charge"].includes(e.kind) &&
      (!m || !s.categories.some((c) => c.id === e.category))
    )
      throw Error("支払い方法とカテゴリを設定してください。");
    if (e.kind === "expense" && m.account !== e.from)
      throw Error("支払い方法と支払元が一致しません。");
    if (
      e.kind === "charge" &&
      (m.account !== e.to || isCard(b) || b.type !== "wallet")
    )
      throw Error(
        "チャージ先は支払い方法に紐付く電子マネー口座にしてください。",
      );
    if (
      ["charge", "transfer", "saving", "settle"].includes(e.kind) &&
      e.from === e.to
    )
      throw Error("異なる口座を選択してください。");
    if (e.kind === "settle" && (!isCard(b) || isCard(a)))
      throw Error("引落先はクレジットカードを指定してください。");
    if (["transfer", "saving"].includes(e.kind) && (isCard(a) || isCard(b)))
      throw Error("振替にはカード以外の口座を指定してください。");
    if (e.kind === "saving" && b.type !== "saving")
      throw Error("貯金口座を指定してください。");
    if (e.kind === "income" && isCard(b))
      throw Error("収入先はカード以外の口座にしてください。");
    return e;
  }
  function generate(s, now = today()) {
    let added = 0;
    for (let r of s.rules) {
      if (!r.active) continue;
      let d = r.start;
      for (
        let i = 0;
        i < 1200 && d <= now && (!r.end || d <= r.end);
        i++, d = month(r.start, i, r.day)
      ) {
        let id = `rec_${r.id}_${d}`;
        if (s.entries.some((e) => e.id === id) || (r.skip || []).includes(d))
          continue;
        let e = { ...r.template, id, date: d, ruleId: r.id };
        try {
          validate(s, e);
          s.entries.push(e);
          added++;
        } catch {
          /* invalid setup is shown by UI, never creates invalid ledger */
        }
      }
    }
    return added;
  }
  function statement(s, a, ref) {
    let close = month(ref, 0, a.closeDay);
    if (close < ref) close = month(ref, 1, a.closeDay);
    let prior = month(close, -1, a.closeDay),
      due = month(
        close,
        a.dueOffset ?? (a.dueDay <= a.closeDay ? 1 : 0),
        a.dueDay,
      );
    if (due <= close) due = month(close, 1, a.dueDay);
    let es = s.entries.filter(
      (e) => e.date > prior && e.date <= close && e.kind !== "settle",
    );
    let use = -sum(es, (e) =>
      sum(
        movements(e).filter(([id]) => id === a.id),
        (x) => x[1],
      ),
    );
    return { start: add(prior, 1), close, due, use };
  }
  g.DD = {
    date,
    key,
    today,
    add,
    month,
    bounds,
    days,
    uid,
    sum,
    defaults,
    get,
    method,
    counted,
    movements,
    balances,
    totals,
    reward,
    validate,
    generate,
    statement,
  };
  if (typeof module !== "undefined") module.exports = g.DD;
})(globalThis);
