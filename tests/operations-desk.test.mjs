import assert from "node:assert/strict";
import test from "node:test";
import { calendarLink, isDate, readBackup, summarize, todayInJapan, validRecord } from "../public/operations/model.mjs";

const record = {
  id: "test-one", title: "Webサイト制作", client: "サンプル企画", issuer: "テスト事業所",
  scope: "トップページ制作", terms: "納品後に振込", category: "Web制作", stage: "制作中",
  payment: "請求済み", issued: "2026-12-13", due: "2026-12-31", amount: 55000,
};

test("締切集計は日本の日付を使い、納品済みや見送りを除外する", () => {
  assert.equal(todayInJapan(new Date("2026-12-30T15:00:00Z")), "2026-12-31");
  assert.deepEqual(summarize([
    record,
    { ...record, stage: "納品済み", payment: "入金済み" },
    { ...record, stage: "見送り", amount: 90000 },
    { ...record, stage: "相談", payment: "未請求", due: "2026-12-27" },
  ], "2026-12-31"), { active: 2, attention: 2, outstanding: 55000 });
});

test("Googleカレンダーの終日期限を年またぎでも正しく生成する", () => {
  const url = new URL(calendarLink(record));
  assert.equal(url.origin, "https://calendar.google.com");
  assert.equal(url.searchParams.get("dates"), "20261231/20270101");
  assert.equal(url.searchParams.get("text"), "Webサイト制作の締切");
  assert.equal(url.href.includes("サンプル企画"), false);
  assert.equal(calendarLink({ ...record, due: "" }), "");
});

test("バックアップを復元し、重複ID・不正な日付と金額を拒否する", () => {
  assert.deepEqual(readBackup(JSON.stringify({ version: 1, records: [record] })), [record]);
  assert.throws(() => readBackup(JSON.stringify({ version: 1, records: [record, record] })));
  assert.throws(() => readBackup(JSON.stringify({ version: 1, records: [{ ...record, amount: -1 }] })));
  assert.equal(validRecord({ ...record, amount: 0 }), true);
  assert.equal(isDate("2026-02-29"), false);
  assert.equal(isDate("2028-02-29"), true);
});
