// js/app.js - V5.0 全局戰情版 (動態修正地圖重疊、新增競品與政策模組)
const SITE_PASSWORD = "CSGT2027!";
const DATA_PATH = "data/db.json";
const AUTH_KEY = "p15_auth_expiry_v50";
const DRAFT_KEY = "p15_market_tracker_draft_v50";

let DB = { orderSummary: {}, crOrders: [], esOrders: [], egOrders: [], customers: [], trackers: [], quotas: [], competitors: [], tradePolicies: [] };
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
  loadDatabase();
}

function logoutSystem() {
  localStorage.removeItem(AUTH_KEY);
  document.getElementById("appContainer").classList.add("hidden");
  document.getElementById("loginOverlay").classList.remove("hidden");
}

async function loadDatabase() {
  const hintEl = document.getElementById("dataTimestampHint");
  const candidatePaths = ["data/db.json", "db.json", "data.json"];
  for (const path of candidatePaths) {
    try {
      const res = await fetch(`./${path}?t=${Date.now()}`);
      if (res.ok) {
        const remoteData = await res.json();
        if (remoteData && (Array.isArray(remoteData.crOrders) || Array.isArray(remoteData.customers))) {
          DB = remoteData;
          if (hintEl) hintEl.innerText = `資料來源：${path}（更新：${DB.lastUpdated || "2026-12-01"}｜CR ${(DB.crOrders||[]).length} 筆、客戶 ${(DB.customers||[]).length} 家）`;
          refreshAllViews();
          return;
        }
      }
    } catch (err) {
      console.warn(`讀取 ${path} 失敗`, err);
    }
  }
  if (hintEl) hintEl.innerText = "⚠️ 找不到有效的 db.json，請確認檔案已上傳！";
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
  renderCompetitors();
  renderPolicies();
  updateMapMarkers();
}

function switchView(viewName) {
  ["calc", "calc-eu", "customers", "orders", "market", "tracker", "map", "policy"].forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if(el) el.classList.add("hidden");
    const nav = document.getElementById(`nav-${v}`);
    if(nav) {
       nav.classList.remove("bg-blue-100", "text-blue-900");
       nav.classList.add("text-slate-600");
    }
  });
  const tEl = document.getElementById(`view-${viewName}`);
  if(tEl) tEl.classList.remove("hidden");
  const activeNav = document.getElementById(`nav-${viewName}`);
  if(activeNav) {
      activeNav.classList.add("bg-blue-100", "text-blue-900");
      activeNav.classList.remove("text-slate-600");
  }
  if (viewName === "map") {
    initMap();
    setTimeout(() => mapInstance.invalidateSize(), 150);
  }
}

// B-2
function renderOrdersView() {
  // Simplified for architecture demo; normally injects the full table logic from V4.3
  const tbody = document.getElementById("orderTableBody");
  if(!tbody) return;
  const filtered = (currentProductTab === 'CR' ? DB.crOrders : (currentProductTab === 'ES' ? DB.esOrders : DB.egOrders)) || [];
  const fmt = n => (n && n>0) ? n.toLocaleString() : "-";
  
  tbody.innerHTML = filtered.filter(r => (currentRegion === "ALL" || r.region === currentRegion) && matchKeywords(`${r.customer}`)).map(r => {
      return `<tr class="hover:bg-slate-50"><td class="py-2.5 px-4"><span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">${r.region}</span></td><td class="py-2.5 px-4 font-bold">${r.customer}</td><td class="py-2.5 px-3 text-right">${fmt(r.q2_2026)}</td><td class="py-2.5 px-3 text-right">${fmt(r.q3_2026)}</td><td class="py-2.5 px-3 text-right font-bold text-blue-900 bg-blue-50/40">${fmt(r.q4_2026)}</td><td class="py-2.5 px-4 text-right font-extrabold text-emerald-800 bg-emerald-50/40">${fmt(r.q1_2027)}</td></tr>`;
  }).join("");
}

// B-1
function renderCustomers() {
  const grid = document.getElementById("customerGrid");
  if(!grid) return;
  const filtered = (DB.customers || []).filter(c => (currentRegion === "ALL" || c.region === currentRegion) && matchKeywords(`${c.name} ${c.latestSummary}`));
  document.getElementById("customerCount").innerText = `（共 ${filtered.length} 家客戶）`;
  
  grid.innerHTML = filtered.map(c => {
    const latest = (c.interactions && c.interactions.length) ? c.interactions[0] : null;
    const nbTag = (latest && latest.notebookUrl) ? `<span class="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">🎙️ 錄音檔</span>` : "";
    return `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 cursor-pointer flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-center gap-2">
            <span class="text-xs font-bold px-2 py-0.5 rounded bg-slate-100">${c.region} • ${c.country}</span>
            <span class="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700">${c.type}</span>
          </div>
          <h3 class="text-lg font-bold mt-2">${c.name}</h3>
          <div class="flex flex-wrap items-center gap-1.5 mt-1">${nbTag}<span class="text-xs text-slate-400">${latest ? latest.date : c.visitDate}</span></div>
          <p class="text-xs text-slate-600 mt-3 line-clamp-3">${latest ? latest.summary : c.latestSummary}</p>
        </div>
      </div>`;
  }).join("");
}

// B-3 競品
function renderCompetitors() {
  const tbody = document.getElementById("competitorTableBody");
  if(!tbody) return;
  const filtered = (DB.competitors || []).filter(t => (currentRegion === "ALL" || t.region === currentRegion) && matchKeywords(`${t.mill} ${t.country}`));
  tbody.innerHTML = filtered.map(t => `
    <tr class="hover:bg-slate-50">
      <td class="py-3 px-4 text-xs font-bold text-slate-600">${t.region}</td>
      <td class="py-3 px-4"><span class="px-2 py-0.5 bg-amber-100 text-amber-900 rounded font-semibold text-xs">${t.country}</span></td>
      <td class="py-3 px-3 font-bold text-sm">${t.mill}</td>
      <td class="py-3 px-3 text-xs font-bold">${t.product}</td>
      <td class="py-3 px-4 text-sm font-extrabold text-rose-700">${t.price}</td>
      <td class="py-3 px-4 text-xs text-slate-600">${t.note}</td>
    </tr>`).join("");
}

// B-4
function renderTrackers() {
  const tbody = document.getElementById("trackerTableBody");
  if(!tbody) return;
  const filtered = (DB.trackers || []).filter(t => (currentRegion === "ALL" || t.region === currentRegion) && matchKeywords(`${t.customer} ${t.title}`));
  tbody.innerHTML = filtered.map(t => `<tr class="hover:bg-slate-50"><td class="py-3 px-4"><div class="text-xs text-slate-400">${t.region}</div><div class="font-bold">${t.customer}</div></td><td class="py-3 px-4"><span class="text-xs px-2 py-1 rounded bg-slate-100">${t.category}</span></td><td class="py-3 px-4"><div class="font-semibold">${t.title}</div><div class="text-xs text-slate-600 mt-1">${t.detail}</div></td><td class="py-3 px-4 text-xs">${t.pic}</td><td class="py-3 px-4"><span class="text-xs font-bold px-2 py-1 bg-slate-200 rounded">${t.status}</span></td></tr>`).join("");
}

// C-1
function renderPolicies() {
  const container = document.getElementById("policyContainer");
  if(!container) return;
  const filtered = (DB.tradePolicies || []).filter(t => (currentRegion === "ALL" || t.market.includes(currentRegion)) && matchKeywords(`${t.issue} ${t.market}`));
  container.innerHTML = filtered.map(t => `
    <div class="bg-rose-50 p-4 rounded-xl border border-rose-100">
      <div class="text-xs font-bold text-rose-800 mb-1">${t.market}</div>
      <h3 class="font-bold text-slate-900 text-sm">${t.issue}</h3>
      <p class="text-xs text-slate-700 mt-2">${t.detail}</p>
    </div>`).join("");
    
  const qc = document.getElementById("quotaContainer");
  if(!qc) return;
  qc.innerHTML = (DB.quotas || []).map(q => `
    <div class="border rounded-xl overflow-hidden mb-4"><div class="bg-slate-100 px-4 py-3 flex justify-between items-center"><h3 class="font-bold text-sm">${q.market}</h3></div><div class="p-4"><p class="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg mb-3">${q.note}</p>
    <table class="w-full text-left text-xs border-collapse"><thead><tr class="border-b text-slate-500"><th class="py-2 px-3">項目</th><th class="py-2 px-3">核配量</th><th class="py-2 px-3">使用狀態</th><th class="py-2 px-3">剩餘</th></tr></thead><tbody class="divide-y">${q.rows.map(r => `<tr><td class="py-2 px-3">${r.name}</td><td class="py-2 px-3">${r.quota}</td><td class="py-2 px-3">${r.used}</td><td class="py-2 px-3 font-semibold">${r.remain}</td></tr>`).join("")}</tbody></table></div></div>
  `).join("");
}

// B-5 Map Fix (Jitter coordinates for same city)
function initMap() {
  if (mapInstance) return;
  mapInstance = L.map("map").setView([25, 10], 2);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap" }).addTo(mapInstance);
  markersLayer = L.layerGroup().addTo(mapInstance);
  updateMapMarkers();
}

function updateMapMarkers() {
  if (!markersLayer) return;
  markersLayer.clearLayers();
  
  const coordCache = {};
  const filtered = (DB.customers || []).filter(c => (currentRegion === "ALL" || c.region === currentRegion) && matchKeywords(`${c.name}`));
  
  filtered.forEach(c => {
    if (!c.lat || !c.lng) return;
    let lat = parseFloat(c.lat);
    let lng = parseFloat(c.lng);
    
    // Fix Overlap: If someone is already at this exact lat/lng, jitter it by ~1-3 km
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    if (coordCache[key]) {
      // offset by approx 0.015 ~ 0.04 degrees
      lat += (Math.random() - 0.5) * 0.08;
      lng += (Math.random() - 0.5) * 0.08;
    } else {
      coordCache[key] = true;
    }
    
    const isTrader = c.type === "貿易商";
    const marker = L.circleMarker([lat, lng], { radius: 8, fillColor: isTrader ? "#d97706" : "#1d4ed8", color: "#ffffff", weight: 2, opacity: 1, fillOpacity: 0.9 });
    marker.bindPopup(`<div style="font-size:12px; min-width:190px;"><div style="font-weight:bold; color:#1e3a8a;">${c.name}</div><div style="color:#64748b; margin-bottom:4px;">${c.region} • ${c.country}</div><div>${c.latestSummary}</div></div>`);
    marker.addTo(markersLayer);
  });
}

function focusMapRegion(area) {
  if (!mapInstance) initMap();
  if (area === "NA") mapInstance.setView([38, -98], 4);
  else if (area === "EU") mapInstance.setView([50, 10], 4);
}

checkAuth();
