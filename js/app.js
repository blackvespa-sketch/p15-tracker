// js/app.js - V6.1 完整戰情主控引擎（100% 對齊真實 data/db.json 結構）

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
      console.warn("讀取 data/db.json 失敗:", err);
    }
  }

  renderAllViews();
}

function renderAllViews() {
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
    const realIndex = customers.indexOf(c);
    const typeBadge = c.type ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${c.type}</span>` : "";

    return `
      <div onclick="openCustomerModal(${realIndex})" class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 hover:shadow-md cursor-pointer transition flex flex-col justify-between space-y-3">
        <div>
          <div class="flex justify-between items-center gap-2">
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">${c.region || ""} • ${c.country || ""}</span>
              ${typeBadge}
            </div>
            <span class="text-[11px] text-slate-400">${c.visitDate || ""}</span>
          </div>
          <h3 class="text-base font-bold text-slate-900 mt-2">${c.name || "未命名客戶"}</h3>
          <p class="text-[11px] font-semibold text-teal-800 mt-1">${c.annualDemand || ""}</p>
          <p class="text-xs text-slate-600 mt-1.5 line-clamp-3 leading-relaxed">${c.latestSummary || "點擊檢視完整互動紀錄與歷史接單"}</p>
        </div>
        <div class="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600">
          ${latest
            ? `<div class="font-semibold text-blue-900">${latest.date || ""} ${latest.mode || ""}（${latest.location || ""}）</div><div class="truncate text-slate-500 mt-0.5">${latest.summary || ""}</div>`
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

  // 歷史接單小表 (y2024 ~ y2026)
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
                <td class="py-2 px-3 font-semibold">${o.product || "-"}</td>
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
    ? logs.map(l => `
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div class="flex flex-wrap justify-between items-center gap-2 text-xs font-bold text-blue-950">
            <span>${l.date || ""} ${l.mode || ""} ${l.location ? "＠ " + l.location : ""}</span>
            ${l.notebookUrl ? `<a href="${l.notebookUrl}" target="_blank" class="text-[11px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded hover:bg-indigo-200">📓 開啟 NotebookLM 筆記</a>` : ""}
          </div>
          ${l.participants ? `<div class="text-[11px] text-slate-500">與會人員：${l.participants}</div>` : ""}
          <p class="text-xs text-slate-800 leading-relaxed whitespace-pre-line">${l.summary || ""}</p>
        </div>
      `).join("")
    : `<p class="text-xs text-slate-400">尚無詳細互動紀錄。</p>`;

  document.getElementById("modalBody").innerHTML = `
    <div class="space-y-2 text-xs bg-blue-50/70 p-4 rounded-xl border border-blue-100">
      <div><span class="font-bold text-slate-700">規模與需求概況：</span><span class="text-teal-900 font-semibold">${c.annualDemand || "-"}</span></div>
      <div><span class="font-bold text-slate-700">最新戰情摘要：</span><span class="text-slate-800">${c.latestSummary || "-"}</span></div>
    </div>
    ${ordersHtml}
    <div class="space-y-2">
      <h4 class="text-xs font-bold text-slate-800 uppercase tracking-wider">互動與拜訪時間軸</h4>
      ${logsHtml}
    </div>
  `;
  openModal("customerModal");
}

function processReportImport() {
  const raw = document.getElementById("reportImportJson")?.value || "";
  try {
    const pkg = JSON.parse(raw);
    if (!window.DB.customers) window.DB.customers = [];
    if (Array.isArray(pkg.customers)) {
      pkg.customers.forEach(newC => {
        const existing = window.DB.customers.find(x => (x.name || "").toLowerCase() === (newC.name || "").toLowerCase());
        if (existing) {
          existing.interactions = [...(newC.interactions || []), ...(existing.interactions || [])];
          if (newC.latestSummary) existing.latestSummary = newC.latestSummary;
          if (newC.visitDate) existing.visitDate = newC.visitDate;
        } else {
          window.DB.customers.unshift(newC);
        }
      });
    }
    if (Array.isArray(pkg.trackers)) {
      window.DB.trackers = [...pkg.trackers, ...(window.DB.trackers || [])];
    }
    saveDraftToLocal();
    renderAllViews();
    closeModal("importReportModal");
    alert("✅ 已成功整併寫入本機草稿！請記得點擊上方「儲存並發布至 GitHub」永久保存。");
  } catch (e) {
    alert("JSON 格式錯誤，請確認貼上的內容完整無缺：\n" + e.message);
  }
}

// ==================== 4. B-2 遠國接單明細 (讀取 crOrders / esOrders / egOrders 與 orderSummary) ====================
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

  // 渲染上方 3 張摘要卡片 (讀取 orderSummary[prod])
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

  // 欄位中文對照表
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
  // 計算合計時排除細分月份 (nov_2026, dec_2026, jan_2027) 以免與季度重複加總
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

// ==================== 5. B-4 跨市場客戶追蹤總表 (讀取 trackers: title, detail, pic) ====================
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
        <td class="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">${t.region || ""}｜${t.customer || ""}</td>
        <td class="py-3 px-4 text-slate-600 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-medium">${t.category || "-"}</span></td>
        <td class="py-3 px-4">
          <div class="font-bold text-slate-900">${t.title || ""}</div>
          <div class="text-slate-600 mt-0.5 leading-relaxed">${t.detail || ""}</div>
        </td>
        <td class="py-3 px-4 text-slate-600 whitespace-nowrap">${t.pic || "P15"}</td>
        <td class="py-3 px-4 whitespace-nowrap"><span class="px-2.5 py-1 rounded font-bold ${badge}">${t.status || "待處理"}</span></td>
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
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(leafletMap);
    mapMarkersLayer = L.layerGroup().addTo(leafletMap);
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

    // 同一城市（如洛杉磯、Duisburg）自動微調散開避免重疊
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
        <div style="font-size:11px;color:#1e3a8a;font-weight:bold;">${c.region || ""} • ${c.country || ""}</div>
        <div style="font-size:13px;font-weight:bold;margin:2px 0;">${c.name || ""}</div>
        <div style="font-size:11px;color:#475569;">${c.address || ""}</div>
        <div style="font-size:11px;color:#0f766e;margin-top:4px;">${c.annualDemand || ""}</div>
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

// ==================== 7. C-2 歐盟配額帳務結算 (讀取 quotas[].rows) ====================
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
        <div class="text-sm font-bold text-blue-950">${q.market || "歐盟配額結算"}</div>
        <span class="text-xs text-slate-500">更新日期：${q.updatedAt || "-"}</span>
      </div>
      ${q.note ? `<p class="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3 rounded-xl font-medium">${q.note}</p>` : ""}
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
                <td class="py-2.5 px-4 font-bold text-slate-800">${r.cat || "-"}</td>
                <td class="py-2.5 px-4 text-slate-600">${r.name || "-"}</td>
                <td class="py-2.5 px-4 text-right font-mono font-semibold">${r.quota || "-"}</td>
                <td class="py-2.5 px-4 text-right font-mono text-slate-600">${r.used || "-"}</td>
                <td class="py-2.5 px-4 text-right font-mono font-extrabold text-emerald-700 bg-emerald-50/50">${r.remain || "-"}</td>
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
  const searchEl = document.getElementById("globalSearch");
  if (searchEl) {
    searchEl.addEventListener("input", () => renderAllViews());
  }
  const ts = parseInt(localStorage.getItem("p15_auth_ts") || "0", 10);
  if (ts && (Date.now() - ts < 7 * 86400 * 1000)) {
    handleLogin();
  }
});
