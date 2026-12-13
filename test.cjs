const assert = require("node:assert/strict");
const M = require("./model.js");
let s = M.defaults(),
  d = M.add(M.today(), -40);
s.accounts = [
  { id: "bank", type: "bank", opening: 100000, openingDate: d },
  { id: "pay", type: "wallet", opening: 0, openingDate: d },
  {
    id: "cc",
    type: "card",
    opening: 0,
    openingDate: d,
    closeDay: 15,
    dueDay: 27,
  },
  { id: "save", type: "saving", opening: 0, openingDate: d },
];
s.methods = [
  { id: "p", account: "pay", mode: "charge" },
  { id: "c", account: "cc", mode: "use" },
];
let e = (kind, amount, from, to, method, mode, day = M.today()) => ({
  id: M.uid(),
  date: day,
  kind,
  amount,
  from,
  to,
  method,
  mode,
  category: "food",
  note: "",
});
function append(x) {
  M.validate(s, x);
  s.entries.push(x);
}
append(e("charge", 5000, "bank", "pay", "p", "charge"));
append(e("expense", 1500, "pay", "", "p", "charge"));
append(e("expense", 10000, "cc", "", "c", "use"));
append(e("settle", 10000, "bank", "cc", "", "use"));
append(e("saving", 20000, "bank", "save", "", "use"));
let p = M.bounds(M.today(), 16),
  t = M.totals(s, p);
assert.equal(t.expense, 15000);
assert.equal(t.actual, 11500);
assert.equal(t.saving, 20000);
assert.deepEqual(M.balances(s), { bank: 65000, pay: 3500, cc: 0, save: 20000 });
assert.equal(M.sum(Object.values(M.balances(s))), 88500);
assert.equal(M.reward(s, M.today()), "rose");
assert.equal(M.reward(s, M.add(M.today(), -1)), "");
s.closed[M.add(M.today(), -1)] = true;
assert.equal(M.reward(s, M.add(M.today(), -1)), "blue");
assert.deepEqual(M.bounds("2027-01-15", 16), {
  start: "2026-12-16",
  end: "2027-01-15",
  next: "2027-01-16",
});
assert.deepEqual(M.bounds("2027-02-28", 31), {
  start: "2027-02-28",
  end: "2027-03-30",
  next: "2027-03-31",
});
assert.throws(() =>
  M.validate(s, e("charge", 5000, "pay", "pay", "p", "charge")),
);
s.rules = [
  {
    id: "salary",
    active: true,
    start: M.today(),
    day: Number(M.today().slice(-2)),
    template: e("income", 100, "", "bank", "", "use"),
    skip: [],
  },
];
assert.equal(M.generate(s), 1);
assert.equal(M.generate(s), 0);
assert.equal(M.totals(s, p).income, 100);
console.log("Ledger tests passed");
