// js/intel-barriers.js - V6.4 全球行情自動化匯入 (B-3 支援 Fastmarkets PDF 上傳自動擷取 CR/HR/HDG＋單位換算) 與各國貿易壁壘庫 (C-1)

const DEFAULT_FAST_PRICES = [
  { region: "北美", country: "美國", mill: "US Midwest (Fastmarkets)", product: "CR Coil", price: "$1,764 / MT ($80/cwt)", note: "週漲 +$1/cwt (+1.27%)，美廠供給緊俏交期拉長至 Q1" },
  { region: "歐洲", country: "歐陸", mill: "N. Europe Ex-Works (Fastmarkets)", product: "CR Coil", price: "€910–920 / MT", note: "受 20.7% AD 與 CBAM 影響，主攻配額內及高品級規格" }
];

const DEFAULT_TRADE_BARRIERS = [
  {
    region: "北美",
    country: "🇺🇸 美國 (USA)",
    badge: "232 關稅 50%｜冷軋 AD/CVD 0%",
    badgeColor: "bg-amber-100 text-amber-900 border-amber-300",
    tariffs: [
      { item: "Section 232 鋼鐵關稅", rate: "50% (現行稅率)", status: "本土冷軋達 $1,600~1,700/ST，進口仍具套利空間" },
      { item: "冷軋反傾銷 / 平衡稅 (AD/CVD)", rate: "0% (台灣不在課徵名單)", status: "優勢：韓國輸美暴增已引發本土鋼廠反傾銷請願" }
    ],
    pros: "① 台灣冷軋無 AD/CVD 懲罰性關稅，中鋼嚴格控量守價避開反傾銷調查；② 美國資料中心機櫃需求帶動缺料（SDI 寬幅鏽皮問題使客戶指定中鋼超寬冷軋）。",
    cons: "① 50% 232 關稅墊高資金成本且放大台灣與越南價差；② 中鋼不願擔任 IOR，對有 AD 的鍍面產品較難操作。"
  },
  {
    region: "歐洲",
    country: "🇪🇺 歐盟 (European Union)",
    badge: "AD 20.7% ＋ Cat.2 配額 ＋ CBAM",
    badgeColor: "bg-rose-100 text-rose-900 border-rose-300",
    tariffs: [
      { item: "冷軋反傾銷稅 (AD)", rate: "20.7% (中鋼/中鴻)", status: "高壁壘；實績配額須於 2027/1/29 前報關" },
      { item: "Cat.2 冷軋防衛配額", rate: "配額內 0% / 超額 50%", status: "2026/7 起免稅配額降至 1,830 萬噸，超額稅率調升至 50%" },
      { item: "CBAM & Melt and Pour", rate: "暫估 €72/MT (Actual 查證中)", status: "2026/10 起須提熔鑄地證明，對中鋼一貫製程有利" }
    ],
    pros: "① 台灣享有獨立國別配額（含中鴻轉讓與自由額度共 24,198 MT 可用空間）；② SGS 查證 Actual Value 取代預設值後將大幅提升 DDP 競爭力；③ 2028/6 前評估以熔鑄地認定配額資格，有利中鋼一貫作業。",
    cons: "① 20.7% AD 疊加超額 50% 關稅風險，船期與配額控管容錯率極低；② 德國客戶（如 Knauf, Duferco）要求 DDP 完稅報價並緊盯 CBAM 實際排碳。"
  },
  {
    region: "英國",
    country: "🇬🇧 英國 (United Kingdom)",
    badge: "冷軋無配額限制｜AD 0%",
    badgeColor: "bg-emerald-100 text-emerald-900 border-emerald-300",
    tariffs: [
      { item: "冷軋反傾銷稅 (AD)", rate: "0% (無對台冷軋 AD)", status: "重大優勢！省下 20.7% 稅負" },
      { item: "UK 冷軋配額限制", rate: "無配額限制 (優先拓銷品項)", status: "英國 11/16 公布 M&P 申報規定，僅作資料蒐集" },
      { item: "UK CBAM 預估", rate: "約 £17 ~ £31 / MT", status: "排放差異將直接反映到客戶到手價" }
    ],
    pros: "① 冷軋無配額限制且免徵 20.7% AD，為歐洲區最優先拓銷市場；② Tata Steel UK 轉型期間外購板材，AI 資料中心機櫃（Upton Steel）與熱軋轉冷軋需求強勁。",
    cons: "① 杭鋼低價冷軋（CFR $670~680）成為一般級比價基準；② 英國加工後若再銷往歐盟，客戶會顧慮原產地追溯與歐盟 AD 連動。"
  },
  {
    region: "韓國",
    country: "🇰🇷 韓國 (South Korea)",
    badge: "零關稅｜對中熱軋實施 MIP",
    badgeColor: "bg-blue-100 text-blue-900 border-blue-300",
    tariffs: [
      { item: "MFN 基礎關稅 / 冷軋 AD", rate: "0% (自由貿易)", status: "船期短（2-3 天），補庫快速" },
      { item: "對中國熱軋反傾銷 MIP", rate: "最低限價約 $731~737", status: "預計 1 月終裁，越南料趁勢搶進" }
    ],
    pros: "① 零關稅且交期極快；② 受惠於韓國對中國熱軋實施 MIP 限價，中鋼可評估二三級非汽車一般料及高規冷軋/電磁鋼補位機會。",
    cons: "① 韓國本土 POSCO 與 Hyundai Steel 主導市場；② 越南低價材積極搶進韓國一般料市場。"
  },
  {
    region: "中南美",
    country: "🇮🇳 印度 & 🇧🇷 巴西 / 🇲🇽 墨西哥",
    badge: "印度 BIS 認證｜美墨 Melt & Pour",
    badgeColor: "bg-purple-100 text-purple-900 border-purple-300",
    tariffs: [
      { item: "印度 BIS / QCO 認證", rate: "BCD 7.5% ~ 15%", status: "強制認證門檻，中鋼已完整取證" },
      { item: "美墨邊境 Melt & Pour", rate: "非北美熔鑄課徵高關稅", status: "墨西哥加工廠銷美須符合北美熔鑄規定" }
    ],
    pros: "① 中鋼具備完整印度 BIS 證書，在電磁鋼（Metallia 墨印線）與高規冷軋具穩定出貨實績；② 墨西哥內需製造業（如 Truper 工具鋼、家電）仍有進口需求。",
    cons: "① 凡最終銷往美國的墨西哥加工訂單，因 Melt & Pour 條款會優先採用美國本土料源。"
  }
];

let extraMarketPrices = JSON.parse(localStorage.getItem("p15_market_prices_extra")) || [];
let tradeBarriersData = JSON.parse(localStorage.getItem("p15_trade_barriers")) || DEFAULT_TRADE_BARRIERS;

// ==================== Fastmarkets 智慧單位換算與原始文字解析器 ====================
function detectRegionAndCountry(desc) {
  const d = desc.toLowerCase();
  if (d.includes("us ") || d.includes("midwest") || d.includes("houston") || d.includes("gulf") || d.includes("us south")) {
    return { region: "北美", country: "美國" };
  }
  if (d.includes("canada")) {
    return { region: "北美", country: "加拿大" };
  }
  if (d.includes("uk") || d.includes("united kingdom")) {
    return { region: "英國", country: "英國" };
  }
  if (d.includes("northern europe")) {
    return { region: "歐洲", country: "北歐" };
  }
  if (d.includes("southern europe") || d.includes("italy") || d.includes("spain")) {
    return { region: "歐洲", country: "南歐/義西" };
  }
  if (d.includes("europe")) {
    return { region: "歐洲", country: "歐洲" };
  }
  if (d.includes("korea")) {
    return { region: "韓國", country: "韓國" };
  }
  if (d.includes("brazil")) {
    return { region: "中南美", country: "巴西" };
  }
  if (d.includes("south america") || d.includes("latin america")) {
    return { region: "中南美", country: "南美/拉美" };
  }
  if (d.includes("mexico")) {
    return { region: "中南美", country: "墨西哥" };
  }
  if (d.includes("india")) {
    return { region: "中南美", country: "印度" };
  }
  if (d.includes("china")) {
    return { region: "其他", country: "中國" };
  }
  if (d.includes("vietnam") || d.includes("southeast asia")) {
    return { region: "其他", country: "越南/東南亞" };
  }
  if (d.includes("turkey") || d.includes("uae") || d.includes("saudi") || d.includes("jebel ali")) {
    return { region: "其他", country: "土耳其/中東" };
  }
  return { region: "其他", country: "國際市場" };
}

function detectProductTag(desc) {
  const d = desc.toLowerCase();
  if (d.includes("galvanized") || d.includes("galvalume") || d.includes("al-zn") || d.includes("prepainted")) return "HDG/GL";
  if (d.includes("cold-rolled") || d.includes("cold rolled")) return "CR";
  if (d.includes("hot-rolled") || d.includes("hot rolled")) return "HR";
  if (d.includes("electrical")) return "ES";
  if (d.includes("plate")) return "Plate";
  if (d.includes("slab")) return "Slab";
  if (d.includes("rebar")) return "Rebar";
  if (d.includes("wire rod")) return "Wire Rod";
  return "Steel";
}

function formatConvertedPrice(desc, lowVal, highVal) {
  const d = desc.toLowerCase();
  const hasHigh = highVal !== null && !isNaN(highVal) && highVal !== lowVal;
  const fmtInt = (n) => Math.round(n).toLocaleString();

  // 1. $/cwt -> 乘以 22.0462 轉為 $/MT
  if (d.includes("$/cwt") || d.includes("usd/cwt")) {
    const mtLow = lowVal * 22.0462;
    const origStr = hasHigh ? `$${lowVal}–${highVal}/cwt` : `$${lowVal}/cwt`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–${fmtInt(highVal * 22.0462)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return `${mtStr} (原 ${origStr})`;
  }

  // 2. $/short ton -> 乘以 1.10231 轉為 $/MT
  if (d.includes("short ton") || d.includes("$/st")) {
    const mtLow = lowVal * 1.10231;
    const origStr = hasHigh ? `$${lowVal.toLocaleString()}–${highVal.toLocaleString()}/ST` : `$${lowVal.toLocaleString()}/ST`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–${fmtInt(highVal * 1.10231)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return `${mtStr} (原 ${origStr})`;
  }

  // 3. €/tonne
  if (d.includes("€/tonne") || d.includes("eur/tonne")) {
    return hasHigh ? `€${lowVal.toLocaleString()}–${highVal.toLocaleString()}/MT` : `€${lowVal.toLocaleString()}/MT`;
  }

  // 4. $/tonne
  if (d.includes("$/tonne") || d.includes("usd/tonne")) {
    return hasHigh ? `$${lowVal.toLocaleString()}–${highVal.toLocaleString()}/MT` : `$${lowVal.toLocaleString()}/MT`;
  }

  // 5. 其他當地幣別 (Reais, rupees, yuan)
  let unit = "/MT";
  if (d.includes("reais")) unit = " BRL/MT";
  else if (d.includes("rupees")) unit = " INR/MT";
  else if (d.includes("yuan")) unit = " RMB/MT";
  return hasHigh ? `${lowVal.toLocaleString()}–${highVal.toLocaleString()}${unit}` : `${lowVal.toLocaleString()}${unit}`;
}

function parseFastmarketsRawBlock(rawText) {
  const results = [];
  const lines = rawText.split("\n").map(l => l.trim()).filter(l => l);

  // 模式 A：偵測 Fastmarkets 報價代碼 (MB-STE-xxxx / MB-STS-xxxx)
  const symbolRegex = /^(MB-[A-Z]{3}-\d{4})\b(.*)$/;
  const hasSymbol = lines.some(l => symbolRegex.test(l));

  if (hasSymbol) {
    let blocks = [];
    let current = null;
    lines.forEach(line => {
      const m = line.match(symbolRegex);
      if (m) {
        if (current) blocks.push(current);
        current = { symbol: m[1], rest: [m[2].trim()].filter(Boolean) };
      } else if (current) {
        current.rest.push(line);
      }
    });
    if (current) blocks.push(current);

    blocks.forEach(b => {
      const fullText = b.rest.join(" ");
      // 找日期位置 (例如 03 Dec 2026 或 02 Dec 2026)
      const dateMatch = fullText.match(/(\d{2}\s+[A-Za-z]{3}\s+\d{4})/);
      const dateStr = dateMatch ? dateMatch[1] : "";
      let desc = fullText;
      let afterDate = "";
      if (dateMatch) {
        const idx = fullText.indexOf(dateMatch[0]);
        desc = fullText.slice(0, idx).replace(/\|/g, " ").replace(/\s+/g, " ").trim();
        afterDate = fullText.slice(idx + dateMatch[0].length);
      }

      // 在日期之後、下一個月份名稱 (如 Nov 2026 / Oct 2026) 之前擷取價格與漲跌幅
      const monthCut = afterDate.search(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\b/);
      const priceZone = monthCut !== -1 ? afterDate.slice(0, monthCut) : afterDate;

      // 擷取漲跌幅括號 e.g. 1 (1.27%) 或 -30 (-2.43%) 或 0 (0.00%)
      const changeMatch = priceZone.match(/([+-]?\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?%)\)/);
      let changeStr = "";
      let purePricePart = priceZone;
      if (changeMatch) {
        changeStr = `漲跌 ${changeMatch[1]} (${changeMatch[2]})`;
        purePricePart = priceZone.slice(0, priceZone.indexOf(changeMatch[0]));
      }

      // 從 purePricePart 抓出 1 或 2 個數字（低價、高價）
      const nums = (purePricePart.replace(/\|/g, " ").match(/\d+(?:\.\d+)?/g) || []).map(Number);
      if (nums.length > 0 && desc) {
        const lowVal = nums[0];
        const highVal = nums.length >= 2 ? nums[1] : null;
        const { region, country } = detectRegionAndCountry(desc);
        const product = detectProductTag(desc);
        const formattedPrice = formatConvertedPrice(desc, lowVal, highVal);
        const cleanDesc = desc.replace(/,\s*(?:\$\/cwt|\$\/short ton|€\/tonne|\$\/tonne|Reais\/tonne|rupees\/tonne|yuan\/tonne).*$/i, "");

        results.push({
          region,
          country,
          mill: `${cleanDesc} (${b.symbol})`,
          product,
          price: formattedPrice,
          note: `${dateStr ? "[" + dateStr + "] " : ""}${changeStr || "Fastmarkets 評估價"}`
        });
      }
    });

    if (results.length > 0) return results;
  }

  // 模式 B：支援傳統逗號 / Tab 分隔多欄格式（同時自動換算其中的 $/cwt 或 $/ST）
  lines.forEach(line => {
    const parts = line.includes("\t") ? line.split("\t") : line.split(",");
    if (parts.length >= 3) {
      let priceRaw = (parts[4] || parts[2] || "-").trim();
      // 若價格欄含有 $/cwt 或 $/ST，自動附加換算後的 $/MT
      const cwtMatch = priceRaw.match(/\$?(\d+(?:\.\d+)?)\s*(?:[-~–]\s*\$?(\d+(?:\.\d+)?))?\s*\/?\s*cwt/i);
      const stMatch = priceRaw.match(/\$?(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:[-~–]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?))?\s*\/?\s*(?:short\s*ton|st)\b/i);
      if (cwtMatch) {
        const low = parseFloat(cwtMatch[1]);
        const high = cwtMatch[2] ? parseFloat(cwtMatch[2]) : null;
        priceRaw = formatConvertedPrice("$/cwt", low, high);
      } else if (stMatch) {
        const low = parseFloat(stMatch[1].replace(/,/g, ""));
        const high = stMatch[2] ? parseFloat(stMatch[2].replace(/,/g, "")) : null;
        priceRaw = formatConvertedPrice("$/short ton", low, high);
      }

      if (parts.length >= 5) {
        results.push({
          region: (parts[0] || "北美").trim(),
          country: (parts[1] || "Fastmarkets").trim(),
          mill: (parts[2] || "市場指標").trim(),
          product: (parts[3] || "CR").trim(),
          price: priceRaw,
          note: (parts[5] || "由 Fastmarkets / 每日市調快貼匯入").trim()
        });
      } else {
        results.push({
          region: (parts[0] || "北美").trim(),
          country: "Fastmarkets",
          mill: (parts[1] || "市場指標").trim(),
          product: detectProductTag(parts[1] || ""),
          price: priceRaw,
          note: (parts[3] || "由 Fastmarkets 快貼匯入").trim()
        });
      }
    }
  });

  return results;
}

function renderMarketPrices() {
  const tbody = document.getElementById("competitorTableBody");
  if (!tbody) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  const dbCompetitors = Array.isArray(window.DB?.competitors) ? window.DB.competitors : [];
  const allRows = [...extraMarketPrices, ...dbCompetitors, ...DEFAULT_FAST_PRICES];

  const filtered = allRows.filter(item => {
    if (region !== "ALL" && item.region && !item.region.includes(region)) return false;
    if (search && !JSON.stringify(item).toLowerCase().includes(search)) return false;
    return true;
  });

  tbody.innerHTML = filtered.map(item => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-2.5 px-4 font-bold text-slate-800 whitespace-nowrap">${item.region || "-"}</td>
      <td class="py-2.5 px-4 font-semibold text-blue-900 whitespace-nowrap">${item.country || "-"}</td>
      <td class="py-2.5 px-3 font-bold text-slate-700">${item.mill || "-"}</td>
      <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-slate-100 font-semibold">${item.product || "-"}</span></td>
      <td class="py-2.5 px-4 font-extrabold text-emerald-800 whitespace-nowrap">${item.price || "-"}</td>
      <td class="py-2.5 px-4 text-xs text-slate-600 leading-relaxed">${item.note || "-"}</td>
    </tr>
  `).join("");
}

function importFastmarketsText() {
  const raw = document.getElementById("fastmarketsPasteInput")?.value || "";
  if (!raw.trim()) {
    alert("請先貼上 Fastmarkets 原始表格文字或行情資料！");
    return;
  }

  const parsedItems = parseFastmarketsRawBlock(raw);

  if (parsedItems.length > 0) {
    extraMarketPrices = [...parsedItems, ...extraMarketPrices];
    localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));
    renderMarketPrices();
    document.getElementById("fastmarketsPasteInput").value = "";
    alert(`✅ 智慧解析完成！已成功匯入 ${parsedItems.length} 筆最新市場行情（並自動將 $/cwt 與 $/short ton 換算為 $/MT）。`);
  } else {
    alert("無法辨識貼上的內容格式。請直接從 Fastmarkets PDF 框選包含 MB-STE-xxxx 的價格列貼上，或使用逗號分隔格式。");
  }
}

function resetMarketPrices() {
  if (confirm("確定要清除手動匯入的行情，還原為 db.json 線上競品資料嗎？")) {
    extraMarketPrices = [];
    localStorage.removeItem("p15_market_prices_extra");
    renderMarketPrices();
  }
}

function renderTradeBarriers() {
  const container = document.getElementById("policyContainer");
  if (!container) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  const dbPolicies = Array.isArray(window.DB?.tradePolicies) ? window.DB.tradePolicies : [];
  const filteredDbPolicies = dbPolicies.filter(p => {
    if (region !== "ALL") {
      const m = p.market || "";
      const matchNA = region === "北美" && (m.includes("美") || m.includes("US"));
      const matchEU = region === "歐洲" && (m.includes("歐") || m.includes("EU"));
      const matchUK = region === "英國" && (m.includes("英") || m.includes("UK"));
      const matchKR = region === "韓國" && (m.includes("韓") || m.includes("KR"));
      if (!m.includes(region) && !matchNA && !matchEU && !matchUK && !matchKR) return false;
    }
    if (search && !JSON.stringify(p).toLowerCase().includes(search)) return false;
    return true;
  });

  let dbBannerHtml = "";
  if (filteredDbPolicies.length > 0) {
    dbBannerHtml = `
      <div class="col-span-full bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-3">
        <div class="flex justify-between items-center border-b border-slate-700 pb-2">
          <span class="text-xs font-extrabold text-amber-400 tracking-wider uppercase">📡 最新貿易政策與關稅動態快報（同步自 data/db.json）</span>
          <span class="text-[11px] text-slate-400">更新日期：${window.DB?.lastUpdated || "2026-12-01"}</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          ${filteredDbPolicies.map(p => `
            <div class="bg-slate-800/90 border border-slate-700 rounded-xl p-3.5 space-y-1">
              <div class="flex justify-between items-center">
                <span class="font-bold text-blue-300">${p.market || ""}</span>
                <span class="text-[11px] font-bold text-amber-300">${p.issue || ""}</span>
              </div>
              <p class="text-slate-200 leading-relaxed pt-1">${p.detail || ""}</p>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  const filteredBarriers = tradeBarriersData.filter(item => {
    const matchRegion = region === "ALL" || item.region === region;
    const matchSearch = !search || JSON.stringify(item).toLowerCase().includes(search);
    return matchRegion && matchSearch;
  });

  const cardsHtml = filteredBarriers.map(b => `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between space-y-4">
      <div>
        <div class="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3 mb-3">
          <h3 class="text-base font-black text-slate-900">${b.country}</h3>
          <span class="text-xs font-bold px-2.5 py-1 rounded-lg border ${b.badgeColor}">${b.badge}</span>
        </div>
        <div class="space-y-2 mb-4">
          <div class="text-xs font-bold text-slate-500 uppercase tracking-wider">📌 現行關稅與貿易壁壘明細</div>
          <div class="bg-slate-50 rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs">
            ${b.tariffs.map(t => `
              <div class="p-2.5 flex justify-between items-center gap-2">
                <div>
                  <span class="font-bold text-slate-800 block">${t.item}</span>
                  <span class="text-[11px] text-slate-500">${t.status}</span>
                </div>
                <span class="font-extrabold text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-200 shrink-0">${t.rate}</span>
              </div>
            `).join("")}
          </div>
        </div>
      </div>

      <div class="space-y-2.5 text-xs pt-2 border-t border-slate-100">
        <div class="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-950 leading-relaxed">
          <span class="font-extrabold text-emerald-800 block mb-1">✅ 中鋼 / 中貿競爭優勢 (Pros)：</span>
          ${b.pros}
        </div>
        <div class="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-950 leading-relaxed">
          <span class="font-extrabold text-amber-800 block mb-1">⚠️ 劣勢與接單風險提示 (Cons)：</span>
          ${b.cons}
        </div>
      </div>
    </div>
  `).join("");

  container.innerHTML = dbBannerHtml + cardsHtml;
}

function addNewBarrierRule() {
  const region = document.getElementById("nb-region").value;
  const country = document.getElementById("nb-country").value.trim();
  const badge = document.getElementById("nb-badge").value.trim();
  const tariffName = document.getElementById("nb-tariff-name").value.trim();
  const tariffRate = document.getElementById("nb-tariff-rate").value.trim();
  const pros = document.getElementById("nb-pros").value.trim();
  const cons = document.getElementById("nb-cons").value.trim();

  if (!country || !tariffName) {
    alert("請填寫國家名稱與稅率項目！");
    return;
  }

  tradeBarriersData.unshift({
    region,
    country,
    badge: badge || "最新貿易壁壘更新",
    badgeColor: "bg-blue-100 text-blue-900 border-blue-300",
    tariffs: [{ item: tariffName, rate: tariffRate || "依公告", status: "手動新增追蹤" }],
    pros: pros || "待補充優勢分析",
    cons: cons || "待補充風險評估"
  });

  localStorage.setItem("p15_trade_barriers", JSON.stringify(tradeBarriersData));
  renderTradeBarriers();
  closeModal("addBarrierModal");
  alert("✅ 已成功新增該國貿易壁壘與優劣勢分析！");
}

document.addEventListener("DOMContentLoaded", () => {
  renderMarketPrices();
  renderTradeBarriers();
});


// ==================== Fastmarkets PDF 直接上傳與自動解析 (僅擷取冷軋 CR 與熱軋 HR) ====================
async function handleFastmarketsPdfUpload(event) {
  const file = event.target?.files?.[0];
  if (!file) return;

  const statusEl = document.getElementById("pdfParseStatus");
  if (statusEl) statusEl.innerText = "⏳ 正在解析 PDF 報價表...";

  // 檔名防呆提醒
  const fname = file.name.toLowerCase();
  if (fname.includes("amm news")) {
    alert("⚠️ 您上傳的是「AMM news」（非鐵金屬與廢鋼日報），裡面不包含冷軋、熱軋與鍍鋅價格表！\n\n請改選檔名為「Fastmarkets Steel prices & news Daily ...pdf」的檔案。");
    event.target.value = "";
    if (statusEl) statusEl.innerText = "❌ 檔案不符（非 Steel prices & news）";
    return;
  }
  if (fname.includes("steel news daily") && !fname.includes("prices")) {
    alert("⚠️ 您上傳的是「Steel news Daily」（7 頁純新聞精簡版），裡面沒有完整價格表！\n\n請改選檔名為「Fastmarkets Steel prices & news Daily ...pdf」（約 16 頁完整版）的檔案。");
    event.target.value = "";
    if (statusEl) statusEl.innerText = "❌ 檔案不符（無價格表）";
    return;
  }

  try {
    if (!window.pdfjsLib) {
      throw new Error("PDF 解析元件尚未載入完成，請確認網路連線後重新整理頁面。");
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    let allExtractedItems = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      // 依 Y 座標重組成行，確保表格欄位順序正確
      const linesMap = {};
      textContent.items.forEach(item => {
        const y = Math.round(item.transform[5] / 4) * 4;
        if (!linesMap[y]) linesMap[y] = [];
        linesMap[y].push({ x: item.transform[4], str: item.str });
      });

      const sortedYs = Object.keys(linesMap).map(Number).sort((a, b) => b - a);
      const pageLines = sortedYs.map(y => {
        return linesMap[y].sort((a, b) => a.x - b.x).map(i => i.str).join(" ").replace(/\s+/g, " ").trim();
      }).filter(Boolean);

      const pageText = pageLines.join("\n");
      if (pageText.includes("MB-STE-")) {
        const parsed = parseFastmarketsRawBlock(pageText);
        // 只保留冷軋 (CR)、熱軋 (HR) 與鍍鋅/鍍鋁鋅 (HDG/GL) 價格
        const flatSteelOnly = parsed.filter(p => p.product === "CR" || p.product === "HR" || p.product === "HDG/GL");
        allExtractedItems.push(...flatSteelOnly);
      }
    }

    // 依 MB-STE 代碼去重
    const uniqueMap = new Map();
    allExtractedItems.forEach(item => {
      const codeMatch = item.mill.match(/\((MB-[A-Z]{3}-\d{4})\)/);
      const key = codeMatch ? codeMatch[1] : item.mill;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, item);
      }
    });
    const finalItems = Array.from(uniqueMap.values());

    if (finalItems.length === 0) {
      alert("⚠️ 未在 PDF 中偵測到冷軋 (CR)、熱軋 (HR) 或鍍鋅 (HDG/GL) 價格代碼。\n請確認上傳的是「Fastmarkets Steel prices & news Daily」完整版 PDF。");
      if (statusEl) statusEl.innerText = "⚠️ 未找到扁平材價格表";
    } else {
      // 移除舊的同來源自動匯入資料，保留最新一批
      extraMarketPrices = finalItems;
      localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));
      renderMarketPrices();

      const crCount = finalItems.filter(i => i.product === "CR").length;
      const hrCount = finalItems.filter(i => i.product === "HR").length;
      const hdgCount = finalItems.filter(i => i.product === "HDG/GL").length;
      if (statusEl) statusEl.innerText = `✅ 已匯入 ${finalItems.length} 筆（CR ${crCount} / HR ${hrCount} / HDG ${hdgCount}）`;
      alert(`✅ PDF 解析成功！\n已自動從「${file.name}」擷取所有扁平材行情：\n• 冷軋 (CR)：${crCount} 筆\n• 熱軋 (HR)：${hrCount} 筆\n• 鍍鋅/鍍鋁鋅 (HDG/GL)：${hdgCount} 筆\n\n所有美規 $/cwt 與 $/short ton 皆已自動換算為 $/MT！`);
    }
  } catch (err) {
    console.error("PDF 解析失敗:", err);
    alert("❌ 解析 PDF 時發生錯誤：" + err.message);
    if (statusEl) statusEl.innerText = "❌ 解析失敗";
  } finally {
    event.target.value = "";
  }
}
