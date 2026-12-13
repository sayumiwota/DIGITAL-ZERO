import { calendarLink, categories, deadlineState, payments, readBackup, stages, summarize, todayInJapan, validRecord } from "./model.mjs";

const $ = id => document.getElementById(id);
const form = $("record");
const storageKey = "digital-zero-operations-desk-v1";
const currency = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" });
const field = name => form.elements.namedItem(name);
let records = [];
let editingId = "";

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function readRecords() {
  const value = localStorage.getItem(storageKey);
  return value === null ? [] : readBackup(value);
}

function writeRecords(next) {
  if (next.length > 2000) throw new Error("案件を登録できる上限は2,000件です。");
  localStorage.setItem(storageKey, JSON.stringify({ version: 1, records: next }));
  records = next;
  render();
}

function restoreFromStorage() {
  try {
    records = readRecords();
    render();
  } catch {
    $("notice").textContent = "保存データを読み込めません。既存データの上書きを防ぐため、ブラウザの保存設定やデータを確認してください。";
  }
}

function dateOutput(date) {
  return date ? date.replaceAll("-", "/") : "未設定";
}

function render() {
  const today = todayInJapan();
  const summary = summarize(records, today);
  $("active").textContent = summary.active + "件";
  $("attention").textContent = summary.attention + "件";
  $("outstanding").textContent = currency.format(summary.outstanding);
  const stage = $("filter").value;
  const query = $("search").value.trim().normalize("NFKC").toLowerCase();
  const visible = records.filter(record =>
    (!stage || stage === record.stage)
    && (!query || [record.title, record.client].some(value => value.normalize("NFKC").toLowerCase().includes(query))),
  ).sort((a,b) => {
    const archived = record => record.stage === "納品済み" || record.stage === "見送り";
    return Number(archived(a)) - Number(archived(b)) || (a.due || "9999").localeCompare(b.due || "9999");
  });
  $("count").textContent = visible.length + "件";
  $("list").replaceChildren(...(visible.length ? visible.map(record => cardFor(record, today)) : [el("p", records.length ? "条件に一致する案件はありません。" : "登録した案件はここに表示されます。", "empty")]));
}

function cardFor(record, today) {
  const card = el("article", "", "record-card");
  card.append(el("h3", record.title), el("p", record.client + " · " + record.category, "record-meta"));
  const dueState = deadlineState(record, today);
  card.append(el("span", record.stage, "badge"), el("span", record.payment, "badge"));
  if (dueState) card.append(el("span", dueState === "overdue" ? "期限超過" : "7日以内", "badge " + dueState));
  card.append(el("p", "締切 " + dateOutput(record.due) + "　見積 " + (record.amount === null ? "未設定" : currency.format(record.amount)), "record-meta"));
  const actions = el("div", "", "record-actions");
  const edit = el("button", "編集");
  edit.type = "button";
  edit.setAttribute("aria-label", record.title + "を編集");
  edit.onclick = () => loadForm(record);
  actions.append(edit);
  if (record.due && record.stage !== "見送り") {
    const link = el("a", "Googleカレンダーに追加", "calendar");
    link.href = calendarLink(record);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", record.title + "の締切をGoogleカレンダーに追加");
    actions.append(link);
  }
  card.append(actions);
  return card;
}

function loadForm(record, focus = true) {
  editingId = record?.id || "";
  form.reset();
  $("form-title").textContent = record ? "案件を編集" : "案件を登録";
  if (record) {
    for (const name of ["title","client","category","amount","issued","issuer","scope","terms","due","stage","payment"]) {
      field(name).value = record[name] ?? "";
    }
  } else {
    field("issued").value = todayInJapan();
    field("issuer").value = records[0]?.issuer || "";
  }
  $("editor-status").textContent = "";
  if (focus) field("title").focus();
}

function formRecord() {
  if (!form.reportValidity()) return null;
  const data = new FormData(form);
  const get = name => String(data.get(name) ?? "").trim();
  const record = {
    id: editingId || crypto.randomUUID(),
    title: get("title"), client: get("client"), category: get("category"), issued: get("issued"),
    issuer: get("issuer"), scope: get("scope"), terms: get("terms"), due: get("due"),
    stage: get("stage"), payment: get("payment"), amount: get("amount") === "" ? null : Number(get("amount")),
  };
  if (!validRecord(record)) {
    $("editor-status").textContent = "案件名・取引先名・日付・金額を確認してください。";
    return null;
  }
  return record;
}

form.onsubmit = event => {
  event.preventDefault();
  const record = formRecord();
  if (!record) return;
  try {
    const current = readRecords();
    const index = current.findIndex(item => item.id === record.id);
    if (index === -1) current.unshift(record);
    else current[index] = record;
    writeRecords(current);
    loadForm(record, false);
    $("editor-status").textContent = "案件を保存しました。";
  } catch (error) {
    $("editor-status").textContent = "保存できませんでした。ブラウザの保存設定や空き容量を確認してください。";
    console.warn("Operations desk: save failed", error.name);
  }
};

$("quote").onclick = () => {
  const record = formRecord();
  if (!record) return;
  if (record.amount === null || !record.issuer || !record.scope) {
    $("editor-status").textContent = "見積書を表示するには、金額・発行者・作業範囲を入力してください。";
    return;
  }
  $("editor-status").textContent = "";
  $("quote-issued").textContent = dateOutput(record.issued);
  $("quote-client").textContent = /(?:御中|様)$/.test(record.client) ? record.client : record.client + " 様";
  $("quote-issuer").textContent = record.issuer;
  $("quote-amount").textContent = currency.format(record.amount);
  $("quote-subject").textContent = record.title;
  $("quote-scope").textContent = record.scope;
  $("quote-terms").textContent = record.terms || "記載なし";
  $("quote-dialog").showModal();
};
$("close-quote").onclick = () => $("quote-dialog").close();
$("print").onclick = () => window.print();

$("backup").onclick = () => {
  try {
    const current = readRecords();
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, records: current }, null, 2)], { type: "application/json" }));
    const link = el("a");
    link.href = url;
    link.download = "operations-" + todayInJapan() + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch {
    $("notice").textContent = "バックアップを作成できませんでした。";
  }
};
$("restore").onchange = async event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 30_000_000) throw new Error("30MB以下のバックアップを選んでください。");
    const incoming = readBackup(await file.text());
    const current = readRecords();
    const ids = new Set(current.map(record => record.id));
    const additions = incoming.filter(record => !ids.has(record.id));
    if (additions.length) writeRecords([...current, ...additions]);
    $("notice").textContent = additions.length + "件を復元しました。同じ案件はブラウザに保存済みの内容を使用します。";
  } catch (error) {
    $("notice").textContent = error instanceof SyntaxError ? "有効なJSONバックアップを選んでください。" : "復元できませんでした。バックアップの形式やブラウザの空き容量を確認してください。";
  }
};

for (const [id, options] of [["category",categories],["stage",stages],["filter",stages],["payment",payments]]) {
  for (const value of options) {
    const option = el("option", value);
    option.value = value;
    $(id).append(option);
  }
}
$("new").onclick = () => loadForm();
$("search").oninput = render;
$("filter").onchange = render;
window.addEventListener("storage", event => {
  if (event.key === storageKey || event.key === null) restoreFromStorage();
});
window.addEventListener("focus", render);
restoreFromStorage();
loadForm(null, false);
