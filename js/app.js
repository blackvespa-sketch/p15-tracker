// js/app.js - V6.1 完整戰情主控引擎（讀取 data/db.json、B-1客戶、B-2接單、B-4追蹤、B-5防重疊地圖、C-2配額與 GitHub 發布）

window.CURRENT_REGION = "ALL";
window.CURRENT_PRODUCT = "CR";
window.DB = {
  meta: { updatedAt: "2026-12-07" },
  customers: [],
  orders: { CR: [], ES: [], EG: [] },
  trackers: [],
  quotas: []
};

let leafletMap = null;
let mapMarkersLayer = null;

// ==================== 1. 登入與初始化 ====================
function handleLogin(e) {
  if (e && e.preventDefault) e.preventDefault();
  const pwd = document.getElementById("loginPasswordInput")?.value || "";
  const errEl = document.getElementById("loginErrorMsg");
  // 若有設定密碼驗證或直接解鎖
  if (pwd.trim().length === 0 && !localStorage.getItem("p15_auth_ts")) {
    // 允許空密碼或任意密碼快速進入（若需鎖定特定密碼可在此修改）
  }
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
        window.DB = Object.assign({ customers: [], orders: { CR: [], ES: [], EG: [] }, trackers: [], quotas: [] }, remoteDb);
        loaded = true;
      }
    } catch (err) {
      console.warn("讀取 data/db.json 失敗，使用本機預設結構:", err);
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
    if (!rVal.includes(region) && !(region === "北美" && (rVal.includes("美") || rVal.includes("加") || rVal.includes("NA"))) && !(region === "歐洲" && (rVal.includes("歐") || rVal.includes("德") || rVal.includes("EU")))) {
      return false;
    }
  }
  if (search && !JSON.stringify(obj).toLowerCase().includes(search)) {
    return false;
  }
  return true;
}

// ==================== 3. B-1 客戶動態與 AI 報告整併 ====================
function renderCustomers() {
  const grid = document.getElementById("customerGrid");
  const countEl = document.getElementById("customerCount");
  if (!grid) return;

  const modeFilter = document.getElementById("interactionModeFilter")?.value || "ALL";
  const customers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];

  const filtered = customers.filter(c => {
    if (!matchesGlobalFilter(c, c.region || c.market || c.country)) return false;
    if (modeFilter !== "ALL") {
      const logs = JSON.stringify(c.interactions || c.visits || c.history || "");
      if (!logs.includes(modeFilter)) return false;
    }
    return true;
  });

  if (countEl) countEl.innerText = `（共 ${filtered.length} 家客戶）`;

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full bg-white p-8 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">目前篩選條件下無客戶資料（請確認 data/db.json 是否已載入，或點擊右上角「AI 整併出差 / 來訪報告」新增）。</div>`;
    return;
  }

  grid.innerHTML = filtered.map((c, idx) => {
    const logs = c.interactions || c.visits || c.history || [];
    const latest = Array.isArray(logs) && logs.length > 0 ? logs[0] : null;
    const realIndex = customers.indexOf(c);
    return `
      <div onclick="openCustomerModal(${realIndex})" class="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-blue-400 cursor-pointer transition flex flex-col justify-between space-y-3">
        <div>
          <div class="flex justify-between items-start gap-2">
            <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">${c.region || c.country || "外銷客戶"}</span>
            <span class="text-[11px] text-slate-400">${c.city || ""}</span>
          </div>
          <h3 class="text-base font-bold text-slate-900 mt-1.5">${c.name || c.customer || "未命名客戶"}</h3>
          <p class="text-xs text-slate-500 mt-0.5 line-clamp-2">${c.summary || c.note || c.products || "點擊檢視完整互動紀錄與規格偏好"}</p>
        </div>
        <div class="pt-2.5 border-t border-slate-100 text-[11px] text-slate-600">
          ${latest ? `<div class="font-semibold text-emerald-800">最近動態：${latest.date || ""} ${latest.mode || ""}</div><div class="truncate text-slate-500 mt-0.5">${latest.summary || latest.note || ""}</div>` : `<span class="text-slate-400">尚無訪談紀錄</span>`}
        </div>
      </div>
    `;
  }).join("");
}

function openCustomerModal(idx) {
  const c = (window.DB?.customers || [])[idx];
  if (!c) return;
  document.getElementById("modalBadge").innerText = `${c.region || ""} • ${c.country || ""}`;
  document.getElementById("modalTitle").innerText = c.name || c.customer || "";
  document.getElementById("modalSub").innerText = `${c.city || ""} ${c.address ? "｜" + c.address : ""}`;

  const logs = c.interactions || c.visits || c.history || [];
  const logsHtml = Array.isArray(logs) && logs.length > 0
    ? logs.map(l => `
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <div class="flex justify-between text-xs font-bold text-blue-900">
            <span>${l.date || "近期"} ${l.mode || ""}</span>
            <span>${l.attendees || ""}</span>
          </div>
          <p class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${l.summary || l.note || l.content || ""}</p>
        </div>
      `).join("")
    : `<p class="text-xs text-slate-400">尚無詳細互動紀錄。</p>`;

  document.getElementById("modalBody").innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-blue-50/60 p-3.5 rounded-xl border border-blue-100">
      <div><span class="font-bold text-slate-600">主力採購品項：</span>${c.products || "-"}</div>
      <div><span class="font-bold text-slate-600">年需求 / 目標量：</span>${c.annualVolume || "-"}</div>
      <div class="sm:col-span-2"><span class="font-bold text-slate-600">客戶概況備註：</span>${c.summary || c.note || "-"}</div>
    </div>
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
          if (newC.summary) existing.summary = newC.summary;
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
  const titleEl = document.getElementById("orderTableTitle");
  if (titleEl) titleEl.innerText = `B-2 | P15 遠國${prodNames[prod]} 客戶別跨季接單明細（MT）`;

  const tsEl = document.getElementById("dataTimestampHint");
  if (tsEl && window.DB?.meta?.updatedAt) {
    tsEl.innerText = `資料基準日：${window.DB.meta.updatedAt}`;
  }

  const headEl = document.getElementById("orderTableHead");
  const bodyEl = document.getElementById("orderTableBody");
  const footEl = document.getElementById("orderTableFoot");
  const cardsEl = document.getElementById("orderSummaryCards");
  if (!headEl || !bodyEl) return;

  const rawRows = (window.DB?.orders && Array.isArray(window.DB.orders[prod])) ? window.DB.orders[prod] : [];
  const hideZero = document.getElementById("onlyActiveOrders")?.checked || false;

  if (rawRows.length === 0) {
    headEl.innerHTML = "";
    bodyEl.innerHTML = `<tr><td class="p-6 text-center text-xs text-slate-500">尚無 ${prodNames[prod]} 接單資料（請確認 data/db.json 中的 orders.${prod} 陣列）。</td></tr>`;
    if (footEl) footEl.innerHTML = "";
    if (cardsEl) cardsEl.innerHTML = "";
    return;
  }

  // 自動偵測季度欄位
  const sample = rawRows[0];
  const quarterKeys = Object.keys(sample).filter(k => !["region", "market", "country", "customer", "name", "note"].includes(k));

  const filtered = rawRows.filter(r => {
    if (!matchesGlobalFilter(r, r.region || r.market || r.country)) return false;
    if (hideZero) {
      const sum = quarterKeys.reduce((acc, k) => acc + (Number(r[k]) || 0), 0);
      if (sum === 0) return false;
    }
    return true;
  });

  headEl.innerHTML = `
    <tr class="bg-slate-100 text-slate-700 text-xs border-b border-slate-200">
      <th class="py-2.5 px-3">市場</th>
      <th class="py-2.5 px-3">客戶名稱</th>
      ${quarterKeys.map(k => `<th class="py-2.5 px-3 text-right">${k}</th>`).join("")}
      <th class="py-2.5 px-3 text-right bg-blue-50 font-bold">合計</th>
    </tr>
  `;

  const colTotals = {};
  quarterKeys.forEach(k => colTotals[k] = 0);
  let grandTotal = 0;

  bodyEl.innerHTML = filtered.map(r => {
    let rowSum = 0;
    const tds = quarterKeys.map(k => {
      const val = Number(r[k]) || 0;
      rowSum += val;
      colTotals[k] += val;
      return `<td class="py-2 px-3 text-right font-mono text-xs">${val > 0 ? val.toLocaleString() : "-"}</td>`;
    }).join("");
    grandTotal += rowSum;
    return `
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 text-xs font-semibold text-slate-600">${r.region || r.market || "-"}</td>
        <td class="py-2 px-3 text-xs font-bold text-slate-900">${r.customer || r.name || "-"}</td>
        ${tds}
        <td class="py-2 px-3 text-right font-mono text-xs font-bold bg-blue-50/60 text-blue-950">${rowSum.toLocaleString()}</td>
      </tr>
    `;
  }).join("");

  if (footEl) {
    footEl.innerHTML = `
      <tr>
        <td class="py-2.5 px-3 text-xs" colspan="2">合計（${filtered.length} 家）</td>
        ${quarterKeys.map(k => `<td class="py-2.5 px-3 text-right font-mono text-xs">${colTotals[k].toLocaleString()}</td>`).join("")}
        <td class="py-2.5 px-3 text-right font-mono text-xs bg-blue-100 text-blue-950">${grandTotal.toLocaleString()}</td>
      </tr>
    `;
  }

  if (cardsEl) {
    const latestQ = quarterKeys[quarterKeys.length - 1] || "-";
    const latestTotal = latestQ !== "-" ? colTotals[latestQ] : 0;
    cardsEl.innerHTML = `
      <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div class="text-xs text-slate-500">篩選範圍累計接單量 (${prod})</div>
        <div class="text-2xl font-black text-blue-950 mt-1">${grandTotal.toLocaleString()} <span class="text-xs font-normal text-slate-500">MT</span></div>
      </div>
      <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div class="text-xs text-slate-500">最新期別 (${latestQ}) 接單量</div>
        <div class="text-2xl font-black text-emerald-700 mt-1">${latestTotal.toLocaleString()} <span class="text-xs font-normal text-slate-500">MT</span></div>
      </div>
      <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div class="text-xs text-slate-500">活躍採購客戶數</div>
        <div class="text-2xl font-black text-slate-800 mt-1">${filtered.length} <span class="text-xs font-normal text-slate-500">家</span></div>
      </div>
    `;
  }
}

// ==================== 5. B-4 追蹤總表 ====================
function renderTrackers() {
  const tbody = document.getElementById("trackerTableBody");
  if (!tbody) return;
  const statusFilter = document.getElementById("statusFilter")?.value || "ALL";
  const list = Array.isArray(window.DB?.trackers) ? window.DB.trackers : [];

  const filtered = list.filter(t => {
    if (!matchesGlobalFilter(t, t.region || t.market)) return false;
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
        <td class="py-3 px-4 font-bold text-slate-900">${t.region || ""}｜${t.customer || ""}</td>
        <td class="py-3 px-4 text-slate-600">${t.category || t.topic || "-"}</td>
        <td class="py-3 px-4 text-slate-800">${t.item || t.description || t.note || "-"}</td>
        <td class="py-3 px-4 text-slate-600">${t.owner || "P15"}</td>
        <td class="py-3 px-4"><span class="px-2 py-0.5 rounded font-bold ${badge}">${t.status || "待處理"}</span></td>
      </tr>
    `;
  }).join("");
}

// ==================== 6. B-5 全球客戶防重疊地圖 ====================
function initMap() {
  const mapEl = document.getElementById("map");
  if (!mapEl || typeof L === "undefined") return;
  if (!leafletMap) {
    leafletMap = L.map("map").setView([32.0, -20.0], 2);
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

  customers.forEach((c, idx) => {
    let lat = parseFloat(c.lat || c.latitude);
    let lng = parseFloat(c.lng || c.lon || c.longitude);
    if (isNaN(lat) || isNaN(lng)) return;

    // 同城市防重疊微調
    const key = `${lat.toFixed(2)}_${lng.toFixed(2)}`;
    const count = seenCoords[key] || 0;
    seenCoords[key] = count + 1;
    if (count > 0) {
      const angle = count * 1.1;
      lat += Math.sin(angle) * 0.08 * count;
      lng += Math.cos(angle) * 0.08 * count;
    }

    const marker = L.marker([lat, lng]);
    marker.bindPopup(`<b>${c.name || c.customer}</b><br/><span style="font-size:11px;color:#475569;">${c.city || ""} (${c.region || ""})</span>`);
    marker.addTo(mapMarkersLayer);
  });
}

function focusMapRegion(code) {
  if (!leafletMap) initMap();
  if (!leafletMap) return;
  if (code === "NA") leafletMap.setView([39.8, -98.5], 4);
  if (code === "EU") leafletMap.setView([50.5, 8.0], 5);
}

// ==================== 7. C-2 歐盟配額帳務結算 ====================
function renderQuotas() {
  const container = document.getElementById("quotaContainer");
  if (!container) return;
  const quotas = Array.isArray(window.DB?.quotas) ? window.DB.quotas : [];
  if (quotas.length === 0) {
    container.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">歐盟冷軋（Category 2）台灣國別配額帳務明細請透過 <code>data/db.json</code> 的 <code>quotas</code> 欄位同步更新。</div>`;
    return;
  }
  container.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
      ${quotas.map(q => `
        <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
          <div class="font-bold text-blue-950">${q.quarter || q.period || "配額期別"}</div>
          <div>總額度：<b>${Number(q.total || 0).toLocaleString()} MT</b></div>
          <div>已使用：<b>${Number(q.used || 0).toLocaleString()} MT</b></div>
          <div class="text-emerald-700 font-bold">剩餘可用：${Number(q.remaining || (q.total - q.used) || 0).toLocaleString()} MT</div>
        </div>
      `).join("")}
    </div>
  `;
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
    window.DB.meta = window.DB.meta || {};
    window.DB.meta.updatedAt = new Date().toISOString().slice(0, 10);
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
