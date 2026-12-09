// js/app.js - V6.16 全模組拖曳上傳整併 + B-5 穩定底圖備援 + 逾 2 天未更新提醒 + 雙層視圖版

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
    name: "CartoDB Positron (Fallback)",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    options: { attribution: "&copy; OpenStreetMap &copy; CARTO", subdomains: "abcd", maxZoom: 19 }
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
  const draftRaw = localStorage.getItem("p15_db_draft");
  let loaded = false;

  if (draftRaw) {
    try {
      window.DB = JSON.parse(draftRaw);
      document.getElementById("publishBar")?.classList.remove("hidden");
      loaded = true;
    } catch (e) {}
  }

  if (!loaded) {
    try {
      const res = await fetch(`./data/db.json?t=${Date.now()}`);
      if (res.ok) {
        const remoteDb = await res.json();
        window.DB = Object.assign({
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
        }, remoteDb);
        loaded = true;
      }
    } catch (err) {
      console.warn("讀取 data/db.json 失敗，改用內嵌基準資料庫:", err);
    }
    if (!loaded && window.__EMBEDDED_DB__) {
      window.DB = Object.assign({
        lastUpdated: "", orderSummary: {}, crOrders: [], esOrders: [], egOrders: [],
        customers: [], trackers: [], quotas: [], competitors: [], tradePolicies: []
      }, JSON.parse(JSON.stringify(window.__EMBEDDED_DB__)));
      loaded = true;
    }
  }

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

function renderCustomers() {
  const grid = document.getElementById("customerGrid");
  const countEl = document.getElementById("customerCount");
  if (!grid) return;

  const modeFilter = document.getElementById("interactionModeFilter")?.value || "ALL";
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];

  const filtered = customers.filter(c => {
    if (!matchesGlobalFilter(c, `${c.region || ""} ${c.country || ""}`)) return false;
    if (modeFilter !== "ALL") {
      const logs = JSON.stringify(c.interactions || []);
      if (!logs.includes(modeFilter)) return false;
    }
    return true;
  });

  if (countEl) countEl.innerText = `（共 ${filtered.length} 家客戶）`;

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">目前篩選條件下無符合的客戶資料。</div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const logs = Array.isArray(c.interactions) ? c.interactions : [];
    const latest = logs.length > 0 ? logs[0] : null;
    const hasDeep = logs.some(l => l && l.deepAnalysis);
    const realIndex = customers.indexOf(c);
    const typeBadge = c.type ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${escapeHtml(c.type)}</span>` : "";
    const deepBadge = hasDeep ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">🔍 含深入分析</span>` : "";

    return `
      <div onclick="openCustomerModal(${realIndex})" class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 hover:shadow-md cursor-pointer transition flex flex-col justify-between space-y-3">
        <div>
          <div class="flex justify-between items-center gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">${escapeHtml(c.region || "")} • ${escapeHtml(c.country || "")}</span>
              ${typeBadge}
              ${deepBadge}
            </div>
            <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(c.visitDate || "")}</span>
          </div>
          <h3 class="text-base font-bold text-slate-900 mt-2">${escapeHtml(c.name || "未命名客戶")}</h3>
          <p class="text-[11px] font-semibold text-teal-800 mt-1">${escapeHtml(c.annualDemand || "")}</p>
          <p class="text-xs text-slate-600 mt-1.5 line-clamp-3 leading-relaxed">${escapeHtml(c.latestSummary || "點擊檢視精簡摘要與深入分析")}</p>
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
    ${ordersHtml}
    <div class="space-y-2">
      <h4 class="text-xs font-bold text-slate-800 uppercase tracking-wider">互動與拜訪時間軸（支援摘要＋深入分析展開）</h4>
      ${logsHtml}
    </div>
  `;
  openModal("customerModal");
}

// ==================== V6.10 NotebookLM 情報包自動轉譯器 ====================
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
  if (statusEl) statusEl.innerText = "⏳ 正在讀取並整併情報包檔案...";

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
    if (statusEl) statusEl.innerText = `✅ 已整併 ${fileNames.join("、")}`;
    closeModal("importReportModal");
    alert(`✅ 已自動拖曳整併寫入本機草稿！\n• 匯入檔案：${fileNames.join("、")}\n• 更新內容：${allStats.join("、")}\n\n💡 請點擊頂部「儲存並發布至 GitHub」永久保存至線上平台。`);
  } catch (err) {
    if (statusEl) statusEl.innerText = "❌ 檔案解析失敗";
    alert("❌ JSON 檔案解析失敗，請確認檔案格式正確：\n" + err.message);
  }
}

function processReportImport() {
  const raw = document.getElementById("reportImportJson")?.value || "";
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
    alert(`✅ 已自動分發寫入本機草稿！\n• 更新模組：${stats.join("、")}\n\n💡 請點擊頂部「儲存並發布至 GitHub」永久保存至線上平台。`);
  } catch (e) {
    alert("JSON 格式錯誤，請確認貼上的內容完整無缺：\n" + e.message);
  }
}

// ==================== 4. B-2 遠國接單明細 ====================
function setProductTab(prod) {
  window.CURRENT_PRODUCT = prod;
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

function renderOrdersView() {
  const prod = window.CURRENT_PRODUCT || "CR";
  const prodNames = { CR: "冷軋 (CR)", ES: "電磁鋼 (ES)", EG: "電鍍鋅 (EG)" };
  const orderKeyMap = { CR: "crOrders", ES: "esOrders", EG: "egOrders" };

  const titleEl = document.getElementById("orderTableTitle");
  if (titleEl) titleEl.innerText = `B-2 | P15 遠國${prodNames[prod]} 客戶別跨季接單明細（MT）`;

  const tsEl = document.getElementById("dataTimestampHint");
  const updatedDate = window.DB?.orderSummary?.updatedAt || window.DB?.lastUpdated || "";
  if (tsEl && updatedDate) {
    tsEl.innerText = `📅 接單統計基準日：${updatedDate}`;
  }

  const cardsEl = document.getElementById("orderSummaryCards");
  const summaryObj = window.DB?.orderSummary?.[prod];
  if (cardsEl && summaryObj) {
    const q4 = summaryObj.q4_2026 || {};
    const q1 = summaryObj.q1_2027 || {};
    cardsEl.innerHTML = `
      <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-1">
        <div class="text-xs font-bold text-slate-500">2026 Q4 接單達成率</div>
        <div class="flex items-baseline justify-between">
          <span class="text-2xl font-black text-blue-950">${Number(q4.confirmed || 0).toLocaleString()} <span class="text-xs font-normal text-slate-500">/ ${Number(q4.planned || 0).toLocaleString()} MT</span></span>
          <span class="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">${q4.rate || "-"}</span>
        </div>
      </div>
      <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-1">
        <div class="text-xs font-bold text-slate-500">2027 Q1 預排與已確認量</div>
        <div class="flex items-baseline justify-between">
          <span class="text-2xl font-black text-indigo-900">${Number(q1.confirmed || 0).toLocaleString()} <span class="text-xs font-normal text-slate-500">/ ${Number(q1.planned || 0).toLocaleString()} MT</span></span>
          <span class="text-xs font-extrabold px-2 py-0.5 rounded bg-amber-100 text-amber-800">${q1.rate || "-"}</span>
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

  if (rawRows.length === 0) {
    headEl.innerHTML = "";
    bodyEl.innerHTML = `<tr><td class="p-6 text-center text-xs text-slate-500">尚無 ${prodNames[prod]} 接單明細資料。</td></tr>`;
    if (footEl) footEl.innerHTML = "";
    return;
  }

  const colLabelMap = {
    q1_2026: "2026 Q1",
    q2_2026: "2026 Q2",
    q3_2026: "2026 Q3",
    q4_2026: "2026 Q4",
    nov_2026: "11月",
    dec_2026: "12月",
    jan_2027: "2027/1月",
    q1_2027: "2027 Q1"
  };

  const sample = rawRows[0];
  const periodKeys = Object.keys(sample).filter(k => !["region", "subRegion", "customer", "name", "note"].includes(k));
  const quarterOnlyKeys = periodKeys.filter(k => k.startsWith("q"));

  const filtered = rawRows.filter(r => {
    if (!matchesGlobalFilter(r, `${r.region || ""} ${r.subRegion || ""}`)) return false;
    if (hideZero) {
      const sum = periodKeys.reduce((acc, k) => acc + (Number(r[k]) || 0), 0);
      if (sum === 0) return false;
    }
    return true;
  });

  headEl.innerHTML = `
    <tr class="bg-slate-100 text-slate-700 text-xs border-b border-slate-200">
      <th class="py-2.5 px-3">區域</th>
      <th class="py-2.5 px-3">國家/地區</th>
      <th class="py-2.5 px-3">客戶名稱</th>
      ${periodKeys.map(k => `<th class="py-2.5 px-3 text-right ${k.startsWith('q') ? 'font-bold text-slate-900' : 'text-slate-500 bg-slate-50'}">${colLabelMap[k] || k}</th>`).join("")}
      <th class="py-2.5 px-3 text-right bg-blue-50 font-bold text-blue-950">各季合計</th>
    </tr>
  `;

  const colTotals = {};
  periodKeys.forEach(k => colTotals[k] = 0);
  let grandTotal = 0;

  bodyEl.innerHTML = filtered.map(r => {
    let rowQuarterSum = 0;
    const tds = periodKeys.map(k => {
      const val = Number(r[k]) || 0;
      if (quarterOnlyKeys.includes(k)) rowQuarterSum += val;
      colTotals[k] += val;
      const isSubMonth = !k.startsWith("q");
      return `<td class="py-2 px-3 text-right font-mono text-xs ${isSubMonth ? 'text-slate-500 bg-slate-50/50' : 'font-semibold text-slate-800'}">${val > 0 ? val.toLocaleString() : "-"}</td>`;
    }).join("");
    grandTotal += rowQuarterSum;

    return `
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 text-xs font-semibold text-slate-600">${r.region || "-"}</td>
        <td class="py-2 px-3 text-xs text-slate-500">${r.subRegion || "-"}</td>
        <td class="py-2 px-3 text-xs font-bold text-slate-900">${r.customer || "-"}</td>
        ${tds}
        <td class="py-2 px-3 text-right font-mono text-xs font-bold bg-blue-50/70 text-blue-950">${rowQuarterSum.toLocaleString()}</td>
      </tr>
    `;
  }).join("");

  if (footEl) {
    footEl.innerHTML = `
      <tr>
        <td class="py-2.5 px-3 text-xs" colspan="3">合計（${filtered.length} 筆）</td>
        ${periodKeys.map(k => `<td class="py-2.5 px-3 text-right font-mono text-xs">${colTotals[k].toLocaleString()}</td>`).join("")}
        <td class="py-2.5 px-3 text-right font-mono text-xs bg-blue-100 text-blue-950">${grandTotal.toLocaleString()}</td>
      </tr>
    `;
  }
}

// ==================== 5. B-4 跨市場客戶追蹤總表 ====================
function renderTrackers() {
  const tbody = document.getElementById("trackerTableBody");
  if (!tbody) return;
  const statusFilter = document.getElementById("statusFilter")?.value || "ALL";
  const list = Array.isArray(window.DB?.trackers) ? window.DB.trackers : [];

  const filtered = list.filter(t => {
    if (!matchesGlobalFilter(t, t.region || "")) return false;
    if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-xs text-slate-500">目前無符合條件的追蹤事項。</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(t => {
    const badge = t.status === "已完成" ? "bg-emerald-100 text-emerald-800" : (t.status === "進行中" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800");
    return `
      <tr class="hover:bg-slate-50 text-xs">
        <td class="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">${escapeHtml(t.region || "")}｜${escapeHtml(t.customer || "")}</td>
        <td class="py-3 px-4 text-slate-600 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-medium">${escapeHtml(t.category || "-")}</span></td>
        <td class="py-3 px-4">
          <div class="font-bold text-slate-900">${escapeHtml(t.title || "")}</div>
          <div class="text-slate-600 mt-0.5 leading-relaxed">${escapeHtml(t.detail || "")}</div>
        </td>
        <td class="py-3 px-4 text-slate-600 whitespace-nowrap">${escapeHtml(t.pic || "P15")}</td>
        <td class="py-3 px-4 whitespace-nowrap"><span class="px-2.5 py-1 rounded font-bold ${badge}">${escapeHtml(t.status || "待處理")}</span></td>
      </tr>
    `;
  }).join("");
}

// ==================== 6. B-5 全球客戶防重疊地圖 ====================
function initMap() {
  const mapEl = document.getElementById("map");
  if (!mapEl || typeof L === "undefined") return;
  if (!leafletMap) {
    leafletMap = L.map("map").setView([36.0, -15.0], 2);
    applyB5TileLayer(leafletMap, 0);
    mapMarkersLayer = L.layerGroup().addTo(leafletMap);
  } else if (!leafletMap._b5TileLayer) {
    applyB5TileLayer(leafletMap, 0);
  }
  renderMapMarkers();
}

function renderMapMarkers() {
  if (!leafletMap || !mapMarkersLayer) return;
  mapMarkersLayer.clearLayers();
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
  const seenCoords = {};

  customers.forEach(c => {
    let lat = parseFloat(c.lat);
    let lng = parseFloat(c.lng);
    if (isNaN(lat) || isNaN(lng)) return;

    const key = `${lat.toFixed(2)}_${lng.toFixed(2)}`;
    const count = seenCoords[key] || 0;
    seenCoords[key] = count + 1;
    if (count > 0) {
      const angle = count * 1.15;
      lat += Math.sin(angle) * 0.06 * count;
      lng += Math.cos(angle) * 0.06 * count;
    }

    const marker = L.marker([lat, lng]);
    marker.bindPopup(`
      <div style="min-width:180px;">
        <div style="font-size:11px;color:#1e3a8a;font-weight:bold;">${escapeHtml(c.region || "")} • ${escapeHtml(c.country || "")}</div>
        <div style="font-size:13px;font-weight:bold;margin:2px 0;">${escapeHtml(c.name || "")}</div>
        <div style="font-size:11px;color:#475569;">${escapeHtml(c.address || "")}</div>
        <div style="font-size:11px;color:#0f766e;margin-top:4px;">${escapeHtml(c.annualDemand || "")}</div>
      </div>
    `);
    marker.addTo(mapMarkersLayer);
  });
}

function focusMapRegion(code) {
  if (!leafletMap) initMap();
  if (!leafletMap) return;
  if (code === "NA") leafletMap.setView([38.5, -102.0], 4);
  if (code === "EU") leafletMap.setView([50.5, 4.0], 5);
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

// ==================== 8. Modals 與 GitHub 發布 ====================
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
  statusEl.innerText = "⏳ 正在取得檔案 SHA 並寫入 GitHub...";

  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/data/db.json`;
    const getRes = await fetch(apiUrl, { headers: { Authorization: `token ${token}` } });
    let sha = undefined;
    if (getRes.ok) {
      const info = await getRes.json();
      sha = info.sha;
    }
    window.DB.lastUpdated = new Date().toISOString().slice(0, 10);
    const contentB64 = btoa(unescape(encodeURIComponent(JSON.stringify(window.DB, null, 2))));

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: { Authorization: `token ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Update data/db.json via P15 Dashboard", content: contentB64, sha })
    });
    if (!putRes.ok) throw new Error("GitHub API 回傳錯誤：" + putRes.status);

    localStorage.removeItem("p15_db_draft");
    document.getElementById("publishBar")?.classList.add("hidden");
    statusEl.innerText = "✅ 發布成功！約 1 分鐘後線上版同步更新。";
    setTimeout(() => closeModal("publishModal"), 1200);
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

// ==================== 9. 三道資料不遺失保護鎖 (V6.16) ====================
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

  ["orderSummary", "crOrders", "esOrders", "egOrders", "quotas"].forEach(k => {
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

processReportJsonFiles = async function(fileList) {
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
};

processReportImport = async function() {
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
};

pushToGitHub = async function() {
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
        alert(`🛑 資料保護鎖已攔截本次發布！\n\n偵測到準備寫入的資料筆數少於 GitHub 線上版：\n• 客戶數：${newCustLen} 筆（線上原為 ${oldCustLen} 筆）\n• 冷軋訂單：${newCrLen} 筆（線上原為 ${oldCrLen} 筆）\n\n系統已自動取消發布以保護您的既有資料。建議點擊黃色橫條的「還原為線上版」重新載入完整資料。`);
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
};

window.handleLogin = handleLogin;
window.logoutSystem = logoutSystem;
window.switchView = switchView;
window.setRegionFilter = setRegionFilter;
window.clearSearch = clearSearch;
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
window.renderTrackers = renderTrackers;
window.focusMapRegion = focusMapRegion;
window.openModal = openModal;
window.closeModal = closeModal;
window.discardDraft = discardDraft;
window.openPublishModal = openPublishModal;
window.pushToGitHub = pushToGitHub;
window.dismissStaleBanner = dismissStaleBanner;
window.checkStaleDataReminder = checkStaleDataReminder;
