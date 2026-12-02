with open("index_2.html", "r", encoding="utf-8") as f:
    html = f.read()

with open("app.js", "r", encoding="utf-8") as f:
    js = f.read()

with open("db.json", "r", encoding="utf-8") as f:
    db_str = f.read()

# Modify app.js so that:
# 1. It automatically clears any empty draft (where crOrders is empty) so it always loads the updated data/db.json!
# 2. It tries fetching "./data/db.json", and if that fails (404), automatically falls back to "./db.json" or "./data.json" so even if the user uploaded it to the root folder, it STILL works!
# 3. It logs clear status messages on screen (#dataTimestampHint) so the user can immediately see where data was loaded from and how many records were loaded.

old_load_fn = '''async function loadDatabase() {
  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (savedDraft) {
    DB = JSON.parse(savedDraft);
    normalizeCustomerData();
    document.getElementById("publishBar").classList.remove("hidden");
    refreshAllViews();
    return;
  }
  try {
    const res = await fetch(`./${DATA_PATH}?t=${Date.now()}`);
    if (res.ok) {
      DB = await res.json();
      normalizeCustomerData();
      document.getElementById("dataTimestampHint").innerText = `資料來源：${DATA_PATH}（最後更新：${DB.lastUpdated || "2026-12-01"}）`;
      refreshAllViews();
    }
  } catch (err) {
    console.warn("讀取 data/db.json 失敗", err);
  }
}'''

new_load_fn = '''async function loadDatabase() {
  const hintEl = document.getElementById("dataTimestampHint");
  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (savedDraft) {
    try {
      const parsedDraft = JSON.parse(savedDraft);
      // 若草稿裡的接單數據是空的，自動清除舊草稿改讀線上最新檔案
      if (parsedDraft.crOrders && parsedDraft.crOrders.length > 0) {
        DB = parsedDraft;
        normalizeCustomerData();
        document.getElementById("publishBar").classList.remove("hidden");
        if (hintEl) hintEl.innerText = `資料來源：本機暫存草稿（CR ${DB.crOrders.length} 筆）`;
        refreshAllViews();
        return;
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch (e) {
      localStorage.removeItem(DRAFT_KEY);
    }
  }
  // 清除舊版殘留草稿鍵值
  ["p15_market_tracker_draft_v40", "p15_market_tracker_draft_v41"].forEach(k => localStorage.removeItem(k));

  const candidatePaths = ["data/db.json", "db.json", "data.json"];
  for (const path of candidatePaths) {
    try {
      const res = await fetch(`./${path}?t=${Date.now()}`);
      if (res.ok) {
        DB = await res.json();
        normalizeCustomerData();
        if (hintEl) hintEl.innerText = `資料來源：${path}（最後更新：${DB.lastUpdated || "2026-12-01"}｜CR ${DB.crOrders.length} 筆、客戶 ${DB.customers.length} 家）`;
        refreshAllViews();
        return;
      }
    } catch (err) {
      console.warn(`讀取 ${path} 失敗`, err);
    }
  }
  if (hintEl) hintEl.innerText = "⚠️ 找不到 data/db.json 或 db.json，請確認檔案已上傳至 GitHub 儲存庫！";
}'''

assert old_load_fn in js, "old_load_fn not found"
js_v43 = js.replace(old_load_fn, new_load_fn).replace("V4.2", "V4.3")

with open("app_v43.js", "w", encoding="utf-8") as f:
    f.write(js_v43)

with open("db_clean.json", "w", encoding="utf-8") as f:
    f.write(db_str)

print("Generated app_v43.js and db_clean.json successfully.")
