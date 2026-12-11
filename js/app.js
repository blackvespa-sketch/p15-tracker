// js/app.js - V6.16 全模組拖曳上傳整併 + B-5 彩色穩定底圖備援 + 逾 2 天未更新提醒 + 三道資料保護鎖

window.CURRENT_REGION = "ALL";
window.CURRENT_PRODUCT = "CR";
window.DB = {
  lastUpdated: "",
  orderSummary: {},
  crOrders: [],
  esOrders: [],
  egOrders: [],
  customers: [],
  trackers: [],
  quotas: [],
  competitors: [],
  tradePolicies: []
};

let leafletMap = null;
let mapMarkersLayer = null;

// B-5 地圖底圖來源（第一順位為彩色免 Key 之 Esri World Street Map，失敗自動切換 CartoDB Voyager / OSM）
const B5_TILE_PROVIDERS = [
  {
    name: "Esri World Street Map",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    options: { attribution: "Tiles &copy; Esri", maxZoom: 19 }
  },
  {
    name: "CartoDB Voyager",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    options: { attribution: "&copy; OpenStreetMap &copy; CARTO", subdomains: "abcd", maxZoom: 19 }
  },
  {
    name: "OSM Fallback",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: { attribution: "&copy; OpenStreetMap contributors", maxZoom: 19 }
  }
];

function applyB5TileLayer(map, providerIndex = 0) {
  if (!map || providerIndex >= B5_TILE_PROVIDERS.length || typeof L === "undefined") return null;
  if (map._b5TileLayer) {
    map.removeLayer(map._b5TileLayer);
  }
  const provider = B5_TILE_PROVIDERS[providerIndex];
  let tileErrorCount = 0;
  let hasSwitched = false;

  const layer = L.tileLayer(provider.url, provider.options);
  layer.on("tileerror", () => {
    tileErrorCount += 1;
    if (!hasSwitched && tileErrorCount >= 3 && providerIndex + 1 < B5_TILE_PROVIDERS.length) {
      hasSwitched = true;
      console.warn(`[B-5 Map] ${provider.name} 載入異常，自動切換至 ${B5_TILE_PROVIDERS[providerIndex + 1].name}`);
      applyB5TileLayer(map, providerIndex + 1);
    }
  });

  layer.addTo(map);
  map._b5TileLayer = layer;
  return layer;
}

function dismissStaleBanner() {
  sessionStorage.setItem("p15_stale_banner_dismissed", "1");
  document.getElementById("staleDataBanner")?.classList.add("hidden");
}

function checkStaleDataReminder() {
  const banner = document.getElementById("staleDataBanner");
  const textEl = document.getElementById("staleDataText");
  if (!banner || !textEl) return;

  if (sessionStorage.getItem("p15_stale_banner_dismissed") === "1") {
    banner.classList.add("hidden");
    return;
  }

  const localMeta = JSON.parse(localStorage.getItem("p15_market_meta") || "null");
  const latestDateStr = localMeta?.date || window.DB?.marketUpdatedAt || window.DB?.lastUpdated || "";
  if (!latestDateStr) return;

  const parsed = Date.parse(`${latestDateStr}T00:00:00`);
  if (Number.isNaN(parsed)) return;

  const diffDays = (Date.now() - parsed) / (1000 * 60 * 60 * 24);
  if (diffDays > 2) {
    textEl.innerHTML = `⚠️ <b>行情資料已超過 2 天未更新：</b>目前最新基準日為 <b>${latestDateStr}</b>（距今約 ${diffDays.toFixed(1)} 天），建議盡快拖曳上傳最新 Fastmarkets PDF 或匯入 JSON 情報。`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

// ==================== 1. 登入與資料庫載入 ====================
function handleLogin(e) {
  if (e && e.preventDefault) e.preventDefault();
  const errEl = document.getElementById("loginErrorMsg");
  if (errEl) errEl.classList.add("hidden");
  document.getElementById("loginOverlay")?.classList.add("hidden");
  document.getElementById("appContainer")?.classList.remove("hidden");

  if (document.getElementById("rememberMeCheckbox")?.checked) {
    localStorage.setItem("p15_auth_ts", Date.now().toString());
  }

  loadDatabaseAndRender();
}

function logoutSystem() {
  localStorage.removeItem("p15_auth_ts");
  document.getElementById("loginOverlay")?.classList.remove("hidden");
  document.getElementById("appContainer")?.classList.add("hidden");
}

async function loadDatabaseAndRender() {
  let baseDb = null;

  try {
    const res = await fetch(`./data/db.json?t=${Date.now()}`);
    if (res.ok) {
      baseDb = await res.json();
    }
  } catch (err) {
    console.warn("讀取 data/db.json 失敗，改用內嵌基準資料庫:", err);
  }

  if (!baseDb && window.__EMBEDDED_DB__) {
    baseDb = JSON.parse(JSON.stringify(window.__EMBEDDED_DB__));
  } else if (baseDb && window.__EMBEDDED_DB__) {
    const emb = JSON.parse(JSON.stringify(window.__EMBEDDED_DB__));
    if (typeof deepMergeDatabases === "function") {
      baseDb = deepMergeDatabases(baseDb, emb);
    }
    if (!Array.isArray(baseDb.c54Cases) || baseDb.c54Cases.length === 0) baseDb.c54Cases = emb.c54Cases || [];
    if (!Array.isArray(baseDb.tariffMatrix) || baseDb.tariffMatrix.length === 0) baseDb.tariffMatrix = emb.tariffMatrix || [];
    if (emb.c54WeeklyDate && (!baseDb.c54WeeklyDate || emb.c54WeeklyDate > baseDb.c54WeeklyDate)) {
      baseDb.c54WeeklyDate = emb.c54WeeklyDate;
    }
  }

  const defaultShell = {
    lastUpdated: "",
    orderSummary: {},
    crOrders: [],
    esOrders: [],
    egOrders: [],
    customers: [],
    trackers: [],
    quotas: [],
    competitors: [],
    tradePolicies: [],
    priceHistory: [],
    marketSummaries: []
  };

  let mergedDb = Object.assign({}, defaultShell, baseDb || {});

  const draftRaw = localStorage.getItem("p15_db_draft");
  if (draftRaw) {
    try {
      const draftObj = JSON.parse(draftRaw);
      mergedDb = typeof deepMergeDatabases === "function"
        ? deepMergeDatabases(mergedDb, draftObj)
        : Object.assign({}, mergedDb, draftObj);
      document.getElementById("publishBar")?.classList.remove("hidden");
    } catch (e) {}
  }

  window.DB = mergedDb;
  renderAllViews();
}

function renderAllViews() {
  checkStaleDataReminder();
  renderCustomers();
  renderOrdersView();
  renderTrackers();
  renderQuotas();
  if (typeof renderMarketPrices === "function") renderMarketPrices();
  if (typeof renderTradeBarriers === "function") renderTradeBarriers();
  if (leafletMap) renderMapMarkers();
}

// ==================== 2. 導覽與全域篩選 ====================
function switchView(viewId) {
  document.querySelectorAll('section[id^="view-"]').forEach(el => el.classList.add("hidden"));
  const target = document.getElementById("view-" + viewId);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.classList.remove("bg-blue-100", "text-blue-900");
    btn.classList.add("text-slate-600");
  });
  const activeBtn = document.getElementById("nav-" + viewId);
  if (activeBtn) {
    activeBtn.classList.remove("text-slate-600");
    activeBtn.classList.add("bg-blue-100", "text-blue-900");
  }

  if (viewId === "calc-ddp" && typeof calcEUDDP === "function") {
    calcEUDDP();
    calcEUReverse();
  }
  if (viewId === "customers") renderCustomers();
  if (viewId === "orders") renderOrdersView();
  if (viewId === "market" && typeof renderMarketPrices === "function") renderMarketPrices();
  if (viewId === "tracker") renderTrackers();
  if (viewId === "map") {
    setTimeout(() => {
      initMap();
      if (leafletMap) leafletMap.invalidateSize();
    }, 100);
  }
  if (viewId === "policy") {
    if (typeof renderTradeBarriers === "function") renderTradeBarriers();
    renderQuotas();
  }
}

function setRegionFilter(region) {
  window.CURRENT_REGION = region;
  document.querySelectorAll(".region-btn").forEach(btn => {
    if (btn.dataset.region === region) {
      btn.classList.remove("tab-inactive");
      btn.classList.add("tab-active");
    } else {
      btn.classList.remove("tab-active");
      btn.classList.add("tab-inactive");
    }
  });
  renderAllViews();
}

function clearSearch() {
  const el = document.getElementById("globalSearch");
  if (el) el.value = "";
  renderAllViews();
}

function matchesGlobalFilter(obj, regionField) {
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").trim().toLowerCase();
  if (region !== "ALL" && regionField) {
    const rVal = String(regionField);
    const matchDirect = rVal.includes(region);
    const matchNA = region === "北美" && (rVal.includes("美") || rVal.includes("加") || rVal.includes("NA"));
    const matchEU = region === "歐洲" && (rVal.includes("歐") || rVal.includes("德") || rVal.includes("義") || rVal.includes("EU"));
    const matchUK = region === "英國" && (rVal.includes("英") || rVal.includes("UK"));
    const matchKR = region === "韓國" && (rVal.includes("韓") || rVal.includes("KR"));
    const matchLatam = region === "中南美" && (rVal.includes("墨") || rVal.includes("巴") || rVal.includes("印") || rVal.includes("中南美"));
    if (!matchDirect && !matchNA && !matchEU && !matchUK && !matchKR && !matchLatam) {
      return false;
    }
  }
  if (search && !JSON.stringify(obj).toLowerCase().includes(search)) {
    return false;
  }
  return true;
}

// ==================== 3. B-1 客戶概況與雙向互動紀錄 ====================
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toggleDeepAnalysis(panelId, btnId) {
  const panel = document.getElementById(panelId);
  const btn = document.getElementById(btnId);
  if (!panel) return;
  const isHidden = panel.classList.contains("hidden");
  if (isHidden) {
    panel.classList.remove("hidden");
    if (btn) btn.innerHTML = "🔼 收合深入分析";
  } else {
    panel.classList.add("hidden");
    if (btn) btn.innerHTML = "🔍 展開深入分析";
  }
}

function renderDeepAnalysisBlock(deep, index) {
  if (!deep) return "";
  const panelId = `deep-panel-${index}`;
  const btnId = `deep-btn-${index}`;

  let innerHtml = "";
  if (typeof deep === "string") {
    innerHtml = `<p class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(deep)}</p>`;
  } else if (typeof deep === "object") {
    const sections = [
      { key: "customerAndChannel", title: "1. 客戶定位、通路結構與談判現況", bg: "bg-white border-slate-200", titleColor: "text-slate-900" },
      { key: "pricingAndLeadTime", title: "2. 價格走勢、交期節點與排程態度", bg: "bg-blue-50/70 border-blue-200", titleColor: "text-blue-950" },
      { key: "barriersAndEPD", title: "3. 碳排 / EPD 實務與貿易壁壘觀察", bg: "bg-amber-50/70 border-amber-200", titleColor: "text-amber-950" },
      { key: "actionAndStrategy", title: "4. 實務應對建議（「去哪裡賣」與談判切入點）", bg: "bg-emerald-50/70 border-emerald-200", titleColor: "text-emerald-950" }
    ];

    const blocks = sections
      .filter(s => deep[s.key])
      .map(s => `
        <div class="p-3 rounded-lg border ${s.bg} space-y-1">
          <div class="text-[11px] font-extrabold ${s.titleColor}">${s.title}</div>
          <p class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(deep[s.key])}</p>
        </div>
      `);

    const knownKeys = new Set(sections.map(s => s.key));
    Object.entries(deep).forEach(([k, v]) => {
      if (!knownKeys.has(k) && v) {
        blocks.push(`
          <div class="p-3 rounded-lg border bg-white border-slate-200 space-y-1">
            <div class="text-[11px] font-extrabold text-slate-800">${escapeHtml(k)}</div>
            <p class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(String(v))}</p>
          </div>
        `);
      }
    });

    innerHtml = `<div class="space-y-2 pt-2">${blocks.join("")}</div>`;
  }

  return `
    <div class="pt-1.5">
      <button type="button" id="${btnId}" onclick="toggleDeepAnalysis('${panelId}', '${btnId}')"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 transition">
        🔍 展開深入分析
      </button>
      <div id="${panelId}" class="hidden mt-2 p-3 rounded-xl bg-indigo-50/40 border border-indigo-200">
        <div class="text-[11px] font-bold text-indigo-900 mb-1">📊 深度戰情與銷售策略拆解</div>
        ${innerHtml}
      </div>
    </div>
  `;
}

window.B1_STATE = {
  countryFilter: "ALL",
  viewMode: "COMPANY" // "COMPANY" or "CARDS"
};

const B1_ROLE_META = {
  EXEC: { label: "👑 決策拍板", rank: 1, cls: "bg-amber-100 text-amber-950 border-amber-300" },
  PROC: { label: "💰 採購議價", rank: 2, cls: "bg-emerald-100 text-emerald-950 border-emerald-300" },
  TECH: { label: "🔬 技術品保", rank: 3, cls: "bg-indigo-100 text-indigo-950 border-indigo-300" },
  LOGI: { label: "🚢 物流報關", rank: 4, cls: "bg-sky-100 text-sky-950 border-sky-300" }
};

function inferContactRole(titleStr) {
  const t = String(titleStr || "").toLowerCase();
  if (/ceo|president|vp|vice president|director|general manager|gm|會長|社長|總經理|副總|協理|執行長|owner|founder/.test(t)) return "EXEC";
  if (/quality|qa|qc|metallurg|tech|engineer|r&d|品保|技術|研發|課長|品質/.test(t)) return "TECH";
  if (/logistic|trade|import|export|customs|liaison|shipping|物流|船務|報關|關務/.test(t)) return "LOGI";
  return "PROC";
}

function getSortedContacts(c) {
  const list = Array.isArray(c?.contacts) ? c.contacts : [];
  return list.slice().sort((a, b) => {
    const ra = B1_ROLE_META[a.role || inferContactRole(a.title)]?.rank || 9;
    const rb = B1_ROLE_META[b.role || inferContactRole(b.title)]?.rank || 9;
    return ra - rb;
  });
}

function setB1ViewMode(mode) {
  window.B1_STATE.viewMode = mode;
  const bComp = document.getElementById("b1-vmode-COMPANY");
  const bCards = document.getElementById("b1-vmode-CARDS");
  if (bComp && bCards) {
    bComp.className = "px-3 py-1.5 " + (mode === "COMPANY" ? "font-bold bg-blue-900 text-white" : "font-semibold bg-white text-slate-700 hover:bg-slate-100");
    bCards.className = "px-3 py-1.5 " + (mode === "CARDS" ? "font-bold bg-indigo-800 text-white" : "font-semibold bg-white text-slate-700 hover:bg-slate-100");
  }
  renderCustomers();
}

function normalizeB1CountryLabel(rawCountry) {
  const s = String(rawCountry || "").trim();
  if (!s) return "其他地區";
  if (s.includes("美") && !s.includes("加") && !s.includes("墨") && !s.includes("北美")) return "🇺🇸 美國";
  if (s.includes("加") && !s.includes("美")) return "🇨🇦 加拿大";
  if (s.includes("英") && !s.includes("歐") && !s.includes("巴")) return "🇬🇧 英國";
  if (s.includes("德") && !s.includes("西") && !s.includes("瑞")) return "🇩🇪 德國";
  if (s.includes("比")) return "🇧🇪 比利時";
  if (s.includes("義")) return "🇮🇹 義大利";
  if (s.includes("巴")) return "🇧🇷 巴西";
  if (s.includes("韓")) return "🇰🇷 韓國";
  if (s.includes("中東") || s.includes("沙烏地")) return "🇸🇦 中東";
  if (s.includes("北美") || s.includes("美國 / 加拿大") || s.includes("美國 / 墨")) return "🌎 美加跨區";
  if (s.includes("歐洲") || s.includes("德國 /")) return "🇪🇺 歐陸跨區";
  return s;
}

function setB1CountryFilter(val) {
  window.B1_STATE.countryFilter = val;
  renderCustomers();
}

function resetB1Filters() {
  window.B1_STATE.countryFilter = "ALL";
  const sInput = document.getElementById("b1CustomerSearchInput");
  if (sInput) sInput.value = "";
  const rSel = document.getElementById("b1RoleFilter");
  if (rSel) rSel.value = "ALL";
  const mSel = document.getElementById("interactionModeFilter");
  if (mSel) mSel.value = "ALL";
  const sortSel = document.getElementById("b1SortSelect");
  if (sortSel) sortSel.value = "DATE_DESC";
  renderCustomers();
}

function copySingleEmail(email, evt) {
  if (evt && evt.stopPropagation) evt.stopPropagation();
  if (!email) return;
  navigator.clipboard.writeText(email).then(() => {
    alert(`✅ 已複製 Email：${email}`);
  }).catch(() => prompt("請複製 Email：", email));
}

function copyCompanyEmails(custIdx) {
  const c = (window.DB?.customers || [])[custIdx];
  if (!c) return;
  const emails = getSortedContacts(c).map(x => x.email).filter(Boolean);
  if (emails.length === 0) {
    alert("⚠️ 此公司目前建檔的聯絡人尚未填寫 Email 地址。");
    return;
  }
  const joined = emails.join("; ");
  navigator.clipboard.writeText(joined).then(() => {
    alert(`✅ 已複製 ${c.name} 共 ${emails.length} 位聯絡人 Email：\n${joined}`);
  }).catch(() => prompt("請複製 Email 清單：", joined));
}

function deleteCompanyContact(custIdx, contactIdx) {
  const c = (window.DB?.customers || [])[custIdx];
  if (!c || !Array.isArray(c.contacts)) return;
  const target = c.contacts[contactIdx];
  if (!target) return;
  if (!confirm(`確定要刪除「${c.name}」的聯絡人「${target.name}」嗎？`)) return;
  c.contacts.splice(contactIdx, 1);
  saveDraftToLocal();
  renderCustomers();
  openCustomerModal(custIdx);
}

function exportContactsCsv() {
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
  const rows = [];
  customers.forEach(c => {
    getSortedContacts(c).forEach(ct => {
      const rLabel = B1_ROLE_META[ct.role || inferContactRole(ct.title)]?.label || "";
      rows.push([
        `"${(c.region || "").replace(/"/g, '""')}"`,
        `"${(c.country || "").replace(/"/g, '""')}"`,
        `"${(c.name || "").replace(/"/g, '""')}"`,
        `"${(ct.name || "").replace(/"/g, '""')}"`,
        `"${(ct.title || "").replace(/"/g, '""')}"`,
        `"${rLabel}"`,
        `"${(ct.email || "").replace(/"/g, '""')}"`,
        `"${(ct.phone || "").replace(/"/g, '""')}"`,
        `"${(ct.note || "").replace(/"/g, '""')}"`
      ].join(","));
    });
  });
  if (rows.length === 0) {
    alert("目前尚無聯絡人名片可匯出。");
    return;
  }
  const header = ["區域", "國家", "公司名稱", "聯絡人姓名", "職稱", "決策角色", "Email", "電話/手機", "見面備註"];
  const csv = "\uFEFF" + [header.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `P15_Customer_Contacts_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderCustomers() {
  const grid = document.getElementById("customerGrid");
  const countEl = document.getElementById("customerCount");
  if (!grid) return;

  const modeFilter = document.getElementById("interactionModeFilter")?.value || "ALL";
  const roleFilter = document.getElementById("b1RoleFilter")?.value || "ALL";
  const localSearch = (document.getElementById("b1CustomerSearchInput")?.value || "").trim().toLowerCase();
  const sortMode = document.getElementById("b1SortSelect")?.value || "DATE_DESC";
  const viewMode = window.B1_STATE.viewMode || "COMPANY";
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];

  const regionCustomers = customers.filter(c => {
    const region = window.CURRENT_REGION || "ALL";
    if (region === "ALL") return true;
    const rVal = `${c.region || ""} ${c.country || ""}`;
    if (rVal.includes(region)) return true;
    if (region === "北美" && (rVal.includes("美") || rVal.includes("加") || rVal.includes("NA"))) return true;
    if (region === "歐洲" && (rVal.includes("歐") || rVal.includes("德") || rVal.includes("義") || rVal.includes("比") || rVal.includes("EU"))) return true;
    if (region === "英國" && (rVal.includes("英") || rVal.includes("UK"))) return true;
    if (region === "韓國" && (rVal.includes("韓") || rVal.includes("KR"))) return true;
    if (region === "中南美" && (rVal.includes("墨") || rVal.includes("巴") || rVal.includes("印") || rVal.includes("中南美"))) return true;
    return false;
  });

  const countryCounts = new Map();
  regionCustomers.forEach(c => {
    const cLabel = normalizeB1CountryLabel(c.country);
    countryCounts.set(cLabel, (countryCounts.get(cLabel) || 0) + 1);
  });

  const curCountry = window.B1_STATE.countryFilter || "ALL";
  if (curCountry !== "ALL" && !countryCounts.has(curCountry)) {
    window.B1_STATE.countryFilter = "ALL";
  }
  const activeCountry = window.B1_STATE.countryFilter || "ALL";

  const pillsEl = document.getElementById("b1CountryPills");
  if (pillsEl) {
    const sortedCountries = Array.from(countryCounts.entries()).sort((a, b) => b[1] - a[1]);
    pillsEl.innerHTML = [
      `<button type="button" onclick="setB1CountryFilter('ALL')" class="px-3 py-1 rounded-lg text-xs font-bold transition ${activeCountry === "ALL" ? "bg-blue-900 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">🌐 全部國別 (${regionCustomers.length})</button>`,
      ...sortedCountries.map(([cLabel, cnt]) =>
        `<button type="button" onclick="setB1CountryFilter('${escapeHtml(cLabel)}')" class="px-3 py-1 rounded-lg text-xs font-bold transition ${activeCountry === cLabel ? "bg-blue-900 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">${escapeHtml(cLabel)} (${cnt})</button>`
      )
    ].join("");
  }

  const countrySel = document.getElementById("b1CountrySelect");
  if (countrySel) {
    const sortedCountries = Array.from(countryCounts.entries()).sort((a, b) => b[1] - a[1]);
    countrySel.innerHTML = `<option value="ALL">🌐 全部國別 (${regionCustomers.length} 家)</option>` +
      sortedCountries.map(([cLabel, cnt]) =>
        `<option value="${escapeHtml(cLabel)}" ${activeCountry === cLabel ? "selected" : ""}>${escapeHtml(cLabel)} (${cnt} 家)</option>`
      ).join("");
  }

  let filtered = regionCustomers.filter(c => {
    if (!matchesGlobalFilter(c, `${c.region || ""} ${c.country || ""}`)) return false;
    if (activeCountry !== "ALL" && normalizeB1CountryLabel(c.country) !== activeCountry) return false;
    if (modeFilter !== "ALL") {
      const logs = JSON.stringify(c.interactions || []);
      if (!logs.includes(modeFilter)) return false;
    }
    if (roleFilter !== "ALL") {
      const cts = getSortedContacts(c);
      if (!cts.some(ct => (ct.role || inferContactRole(ct.title)) === roleFilter)) return false;
    }
    if (localSearch) {
      const tokens = localSearch.split(/\s+/).filter(Boolean);
      const searchBlob = `${c.name || ""} ${c.country || ""} ${c.address || ""} ${c.annualDemand || ""} ${c.latestSummary || ""} ${JSON.stringify(c.contacts || [])} ${JSON.stringify(c.interactions || [])}`.toLowerCase();
      if (!tokens.every(t => searchBlob.includes(t))) return false;
    }
    return true;
  });

  if (sortMode === "NAME_ASC") {
    filtered = filtered.slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" }));
  } else if (sortMode === "CONTACTS_DESC") {
    filtered = filtered.slice().sort((a, b) => getSortedContacts(b).length - getSortedContacts(a).length);
  } else {
    filtered = filtered.slice().sort((a, b) => (b.visitDate || "").localeCompare(a.visitDate || ""));
  }

  const totalContactsCount = customers.reduce((sum, c) => sum + getSortedContacts(c).length, 0);

  // 模式 B：📇 全部名片牆檢視
  if (viewMode === "CARDS") {
    const cardEntries = [];
    filtered.forEach(c => {
      const realIndex = customers.indexOf(c);
      getSortedContacts(c).forEach((ct, ctIdx) => {
        const rCode = ct.role || inferContactRole(ct.title);
        if (roleFilter !== "ALL" && rCode !== roleFilter) return;
        if (localSearch) {
          const tokens = localSearch.split(/\s+/).filter(Boolean);
          const blob = `${c.name || ""} ${c.country || ""} ${ct.name || ""} ${ct.title || ""} ${ct.email || ""} ${ct.phone || ""} ${ct.note || ""}`.toLowerCase();
          if (!tokens.every(t => blob.includes(t))) return;
        }
        cardEntries.push({ c, realIndex, ct, ctIdx, rCode });
      });
    });

    if (countEl) countEl.innerText = `（名片牆共顯示 ${cardEntries.length} / ${totalContactsCount} 張名片）`;

    if (cardEntries.length === 0) {
      grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">目前篩選條件下無符合的名片聯絡人，請點擊「📇 AI 批量掃描 / 新增名片」建立或放寬搜尋條件。</div>`;
      return;
    }

    grid.innerHTML = cardEntries.map(({ c, realIndex, ct, rCode }) => {
      const rMeta = B1_ROLE_META[rCode] || B1_ROLE_META.PROC;
      return `
        <div class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-indigo-400 transition flex flex-col justify-between space-y-3 text-xs">
          <div class="space-y-2">
            <div class="flex justify-between items-center gap-2">
              <button type="button" onclick="openCustomerModal(${realIndex})" class="text-left font-extrabold text-blue-900 hover:underline truncate">🏢 ${escapeHtml(c.name || "")}</button>
              <span class="px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${rMeta.cls}">${rMeta.label}</span>
            </div>
            <div>
              <div class="text-base font-black text-slate-900">${escapeHtml(ct.name || "未具名")}</div>
              <div class="text-xs font-semibold text-slate-600 mt-0.5">${escapeHtml(ct.title || "窗口")}</div>
            </div>
            <div class="space-y-1 pt-1 text-[11px] text-slate-600">
              ${ct.email ? `<div class="flex items-center justify-between gap-1 bg-slate-50 px-2 py-1 rounded border border-slate-200"><span class="font-mono truncate">✉️ ${escapeHtml(ct.email)}</span><button type="button" onclick="copySingleEmail('${escapeHtml(ct.email)}', event)" class="text-blue-800 font-bold hover:underline shrink-0">複製</button></div>` : ""}
              ${ct.phone ? `<div>📞 ${escapeHtml(ct.phone)}</div>` : ""}
              ${ct.note ? `<div class="text-slate-500">📝 ${escapeHtml(ct.note)}</div>` : ""}
            </div>
          </div>
          <div class="pt-2 border-t border-slate-100 flex justify-between items-center text-[11px] text-slate-400">
            <span>${escapeHtml(c.region || "")} • ${escapeHtml(c.country || "")}</span>
            <button type="button" onclick="openCustomerModal(${realIndex})" class="text-indigo-800 font-bold hover:underline">檢視公司檔案 &rarr;</button>
          </div>
        </div>
      `;
    }).join("");
    return;
  }

  // 模式 A：🏢 依公司檢視（含公司內部聯絡人預覽膠囊）
  if (countEl) countEl.innerText = `（共顯示 ${filtered.length} / ${customers.length} 家客戶｜累計 ${totalContactsCount} 張名片）`;

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">目前篩選條件下無符合的客戶資料，請放寬國別或關鍵字條件。</div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const logs = Array.isArray(c.interactions) ? c.interactions : [];
    const latest = logs.length > 0 ? logs[0] : null;
    const hasDeep = logs.some(l => l && l.deepAnalysis);
    const contacts = getSortedContacts(c);
    const realIndex = customers.indexOf(c);
    const typeBadge = c.type ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${escapeHtml(c.type)}</span>` : "";
    const deepBadge = hasDeep ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">🔍 深入分析</span>` : "";
    const contactCountBadge = contacts.length > 0
      ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 font-bold">📇 ${contacts.length} 位聯絡人</span>`
      : "";

    const contactsPreviewHtml = contacts.length > 0
      ? `<div class="flex flex-wrap gap-1 pt-2">
          ${contacts.slice(0, 3).map(ct => {
            const isMatch = localSearch && `${ct.name} ${ct.title} ${ct.email}`.toLowerCase().includes(localSearch);
            return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] border ${isMatch ? "bg-amber-100 border-amber-400 text-amber-950 font-bold" : "bg-slate-50 border-slate-200 text-slate-700"}">
              <span>👤 ${escapeHtml(ct.name)}</span>
              ${ct.title ? `<span class="text-[10px] text-slate-400">(${escapeHtml(ct.title.split("(")[0].trim())})</span>` : ""}
            </span>`;
          }).join("")}
          ${contacts.length > 3 ? `<span class="text-[10px] text-slate-400 self-center">+${contacts.length - 3}</span>` : ""}
        </div>`
      : "";

    return `
      <div onclick="openCustomerModal(${realIndex})" class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 hover:shadow-md cursor-pointer transition flex flex-col justify-between space-y-3">
        <div>
          <div class="flex justify-between items-center gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">${escapeHtml(c.region || "")} • ${escapeHtml(c.country || "")}</span>
              ${typeBadge}
              ${contactCountBadge}
              ${deepBadge}
            </div>
            <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(c.visitDate || "")}</span>
          </div>
          <h3 class="text-base font-bold text-slate-900 mt-2">${escapeHtml(c.name || "未命名客戶")}</h3>
          <p class="text-[11px] font-semibold text-teal-800 mt-1">${escapeHtml(c.annualDemand || "")}</p>
          <p class="text-xs text-slate-600 mt-1.5 line-clamp-3 leading-relaxed">${escapeHtml(c.latestSummary || "點擊檢視精簡摘要與深入分析")}</p>
          ${contactsPreviewHtml}
        </div>
        <div class="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600">
          ${latest
            ? `<div class="font-semibold text-blue-900">${escapeHtml(latest.date || "")} ${escapeHtml(latest.mode || "")}（${escapeHtml(latest.location || "")}）</div><div class="truncate text-slate-500 mt-0.5">${escapeHtml(latest.summary || "")}</div>`
            : `<span class="text-slate-400">重點追蹤客戶（尚無近期訪談紀錄）</span>`
          }
        </div>
      </div>
    `;
  }).join("");
}

function openCustomerModal(idx) {
  const c = (window.DB?.customers || [])[idx];
  if (!c) return;
  document.getElementById("modalBadge").innerText = `${c.region || ""} • ${c.country || ""} ${c.type ? "｜" + c.type : ""}`;
  document.getElementById("modalTitle").innerText = c.name || "";
  document.getElementById("modalSub").innerText = `${c.address || ""} ${c.visitDate ? "｜最近更新：" + c.visitDate : ""}`;

  const contacts = getSortedContacts(c);
  const contactsHtml = `
    <div class="p-4 rounded-xl bg-amber-50/50 border border-amber-200 space-y-2.5">
      <div class="flex flex-wrap justify-between items-center gap-2">
        <div class="text-xs font-extrabold text-amber-950">📇 公司聯絡人名冊與數位名片（共 ${contacts.length} 位）</div>
        <div class="flex items-center gap-1.5">
          ${contacts.some(x => x.email) ? `<button type="button" onclick="copyCompanyEmails(${idx})" class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-[11px] font-bold">📋 複製全部 Email</button>` : ""}
          <button type="button" onclick="closeModal('customerModal'); openBusinessCardModal('${escapeHtml(c.id || "")}');" class="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-[11px] font-bold">➕ 掃描 / 新增此公司名片</button>
        </div>
      </div>
      ${contacts.length > 0 ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${contacts.map(ct => {
            const rawIdx = (c.contacts || []).indexOf(ct);
            const rCode = ct.role || inferContactRole(ct.title);
            const rMeta = B1_ROLE_META[rCode] || B1_ROLE_META.PROC;
            return `
              <div class="p-3 rounded-lg bg-white border border-slate-200 space-y-1 text-xs">
                <div class="flex justify-between items-start gap-1">
                  <div>
                    <span class="font-black text-slate-900 text-sm">${escapeHtml(ct.name || "-")}</span>
                    <span class="ml-1.5 px-1.5 py-0.2 rounded border text-[10px] font-bold ${rMeta.cls}">${rMeta.label}</span>
                  </div>
                  <button type="button" onclick="deleteCompanyContact(${idx}, ${rawIdx})" class="text-slate-400 hover:text-rose-600 text-xs font-bold" title="刪除此名片">&times;</button>
                </div>
                <div class="text-slate-600 font-semibold">${escapeHtml(ct.title || "-")}</div>
                ${ct.email ? `<div class="flex items-center justify-between bg-slate-50 px-2 py-0.5 rounded border border-slate-100 text-[11px]"><span class="font-mono truncate">✉️ ${escapeHtml(ct.email)}</span><button type="button" onclick="copySingleEmail('${escapeHtml(ct.email)}', event)" class="text-blue-800 font-bold hover:underline ml-1 shrink-0">複製</button></div>` : ""}
                ${ct.phone ? `<div class="text-[11px] text-slate-600">📞 ${escapeHtml(ct.phone)}</div>` : ""}
                ${ct.note ? `<div class="text-[11px] text-slate-400">📝 ${escapeHtml(ct.note)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      ` : `<p class="text-xs text-slate-500">尚無數位名片建檔，點擊右上角「➕ 掃描 / 新增此公司名片」即可拍照辨識或手動建立。</p>`}
    </div>
  `;

  const ordersHtml = Array.isArray(c.orders) && c.orders.length > 0
    ? `<div class="overflow-x-auto bg-white rounded-xl border border-slate-200">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-100 text-slate-700 border-b">
              <th class="py-2 px-3">採購品項</th>
              <th class="py-2 px-3 text-right">2024 (MT)</th>
              <th class="py-2 px-3 text-right">2025 (MT)</th>
              <th class="py-2 px-3 text-right font-bold text-blue-900">2026 (MT)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${c.orders.map(o => `
              <tr>
                <td class="py-2 px-3 font-semibold">${escapeHtml(o.product || "-")}</td>
                <td class="py-2 px-3 text-right font-mono">${Number(o.y2024 || 0).toLocaleString()}</td>
                <td class="py-2 px-3 text-right font-mono">${Number(o.y2025 || 0).toLocaleString()}</td>
                <td class="py-2 px-3 text-right font-mono font-bold text-blue-900">${Number(o.y2026 || 0).toLocaleString()}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>`
    : "";

  const logs = Array.isArray(c.interactions) ? c.interactions : [];
  const logsHtml = logs.length > 0
    ? logs.map((l, lIdx) => `
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div class="flex flex-wrap justify-between items-center gap-2 text-xs font-bold text-blue-950">
            <span>${escapeHtml(l.date || "")} ${escapeHtml(l.mode || "")} ${l.location ? "＠ " + escapeHtml(l.location) : ""}</span>
            ${l.notebookUrl ? `<a href="${escapeHtml(l.notebookUrl)}" target="_blank" class="text-[11px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded hover:bg-indigo-200">📓 開啟 NotebookLM 筆記</a>` : ""}
          </div>
          ${l.participants ? `<div class="text-[11px] text-slate-500">與會人員：${escapeHtml(l.participants)}</div>` : ""}
          <div class="text-xs text-slate-800 leading-relaxed whitespace-pre-line"><span class="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 mr-1.5">精簡摘要</span>${escapeHtml(l.summary || "")}</div>
          ${renderDeepAnalysisBlock(l.deepAnalysis, lIdx)}
        </div>
      `).join("")
    : `<p class="text-xs text-slate-400">尚無詳細互動紀錄。</p>`;

  document.getElementById("modalBody").innerHTML = `
    <div class="space-y-2 text-xs bg-blue-50/70 p-4 rounded-xl border border-blue-100">
      <div><span class="font-bold text-slate-700">規模與需求概況：</span><span class="text-teal-900 font-semibold">${escapeHtml(c.annualDemand || "-")}</span></div>
      <div><span class="font-bold text-slate-700">最新戰情摘要：</span><span class="text-slate-800">${escapeHtml(c.latestSummary || "-")}</span></div>
    </div>
    ${contactsHtml}
    ${ordersHtml}
    <div class="space-y-2">
      <h4 class="text-xs font-bold text-slate-800 uppercase tracking-wider">互動與拜訪時間軸（支援摘要＋深入分析展開）</h4>
      ${logsHtml}
    </div>
  `;
  openModal("customerModal");
}

// ==================== AI 批量名片辨識與歸戶引擎 ====================
window.__PENDING_BIZ_CARDS__ = [];
window.__DEFAULT_CARD_CUST_ID__ = "";

function openBusinessCardModal(preselectCustId) {
  window.__DEFAULT_CARD_CUST_ID__ = preselectCustId || "";
  if (window.__PENDING_BIZ_CARDS__.length === 0) {
    addEmptyBizCardRow(true);
  } else {
    renderPendingBizCardsList();
  }
  const stEl = document.getElementById("bizCardScanStatus");
  if (stEl) {
    const hasKey = typeof getLocalGeminiApiKey === "function" && Boolean(getLocalGeminiApiKey());
    stEl.innerText = hasKey
      ? "✅ 已偵測到本機 Gemini API Key，拖曳或選取多張名片照片即可自動辨識！"
      : "ℹ️ 未設定本機 Gemini Key 時，仍可直接在下方手動輸入名片資料並歸戶。";
  }
  openModal("businessCardModal");
}

function handleBizCardDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("bizCardDropZone")?.classList.add("border-indigo-700", "bg-indigo-100", "scale-[1.01]");
}

function handleBizCardDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("bizCardDropZone")?.classList.remove("border-indigo-700", "bg-indigo-100", "scale-[1.01]");
}

function handleBizCardDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("bizCardDropZone")?.classList.remove("border-indigo-700", "bg-indigo-100", "scale-[1.01]");
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    processBizCardImages(files);
  }
}

function handleBizCardImageSelect(e) {
  const files = e.target?.files;
  if (files && files.length > 0) {
    processBizCardImages(files);
  }
  if (e.target) e.target.value = "";
}

function compressImageToJpegBase64(file, maxDim = 1600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve(dataUrl.split(",")[1]);
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function matchExistingCustomerIdByCompanyName(compName, hintId) {
  if (hintId) return hintId;
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
  const clean = String(compName || "").toLowerCase().replace(/ltd|inc|corp|corporation|gmbh|co\.|llc|limited|steel|metals/gi, "").trim();
  if (!clean) return "__NEW__";
  const found = customers.find(c => {
    const cn = (c.name || "").toLowerCase();
    return cn.includes(clean) || clean.includes(cn.split("(")[0].trim());
  });
  return found ? (found.id || found.name) : "__NEW__";
}

async function processBizCardImages(fileList) {
  const apiKey = typeof getLocalGeminiApiKey === "function" ? getLocalGeminiApiKey() : "";
  if (!apiKey) {
    alert("⚠️ 尚未設定本機 Gemini API Key！\n請先至「B-3 競品情報」貼上並儲存您的 Gemini API Key，或直接在下方手動新增名片。");
    return;
  }

  const images = Array.from(fileList).filter(f => f.type.startsWith("image/"));
  if (images.length === 0) {
    alert("⚠️ 請選取圖片檔案（JPG / PNG / WEBP）。");
    return;
  }

  const stEl = document.getElementById("bizCardScanStatus");
  if (stEl) stEl.innerText = `⏳ 正在壓縮並呼叫 Gemini 辨識 ${images.length} 張名片（每張自動拆解公司、人名、職稱、電話與 Email）...`;

  try {
    const { preferred } = await resolveAvailableGeminiModel(apiKey);
    const recognizedAll = [];

    for (let i = 0; i < images.length; i++) {
      if (stEl) stEl.innerText = `⏳ 正在辨識第 ${i + 1} / ${images.length} 張名片（${images[i].name}）...`;
      const b64 = await compressImageToJpegBase64(images[i], 1600);
      const prompt = [
        "請辨識這張商務名片照片中的所有聯絡人資訊（若一張照片內有多張名片，請全部列出）。",
        "請嚴格輸出純 JSON 陣列（不要包含 markdown 或多餘說明），格式如下：",
        '[{"company":"公司英文或原文全名","country":"國家(如 美國/加拿大/英國/德國/巴西/韓國)","region":"區域(北美/歐洲/英國/韓國/中南美)","name":"姓名(保留原文並可附中文)","title":"職稱","role":"EXEC或PROC或TECH或LOGI","email":"Email","phone":"手機或公司電話","address":"公司地址","note":"其他備註"}]'
      ].join("\n");

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(preferred)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: prompt },
                { inline_data: { mime_type: "image/jpeg", data: b64 } }
              ]
            }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
          })
        }
      );

      if (!resp.ok) {
        const errTxt = await resp.text();
        throw new Error(`第 ${i + 1} 張辨識失敗 (HTTP ${resp.status})：${errTxt.slice(0, 140)}`);
      }

      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
      const parsed = JSON.parse(rawText.replace(/```json/gi, "").replace(/```/g, "").trim());
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      arr.forEach(item => {
        if (!item || (!item.name && !item.company)) return;
        recognizedAll.push({
          targetCustId: matchExistingCustomerIdByCompanyName(item.company, window.__DEFAULT_CARD_CUST_ID__),
          company: item.company || "",
          country: item.country || "",
          region: item.region || "北美",
          name: item.name || "",
          title: item.title || "",
          role: B1_ROLE_META[item.role] ? item.role : inferContactRole(item.title),
          email: item.email || "",
          phone: item.phone || "",
          address: item.address || "",
          note: item.note || `AI 名片辨識 (${new Date().toISOString().slice(0, 10)})`
        });
      });
    }

    // 移除空白預設列並加入辨識結果
    window.__PENDING_BIZ_CARDS__ = [
      ...window.__PENDING_BIZ_CARDS__.filter(x => x.name || x.company || x.email),
      ...recognizedAll
    ];
    renderPendingBizCardsList();
    if (stEl) stEl.innerText = `✅ 已成功辨識 ${recognizedAll.length} 張名片！請核對下方公司歸屬後點擊「✅ 確認全部歸戶入庫」。`;
  } catch (err) {
    console.error("名片辨識失敗:", err);
    if (stEl) stEl.innerText = "❌ 辨識失敗：" + err.message;
    alert("❌ 名片辨識發生錯誤：" + err.message);
  }
}

function addEmptyBizCardRow(resetFirst = false) {
  if (resetFirst) window.__PENDING_BIZ_CARDS__ = [];
  window.__PENDING_BIZ_CARDS__.push({
    targetCustId: window.__DEFAULT_CARD_CUST_ID__ || "__NEW__",
    company: "",
    country: "美國",
    region: "北美",
    name: "",
    title: "",
    role: "PROC",
    email: "",
    phone: "",
    address: "",
    note: `手動建檔 (${new Date().toISOString().slice(0, 10)})`
  });
  renderPendingBizCardsList();
}

function updatePendingBizCardField(idx, field, val) {
  if (!window.__PENDING_BIZ_CARDS__[idx]) return;
  window.__PENDING_BIZ_CARDS__[idx][field] = val;
  if (field === "targetCustId") renderPendingBizCardsList();
}

function removePendingBizCard(idx) {
  window.__PENDING_BIZ_CARDS__.splice(idx, 1);
  renderPendingBizCardsList();
}

function renderPendingBizCardsList() {
  const box = document.getElementById("bizCardPendingList");
  if (!box) return;
  const list = window.__PENDING_BIZ_CARDS__;
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];

  if (list.length === 0) {
    box.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-slate-500">尚無待確認名片，請拖曳名片照片或點「➕ 手動新增一筆空白名片」。</div>`;
    return;
  }

  const custOptionsHtml = (selId) => {
    const sorted = customers.slice().sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    return `<option value="__NEW__" ${selId === "__NEW__" ? "selected" : ""}>🆕 建立為新客戶公司檔案</option>` +
      sorted.map(c => {
        const val = c.id || c.name;
        return `<option value="${escapeHtml(val)}" ${val === selId ? "selected" : ""}>🏢 歸入現有：${escapeHtml(c.name)} (${escapeHtml(c.country || "")})</option>`;
      }).join("");
  };

  box.innerHTML = list.map((item, idx) => `
    <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div class="flex justify-between items-center border-b border-slate-200 pb-1.5">
        <span class="font-extrabold text-indigo-950">📇 名片 #${idx + 1}</span>
        <button type="button" onclick="removePendingBizCard(${idx})" class="text-rose-600 hover:underline font-bold">移除</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-12 gap-2">
        <div class="md:col-span-6">
          <label class="block font-bold text-slate-700 mb-0.5">歸屬客戶檔案</label>
          <select onchange="updatePendingBizCardField(${idx}, 'targetCustId', this.value)" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white font-semibold">
            ${custOptionsHtml(item.targetCustId)}
          </select>
        </div>
        <div class="md:col-span-6">
          <label class="block font-bold text-slate-700 mb-0.5">名片公司名稱 ${item.targetCustId === "__NEW__" ? "*" : "(新建時必填)"}</label>
          <input type="text" value="${escapeHtml(item.company)}" oninput="updatePendingBizCardField(${idx}, 'company', this.value)" placeholder="公司全名" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white" />
        </div>
        <div class="md:col-span-3">
          <label class="block font-bold text-slate-700 mb-0.5">聯絡人姓名 *</label>
          <input type="text" value="${escapeHtml(item.name)}" oninput="updatePendingBizCardField(${idx}, 'name', this.value)" placeholder="姓名" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white font-bold" />
        </div>
        <div class="md:col-span-3">
          <label class="block font-bold text-slate-700 mb-0.5">職稱 Title</label>
          <input type="text" value="${escapeHtml(item.title)}" oninput="updatePendingBizCardField(${idx}, 'title', this.value)" placeholder="如 Purchasing Manager" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white" />
        </div>
        <div class="md:col-span-3">
          <label class="block font-bold text-slate-700 mb-0.5">決策角色</label>
          <select onchange="updatePendingBizCardField(${idx}, 'role', this.value)" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white font-semibold">
            <option value="EXEC" ${item.role === "EXEC" ? "selected" : ""}>👑 決策拍板</option>
            <option value="PROC" ${item.role === "PROC" ? "selected" : ""}>💰 採購議價</option>
            <option value="TECH" ${item.role === "TECH" ? "selected" : ""}>🔬 技術品保</option>
            <option value="LOGI" ${item.role === "LOGI" ? "selected" : ""}>🚢 物流報關</option>
          </select>
        </div>
        <div class="md:col-span-3">
          <label class="block font-bold text-slate-700 mb-0.5">國家 / 區域</label>
          <input type="text" value="${escapeHtml(item.country)}" oninput="updatePendingBizCardField(${idx}, 'country', this.value)" placeholder="如 美國 / 德國" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white" />
        </div>
        <div class="md:col-span-4">
          <label class="block font-bold text-slate-700 mb-0.5">Email</label>
          <input type="text" value="${escapeHtml(item.email)}" oninput="updatePendingBizCardField(${idx}, 'email', this.value)" placeholder="name@company.com" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white font-mono" />
        </div>
        <div class="md:col-span-4">
          <label class="block font-bold text-slate-700 mb-0.5">電話 / 手機</label>
          <input type="text" value="${escapeHtml(item.phone)}" oninput="updatePendingBizCardField(${idx}, 'phone', this.value)" placeholder="+1-..." class="w-full border border-slate-300 rounded-lg p-1.5 bg-white font-mono" />
        </div>
        <div class="md:col-span-4">
          <label class="block font-bold text-slate-700 mb-0.5">交換場合 / 備註</label>
          <input type="text" value="${escapeHtml(item.note)}" oninput="updatePendingBizCardField(${idx}, 'note', this.value)" placeholder="如 2026/12 高雄來訪交換" class="w-full border border-slate-300 rounded-lg p-1.5 bg-white" />
        </div>
      </div>
    </div>
  `).join("");
}

async function commitScannedBizCards() {
  const validItems = window.__PENDING_BIZ_CARDS__.filter(x => (x.name || "").trim());
  if (validItems.length === 0) {
    alert("⚠️ 請至少填寫一筆聯絡人姓名再執行入庫！");
    return;
  }

  await ensureBaseDbLoadedBeforeMerge();
  if (!Array.isArray(window.DB.customers)) window.DB.customers = [];

  let addedCount = 0;
  let newCompanyCount = 0;

  validItems.forEach(item => {
    const contactObj = {
      name: item.name.trim(),
      title: (item.title || "").trim(),
      role: item.role || inferContactRole(item.title),
      email: (item.email || "").trim(),
      phone: (item.phone || "").trim(),
      note: (item.note || "").trim(),
      addedDate: new Date().toISOString().slice(0, 10)
    };

    let targetCust = null;
    if (item.targetCustId && item.targetCustId !== "__NEW__") {
      targetCust = window.DB.customers.find(c => (c.id || c.name) === item.targetCustId);
    }

    if (!targetCust) {
      const compName = (item.company || `${item.name} 所屬公司`).trim();
      const cStr = (item.country || "美國").trim();
      let normReg = item.region || "北美";
      if (cStr.includes("英")) normReg = "英國";
      else if (cStr.includes("德") || cStr.includes("歐") || cStr.includes("比") || cStr.includes("義")) normReg = "歐洲";
      else if (cStr.includes("韓") || cStr.includes("日")) normReg = "韓國";
      else if (cStr.includes("巴") || cStr.includes("墨") || cStr.includes("印")) normReg = "中南美";

      targetCust = {
        id: `CUST-CARD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        region: normReg,
        country: cStr,
        name: compName,
        type: "名片建檔客戶",
        address: item.address || cStr,
        visitDate: new Date().toISOString().slice(0, 10),
        annualDemand: "透過數位名片掃描建立之潛在客戶檔案",
        latestSummary: `聯絡窗口：${contactObj.name}${contactObj.title ? " (" + contactObj.title + ")" : ""}`,
        contacts: [],
        interactions: []
      };
      window.DB.customers.unshift(targetCust);
      newCompanyCount += 1;
    }

    if (!Array.isArray(targetCust.contacts)) targetCust.contacts = [];
    const dupIdx = targetCust.contacts.findIndex(x =>
      (contactObj.email && x.email && x.email.toLowerCase() === contactObj.email.toLowerCase()) ||
      (x.name || "").trim().toLowerCase() === contactObj.name.toLowerCase()
    );
    if (dupIdx >= 0) {
      targetCust.contacts[dupIdx] = Object.assign({}, targetCust.contacts[dupIdx], contactObj);
    } else {
      targetCust.contacts.push(contactObj);
    }
    addedCount += 1;
  });

  window.__PENDING_BIZ_CARDS__ = [];
  saveDraftToLocal();
  renderAllViews();
  closeModal("businessCardModal");
  alert(`✅ 已成功將 ${addedCount} 張數位名片歸戶入庫！${newCompanyCount > 0 ? `（含新建 ${newCompanyCount} 家客戶檔案）` : ""}\n\n💡 請記得點擊頂部「儲存並發布至 GitHub」永久保存至雲端資料庫。`);
}

// ==================== NotebookLM 情報包自動轉譯器 ====================
function normalizeIncomingIntelJson(raw) {
  const items = Array.isArray(raw)
    ? raw
    : (raw && raw.id && raw.customer && (raw.key_findings || raw.summary) ? [raw] : null);

  if (!items || items.length === 0 || !items[0].customer) {
    return raw;
  }

  const customers = [];
  const trackers = [];

  items.forEach(item => {
    const regionRaw = item.region || "全球";
    let normRegion = "中南美";
    if (regionRaw.includes("美") || regionRaw.includes("加")) normRegion = "北美";
    else if (regionRaw.includes("歐")) normRegion = "歐洲";
    else if (regionRaw.includes("英")) normRegion = "英國";
    else if (regionRaw.includes("韓") || regionRaw.includes("日")) normRegion = "韓國";
    else if (regionRaw.includes("中東") || regionRaw.includes("沙") || regionRaw.includes("阿聯")) normRegion = "中南美";

    const findings = Array.isArray(item.key_findings) ? item.key_findings : [];
    const deepObj = {};
    findings.forEach(f => {
      if (f && f.topic && f.details) {
        deepObj[f.topic] = f.details;
      }
    });

    const nbMatch = String(item.source || "").match(/https?:\/\/[^\s)]+/);
    const notebookUrl = nbMatch ? nbMatch[0] : "";

    let autoLat = item.lat || undefined;
    let autoLng = item.lng || undefined;
    if (!autoLat || !autoLng) {
      if (regionRaw.includes("沙烏地") || regionRaw.includes("中東") || regionRaw.includes("UAE")) { autoLat = 26.4207; autoLng = 50.0888; }
      else if (regionRaw.includes("韓")) { autoLat = 37.5665; autoLng = 126.9780; }
      else if (regionRaw.includes("日")) { autoLat = 35.6762; autoLng = 139.6503; }
      else if (regionRaw.includes("德")) { autoLat = 51.2277; autoLng = 6.7735; }
      else if (regionRaw.includes("英")) { autoLat = 51.5074; autoLng = -0.1278; }
      else if (regionRaw.includes("加")) { autoLat = 49.2827; autoLng = -123.1207; }
      else if (regionRaw.includes("墨")) { autoLat = 25.6866; autoLng = -100.3161; }
      else if (regionRaw.includes("美")) { autoLat = 34.0522; autoLng = -118.2437; }
    }

    customers.push({
      id: item.id || `CUST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      region: normRegion,
      country: regionRaw,
      name: item.customer,
      type: item.type || "客戶來訪 / 市場情報",
      lat: autoLat,
      lng: autoLng,
      address: item.address || regionRaw,
      visitDate: item.date || new Date().toISOString().slice(0, 10),
      annualDemand: Array.isArray(item.tags) && item.tags.length > 0 ? `關鍵標籤：${item.tags.join("、")}` : "",
      latestSummary: item.summary || "",
      interactions: [
        {
          date: item.date || new Date().toISOString().slice(0, 10),
          mode: "🏢 客戶來訪",
          location: item.location || "高雄 / 線上訪談",
          participants: item.participants || "P15 外銷團隊",
          notebookUrl: notebookUrl,
          summary: item.summary || "",
          deepAnalysis: Object.keys(deepObj).length > 0 ? deepObj : undefined
        }
      ]
    });

    (Array.isArray(item.action_items) ? item.action_items : []).forEach((act, idx) => {
      trackers.push({
        id: `${item.id || "ACT"}-${idx + 1}`,
        region: normRegion,
        customer: item.customer,
        category: "客戶來訪待辦",
        title: act,
        detail: `來源：${item.source || "NotebookLM 訪談情報包"}（${item.date || ""}）`,
        pic: "中貿 P15",
        status: "待處理"
      });
    });
  });

  return { customers, trackers };
}

function mergePackageObject(rawPkg) {
  const pkg = normalizeIncomingIntelJson(rawPkg);
  const stats = [];

  if (Array.isArray(pkg.customers) && pkg.customers.length > 0) {
    if (!window.DB.customers) window.DB.customers = [];
    pkg.customers.forEach(newC => {
      const existing = window.DB.customers.find(x =>
        (x.id && newC.id && x.id === newC.id) ||
        (x.name || "").trim().toLowerCase() === (newC.name || "").trim().toLowerCase()
      );
      if (existing) {
        const oldLogs = Array.isArray(existing.interactions) ? existing.interactions : [];
        const incomingLogs = Array.isArray(newC.interactions) ? newC.interactions : [];
        const filteredOld = oldLogs.filter(o => !incomingLogs.some(n => n.date === o.date && n.location === o.location));
        existing.interactions = [...incomingLogs, ...filteredOld];
        if (newC.latestSummary) existing.latestSummary = newC.latestSummary;
        if (newC.visitDate) existing.visitDate = newC.visitDate;
        if (newC.annualDemand) existing.annualDemand = newC.annualDemand;
        if (newC.type) existing.type = newC.type;
      } else {
        window.DB.customers.unshift(newC);
      }
    });
    stats.push(`B-1 客戶動態 ${pkg.customers.length} 筆`);
  }

  if (Array.isArray(pkg.trackers) && pkg.trackers.length > 0) {
    if (!window.DB.trackers) window.DB.trackers = [];
    const existingIds = new Set(window.DB.trackers.map(t => t.id || t.title));
    const freshTrackers = pkg.trackers.filter(t => !existingIds.has(t.id || t.title));
    window.DB.trackers = [...freshTrackers, ...window.DB.trackers];
    stats.push(`B-4 追蹤事項 ${freshTrackers.length} 筆`);
  }

  if (Array.isArray(pkg.tradePolicies) && pkg.tradePolicies.length > 0) {
    if (!window.DB.tradePolicies) window.DB.tradePolicies = [];
    pkg.tradePolicies.forEach(tp => {
      const idx = window.DB.tradePolicies.findIndex(x => x.market === tp.market && x.issue === tp.issue);
      if (idx >= 0) {
        window.DB.tradePolicies[idx] = tp;
      } else {
        window.DB.tradePolicies.unshift(tp);
      }
    });
    stats.push(`C-1 貿易壁壘動態 ${pkg.tradePolicies.length} 筆`);
  }

  if (Array.isArray(pkg.tradeBarriers) && pkg.tradeBarriers.length > 0 && typeof tradeBarriersData !== "undefined") {
    pkg.tradeBarriers.forEach(tb => {
      const idx = tradeBarriersData.findIndex(x => x.country === tb.country);
      if (idx >= 0) tradeBarriersData[idx] = tb;
      else tradeBarriersData.unshift(tb);
    });
    localStorage.setItem("p15_trade_barriers", JSON.stringify(tradeBarriersData));
    stats.push(`C-1 國家壁壘庫 ${pkg.tradeBarriers.length} 筆`);
  }

  if (Array.isArray(pkg.competitors) && pkg.competitors.length > 0) {
    if (!window.DB.competitors) window.DB.competitors = [];
    pkg.competitors.forEach(comp => {
      const idx = window.DB.competitors.findIndex(x => x.mill === comp.mill && x.product === comp.product);
      if (idx >= 0) {
        window.DB.competitors[idx] = comp;
      } else {
        window.DB.competitors.unshift(comp);
      }
    });
    stats.push(`B-3 競品行情 ${pkg.competitors.length} 筆`);
  }

  return stats;
}

function handleReportJsonDragOver(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("reportJsonDropZone")?.classList.add("border-emerald-700", "bg-emerald-100", "scale-[1.01]");
}

function handleReportJsonDragLeave(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("reportJsonDropZone")?.classList.remove("border-emerald-700", "bg-emerald-100", "scale-[1.01]");
}

function handleReportJsonDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("reportJsonDropZone")?.classList.remove("border-emerald-700", "bg-emerald-100", "scale-[1.01]");
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    processReportJsonFiles(files);
  }
}

function handleReportJsonFileSelect(event) {
  const files = event.target?.files;
  if (files && files.length > 0) {
    processReportJsonFiles(files);
  }
  if (event.target) event.target.value = "";
}

async function processReportJsonFiles(fileList) {
  const statusEl = document.getElementById("reportDropStatus");
  if (statusEl) statusEl.innerText = "⏳ 正在核對線上底稿並讀取情報包檔案...";
  await ensureBaseDbLoadedBeforeMerge();

  const files = Array.from(fileList);
  const allStats = [];
  const fileNames = [];

  try {
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith(".json")) {
        alert(`⚠️ 檔案「${file.name}」不是 .json 格式，已略過。`);
        continue;
      }
      const text = await file.text();
      const pkg = JSON.parse(text);
      const stats = mergePackageObject(pkg);
      allStats.push(...stats);
      fileNames.push(file.name);
    }

    if (allStats.length === 0) {
      if (statusEl) statusEl.innerText = "⚠️ 未偵測到有效情報欄位";
      alert("⚠️ 檔案中未偵測到可整併的資料欄位（customers / trackers / tradePolicies / competitors）。");
      return;
    }

    saveDraftToLocal();
    renderAllViews();
    if (statusEl) statusEl.innerText = `✅ 已整併 ${fileNames.join("、")}（目前共 ${window.DB.customers.length} 家客戶）`;
    closeModal("importReportModal");
    alert(`✅ 已安全整併寫入本機草稿！（目前資料庫共保留 ${window.DB.customers.length} 家客戶）\n• 匯入檔案：${fileNames.join("、")}\n• 更新內容：${allStats.join("、")}\n\n💡 請點擊頂部「儲存並發布至 GitHub」永久保存。`);
  } catch (err) {
    if (statusEl) statusEl.innerText = "❌ 檔案解析失敗";
    alert("❌ JSON 檔案解析失敗，請確認檔案格式正確：\n" + err.message);
  }
}

async function processReportImport() {
  const raw = document.getElementById("reportImportJson")?.value || "";
  await ensureBaseDbLoadedBeforeMerge();
  try {
    const pkg = JSON.parse(raw);
    const stats = mergePackageObject(pkg);

    if (stats.length === 0) {
      alert("⚠️ 未偵測到可整併的資料欄位（customers / trackers / tradePolicies / competitors），請檢查 JSON 內容。");
      return;
    }

    saveDraftToLocal();
    renderAllViews();
    document.getElementById("reportImportJson").value = "";
    closeModal("importReportModal");
    alert(`✅ 已安全分發寫入本機草稿！（目前資料庫共保留 ${window.DB.customers.length} 家客戶）\n• 更新模組：${stats.join("、")}\n\n💡 請點擊頂部「儲存並發布至 GitHub」永久保存。`);
  } catch (e) {
    alert("JSON 格式錯誤，請確認貼上的內容完整無缺：\n" + e.message);
  }
}

// ==================== 4. B-2 遠國接單明細（預設鎖定最新季度 ＋ 最新交期靠左排序 ＋ 上下雙向地區連動 ＋ 佔比圓餅圖與長條圖） ====================
window.B2_STATE = {
  selectedProducts: ["CR"],
  selectedSubRegion: "ALL",
  selectedCustomers: [],
  customerSearch: "",
  onlyActiveChipCustomers: false,
  timeMode: "QUARTER", // "QUARTER" or "MONTH"
  startPeriod: "q1_2027",
  endPeriod: "q1_2027",
  startMonth: "feb_2027",
  endMonth: "apr_2027",
  compareFrom: "q4_2026",
  compareTo: "q1_2027",
  showHistoryCols: false, // 預設收合 2026 Q1~Q3，優先鎖定最新 2027 Q1 與 2026 Q4
  periodInitialized: false
};

// 明細表欄位順序：越靠近左邊客戶名稱的是最新交期（最新在左、往右遞減）
const B2_TABLE_COLS_NEWEST_FIRST = [
  { key: "q1_2027", label: "2027 Q1", isQuarter: true, isRecent: true },
  { key: "feb_2027", label: "27/2月", isQuarter: false, isRecent: true },
  { key: "mar_2027", label: "27/3月", isQuarter: false, isRecent: true },
  { key: "apr_2027", label: "27/4月", isQuarter: false, isRecent: true },
  { key: "q4_2026", label: "2026 Q4", isQuarter: true, isRecent: true },
  { key: "jan_2027", label: "27/1月", isQuarter: false, isRecent: true },
  { key: "dec_2026", label: "26/12月", isQuarter: false, isRecent: true },
  { key: "nov_2026", label: "26/11月", isQuarter: false, isRecent: true },
  { key: "q3_2026", label: "2026 Q3", isQuarter: true, isRecent: false },
  { key: "oct_2026", label: "26/10月", isQuarter: false, isRecent: false },
  { key: "sep_2026", label: "26/9月", isQuarter: false, isRecent: false },
  { key: "aug_2026", label: "26/8月", isQuarter: false, isRecent: false },
  { key: "q2_2026", label: "2026 Q2", isQuarter: true, isRecent: false },
  { key: "jul_2026", label: "26/7月", isQuarter: false, isRecent: false },
  { key: "jun_2026", label: "26/6月", isQuarter: false, isRecent: false },
  { key: "may_2026", label: "26/5月", isQuarter: false, isRecent: false },
  { key: "q1_2026", label: "2026 Q1", isQuarter: true, isRecent: false },
  { key: "apr_2026", label: "26/4月", isQuarter: false, isRecent: false },
  { key: "mar_2026", label: "26/3月", isQuarter: false, isRecent: false },
  { key: "feb_2026", label: "26/2月", isQuarter: false, isRecent: false }
];

// 時間軸順序（供區間下拉與月份區間切片使用）
const B2_CHRONO_ORDER = [
  { key: "q1_2026", label: "2026 Q1", isQuarter: true },
  { key: "feb_2026", label: "26/2月", isQuarter: false },
  { key: "mar_2026", label: "26/3月", isQuarter: false },
  { key: "apr_2026", label: "26/4月", isQuarter: false },
  { key: "q2_2026", label: "2026 Q2", isQuarter: true },
  { key: "may_2026", label: "26/5月", isQuarter: false },
  { key: "jun_2026", label: "26/6月", isQuarter: false },
  { key: "jul_2026", label: "26/7月", isQuarter: false },
  { key: "q3_2026", label: "2026 Q3", isQuarter: true },
  { key: "aug_2026", label: "26/8月", isQuarter: false },
  { key: "sep_2026", label: "26/9月", isQuarter: false },
  { key: "oct_2026", label: "26/10月", isQuarter: false },
  { key: "q4_2026", label: "2026 Q4", isQuarter: true },
  { key: "nov_2026", label: "26/11月", isQuarter: false },
  { key: "dec_2026", label: "26/12月", isQuarter: false },
  { key: "jan_2027", label: "27/1月", isQuarter: false },
  { key: "q1_2027", label: "2027 Q1", isQuarter: true },
  { key: "feb_2027", label: "27/2月", isQuarter: false },
  { key: "mar_2027", label: "27/3月", isQuarter: false },
  { key: "apr_2027", label: "27/4月", isQuarter: false }
];

let b2RegionChartInstance = null;
let b2CustomerChartInstance = null;

function detectAndApplyLatestB2Period(forceReset) {
  if (!forceReset && window.B2_STATE.periodInitialized) return;
  const allRows = getNormalizedB2OrderRows();
  const qCandidates = ["q1_2027", "q4_2026", "q3_2026", "q2_2026", "q1_2026"];
  let latestQ = "q1_2027";
  for (const qk of qCandidates) {
    if (allRows.some(r => numVal(r[qk]) > 0)) {
      latestQ = qk;
      break;
    }
  }
  window.B2_STATE.startPeriod = latestQ;
  window.B2_STATE.endPeriod = latestQ;
  if (latestQ === "q1_2027") {
    window.B2_STATE.startMonth = "feb_2027";
    window.B2_STATE.endMonth = "apr_2027";
    window.B2_STATE.compareFrom = "q4_2026";
    window.B2_STATE.compareTo = "q1_2027";
  } else if (latestQ === "q4_2026") {
    window.B2_STATE.startMonth = "nov_2026";
    window.B2_STATE.endMonth = "jan_2027";
    window.B2_STATE.compareFrom = "q3_2026";
    window.B2_STATE.compareTo = "q4_2026";
  }
  window.B2_STATE.periodInitialized = true;
}

function applyB2PeriodPreset(preset) {
  window.B2_STATE.timeMode = "QUARTER";
  if (preset === "LATEST") {
    detectAndApplyLatestB2Period(true);
  } else if (preset === "RECENT2") {
    window.B2_STATE.startPeriod = "q4_2026";
    window.B2_STATE.endPeriod = "q1_2027";
  } else if (preset === "ALL") {
    window.B2_STATE.startPeriod = "q1_2026";
    window.B2_STATE.endPeriod = "q1_2027";
  }
  renderOrdersView();
}

function normalizeOrderRegion(rawRegion) {
  const s = String(rawRegion || "").trim();
  if (!s) return { region: "其他", subRegion: "其他" };
  if (s.includes("歐")) return { region: "歐洲", subRegion: "歐洲" };
  if (s.includes("英")) return { region: "英國", subRegion: "英國" };
  if (s.includes("美")) return { region: "北美", subRegion: "美國" };
  if (s.includes("加")) return { region: "北美", subRegion: "加拿大" };
  if (s.includes("巴")) return { region: "中南美", subRegion: "巴西" };
  if (s.includes("墨")) return { region: "中南美", subRegion: "墨西哥" };
  if (s.includes("印")) return { region: "中南美", subRegion: "墨西哥 / 印度" };
  if (s.includes("韓")) return { region: "韓國", subRegion: "韓國" };
  return { region: "其他", subRegion: s };
}

function numVal(v) {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function handleB2ExcelDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("b2ExcelDropZone")?.classList.add("border-blue-700", "bg-blue-100");
}

function handleB2ExcelDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("b2ExcelDropZone")?.classList.remove("border-blue-700", "bg-blue-100");
}

function handleB2ExcelDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("b2ExcelDropZone")?.classList.remove("border-blue-700", "bg-blue-100");
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    processB2OrdersExcelFile(files[0]);
  }
}

function handleB2ExcelSelect(e) {
  const file = e.target?.files?.[0];
  if (file) processB2OrdersExcelFile(file);
  if (e.target) e.target.value = "";
}

async function processB2OrdersExcelFile(file) {
  const statusEl = document.getElementById("b2ExcelStatus");
  if (statusEl) statusEl.innerText = "⏳ 正在讀取 Excel 並自動過濾所有機密價格欄位...";

  try {
    if (typeof XLSX === "undefined") {
      throw new Error("Excel 解析元件 (SheetJS) 尚未載入完成，請確認網路連線後重試。");
    }

    await ensureBaseDbLoadedBeforeMerge();

    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    const q1SheetName = wb.SheetNames.find(n => n.trim() === "Q1") || wb.SheetNames[0];
    const ws = wb.Sheets[q1SheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

    let updatedDate = new Date().toISOString().slice(0, 10);
    for (let r = 0; r < Math.min(5, rows.length); r++) {
      const row = rows[r] || [];
      for (let c = 0; c < row.length; c++) {
        if (String(row[c] || "").includes("更新日期") && row[c + 1]) {
          const dVal = row[c + 1];
          if (dVal instanceof Date && !isNaN(dVal)) {
            updatedDate = dVal.toISOString().slice(0, 10);
          } else {
            const m = String(dVal).match(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/);
            if (m) updatedDate = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
          }
        }
      }
    }

    let esHeaderRow = rows.findIndex(r => (r || []).some(v => String(v || "").includes("遠國ES")));
    let egHeaderRow = rows.findIndex(r => (r || []).some(v => String(v || "").includes("遠國EG")));
    if (esHeaderRow === -1) esHeaderRow = rows.length;
    if (egHeaderRow === -1) egHeaderRow = rows.length;

    const skipNames = ["小計", "合計", "規劃量", "TOTAL", "差異", "短接"];
    const isSkipCustomer = (name) => {
      const s = String(name || "").trim();
      if (!s) return true;
      return skipNames.some(k => s.includes(k));
    };

    function parseMultiQuarterGrid(startRow, endRow) {
      const custMap = new Map();
      let curLeftRegion = "";
      let curRightRegion = "";

      for (let r = startRow; r < endRow; r++) {
        const row = rows[r] || [];
        if (row[0] && String(row[0]).trim()) curLeftRegion = String(row[0]).trim();
        if (row[34] && String(row[34]).trim()) curRightRegion = String(row[34]).trim();

        const leftCust = String(row[1] || "").trim();
        if (leftCust && !isSkipCustomer(leftCust)) {
          const norm = normalizeOrderRegion(curLeftRegion);
          const key = `${norm.region}__${norm.subRegion}__${leftCust}`;
          const rec = custMap.get(key) || {
            region: norm.region,
            subRegion: norm.subRegion,
            customer: leftCust
          };
          rec.q1_2027 = numVal(row[2]);
          rec.apr_2027 = numVal(row[3]);
          rec.mar_2027 = numVal(row[5]);
          rec.feb_2027 = numVal(row[7]);
          rec.q4_2026 = numVal(row[10]);
          rec.jan_2027 = numVal(row[11]);
          rec.dec_2026 = numVal(row[13]);
          rec.nov_2026 = numVal(row[15]);
          rec.q3_2026 = numVal(row[18]);
          rec.oct_2026 = numVal(row[19]);
          rec.sep_2026 = numVal(row[21]);
          rec.aug_2026 = numVal(row[23]);
          rec.q2_2026 = numVal(row[26]);
          rec.jul_2026 = numVal(row[27]);
          rec.jun_2026 = numVal(row[29]);
          rec.may_2026 = numVal(row[31]);
          custMap.set(key, rec);
        }

        const rightCust = String(row[35] || "").trim();
        if (rightCust && !isSkipCustomer(rightCust)) {
          const normR = normalizeOrderRegion(curRightRegion);
          const cleanRightName = rightCust.replace(/\s*\([^)]*岸\)/g, "").trim();
          let targetRec = null;
          for (const [k, v] of custMap.entries()) {
            if (v.region === normR.region && (v.customer === rightCust || v.customer === cleanRightName)) {
              targetRec = v;
              break;
            }
          }
          if (!targetRec) {
            const keyR = `${normR.region}__${normR.subRegion}__${rightCust}`;
            targetRec = {
              region: normR.region,
              subRegion: normR.subRegion,
              customer: rightCust,
              q1_2027: 0, apr_2027: 0, mar_2027: 0, feb_2027: 0,
              q4_2026: 0, jan_2027: 0, dec_2026: 0, nov_2026: 0,
              q3_2026: 0, oct_2026: 0, sep_2026: 0, aug_2026: 0,
              q2_2026: 0, jul_2026: 0, jun_2026: 0, may_2026: 0
            };
            custMap.set(keyR, targetRec);
          }
          targetRec.q1_2026 = (targetRec.q1_2026 || 0) + numVal(row[36]);
          targetRec.apr_2026 = (targetRec.apr_2026 || 0) + numVal(row[37]);
          targetRec.mar_2026 = (targetRec.mar_2026 || 0) + numVal(row[39]);
          targetRec.feb_2026 = (targetRec.feb_2026 || 0) + numVal(row[41]);
        }
      }

      return Array.from(custMap.values()).map(item => {
        item.q1_2026 = item.q1_2026 || 0;
        item.apr_2026 = item.apr_2026 || 0;
        item.mar_2026 = item.mar_2026 || 0;
        item.feb_2026 = item.feb_2026 || 0;
        return item;
      });
    }

    const parsedCr = parseMultiQuarterGrid(5, esHeaderRow);
    const parsedEg = egHeaderRow < rows.length ? parseMultiQuarterGrid(egHeaderRow + 3, rows.length) : [];

    const parsedEs = [];
    if (esHeaderRow < egHeaderRow) {
      let curEsRegion = "";
      for (let r = esHeaderRow + 3; r < egHeaderRow; r++) {
        const row = rows[r] || [];
        if (row[0] && String(row[0]).trim()) curEsRegion = String(row[0]).trim();
        const cust = String(row[1] || "").trim();
        if (!cust || isSkipCustomer(cust) || !isNaN(Number(cust))) continue;
        const norm = normalizeOrderRegion(curEsRegion);
        parsedEs.push({
          region: norm.region,
          subRegion: norm.subRegion,
          customer: cust,
          q1_2026: numVal(row[36]),
          q2_2026: numVal(row[26]),
          q3_2026: numVal(row[18]),
          q4_2026: numVal(row[10]),
          q1_2027: numVal(row[2])
        });
      }
    }

    let crQ1Plan = 75700, crQ4Plan = 76800;
    for (let r = 5; r < esHeaderRow; r++) {
      const row = rows[r] || [];
      if (String(row[1] || "").includes("規劃量")) {
        if (numVal(row[2]) > 0) crQ1Plan = numVal(row[2]);
        if (numVal(row[10]) > 0) crQ4Plan = numVal(row[10]);
      }
    }
    const crQ1Conf = parsedCr.reduce((s, x) => s + (x.q1_2027 || 0), 0);
    const crQ4Conf = parsedCr.reduce((s, x) => s + (x.q4_2026 || 0), 0);
    const esQ1Conf = parsedEs.reduce((s, x) => s + (x.q1_2027 || 0), 0);
    const esQ4Conf = parsedEs.reduce((s, x) => s + (x.q4_2026 || 0), 0);
    const egQ1Conf = parsedEg.reduce((s, x) => s + (x.q1_2027 || 0), 0);
    const egQ4Conf = parsedEg.reduce((s, x) => s + (x.q4_2026 || 0), 0);

    let quotaNote = window.DB?.orderSummary?.CR?.note || "";
    const euSheetName = wb.SheetNames.find(n => n.includes("歐盟接單"));
    if (euSheetName) {
      const euRows = XLSX.utils.sheet_to_json(wb.Sheets[euSheetName], { header: 1, defval: null });
      const quotaItems = [];
      let remainVal = null;
      euRows.forEach(r => {
        const label = String(r?.[0] || "").trim();
        const qty = r?.[1];
        if (["中鋼額度", "剩餘", "中鴻轉讓", "可申請自由額度", "結算尚可接單額度"].includes(label) && typeof qty === "number") {
          quotaItems.push({
            cat: label,
            name: label,
            quota: `${qty.toLocaleString()} MT`,
            used: "-",
            remain: `${qty >= 0 ? "+" : ""}${qty.toLocaleString()} MT`
          });
          if (label === "結算尚可接單額度") remainVal = qty;
        }
      });
      if (quotaItems.length > 0 && Array.isArray(window.DB?.quotas) && window.DB.quotas[0]) {
        window.DB.quotas[0].updatedAt = updatedDate;
        window.DB.quotas[0].rows = quotaItems;
        if (remainVal !== null) {
          quotaNote = `歐盟冷軋結算尚可接單額度 ${remainVal.toLocaleString()} MT（已自動去除單價欄位，僅保留數量與額度）。`;
          window.DB.quotas[0].note = quotaNote;
        }
      }
    }

    if (parsedCr.length === 0 && parsedEs.length === 0 && parsedEg.length === 0) {
      throw new Error("未在 Excel 中偵測到有效的 CR / ES / EG 客戶數量列，請確認檔案格式。");
    }

    window.DB.crOrders = parsedCr;
    if (parsedEs.length > 0) window.DB.esOrders = parsedEs;
    if (parsedEg.length > 0) window.DB.egOrders = parsedEg;
    window.DB.orderSummary = {
      updatedAt: updatedDate,
      CR: {
        name: "冷軋 (CR)",
        q4_2026: { planned: crQ4Plan, confirmed: crQ4Conf, diff: crQ4Conf - crQ4Plan, rate: crQ4Plan ? ((crQ4Conf / crQ4Plan) * 100).toFixed(2) + "%" : "-" },
        q1_2027: { planned: crQ1Plan, confirmed: crQ1Conf, diff: crQ1Conf - crQ1Plan, rate: crQ1Plan ? ((crQ1Conf / crQ1Plan) * 100).toFixed(2) + "%" : "-" },
        note: quotaNote
      },
      ES: {
        name: "電磁鋼 (ES)",
        q4_2026: { planned: 15400, confirmed: esQ4Conf, diff: esQ4Conf - 15400, rate: ((esQ4Conf / 15400) * 100).toFixed(2) + "%" },
        q1_2027: { planned: 15400, confirmed: esQ1Conf, diff: esQ1Conf - 15400, rate: ((esQ1Conf / 15400) * 100).toFixed(2) + "%" },
        note: "主力集中於歐洲 Ardemagni 及墨印 Metallia（已去除價格資訊）。"
      },
      EG: {
        name: "電鍍鋅 (EG)",
        q4_2026: { planned: 0, confirmed: egQ4Conf, diff: egQ4Conf, rate: "-" },
        q1_2027: { planned: 0, confirmed: egQ1Conf, diff: egQ1Conf, rate: "-" },
        note: "歐洲 Duferco 與韓國 Younsan Metal、盛新持續追蹤中。"
      }
    };

    // 自動將統計期間預設鎖定到最新一季（例如 2027 Q1 ~ 2027 Q1）
    detectAndApplyLatestB2Period(true);

    saveDraftToLocal();
    renderAllViews();

    if (statusEl) {
      statusEl.innerText = `✅ 已安全匯入 ${updatedDate} 接單明細（CR ${parsedCr.length} 筆｜2027 Q1 合計 ${crQ1Conf.toLocaleString()} MT）｜已鎖定最新季度！`;
    }
    alert(`✅ Excel 接單資料匯入完成（基準日：${updatedDate}）！\n• 已更新：CR ${parsedCr.length} 筆（2027 Q1 合計 ${crQ1Conf.toLocaleString()} MT）、ES ${parsedEs.length} 筆、EG ${parsedEg.length} 筆\n• 統計期間已自動鎖定最新季度，且所有 PRICE 單價欄已完全剔除。`);
  } catch (err) {
    console.error("B-2 Excel 匯入失敗:", err);
    if (statusEl) statusEl.innerText = "❌ 匯入失敗：" + err.message;
    alert("❌ Excel 解析失敗：" + err.message);
  }
}

function getNormalizedB2OrderRows() {
  const map = {
    CR: Array.isArray(window.DB?.crOrders) ? window.DB.crOrders : [],
    ES: Array.isArray(window.DB?.esOrders) ? window.DB.esOrders : [],
    EG: Array.isArray(window.DB?.egOrders) ? window.DB.egOrders : []
  };
  const out = [];
  Object.entries(map).forEach(([prod, list]) => {
    list.forEach(r => {
      out.push(Object.assign({ product: prod }, r));
    });
  });
  return out;
}

function matchesB2RegionAndSubRegion(r) {
  if (!matchesGlobalFilter(r, `${r.region || ""} ${r.subRegion || ""}`)) return false;
  const sub = window.B2_STATE.selectedSubRegion || "ALL";
  if (sub === "ALL") return true;
  const combined = `${r.region || ""} ${r.subRegion || ""}`;
  return combined.includes(sub);
}

function setB2SubRegion(sub) {
  window.B2_STATE.selectedSubRegion = sub;
  renderOrdersView();
}

function toggleB2ProductFilter(prod) {
  const cur = window.B2_STATE.selectedProducts;
  if (cur.includes(prod)) {
    if (cur.length > 1) {
      window.B2_STATE.selectedProducts = cur.filter(p => p !== prod);
    }
  } else {
    window.B2_STATE.selectedProducts = [...cur, prod];
  }
  renderOrdersView();
}

function setB2TimeMode(mode) {
  window.B2_STATE.timeMode = mode;
  renderOrdersView();
}

function toggleB2HistoryCols() {
  window.B2_STATE.showHistoryCols = !window.B2_STATE.showHistoryCols;
  renderOrdersView();
}

function onB2CustomerSearchInput(val) {
  window.B2_STATE.customerSearch = String(val || "");
  renderB2AnalyticsDashboard();
}

function toggleB2CustomerChip(custName) {
  const cur = window.B2_STATE.selectedCustomers;
  if (cur.includes(custName)) {
    window.B2_STATE.selectedCustomers = cur.filter(c => c !== custName);
  } else {
    window.B2_STATE.selectedCustomers = [...cur, custName];
  }
  renderOrdersView();
}

function clearB2CustomerSelection() {
  window.B2_STATE.selectedCustomers = [];
  renderOrdersView();
}

function toggleB2ActiveChipOnly() {
  window.B2_STATE.onlyActiveChipCustomers = !window.B2_STATE.onlyActiveChipCustomers;
  renderB2AnalyticsDashboard();
}

function onB2QueryFilterChange() {
  const startEl = document.getElementById("b2-start-period");
  const endEl = document.getElementById("b2-end-period");
  const startMEl = document.getElementById("b2-start-month");
  const endMEl = document.getElementById("b2-end-month");
  const cmpFromEl = document.getElementById("b2-compare-from");
  const cmpToEl = document.getElementById("b2-compare-to");
  if (startEl) window.B2_STATE.startPeriod = startEl.value;
  if (endEl) window.B2_STATE.endPeriod = endEl.value;
  if (startMEl) window.B2_STATE.startMonth = startMEl.value;
  if (endMEl) window.B2_STATE.endMonth = endMEl.value;
  if (cmpFromEl) window.B2_STATE.compareFrom = cmpFromEl.value;
  if (cmpToEl) window.B2_STATE.compareTo = cmpToEl.value;
  renderOrdersView();
}

function resetB2QueryFilters() {
  window.B2_STATE.selectedProducts = ["CR"];
  window.B2_STATE.selectedSubRegion = "ALL";
  window.B2_STATE.selectedCustomers = [];
  window.B2_STATE.customerSearch = "";
  window.B2_STATE.timeMode = "QUARTER";
  detectAndApplyLatestB2Period(true);
  const searchBox = document.getElementById("b2-customer-search");
  if (searchBox) searchBox.value = "";
  renderOrdersView();
}

function getActiveTimeKeys() {
  if (window.B2_STATE.timeMode === "MONTH") {
    const mList = B2_CHRONO_ORDER.filter(p => !p.isQuarter);
    let i1 = mList.findIndex(p => p.key === window.B2_STATE.startMonth);
    let i2 = mList.findIndex(p => p.key === window.B2_STATE.endMonth);
    if (i1 === -1) i1 = 0;
    if (i2 === -1) i2 = mList.length - 1;
    if (i1 > i2) [i1, i2] = [i2, i1];
    return mList.slice(i1, i2 + 1).map(p => p.key);
  }
  const qList = B2_CHRONO_ORDER.filter(p => p.isQuarter);
  let i1 = qList.findIndex(p => p.key === window.B2_STATE.startPeriod);
  let i2 = qList.findIndex(p => p.key === window.B2_STATE.endPeriod);
  if (i1 === -1) i1 = 0;
  if (i2 === -1) i2 = qList.length - 1;
  if (i1 > i2) [i1, i2] = [i2, i1];
  return qList.slice(i1, i2 + 1).map(p => p.key);
}

function setProductTab(prod) {
  window.CURRENT_PRODUCT = prod;
  window.B2_STATE.selectedProducts = [prod];
  ["CR", "ES", "EG"].forEach(p => {
    const btn = document.getElementById("ptab-" + p);
    if (!btn) return;
    if (p === prod) {
      btn.classList.remove("prod-inactive");
      btn.classList.add("prod-active");
    } else {
      btn.classList.remove("prod-active");
      btn.classList.add("prod-inactive");
    }
  });
  renderOrdersView();
}

function renderB2SubRegionPills(containerId) {
  const bar = document.getElementById(containerId);
  if (!bar) return;
  const selSub = window.B2_STATE.selectedSubRegion;
  const subList = [
    { key: "ALL", label: "🌐 全部地區/國別" },
    { key: "歐洲", label: "🇪🇺 歐洲" },
    { key: "英國", label: "🇬🇧 英國" },
    { key: "美國", label: "🇺🇸 美國" },
    { key: "加拿大", label: "🇨🇦 加拿大" },
    { key: "巴西", label: "🇧🇷 巴西" },
    { key: "墨西哥", label: "🇲🇽 墨西哥" },
    { key: "印度", label: "🇮🇳 印度" },
    { key: "韓國", label: "🇰🇷 韓國" },
    { key: "其他", label: "🌏 其他" }
  ];
  bar.innerHTML = subList.map(s => {
    const act = selSub === s.key;
    return `<button type="button" onclick="setB2SubRegion('${s.key}')" class="px-2.5 py-1 rounded-full text-xs font-bold border transition ${act ? "bg-blue-900 text-white border-blue-900 shadow-sm" : "bg-white text-slate-700 border-slate-200 hover:bg-blue-50"}">${s.label}</button>`;
  }).join("");
}

function renderB2Charts(allProdRowsForChart, custRankList, activeTimeKeys) {
  if (typeof Chart === "undefined") return;

  // 1. 各國/地區接單佔比圓餅圖（依選定鋼種與期間統計全部地區分布）
  const regCanvas = document.getElementById("b2RegionChartCanvas");
  if (regCanvas) {
    const regTotals = new Map();
    allProdRowsForChart.forEach(r => {
      const mt = activeTimeKeys.reduce((acc, k) => acc + numVal(r[k]), 0);
      if (mt <= 0) return;
      const lbl = r.subRegion || r.region || "其他";
      regTotals.set(lbl, (regTotals.get(lbl) || 0) + mt);
    });
    const regEntries = Array.from(regTotals.entries()).sort((a, b) => b[1] - a[1]);
    if (b2RegionChartInstance) b2RegionChartInstance.destroy();
    b2RegionChartInstance = new Chart(regCanvas, {
      type: "doughnut",
      data: {
        labels: regEntries.length ? regEntries.map(e => e[0]) : ["無接單"],
        datasets: [{
          data: regEntries.length ? regEntries.map(e => e[1]) : [1],
          backgroundColor: ["#1e3a8a", "#0f766e", "#2563eb", "#d97706", "#7c3aed", "#059669", "#dc2626", "#64748b"],
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "right", labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : "0.0";
                return ` ${ctx.label}: ${Number(ctx.parsed).toLocaleString()} MT (${pct}%)`;
              }
            }
          }
        }
      }
    });
  }

  // 2. Top 10 客戶接單排行長條圖
  const custCanvas = document.getElementById("b2CustomerChartCanvas");
  if (custCanvas) {
    const top10 = custRankList.filter(c => c.total > 0).slice(0, 10);
    if (b2CustomerChartInstance) b2CustomerChartInstance.destroy();
    b2CustomerChartInstance = new Chart(custCanvas, {
      type: "bar",
      data: {
        labels: top10.length ? top10.map(c => `${c.customer} (${c.subRegion || c.region})`) : ["無接單"],
        datasets: [{
          label: "接單量 (MT)",
          data: top10.length ? top10.map(c => c.total) : [0],
          backgroundColor: "#1d4ed8",
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${Number(ctx.parsed.x).toLocaleString()} MT`
            }
          }
        },
        scales: {
          x: { ticks: { font: { size: 10 } } },
          y: { ticks: { font: { size: 11, weight: "bold" } } }
        }
      }
    });
  }
}

function renderB2AnalyticsDashboard() {
  detectAndApplyLatestB2Period(false);

  const allRows = getNormalizedB2OrderRows();
  const selProds = window.B2_STATE.selectedProducts;
  const selSub = window.B2_STATE.selectedSubRegion;

  // 1. 鋼種複選按鈕樣式
  ["CR", "ES", "EG"].forEach(p => {
    const btn = document.getElementById("b2-mprod-" + p);
    if (!btn) return;
    btn.className = selProds.includes(p)
      ? "px-3 py-1 rounded-lg text-xs font-bold bg-teal-700 text-white border border-teal-700 shadow-sm"
      : "px-3 py-1 rounded-lg text-xs font-bold bg-white text-slate-700 border border-slate-300 hover:bg-slate-100";
  });

  // 2. 上下雙向同步渲染國別/地區膠囊列
  renderB2SubRegionPills("b2-subregion-bar");
  renderB2SubRegionPills("b2-table-subregion-bar");

  // 3. 期間模式切換（季別 vs 月份）
  const qOptions = B2_CHRONO_ORDER.filter(p => p.isQuarter);
  const mOptions = B2_CHRONO_ORDER.filter(p => !p.isQuarter);
  const btnModeQ = document.getElementById("b2-tmode-QUARTER");
  const btnModeM = document.getElementById("b2-tmode-MONTH");
  const boxQ = document.getElementById("b2-quarter-range-box");
  const boxM = document.getElementById("b2-month-range-box");
  if (btnModeQ && btnModeM && boxQ && boxM) {
    if (window.B2_STATE.timeMode === "MONTH") {
      btnModeM.className = "px-2.5 py-1 rounded text-[11px] font-bold bg-blue-900 text-white";
      btnModeQ.className = "px-2.5 py-1 rounded text-[11px] font-semibold text-slate-600 hover:bg-slate-200";
      boxQ.classList.add("hidden");
      boxM.classList.remove("hidden");
    } else {
      btnModeQ.className = "px-2.5 py-1 rounded text-[11px] font-bold bg-blue-900 text-white";
      btnModeM.className = "px-2.5 py-1 rounded text-[11px] font-semibold text-slate-600 hover:bg-slate-200";
      boxM.classList.add("hidden");
      boxQ.classList.remove("hidden");
    }
  }

  const startSel = document.getElementById("b2-start-period");
  const endSel = document.getElementById("b2-end-period");
  const startMSel = document.getElementById("b2-start-month");
  const endMSel = document.getElementById("b2-end-month");
  const cmpFromSel = document.getElementById("b2-compare-from");
  const cmpToSel = document.getElementById("b2-compare-to");
  if (startSel && startSel.options.length === 0) {
    startSel.innerHTML = qOptions.map(q => `<option value="${q.key}">${q.label}</option>`).join("");
    endSel.innerHTML = qOptions.map(q => `<option value="${q.key}">${q.label}</option>`).join("");
    cmpFromSel.innerHTML = qOptions.map(q => `<option value="${q.key}">${q.label}</option>`).join("");
    cmpToSel.innerHTML = qOptions.map(q => `<option value="${q.key}">${q.label}</option>`).join("");
  }
  if (startMSel && startMSel.options.length === 0) {
    startMSel.innerHTML = mOptions.map(m => `<option value="${m.key}">${m.label}</option>`).join("");
    endMSel.innerHTML = mOptions.map(m => `<option value="${m.key}">${m.label}</option>`).join("");
  }
  if (startSel) startSel.value = window.B2_STATE.startPeriod;
  if (endSel) endSel.value = window.B2_STATE.endPeriod;
  if (startMSel) startMSel.value = window.B2_STATE.startMonth;
  if (endMSel) endMSel.value = window.B2_STATE.endMonth;
  if (cmpFromSel) cmpFromSel.value = window.B2_STATE.compareFrom;
  if (cmpToSel) cmpToSel.value = window.B2_STATE.compareTo;

  const activeTimeKeys = getActiveTimeKeys();
  const allProdOnlyRows = allRows.filter(r => selProds.includes(r.product));
  const prodRegionRows = allProdOnlyRows.filter(matchesB2RegionAndSubRegion);

  // 4. 客戶彙總排行（跨選定鋼種合併同客戶）
  const byCustMap = new Map();
  prodRegionRows.forEach(r => {
    const qty = activeTimeKeys.reduce((acc, k) => acc + numVal(r[k]), 0);
    const prevQty = numVal(r[window.B2_STATE.compareFrom]);
    const currQty = numVal(r[window.B2_STATE.compareTo]);
    const entry = byCustMap.get(r.customer) || {
      customer: r.customer,
      region: r.region,
      subRegion: r.subRegion,
      total: 0,
      prev: 0,
      curr: 0
    };
    entry.total += qty;
    entry.prev += prevQty;
    entry.curr += currQty;
    byCustMap.set(r.customer, entry);
  });

  const custRankList = Array.from(byCustMap.values()).sort((a, b) => b.total - a.total);
  const selCusts = window.B2_STATE.selectedCustomers;

  // 渲染已選客戶頂部標籤列 & 可搜尋點選膠囊清單
  const selectedTagsEl = document.getElementById("b2-selected-tags");
  if (selectedTagsEl) {
    if (selCusts.length === 0) {
      selectedTagsEl.innerHTML = `<span class="text-[11px] text-slate-400">目前未限定客戶（統計此區全部客戶，點擊下方膠囊可單選或多選）</span>`;
    } else {
      selectedTagsEl.innerHTML = selCusts.map(c =>
        `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-900 text-white">
          <span>${escapeHtml(c)}</span>
          <button type="button" onclick="toggleB2CustomerChip('${escapeHtml(c).replace(/'/g, "\\'")}')" class="hover:text-amber-300 font-black">&times;</button>
        </span>`
      ).join("") + `<button type="button" onclick="clearB2CustomerSelection()" class="text-[11px] text-rose-600 hover:underline font-bold ml-1">清除全部</button>`;
    }
  }

  const chipsBox = document.getElementById("b2-customer-chips");
  if (chipsBox) {
    const kw = window.B2_STATE.customerSearch.trim().toLowerCase();
    const visibleChips = custRankList.filter(item => {
      if (kw && !item.customer.toLowerCase().includes(kw) && !(item.subRegion || "").toLowerCase().includes(kw)) return false;
      if (window.B2_STATE.onlyActiveChipCustomers && item.total === 0 && !selCusts.includes(item.customer)) return false;
      return true;
    });
    chipsBox.innerHTML = visibleChips.map(item => {
      const isSel = selCusts.includes(item.customer);
      const badgeText = item.total > 0 ? `${item.total.toLocaleString()} MT` : "0";
      return `
        <button type="button" onclick="toggleB2CustomerChip('${escapeHtml(item.customer).replace(/'/g, "\\'")}')"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition ${isSel ? "bg-blue-900 text-white border-blue-900 shadow-sm" : "bg-white text-slate-700 border-slate-200 hover:border-blue-400 hover:bg-blue-50"}">
          <span class="text-[10px] ${isSel ? "text-blue-200" : "text-slate-400"}">${escapeHtml(item.subRegion || item.region || "")}</span>
          <span>${escapeHtml(item.customer)}</span>
          <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isSel ? "bg-blue-700 text-amber-200" : (item.total > 0 ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-400")}">${badgeText}</span>
        </button>
      `;
    }).join("") || `<span class="text-xs text-slate-400 p-2">無符合條件的客戶</span>`;
  }

  const marketTotalMt = prodRegionRows.reduce((sum, r) => sum + activeTimeKeys.reduce((acc, k) => acc + numVal(r[k]), 0), 0);
  const targetRows = selCusts.length > 0 ? prodRegionRows.filter(r => selCusts.includes(r.customer)) : prodRegionRows;
  const targetTotalMt = targetRows.reduce((sum, r) => sum + activeTimeKeys.reduce((acc, k) => acc + numVal(r[k]), 0), 0);

  const monthsCount = window.B2_STATE.timeMode === "MONTH" ? activeTimeKeys.length : activeTimeKeys.length * 3;
  const monthlyAvgMt = monthsCount > 0 ? Math.round(targetTotalMt / monthsCount) : 0;
  const sharePct = marketTotalMt > 0 ? ((targetTotalMt / marketTotalMt) * 100).toFixed(1) : "0.0";

  const top5 = custRankList.filter(c => c.total > 0).slice(0, 5);
  const top3Sum = top5.slice(0, 3).reduce((s, c) => s + c.total, 0);
  const cr3Pct = marketTotalMt > 0 ? ((top3Sum / marketTotalMt) * 100).toFixed(1) : "0.0";

  const stoppedList = custRankList.filter(c => c.prev > 0 && c.curr === 0).sort((a, b) => b.prev - a.prev);
  const growingList = custRankList.filter(c => c.curr > c.prev).sort((a, b) => (b.curr - b.prev) - (a.curr - a.prev));

  const kpiEl = document.getElementById("b2-query-kpis");
  if (kpiEl) {
    const subLabel = selSub === "ALL" ? "全遠國" : selSub;
    const custTitle = selCusts.length > 0 ? selCusts.join("、") : `${subLabel}全部客戶`;
    const labelMap = Object.fromEntries(B2_CHRONO_ORDER.map(p => [p.key, p.label]));
    const periodLabel = activeTimeKeys[0] === activeTimeKeys[activeTimeKeys.length - 1]
      ? (labelMap[activeTimeKeys[0]] || "")
      : `${labelMap[activeTimeKeys[0]] || ""} ~ ${labelMap[activeTimeKeys[activeTimeKeys.length - 1]] || ""}`;
    kpiEl.innerHTML = `
      <div class="p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-1">
        <div class="text-[11px] font-bold text-blue-800">🎯 ${escapeHtml(subLabel)}｜${escapeHtml(selProds.join("+"))} 累計接單</div>
        <div class="text-2xl font-black text-blue-950">${targetTotalMt.toLocaleString()} <span class="text-xs font-normal text-slate-600">MT</span></div>
        <div class="text-[11px] text-slate-600 truncate" title="${escapeHtml(custTitle)}">對象：${escapeHtml(custTitle)}（${periodLabel}）</div>
      </div>
      <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
        <div class="text-[11px] font-bold text-emerald-800">📊 佔該區比重 & 月均拉貨</div>
        <div class="text-2xl font-black text-emerald-900">${sharePct}% <span class="text-xs font-normal text-slate-600">（約 ${monthlyAvgMt.toLocaleString()} MT/月）</span></div>
        <div class="text-[11px] text-slate-600">${escapeHtml(subLabel)}總盤：${marketTotalMt.toLocaleString()} MT｜CR3 集中度：${cr3Pct}%</div>
      </div>
      <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
        <div class="text-[11px] font-bold text-amber-900">🏆 ${escapeHtml(subLabel)} Top 3 客戶</div>
        <div class="text-xs text-slate-800 space-y-0.5 pt-0.5">
          ${top5.slice(0, 3).map((c, i) => `<div class="flex justify-between"><span>${i + 1}. <b>${escapeHtml(c.customer)}</b></span><span class="font-mono font-bold">${c.total.toLocaleString()} MT</span></div>`).join("") || "<span class='text-slate-400'>無接單紀錄</span>"}
        </div>
      </div>
      <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
        <div class="text-[11px] font-bold text-rose-900">⚠️ 季比異動（${labelMap[window.B2_STATE.compareFrom] || ""} &rarr; ${labelMap[window.B2_STATE.compareTo] || ""}）</div>
        <div class="text-xs text-slate-700 leading-relaxed">
          <div>• <b>前期有單、本期掛零：</b>${stoppedList.length} 家${stoppedList.length ? `（如 ${escapeHtml(stoppedList[0].customer)} -${stoppedList[0].prev.toLocaleString()} MT）` : ""}</div>
          <div>• <b>季增放量成長：</b>${growingList.length} 家${growingList.length ? `（如 ${escapeHtml(growingList[0].customer)} +${(growingList[0].curr - growingList[0].prev).toLocaleString()} MT）` : ""}</div>
        </div>
      </div>
    `;
  }

  // 5. 渲染視覺化佔比圓餅圖與 Top 10 長條圖
  renderB2Charts(allProdOnlyRows, custRankList, activeTimeKeys);

  window.__LAST_B2_QUERY_SUMMARY__ = {
    subRegion: selSub === "ALL" ? "全遠國" : selSub,
    products: selProds.join("+"),
    customers: selCusts.length > 0 ? selCusts.join("、") : "全部客戶",
    periodRange: `${activeTimeKeys[0]} ~ ${activeTimeKeys[activeTimeKeys.length - 1]}`,
    totalMt: targetTotalMt,
    sharePct,
    monthlyAvgMt,
    top5
  };
}

function copyB2QuerySummary() {
  const s = window.__LAST_B2_QUERY_SUMMARY__;
  if (!s) return;
  const lines = [
    "【中貿國際 P15 | 遠國接單交叉統計摘要（純數量版）】",
    `• 地區/國別：${s.subRegion}｜鋼種：${s.products}`,
    `• 篩選客戶：${s.customers}`,
    `• 統計期間：${s.periodRange}`,
    `• 累計接單總量：${s.totalMt.toLocaleString()} MT（月均 ${s.monthlyAvgMt.toLocaleString()} MT｜佔比 ${s.sharePct}%）`,
    `• 前五大客戶：${s.top5.map((c, i) => `${i + 1}.${c.customer}(${c.total.toLocaleString()}MT)`).join("、") || "無"}`
  ];
  navigator.clipboard.writeText(lines.join("\n")).then(() => alert("已複製接單統計摘要，可直接貼入產銷會議或信件！")).catch(() => alert(lines.join("\n")));
}

function renderOrdersView() {
  renderB2AnalyticsDashboard();

  const prod = window.CURRENT_PRODUCT || "CR";
  const prodNames = { CR: "冷軋 (CR)", ES: "電磁鋼 (ES)", EG: "電鍍鋅 (EG)" };
  const orderKeyMap = { CR: "crOrders", ES: "esOrders", EG: "egOrders" };
  const subLabel = window.B2_STATE.selectedSubRegion === "ALL" ? "" : `【${window.B2_STATE.selectedSubRegion}】`;

  const titleEl = document.getElementById("orderTableTitle");
  if (titleEl) titleEl.innerText = `B-2 | P15 遠國${subLabel}${prodNames[prod]} 客戶別交期接單明細（MT）`;

  const histToggleBtn = document.getElementById("b2-toggle-history-btn");
  if (histToggleBtn) {
    histToggleBtn.innerText = window.B2_STATE.showHistoryCols
      ? "📁 收合歷史季別（鎖定 2027 Q1 ~ 2026 Q4 近期交期）"
      : "📂 展開歷史季別（2026 Q3 ~ Q1）";
  }

  const tsEl = document.getElementById("dataTimestampHint");
  const updatedDate = window.DB?.orderSummary?.updatedAt || window.DB?.lastUpdated || "";
  if (tsEl && updatedDate) {
    tsEl.innerText = `📅 接單統計基準日：${updatedDate}（最新交期 2027 Q1 排在最左側緊鄰客戶名稱，往右依序為 2026 Q4 以前）`;
  }

  const cardsEl = document.getElementById("orderSummaryCards");
  const summaryObj = window.DB?.orderSummary?.[prod];
  if (cardsEl && summaryObj) {
    const q4 = summaryObj.q4_2026 || {};
    const q1 = summaryObj.q1_2027 || {};
    cardsEl.innerHTML = `
      <div class="bg-white p-4 rounded-xl border border-indigo-200 shadow-sm space-y-1">
        <div class="text-xs font-bold text-indigo-800">🆕 2027 Q1 最新接單進度</div>
        <div class="flex items-baseline justify-between">
          <span class="text-2xl font-black text-indigo-950">${Number(q1.confirmed || 0).toLocaleString()} <span class="text-xs font-normal text-slate-500">/ ${Number(q1.planned || 0).toLocaleString()} MT</span></span>
          <span class="text-xs font-extrabold px-2 py-0.5 rounded bg-indigo-100 text-indigo-900">${q1.rate || "-"}</span>
        </div>
      </div>
      <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-1">
        <div class="text-xs font-bold text-slate-500">2026 Q4 接單達成率</div>
        <div class="flex items-baseline justify-between">
          <span class="text-2xl font-black text-blue-950">${Number(q4.confirmed || 0).toLocaleString()} <span class="text-xs font-normal text-slate-500">/ ${Number(q4.planned || 0).toLocaleString()} MT</span></span>
          <span class="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">${q4.rate || "-"}</span>
        </div>
      </div>
      <div class="bg-blue-50/70 p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-center">
        <div class="text-xs font-bold text-blue-950 mb-1">📌 接單與額度戰情重點</div>
        <div class="text-xs text-slate-700 leading-relaxed">${summaryObj.note || "-"}</div>
      </div>
    `;
  }

  const headEl = document.getElementById("orderTableHead");
  const bodyEl = document.getElementById("orderTableBody");
  const footEl = document.getElementById("orderTableFoot");
  if (!headEl || !bodyEl) return;

  const rawRows = Array.isArray(window.DB?.[orderKeyMap[prod]]) ? window.DB[orderKeyMap[prod]] : [];
  const hideZero = document.getElementById("onlyActiveOrders")?.checked || false;
  const selCusts = window.B2_STATE.selectedCustomers;

  if (rawRows.length === 0) {
    headEl.innerHTML = "";
    bodyEl.innerHTML = `<tr><td class="p-6 text-center text-xs text-slate-500">尚無 ${prodNames[prod]} 接單明細資料。</td></tr>`;
    if (footEl) footEl.innerHTML = "";
    return;
  }

  const colLabelMap = Object.fromEntries(B2_TABLE_COLS_NEWEST_FIRST.map(p => [p.key, p.label]));

  // 最新交期排在最靠近左側客戶名稱（2027 Q1 -> 27/2月 -> 27/3月 -> 27/4月 -> 2026 Q4 -> 27/1月 -> 26/12月 -> 26/11月 -> ...）
  const candidateMeta = window.B2_STATE.showHistoryCols
    ? B2_TABLE_COLS_NEWEST_FIRST
    : B2_TABLE_COLS_NEWEST_FIRST.filter(p => p.isRecent);

  const periodKeys = candidateMeta.map(p => p.key).filter(k =>
    k.startsWith("q") ? rawRows.some(r => r[k] !== undefined) : rawRows.some(r => numVal(r[k]) > 0)
  );
  const activeTimeKeys = getActiveTimeKeys();

  const filtered = rawRows.filter(r => {
    if (!matchesB2RegionAndSubRegion(r)) return false;
    if (selCusts.length > 0 && !selCusts.includes(r.customer)) return false;
    if (hideZero) {
      const sum = periodKeys.reduce((acc, k) => acc + numVal(r[k]), 0);
      if (sum === 0) return false;
    }
    return true;
  });

  headEl.innerHTML = `
    <tr class="bg-slate-100 text-slate-700 text-xs border-b border-slate-200">
      <th class="py-2.5 px-3 sticky left-0 bg-slate-100 z-10">區域</th>
      <th class="py-2.5 px-3">國家/地區</th>
      <th class="py-2.5 px-3">客戶名稱</th>
      ${periodKeys.map(k => `<th class="py-2.5 px-3 text-right ${k === "q1_2027" ? "font-extrabold text-indigo-950 bg-indigo-100/80" : (k.startsWith("q") ? "font-bold text-slate-900 bg-slate-200/60" : "text-slate-600")}">${colLabelMap[k] || k}</th>`).join("")}
      <th class="py-2.5 px-3 text-right bg-blue-50 font-bold text-blue-950">選定期間合計</th>
    </tr>
  `;

  const colTotals = {};
  periodKeys.forEach(k => colTotals[k] = 0);
  let grandTotal = 0;

  bodyEl.innerHTML = filtered.map(r => {
    let rowSelectedRangeSum = 0;
    activeTimeKeys.forEach(k => { rowSelectedRangeSum += numVal(r[k]); });
    const tds = periodKeys.map(k => {
      const val = numVal(r[k]);
      colTotals[k] += val;
      const isQ1_27 = k === "q1_2027";
      const isQuarter = k.startsWith("q");
      return `<td class="py-2 px-3 text-right font-mono text-xs ${isQ1_27 ? "font-extrabold text-indigo-950 bg-indigo-50/60" : (isQuarter ? "font-bold text-slate-900 bg-slate-50" : "text-slate-600")}">${val > 0 ? val.toLocaleString() : "-"}</td>`;
    }).join("");
    grandTotal += rowSelectedRangeSum;

    return `
      <tr class="hover:bg-blue-50/40">
        <td class="py-2 px-3 text-xs font-semibold text-slate-600">${escapeHtml(r.region || "-")}</td>
        <td class="py-2 px-3 text-xs text-slate-500">${escapeHtml(r.subRegion || "-")}</td>
        <td class="py-2 px-3 text-xs font-bold text-slate-900">${escapeHtml(r.customer || "-")}</td>
        ${tds}
        <td class="py-2 px-3 text-right font-mono text-xs font-bold bg-blue-50/70 text-blue-950">${rowSelectedRangeSum.toLocaleString()}</td>
      </tr>
    `;
  }).join("");

  if (footEl) {
    footEl.innerHTML = `
      <tr>
        <td class="py-2.5 px-3 text-xs" colspan="3">合計（${filtered.length} 筆）</td>
        ${periodKeys.map(k => `<td class="py-2.5 px-3 text-right font-mono text-xs ${k === "q1_2027" ? "bg-indigo-100 text-indigo-950" : ""}">${colTotals[k].toLocaleString()}</td>`).join("")}
        <td class="py-2.5 px-3 text-right font-mono text-xs bg-blue-100 text-blue-950">${grandTotal.toLocaleString()}</td>
      </tr>
    `;
  }
}

window.handleB2ExcelDragOver = handleB2ExcelDragOver;
window.handleB2ExcelDragLeave = handleB2ExcelDragLeave;
window.handleB2ExcelDrop = handleB2ExcelDrop;
window.handleB2ExcelSelect = handleB2ExcelSelect;
window.processB2OrdersExcelFile = processB2OrdersExcelFile;
window.setB2SubRegion = setB2SubRegion;
window.toggleB2ProductFilter = toggleB2ProductFilter;
window.setB2TimeMode = setB2TimeMode;
window.toggleB2HistoryCols = toggleB2HistoryCols;
window.applyB2PeriodPreset = applyB2PeriodPreset;
window.onB2CustomerSearchInput = onB2CustomerSearchInput;
window.toggleB2CustomerChip = toggleB2CustomerChip;
window.clearB2CustomerSelection = clearB2CustomerSelection;
window.toggleB2ActiveChipOnly = toggleB2ActiveChipOnly;
window.onB2QueryFilterChange = onB2QueryFilterChange;
window.resetB2QueryFilters = resetB2QueryFilters;
window.copyB2QuerySummary = copyB2QuerySummary;

// ==================== 5. B-4 跨市場客戶追蹤總表 ====================
window.B4_STATE = {
  oppType: "ALL",
  steelType: "ALL"
};

const B4_OPP_TYPES = [
  { id: "ALL",               label: "🌐 全部接單戰情",     badge: "全覽", color: "bg-slate-800 text-white" },
  { id: "QUOTE_WINDOW",      label: "🔥 立即報價／船期窗口", badge: "立即搶單", color: "bg-rose-600 text-white" },
  { id: "SPEC_SUBSTITUTION", label: "🔄 以冷代熱／對手缺口", badge: "轉單替代", color: "bg-emerald-700 text-white" },
  { id: "TECH_UNLOCK",       label: "🔬 技術認證／MTR解鎖", badge: "規格突破", color: "bg-indigo-700 text-white" },
  { id: "RISK_GUARDRAIL",    label: "🛡️ 配額／稅率／風控",   badge: "接單護城河", color: "bg-amber-700 text-white" }
];

const B4_STEEL_TYPES = [
  { id: "ALL",    label: "全部鋼種" },
  { id: "CR",     label: "冷軋 CR" },
  { id: "GI/EG",  label: "鍍面 GI/EG" },
  { id: "HR/PO",  label: "熱軋 HR/PO" },
  { id: "PLT",    label: "鋼板 PLT" },
  { id: "ES",     label: "電磁鋼 ES" },
  { id: "RC/EPD", label: "低碳 RC/EPD" }
];

function setB4Filter(key, val) {
  window.B4_STATE[key] = val;
  renderTrackers();
}

function resetB4Filters() {
  window.B4_STATE.oppType = "ALL";
  window.B4_STATE.steelType = "ALL";
  const sEl = document.getElementById("b4SearchInput");
  if (sEl) sEl.value = "";
  renderTrackers();
}

function enrichTrackerRuntime(t) {
  if (t.oppType && t.steelType) return t;
  const blob = `${t.title || ""} ${t.detail || ""} ${t.category || ""}`;
  let st = "CR";
  if (/RC60|EPD|低碳|綠鋼/.test(blob)) st = "RC/EPD";
  else if (/電磁鋼|ES|NGO|20CS1200|3B/.test(blob)) st = "ES";
  else if (/API 650|A514|AR200|AR225|350ET|鋼板|橋樑板|儲槽/.test(blob)) st = "PLT";
  else if (/EG|電鍍鋅|鍍鋅|G90|防火門|掉鋅粉|貼膜/.test(blob)) st = "GI/EG";
  else if (/熱軋|HR|酸洗|1B|小鋼胚/.test(blob)) st = "HR/PO";

  let ot = "QUOTE_WINDOW";
  if (/替代|SDI|鏽皮|缺口|以冷代熱|補位/.test(blob)) ot = "SPEC_SUBSTITUTION";
  else if (t.category === "產品規格" || /MTR|API 650|試製|試軋|塗油|掉鋅粉|色差|認證|試用報告|延伸至 3 吋|小鋼胚/.test(blob)) ot = "TECH_UNLOCK";
  else if (/控管|風控|配額|終裁|請願|CBAM|匯款|預售|信用風險/.test(blob)) ot = "RISK_GUARDRAIL";

  const vm = blob.match(/(\d[\d,\.~]*\s*(?:萬噸|萬 MT|MT\/年|MT\/月|噸\/年|噸\/月|MT|噸))/);
  return Object.assign({}, t, {
    oppType: t.oppType || ot,
    steelType: t.steelType || st,
    estVolume: t.estVolume || (vm ? vm[1] : "依專案/季配額"),
    winAngle: t.winAngle || "依據訪談掌握之客戶痛點與交期窗口，優先針對高附加價值規格進行報價切入。"
  });
}

function jumpToCustomerFromB4(custHint) {
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
  const clean = String(custHint || "").split("/")[0].split("(")[0].trim().toLowerCase();
  const idx = customers.findIndex(c => (c.name || "").toLowerCase().includes(clean) || clean.includes((c.name || "").toLowerCase().split("(")[0].trim()));
  if (idx >= 0) {
    openCustomerModal(idx);
  } else {
    switchView("customers");
    const sInput = document.getElementById("b1CustomerSearchInput");
    if (sInput) {
      sInput.value = String(custHint || "").split("/")[0].split("(")[0].trim();
      renderCustomers();
    }
  }
}

function copyB4ActionBrief() {
  const list = (Array.isArray(window.DB?.trackers) ? window.DB.trackers : []).map(enrichTrackerRuntime);
  const lines = [
    "【中貿國際 P15 | 跨市場出差商機與未來接單行動簡報】",
    ...list.slice(0, 15).map((t, i) => `${i + 1}. [${t.region}｜${t.customer}]（${t.steelType}｜規模：${t.estVolume}）\n   • 切入行動：${t.title}\n   • 接單優勢：${t.winAngle}`)
  ];
  navigator.clipboard.writeText(lines.join("\n")).then(() => alert("✅ 已複製跨市場接單行動簡報至剪貼簿！")).catch(() => alert(lines.join("\n")));
}

function renderTrackers() {
  const grid = document.getElementById("b4OpportunityGrid");
  if (!grid) return;

  const rawList = Array.isArray(window.DB?.trackers) ? window.DB.trackers : [];
  const allList = rawList.map(enrichTrackerRuntime).filter(t => matchesGlobalFilter(t, t.region || ""));

  const curOpp = window.B4_STATE.oppType || "ALL";
  const curSteel = window.B4_STATE.steelType || "ALL";
  const kw = (document.getElementById("b4SearchInput")?.value || "").trim().toLowerCase();

  const kpiEl = document.getElementById("b4OpportunityKpis");
  if (kpiEl) {
    const qWin = allList.filter(x => x.oppType === "QUOTE_WINDOW").length;
    const subCnt = allList.filter(x => x.oppType === "SPEC_SUBSTITUTION").length;
    const techCnt = allList.filter(x => x.oppType === "TECH_UNLOCK").length;
    const riskCnt = allList.filter(x => x.oppType === "RISK_GUARDRAIL").length;
    kpiEl.innerHTML = `
      <div onclick="setB4Filter('oppType', 'QUOTE_WINDOW')" class="cursor-pointer p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 hover:border-rose-400 transition">
        <div class="text-[11px] font-bold text-rose-800">🔥 立即報價／船期窗口</div>
        <div class="text-2xl font-black text-rose-950 mt-0.5">${qWin} <span class="text-xs font-semibold">案</span></div>
        <div class="text-[11px] text-slate-600 mt-1">已具明確交期與採購量，可直接報價搶單</div>
      </div>
      <div onclick="setB4Filter('oppType', 'SPEC_SUBSTITUTION')" class="cursor-pointer p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 hover:border-emerald-400 transition">
        <div class="text-[11px] font-bold text-emerald-800">🔄 以冷代熱／對手缺口替代</div>
        <div class="text-2xl font-black text-emerald-950 mt-0.5">${subCnt} <span class="text-xs font-semibold">案</span></div>
        <div class="text-[11px] text-slate-600 mt-1">CR 取代 P&O 破配額、SDI/CSI 瑕疵與延交轉單</div>
      </div>
      <div onclick="setB4Filter('oppType', 'TECH_UNLOCK')" class="cursor-pointer p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 hover:border-indigo-400 transition">
        <div class="text-[11px] font-bold text-indigo-800">🔬 技術認證／MTR 規格解鎖</div>
        <div class="text-2xl font-black text-indigo-950 mt-0.5">${techCnt} <span class="text-xs font-semibold">案</span></div>
        <div class="text-[11px] text-slate-600 mt-1">API 650 註記、A514 3吋、AR225、RC60 試製</div>
      </div>
      <div onclick="setB4Filter('oppType', 'RISK_GUARDRAIL')" class="cursor-pointer p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 hover:border-amber-400 transition">
        <div class="text-[11px] font-bold text-amber-800">🛡️ 配額／稅率／風控護城河</div>
        <div class="text-2xl font-black text-amber-950 mt-0.5">${riskCnt} <span class="text-xs font-semibold">案</span></div>
        <div class="text-[11px] text-slate-600 mt-1">歐盟 2.4 萬噸配額高值配置、美墨 Melt & Pour</div>
      </div>
    `;
  }

  const oppPillsEl = document.getElementById("b4OppTypePills");
  if (oppPillsEl) {
    oppPillsEl.innerHTML = B4_OPP_TYPES.map(op => {
      const cnt = op.id === "ALL" ? allList.length : allList.filter(x => x.oppType === op.id).length;
      const active = curOpp === op.id;
      return `<button type="button" onclick="setB4Filter('oppType', '${op.id}')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${active ? "bg-blue-900 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">${op.label} <span class="ml-1 px-1.5 py-0.2 rounded-full text-[10px] ${active ? "bg-blue-700 text-blue-100" : "bg-white text-slate-600"}">${cnt}</span></button>`;
    }).join("");
  }

  const steelPillsEl = document.getElementById("b4SteelTypePills");
  if (steelPillsEl) {
    steelPillsEl.innerHTML = B4_STEEL_TYPES.map(st => {
      const active = curSteel === st.id;
      return `<button type="button" onclick="setB4Filter('steelType', '${st.id}')" class="px-2.5 py-1 rounded-lg text-xs font-bold border transition ${active ? "bg-teal-700 text-white border-teal-700" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${st.label}</button>`;
    }).join("");
  }

  const filtered = allList.filter(t => {
    if (curOpp !== "ALL" && t.oppType !== curOpp) return false;
    if (curSteel !== "ALL" && t.steelType !== curSteel) return false;
    if (kw) {
      const tokens = kw.split(/\s+/).filter(Boolean);
      const blob = JSON.stringify(t).toLowerCase();
      if (!tokens.every(tok => blob.includes(tok))) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">目前篩選條件下無符合的接單戰情項目，請切換其他分類或點選「重設條件」。</div>`;
    return;
  }

  grid.innerHTML = filtered.map(t => {
    const meta = B4_OPP_TYPES.find(x => x.id === t.oppType) || B4_OPP_TYPES[1];
    const isEuOrUk = t.region === "歐洲" || t.region === "英國";
    const calcTarget = isEuOrUk ? "calc-eu" : "calc";
    const calcBtnLabel = isEuOrUk ? "🧮 A-2 歐洲試算" : "🧮 A-1 美加試算";

    return `
      <div class="bg-white p-4 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm flex flex-col justify-between space-y-3 text-xs">
        <div class="space-y-2">
          <div class="flex flex-wrap justify-between items-center gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded font-bold text-[11px] ${meta.color}">${meta.badge}</span>
              <span class="px-2 py-0.5 rounded bg-teal-50 text-teal-900 border border-teal-200 font-bold">${escapeHtml(t.steelType)}</span>
              <span class="font-extrabold text-slate-900">${escapeHtml(t.region || "")}｜${escapeHtml(t.customer || "")}</span>
            </div>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">📦 ${escapeHtml(t.estVolume || "-")}</span>
          </div>

          <div class="text-sm font-extrabold text-blue-950 leading-snug">${escapeHtml(t.title || "")}</div>
          <p class="text-slate-600 leading-relaxed">${escapeHtml(t.detail || "")}</p>

          <div class="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-950 leading-relaxed">
            <span class="font-extrabold text-emerald-900">🎯 接單切入點：</span>${escapeHtml(t.winAngle || "")}
          </div>
        </div>

        <div class="pt-2.5 border-t border-slate-100 flex flex-wrap justify-between items-center gap-2">
          <span class="text-[11px] text-slate-500 font-semibold">推進單位：<b>${escapeHtml(t.pic || "中貿 P15")}</b></span>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="jumpToCustomerFromB4('${escapeHtml((t.customer || "").replace(/'/g, ""))}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold transition">👤 客戶訪談</button>
            <button type="button" onclick="switchView('${calcTarget}')" class="px-2.5 py-1 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold transition">${calcBtnLabel}</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// ==================== 6. B-5 全球客戶、競爭鋼廠產能與物流輻射戰情地圖 ====================
let mapRadiusLayer = null;
let mapRouteLayer = null;
window.__B5_MARKER_REGISTRY__ = new Map();

window.__B5_COUNTRY_CODE__ = "ALL";

const B5_COUNTRY_META = {
  ALL: { label: "🌐 全部國家", center: [28.0, 10.0], zoom: 2, kw: [] },
  US:  { label: "🇺🇸 美國", center: [37.5, -96.0], zoom: 4, kw: ["美國", "usa", "california", "fontana", "los angeles", "texas", "houston", "savannah", "indiana", "arkansas", "michigan", "ohio", "kentucky"] },
  CA:  { label: "🇨🇦 加拿大", center: [51.5, -114.0], zoom: 5, kw: ["加拿大", "canada", "delta", "vancouver", "edmonton", "lethbridge", "ontario", "hamilton"] },
  MX:  { label: "🇲🇽 墨西哥", center: [23.6, -102.5], zoom: 5, kw: ["墨西哥", "mexico", "monterrey", "pesquería", "tsb"] },
  BR:  { label: "🇧🇷 巴西", center: [-14.2, -51.9], zoom: 4, kw: ["巴西", "brazil", "são paulo", "fortaleza", "manaus", "santa catarina", "volta redonda", "ipatinga"] },
  DE:  { label: "🇩🇪 德國", center: [51.2, 8.5], zoom: 6, kw: ["德國", "germany", "duisburg", "krefeld", "hagen", "bremen", "salzgitter", "ratingen", "essen"] },
  BE:  { label: "🇧🇪 比利時", center: [50.85, 4.35], zoom: 7, kw: ["比利時", "belgium", "gent", "antwerp", "oudenaarde"] },
  NL:  { label: "🇳🇱 荷蘭", center: [52.35, 5.2], zoom: 7, kw: ["荷蘭", "netherlands", "ijmuiden"] },
  IT:  { label: "🇮🇹 義大利", center: [43.5, 11.5], zoom: 6, kw: ["義大利", "italy", "milan"] },
  UK:  { label: "🇬🇧 英國", center: [52.6, -1.8], zoom: 6, kw: ["英國", "uk", "united kingdom", "wolverhampton", "birmingham", "manchester", "leicestershire", "bristol", "london", "wales", "port talbot"] },
  KR:  { label: "🇰🇷 韓國", center: [36.2, 127.8], zoom: 7, kw: ["韓國", "korea", "seoul", "busan", "yangsan", "gwangyang", "pohang", "dangjin"] },
  JP:  { label: "🇯🇵 日本", center: [35.6, 136.5], zoom: 6, kw: ["日本", "japan", "kimitsu", "nagoya", "fukuyama"] },
  VN:  { label: "🇻🇳 越南", center: [16.5, 107.0], zoom: 6, kw: ["越南", "vietnam", "ha tinh", "河靜", "dung quat", "榕桔", "vung ang", "永昂"] },
  IN:  { label: "🇮🇳 印度", center: [19.5, 78.0], zoom: 5, kw: ["印度", "india", "vijayanagar", "dolvi", "kalinganagar"] },
  ID:  { label: "🇮🇩 印尼", center: [-3.5, 113.0], zoom: 5, kw: ["印尼", "indonesia", "morowali", "cilegon", "dexin", "krakatau"] },
  MY:  { label: "🇲🇾 馬來西亞", center: [4.2, 102.5], zoom: 6, kw: ["馬來西亞", "malaysia", "kuantan", "kemaman"] },
  CN:  { label: "🇨🇳 中國大陸", center: [31.2, 118.5], zoom: 5, kw: ["中國", "china", "寶鋼", "baosteel", "上海", "湛江"] },
  ME:  { label: "🇸🇦 中東", center: [25.2, 51.5], zoom: 5, kw: ["中東", "沙烏地", "阿聯", "uae", "saudi", "dammam", "dubai"] }
};

function matchesB5Country(code, textBlob) {
  if (!code || code === "ALL") return true;
  const meta = B5_COUNTRY_META[code];
  if (!meta || !Array.isArray(meta.kw) || meta.kw.length === 0) return true;
  const low = String(textBlob || "").toLowerCase();
  return meta.kw.some(k => low.includes(k));
}

function setB5CountryFilter(code) {
  window.__B5_COUNTRY_CODE__ = code || "ALL";
  const sel = document.getElementById("b5CountryFilterSelect");
  if (sel && sel.value !== window.__B5_COUNTRY_CODE__) sel.value = window.__B5_COUNTRY_CODE__;
  const meta = B5_COUNTRY_META[window.__B5_COUNTRY_CODE__] || B5_COUNTRY_META.ALL;
  if (leafletMap && Array.isArray(meta.center)) {
    leafletMap.flyTo(meta.center, meta.zoom || 5, { duration: 0.7 });
  }
  renderMapMarkers();
}

function resetB5CountryFilter() {
  setB5CountryFilter("ALL");
}

window.__B5_TRIP_STOPS__ = [];

function getB5SteelMills() {
  if (Array.isArray(window.DB?.steelMills) && window.DB.steelMills.length > 0) return window.DB.steelMills;
  return Array.isArray(window.__EMBEDDED_DB__?.steelMills) ? window.__EMBEDDED_DB__.steelMills : [];
}

function getB5PortsWarehouses() {
  if (Array.isArray(window.DB?.portsWarehouses) && window.DB.portsWarehouses.length > 0) return window.DB.portsWarehouses;
  return Array.isArray(window.__EMBEDDED_DB__?.portsWarehouses) ? window.__EMBEDDED_DB__.portsWarehouses : [];
}

function createColoredDivIcon(bgColor, emojiChar, sizePx = 28) {
  return L.divIcon({
    className: "custom-b5-pin",
    html: `<div style="width:${sizePx}px;height:${sizePx}px;border-radius:9999px;background:${bgColor};color:#fff;display:flex;align-items:center;justify-content:center;font-size:${Math.round(sizePx * 0.5)}px;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.38);">${emojiChar}</div>`,
    iconSize: [sizePx, sizePx],
    iconAnchor: [sizePx / 2, sizePx / 2],
    popupAnchor: [0, -sizePx / 2]
  });
}

function getCustomerOrderVolumeMap() {
  const map = new Map();
  const addRows = (arr) => {
    (Array.isArray(arr) ? arr : []).forEach(r => {
      const sum = numVal(r.q1_2027) + numVal(r.q4_2026) + numVal(r.q3_2026) + numVal(r.q2_2026) + numVal(r.q1_2026);
      const key = String(r.customer || "").toLowerCase().trim();
      if (key) map.set(key, (map.get(key) || 0) + sum);
    });
  };
  addRows(window.DB?.crOrders);
  addRows(window.DB?.esOrders);
  addRows(window.DB?.egOrders);
  return map;
}

function initMap() {
  const mapEl = document.getElementById("map");
  if (!mapEl || typeof L === "undefined") return;
  if (!leafletMap) {
    leafletMap = L.map("map").setView([34.0, -15.0], 2);
    applyB5TileLayer(leafletMap, 0);
    mapMarkersLayer = L.layerGroup().addTo(leafletMap);
    mapRadiusLayer = L.layerGroup().addTo(leafletMap);
    mapRouteLayer = L.layerGroup().addTo(leafletMap);
  } else if (!leafletMap._b5TileLayer) {
    applyB5TileLayer(leafletMap, 0);
  }
  renderMapMarkers();
}

function renderMapMarkers() {
  if (!leafletMap || !mapMarkersLayer) return;
  mapMarkersLayer.clearLayers();
  window.__B5_MARKER_REGISTRY__.clear();

  const showCust = document.getElementById("layer-customers")?.checked !== false;
  const showMills = document.getElementById("layer-mills")?.checked !== false;
  const showPorts = document.getElementById("layer-ports")?.checked !== false;
  const bubbleMode = Boolean(document.getElementById("layer-bubble")?.checked);

  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
  const mills = getB5SteelMills();
  const ports = getB5PortsWarehouses();
  const volMap = getCustomerOrderVolumeMap();
  const seenCoords = {};

  const jitterCoord = (lat, lng) => {
    const key = `${lat.toFixed(2)}_${lng.toFixed(2)}`;
    const count = seenCoords[key] || 0;
    seenCoords[key] = count + 1;
    if (count > 0) {
      const angle = count * 1.15;
      lat += Math.sin(angle) * 0.055 * count;
      lng += Math.cos(angle) * 0.055 * count;
    }
    return [lat, lng];
  };

  let custRendered = 0;
  let millRendered = 0;
  let portRendered = 0;

  // 1. 渲染客戶據點
  const b5CountryCode = window.__B5_COUNTRY_CODE__ || "ALL";
  const b5FilterAllByCountry = document.getElementById("b5FilterAllLayersByCountry")?.checked !== false;
  const b5CountryBadge = document.getElementById("b5CountryActiveBadge");
  if (b5CountryBadge) {
    const cMeta = B5_COUNTRY_META[b5CountryCode] || B5_COUNTRY_META.ALL;
    b5CountryBadge.innerText = b5CountryCode === "ALL" ? "目前：全球視角" : `目前聚焦：${cMeta.label}`;
  }

  if (showCust) {
    customers.forEach((c, cIdx) => {
      if (b5CountryCode !== "ALL" && !matchesB5Country(b5CountryCode, `${c.country || ""} ${c.address || ""} ${c.name || ""}`)) return;
      let lat = parseFloat(c.lat);
      let lng = parseFloat(c.lng);
      if (isNaN(lat) || isNaN(lng)) return;
      [lat, lng] = jitterCoord(lat, lng);

      const cLow = (c.name || "").toLowerCase();
      let matchedMt = 0;
      volMap.forEach((mt, k) => { if (cLow.includes(k) || k.includes(cLow.split("(")[0].trim())) matchedMt += mt; });

      const sz = bubbleMode ? Math.min(46, Math.max(24, 22 + Math.round(matchedMt / 3500))) : 26;
      const icon = createColoredDivIcon("#1d4ed8", "🏢", sz);
      const marker = L.marker([lat, lng], { icon });
      const contacts = typeof getSortedContacts === "function" ? getSortedContacts(c) : [];
      const ctSummary = contacts.length > 0
        ? `<div style="margin-top:4px;padding:4px 6px;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;font-size:11px;color:#78350f;"><b>📇 聯絡人 (${contacts.length})：</b>${escapeHtml(contacts.slice(0, 2).map(x => `${x.name} (${x.title || ""})`).join("、"))}</div>`
        : "";

      marker.bindPopup(`
        <div style="min-width:230px;max-width:290px;">
          <div style="font-size:10px;color:#1e3a8a;font-weight:bold;">🔵 客戶據點｜${escapeHtml(c.region || "")} • ${escapeHtml(c.country || "")}</div>
          <div style="font-size:13px;font-weight:900;color:#0f172a;margin:2px 0;">${escapeHtml(c.name || "")}</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(c.address || "")}</div>
          ${matchedMt > 0 ? `<div style="font-size:11px;color:#1d4ed8;font-weight:bold;margin-top:3px;">📦 B-2 累計接單：${matchedMt.toLocaleString()} MT</div>` : ""}
          <div style="font-size:11px;color:#0f766e;margin-top:3px;">${escapeHtml(c.annualDemand || "")}</div>
          ${ctSummary}
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;">
            <button type="button" onclick="openCustomerModal(${cIdx})" style="padding:3px 7px;background:#1e3a8a;color:#fff;border:none;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">詳情</button>
            <button type="button" onclick="drawMapRadiusRings(${lat}, ${lng}, '${escapeHtml((c.name || "").replace(/'/g, ""))}')" style="padding:3px 7px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">⭕ 200/500km</button>
            <button type="button" onclick="addTripRouteStop('客戶', '${escapeHtml((c.name || "").replace(/'/g, ""))}', ${lat}, ${lng})" style="padding:3px 7px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">➕ 出差路線</button>
          </div>
        </div>
      `);
      marker.addTo(mapMarkersLayer);
      window.__B5_MARKER_REGISTRY__.set(`CUST_${cIdx}`, { marker, lat, lng, kind: "CUST", title: c.name, sub: `${c.country || ""}｜${c.type || "客戶"}`, isEaf: false });
      custRendered++;
    });
  }

  // 2. 渲染全球主要競爭鋼廠
  if (showMills) {
    mills.forEach((m, mIdx) => {
      if (b5CountryCode !== "ALL" && b5FilterAllByCountry && !matchesB5Country(b5CountryCode, `${m.country || ""} ${m.name || ""} ${m.group || ""}`)) return;
      let lat = parseFloat(m.lat);
      let lng = parseFloat(m.lng);
      if (isNaN(lat) || isNaN(lng)) return;
      [lat, lng] = jitterCoord(lat, lng);

      const procStr = String(m.process || "");
      const isEaf = procStr.toUpperCase().includes("EAF") || procStr.includes("電爐");
      const pinColor = isEaf ? "#ea580c" : "#be123c"; // 橘色=電爐, 深紅=一貫高爐/單軋
      const icon = createColoredDivIcon(pinColor, "🏭", 28);
      const marker = L.marker([lat, lng], { icon });

      marker.bindPopup(`
        <div style="min-width:240px;max-width:300px;">
          <div style="font-size:10px;color:${pinColor};font-weight:bold;">🏭 競爭鋼廠｜${escapeHtml(m.group || "")} (${escapeHtml(m.country || "")})</div>
          <div style="font-size:13px;font-weight:900;color:#0f172a;margin:2px 0;">${escapeHtml(m.name || "")}</div>
          <div style="display:inline-block;padding:1px 6px;border-radius:4px;background:${isEaf ? "#ffedd5" : "#ffe4e6"};color:${pinColor};font-size:10px;font-weight:bold;margin-bottom:4px;">製程：${escapeHtml(procStr || "鋼廠")}</div>
          <div style="font-size:11px;color:#1e293b;"><b>產能規模：</b>${escapeHtml(m.capacity || "-")}</div>
          ${m.products ? `<div style="font-size:11px;color:#334155;"><b>主力品項：</b>${escapeHtml(m.products)}</div>` : ""}
          ${m.note ? `<div style="margin-top:4px;padding:4px 6px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:5px;font-size:11px;color:#475569;">${escapeHtml(m.note)}</div>` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;">
            <button type="button" onclick="drawMapRadiusRings(${lat}, ${lng}, '${escapeHtml((m.name || "").replace(/'/g, ""))}')" style="padding:3px 7px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">⭕ 200/500km 輻射圈</button>
            <button type="button" onclick="addTripRouteStop('鋼廠', '${escapeHtml((m.name || "").replace(/'/g, ""))}', ${lat}, ${lng})" style="padding:3px 7px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">➕ 出差路線</button>
          </div>
        </div>
      `);
      marker.addTo(mapMarkersLayer);
      const isNewExp = Boolean(m.isNewExpansion);
      window.__B5_MARKER_REGISTRY__.set(`MILL_${mIdx}`, { marker, lat, lng, kind: "MILL", title: m.name, sub: `${m.group || ""}｜${procStr}`, isEaf, isNewExp });
      millRendered++;
    });
  }

  // 3. 渲染關鍵卸貨港與保稅倉
  if (showPorts) {
    ports.forEach((p, pIdx) => {
      if (b5CountryCode !== "ALL" && b5FilterAllByCountry && !matchesB5Country(b5CountryCode, `${p.country || ""} ${p.name || ""} ${p.freightNote || ""}`)) return;
      let lat = parseFloat(p.lat);
      let lng = parseFloat(p.lng);
      if (isNaN(lat) || isNaN(lng)) return;
      [lat, lng] = jitterCoord(lat, lng);

      const icon = createColoredDivIcon("#047857", "⚓", 27);
      const marker = L.marker([lat, lng], { icon });
      marker.bindPopup(`
        <div style="min-width:230px;max-width:290px;">
          <div style="font-size:10px;color:#047857;font-weight:bold;">⚓ ${escapeHtml(p.type || "卸貨港/保稅倉")}｜${escapeHtml(p.country || "")}</div>
          <div style="font-size:13px;font-weight:900;color:#0f172a;margin:2px 0;">${escapeHtml(p.name || "")}</div>
          <div style="font-size:11px;color:#334155;line-height:1.4;margin-top:3px;">${escapeHtml(p.freightNote || "")}</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;">
            <button type="button" onclick="drawMapRadiusRings(${lat}, ${lng}, '${escapeHtml((p.name || "").replace(/'/g, ""))}')" style="padding:3px 7px;background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">⭕ 200/500km 卡車/鐵路圈</button>
            <button type="button" onclick="addTripRouteStop('港口', '${escapeHtml((p.name || "").replace(/'/g, ""))}', ${lat}, ${lng})" style="padding:3px 7px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:5px;font-size:11px;font-weight:bold;cursor:pointer;">➕ 出差路線</button>
          </div>
        </div>
      `);
      marker.addTo(mapMarkersLayer);
      window.__B5_MARKER_REGISTRY__.set(`PORT_${pIdx}`, { marker, lat, lng, kind: "PORT", title: p.name, sub: `${p.country || ""}｜${p.type || ""}`, isEaf: false });
      portRendered++;
    });
  }

  const badge = document.getElementById("b5LayerSummaryBadge");
  if (badge) {
    badge.innerText = `已顯示：客戶 ${custRendered} 處 ｜ 競爭鋼廠 ${millRendered} 座 ｜ 港口/保稅倉 ${portRendered} 處`;
  }

  renderB5SidebarList();
}

function renderB5SidebarList() {
  const box = document.getElementById("b5SidebarList");
  if (!box) return;
  const typeFilter = document.getElementById("b5SidebarTypeFilter")?.value || "ALL";
  const kw = (document.getElementById("b5SidebarSearch")?.value || "").trim().toLowerCase();

  const items = [];
  window.__B5_MARKER_REGISTRY__.forEach((val, key) => {
    if (typeFilter === "MILL" && val.kind !== "MILL") return;
    if (typeFilter === "EAF" && !(val.kind === "MILL" && val.isEaf)) return;
    if (typeFilter === "NEW_EXP" && !(val.kind === "MILL" && val.isNewExp)) return;
    if (typeFilter === "CUST" && val.kind !== "CUST") return;
    if (typeFilter === "PORT" && val.kind !== "PORT") return;
    if (kw && !`${val.title} ${val.sub}`.toLowerCase().includes(kw)) return;
    items.push({ key, ...val });
  });

  box.innerHTML = items.map(it => {
    const tag = it.kind === "MILL"
      ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-bold ${it.isNewExp ? "bg-purple-100 text-purple-950" : (it.isEaf ? "bg-orange-100 text-orange-900" : "bg-rose-100 text-rose-900")}">${it.isNewExp ? "🆕擴產" : (it.isEaf ? "⚡電爐" : "🏭鋼廠")}</span>`
      : (it.kind === "PORT"
        ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-900">⚓港口</span>`
        : `<span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-blue-100 text-blue-900">🔵客戶</span>`);
    return `
      <div onclick="flyToB5Marker('${it.key}')" class="p-2 rounded-lg bg-white border border-slate-200 hover:border-blue-500 cursor-pointer transition">
        <div class="flex items-center gap-1.5">
          ${tag}
          <span class="font-bold text-slate-900 truncate">${escapeHtml(it.title || "")}</span>
        </div>
        <div class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(it.sub || "")}</div>
      </div>
    `;
  }).join("") || `<div class="p-4 text-center text-slate-400">無符合的據點或鋼廠</div>`;
}

function flyToB5Marker(key) {
  const entry = window.__B5_MARKER_REGISTRY__.get(key);
  if (!entry || !leafletMap) return;
  leafletMap.flyTo([entry.lat, entry.lng], 7, { duration: 0.8 });
  setTimeout(() => entry.marker.openPopup(), 450);
}

function drawMapRadiusRings(lat, lng, label) {
  if (!leafletMap || !mapRadiusLayer) return;
  mapRadiusLayer.clearLayers();
  L.circle([lat, lng], {
    radius: 200000,
    color: "#0284c7",
    weight: 2,
    fillColor: "#38bdf8",
    fillOpacity: 0.12
  }).bindTooltip(`${label}：200 km 卡車當日達半徑`).addTo(mapRadiusLayer);

  L.circle([lat, lng], {
    radius: 500000,
    color: "#6366f1",
    weight: 1.5,
    dashArray: "6, 6",
    fillColor: "#818cf8",
    fillOpacity: 0.06
  }).bindTooltip(`${label}：500 km 鐵路/駁船經濟輻射圈`).addTo(mapRadiusLayer);
}

function clearMapRadiusRings() {
  if (mapRadiusLayer) mapRadiusLayer.clearLayers();
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toggleTripRoutePanel() {
  const panel = document.getElementById("b5TripRoutePanel");
  if (!panel) return;
  panel.classList.toggle("hidden");
  renderTripRouteOverlay();
}

function addTripRouteStop(kind, name, lat, lng) {
  window.__B5_TRIP_STOPS__.push({ kind, name, lat: Number(lat), lng: Number(lng) });
  const panel = document.getElementById("b5TripRoutePanel");
  if (panel) panel.classList.remove("hidden");
  renderTripRouteOverlay();
}

function removeTripRouteStop(idx) {
  window.__B5_TRIP_STOPS__.splice(idx, 1);
  renderTripRouteOverlay();
}

function clearTripRoute() {
  window.__B5_TRIP_STOPS__ = [];
  renderTripRouteOverlay();
}

function renderTripRouteOverlay() {
  const stops = window.__B5_TRIP_STOPS__;
  const cntEl = document.getElementById("b5RouteCount");
  if (cntEl) cntEl.innerText = String(stops.length);

  if (mapRouteLayer) {
    mapRouteLayer.clearLayers();
    if (stops.length >= 2) {
      const latlngs = stops.map(s => [s.lat, s.lng]);
      L.polyline(latlngs, { color: "#d97706", weight: 3.5, dashArray: "8, 6" }).addTo(mapRouteLayer);
    }
  }

  const listEl = document.getElementById("b5TripRouteStopsList");
  if (!listEl) return;
  if (stops.length === 0) {
    listEl.innerHTML = `<span class="text-slate-500">尚未加入任何站點，請點選地圖上客戶、鋼廠或港口標記並按「➕ 出差路線」。</span>`;
    return;
  }

  let totalKm = 0;
  const chips = stops.map((s, i) => {
    let segStr = "";
    if (i > 0) {
      const dist = Math.round(haversineKm(stops[i - 1].lat, stops[i - 1].lng, s.lat, s.lng));
      totalKm += dist;
      segStr = `<span class="text-[11px] font-bold text-amber-800 mx-1">&rarr; (~${dist} km) &rarr;</span>`;
    }
    return `${segStr}<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-amber-300 font-bold text-slate-900">
      <span>${i + 1}. [${s.kind}] ${escapeHtml(s.name)}</span>
      <button type="button" onclick="removeTripRouteStop(${i})" class="text-rose-600 font-black ml-0.5">&times;</button>
    </span>`;
  }).join("");

  listEl.innerHTML = `<div class="flex flex-wrap items-center gap-y-1">${chips}</div>
    <div class="mt-1.5 text-[11px] font-bold text-amber-950">📏 串聯總直線距離：約 ${totalKm.toLocaleString()} km（預估陸路車程約 ${(totalKm * 1.22 / 85).toFixed(1)} 小時）</div>`;
}

function copyTripRouteSummary() {
  const stops = window.__B5_TRIP_STOPS__;
  if (stops.length === 0) {
    alert("請先加入至少一個出差拜訪站點！");
    return;
  }
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
  let totalKm = 0;
  const lines = ["【中貿國際 P15 | 出差拜訪動線與聯絡人備忘】"];
  stops.forEach((s, i) => {
    let distNote = "";
    if (i > 0) {
      const d = Math.round(haversineKm(stops[i - 1].lat, stops[i - 1].lng, s.lat, s.lng));
      totalKm += d;
      distNote = `（距前站約 ${d} km）`;
    }
    lines.push(`${i + 1}. [${s.kind}] ${s.name} ${distNote}`);
    if (s.kind === "客戶") {
      const matched = customers.find(c => (c.name || "").includes(s.name) || s.name.includes(c.name || ""));
      if (matched && Array.isArray(matched.contacts) && matched.contacts.length > 0) {
        lines.push(`   • 聯絡窗口：${matched.contacts.map(x => `${x.name} (${x.title || ""}${x.email ? ", " + x.email : ""})`).join("；")}`);
      }
    }
  });
  lines.push(`總直線距離：約 ${totalKm.toLocaleString()} km`);
  navigator.clipboard.writeText(lines.join("\n")).then(() => alert("✅ 已複製出差路線與聯絡窗口至剪貼簿！")).catch(() => alert(lines.join("\n")));
}

function focusMapRegion(code) {
  if (!leafletMap) initMap();
  if (!leafletMap) return;
  if (code === "ALL") leafletMap.setView([28.0, 10.0], 2);
  if (code === "NA") leafletMap.setView([39.5, -100.0], 4);
  if (code === "EU") leafletMap.setView([51.0, 4.5], 5);
  if (code === "ASIA") leafletMap.setView([34.5, 130.0], 5);
  if (code === "SEA") leafletMap.setView([12.0, 102.0], 4);
  if (code === "SA") leafletMap.setView([-16.0, -50.0], 4);
}

function openAddMillModal() {
  ["mill-name", "mill-group", "mill-country", "mill-process", "mill-capacity", "mill-lat", "mill-lng", "mill-note"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  openModal("addMillModal");
}

async function aiLookupSteelMillInfo() {
  const millName = (document.getElementById("mill-name")?.value || "").trim();
  if (!millName) {
    alert("⚠️ 請先在「鋼廠據點名稱」輸入鋼廠名稱（例如 Stegra Boden 或 Nippon Steel Nagoya）！");
    return;
  }
  const apiKey = typeof getLocalGeminiApiKey === "function" ? getLocalGeminiApiKey() : "";
  if (!apiKey) {
    alert("⚠️ 尚未設定本機 Gemini API Key！請先至「B-3 競品情報」設定您的 Key，或手動填寫下方欄位。");
    return;
  }
  const btn = document.getElementById("btnAiLookupMill");
  if (btn) btn.innerText = "⏳ AI 查詢中...";

  try {
    const { preferred } = await resolveAvailableGeminiModel(apiKey);
    const prompt = [
      `請提供全球鋼鐵廠「${millName}」的公開地理座標、煉鋼製程（BF-BOF 一貫高爐或 EAF 電爐）、扁平材（CR/HR/HDG/ES）年產能與產品線資訊。`,
      `請嚴格輸出純 JSON（不要包含 markdown），格式如下：`,
      `{"name":"完整英文與中文廠名","group":"所屬集團","region":"北美或歐洲或英國或韓國或中南美或其他","country":"國家中文名","process":"BF-BOF 一貫高爐 或 EAF 電爐","capacity":"扁平材年產能與主力品項","lat":0.0,"lng":0.0,"note":"產品特色與市場動態簡述"}`
    ].join("\n");

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(preferred)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
        })
      }
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const obj = JSON.parse(raw.replace(/```json/gi, "").replace(/```/g, "").trim());

    if (obj.name) document.getElementById("mill-name").value = obj.name;
    if (obj.group) document.getElementById("mill-group").value = obj.group;
    if (obj.region) document.getElementById("mill-region").value = obj.region;
    if (obj.country) document.getElementById("mill-country").value = obj.country;
    if (obj.process) document.getElementById("mill-process").value = obj.process;
    if (obj.capacity) document.getElementById("mill-capacity").value = obj.capacity;
    if (obj.lat) document.getElementById("mill-lat").value = obj.lat;
    if (obj.lng) document.getElementById("mill-lng").value = obj.lng;
    if (obj.note) document.getElementById("mill-note").value = obj.note;
  } catch (err) {
    alert("❌ AI 查詢鋼廠資訊失敗：" + err.message);
  } finally {
    if (btn) btn.innerText = "✨ AI 自動帶入產能與座標";
  }
}

async function saveNewSteelMill() {
  const name = (document.getElementById("mill-name")?.value || "").trim();
  const lat = parseFloat(document.getElementById("mill-lat")?.value || "");
  const lng = parseFloat(document.getElementById("mill-lng")?.value || "");
  if (!name || isNaN(lat) || isNaN(lng)) {
    alert("⚠️ 請填寫鋼廠據點名稱與有效經緯度座標！");
    return;
  }

  await ensureBaseDbLoadedBeforeMerge();
  if (!Array.isArray(window.DB.steelMills)) window.DB.steelMills = [...getB5SteelMills()];

  window.DB.steelMills.unshift({
    id: `MILL-${Date.now()}`,
    region: document.getElementById("mill-region")?.value || "北美",
    country: (document.getElementById("mill-country")?.value || "").trim(),
    group: (document.getElementById("mill-group")?.value || "").trim(),
    name,
    process: (document.getElementById("mill-process")?.value || "").trim(),
    lat,
    lng,
    capacity: (document.getElementById("mill-capacity")?.value || "").trim(),
    note: (document.getElementById("mill-note")?.value || "").trim()
  });

  saveDraftToLocal();
  renderMapMarkers();
  closeModal("addMillModal");
  if (leafletMap) leafletMap.flyTo([lat, lng], 7);
  alert(`✅ 已將鋼廠「${name}」加入 B-5 地圖圖層！\n💡 請記得點擊頂部「儲存並發布至 GitHub」永久保存。`);
}

// ==================== 7. C-2 歐盟配額帳務結算 ====================
function renderQuotas() {
  const container = document.getElementById("quotaContainer");
  if (!container) return;
  const quotas = Array.isArray(window.DB?.quotas) ? window.DB.quotas : [];
  if (quotas.length === 0) {
    container.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">尚無配額結算資料。</div>`;
    return;
  }

  container.innerHTML = quotas.map(q => `
    <div class="space-y-3">
      <div class="flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm font-bold text-blue-950">${escapeHtml(q.market || "歐盟配額結算")}</div>
        <span class="text-xs text-slate-500">更新日期：${escapeHtml(q.updatedAt || "-")}</span>
      </div>
      ${q.note ? `<p class="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3 rounded-xl font-medium">${escapeHtml(q.note)}</p>` : ""}
      <div class="overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="bg-slate-100 text-slate-700 border-b">
              <th class="py-2.5 px-4">額度類別</th>
              <th class="py-2.5 px-4">項目說明</th>
              <th class="py-2.5 px-4 text-right">核配 / 總額度</th>
              <th class="py-2.5 px-4 text-right">已使用 / 排隊量</th>
              <th class="py-2.5 px-4 text-right bg-emerald-50 font-bold text-emerald-900">剩餘可用空間</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 bg-white">
            ${(q.rows || []).map(r => `
              <tr class="hover:bg-slate-50">
                <td class="py-2.5 px-4 font-bold text-slate-800">${escapeHtml(r.cat || "-")}</td>
                <td class="py-2.5 px-4 text-slate-600">${escapeHtml(r.name || "-")}</td>
                <td class="py-2.5 px-4 text-right font-mono font-semibold">${escapeHtml(r.quota || "-")}</td>
                <td class="py-2.5 px-4 text-right font-mono text-slate-600">${escapeHtml(r.used || "-")}</td>
                <td class="py-2.5 px-4 text-right font-mono font-extrabold text-emerald-700 bg-emerald-50/50">${escapeHtml(r.remain || "-")}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `).join("");
}

// ==================== 8. Modals 與三道資料保護鎖 ====================
function openModal(id) {
  const el = document.getElementById(id);
  if (el) {
    el.classList.remove("hidden");
    el.classList.add("flex");
  }
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) {
    el.classList.add("hidden");
    el.classList.remove("flex");
  }
}

function saveDraftToLocal() {
  localStorage.setItem("p15_db_draft", JSON.stringify(window.DB));
  document.getElementById("publishBar")?.classList.remove("hidden");
}

function discardDraft() {
  if (confirm("確定要捨棄本機草稿，還原為 GitHub 線上版 data/db.json 嗎？")) {
    localStorage.removeItem("p15_db_draft");
    document.getElementById("publishBar")?.classList.add("hidden");
    loadDatabaseAndRender();
  }
}

function openPublishModal() {
  const saved = JSON.parse(localStorage.getItem("p15_gh_cfg") || "{}");
  if (saved.owner) document.getElementById("gh-owner").value = saved.owner;
  if (saved.repo) document.getElementById("gh-repo").value = saved.repo;
  if (saved.token) document.getElementById("gh-token").value = saved.token;
  openModal("publishModal");
}

async function ensureBaseDbLoadedBeforeMerge() {
  if (!Array.isArray(window.DB?.customers) || window.DB.customers.length === 0) {
    try {
      const res = await fetch(`./data/db.json?t=${Date.now()}`);
      if (res.ok) {
        const remoteDb = await res.json();
        window.DB = Object.assign({}, remoteDb, window.DB);
        if (Array.isArray(remoteDb.customers) && remoteDb.customers.length > 0) {
          window.DB.customers = remoteDb.customers;
        }
        if (Array.isArray(remoteDb.trackers) && (!window.DB.trackers || window.DB.trackers.length === 0)) {
          window.DB.trackers = remoteDb.trackers;
        }
      }
    } catch (e) {
      console.warn("預先讀取線上資料庫失敗:", e);
    }
  }
}

function deepMergeDatabases(remoteDb, localDb) {
  const base = JSON.parse(JSON.stringify(remoteDb || {}));
  const incoming = JSON.parse(JSON.stringify(localDb || {}));

  const mergedCustomers = Array.isArray(base.customers) ? [...base.customers] : [];
  if (Array.isArray(incoming.customers)) {
    incoming.customers.forEach(incC => {
      const existing = mergedCustomers.find(x =>
        (x.id && incC.id && x.id === incC.id) ||
        (x.name || "").trim().toLowerCase() === (incC.name || "").trim().toLowerCase()
      );
      if (existing) {
        const oldLogs = Array.isArray(existing.interactions) ? existing.interactions : [];
        const newLogs = Array.isArray(incC.interactions) ? incC.interactions : [];
        const filteredOld = oldLogs.filter(o => !newLogs.some(n => n.date === o.date && n.location === o.location));
        existing.interactions = [...newLogs, ...filteredOld];
        const oldContacts = Array.isArray(existing.contacts) ? existing.contacts : [];
        const newContacts = Array.isArray(incC.contacts) ? incC.contacts : [];
        if (newContacts.length > 0) {
          const mergedCt = [...oldContacts];
          newContacts.forEach(nc => {
            const idx = mergedCt.findIndex(oc =>
              (nc.email && oc.email && oc.email.toLowerCase() === nc.email.toLowerCase()) ||
              (oc.name || "").trim().toLowerCase() === (nc.name || "").trim().toLowerCase()
            );
            if (idx >= 0) mergedCt[idx] = Object.assign({}, mergedCt[idx], nc);
            else mergedCt.push(nc);
          });
          existing.contacts = mergedCt;
        }
        if (incC.latestSummary) existing.latestSummary = incC.latestSummary;
        if (incC.visitDate) existing.visitDate = incC.visitDate;
        if (incC.annualDemand) existing.annualDemand = incC.annualDemand;
        if (incC.type) existing.type = incC.type;
        if (Array.isArray(incC.orders) && incC.orders.length > 0) existing.orders = incC.orders;
      } else {
        mergedCustomers.unshift(incC);
      }
    });
  }
  base.customers = mergedCustomers;

  const mergedTrackers = Array.isArray(base.trackers) ? [...base.trackers] : [];
  if (Array.isArray(incoming.trackers)) {
    const seenTrk = new Set(mergedTrackers.map(t => t.id || t.title));
    incoming.trackers.slice().reverse().forEach(t => {
      const key = t.id || t.title;
      if (!seenTrk.has(key)) {
        mergedTrackers.unshift(t);
        seenTrk.add(key);
      }
    });
  }
  base.trackers = mergedTrackers;

  const mergedPolicies = Array.isArray(base.tradePolicies) ? [...base.tradePolicies] : [];
  if (Array.isArray(incoming.tradePolicies)) {
    incoming.tradePolicies.slice().reverse().forEach(tp => {
      const idx = mergedPolicies.findIndex(x => x.market === tp.market && x.issue === tp.issue);
      if (idx >= 0) mergedPolicies[idx] = tp;
      else mergedPolicies.unshift(tp);
    });
  }
  base.tradePolicies = mergedPolicies;

  const mergedComps = Array.isArray(base.competitors) ? [...base.competitors] : [];
  if (Array.isArray(incoming.competitors)) {
    incoming.competitors.slice().reverse().forEach(comp => {
      const idx = mergedComps.findIndex(x => x.mill === comp.mill && x.product === comp.product);
      if (idx >= 0) mergedComps[idx] = comp;
      else mergedComps.unshift(comp);
    });
  }
  base.competitors = mergedComps;

  const histMap = new Map();
  (Array.isArray(base.priceHistory) ? base.priceHistory : []).forEach(h => histMap.set(`${h.date}_${h.symbol}`, h));
  (Array.isArray(incoming.priceHistory) ? incoming.priceHistory : []).forEach(h => histMap.set(`${h.date}_${h.symbol}`, h));
  if (histMap.size > 0) {
    base.priceHistory = Array.from(histMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  const sumMap = new Map();
  (Array.isArray(base.marketSummaries) ? base.marketSummaries : []).forEach(s => sumMap.set(s.date, s));
  (Array.isArray(incoming.marketSummaries) ? incoming.marketSummaries : []).forEach(s => sumMap.set(s.date, s));
  if (sumMap.size > 0) {
    base.marketSummaries = Array.from(sumMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  }

  ["orderSummary", "crOrders", "esOrders", "egOrders", "quotas", "steelMills", "portsWarehouses"].forEach(k => {
    if (Array.isArray(incoming[k]) && incoming[k].length > 0) base[k] = incoming[k];
    else if (incoming[k] && typeof incoming[k] === "object" && !Array.isArray(incoming[k]) && Object.keys(incoming[k]).length > 0) {
      base[k] = incoming[k];
    }
  });

  if (incoming.marketUpdatedAt) base.marketUpdatedAt = incoming.marketUpdatedAt;
  if (incoming.marketSource) base.marketSource = incoming.marketSource;
  base.lastUpdated = new Date().toISOString().slice(0, 10);
  return base;
}

function downloadAutoBackupJson(dbObj) {
  try {
    const jsonStr = JSON.stringify(dbObj, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `db_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (e) {
    console.warn("自動下載本機備份失敗:", e);
  }
}

async function pushToGitHub() {
  const owner = document.getElementById("gh-owner").value.trim();
  const repo = document.getElementById("gh-repo").value.trim();
  const token = document.getElementById("gh-token").value.trim();
  const statusEl = document.getElementById("publishStatus");
  if (!owner || !repo || !token) {
    alert("請完整填寫 GitHub Owner、Repo 與 Token！");
    return;
  }
  localStorage.setItem("p15_gh_cfg", JSON.stringify({ owner, repo, token }));
  statusEl.innerText = "⏳ [保護鎖 1/3] 正在抓取 GitHub 線上最新版並執行安全合併...";

  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/data/db.json`;
    const getRes = await fetch(apiUrl, { headers: { Authorization: `token ${token}` } });
    let sha = undefined;
    let remoteDb = null;

    if (getRes.ok) {
      const info = await getRes.json();
      sha = info.sha;
      const decodedStr = decodeURIComponent(escape(atob(info.content.replace(/\n/g, ""))));
      remoteDb = JSON.parse(decodedStr);
    }

    const finalDb = remoteDb ? deepMergeDatabases(remoteDb, window.DB) : window.DB;

    if (remoteDb) {
      const oldCustLen = Array.isArray(remoteDb.customers) ? remoteDb.customers.length : 0;
      const newCustLen = Array.isArray(finalDb.customers) ? finalDb.customers.length : 0;
      const oldCrLen = Array.isArray(remoteDb.crOrders) ? remoteDb.crOrders.length : 0;
      const newCrLen = Array.isArray(finalDb.crOrders) ? finalDb.crOrders.length : 0;

      if (newCustLen < oldCustLen || newCrLen < oldCrLen) {
        statusEl.innerText = `🛑 已攔截發布：合併後資料筆數少於線上版（客戶 ${newCustLen} < ${oldCustLen}），已阻止覆蓋！`;
        alert(`🛑 資料保護鎖已攔截本次發布！\n\n偵測到準備寫入的資料筆數少於 GitHub 線上版：\n• 客戶數：${newCustLen} 筆（線上原為 ${oldCustLen} 筆）\n• 冷軋訂單：${newCrLen} 筆（線上原為 ${oldCrLen} 筆）\n\n系統已自動取消發布以保護您的既有資料。`);
        return;
      }
    }

    statusEl.innerText = "⏳ [保護鎖 2/3] 驗證通過（共 " + (finalDb.customers?.length || 0) + " 家客戶），正在下載本機備份並寫入 GitHub...";
    downloadAutoBackupJson(finalDb);

    window.DB = finalDb;
    const contentB64 = btoa(unescape(encodeURIComponent(JSON.stringify(finalDb, null, 2))));

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: { Authorization: `token ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `Safe merge update data/db.json (${finalDb.customers?.length || 0} customers)`,
        content: contentB64,
        sha
      })
    });
    if (!putRes.ok) throw new Error("GitHub API 回傳錯誤：" + putRes.status);

    localStorage.removeItem("p15_db_draft");
    document.getElementById("publishBar")?.classList.add("hidden");
    renderAllViews();
    statusEl.innerText = `✅ 安全發布成功！（已保留全部 ${finalDb.customers?.length || 0} 家客戶並自動下載備份檔）`;
    setTimeout(() => closeModal("publishModal"), 1500);
  } catch (err) {
    statusEl.innerText = "❌ 發布失敗：" + err.message;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const pwdInput = document.getElementById("loginPasswordInput");
  if (pwdInput) {
    pwdInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleLogin(e);
    });
  }
  const searchEl = document.getElementById("globalSearch");
  if (searchEl) {
    searchEl.addEventListener("input", () => renderAllViews());
  }
  checkStaleDataReminder();
  const ts = parseInt(localStorage.getItem("p15_auth_ts") || "0", 10);
  if (ts && (Date.now() - ts < 7 * 86400 * 1000)) {
    handleLogin();
  }
});

window.handleLogin = handleLogin;
window.logoutSystem = logoutSystem;
window.switchView = switchView;
window.setRegionFilter = setRegionFilter;
window.clearSearch = clearSearch;
window.setB1CountryFilter = setB1CountryFilter;
window.resetB1Filters = resetB1Filters;
window.setB1ViewMode = setB1ViewMode;
window.copySingleEmail = copySingleEmail;
window.copyCompanyEmails = copyCompanyEmails;
window.deleteCompanyContact = deleteCompanyContact;
window.exportContactsCsv = exportContactsCsv;
window.openBusinessCardModal = openBusinessCardModal;
window.handleBizCardDragOver = handleBizCardDragOver;
window.handleBizCardDragLeave = handleBizCardDragLeave;
window.handleBizCardDrop = handleBizCardDrop;
window.handleBizCardImageSelect = handleBizCardImageSelect;
window.addEmptyBizCardRow = addEmptyBizCardRow;
window.updatePendingBizCardField = updatePendingBizCardField;
window.removePendingBizCard = removePendingBizCard;
window.commitScannedBizCards = commitScannedBizCards;
window.renderCustomers = renderCustomers;
window.openCustomerModal = openCustomerModal;
window.toggleDeepAnalysis = toggleDeepAnalysis;
window.handleReportJsonDragOver = handleReportJsonDragOver;
window.handleReportJsonDragLeave = handleReportJsonDragLeave;
window.handleReportJsonDrop = handleReportJsonDrop;
window.handleReportJsonFileSelect = handleReportJsonFileSelect;
window.processReportJsonFiles = processReportJsonFiles;
window.processReportImport = processReportImport;
window.setProductTab = setProductTab;
window.renderOrdersView = renderOrdersView;
window.setB4Filter = setB4Filter;
window.resetB4Filters = resetB4Filters;
window.jumpToCustomerFromB4 = jumpToCustomerFromB4;
window.copyB4ActionBrief = copyB4ActionBrief;
window.renderTrackers = renderTrackers;
window.renderMapMarkers = renderMapMarkers;
window.renderB5SidebarList = renderB5SidebarList;
window.flyToB5Marker = flyToB5Marker;
window.drawMapRadiusRings = drawMapRadiusRings;
window.clearMapRadiusRings = clearMapRadiusRings;
window.toggleTripRoutePanel = toggleTripRoutePanel;
window.addTripRouteStop = addTripRouteStop;
window.removeTripRouteStop = removeTripRouteStop;
window.clearTripRoute = clearTripRoute;
window.copyTripRouteSummary = copyTripRouteSummary;
window.openAddMillModal = openAddMillModal;
window.aiLookupSteelMillInfo = aiLookupSteelMillInfo;
window.saveNewSteelMill = saveNewSteelMill;
window.setB5CountryFilter = setB5CountryFilter;
window.resetB5CountryFilter = resetB5CountryFilter;
window.focusMapRegion = focusMapRegion;
window.openModal = openModal;
window.closeModal = closeModal;
window.discardDraft = discardDraft;
window.openPublishModal = openPublishModal;
window.pushToGitHub = pushToGitHub;
window.dismissStaleBanner = dismissStaleBanner;
window.checkStaleDataReminder = checkStaleDataReminder;
