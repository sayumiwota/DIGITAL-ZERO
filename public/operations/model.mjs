export const categories = ["Web制作", "AI・DX支援", "デザイン", "資料作成", "音楽・動画", "その他"];
export const stages = ["相談", "見積提示", "受注", "制作中", "納品済み", "見送り"];
export const payments = ["未請求", "請求済み", "入金済み"];
const openStages = new Set(["相談", "見積提示", "受注", "制作中"]);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const maxAmount = 999_999_999;

export function isDate(value) {
  return typeof value === "string" && datePattern.test(value)
    && !Number.isNaN(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

export function todayInJapan(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
}

export function addDays(day, days) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function deadlineState(record, today) {
  if (!openStages.has(record.stage) || !record.due) return "";
  if (record.due < today) return "overdue";
  if (record.due <= addDays(today, 7)) return "soon";
  return "";
}

export function summarize(records, today) {
  return records.reduce((totals, record) => {
    if (openStages.has(record.stage)) totals.active++;
    if (deadlineState(record, today)) totals.attention++;
    if (record.payment === "請求済み" && record.stage !== "見送り") totals.outstanding += record.amount ?? 0;
    return totals;
  }, { active: 0, attention: 0, outstanding: 0 });
}

export function calendarLink(record) {
  if (!isDate(record.due)) return "";
  const url = new URL("https://calendar.google.com/calendar/r/eventedit");
  url.search = new URLSearchParams({
    action: "TEMPLATE",
    text: record.title + "の締切",
    dates: record.due.replaceAll("-", "") + "/" + addDays(record.due, 1).replaceAll("-", ""),
  }).toString();
  return url.href;
}

export function validRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const limits = { id: 64, title: 120, client: 120, issuer: 120, scope: 2000, terms: 1000 };
  return Object.entries(limits).every(([key, limit]) => typeof value[key] === "string" && value[key].length <= limit)
    && Boolean(value.id && value.title.trim() && value.client.trim())
    && categories.includes(value.category) && stages.includes(value.stage) && payments.includes(value.payment)
    && isDate(value.issued) && (value.due === "" || isDate(value.due))
    && (value.amount === null || (Number.isSafeInteger(value.amount) && value.amount >= 0 && value.amount <= maxAmount));
}

export function readBackup(text) {
  const backup = JSON.parse(text);
  if (backup?.version !== 1 || !Array.isArray(backup.records) || backup.records.length > 2000
    || !backup.records.every(validRecord) || new Set(backup.records.map(record => record.id)).size !== backup.records.length) {
    throw new Error("受託案件デスク形式のバックアップを選んでください。");
  }
  return backup.records.map(({ id, title, client, issuer, scope, terms, category, stage, payment, issued, due, amount }) =>
    ({ id, title, client, issuer, scope, terms, category, stage, payment, issued, due, amount }));
}
