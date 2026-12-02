// js/app.js - V4.3 平台主控模組（自動清除空白草稿、多路徑自動偵測、支援出差與來訪雙向時間軸及 NotebookLM 直連）
const SITE_PASSWORD = "CSGT2027!";
const DATA_PATH = "data/db.json";
const AUTH_KEY = "p15_auth_expiry_v40";
const DRAFT_KEY = "p15_market_tracker_draft_v43";

let DB = { orderSummary: {}, crOrders: [], esOrders: [], egOrders: [], customers: [], trackers: [], quotas: [] };
let currentRegion = "ALL";
let currentProductTab = "CR";
let currentSearch = "";
let mapInstance = null;
let markersLayer = null;

function checkAuth() {
  const expiry = localStorage.getItem(AUTH_KEY);
  if (expiry && Date.now() < parseInt(expiry, 10)) unlockApp();
}

function handleLogin(e) {
  e.preventDefault();
  const inputVal = document.getElementById("loginPasswordInput").value;
  const remember = document.getElementById("rememberMeCheckbox").checked;
  const errEl = document.getElementById("loginErrorMsg");
  if (inputVal === SITE_PASSWORD) {
    errEl.classList.add("hidden");
    if (remember) localStorage.setItem(AUTH_KEY, (Date.now() + 7 * 24 * 60 * 60 * 1000).toString());
    unlockApp();
  } else {
    errEl.classList.remove("hidden");
    document.getElementById("loginPasswordInput").value = "";
  }
}

function unlockApp() {
  document.getElementById("loginOverlay").classList.add("hidden");
  document.getElementById("appContainer").classList.remove("hidden");
  initPricingEngine();
  loadDatabase();
}

function logoutSystem() {
  localStorage.removeItem(AUTH_KEY);
  document.getElementById("appContainer").classList.add("hidden");
  document.getElementById("loginOverlay").classList.remove("hidden");
}

function normalizeCustomerData() {
  (DB.customers || []).forEach(c => {
    if (!Array.isArray(c.interactions)) {
      c.interactions = c.latestSummary ? [{
        date: c.visitDate || "2026-10-01",
        mode: "✈️ 出差拜訪",
        location: c.country || c.region,
        participants: "中貿 P15",
        summary: c.latestSummary,
        notebookUrl: ""
      }] : [];
    }
  });
}

async function loadDatabase() {
  const hintEl = document.getElementById("dataTimestampHint");
  // 清除舊版殘留的空白草稿鍵值
  ["p15_market_tracker_draft_v40", "p15_market_tracker_draft_v41", "p15_market_tracker_draft_v42"].forEach(k => localStorage.removeItem(k));

  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (savedDraft) {
    try {
      const parsedDraft = JSON.parse(savedDraft);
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

  // 自動依序偵測 data/db.json、根目錄 db.json 或 data.json，避免路徑放錯讀不到資料
  const candidatePaths = ["data/db.json", "db.json", "data.json"];
  for (const path of candidatePaths) {
    try {
      const res = await fetch(`./${path}?t=${Date.now()}`);
      if (res.ok) {
        const remoteData = await res.json();
        if (remoteData && (Array.isArray(remoteData.crOrders) || Array.isArray(remoteData.customers))) {
          DB = remoteData;
          normalizeCustomerData();
          if (hintEl) hintEl.innerText = `資料來源：${path}（更新：${DB.lastUpdated || "2026-12-01"}｜CR ${(DB.crOrders||[]).length} 筆、客戶 ${(DB.customers||[]).length} 家）`;
          refreshAllViews();
          return;
        }
      }
    } catch (err) {
      console.warn(`讀取 ${path} 失敗`, err);
    }
  }
  if (hintEl) hintEl.innerText = "⚠️ 找不到有效的 data/db.json 或 db.json，請確認檔案已上傳至 GitHub 儲存庫！";
}

function markAsDraft() {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(DB));
  document.getElementById("publishBar").classList.remove("hidden");
  refreshAllViews();
}

function discardDraft() {
  if (!confirm("確定要放棄本機草稿並還原為線上版嗎？")) return;
  localStorage.removeItem(DRAFT_KEY);
  document.getElementById("publishBar").classList.add("hidden");
  loadDatabase();
}

function setRegionFilter(region) {
  currentRegion = region;
  document.querySelectorAll(".region-btn").forEach(btn => {
    btn.className = btn.dataset.region === region
      ? "region-btn px-3 py-1.5 rounded-lg text-xs font-medium tab-active"
      : "region-btn px-3 py-1.5 rounded-lg text-xs font-medium tab-inactive";
  });
  refreshAllViews();
}

function setProductTab(prod) {
  currentProductTab = prod;
  ["CR", "ES", "EG"].forEach(p => {
    document.getElementById(`ptab-${p}`).className = p === prod
      ? "prod-btn px-4 py-1.5 rounded-lg text-xs font-bold border prod-active"
      : "prod-btn px-4 py-1.5 rounded-lg text-xs font-bold border prod-inactive";
  });
  renderOrdersView();
}

document.getElementById("globalSearch").addEventListener("input", (e) => {
  currentSearch = e.target.value.trim().toLowerCase();
  refreshAllViews();
});

function clearSearch() {
  document.getElementById("globalSearch").value = "";
  currentSearch = "";
  refreshAllViews();
}

function matchKeywords(textBlob) {
  if (!currentSearch) return true;
  return currentSearch.split(/\s+/).every(kw => textBlob.toLowerCase().includes(kw));
}

function refreshAllViews() {
  renderOrdersView();
  renderCustomers();
  renderTrackers();
  renderQuotas();
  updateMapMarkers();
}

function switchView(viewName) {
  ["calc", "customers", "orders", "tracker", "map", "quota"].forEach(v => {
    document.getElementById(`view-${v}`).classList.add("hidden");
    const nav = document.getElementById(`nav-${v}`);
    nav.classList.remove("bg-blue-100", "text-blue-900");
    nav.classList.add("text-slate-600");
  });
  document.getElementById(`view-${viewName}`).classList.remove("hidden");
  const activeNav = document.getElementById(`nav-${viewName}`);
  activeNav.classList.add("bg-blue-100", "text-blue-900");
  activeNav.classList.remove("text-slate-600");
  if (viewName === "map") {
    initMap();
    setTimeout(() => mapInstance.invalidateSize(), 150);
  }
}

function renderOrdersView() {
  const container = document.getElementById("orderSummaryCards");
  const s = DB.orderSummary || {};
  const pInfo = s[currentProductTab];
  const titleMap = {
    CR: "B-2 | P15 遠國冷軋 (CR) 客戶別跨季接單明細（單位：MT）",
    ES: "B-2 | P15 遠國電磁鋼 (ES) 客戶別跨季接單明細（單位：MT）",
    EG: "B-2 | P15 遠國電鍍鋅 (EG) 客戶別跨季接單明細（單位：MT）"
  };
  document.getElementById("orderTableTitle").innerText = titleMap[currentProductTab];

  if (pInfo) {
    const diffColor = pInfo.q4_2026.diff >= 0 ? "text-emerald-700" : "text-amber-700";
    const diffSign = pInfo.q4_2026.diff > 0 ? "+" : "";
    container.innerHTML = `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-center"><span class="text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-0.5 rounded">2026 Q4 ${pInfo.name} 總結</span><span class="text-xs text-slate-400">更新：${s.updatedAt}</span></div>
        <div class="mt-3 flex items-baseline gap-2"><span class="text-2xl font-extrabold text-slate-900">${pInfo.q4_2026.confirmed.toLocaleString()}</span><span class="text-xs text-slate-500">MT / 規劃 ${pInfo.q4_2026.planned.toLocaleString()} MT</span></div>
        <div class="mt-2 text-xs font-semibold ${diffColor}">達成率 ${pInfo.q4_2026.rate}（差異 ${diffSign}${pInfo.q4_2026.diff.toLocaleString()} MT）</div>
      </div>
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-center"><span class="text-xs font-bold text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded">2027 Q1 ${pInfo.name} 進度</span><span class="text-xs text-slate-400">2-4月船期</span></div>
        <div class="mt-3 flex items-baseline gap-2"><span class="text-2xl font-extrabold text-slate-900">${pInfo.q1_2027.confirmed.toLocaleString()}</span><span class="text-xs text-slate-500">MT / 規劃 ${pInfo.q1_2027.planned.toLocaleString()} MT</span></div>
        <div class="mt-2 text-xs text-slate-600">達成率 ${pInfo.q1_2027.rate}（待接空間 ${Math.abs(pInfo.q1_2027.diff).toLocaleString()} MT）</div>
      </div>
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-center"><span class="text-xs font-bold text-teal-900 bg-teal-50 px-2.5 py-0.5 rounded">${pInfo.name} 重點備註</span><span class="text-xs text-slate-400">市場動態</span></div>
        <p class="mt-3 text-xs text-slate-700 leading-relaxed font-medium">${pInfo.note}</p>
      </div>
    `;
  } else {
    container.innerHTML = "";
  }

  const thead = document.getElementById("orderTableHead");
  const tbody = document.getElementById("orderTableBody");
  const tfoot = document.getElementById("orderTableFoot");
  const onlyActive = document.getElementById("onlyActiveOrders").checked;
  const fmt = (n) => (n && n > 0) ? n.toLocaleString() : "-";

  if (currentProductTab === "CR") {
    thead.innerHTML = `<tr class="bg-slate-100 text-slate-700 text-xs uppercase border-b border-slate-200"><th class="py-3 px-4">市場 / 國別</th><th class="py-3 px-4">客戶名稱</th><th class="py-3 px-3 text-right">2026 Q2</th><th class="py-3 px-3 text-right">2026 Q3</th><th class="py-3 px-3 text-right bg-blue-50/70">2026 Q4 合計</th><th class="py-3 px-3 text-right text-slate-500">11月</th><th class="py-3 px-3 text-right text-slate-500">12月</th><th class="py-3 px-3 text-right text-slate-500">1月</th><th class="py-3 px-4 text-right bg-emerald-50/70 font-bold text-emerald-950">2027 Q1 已確認</th></tr>`;
    const filtered = (DB.crOrders || []).filter(r => {
      const regionOk = currentRegion === "ALL" || r.region === currentRegion;
      const hasVol = (r.q2_2026 + r.q3_2026 + r.q4_2026 + r.q1_2027) > 0;
      return regionOk && (!onlyActive || hasVol) && matchKeywords(`${r.region} ${r.subRegion} ${r.customer} CR`);
    });
    let sQ2 = 0, sQ3 = 0, sQ4 = 0, sNov = 0, sDec = 0, sJan = 0, sQ1 = 0;
    tbody.innerHTML = filtered.map(r => {
      sQ2 += r.q2_2026; sQ3 += r.q3_2026; sQ4 += r.q4_2026; sNov += r.nov_2026; sDec += r.dec_2026; sJan += r.jan_2027; sQ1 += r.q1_2027;
      return `<tr class="hover:bg-slate-50"><td class="py-2.5 px-4"><span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">${r.region}</span> <span class="text-xs text-slate-500 ml-1">${r.subRegion}</span></td><td class="py-2.5 px-4 font-bold">${r.customer}</td><td class="py-2.5 px-3 text-right">${fmt(r.q2_2026)}</td><td class="py-2.5 px-3 text-right">${fmt(r.q3_2026)}</td><td class="py-2.5 px-3 text-right font-bold text-blue-900 bg-blue-50/40">${fmt(r.q4_2026)}</td><td class="py-2.5 px-3 text-right text-slate-500">${fmt(r.nov_2026)}</td><td class="py-2.5 px-3 text-right text-slate-500">${fmt(r.dec_2026)}</td><td class="py-2.5 px-3 text-right text-slate-500">${fmt(r.jan_2027)}</td><td class="py-2.5 px-4 text-right font-extrabold text-emerald-800 bg-emerald-50/40">${fmt(r.q1_2027)}</td></tr>`;
    }).join("");
    tfoot.innerHTML = `<tr><td colspan="2" class="py-3 px-4">合計（${filtered.length} 家）</td><td class="py-3 px-3 text-right">${sQ2.toLocaleString()}</td><td class="py-3 px-3 text-right">${sQ3.toLocaleString()}</td><td class="py-3 px-3 text-right text-blue-950">${sQ4.toLocaleString()}</td><td class="py-3 px-3 text-right">${sNov.toLocaleString()}</td><td class="py-3 px-3 text-right">${sDec.toLocaleString()}</td><td class="py-3 px-3 text-right">${sJan.toLocaleString()}</td><td class="py-3 px-4 text-right text-emerald-900">${sQ1.toLocaleString()}</td></tr>`;
  } else {
    const list = currentProductTab === "ES" ? (DB.esOrders || []) : (DB.egOrders || []);
    thead.innerHTML = `<tr class="bg-slate-100 text-slate-700 text-xs uppercase border-b border-slate-200"><th class="py-3 px-4">市場 / 國別</th><th class="py-3 px-4">客戶名稱</th><th class="py-3 px-3 text-right">2026 Q1</th><th class="py-3 px-3 text-right">2026 Q2</th><th class="py-3 px-3 text-right">2026 Q3</th><th class="py-3 px-3 text-right bg-blue-50/70">2026 Q4 合計</th><th class="py-3 px-4 text-right bg-emerald-50/70 font-bold text-emerald-950">2027 Q1 已確認</th></tr>`;
    const filtered = list.filter(r => {
      const regionOk = currentRegion === "ALL" || r.region === currentRegion;
      const hasVol = (r.q1_2026 + r.q2_2026 + r.q3_2026 + r.q4_2026 + r.q1_2027) > 0;
      return regionOk && (!onlyActive || hasVol) && matchKeywords(`${r.region} ${r.subRegion} ${r.customer} ${currentProductTab}`);
    });
    let sQ1_26 = 0, sQ2 = 0, sQ3 = 0, sQ4 = 0, sQ1_27 = 0;
    tbody.innerHTML = filtered.map(r => {
      sQ1_26 += r.q1_2026; sQ2 += r.q2_2026; sQ3 += r.q3_2026; sQ4 += r.q4_2026; sQ1_27 += r.q1_2027;
      return `<tr class="hover:bg-slate-50"><td class="py-2.5 px-4"><span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">${r.region}</span> <span class="text-xs text-slate-500 ml-1">${r.subRegion}</span></td><td class="py-2.5 px-4 font-bold">${r.customer}</td><td class="py-2.5 px-3 text-right">${fmt(r.q1_2026)}</td><td class="py-2.5 px-3 text-right">${fmt(r.q2_2026)}</td><td class="py-2.5 px-3 text-right">${fmt(r.q3_2026)}</td><td class="py-2.5 px-3 text-right font-bold text-blue-900 bg-blue-50/40">${fmt(r.q4_2026)}</td><td class="py-2.5 px-4 text-right font-extrabold text-emerald-800 bg-emerald-50/40">${fmt(r.q1_2027)}</td></tr>`;
    }).join("");
    tfoot.innerHTML = `<tr><td colspan="2" class="py-3 px-4">合計（${filtered.length} 家）</td><td class="py-3 px-3 text-right">${sQ1_26.toLocaleString()}</td><td class="py-3 px-3 text-right">${sQ2.toLocaleString()}</td><td class="py-3 px-3 text-right">${sQ3.toLocaleString()}</td><td class="py-3 px-3 text-right text-blue-950">${sQ4.toLocaleString()}</td><td class="py-3 px-4 text-right text-emerald-900">${sQ1_27.toLocaleString()}</td></tr>`;
  }
}

function renderCustomers() {
  const grid = document.getElementById("customerGrid");
  const modeFilter = document.getElementById("interactionModeFilter") ? document.getElementById("interactionModeFilter").value : "ALL";
  const filtered = (DB.customers || []).filter(c => {
    const regionOk = currentRegion === "ALL" || c.region === currentRegion;
    const historyBlob = (c.interactions || []).map(i => `${i.date} ${i.mode} ${i.location} ${i.summary}`).join(" ");
    const modeOk = modeFilter === "ALL" || (c.interactions || []).some(i => i.mode === modeFilter);
    return regionOk && modeOk && matchKeywords(`${c.region} ${c.country} ${c.name} ${c.latestSummary} ${historyBlob}`);
  });

  document.getElementById("customerCount").innerText = `（共 ${filtered.length} 家客戶）`;
  grid.innerHTML = filtered.map(c => {
    const latest = (c.interactions && c.interactions.length) ? c.interactions[0] : null;
    const modeBadge = latest ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800">${latest.mode}</span>` : "";
    const nbTag = (latest && latest.notebookUrl) ? `<span class="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800" title="已連結 NotebookLM 錄音筆記">🎙️ 錄音檔</span>` : "";
    const countText = (c.interactions && c.interactions.length > 1) ? `（累計 ${c.interactions.length} 筆）` : "";
    return `
      <div onclick="openCustomerModal('${c.id}')" class="bg-white p-5 rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 cursor-pointer flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-center gap-2">
            <span class="text-xs font-bold px-2 py-0.5 rounded bg-slate-100">${c.region} • ${c.country}</span>
            <span class="text-xs px-2 py-0.5 rounded ${c.type === '貿易商' ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}">${c.type}</span>
          </div>
          <h3 class="text-lg font-bold mt-2">${c.name}</h3>
          <div class="flex flex-wrap items-center gap-1.5 mt-1">${modeBadge}${nbTag}<span class="text-xs text-slate-400">${latest ? latest.date : (c.visitDate || "未記錄")} ${countText}</span></div>
          <p class="text-xs text-slate-600 mt-3 line-clamp-3">${latest ? latest.summary : c.latestSummary}</p>
        </div>
        <div class="mt-4 pt-3 border-t text-xs text-blue-800 font-semibold flex justify-between"><span>查看完整互動時間軸與錄音連結</span><span>&rarr;</span></div>
      </div>`;
  }).join("");
}

function openCustomerModal(id) {
  const c = DB.customers.find(item => item.id === id);
  if (!c) return;
  document.getElementById("modalBadge").innerText = `${c.region} • ${c.country} • ${c.type}`;
  document.getElementById("modalTitle").innerText = c.name;
  document.getElementById("modalSub").innerText = `地址：${c.address || "未提供"} ｜ 採購規模：${c.annualDemand || "尚無資料"}`;

  const kw = c.name.split(" ")[0].toLowerCase();
  const matchOrders = [];
  ["CR", "ES", "EG"].forEach(prod => {
    const list = prod === "CR" ? DB.crOrders : prod === "ES" ? DB.esOrders : DB.egOrders;
    (list || []).filter(o => o.customer.toLowerCase().includes(kw)).forEach(o => {
      matchOrders.push({ prod, ...o });
    });
  });

  const liveOrdersHtml = matchOrders.length ? `
    <div class="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200">
      <div class="text-xs font-bold text-emerald-950 mb-2">📊 B-2 遠國即時接單進度連動 (MT)</div>
      <table class="w-full text-left border-collapse border border-emerald-200 text-xs bg-white">
        <thead><tr class="bg-emerald-100/70"><th class="p-2 border">鋼種</th><th class="p-2 border">客戶系統名</th><th class="p-2 border text-right">26Q3</th><th class="p-2 border text-right">26Q4</th><th class="p-2 border text-right font-bold">27Q1 已確認</th></tr></thead>
        <tbody>${matchOrders.map(o => `<tr><td class="p-2 border font-bold">${o.prod}</td><td class="p-2 border">${o.customer}</td><td class="p-2 border text-right">${(o.q3_2026||0).toLocaleString()}</td><td class="p-2 border text-right">${(o.q4_2026||0).toLocaleString()}</td><td class="p-2 border text-right font-bold text-emerald-800">${(o.q1_2027||0).toLocaleString()}</td></tr>`).join("")}</tbody>
      </table>
    </div>` : "";

  const timelineHtml = (c.interactions && c.interactions.length) ? `
    <div>
      <div class="text-xs font-bold text-slate-700 mb-2">🗓️ 雙向互動時間軸（出差拜訪 ／ 客戶來訪 ／ NotebookLM 錄音直連）</div>
      <div class="space-y-3 border-l-2 border-blue-200 pl-4 ml-1">
        ${c.interactions.map(item => {
          const nbBtn = item.notebookUrl
            ? `<a href="${item.notebookUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-600 text-white shadow-sm">🎙️ 開啟 NotebookLM 錄音筆記 ↗</a>`
            : "";
          return `
            <div class="bg-slate-50 p-3.5 rounded-xl border border-slate-200 relative space-y-2">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-900">${item.mode}</span>
                  <span class="text-xs text-slate-500 font-semibold">${item.date} ｜ ${item.location || "-"}</span>
                </div>
                ${nbBtn}
              </div>
              <div class="text-[11px] text-slate-500">與會人員：${item.participants || "-"}</div>
              <p class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${item.summary}</p>
            </div>`;
        }).join("")}
      </div>
    </div>` : `<div class="bg-blue-50 p-4 rounded-xl"><p class="text-xs">${c.latestSummary || "尚無紀錄"}</p></div>`;

  document.getElementById("modalBody").innerHTML = `${liveOrdersHtml}${timelineHtml}`;
  openModal("customerModal");
}

function processReportImport() {
  const raw = document.getElementById("reportImportJson").value.trim();
  if (!raw) return alert("請貼上整併資料包！");
  try {
    const payload = JSON.parse(raw);
    let updatedCust = 0, addedCust = 0, addedTrk = 0;

    (payload.interactions || []).forEach(entry => {
      const existing = DB.customers.find(c =>
        c.name.toLowerCase().includes(entry.customerName.toLowerCase()) ||
        entry.customerName.toLowerCase().includes(c.name.toLowerCase())
      );
      const record = {
        date: entry.date || new Date().toISOString().slice(0, 10),
        mode: entry.mode || "🏢 客戶來訪",
        location: entry.location || "",
        participants: entry.participants || "中貿 P15",
        summary: entry.summary,
        notebookUrl: entry.notebookUrl || ""
      };
      if (existing) {
        existing.interactions.unshift(record);
        existing.latestSummary = record.summary;
        existing.visitDate = record.date;
        if (entry.annualDemand) existing.annualDemand = entry.annualDemand;
        updatedCust++;
      } else {
        DB.customers.unshift({
          id: "CUST-" + Date.now() + Math.floor(Math.random() * 100),
          region: entry.region || "北美",
          country: entry.country || "美國",
          name: entry.customerName,
          type: entry.type || "加工中心/終端",
          lat: entry.lat || 34.05,
          lng: entry.lng || -118.24,
          address: entry.address || entry.location || "",
          visitDate: record.date,
          annualDemand: entry.annualDemand || "",
          latestSummary: record.summary,
          interactions: [record],
          orders: []
        });
        addedCust++;
      }
    });

    (payload.trackers || []).forEach(t => {
      DB.trackers.unshift({
        id: "TRK-" + Date.now() + Math.floor(Math.random() * 100),
        region: t.region || "北美",
        customer: t.customer,
        category: t.category || "商機/詢價",
        title: t.title,
        detail: t.detail || "",
        pic: t.pic || "中貿 P15",
        status: "待處理"
      });
      addedTrk++;
    });

    document.getElementById("reportImportJson").value = "";
    closeModal("importReportModal");
    markAsDraft();
    alert(`整併完成！更新 ${updatedCust} 家現有客戶、新增 ${addedCust} 家客戶，並同步寫入 ${addedTrk} 筆 B-4 追蹤事項。請記得點擊上方「儲存並發布至 GitHub」。`);
  } catch (err) {
    alert("資料格式解析失敗，請確認貼上的是完整的 JSON 內容：" + err.message);
  }
}

function renderTrackers() {
  const tbody = document.getElementById("trackerTableBody");
  const statusVal = document.getElementById("statusFilter").value;
  const filtered = (DB.trackers || []).filter(t => (currentRegion === "ALL" || t.region === currentRegion) && (statusVal === "ALL" || t.status === statusVal) && matchKeywords(`${t.region} ${t.customer} ${t.title} ${t.detail}`));
  tbody.innerHTML = filtered.map(t => `<tr class="hover:bg-slate-50"><td class="py-3 px-4 align-top"><div class="text-xs text-slate-400">${t.region}</div><div class="font-bold">${t.customer}</div></td><td class="py-3 px-4 align-top"><span class="text-xs px-2 py-1 rounded bg-slate-100">${t.category}</span></td><td class="py-3 px-4 align-top"><div class="font-semibold">${t.title}</div><div class="text-xs text-slate-600 mt-1">${t.detail}</div></td><td class="py-3 px-4 align-top text-xs">${t.pic}</td><td class="py-3 px-4 align-top"><select onchange="changeTrackerStatus('${t.id}', this.value)" class="text-xs font-semibold px-2.5 py-1 rounded-lg border bg-white"><option value="待處理" ${t.status === '待處理' ? 'selected' : ''}>🟡 待處理</option><option value="進行中" ${t.status === '進行中' ? 'selected' : ''}>🔵 進行中</option><option value="已完成" ${t.status === '已完成' ? 'selected' : ''}>🟢 已完成</option></select></td></tr>`).join("");
}

function renderQuotas() {
  document.getElementById("quotaContainer").innerHTML = (DB.quotas || []).map(q => `<div class="border rounded-xl overflow-hidden"><div class="bg-slate-100 px-4 py-3 flex justify-between items-center"><h3 class="font-bold text-sm">${q.market}</h3><span class="text-xs text-slate-500">基準日：${q.updatedAt}</span></div><div class="p-4"><p class="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg mb-3">${q.note}</p><table class="w-full text-left text-xs border-collapse"><thead><tr class="border-b text-slate-500"><th class="py-2 px-3">類別</th><th class="py-2 px-3">項目</th><th class="py-2 px-3">核配量</th><th class="py-2 px-3">使用狀態</th><th class="py-2 px-3">剩餘</th></tr></thead><tbody class="divide-y">${q.rows.map(r => `<tr><td class="py-2 px-3 font-bold">${r.cat}</td><td class="py-2 px-3">${r.name}</td><td class="py-2 px-3">${r.quota}</td><td class="py-2 px-3">${r.used}</td><td class="py-2 px-3 font-semibold">${r.remain}</td></tr>`).join("")}</tbody></table></div></div>`).join("");
}

function saveNewCustomer() {
  const name = document.getElementById("nc-name").value.trim();
  const summary = document.getElementById("nc-summary").value.trim();
  if (!name || !summary) return alert("請填寫客戶名稱與拜訪重點！");
  const today = new Date().toISOString().slice(0, 10);
  DB.customers.unshift({
    id: "CUST-" + Date.now(), region: document.getElementById("nc-region").value,
    country: document.getElementById("nc-country").value.trim() || "未指定", name,
    type: document.getElementById("nc-type").value, lat: 25.0, lng: 121.0,
    address: document.getElementById("nc-address").value.trim(), visitDate: today,
    annualDemand: document.getElementById("nc-demand").value.trim(), latestSummary: summary,
    interactions: [{ date: today, mode: "🏢 客戶來訪", location: "台灣/線上", participants: "中貿 P15", summary, notebookUrl: "" }],
    orders: []
  });
  closeModal("addCustomerModal");
  markAsDraft();
}

function saveNewTracker() {
  const customer = document.getElementById("nt-customer").value.trim();
  const title = document.getElementById("nt-title").value.trim();
  if (!customer || !title) return alert("請填寫客戶名稱與事項主旨！");
  DB.trackers.unshift({ id: "TRK-" + Date.now(), region: document.getElementById("nt-region").value, customer, category: document.getElementById("nt-category").value, title, detail: document.getElementById("nt-detail").value.trim(), pic: document.getElementById("nt-pic").value.trim(), status: "待處理" });
  closeModal("addTrackerModal");
  markAsDraft();
}

function changeTrackerStatus(id, newStatus) {
  const item = DB.trackers.find(t => t.id === id);
  if (item) { item.status = newStatus; markAsDraft(); }
}

function openModal(id) { const el = document.getElementById(id); el.classList.remove("hidden"); el.classList.add("flex"); }
function closeModal(id) { const el = document.getElementById(id); el.classList.add("hidden"); el.classList.remove("flex"); }

function openPublishModal() {
  const host = window.location.hostname;
  if (host.endsWith(".github.io")) {
    document.getElementById("gh-owner").value = host.split(".")[0];
    const pathParts = window.location.pathname.split("/").filter(Boolean);
    if (pathParts.length > 0) document.getElementById("gh-repo").value = pathParts[0];
  }
  document.getElementById("gh-token").value = sessionStorage.getItem("gh_temp_token") || "";
  document.getElementById("publishStatus").innerText = "";
  openModal("publishModal");
}

async function pushToGitHub() {
  const owner = document.getElementById("gh-owner").value.trim();
  const repo = document.getElementById("gh-repo").value.trim();
  const token = document.getElementById("gh-token").value.trim();
  const statusEl = document.getElementById("publishStatus");
  const btn = document.getElementById("btnPush");
  if (!owner || !repo || !token) {
    statusEl.className = "text-xs font-semibold text-red-600";
    statusEl.innerText = "請完整填寫 GitHub 帳號、儲存庫名稱與 Token！";
    return;
  }
  sessionStorage.setItem("gh_temp_token", token);
  btn.disabled = true;
  statusEl.className = "text-xs font-semibold text-blue-800";
  statusEl.innerText = "⏳ 正在連線 GitHub 取得檔案版本資訊...";
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${DATA_PATH}`;
  const headers = { "Authorization": `Bearer ${token}`, "Accept": "application/vnd.github+json", "Content-Type": "application/json" };
  try {
    let sha = null;
    const getRes = await fetch(apiUrl, { headers });
    if (getRes.ok) { const fileData = await getRes.json(); sha = fileData.sha; }
    DB.lastUpdated = new Date().toISOString().slice(0, 10);
    const base64Content = btoa(unescape(encodeURIComponent(JSON.stringify(DB, null, 2))));
    statusEl.innerText = "⏳ 正在寫入更新至 data/db.json...";
    const putBody = { message: `Update ${DATA_PATH} via P15 Web Portal (${DB.lastUpdated})`, content: base64Content };
    if (sha) putBody.sha = sha;
    const putRes = await fetch(apiUrl, { method: "PUT", headers, body: JSON.stringify(putBody) });
    if (!putRes.ok) { const errData = await putRes.json(); throw new Error(errData.message || "寫入失敗"); }
    localStorage.removeItem(DRAFT_KEY);
    document.getElementById("publishBar").classList.add("hidden");
    statusEl.className = "text-xs font-semibold text-emerald-700";
    statusEl.innerText = "✅ 已成功寫回 data/db.json！GitHub Pages 約 1~2 分鐘後完成同步。";
    setTimeout(() => closeModal("publishModal"), 1800);
  } catch (err) {
    statusEl.className = "text-xs font-semibold text-red-600";
    statusEl.innerText = `❌ 發布失敗：${err.message}`;
  } finally { btn.disabled = false; }
}

function initMap() {
  if (mapInstance) return;
  mapInstance = L.map("map").setView([25, 10], 2);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors" }).addTo(mapInstance);
  markersLayer = L.layerGroup().addTo(mapInstance);
  updateMapMarkers();
}

function updateMapMarkers() {
  if (!markersLayer) return;
  markersLayer.clearLayers();
  const filtered = (DB.customers || []).filter(c => (currentRegion === "ALL" || c.region === currentRegion) && matchKeywords(`${c.region} ${c.country} ${c.name} ${c.latestSummary}`));
  filtered.forEach(c => {
    if (!c.lat || !c.lng) return;
    const isTrader = c.type === "貿易商";
    const latest = (c.interactions && c.interactions.length) ? c.interactions[0] : null;
    const marker = L.circleMarker([c.lat, c.lng], { radius: 8, fillColor: isTrader ? "#d97706" : "#1d4ed8", color: "#ffffff", weight: 2, opacity: 1, fillOpacity: 0.9 });
    marker.bindPopup(`<div style="font-size:12px; min-width:190px;"><div style="font-weight:bold; color:#1e3a8a;">${c.name}</div><div style="color:#64748b; margin-bottom:4px;">${c.region} • ${c.country} (${latest ? latest.mode : c.type})</div><div>${latest ? latest.summary : c.latestSummary}</div></div>`);
    marker.addTo(markersLayer);
  });
}

function focusMapRegion(area) {
  if (!mapInstance) initMap();
  if (area === "NA") mapInstance.setView([38, -98], 4);
  else if (area === "EU") mapInstance.setView([50, 10], 4);
  else if (area === "ASIA") mapInstance.setView([28, 102], 4);
}

function exportTrackerToWord() {
  const statusVal = document.getElementById("statusFilter").value;
  const filtered = (DB.trackers || []).filter(t => (currentRegion === "ALL" || t.region === currentRegion) && (statusVal === "ALL" || t.status === statusVal) && matchKeywords(`${t.region} ${t.customer} ${t.title} ${t.detail}`));
  let html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><title>P15 客戶追蹤總表</title></head><body style="font-family: 'Microsoft JhengHei', sans-serif;"><h2>中貿國際 P15 | 跨市場客戶追蹤總表 (${new Date().toISOString().slice(0, 10)})</h2><table border="1" cellspacing="0" cellpadding="6" style="border-collapse: collapse; width: 100%; font-size: 10pt;"><tr style="background-color: #f1f5f9;"><th>市場</th><th>客戶名稱</th><th>議題分類</th><th>事項主旨與說明</th><th>責任窗口</th><th>狀態</th></tr>${filtered.map(t => `<tr><td>${t.region}</td><td><b>${t.customer}</b></td><td>${t.category}</td><td><b>${t.title}</b><br/>${t.detail || ""}</td><td>${t.pic}</td><td>${t.status}</td></tr>`).join("")}</table></body></html>`;
  const blob = new Blob(["\ufeff", html], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `P15_客戶追蹤總表_${new Date().toISOString().slice(0, 10)}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

checkAuth();
