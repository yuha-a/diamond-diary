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
    appearance: { background: "pair", recordGem: "rose", zeroGem: "serenity" },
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
    plans: [],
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
  // Read-only ledger history. Uses the same signed movements as balances().
  function accountHistory(s, id, until = today()) {
    const account = get(s, id);
    if (!account) return [];
    const rows = [];
    if (account.openingDate <= until)
      rows.push({
        date: account.openingDate,
        index: -1,
        opening: true,
        delta: account.opening,
      });
    s.entries.forEach((entry, index) => {
      if (entry.date > until) return;
      const legs = movements(entry).filter(([accountId]) => accountId === id);
      if (legs.length)
        rows.push({
          entry,
          date: entry.date,
          index,
          opening: false,
          delta: sum(legs, (x) => x[1]),
        });
    });
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.index - b.index);
    let balance = 0;
    return rows.map((row) => ({ ...row, balance: (balance += row.delta) }));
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
    accountHistory,
    totals,
    reward,
    validate,
    generate,
    statement,
  };
  if (typeof module !== "undefined") module.exports = g.DD;
})(globalThis);

/* v1.3: versioned, portable backup. Validation before any write. */
(function (M) {
  const gemColors = [
      "rose",
      "serenity",
      "green",
      "blue",
      "black",
      "red",
      "yellow",
    ],
    themes = ["pair", "green", "blue", "black", "red", "yellow"];
  const appearance = (s) => {
    const a = s?.appearance || {};
    return {
      background: themes.includes(a.background) ? a.background : "pair",
      recordGem: gemColors.includes(a.recordGem) ? a.recordGem : "rose",
      zeroGem: gemColors.includes(a.zeroGem) ? a.zeroGem : "serenity",
    };
  };
  const plain = (x) =>
    !!x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.getPrototypeOf(x) === Object.prototype;
  const validDay = (x) =>
    typeof x === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    M.key(M.date(x)) === x;
  const text = (x) => typeof x === "string";
  const id = (x) =>
    text(x) &&
    /^[A-Za-z0-9_-]{1,180}$/.test(x) &&
    ![
      "__proto__",
      "constructor",
      "prototype",
      "toString",
      "valueOf",
      "hasOwnProperty",
    ].includes(x);
  const dayNum = (x) => Number.isInteger(x) && x >= 1 && x <= 31;
  const amt = (x) => Number.isSafeInteger(x);
  const mode = (x) => ["use", "charge"].includes(x);
  function requireOK(test, label) {
    if (!test) throw Error("バックアップの形式が不正です：" + label);
  }
  function validateState(raw) {
    requireOK(plain(raw), "データ");
    requireOK(
      Object.keys(raw).every((k) =>
        [
          "startDay",
          "appearance",
          "categories",
          "accounts",
          "methods",
          "entries",
          "rules",
          "closed",
          "claimed",
          "plans",
        ].includes(k),
      ),
      "未対応のデータ項目",
    );
    let n = structuredClone(raw);
    if (n.plans === undefined) n.plans = [];
    requireOK(dayNum(n.startDay), "集計開始日");
    for (const k of [
      "categories",
      "accounts",
      "methods",
      "entries",
      "rules",
      "plans",
    ]) {
      requireOK(Array.isArray(n[k]), k);
      let ids = new Set();
      for (const x of n[k]) {
        requireOK(plain(x) && id(x.id) && !ids.has(x.id), k + " ID");
        ids.add(x.id);
      }
    }
    for (const x of n.plans)
      requireOK(
        validDay(x.date) &&
          text(x.note) &&
          x.note.trim() &&
          x.note.length <= 100 &&
          amt(x.amount) &&
          x.amount > 0 &&
          ["pending", "done", "cancelled"].includes(x.status),
        "支出予定",
      );
    for (const x of n.categories)
      requireOK(
        text(x.name) && x.name.trim() && /^#[0-9a-f]{6}$/i.test(x.color),
        "カテゴリ",
      );
    for (const x of n.accounts) {
      requireOK(
        text(x.name) &&
          x.name.trim() &&
          ["bank", "cash", "wallet", "saving", "card"].includes(x.type) &&
          amt(x.opening) &&
          validDay(x.openingDate) &&
          x.openingDate <= M.today(),
        "口座",
      );
      if (x.type === "card")
        requireOK(
          x.opening <= 0 &&
            dayNum(x.closeDay) &&
            dayNum(x.dueDay) &&
            (x.dueOffset === undefined || [0, 1, 2].includes(x.dueOffset)),
          "カード",
        );
    }
    for (const x of n.methods)
      requireOK(
        text(x.name) &&
          x.name.trim() &&
          mode(x.mode) &&
          !!M.get(n, x.account) &&
          (x.mode !== "charge" || M.get(n, x.account).type === "wallet"),
        "支払い方法",
      );
    function entry(e) {
      requireOK(
        plain(e) &&
          [
            "expense",
            "income",
            "charge",
            "transfer",
            "saving",
            "settle",
            "adjust",
          ].includes(e.kind) &&
          amt(e.amount) &&
          mode(e.mode) &&
          validDay(e.date) &&
          ["from", "to", "method", "category", "note"].every((k) => text(e[k])),
        "取引",
      );
      requireOK(
        ["from", "to"].every((k) => !e[k] || !!M.get(n, e[k])) &&
          (!e.method || !!M.method(n, e.method)) &&
          (!e.category || n.categories.some((c) => c.id === e.category)),
        "取引の参照先",
      );
      if (e.ruleId !== undefined) requireOK(id(e.ruleId), "定期記録ID");
    }
    for (const e of n.entries) {
      entry(e);
      M.validate(n, e);
    }
    for (const r of n.rules) {
      requireOK(
        validDay(r.start) &&
          dayNum(r.day) &&
          (!r.end || (validDay(r.end) && r.end >= r.start)) &&
          typeof r.active === "boolean" &&
          Array.isArray(r.skip) &&
          r.skip.every(validDay),
        "定期登録",
      );
      entry(r.template);
      requireOK(
        ["expense", "income"].includes(r.template.kind) &&
          r.template.amount > 0,
        "定期登録種別",
      );
      M.validate(n, {
        ...r.template,
        date: r.start > M.today() ? M.today() : r.start,
      });
    }
    for (const k of ["closed", "claimed"]) {
      requireOK(plain(n[k]), k);
      for (const [d, v] of Object.entries(n[k]))
        requireOK(validDay(d) && d <= M.today() && v === true, k + " 日付");
    }
    if (n.appearance !== undefined) {
      requireOK(
        plain(n.appearance) &&
          themes.includes(n.appearance.background) &&
          gemColors.includes(n.appearance.recordGem) &&
          gemColors.includes(n.appearance.zeroGem),
        "カラー設定",
      );
    }
    n.appearance = appearance(n);
    requireOK(
      new TextEncoder().encode(JSON.stringify(n)).length <= 700000,
      "保存容量（700KB）",
    );
    return n;
  }
  function makeBackup(state, owner) {
    return {
      format: "diamond-diary",
      version: 1,
      exportedAt: new Date().toISOString(),
      owner: owner ?? null,
      state: structuredClone(state),
    };
  }
  function readBackup(raw, owner) {
    requireOK(plain(raw), "JSON");
    if (raw.format === "diamond-diary") {
      requireOK(raw.version === 1, "未対応のバージョン");
      if (raw.owner !== (owner ?? null))
        throw Error("このアカウントのバックアップではありません。");
      return {
        state: validateState(raw.state),
        legacy: false,
        exportedAt: raw.exportedAt,
      };
    }
    requireOK(!("format" in raw) && !("version" in raw), "ファイル種類");
    return { state: validateState(raw), legacy: true, exportedAt: null };
  }
  Object.assign(M, { appearance, makeBackup, readBackup, validateState });
})(globalThis.DD);
