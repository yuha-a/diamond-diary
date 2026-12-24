"use strict";
const M = DD,
  $ = (id) => document.getElementById(id),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  yen = (n) => "¥" + Number(n).toLocaleString("ja-JP"),
  fmt = (d) => d.slice(5).replace("-", "/"),
  opt = (v, n, sel) =>
    `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(n)}</option>`,
  btn = (a, n, id = "", cls = "secondary") =>
    `<button class="${cls}" data-act="${a}" data-id="${esc(id)}">${n}</button>`,
  card = (title, content, extra = "") =>
    `<section class="card"><div class="section-title"><h2>${title}</h2>${extra}</div>${content}</section>`,
  field = (n, x) => `<div class="field"><label>${n}</label>${x}</div>`,
  input = (n, v = "", type = "text", extra = "") =>
    `<input name="${n}" type="${type}" value="${esc(v)}" ${extra}>`,
  select = (n, options, v) =>
    `<select name="${n}">${options.map(([id, name]) => opt(id, name, v)).join("")}</select>`,
  kinds = {
    expense: "支出",
    income: "収入",
    charge: "チャージ",
    transfer: "振替",
    saving: "貯金",
    settle: "カード引落",
    adjust: "残高修正",
  },
  types = {
    bank: "銀行口座",
    cash: "現金",
    wallet: "電子マネー",
    saving: "貯金口座",
    card: "クレジットカード",
  },
  gem = (c = "rose", size = 20, choice = null) => {
    const pal =
      GEM_PALETTES[
        choice || M.appearance(s)[c === "blue" ? "zeroGem" : "recordGem"]
      ];
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 36" aria-hidden="true"><path d="M10 3H30L38 13L20 34L2 13Z" fill="${pal[0]}" stroke="${pal[1]}"/><path d="M2 13L20 34L14 13ZM38 13L20 34L26 13Z" fill="${pal[2]}"/><path d="M10 3L14 13L20 3L26 13L30 3M2 13H38M14 13L20 34L26 13" fill="none" stroke="white" stroke-width=".8"/>${c === "blue" ? '<path d="M34 1L35.5 5.5L40 7L35.5 8.5L34 13L32.5 8.5L28 7L32.5 5.5Z" fill="white" stroke="#9993ac" stroke-width=".5"/>' : ""}</svg>`;
  };
let s = M.defaults(),
  tab = "calendar",
  ref = M.today(),
  selected = ref,
  mode = "counted",
  cloud = null,
  user = null,
  rev = 0,
  busy = false,
  edit = null,
  unsub = null,
  profileUnsub = null,
  adminUnsub = null,
  newGems = [],
  gateEpoch = 0,
  pendingRemote = null,
  approved = false;
// Only current asset amounts are concealed. Reveal state is local to this screen.
const revealedAssets = new Set();
let reportRange = "month",
  reportYear = Number(M.today().slice(0, 4));
let wheelLast = 0,
  wheelTravel = 0,
  wheelTurned = false;
let dayWheelLast = 0,
  dayWheelTravel = 0,
  dayWheelTurned = false;
let searchOpen = false,
  searchQuery = "",
  searchLimit = 30;
function closeSearch() {
  searchOpen = false;
  searchQuery = "";
  searchLimit = 30;
}
let historyAccount = "",
  historyMode = "account",
  historyRange = "all",
  historyDirection = "all",
  historyLimit = 30;
const JAR_GEM_SIZE = 34;
function assetAmount(key, n, label) {
  const shown = revealedAssets.has(key);
  return `<button type="button" class="asset-amount" data-act="asset-privacy" data-id="${esc(key)}" data-amount="${esc(n)}" data-label="${esc(label)}" aria-pressed="${shown}" aria-label="${esc(label)}：${shown ? "金額を隠す" : "金額を表示"}">${shown ? yen(n) : "¥*****"}</button>`;
}
function updateAssetAmount(b, shown) {
  b.textContent = shown ? yen(Number(b.dataset.amount)) : "¥*****";
  b.setAttribute("aria-pressed", String(shown));
  b.setAttribute(
    "aria-label",
    b.dataset.label + "：" + (shown ? "金額を隠す" : "金額を表示"),
  );
}
function hideAssets() {
  revealedAssets.clear();
  document
    .querySelectorAll(".asset-amount")
    .forEach((b) => updateAssetAmount(b, false));
}
const GEM_PALETTES = {
  rose: ["#eab4ca", "#c789a5", "#d18da9"],
  serenity: ["#acc5ed", "#819dcb", "#83a1d3"],
  green: ["#a3dcb5", "#559b70", "#63ad82"],
  black: ["#626579", "#272a35", "#333745"],
  red: ["#ed8995", "#bc475b", "#ce5369"],
  yellow: ["#f8df80", "#c39a37", "#e3b84c"],
};
const GEM_NAMES = {
  rose: "ピンク",
  serenity: "ブルー",
  green: "グリーン",
  black: "ブラック",
  red: "レッド",
  yellow: "イエロー",
};
const THEME_NAMES = {
  pair: "ピンク＆ブルー",
  green: "グリーン",
  black: "ブラック",
  red: "レッド",
  yellow: "イエロー",
};
function applyAppearance() {
  document.documentElement.dataset.theme = M.appearance(s).background;
  document
    .querySelector("meta[name=theme-color]")
    ?.setAttribute(
      "content",
      getComputedStyle(document.documentElement)
        .getPropertyValue("--bg")
        .trim(),
    );
}
function appearanceCard() {
  const a = M.appearance(s),
    choices = (key, names) =>
      Object.entries(names)
        .map(([v, n]) => opt(v, n, a[key]))
        .join("");
  return card(
    "カラー設定",
    `<div class="color-settings">${field("通常の記録日ダイヤ", `<div class="color-picker">${gem("rose", 34)}<select id="recordGem">${choices("recordGem", GEM_NAMES)}</select></div>`)}${field("0円Dayダイヤ", `<div class="color-picker">${gem("blue", 34)}<select id="zeroGem">${choices("zeroGem", GEM_NAMES)}</select></div>`)}${field("背景・アプリテーマ", `<select id="background">${choices("background", THEME_NAMES)}</select>`)}<p class="subtle">色は過去のダイヤにも反映されます。0円Dayには小さな星が付きます。</p></div>`,
  );
}
function backupDownload() {
  if (!user?.uid || !approved) return;
  const data = M.makeBackup(s, user?.uid);
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = `diamond-diary-${M.today()}-${new Date().toISOString().slice(11, 19).replaceAll(":", "")}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
async function previewRestore(file) {
  if (!file || busy || !user?.uid || !approved) return;
  let epoch = gateEpoch,
    revision = rev,
    original = s;
  try {
    if (file.size > 5000000) throw Error("ファイルが大きすぎます（5MBまで）。");
    const b = M.readBackup(JSON.parse(await file.text()), user?.uid);
    if (epoch !== gateEpoch || s !== original || tab !== "settings") return;
    const target = $("restorePreview");
    if (!target) return;
    target.innerHTML = `<div class="restore-panel"><strong>復元する内容</strong><p>記録 ${b.state.entries.length} 件・予定 ${b.state.plans.length} 件・口座 ${b.state.accounts.length} 件・ダイヤ ${Object.keys(b.state.claimed).length} 粒</p><p>現在の家計簿をすべて置き換えます。追加・結合ではありません。</p>${b.legacy ? "<p>旧形式のJSONです。所有者を確認できないため、自分のファイルか確認してください。</p>" : ""}<label class="restore-check"><input type="checkbox" id="restoreAck"> 現在のデータをバックアップし、上書きに同意します</label><div class="actions"><button type="button" class="secondary" id="restoreCancel">キャンセル</button><button type="button" class="primary danger" id="restoreDo" disabled>復元する</button></div></div>`;
    const ack = $("restoreAck"),
      go = $("restoreDo");
    ack.onchange = () => (go.disabled = !ack.checked);
    $("restoreCancel").onclick = () => (target.innerHTML = "");
    go.onclick = async () => {
      if (
        !ack.checked ||
        busy ||
        epoch !== gateEpoch ||
        revision !== rev ||
        s !== original
      )
        return toast("データが更新されました。ファイルを再選択してください。");
      if (!confirm("現在の家計簿をバックアップの内容で上書きしますか？"))
        return;
      go.disabled = true;
      const ok = await mutate((n) => {
        for (const k of Object.keys(n)) delete n[k];
        Object.assign(n, structuredClone(b.state));
      });
      if (ok) toast("バックアップを復元しました。");
      else go.disabled = false;
    };
  } catch (e) {
    toast(
      e instanceof SyntaxError ? "JSONファイルを読み込めません。" : e.message,
    );
  }
}
const period = () => M.bounds(ref, s.startDay),
  aName = (id) => M.get(s, id)?.name || "—",
  cName = (id) => s.categories.find((c) => c.id === id)?.name || "—",
  mName = (id) => M.method(s, id)?.name || "—",
  actual = (e) => (e.kind === "expense" ? e.amount : 0),
  sum = M.sum;
let timer;
function toast(msg) {
  $("toast").textContent = msg;
  $("toast").classList.remove("hidden");
  clearTimeout(timer);
  timer = setTimeout(() => $("toast").classList.add("hidden"), 3500);
}
function gate(msg) {
  closeSearch();
  hideAssets();
  document.documentElement.dataset.theme = "pair";
  stopJar();
  $("gate").classList.remove("hidden");
  $("app").classList.add("hidden");
  $("navWrap").classList.add("hidden");
  $("gateMsg").textContent = msg;
  $("gateOut").classList.toggle("hidden", !user);
  $("login").classList.toggle("hidden", !!user);
}
function show() {
  closeSearch();
  hideAssets();
  historyAccount = "";
  historyMode = "account";
  historyRange = "all";
  historyDirection = "all";
  historyLimit = 30;
  reportRange = "month";
  reportYear = Number(M.today().slice(0, 4));
  $("gate").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("navWrap").classList.remove("hidden");
  $("userLabel").textContent = user?.displayName || "家計簿";
  render();
}
function syncText(t) {
  $("sync").textContent = t;
}
async function mutate(fn) {
  if (busy || !cloud || !user?.uid || !approved) return false;
  busy = true;
  let next = structuredClone(s);
  try {
    next.plans ??= [];
    fn(next);
    for (let d of Object.keys(next.claimed))
      if (!M.reward(next, d)) delete next.claimed[d];
    {
      let epoch = gateEpoch,
        uid = user?.uid;
      if (!cloud || !uid || !approved)
        throw Error("承認済みログインが必要です");
      syncText("同期中…");
      let written = await cloud.write(uid, rev, next);
      if (epoch !== gateEpoch || uid !== user?.uid || !approved) return false;
      s = next;
      rev = written;
      syncText("同期済み");
    }
    render();
    return true;
  } catch (e) {
    toast(e.message || "保存に失敗しました");
    syncText("保存できませんでした");
    return false;
  } finally {
    busy = false;
    if (pendingRemote) {
      let r = pendingRemote;
      pendingRemote = null;
      if (approved && r.rev > rev) {
        s = r.state;
        rev = r.rev;
        render();
        syncText("同期済み");
      }
    }
  }
}
function render() {
  applyAppearance();
  stopJar();
  let p = period(),
    t = M.totals(s, p);
  const yearly = tab === "report" && reportRange === "year";
  $("periodControls").classList.toggle(
    "hidden",
    !(
      ["calendar", "report", "plans", "assets", "collection"].includes(tab) &&
      !(tab === "calendar" && searchOpen)
    ),
  );
  $("period").textContent = yearly
    ? `${reportYear}年 1/1 ～ 12/31`
    : `${p.start.replaceAll("-", "/")} ～ ${p.end.replaceAll("-", "/")}`;
  $("prev").setAttribute("aria-label", yearly ? "前年" : "前の期間");
  $("next").setAttribute("aria-label", yearly ? "翌年" : "次の期間");
  $("nav").innerHTML = [
    ["calendar", "▦", "記録"],
    ["report", "◔", "分析"],
    ["plans", "□", "予定"],
    ["assets", "▤", "資産"],
    ["collection", "◇", "収集"],
    ["settings", "⚙", "設定"],
  ]
    .map(
      ([id, i, n]) =>
        `<button data-tab="${id}" class="${id === tab ? "active" : ""}"><span style="font-size:23px;line-height:1">${i}</span>${n}</button>`,
    )
    .join("");
  if (tab === "calendar" && searchOpen) {
    searchView();
    return;
  }
  ({
    calendar: calendar,
    report: report,
    plans: plans,
    assets: assets,
    collection: collection,
    settings: settings,
  })[tab](p, t);
  if (tab === "calendar") {
    attachCalendarSwipe($("calScroll"));
    attachDaySwipe($("dailyRecord"));
  }
}
function calendarBlock(b, p) {
  let ds = M.days(b),
    prefix = M.date(b.start).getDay(),
    cells = Array(prefix).fill("");
  cells.push(...ds);
  while (cells.length % 7) cells.push("");
  return `<div class="period-block" ${b.start === p.start ? 'id="currentPeriod"' : ""}><h3>${b.start.slice(0, 4)}年 ${fmt(b.start)} – ${fmt(b.end)}</h3><div class="week">${cells
    .map((d) => {
      if (!d) return '<span class="day out"></span>';
      let es = s.entries.filter((e) => e.date === d),
        r = M.reward(s, d),
        n = sum(es, (e) => M.counted(s, e));
      return `<button data-day="${d}" class="day ${d === selected ? "selected" : ""} ${d === M.today() ? "today" : ""} ${d > M.today() ? "future" : ""}"><span class="num">${Number(d.slice(-2))}</span><span class="amount">${es.length || s.closed[d] ? yen(n) : "—"}</span><span class="dots">${[
        ...new Set(es.map((e) => e.category)),
      ]
        .slice(0, 4)
        .map(
          (id) =>
            `<i class="dot" style="background:${esc(s.categories.find((c) => c.id === id)?.color || "#aaa")}"></i>`,
        )
        .join(
          "",
        )}</span>${(s.plans || []).some((x) => x.date === d && x.status === "pending") ? '<span class="plan-mark">予定</span>' : ""}${r ? `<span class="gemtiny" style="opacity:${s.claimed[d] ? 1 : 0.45}">${gem(r, 15)}</span>` : ""}</button>`;
    })
    .join("")}</div></div>`;
}
function calendar(p, t) {
  const grid = calendarBlock(p, p);
  let es = s.entries.filter((e) => e.date === selected),
    r = M.reward(s, selected),
    future = selected > M.today();
  $("view").innerHTML =
    card(
      "縦スクロールカレンダー",
      `<div class="weekdays">${["日", "月", "火", "水", "木", "金", "土"].map((d) => `<span>${d}</span>`).join("")}</div><div id="calScroll" class="calendar-scroll" style="position:relative">${grid}</div><p class="subtle">上下にスワイプすると1期間ずつ移動します。上の矢印でも移動できます。ページ全体をスクロールする場合はカレンダーの外側を操作してください。</p>`,
      btn("search-open", "検索", "", "secondary"),
    ) +
    '<div id="dailyRecord" class="daily-swipe">' +
    card(
      "日別の記録",
      `<div class="day-controls"><button type="button" class="arrow" data-act="day-shift" data-id="-1" aria-label="前の日">‹</button><strong>${selected.replaceAll("-", "/")}${selected === M.today() ? "（今日）" : ""}</strong><button type="button" class="arrow" data-act="day-shift" data-id="1" aria-label="次の日">›</button></div><p class="subtle day-swipe-hint">左右にスワイプして日付を変更</p>` +
        (es.map(entryRow).join("") || '<p class="empty">記録なし</p>'),
      future ? "" : btn("entry", "＋ 記録", "", "primary"),
    ) +
    "</div>" +
    card(
      "この日の支出予定",
      (s.plans || [])
        .filter((x) => x.date === selected)
        .map(
          (x) =>
            `<div class="entry"><div class="desc"><strong>${esc(x.note)}</strong><small>${{ pending: "未払い", done: "支払済み", cancelled: "取消" }[x.status]}</small></div><div class="value">${yen(x.amount)}</div>${btn("plan", "編集", x.id, "iconbtn")}</div>`,
        )
        .join("") || '<p class="empty">予定なし</p>',
      btn("plan", "＋ 予定", "", "secondary"),
    ) +
    (!future
      ? card(
          "今日のダイヤ",
          `<p>${r ? gem(r, 22) + " " + (r === "blue" ? "0円Day" : "記録Day") : "未記録の日です"}</p><div class="actions">${!es.length ? btn("closed", s.closed[selected] ? "0円Dayを取り消す" : "0円Dayを記録") : ""}${r ? `<button class="primary" data-act="claim" ${s.claimed[selected] ? "disabled" : ""}>${s.claimed[selected] ? "獲得済み" : "ダイヤを獲得"}</button>` : ""}</div>`,
        )
      : "");
}
// Search is local to the signed-in user's already-loaded ledger.
const normalizeSearch = (v) =>
  String(v ?? "")
    .normalize("NFKC")
    .toLowerCase();
function matchingEntries(query) {
  const terms = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return s.entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry: e }) => {
      const date = M.date(e.date);
      const searchable = normalizeSearch(
        [
          e.note,
          kinds[e.kind],
          e.method && mName(e.method),
          e.category && cName(e.category),
          e.from && aName(e.from),
          e.to && aName(e.to),
          e.date,
          e.date.replaceAll("-", "/"),
          fmt(e.date),
          `${date.getMonth() + 1}/${date.getDate()}`,
          `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`,
          e.amount,
          yen(e.amount),
          e.ruleId ? "定期" : "",
        ]
          .filter((x) => x !== "" && x != null)
          .join(" "),
      );
      return terms.every((term) => searchable.includes(term));
    })
    .sort(
      (a, b) => b.entry.date.localeCompare(a.entry.date) || b.index - a.index,
    )
    .map((x) => x.entry);
}
function searchResults() {
  const target = $("searchResults");
  if (!target) return;
  if (!searchQuery.trim()) {
    target.innerHTML = '<p class="empty">キーワードを入力してください。</p>';
    return;
  }
  const matches = matchingEntries(searchQuery);
  target.innerHTML =
    `<p class="history-count" role="status">${matches.length}件の記録</p>` +
    (matches
      .slice(0, searchLimit)
      .map((e) => {
        const accounts = [e.from && aName(e.from), e.to && aName(e.to)]
          .filter(Boolean)
          .join(" → ");
        const meta = [
          kinds[e.kind],
          e.method && mName(e.method),
          e.category && cName(e.category),
          accounts,
          e.ruleId ? "定期" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return `<div class="search-result"><div class="entry"><div class="desc"><strong>${esc(e.note || kinds[e.kind])}</strong><small>${esc(e.date)} · ${esc(meta)}</small></div><div class="value">${yen(e.amount)}${["expense", "charge"].includes(e.kind) ? `<small>計上 ${yen(M.counted(s, e))}</small>` : ""}</div></div><div class="row-actions">${btn("search-day", "日付へ", e.id, "iconbtn")}${e.kind === "adjust" ? "" : btn("entry", "編集", e.id, "iconbtn")}</div></div>`;
      })
      .join("") || '<p class="empty">該当する記録なし</p>') +
    (matches.length > searchLimit
      ? btn(
          "search-more",
          "さらに表示 (" + Math.min(30, matches.length - searchLimit) + "件)",
          "",
          "secondary full",
        )
      : "");
}
function searchView() {
  $("view").innerHTML = card(
    "記録を検索",
    `<div class="record-search"><label for="recordSearch">全期間の記録</label><div class="search-input-row"><input type="search" id="recordSearch" value="${esc(searchQuery)}" placeholder="内容・カテゴリ・口座・金額など" maxlength="200" autocomplete="off" enterkeyhint="search"><button type="button" class="iconbtn" data-act="search-clear">クリア</button></div><p class="subtle">複数のキーワードはスペースで区切って検索できます。</p></div><div id="searchResults"></div>`,
    btn("search-close", "カレンダーへ戻る", "", "secondary"),
  );
  searchResults();
}
function turnPeriod(direction) {
  if (tab === "assets") hideAssets();
  if (tab === "report" && reportRange === "year") {
    reportYear = Math.min(9998, Math.max(1000, reportYear + direction));
  } else {
    const p = period();
    ref = selected = direction < 0 ? M.add(p.start, -1) : p.next;
  }
  render();
}
function attachCalendarSwipe(el) {
  // No inertial inner scrolling: a deliberate vertical swipe turns exactly one period.
  let start = null;
  el.addEventListener(
    "touchstart",
    (e) => {
      start =
        e.touches.length === 1
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
          : null;
    },
    { passive: true },
  );
  el.addEventListener(
    "touchmove",
    (e) => {
      if (!start || e.touches.length !== 1) {
        start = null;
        return;
      }
      const dx = e.touches[0].clientX - start.x,
        dy = e.touches[0].clientY - start.y;
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) && e.cancelable)
        e.preventDefault();
    },
    { passive: false },
  );
  el.addEventListener("touchcancel", () => {
    start = null;
  });
  el.addEventListener(
    "touchend",
    (e) => {
      if (!start || e.touches.length || !e.changedTouches.length) {
        start = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      start = null;
      if (Math.abs(dy) < 65 || Math.abs(dy) < Math.abs(dx) * 1.25) return;
      if (e.cancelable) e.preventDefault();
      turnPeriod(dy < 0 ? 1 : -1);
    },
    { passive: false },
  );
  el.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY)
        return;
      e.preventDefault();
      const now = performance.now();
      // The lock outlives the replaced calendar DOM so trackpad momentum cannot turn another page.
      if (now - wheelLast > 250) {
        wheelTravel = 0;
        wheelTurned = false;
      }
      wheelLast = now;
      if (wheelTurned) return;
      const delta =
        e.deltaY *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
      if (Math.sign(wheelTravel) !== Math.sign(delta)) wheelTravel = 0;
      wheelTravel += delta;
      if (Math.abs(wheelTravel) >= 65) {
        wheelTurned = true;
        turnPeriod(wheelTravel > 0 ? 1 : -1);
      }
    },
    { passive: false },
  );
}
function moveDay(direction) {
  if (tab !== "calendar" || $("dlg").open || ![-1, 1].includes(direction))
    return;
  const oldTop = $("dailyRecord")?.getBoundingClientRect().top;
  selected = M.add(selected, direction);
  if (selected < period().start || selected > period().end) ref = selected;
  render();
  // Keep the record panel at the same screen position even when a month crosses
  // a boundary and the number of calendar rows changes.
  const nextTop = $("dailyRecord")?.getBoundingClientRect().top;
  if (Number.isFinite(oldTop) && Number.isFinite(nextTop))
    window.scrollBy(0, nextTop - oldTop);
}
function attachDaySwipe(el) {
  if (!el) return;
  let start = null;
  el.addEventListener(
    "touchstart",
    (e) => {
      start =
        e.touches.length === 1
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: "" }
          : null;
    },
    { passive: true },
  );
  el.addEventListener(
    "touchmove",
    (e) => {
      if (!start || e.touches.length !== 1) {
        start = null;
        return;
      }
      const dx = e.touches[0].clientX - start.x,
        dy = e.touches[0].clientY - start.y;
      if (!start.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 12)
        start.axis = Math.abs(dx) > Math.abs(dy) * 1.25 ? "x" : "y";
      if (start.axis === "x" && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  el.addEventListener("touchcancel", () => {
    start = null;
  });
  el.addEventListener(
    "touchend",
    (e) => {
      if (!start || e.touches.length || !e.changedTouches.length) {
        start = null;
        return;
      }
      const dx = e.changedTouches[0].clientX - start.x,
        dy = e.changedTouches[0].clientY - start.y;
      const axis = start.axis;
      start = null;
      if (
        axis === "y" ||
        Math.abs(dx) < 60 ||
        Math.abs(dx) < Math.abs(dy) * 1.25
      )
        return;
      if (e.cancelable) e.preventDefault();
      moveDay(dx < 0 ? 1 : -1);
    },
    { passive: false },
  );
  el.addEventListener(
    "wheel",
    (e) => {
      if (
        e.ctrlKey ||
        !e.deltaX ||
        Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.25
      )
        return;
      e.preventDefault();
      const now = performance.now();
      if (now - dayWheelLast > 250) {
        dayWheelTravel = 0;
        dayWheelTurned = false;
      }
      dayWheelLast = now;
      if (dayWheelTurned) return;
      const delta =
        e.deltaX *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1);
      if (Math.sign(dayWheelTravel) !== Math.sign(delta)) dayWheelTravel = 0;
      dayWheelTravel += delta;
      if (Math.abs(dayWheelTravel) >= 60) {
        dayWheelTurned = true;
        moveDay(dayWheelTravel > 0 ? 1 : -1);
      }
    },
    { passive: false },
  );
}
function entryRow(e) {
  return `<div class="entry"><div class="desc"><strong>${esc(e.note || kinds[e.kind])}</strong><small>${esc(kinds[e.kind])} · ${esc(e.kind === "expense" ? mName(e.method) : [e.from && aName(e.from), e.to && aName(e.to)].filter(Boolean).join(" → "))}${e.category ? " · " + esc(cName(e.category)) : ""}${e.ruleId ? " · 定期" : ""}</small></div><div class="value">${yen(e.amount)}${["expense", "charge"].includes(e.kind) ? `<small>計上 ${yen(M.counted(s, e))}</small>` : ""}</div>${e.kind === "adjust" ? "" : btn("entry", "編集", e.id, "iconbtn")}</div>`;
}
function plans(p, t) {
  const list = (s.plans || [])
    .filter((x) => x.date >= p.start && x.date <= p.end)
    .sort((a, b) => a.date.localeCompare(b.date));
  const planned = sum(
    list.filter((x) => x.status !== "cancelled"),
    (x) => x.amount,
  );
  const remaining = sum(
    list.filter((x) => x.status === "pending"),
    (x) => x.amount,
  );
  const labels = { pending: "未払い", done: "支払済み", cancelled: "取消" };
  $("view").innerHTML =
    card(
      "この期間の支出予定",
      `<div class="metrics"><div class="metric"><span>予定総額</span><strong>${yen(planned)}</strong></div><div class="metric"><span>未払い予定額</span><strong>${yen(remaining)}</strong></div><div class="metric"><span>実績（計上支出）</span><strong>${yen(t.expense)}</strong></div><div class="metric"><span>着地見込み</span><strong>${yen(t.expense + remaining)}</strong></div></div><p class="subtle">着地見込み＝計上支出＋未払い予定額。実際の支出を記録したら予定を支払済みに変更してください。予定は残高・ダイヤに反映されません。</p>`,
    ) +
    card(
      "予定一覧",
      list
        .map(
          (x) =>
            `<div class="entry"><div class="desc"><strong>${esc(x.note)}</strong><small>${esc(x.date)} · ${labels[x.status]}</small></div><div class="value">${yen(x.amount)}</div>${btn("plan", "編集", x.id, "iconbtn")}</div>`,
        )
        .join("") || '<p class="empty">予定なし</p>',
      btn("plan", "＋ 予定", "", "primary"),
    );
}
function report(p, t) {
  const yearly = reportRange === "year";
  const range = yearly
    ? { start: `${reportYear}-01-01`, end: `${reportYear}-12-31` }
    : p;
  const f = mode === "actual" ? actual : (e) => M.counted(s, e);
  const entries = M.totals(s, range).es.filter((e) => f(e) > 0);
  const total = sum(entries, f);
  const groups = new Map(
    s.categories.map((c) => [c.id, { ...c, entries: [], v: 0 }]),
  );
  for (const e of entries) {
    const id = groups.has(e.category) ? e.category : null;
    if (!groups.has(id))
      groups.set(id, { name: "未分類", color: "#aaa", entries: [], v: 0 });
    const c = groups.get(id);
    c.entries.push(e);
    c.v += f(e);
  }
  const cats = [...groups.values()].sort((a, b) => b.v - a.v);
  const color = (c) => (/^#[0-9a-f]{3,8}$/i.test(c.color) ? c.color : "#aaa");
  let start = 0;
  const stops = cats
    .filter((c) => c.v > 0)
    .map((c) => {
      const a = start;
      start += (c.v / total) * 100;
      return `${color(c)} ${a}% ${start}%`;
    });
  const catRows = cats
    .map(
      (c) => `<details class="category-detail">
    <summary class="report-row"><i class="dot" style="background:${color(c)}"></i><span class="category-name">${esc(c.name)}<small>${c.entries.length}件</small></span><strong>${yen(c.v)}</strong><span class="percent">${total ? ((100 * c.v) / total).toFixed(1) : 0}%</span><span class="detail-chevron" aria-hidden="true">›</span></summary>
    <div class="category-entries">${
      c.entries
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .map(
          (e) =>
            `<div class="entry"><div class="desc"><strong>${esc(e.note || kinds[e.kind])}</strong><small>${esc(e.date)} · ${esc(kinds[e.kind])} · ${esc(mName(e.method))}</small></div><div class="value">${yen(f(e))}</div></div>`,
        )
        .join("") || '<p class="empty">この期間の利用なし</p>'
    }</div></details>`,
    )
    .join("");
  $("view").innerHTML =
    card(
      "カテゴリ別支出",
      `<div class="chart-mode">${btn("report-range", "月別", "month", !yearly ? "secondary active" : "secondary")}${btn("report-range", "年別", "year", yearly ? "secondary active" : "secondary")}</div>
      <div class="chart-mode">${btn("mode", "家計簿計上額", "counted", mode === "counted" ? "secondary active" : "secondary")}${btn("mode", "実際の利用額", "actual", mode === "actual" ? "secondary active" : "secondary")}</div>
      <div class="donut" style="background:${total ? "conic-gradient(" + stops.join(",") + ")" : "#eeeaf2"}"><div class="donut-inner"><small>${yearly ? "年間合計" : "期間合計"}</small><strong>${yen(total)}</strong></div></div>
      <p class="subtle">カテゴリをタップすると、日付・内容・支払い方法・金額を確認できます。</p>${catRows}<p class="subtle">${yearly ? "年別は1月1日〜12月31日で集計します。" : "月別は設定した集計期間で集計します。"} 実際の利用額にはチャージ自体を含めません。</p>`,
    ) +
    card(
      "支払い方法別",
      s.methods
        .map(
          (m) =>
            `<div class="entry"><div class="desc"><strong>${esc(m.name)}</strong></div><div class="value">${yen(
              sum(
                entries.filter((e) => e.method === m.id),
                f,
              ),
            )}</div></div>`,
        )
        .join("") || '<p class="empty">支払い方法を登録してください。</p>',
    ) +
    card(
      yearly ? "月別収支（1〜12月）" : "期間別収支（直近6期間）",
      Array.from({ length: yearly ? 12 : 6 }, (_, i) => {
        const d = yearly
          ? `${reportYear}-${String(i + 1).padStart(2, "0")}-01`
          : M.month(p.start, i - 5, s.startDay);
        const b = M.bounds(d, yearly ? 1 : s.startDay);
        const v = M.totals(s, b);
        return `<div class="entry"><div class="desc"><strong>${yearly ? i + 1 + "月" : d.slice(0, 7)}</strong><small>収入 ${yen(v.income)} / 支出 ${yen(v.expense)}</small></div><div class="value">${yen(v.net)}</div></div>`;
      }).join(""),
    );
}
function historyView(p) {
  if (!s.accounts.some((x) => x.id === historyAccount))
    historyAccount = s.accounts[0]?.id || "";
  const account = M.get(s, historyAccount);
  const inRange = (date) =>
    historyRange === "all" || (date >= p.start && date <= p.end);
  const order = (a, b) => b.date.localeCompare(a.date) || b.index - a.index;
  const signedYen = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + yen(Math.abs(n));
  const income = historyMode === "income";
  const cardAccount = account?.type === "card";
  let records;
  if (income) {
    records = s.entries
      .map((entry, index) => ({ entry, index, date: entry.date }))
      .filter((x) => x.entry.kind === "income" && inRange(x.date))
      .sort(order);
  } else {
    records = account
      ? M.accountHistory(s, account.id, M.today())
          .filter(
            (x) =>
              inRange(x.date) &&
              (historyDirection === "all" ||
                (!x.opening &&
                  (historyDirection === "out" ? x.delta < 0 : x.delta > 0))),
          )
          .sort(order)
      : [];
  }
  const rows = records
    .slice(0, historyLimit)
    .map((x) => {
      const e = x.entry;
      if (income)
        return `<div class="entry"><div class="desc"><strong>${esc(e.note || "収入")}</strong><small>${esc(e.date)} · ${esc(aName(e.to))}${e.ruleId ? " · 定期" : ""}</small></div><div class="value positive">${signedYen(e.amount)}</div>${btn("entry", "編集", e.id, "iconbtn")}</div>`;
      const delta = cardAccount ? -x.delta : x.delta;
      const balance = cardAccount ? -x.balance : x.balance;
      const other = x.opening
        ? ""
        : e.from === account.id && e.to
          ? " → " + aName(e.to)
          : e.to === account.id && e.from
            ? " ← " + aName(e.from)
            : "";
      const details = x.opening
        ? "開始残高"
        : [
            kinds[e.kind],
            e.method && mName(e.method),
            e.category && cName(e.category),
          ]
            .filter(Boolean)
            .join(" · ") + other;
      const label = cardAccount ? "未払い残高" : "取引後残高";
      const id = "history:" + account.id + ":" + (x.opening ? "opening" : e.id);
      return `<div class="entry history-entry"><div class="desc"><strong>${esc(x.opening ? "開始残高" : e.note || kinds[e.kind])}</strong><small>${esc(x.date)} · ${esc(details)}</small></div><div class="value"><div class="${delta < 0 ? "negative" : "positive"}">${x.opening ? "—" : signedYen(delta)}</div><small>${label} ${assetAmount(id, balance, label)}</small></div>${!x.opening && e.kind !== "adjust" ? btn("entry", "編集", e.id, "iconbtn") : ""}</div>`;
    })
    .join("");
  return `<div class="chart-mode">${btn("history-mode", "口座別", "account", !income ? "secondary active" : "secondary")}${btn("history-mode", "収入一覧", "income", income ? "secondary active" : "secondary")}</div>
    <div class="history-filters">${!income ? `<label>口座<select id="historyAccount" aria-label="口座">${s.accounts.map((x) => opt(x.id, x.name, historyAccount)).join("")}</select></label>` : ""}
    <label>期間<select id="historyRange">${opt("all", "全期間", historyRange)}${opt("period", "上部の集計期間", historyRange)}</select></label>
    ${!income ? `<label>種類<select id="historyDirection">${opt("all", "すべて", historyDirection)}${opt("out", cardAccount ? "利用・未払い増" : "出金・支払い", historyDirection)}${opt("in", cardAccount ? "返済・未払い減" : "入金・チャージ", historyDirection)}</select></label>` : ""}</div>
    <p class="subtle">${income ? "収入として登録した記録を表示します。チャージや振替は含みません。" : cardAccount ? "＋は未払い残高の増加、−は減少。取引後の残高はタップで表示できます。" : "＋は入金、−は出金。取引後の残高はタップで表示できます。"}${income ? "" : " 同じ日の取引は登録データの順序で計算します。"}</p>
    <p class="history-count">${records.length}件</p>${rows || '<p class="empty">該当する記録なし</p>'}
    ${records.length > historyLimit ? btn("history-more", "さらに表示 (" + Math.min(30, records.length - historyLimit) + "件)", "", "secondary full") : ""}`;
}
function refreshHistory() {
  // Rebuilding just this panel leaves scroll position and the rest of the assets view intact.
  if ($("accountHistory"))
    $("accountHistory").innerHTML = historyView(period());
}
function assets(p, t) {
  let b = M.balances(s, M.today()),
    positive = sum(
      s.accounts.filter((a) => a.type !== "card"),
      (a) => b[a.id],
    ),
    debt = -sum(
      s.accounts.filter((a) => a.type === "card"),
      (a) => b[a.id],
    );
  $("view").innerHTML =
    card(
      "資産残高（現在）",
      `<div class="summary-grid"><div class="metric"><span>資産合計</span><strong>${assetAmount("total", positive, "資産合計")}</strong></div><div class="metric"><span>カード未払い</span><strong>${assetAmount("debt", debt, "カード未払い")}</strong></div><div class="metric"><span>純資産</span><strong>${assetAmount("net", positive - debt, "純資産")}</strong></div><div class="metric"><span>貯金口座残高</span><strong>${assetAmount(
        "saving",
        sum(
          s.accounts.filter((a) => a.type === "saving"),
          (a) => b[a.id],
        ),
        "貯金口座残高",
      )}</strong></div></div><p class="subtle">金額をタップすると、その金額だけ表示・非表示を切り替えられます。</p>${
        s.accounts
          .map((a) => {
            let st = a.type === "card" ? M.statement(s, a, M.today()) : null;
            return `<div class="entry"><div class="desc"><strong>${esc(a.name)}</strong><small>${types[a.type]}${st ? ` · 締め ${a.closeDay}日 / 引落 ${a.dueDay}日` : ""}</small>${st ? `<small>利用期間 ${fmt(st.start)}–${fmt(st.close)}：${assetAmount("use:" + a.id, st.use, a.name + "の利用額")}<br>引落予定 ${st.due}（利用額参考）</small>` : ""}</div><div class="value">${assetAmount("balance:" + a.id, a.type === "card" ? -b[a.id] : b[a.id], a.name + "の残高")}<div class="row-actions">${btn("account-history", "履歴", a.id, "iconbtn")}${btn("account", "編集", a.id, "iconbtn")}${btn("adjust", "残高修正", a.id, "iconbtn")}</div></div></div>`;
          })
          .join("") || '<p class="empty">最初に口座を登録してください。</p>'
      }`,
      btn("account", "＋ 口座", "", "primary"),
    ) +
    card(
      "この期間の収支",
      `<div class="summary-grid">${[
        ["income", "収入", t.income],
        ["expense", "支出", t.expense],
        ["net", "収支", t.net],
        ["saving", "貯金", t.saving],
      ]
        .map(
          ([id, label, value]) =>
            `<div class="metric"><span>${label}</span><strong>${assetAmount("period:" + id, value, label)}</strong></div>`,
        )
        .join(
          "",
        )}</div><p class="subtle">上部で期間を変更できます。現在の資産残高には影響しません。</p>`,
    ) +
    card(
      "資産の移動",
      `<div class="actions">${btn("kind", "振替", "transfer")}${btn("kind", "貯金", "saving")}${btn("kind", "カード引落", "settle")}</div><p class="subtle">振替・貯金・カード引落は支出に二重計上しません。カード引落は手動記録です。</p>`,
    ) +
    card("入出金履歴", `<div id="accountHistory">${historyView(p)}</div>`);
}

/* v1.2: display-only interactive jar. No changes to financial or reward data. */
let jarMotion = null;
const jarPrefs = {
  sound: false,
  tilt: false,
  shake: false,
  audio: null,
  lastChime: 0,
};
function stopJar() {
  if (jarMotion) {
    jarMotion.dispose();
    jarMotion = null;
  }
}
function jarAudioReady() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    const ctx = jarPrefs.audio || (jarPrefs.audio = new Audio());
    if (ctx.state === "suspended" || ctx.state === "interrupted")
      ctx.resume().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
function jarChime(strength) {
  const ctx = jarPrefs.audio;
  if (!jarPrefs.sound || !ctx || ctx.state !== "running" || document.hidden)
    return;
  const now = ctx.currentTime;
  if (now - jarPrefs.lastChime < 0.085) return;
  jarPrefs.lastChime = now;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(
    Math.min(0.055, 0.008 + strength * 0.006),
    now + 0.005,
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
  gain.connect(ctx.destination);
  const f = 1400 + Math.random() * 1100;
  for (const [ratio, vol] of [
    [1, 0.8],
    [1.61, 0.25],
  ]) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f * ratio;
    g.gain.value = vol;
    o.connect(g);
    g.connect(gain);
    o.start(now);
    o.stop(now + 0.14);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }
}
function mountJar(dates, fresh, periodKey) {
  stopJar();
  const layer = $("jarPhysics"),
    graphic = $("jarGraphic"),
    button = $("shuffleJar"),
    sensor = $("jarSensor"),
    sound = $("jarSound"),
    status = $("jarStatus");
  if (!layer || !button) return;
  const W = 174,
    H = 169,
    R = 15.1,
    PI = Math.PI,
    reduced = matchMedia("(prefers-reduced-motion: reduce)").matches,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let seed = 2166136261;
  for (const ch of periodKey + dates.join(","))
    seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  let rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const bodies = [],
    pending = [],
    events = new AbortController(),
    on = (target, type, fn, opts = {}) =>
      target.addEventListener(type, fn, { ...opts, signal: events.signal });
  let frame = 0,
    previous = 0,
    acc = 0,
    until = 0,
    shuffleFrames = 0,
    drag = null,
    dragAngle = 0,
    dragShift = 0,
    jerkX = 0,
    jerkY = 0,
    gx = 0,
    gy = 0.22,
    lastShake = -Infinity,
    lastAccel = null,
    sensorTimer = 0,
    receivedTilt = false,
    receivedShake = false,
    requesting = false,
    quietFrames = 0,
    settleProgress = 0;
  const motion = {
    raf: 0,
    dispose() {
      cancelAnimationFrame(motion.raf);
      clearTimeout(sensorTimer);
      events.abort();
      graphic.classList.remove("jar-active");
      if (jarPrefs.audio?.state === "running")
        jarPrefs.audio.suspend().catch(() => {});
    },
  };
  jarMotion = motion;
  function body(d) {
    let el = layer.querySelector(`[data-gem-date="${d}"]`);
    el.style.setProperty("--spark-delay", `${-rng() * 7}s`);
    el.style.setProperty("--spark-duration", `${3 + rng() * 5}s`);
    return {
      el,
      x: R + 4 + rng() * (W - 2 * R - 8),
      y: R + 2,
      vx: (rng() - 0.5) * 2,
      vy: 0,
      a: (rng() - 0.5) * PI * 2,
      w: (rng() - 0.5) * 0.12,
      r: R + (rng() - 0.5) * 1.4,
    };
  }
  function walls(b) {
    let r = b.r,
      left = r + 1,
      right = W - r - 1;
    const depth = Math.max(0, b.y - (H - 29)),
      inset =
        depth > 0
          ? Math.max(0, 29 - Math.sqrt(Math.max(0, 29 * 29 - depth * depth)))
          : 0;
    left += inset;
    right -= inset;
    if (b.x < left) {
      b.x = left;
      if (b.vx < 0) {
        b.vx *= -0.34;
        if (Math.abs(b.vx) > 0.25) b.w += b.vy * 0.018;
      }
    }
    if (b.x > right) {
      b.x = right;
      if (b.vx > 0) {
        b.vx *= -0.34;
        if (Math.abs(b.vx) > 0.25) b.w -= b.vy * 0.018;
      }
    }
    if (b.y < r) {
      b.y = r;
      if (b.vy < 0) b.vy *= -0.3;
    }
    if (b.y > H - r) {
      b.y = H - r;
      if (b.vy > 0) {
        const bounce = b.vy;
        b.vy = bounce > 0.8 ? -bounce * 0.24 : 0;
        b.vx *= 0.78;
        if (bounce > 0.8) b.w += b.vx * 0.025;
      }
    }
  }
  function step(ax = 0, ay = 0.22, audible = false) {
    let impact = 0;
    for (const b of bodies) {
      b.vx = clamp((b.vx + ax) * 0.987, -12, 12);
      b.vy = clamp((b.vy + ay) * 0.995, -12, 12);
      b.x += b.vx;
      b.y += b.vy;
      b.a += b.w;
      b.w *= 0.977;
      walls(b);
    }
    for (let k = 0; k < 10; k++) {
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          let a = bodies[i],
            b = bodies[j],
            dx = b.x - a.x,
            dy = b.y - a.y,
            dist = Math.hypot(dx, dy),
            min = a.r + b.r;
          if (dist >= min) continue;
          let nx = dist > 1e-5 ? dx / dist : 1,
            ny = dist > 1e-5 ? dy / dist : 0,
            over = (min - dist) * 0.5;
          a.x -= nx * over;
          a.y -= ny * over;
          b.x += nx * over;
          b.y += ny * over;
          let rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) {
            impact = Math.max(impact, -rv);
            let imp = -rv * (rv < -0.8 ? 0.61 : 0.5);
            a.vx -= imp * nx;
            a.vy -= imp * ny;
            b.vx += imp * nx;
            b.vy += imp * ny;
            let tangent = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
            if (rv < -0.8) {
              a.w += tangent * 0.012;
              b.w += tangent * 0.012;
            }
          }
        }
      for (const b of bodies) walls(b);
    }
    if (audible && impact > 1.7) jarChime(impact);
  }
  function paint() {
    for (const b of bodies) {
      b.el.style.visibility = "visible";
      b.el.style.transform = `translate3d(${b.x - JAR_GEM_SIZE / 2}px,${b.y - JAR_GEM_SIZE / 2}px,0) rotate(${b.a}rad)`;
    }
    let wobble = shuffleFrames
      ? Math.sin(shuffleFrames * 0.24) * Math.min(12, shuffleFrames * 0.18)
      : 0;
    graphic.style.transform = reduced
      ? "none"
      : `translateX(${dragShift}px) rotate(${dragAngle + wobble}deg)`;
  }
  function settle(n, ax = gx, ay = gy) {
    for (let i = 0; i < n; i++) step(ax, ay);
    for (const b of bodies) {
      b.vx = 0;
      b.vy = 0;
      b.w = 0;
    }
  }
  for (const d of dates) {
    let b = body(d);
    if (!reduced && fresh.includes(d)) pending.push(b);
    else {
      bodies.push(b);
      for (let i = 0; i < 80; i++) step();
    }
  }
  settle(150);
  paint();
  function wake(ms = 1600) {
    if (
      jarMotion !== motion ||
      !layer.isConnected ||
      (!bodies.length && !pending.length)
    )
      return;
    quietFrames = 0;
    settleProgress = 0;
    until = Math.max(until, performance.now() + ms);
    if (!motion.raf) {
      previous = 0;
      acc = 0;
      motion.raf = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    if (jarMotion !== motion || !layer.isConnected) return;
    motion.raf = 0;
    if (document.hidden) {
      previous = 0;
      acc = 0;
      return;
    }
    if (!previous) previous = now;
    acc += Math.min(50, now - previous);
    previous = now;
    while (acc >= 1000 / 120) {
      acc -= 1000 / 120;
      frame++;
      if (pending.length && frame % 20 === 1) bodies.push(pending.shift());
      if (!drag) {
        dragAngle *= 0.94;
        dragShift *= 0.94;
      }
      const rad = (dragAngle * PI) / 180,
        ax =
          gx * Math.cos(rad) +
          gy * Math.sin(rad) +
          jerkX +
          (shuffleFrames ? Math.sin(shuffleFrames * 0.21) * 0.34 : 0),
        ay = gy * Math.cos(rad) - gx * Math.sin(rad) + jerkY;
      // Check visible movement after contact resolution, not the transient
      // gravity velocity of a gem resting against another gem or a wall.
      const before = bodies.map((b) => [b.x, b.y, b.a]);
      step(ax, ay, true);
      jerkX *= 0.9;
      jerkY *= 0.9;
      if (shuffleFrames) shuffleFrames--;
      const calm =
        !pending.length &&
        !drag &&
        !shuffleFrames &&
        Math.abs(dragAngle) < 0.05 &&
        Math.abs(dragShift) < 0.05 &&
        Math.abs(jerkX) < 0.01 &&
        Math.abs(jerkY) < 0.01;
      // Dense piles can retain tiny contact-solver oscillations. Ease those
      // out over visible frames rather than jumping to a new settled layout.
      const lowMotion = bodies.every(
        (b, i) =>
          Math.hypot(b.x - before[i][0], b.y - before[i][1]) < 0.65 &&
          Math.abs(b.a - before[i][2]) < 0.035,
      );
      if (
        calm &&
        now >= until &&
        (settleProgress > 0 || lowMotion || now > until + 3500)
      ) {
        settleProgress = Math.min(1, settleProgress + 1 / 100);
        const fade =
          1 - settleProgress * settleProgress * (3 - 2 * settleProgress);
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i],
            [x, y, a] = before[i];
          b.x = x + (b.x - x) * fade;
          b.y = y + (b.y - y) * fade;
          b.a = a + (b.a - a) * fade;
          b.vx *= fade;
          b.vy *= fade;
          b.w *= fade;
        }
      } else settleProgress = 0;
      const still =
        calm &&
        bodies.every(
          (b, i) =>
            Math.hypot(b.x - before[i][0], b.y - before[i][1]) < 0.06 &&
            Math.abs(b.a - before[i][2]) < 0.0025,
        );
      quietFrames = still ? quietFrames + 1 : 0;
    }
    paint();
    if (now < until || quietFrames < 36) {
      motion.raf = requestAnimationFrame(tick);
    } else {
      // Keep the last displayed positions and angles. Never fast-forward
      // the physics at the end of an animation.
      for (const b of bodies) b.vx = b.vy = b.w = 0;
      button.textContent = "シャッフル";
      graphic.classList.remove("jar-active");
    }
  }
  motion.shuffle = () => {
    if (!bodies.length && !pending.length) return;
    if (jarPrefs.sound) jarAudioReady();
    while (pending.length) bodies.push(pending.shift());
    seed = (Math.random() * 4294967296) >>> 0;
    for (const b of bodies) {
      b.vx = (rng() - 0.5) * 11;
      b.vy = -5 - rng() * 9;
      b.w = (rng() - 0.5) * 0.45;
    }
    if (reduced) {
      for (const b of bodies) {
        b.x = R + rng() * (W - 2 * R);
        b.y = R + rng() * (H - 2 * R);
        b.a = rng() * PI * 2;
      }
      settle(300);
      paint();
      return;
    }
    shuffleFrames = 82;
    graphic.classList.add("jar-active");
    button.textContent = "もう一度シャッフル";
    wake(2900);
  };
  // Pointer capture works with touch, pen and mouse; scrolling remains available outside the jar.
  on(graphic, "pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || (!bodies.length && !pending.length))
      return;
    if (jarPrefs.sound) jarAudioReady();
    if (reduced) return;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      t: performance.now(),
    };
    graphic.setPointerCapture(e.pointerId);
    graphic.classList.add("jar-active");
    wake();
  });
  on(graphic, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const now = performance.now(),
      dx = e.clientX - drag.x,
      dy = e.clientY - drag.y,
      dt = Math.max(8, now - drag.t);
    dragAngle = clamp((e.clientX - drag.sx) * 0.21, -23, 23);
    dragShift = clamp((e.clientX - drag.sx) * 0.25, -28, 28);
    jerkX = clamp((-dx / dt) * 1.5, -1.7, 1.7);
    jerkY = clamp((-dy / dt) * 1.3, -1.7, 1.7);
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.t = now;
    wake();
  });
  function release(e) {
    if (drag && drag.id === e.pointerId) {
      drag = null;
      wake(2000);
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    on(graphic, event, release);
  function updateStatus(msg) {
    if (status)
      status.textContent =
        msg ||
        (jarPrefs.tilt || jarPrefs.shake
          ? `センサー：${jarPrefs.tilt ? "傾き" : ""}${jarPrefs.tilt && jarPrefs.shake ? "・" : ""}${jarPrefs.shake ? "振動" : ""} ON`
          : "センサー OFF · 指やマウスで瓶を揺らせます。");
    sensor.textContent =
      jarPrefs.tilt || jarPrefs.shake
        ? "センサー OFFにする"
        : "センサー ONにする";
    sensor.setAttribute(
      "aria-pressed",
      String(jarPrefs.tilt || jarPrefs.shake),
    );
    sound.textContent = `音 ${jarPrefs.sound ? "ON" : "OFF"}`;
    sound.setAttribute("aria-pressed", String(jarPrefs.sound));
  }
  function watchReadings() {
    clearTimeout(sensorTimer);
    receivedTilt = receivedShake = false;
    if (jarPrefs.tilt || jarPrefs.shake)
      sensorTimer = setTimeout(() => {
        if (
          jarMotion === motion &&
          ((jarPrefs.tilt && !receivedTilt) ||
            (jarPrefs.shake && !receivedShake))
        )
          updateStatus(
            "一部のセンサー信号を受信できません。シャッフルやドラッグは利用できます。",
          );
      }, 4000);
  }
  function angle() {
    return ((screen.orientation?.angle ?? window.orientation ?? 0) * PI) / 180;
  }
  on(window, "deviceorientation", (e) => {
    if (
      !jarPrefs.tilt ||
      reduced ||
      document.hidden ||
      !Number.isFinite(e.gamma) ||
      !Number.isFinite(e.beta)
    )
      return;
    receivedTilt = true;
    let a = angle(),
      x = 0.26 * Math.sin((e.gamma * PI) / 180),
      y = 0.26 * Math.sin((e.beta * PI) / 180);
    let nx = x * Math.cos(a) + y * Math.sin(a),
      ny = -x * Math.sin(a) + y * Math.cos(a);
    if (Math.abs(nx - gx) + Math.abs(ny - gy) > 0.018) {
      gx = nx;
      gy = ny;
      wake(1600);
    }
  });
  on(window, "devicemotion", (e) => {
    if (!jarPrefs.shake || reduced || document.hidden) return;
    const valid = (a) => a && [a.x, a.y, a.z].every(Number.isFinite);
    let force = 0;
    if (valid(e.acceleration)) {
      receivedShake = true;
      force = Math.hypot(e.acceleration.x, e.acceleration.y, e.acceleration.z);
    } else if (valid(e.accelerationIncludingGravity)) {
      receivedShake = true;
      const a = e.accelerationIncludingGravity;
      if (lastAccel)
        force = Math.hypot(
          a.x - lastAccel.x,
          a.y - lastAccel.y,
          a.z - lastAccel.z,
        );
      lastAccel = { x: a.x, y: a.y, z: a.z };
    }
    let now = performance.now();
    if (force > 15 && now - lastShake > 1300) {
      lastShake = now;
      motion.shuffle();
    }
  });
  on(sensor, "click", async () => {
    if (requesting) return;
    if (jarPrefs.tilt || jarPrefs.shake) {
      jarPrefs.tilt = jarPrefs.shake = false;
      gx = 0;
      gy = 0.22;
      lastAccel = null;
      clearTimeout(sensorTimer);
      updateStatus();
      wake();
      return;
    }
    if (reduced) {
      updateStatus(
        "端末の「視差効果を減らす」設定に合わせ、センサー演出は停止しています。",
      );
      return;
    }
    if (!window.isSecureContext) {
      updateStatus("センサーにはHTTPS接続が必要です。");
      return;
    }
    if (jarPrefs.sound) jarAudioReady();
    requesting = true;
    sensor.disabled = true;
    // Start both iOS permission requests inside the same user gesture, before awaiting either.
    const request = (api) => {
      try {
        return api
          ? Promise.resolve(
              typeof api.requestPermission === "function"
                ? api.requestPermission()
                : "granted",
            ).then(
              (x) => x === "granted",
              () => false,
            )
          : Promise.resolve(false);
      } catch {
        return Promise.resolve(false);
      }
    };
    const [tilt, shake] = await Promise.all([
      request(window.DeviceOrientationEvent),
      request(window.DeviceMotionEvent),
    ]);
    if (jarMotion !== motion) return;
    requesting = false;
    sensor.disabled = false;
    jarPrefs.tilt = tilt;
    jarPrefs.shake = shake;
    updateStatus(
      tilt || shake
        ? undefined
        : "センサーを許可できませんでした。端末設定をご確認ください。",
    );
    watchReadings();
  });
  on(sound, "click", () => {
    jarPrefs.sound = !jarPrefs.sound;
    if (jarPrefs.sound && !jarAudioReady()) {
      jarPrefs.sound = false;
      updateStatus("この環境では音声を再生できません。");
      return;
    }
    updateStatus();
  });
  on(document, "visibilitychange", () => {
    if (document.hidden) {
      drag = null;
      cancelAnimationFrame(motion.raf);
      motion.raf = 0;
    } else {
      wake(pending.length * 170 + 1600);
    }
  });
  updateStatus();
  watchReadings();
  if (jarPrefs.sound) jarAudioReady();
  button.disabled = !bodies.length && !pending.length;
  if (pending.length) wake(pending.length * 170 + 1500);
}

function collection(p) {
  let ds = M.days(p).filter((d) => M.reward(s, d)),
    claimed = ds.filter((d) => s.claimed[d]),
    available = ds.filter((d) => !s.claimed[d]),
    past = [
      ...new Set(
        Object.keys(s.claimed)
          .filter((d) => s.claimed[d] && M.reward(s, d))
          .map((d) => M.bounds(d, s.startDay).start),
      ),
    ]
      .filter((d) => d !== p.start)
      .sort()
      .reverse();
  $("view").innerHTML =
    card(
      "コレクション",
      `<div class="jar"><div class="jar-graphic" id="jarGraphic"><div class="jar-lid"></div><div class="jar-body"><div class="jar-physics" id="jarPhysics">${claimed.map((d) => `<span class="jar-gem" data-gem-date="${d}">${gem(M.reward(s, d), JAR_GEM_SIZE)}</span>`).join("")}</div></div></div><button class="secondary shuffle-btn" id="shuffleJar" data-act="shuffle-jar" ${claimed.length ? "" : "disabled"}>シャッフル</button><div class="jar-controls"><button type="button" class="secondary" id="jarSensor" aria-pressed="false">センサー ONにする</button><button type="button" class="secondary" id="jarSound" aria-pressed="false">音 OFF</button></div><p id="jarStatus" class="jar-status" role="status">センサー OFF</p><div class="gem-count">${claimed.length} / ${M.days(p).length} 粒</div><button class="primary" data-act="claim-all" ${available.length ? "" : "disabled"}>${available.length ? `${available.length} 粒を瓶に入れる` : "獲得できるダイヤはありません"}</button></div><div class="legend"><span>${gem("rose")}記録日</span><span>${gem("blue")}0円Day</span></div><div class="gem-pool">${claimed.map((d) => `<div class="gem-card">${gem(M.reward(s, d), 29)}<strong>${fmt(d)}</strong>${M.reward(s, d) === "blue" ? "0円Day" : "記録"}</div>`).join("")}</div>`,
    ) +
    card(
      "過去のコレクション",
      past
        .map(
          (d) =>
            `<button class="archive full" data-act="period" data-id="${d}"><span>${d} ～ ${M.bounds(d, s.startDay).end}</span><strong>${M.days(M.bounds(d, s.startDay)).filter((x) => s.claimed[x] && M.reward(s, x)).length} 粒 ›</strong></button>`,
        )
        .join("") ||
        '<p class="empty">過去のコレクションはここに残ります。</p>',
    );
  mountJar(claimed, newGems, p.start);
  newGems = [];
}
function settings() {
  $("view").innerHTML =
    appearanceCard() +
    card(
      "集計期間",
      `<div class="settings-row"><div class="grow">毎月の開始日</div><select id="startDay">${Array.from({ length: 31 }, (_, i) => opt(i + 1, i + 1 + "日", s.startDay)).join("")}</select></div><p class="subtle">変更すると過去の期間・コレクションの区切りも再集計します。</p>`,
    ) +
    card(
      "カテゴリラベル",
      s.categories
        .map(
          (c) =>
            `<div class="entry"><i class="dot" style="background:${esc(c.color)};width:16px;height:16px"></i><div class="desc">${esc(c.name)}</div>${btn("cat", "編集", c.id, "iconbtn")}</div>`,
        )
        .join(""),
      btn("cat", "＋ 追加", "", "iconbtn"),
    ) +
    card(
      "支払い方法",
      s.methods
        .map(
          (m) =>
            `<div class="entry"><div class="desc"><strong>${esc(m.name)}</strong><small>${esc(aName(m.account))} · ${m.mode === "charge" ? "チャージ時計上" : "使用時計上"}</small></div>${btn("method", "編集", m.id, "iconbtn")}</div>`,
        )
        .join("") ||
        '<p class="empty">口座登録後に支払い方法を追加できます。</p>',
      btn("method", "＋ 追加", "", "iconbtn"),
    ) +
    card(
      "定期収入・支出",
      s.rules
        .map(
          (r) =>
            `<div class="entry"><div class="desc"><strong>${esc(r.template.note || kinds[r.template.kind])}</strong><small>毎月${r.day}日 · ${yen(r.template.amount)} · ${r.active ? "有効" : "停止"}</small></div>${btn("rule", "編集", r.id, "iconbtn")}</div>`,
        )
        .join("") || '<p class="empty">給与・固定費などを登録できます。</p>',
      btn("rule", "＋ 追加", "", "iconbtn"),
    ) +
    card(
      "アカウントとデータ",
      `<p class="muted">Google認証・ユーザー別クラウド保存</p><div class="actions">${btn("export", "バックアップ保存")}</div><p class="subtle">家計簿・資産・定期登録・ダイヤ・色設定をJSONに保存します。個人の金銭情報を含むため安全な場所に保管してください。</p><div class="field" style="margin-top:12px"><label for="restoreFile">バックアップから復元（JSON）</label><input id="restoreFile" type="file" accept=".json,application/json"></div><div id="restorePreview"></div><div class="actions">${btn("exit", "ログアウト")}</div>${cloud?.admin ? btn("admin", "承認管理", "", "primary") : ""}`,
    );
}
function openForm(type, id = "", kind = "expense") {
  edit = { type, id, kind };
  let e = {
    entry: s.entries,
    account: s.accounts,
    cat: s.categories,
    method: s.methods,
    rule: s.rules,
    plan: s.plans || [],
  }[type]?.find((x) => x.id === id);
  let v = e || {};
  $("dlgTitle").textContent =
    {
      entry: "記録",
      account: "口座",
      cat: "カテゴリ",
      method: "支払い方法",
      rule: "定期登録",
      plan: "支出予定",
      adjust: "残高修正",
    }[type] + (e ? "を編集" : "");
  $("del").classList.toggle("hidden", !e || type === "adjust");
  $("formHint").classList.add("hidden");
  let accounts = s.accounts.map((a) => [a.id, a.name]),
    methods = s.methods.map((m) => [m.id, m.name]),
    cats = s.categories.map((c) => [c.id, c.name]);
  let body = "";
  if (type === "plan") {
    body =
      field(
        "予定日",
        input(
          "date",
          v.date ||
            (tab === "plans"
              ? M.today() >= period().start && M.today() <= period().end
                ? M.today()
                : period().start
              : selected),
          "date",
          "required",
        ),
      ) +
      field(
        "内容",
        input("note", v.note || "", "text", 'required maxlength="100"'),
      ) +
      field(
        "予定金額（円）",
        input("amount", v.amount ?? "", "number", 'required min="1" step="1"'),
      ) +
      field(
        "状態",
        select(
          "status",
          [
            ["pending", "未払い"],
            ["done", "支払済み"],
            ["cancelled", "取消"],
          ],
          v.status || "pending",
        ),
      );
  } else if (type === "account") {
    body =
      field(
        "口座名",
        input("name", v.name, "text", 'required maxlength="40"'),
      ) +
      field("種別", select("type", Object.entries(types), v.type || "bank")) +
      field(
        "開始日",
        input(
          "openingDate",
          v.openingDate || M.today(),
          "date",
          `required max="${M.today()}"`,
        ),
      ) +
      `<div id="openingField">` +
      field(
        "開始残高",
        input(
          "opening",
          v.type === "card" ? -v.opening : (v.opening ?? 0),
          "number",
          'required step="1"',
        ),
      ) +
      `</div><div id="cardSchedule" class="hidden">` +
      field(
        "カード締め日",
        input(
          "closeDay",
          v.closeDay || 15,
          "number",
          'min="1" max="31" required',
        ),
      ) +
      field(
        "カード引落日",
        input("dueDay", v.dueDay || 27, "number", 'min="1" max="31" required'),
      ) +
      field(
        "引落月",
        select(
          "dueOffset",
          [
            ["0", "締め月と同じ月"],
            ["1", "翌月"],
            ["2", "翌々月"],
          ],
          String(v.dueOffset ?? (v.dueDay <= v.closeDay ? 1 : 0)),
        ),
      ) +
      `</div>`;
  } else if (type === "cat") {
    body =
      field(
        "ラベル名",
        input("name", v.name, "text", 'required maxlength="24"'),
      ) + field("色", input("color", v.color || "#dca7bd", "color"));
  } else if (type === "method") {
    if (!accounts.length)
      return toast("先に資産タブで口座を登録してください。");
    body =
      field("名称", input("name", v.name, "text", 'required maxlength="30"')) +
      field("紐付け口座", select("account", accounts, v.account)) +
      field(
        "計上タイミング",
        select(
          "mode",
          [
            ["use", "使用時"],
            ["charge", "チャージ時"],
          ],
          v.mode || "use",
        ),
      );
  } else if (type === "adjust") {
    let a = M.get(s, id);
    body =
      field("口座", `<strong>${esc(a.name)}</strong>`) +
      field(
        "現在の正しい残高（カードは未払い額）",
        input(
          "target",
          a.type === "card"
            ? -M.balances(s, M.today())[id]
            : M.balances(s, M.today())[id],
          "number",
          'step="1" required',
        ),
      ) +
      field("メモ", input("note", "残高調整"));
  } else {
    if (!accounts.length)
      return toast("先に資産タブで口座を登録してください。");
    let x = type === "rule" ? v.template || {} : v;
    kind = x.kind || kind;
    let allowed =
      type === "rule"
        ? [
            ["expense", "支出"],
            ["income", "収入"],
          ]
        : Object.entries(kinds).filter(([k]) => k !== "adjust");
    body =
      field("種別", select("kind", allowed, kind)) +
      (type === "rule"
        ? field(
            "開始日",
            input("start", v.start || M.today(), "date", "required"),
          ) +
          field(
            "毎月の日付",
            input(
              "day",
              v.day || Number(M.today().slice(-2)),
              "number",
              'min="1" max="31" required',
            ),
          ) +
          field("終了日（任意）", input("end", v.end || "", "date")) +
          field(
            "状態",
            select(
              "active",
              [
                ["yes", "有効"],
                ["no", "停止"],
              ],
              v.active === false ? "no" : "yes",
            ),
          )
        : field(
            "日付",
            input(
              "date",
              x.date || selected,
              "date",
              `required max="${M.today()}"`,
            ),
          )) +
      field(
        "金額（円）",
        input("amount", x.amount ?? "", "number", 'min="1" step="1" required'),
      ) +
      field("内容・メモ", input("note", x.note, "text", 'maxlength="100"')) +
      `<div id="methodField">${field("支払い方法", select("method", methods, x.method))}</div><div id="catField">${field("カテゴリ", select("category", cats, x.category || "other"))}</div><div id="fromField">${field("支払元", select("from", accounts, x.from))}</div><div id="toField">${field("入金先", select("to", accounts, x.to))}</div>`;
  }
  $("fields").innerHTML = body;
  if (type === "account") {
    const form = $("form");
    const refresh = () => {
      const isCard = form.elements.type.value === "card";
      $("cardSchedule").classList.toggle("hidden", !isCard);
      for (const name of ["closeDay", "dueDay", "dueOffset"]) {
        const control = form.elements[name];
        control.disabled = !isCard;
        control.required = isCard;
      }
      $("openingField").querySelector("label").textContent = isCard
        ? "開始残高（未払い額を正数で入力）"
        : "開始残高";
      if (isCard) form.elements.opening.min = "0";
      else form.elements.opening.removeAttribute("min");
    };
    form.elements.type.onchange = refresh;
    refresh();
  }
  if (type === "entry" || type === "rule") {
    let form = $("form");
    let refresh = () => {
      let k = form.elements.kind.value,
        m = M.method(s, form.elements.method.value);
      $("methodField").classList.toggle(
        "hidden",
        !["expense", "charge"].includes(k),
      );
      $("catField").classList.toggle(
        "hidden",
        !["expense", "charge"].includes(k),
      );
      $("fromField").classList.toggle(
        "hidden",
        !["charge", "transfer", "saving", "settle"].includes(k),
      );
      $("toField").classList.toggle(
        "hidden",
        !["income", "transfer", "saving", "settle"].includes(k),
      );
      $("formHint").classList.remove("hidden");
      $("formHint").textContent =
        k === "expense"
          ? m
            ? `${m.mode === "charge" ? "利用時計上0円" : "利用時計上"} · 支払元 ${aName(m.account)}`
            : "支払い方法を設定してください"
          : k === "charge"
            ? m
              ? `チャージ先 ${aName(m.account)} · ${m.mode === "charge" ? "計上あり" : "計上なし"}`
              : "支払い方法を設定してください"
            : "収入・振替等は支出集計に含めません。";
    };
    form.elements.kind.onchange = refresh;
    form.elements.method.onchange = refresh;
    refresh();
  }
  $("dlg").showModal();
}
function transaction(f, old, kind) {
  let m = M.method(s, f.method),
    k = f.kind || kind,
    mode = old?.method === f.method ? old.mode : m?.mode || "use";
  return {
    kind: k,
    amount: Number(f.amount),
    note: f.note || "",
    date: f.date || M.today(),
    method: ["expense", "charge"].includes(k) ? f.method : "",
    category: ["expense", "charge"].includes(k) ? f.category : "",
    from:
      k === "expense"
        ? m?.account || ""
        : ["charge", "transfer", "saving", "settle"].includes(k)
          ? f.from
          : "",
    to:
      k === "charge"
        ? m?.account || ""
        : ["income", "transfer", "saving", "settle"].includes(k)
          ? f.to
          : "",
    mode: mode || "use",
  };
}
$("form").onsubmit = async (ev) => {
  ev.preventDefault();
  let f = Object.fromEntries(new FormData(ev.target)),
    { type, id } = edit;
  let ok = await mutate((n) => {
    let arr = {
        entry: n.entries,
        account: n.accounts,
        cat: n.categories,
        method: n.methods,
        rule: n.rules,
        plan: n.plans,
      }[type],
      old = arr?.find((x) => x.id === id),
      obj;
    switch (type) {
      case "plan":
        if (
          !f.note.trim() ||
          f.note.length > 100 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(f.date) ||
          M.key(M.date(f.date)) !== f.date ||
          !Number.isSafeInteger(Number(f.amount)) ||
          Number(f.amount) <= 0 ||
          !["pending", "done", "cancelled"].includes(f.status)
        )
          throw Error("予定の入力内容を確認してください。");
        obj = {
          id: id || M.uid(),
          date: f.date,
          note: f.note.trim(),
          amount: Number(f.amount),
          status: f.status,
        };
        break;
      case "entry":
        obj = {
          ...transaction(f, old),
          id: id || M.uid(),
          ...(old?.ruleId ? { ruleId: old.ruleId } : {}),
        };
        if (old?.ruleId && old.date !== obj.date)
          throw Error("定期記録の日付は変更できません。");
        M.validate(n, obj);
        delete n.closed[obj.date];
        if (old && old.date !== obj.date) delete n.closed[old.date];
        break;
      case "account": {
        let opening = Number(f.opening);
        if (
          !f.name.trim() ||
          !Number.isSafeInteger(opening) ||
          !f.openingDate ||
          f.openingDate > M.today() ||
          (f.type === "card" && opening < 0)
        )
          throw Error("口座情報を確認してください。");
        if (
          old &&
          old.type !== f.type &&
          (n.entries.some((e) => e.from === id || e.to === id) ||
            n.methods.some((m) => m.account === id))
        )
          throw Error("使用済み口座の種別は変更できません。");
        if (
          old &&
          n.entries.some(
            (e) => (e.from === id || e.to === id) && e.date < f.openingDate,
          )
        )
          throw Error("開始日は既存記録より前にしてください。");
        const closeDay = Number(f.closeDay),
          dueDay = Number(f.dueDay),
          dueOffset = Number(f.dueOffset);
        if (f.type === "card") {
          if (
            ![closeDay, dueDay].every(
              (d) => Number.isInteger(d) && d >= 1 && d <= 31,
            ) ||
            ![0, 1, 2].includes(dueOffset) ||
            f.dueOffset === ""
          )
            throw Error("締め日・引落日・引落月を確認してください。");
          if (dueOffset === 0 && dueDay <= closeDay)
            throw Error("締め日より後の引落日を指定してください。");
        }
        obj = {
          id: id || M.uid(),
          name: f.name.trim(),
          type: f.type,
          opening: f.type === "card" ? -opening : opening,
          openingDate: f.openingDate,
          ...(f.type === "card" ? { closeDay, dueDay, dueOffset } : {}),
        };
        break;
      }
      case "cat":
        if (!f.name.trim()) throw Error("名前を入力してください。");
        obj = { id: id || M.uid(), name: f.name.trim(), color: f.color };
        break;
      case "method":
        if (!f.name.trim() || !M.get(n, f.account))
          throw Error("名称と口座を確認してください。");
        if (f.mode === "charge" && M.get(n, f.account).type !== "wallet")
          throw Error("チャージ時計上は電子マネー口座を選択してください。");
        if (
          old &&
          old.account !== f.account &&
          (n.entries.some((e) => e.method === id) ||
            n.rules.some((r) => r.template.method === id))
        )
          throw Error("利用済み支払い方法の口座は変更できません。");
        obj = {
          id: id || M.uid(),
          name: f.name.trim(),
          account: f.account,
          mode: f.mode,
        };
        break;
      case "adjust": {
        let a = M.get(n, id),
          target = Number(f.target);
        if (!Number.isSafeInteger(target) || (a.type === "card" && target < 0))
          throw Error("残高を確認してください。");
        let delta =
          (a.type === "card" ? -target : target) - M.balances(n, M.today())[id];
        if (!delta) throw Error("残高に差額がありません。");
        let e = {
          id: M.uid(),
          kind: "adjust",
          amount: delta,
          date: M.today(),
          to: id,
          from: "",
          method: "",
          category: "",
          mode: "use",
          note: f.note,
        };
        M.validate(n, e);
        n.entries.push(e);
        return;
      }
      case "rule": {
        let x = transaction({ ...f, date: f.start }, old?.template);
        let day = Number(f.day),
          first = M.month(f.start, 0, day);
        if (first < f.start) first = M.month(f.start, 1, day);
        if (f.end && f.end < first)
          throw Error("終了日は最初の予定日以降にしてください。");
        M.validate(n, { ...x, date: first > M.today() ? M.today() : first });
        if (
          old &&
          (old.start !== first || old.day !== day) &&
          n.entries.some((e) => e.ruleId === id)
        )
          throw Error(
            "作成済みの定期登録は開始日・日付を変更できません。停止して新規登録してください。",
          );
        obj = {
          id: id || M.uid(),
          start: first,
          day,
          end: f.end,
          active: f.active === "yes",
          template: x,
          skip: old?.skip || [],
        };
        break;
      }
    }
    if (old) arr[arr.indexOf(old)] = obj;
    else arr.push(obj);
    if (type === "rule") M.generate(n);
  });
  if (ok) {
    $("dlg").close();
    toast("保存しました");
  }
};
$("del").onclick = async () => {
  let { type, id } = edit;
  if (!confirm("削除しますか？")) return;
  let ok = await mutate((n) => {
    let key = {
      entry: "entries",
      account: "accounts",
      cat: "categories",
      method: "methods",
      rule: "rules",
      plan: "plans",
    }[type];
    if (
      type === "account" &&
      (n.entries.some((e) => e.from === id || e.to === id) ||
        n.methods.some((m) => m.account === id) ||
        n.rules.some((r) => r.template.from === id || r.template.to === id))
    )
      throw Error("利用中の口座は削除できません。");
    if (
      type === "cat" &&
      (n.entries.some((e) => e.category === id) ||
        n.rules.some((r) => r.template.category === id))
    )
      throw Error("利用中のカテゴリは削除できません。");
    if (
      type === "method" &&
      (n.entries.some((e) => e.method === id) ||
        n.rules.some((r) => r.template.method === id))
    )
      throw Error("利用中の支払い方法は削除できません。");
    if (type === "entry") {
      let e = n.entries.find((x) => x.id === id),
        r = n.rules.find((x) => x.id === e.ruleId);
      if (r) r.skip = [...new Set([...(r.skip || []), e.date])];
    }
    n[key] = n[key].filter((x) => x.id !== id);
  });
  if (ok) $("dlg").close();
};
$("close").onclick = () => $("dlg").close();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hideAssets();
});
window.addEventListener("pagehide", hideAssets);
$("prev").onclick = () => turnPeriod(-1);
$("next").onclick = () => turnPeriod(1);
$("todayBtn").onclick = () => {
  closeSearch();
  ref = selected = M.today();
  tab = "calendar";
  hideAssets();
  render();
  window.scrollTo(0, 0);
};
document.addEventListener("input", (e) => {
  if (tab !== "calendar" || !searchOpen || e.target.id !== "recordSearch")
    return;
  searchQuery = e.target.value;
  searchLimit = 30;
  searchResults();
});
document.addEventListener("change", (e) => {
  if (
    tab === "assets" &&
    ["historyAccount", "historyRange", "historyDirection"].includes(e.target.id)
  ) {
    if (e.target.id === "historyAccount") {
      historyAccount = e.target.value;
      historyDirection = "all";
    } else if (e.target.id === "historyRange") historyRange = e.target.value;
    else historyDirection = e.target.value;
    historyLimit = 30;
    // Hide any previously revealed running balances when changing filters.
    for (const key of revealedAssets)
      if (key.startsWith("history:")) revealedAssets.delete(key);
    refreshHistory();
    return;
  }
  if (e.target.id === "startDay") {
    mutate((n) => (n.startDay = Number(e.target.value)));
  }
  if (["background", "recordGem", "zeroGem"].includes(e.target.id)) {
    const key = e.target.id,
      value = e.target.value;
    mutate((n) => {
      n.appearance = { ...M.appearance(n), [key]: value };
    });
  }
  if (e.target.id === "restoreFile") {
    const f = e.target.files[0];
    e.target.value = "";
    if ($("restorePreview")) $("restorePreview").innerHTML = "";
    previewRestore(f);
  }
});
document.addEventListener("click", async (ev) => {
  let b = ev.target.closest("button");
  if (!b || b.disabled) return;
  let d = b.dataset;
  if (!approved || !user?.uid || $("app").classList.contains("hidden")) return;
  if (d.tab) {
    closeSearch();
    if (tab !== d.tab) hideAssets();
    tab = d.tab;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (d.day) {
    selected = d.day;
    if (selected < period().start || selected > period().end) {
      ref = selected;
    }
    render();
    return;
  }
  switch (d.act) {
    case "search-open":
      searchOpen = true;
      render();
      window.scrollTo(0, 0);
      $("recordSearch")?.focus();
      break;
    case "search-close":
      closeSearch();
      render();
      window.scrollTo(0, 0);
      break;
    case "search-clear":
      searchQuery = "";
      searchLimit = 30;
      if ($("recordSearch")) {
        $("recordSearch").value = "";
        $("recordSearch").focus();
      }
      searchResults();
      break;
    case "search-more":
      searchLimit += 30;
      searchResults();
      break;
    case "search-day": {
      const entry = s.entries.find((e) => e.id === d.id);
      if (!entry) break;
      closeSearch();
      ref = selected = entry.date;
      render();
      $("dailyRecord")?.scrollIntoView({ block: "start" });
      break;
    }
    case "day-shift":
      moveDay(Number(d.id));
      break;
    case "account-history":
      historyMode = "account";
      historyAccount = d.id;
      historyDirection = "all";
      historyLimit = 30;
      for (const key of revealedAssets)
        if (key.startsWith("history:")) revealedAssets.delete(key);
      refreshHistory();
      $("accountHistory")?.scrollIntoView({ block: "start" });
      break;
    case "history-mode":
      historyMode = d.id === "income" ? "income" : "account";
      historyLimit = 30;
      for (const key of revealedAssets)
        if (key.startsWith("history:")) revealedAssets.delete(key);
      refreshHistory();
      break;
    case "history-more":
      historyLimit += 30;
      refreshHistory();
      break;
    case "asset-privacy": {
      const show = !revealedAssets.has(d.id);
      if (show) revealedAssets.add(d.id);
      else revealedAssets.delete(d.id);
      updateAssetAmount(b, show);
      break;
    }
    case "report-range":
      if (d.id === "year" && reportRange !== "year")
        reportYear = Number(ref.slice(0, 4));
      reportRange = d.id;
      render();
      break;
    case "shuffle-jar":
      jarMotion?.shuffle();
      break;
    case "plan":
    case "entry":
    case "account":
    case "cat":
    case "method":
    case "rule":
    case "adjust":
      openForm(d.act, d.id);
      break;
    case "kind":
      openForm("entry", "", d.id);
      break;
    case "closed":
      mutate((n) => {
        if (n.closed[selected]) {
          delete n.closed[selected];
          delete n.claimed[selected];
        } else n.closed[selected] = true;
      });
      break;
    case "claim":
    case "claim-all": {
      let ds = (d.act === "claim" ? [selected] : M.days(period())).filter(
        (x) => M.reward(s, x) && !s.claimed[x],
      );
      if (!ds.length) break;
      newGems = ds;
      tab = "collection";
      if (await mutate((n) => ds.forEach((x) => (n.claimed[x] = true))))
        toast("ダイヤを貯金箱に入れました！");
      else newGems = [];
      break;
    }
    case "period":
      ref = selected = d.id;
      render();
      break;
    case "mode":
      mode = d.id;
      render();
      break;
    case "export":
      backupDownload();
      break;
    case "exit":
      if (!busy && cloud) await cloud.signOut();
      break;
    case "admin":
      await showAdmin();
      break;
  }
});
$("gateOut").onclick = () => cloud?.signOut();
let authReady = false,
  loginPending = false,
  initError = "";
function authError(e) {
  const code = e?.code || "";
  const tips = {
    "auth/unauthorized-domain":
      "Firebase Authenticationの承認済みドメインに公開先のホスト名を追加してください。",
    "auth/operation-not-allowed":
      "Firebase Authenticationのログイン方法でGoogleを有効にしてください。",
    "auth/popup-blocked":
      "ブラウザのポップアップを許可して再試行してください。",
    "auth/popup-closed-by-user":
      "ログイン画面が閉じられました。再試行してください。",
    "auth/network-request-failed":
      "ネットワーク接続や広告ブロッカーを確認してください。",
    "auth/invalid-api-key": "FirebaseのWebアプリ設定を確認してください。",
  };
  return [tips[code], code, e?.message || String(e)]
    .filter(Boolean)
    .join(" / ");
}
$("login").onclick = async () => {
  if (!authReady || !cloud) {
    if (initError) {
      location.reload();
      return;
    }
    $("gateMsg").textContent =
      "認証機能を読み込み中です。少ししてから再度押してください。";
    return;
  }
  if (loginPending) return;
  loginPending = true;
  $("login").disabled = true;
  $("login").textContent = "ログイン中…";
  $("gateMsg").textContent = "Googleの認証画面を開いています。";
  try {
    await cloud.login();
  } catch (e) {
    console.error("Google sign-in failed", e);
    gate("ログインできませんでした：" + authError(e));
  } finally {
    loginPending = false;
    $("login").disabled = false;
    $("login").textContent = "Googleでログイン";
  }
};
window.ddBootReady = true;
function initFailed(message) {
  initError = message;
  authReady = false;
  gate(message);
  $("login").textContent = "再読み込み";
}
async function showAdmin() {
  if (!cloud?.admin) return;
  let existing = $("adminPanel");
  if (existing) {
    existing.remove();
    return;
  }
  let target = $("gate").classList.contains("hidden")
    ? $("view")
    : $("gateAdmin");
  let box = document.createElement("section");
  box.className = "card";
  box.id = "adminPanel";
  box.innerHTML = '<h2>ユーザー承認管理</h2><p class="muted">読み込み中</p>';
  target.prepend(box);
  try {
    let list = await cloud.listProfiles();
    box.innerHTML =
      "<h2>ユーザー承認管理</h2>" +
      list
        .map(
          (p) =>
            `<div class="entry"><div class="desc"><strong>${esc(p.name || p.email)}</strong><small>${esc(p.email)} · ${esc(p.status)}</small></div><div class="row-actions"><button class="iconbtn" data-uid="${esc(p.id)}" data-status="approved">承認</button><button class="iconbtn danger" data-uid="${esc(p.id)}" data-status="rejected">却下</button></div></div>`,
        )
        .join("");
    if (!list.length)
      box.innerHTML += '<p class="empty">申請はありません。</p>';
    box.onclick = async (e) => {
      let b = e.target.closest("[data-uid]");
      if (!b) return;
      if (b.dataset.uid === user.uid && b.dataset.status === "rejected")
        return toast("自分自身は却下できません");
      try {
        await cloud.approve(b.dataset.uid, b.dataset.status);
        box.remove();
        await showAdmin();
        toast("更新しました");
      } catch (e) {
        toast(e.message);
      }
    };
  } catch (e) {
    box.innerHTML = '<p class="notice">' + esc(e.message) + "</p>";
  }
}
(async () => {
  let cfg = window.DD_FIREBASE_CONFIG;
  if (!cfg?.apiKey || !cfg?.projectId) {
    initFailed("Firebase未設定です。firebase-config.jsを確認してください。");
    return;
  }
  try {
    let timeout;
    let mod;
    try {
      mod = await Promise.race([
        import("./firebase.mjs?v=1.3.1"),
        new Promise((_, reject) => {
          timeout = setTimeout(
            () =>
              reject(
                Error(
                  "Firebase SDKの読み込みがタイムアウトしました。ネットワークやコンテンツブロッカーを確認してください。",
                ),
              ),
            15000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
    cloud = mod.connect(cfg);
    authReady = true;
    $("login").textContent = "Googleでログイン";
    $("gateMsg").textContent = "Googleログインで自分の家計簿を開きます。";
    cloud.watchAuth(async (u) => {
      let epoch = ++gateEpoch;
      unsub?.();
      profileUnsub?.();
      unsub = profileUnsub = null;
      user = u;
      approved = false;
      pendingRemote = null;
      s = M.defaults();
      rev = 0;
      busy = false;
      cloud.admin = false;
      $("gateAdmin").innerHTML = "";
      if ($("dlg").open) $("dlg").close();
      if (!u) {
        gate("Googleログインで自分の家計簿を開きます。");
        return;
      }
      gate("承認状況を確認しています。");
      try {
        cloud.admin = await cloud.isAdmin(u.uid);
        if (epoch !== gateEpoch) return;
        await cloud.ensureProfile(u);
        if (epoch !== gateEpoch) return;
        profileUnsub = cloud.watchProfile(
          u.uid,
          async (p) => {
            if (epoch !== gateEpoch) return;
            unsub?.();
            unsub = null;
            approved = p?.status === "approved";
            if (!approved) {
              pendingRemote = null;
              s = M.defaults();
              $("view").innerHTML = "";
              if ($("dlg").open) $("dlg").close();
              gate(
                p?.status === "rejected"
                  ? "利用申請が却下されています。"
                  : "管理者の承認をお待ちください。",
              );
              if (cloud.admin) await showAdmin();
              return;
            }
            gate("家計簿を読み込み中…");
            unsub = cloud.watchData(
              u.uid,
              async (data) => {
                if (epoch !== gateEpoch || !approved) return;
                if (busy) {
                  if (data?.rev) pendingRemote = data;
                  return;
                }
                s = data?.state || M.defaults();
                rev = data?.rev || 0;
                let wasHidden = $("app").classList.contains("hidden");
                if (wasHidden) {
                  ref = selected = M.today();
                  tab = "calendar";
                  show();
                } else render();
                syncText("同期済み");
                let copy = structuredClone(s);
                if (M.generate(copy)) await mutate((n) => M.generate(n));
              },
              (err) => {
                if (epoch === gateEpoch) {
                  s = M.defaults();
                  $("view").innerHTML = "";
                  gate("家計簿を読み込めません：" + err.message);
                }
              },
            );
          },
          (err) => gate("承認情報を読み込めません：" + err.message),
        );
      } catch (e) {
        gate("認証設定を確認してください：" + e.message);
      }
    });
  } catch (e) {
    console.error("Firebase initialization failed", e);
    initFailed("Firebaseを読み込めません：" + authError(e));
  }
})();
