// js/app.js - V5.3 全局戰情主控模組（修復 A-1 下拉選單空白、雙向互動彈窗、防重疊地圖、競品與貿易壁壘）
const SITE_PASSWORD = "CSGT2027!";
const DATA_PATH = "data/db.json";
const AUTH_KEY = "p15_auth_expiry_v50";
const DRAFT_KEY = "p15_market_tracker_draft_v52";

let DB = {
  orderSummary: {}, crOrders: [], esOrders: [], egOrders: [],
  customers: [], trackers: [], quotas: [], competitors: [], tradePolicies: []
};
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
  if (inputVal === SITE_PASSWORD) {
    document.getElementById("loginErrorMsg").classList.add("hidden");
    if (document.getElementById("rememberMeCheckbox").checked) {
      localStorage.setItem(AUTH_KEY, (Date.now() + 7 * 24 * 60 * 60 * 1000).toString());
    }
    unlockApp();
  } else {
    document.getElementById("loginErrorMsg").classList.remove("hidden");
    document.getElementById("loginPasswordInput").value = "";
  }
}

function unlockApp() {
  document.getElementById("loginOverlay").classList.add("hidden");
  document.getElementById("appContainer").classList.remove("hidden");
  
  // 關鍵修復：確保 DOM 完全渲染後才呼叫 A-1 附價表初始化
  setTimeout(() => {
    if (typeof initPricingEngine === "function") {
      initPricingEngine();
    }
  }, 100);
  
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
  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (savedDraft) {
    try {
      const parsed = JSON.parse(savedDraft);
      if (parsed && (Array.isArray(parsed.crOrders) && parsed.crOrders.length > 0)) {
        DB = parsed;
        normalizeCustomerData();
        document.getElementById("publishBar")?.classList.remove("hidden");
        if (hintEl) hintEl.innerText = `資料來源：本機草稿（CR ${DB.crOrders.length} 筆、客戶 ${DB.customers.length} 家）`;
        refreshAllViews();
        return;
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch (e) {
      localStorage.removeItem(DRAFT_KEY);
    }
  }

  const candidatePaths = ["data/db.json", "db.json", "data.json"];
  for (const path of candidatePaths) {
    try {
      const res = await fetch(`./${path}?t=${Date.now()}`);
      if (res.ok) {
        const remoteData = await res.json();
        if (remoteData && (Array.isArray(remoteData.crOrders) || Array.isArray(remoteData.customers))) {
          DB = remoteData;
          normalizeCustomerData();
          if (hintEl) hintEl.innerText = `資料來源：${path}（更新：${DB.lastUpdated || "2026-12-01"}｜CR ${(DB.crOrders\vert{}\vert{}[]).length} 筆、客戶 ${(DB.customers||[]).length} 家）`;
          refreshAllViews();
          return;
        }
      }
    } catch (err) {
      console.warn(`讀取 ${path} 失敗`, err); } } if (hintEl) hintEl.innerText = "⚠️ 找不到有效的 data/db.json，請確認檔案已上傳！"; }  function markAsDraft() { localStorage.setItem(DRAFT_KEY, JSON.stringify(DB)); document.getElementById("publishBar")?.classList.remove("hidden"); refreshAllViews(); }  function discardDraft() { if (!confirm("確定要放棄本機草稿並還原為線上版嗎？")) return; localStorage.removeItem(DRAFT_KEY); document.getElementById("publishBar")?.classList.add("hidden"); loadDatabase(); }  function setRegionFilter(region) { currentRegion = region; document.querySelectorAll(".region-btn").forEach(btn => { btn.className = btn.dataset.region === region ? "region-btn px-3 py-1.5 rounded-lg text-xs font-medium tab-active" : "region-btn px-3 py-1.5 rounded-lg text-xs font-medium tab-inactive"; }); refreshAllViews(); }  function setProductTab(prod) { currentProductTab = prod; ["CR", "ES", "EG"].forEach(p => { const el = document.getElementById(`ptab-${p}`);
    if (el) {
      el.className = p === prod
        ? "prod-btn px-4 py-1.5 rounded-lg text-xs font-bold border prod-active"
        : "prod-btn px-4 py-1.5 rounded-lg text-xs font-bold border prod-inactive";
    }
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
  renderCompetitors();
  renderPolicies();
  updateMapMarkers();
}

function switchView(viewName) {
  ["calc", "calc-eu", "calc-batch", "customers", "orders", "market", "tracker", "map", "policy"].forEach(v => {
    const el = document.getElementById(`view-${v}`); if (el) el.classList.add("hidden"); const nav = document.getElementById(`nav-${v}`);
    if (nav) {
      nav.classList.remove("bg-blue-100", "text-blue-900");
      nav.classList.add("text-slate-600");
    }
  });
  const tEl = document.getElementById(`view-${viewName}`); if (tEl) tEl.classList.remove("hidden"); const activeNav = document.getElementById(`nav-${viewName}`);
  if (activeNav) {
    activeNav.classList.add("bg-blue-100", "text-blue-900");
    activeNav.classList.remove("text-slate-600");
  }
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
  const titleEl = document.getElementById("orderTableTitle");
  if (titleEl) titleEl.innerText = titleMap[currentProductTab];

  if (container && pInfo) {
    const diffColor = pInfo.q4_2026.diff >= 0 ? "text-emerald-700" : "text-amber-700";
    const diffSign = pInfo.q4_2026.diff > 0 ? "+" : "";
    container.innerHTML = `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-center"><span class="text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-0.5 rounded">2026 Q4 \${pInfo.name} 總結</span><span class="text-xs text-slate-400">更新：\${s.updatedAt}</span></div>
        <div class="mt-3 flex items-baseline gap-2"><span class="text-2xl font-extrabold text-slate-900">\${pInfo.q4_2026.confirmed.toLocaleString()}</span><span class="text-xs text-slate-500">MT / 規劃 \${pInfo.q4_2026.planned.toLocaleString()} MT</span></div>
        <div class="mt-2 text-xs font-semibold ${diffColor}">達成率 ${pInfo.q4_2026.rate}（差異 ${diffSign}${pInfo.q4_2026.diff.toLocaleString()} MT）</div>
      </div>
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-center"><span class="text-xs font-bold text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded">2027 Q1 \${pInfo.name} 進度</span><span class="text-xs text-slate-400">2-4月船期</span></div>
        <div class="mt-3 flex items-baseline gap-2"><span class="text-2xl font-extrabold text-slate-900">\${pInfo.q1_2027.confirmed.toLocaleString()}</span><span class="text-xs text-slate-500">MT / 規劃 \${pInfo.q1_2027.planned.toLocaleString()} MT</span></div>
        <div class="mt-2 text-xs text-slate-600">達成率 ${pInfo.q1_2027.rate}（待接空間 ${Math.abs(pInfo.q1_2027.diff).toLocaleString()} MT）</div>
      </div>
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <div class="flex justify-between items-center"><span class="text-xs font-bold text-teal-900 bg-teal-50 px-2.5 py-0.5 rounded">\${pInfo.name} 重點備註</span><span class="text-xs text-slate-400">市場動態</span></div>
        <p class="mt-3 text-xs text-slate-700 leading-relaxed font-medium">\${pInfo.note}</p>
      </div>
    `;
  }

  const thead = document.getElementById("orderTableHead");
  const tbody = document.getElementById("orderTableBody");
  const tfoot = document.getElementById("orderTableFoot");
  if (!thead || !tbody || !tfoot) return;

  const onlyActive = document.getElementById("onlyActiveOrders")?.checked || false;
  const fmt = (n) => (n && n > 0) ? n.toLocaleString() : "-";

  if (currentProductTab === "CR") {
    thead.innerHTML = `<tr class="bg-slate-100 text-slate-700 text-xs uppercase border-b border-slate-200"><th class="py-3 px-4">市場 / 國別</th><th class="py-3 px-4">客戶名稱</th><th class="py-3 px-3 text-right">2026 Q2</th><th class="py-3 px-3 text-right">2026 Q3</th><th class="py-3 px-3 text-right bg-blue-50/70">2026 Q4 合計</th><th class="py-3 px-3 text-right text-slate-500">11月</th><th class="py-3 px-3 text-right text-slate-500">12月</th><th class="py-3 px-3 text-right text-slate-500">1月</th><th class="py-3 px-4 text-right bg-emerald-50/70 font-bold text-emerald-950">2027 Q1 已確認</th></tr>`;
    const filtered = (DB.crOrders || []).filter(r => {
      const regionOk = currentRegion === "ALL" || r.region === currentRegion;
      const hasVol = (r.q2_2026 + r.q3_2026 + r.q4_2026 + r.q1_2027) > 0;
      return regionOk && (!onlyActive || hasVol) && matchKeywords(`\${r.region} ${r.subRegion}${r.customer} CR`);
    });
    let sQ2 = 0, sQ3 = 0, sQ4 = 0, sNov = 0, sDec = 0, sJan = 0, sQ1 = 0;
    tbody.innerHTML = filtered.map(r => {
      sQ2 += r.q2_2026; sQ3 += r.q3_2026; sQ4 += r.q4_2026; sNov += r.nov_2026; sDec += r.dec_2026; sJan += r.jan_2027; sQ1 += r.q1_2027;
      return `<tr class="hover:bg-slate-50"><td class="py-2.5 px-4"><span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">\${r.region}</span> <span class="text-xs text-slate-500 ml-1">\${r.subRegion}</span></td><td class="py-2.5 px-4 font-bold">\${r.customer}</td><td class="py-2.5 px-3 text-right">\${fmt(r.q2_2026)}</td><td class="py-2.5 px-3 text-right">\${fmt(r.q3_2026)}</td><td class="py-2.5 px-3 text-right font-bold text-blue-900 bg-blue-50/40">\${fmt(r.q4_2026)}</td><td class="py-2.5 px-3 text-right text-slate-500">\${fmt(r.nov_2026)}</td><td class="py-2.5 px-3 text-right text-slate-500">\${fmt(r.dec_2026)}</td><td class="py-2.5 px-3 text-right text-slate-500">\${fmt(r.jan_2027)}</td><td class="py-2.5 px-4 text-right font-extrabold text-emerald-800 bg-emerald-50/40">\${fmt(r.q1_2027)}</td></tr>`;
    }).join("");
    tfoot.innerHTML = `<tr><td colspan="2" class="py-3 px-4">合計（\${filtered.length} 家）</td><td class="py-3 px-3 text-right">\${sQ2.toLocaleString()}</td><td class="py-3 px-3 text-right">\${sQ3.toLocaleString()}</td><td class="py-3 px-3 text-right text-blue-950">\${sQ4.toLocaleString()}</td><td class="py-3 px-3 text-right">\${sNov.toLocaleString()}</td><td class="py-3 px-3 text-right">\${sDec.toLocaleString()}</td><td class="py-3 px-3 text-right">\${sJan.toLocaleString()}</td><td class="py-3 px-4 text