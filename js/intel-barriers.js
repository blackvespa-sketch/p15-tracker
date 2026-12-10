// js/intel-barriers.js - V6.16 全球行情長期趨勢圖 (Chart.js) + 每日新聞摘要庫 + Fastmarkets PDF 拖曳自動擷取 + 本機 Gemini API Key + 各國貿易壁壘庫

const DEFAULT_FAST_PRICES = [
  { region: "北美", country: "美國", mill: "Steel cold-rolled coil, fob mill US (MB-STE-0185)", product: "CR", price: "$1,764/MT (原 $80/cwt)", note: "[2026-12-03] 漲跌 1 (1.27%)" },
  { region: "北美", country: "美國", mill: "Steel cold-rolled coil, import, ddp Houston (MB-STE-0181)", product: "CR", price: "$1,301–$1,356/MT (原 $1,180–$1,230/ST)", note: "[2026-12-02] 漲跌 -30 (-2.43%)" },
  { region: "歐洲", country: "北歐", mill: "Steel cold-rolled coil domestic, exw Northern Europe (MB-STE-0026)", product: "CR", price: "€910–€920/MT", note: "[2026-12-02] 漲跌 0 (0.00%)" },
  { region: "歐洲", country: "北歐", mill: "Steel cold-rolled coil import, cfr main port Northern Europe (MB-STE-0044)", product: "CR", price: "€720–€730/MT", note: "[2026-12-02] 漲跌 12.5 (1.75%)" }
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

const LOCAL_GEMINI_KEY_STORAGE = "p15_local_gemini_api_key_v1";

let extraMarketPrices = JSON.parse(localStorage.getItem("p15_market_prices_extra")) || [];
let extraPriceHistory = JSON.parse(localStorage.getItem("p15_price_history_extra")) || [];
let extraMarketSummaries = JSON.parse(localStorage.getItem("p15_market_summaries_extra")) || [];
let tradeBarriersData = JSON.parse(localStorage.getItem("p15_trade_barriers")) || DEFAULT_TRADE_BARRIERS;
let cleanNewsCache = JSON.parse(localStorage.getItem("p15_clean_news_cache") || "{}");

let currentChartProduct = "CR";
let currentMarketTableMode = "LATEST";
let priceChartInstance = null;

function getLocalGeminiApiKey() {
  return (localStorage.getItem(LOCAL_GEMINI_KEY_STORAGE) || "").trim();
}

function syncLocalGeminiKeyInput() {
  const input = document.getElementById("localGeminiApiKeyInput");
  const status = document.getElementById("localGeminiKeyStatus");
  const key = getLocalGeminiApiKey();
  if (input) input.value = key;
  if (status) {
    status.innerText = key
      ? "✅ 已設定本機 Gemini API Key（僅存於本機 localStorage，不會上傳 GitHub）"
      : "ℹ️ 未設定本機 Key（可點「📋 複製精簡新聞給 AI」貼回，省約 85% Token）";
  }
}

function saveLocalGeminiApiKey() {
  const input = document.getElementById("localGeminiApiKeyInput");
  const val = (input?.value || "").trim();
  if (!val) {
    localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
    syncLocalGeminiKeyInput();
    alert("已清除本機 Gemini API Key。");
    return;
  }
  localStorage.setItem(LOCAL_GEMINI_KEY_STORAGE, val);
  syncLocalGeminiKeyInput();
  alert("✅ 已儲存本機 Gemini API Key（僅存於此瀏覽器 localStorage，不會寫入 GitHub）。");
}

function clearLocalGeminiApiKey() {
  localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
  syncLocalGeminiKeyInput();
  alert("已移除本機 Gemini API Key。");
}

function isTextSummaryModel(modelName) {
  const n = String(modelName || "").toLowerCase();
  if (!n) return false;
  const blocked = ["tts", "audio", "image", "imagen", "veo", "embedding", "aqa", "live", "native-audio"];
  return !blocked.some(b => n.includes(b));
}

async function resolveAvailableGeminiModel(apiKey) {
  const listResp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  if (!listResp.ok) {
    const errBody = await listResp.text();
    throw new Error(`無法查詢模型清單 (HTTP ${listResp.status})：${errBody.slice(0, 160)}`);
  }
  const listData = await listResp.json();
  const validModels = (listData.models || [])
    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map(m => String(m.name || "").replace(/^models\//, ""))
    .filter(isTextSummaryModel);

  if (validModels.length === 0) {
    throw new Error("此 API Key 帳號目前沒有支援文字生成的可用模型。");
  }

  const preferred =
    validModels.find(n => n.includes("flash") && !n.includes("lite") && !n.includes("8b")) ||
    validModels.find(n => n.includes("flash")) ||
    validModels.find(n => n.includes("pro")) ||
    validModels[0];

  return { preferred, fallbackList: validModels };
}

async function generateSummaryViaLocalGemini(compactNewsText, reportDate, fileName) {
  const apiKey = getLocalGeminiApiKey();
  if (!apiKey || !compactNewsText) return null;

  const { preferred, fallbackList } = await resolveAvailableGeminiModel(apiKey);
  const modelsToTry = [preferred, ...fallbackList.filter(m => m !== preferred)].slice(0, 4);

  const prompt = [
    `請根據以下已淨化之 Fastmarkets 新聞純文字，為中貿國際 P15（扁平材外銷：冷軋 CR、電磁鋼 ES、電鍍鋅 EG）產出繁體中文重點摘要與 P15 業務建議。`,
    `請嚴格回傳合法 JSON（不要包含多餘說明），格式如下：`,
    `{"date":"${reportDate}","source":"${fileName} (Gemini 摘要)","macroPolicy":[""],"steelDynamics":[""],"competitorMoves":[""],"taiwanAsia":[""],"p15Action":""}`,
    ``,
    compactNewsText
  ].join("\n");

  let lastError = null;
  for (const model of modelsToTry) {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
        })
      }
    );

    if (resp.ok) {
      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
      return JSON.parse(cleaned);
    }

    const errBody = await resp.text();
    lastError = new Error(`模型 ${model} 回應 HTTP ${resp.status}：${errBody.slice(0, 160)}`);
    if (resp.status !== 400 && resp.status !== 404) {
      throw lastError;
    }
  }

  throw lastError || new Error("所有可用文字模型皆呼叫失敗");
}

function detectRegionAndCountry(desc) {
  const d = " " + desc.toLowerCase() + " ";
  if (d.includes(" us ") || d.includes(" us,") || d.includes("midwest") || d.includes("houston") || d.includes("gulf") || d.includes("us south")) {
    return { region: "北美", country: "美國" };
  }
  if (d.includes("canada")) return { region: "北美", country: "加拿大" };
  if (d.includes(" uk ") || d.includes(" uk,") || d.includes("united kingdom")) return { region: "英國", country: "英國" };
  if (d.includes("northern europe")) return { region: "歐洲", country: "北歐" };
  if (d.includes("southern europe") || d.includes("italy") || d.includes("spain")) return { region: "歐洲", country: "南歐/義西" };
  if (d.includes("europe")) return { region: "歐洲", country: "歐洲" };
  if (d.includes("korea")) return { region: "韓國", country: "韓國" };
  if (d.includes("brazil")) return { region: "中南美", country: "巴西" };
  if (d.includes("south america") || d.includes("latin america")) return { region: "中南美", country: "南美/拉美" };
  if (d.includes("mexico")) return { region: "中南美", country: "墨西哥" };
  if (d.includes("india")) return { region: "中南美", country: "印度" };
  if (d.includes("china")) return { region: "其他", country: "中國" };
  if (d.includes("vietnam") || d.includes("southeast asia")) return { region: "其他", country: "越南/東南亞" };
  if (d.includes("turkey") || d.includes("uae") || d.includes("saudi") || d.includes("jebel ali")) return { region: "其他", country: "土耳其/中東" };
  return { region: "其他", country: "國際市場" };
}

function detectProductTag(desc, symbol) {
  if (symbol && symbol.startsWith("MB-STS-")) return "OTHER";
  const d = desc.toLowerCase();
  if (["steel bar", "pipe", "tube", "plate", "wire rod", "rebar", "beam", "section", "billet", "slab"].some(k => d.includes(k))) {
    return "OTHER";
  }
  if (d.includes("galvanized") || d.includes("galvalume") || d.includes("al-zn") || d.includes("prepainted")) return "HDG/GL";
  if (d.includes("cold-rolled") || d.includes("cold rolled")) return "CR";
  if (d.includes("hot-rolled") || d.includes("hot rolled")) return "HR";
  return "OTHER";
}

function convertPriceToMtObject(desc, lowVal, highVal) {
  const d = desc.toLowerCase();
  const hasHigh = highVal !== null && !isNaN(highVal) && highVal !== lowVal;
  const midVal = hasHigh ? (lowVal + highVal) / 2.0 : lowVal;
  const fmtInt = (n) => Math.round(n).toLocaleString();

  if (d.includes("$/cwt") || d.includes("usd/cwt")) {
    const mtLow = Math.round(lowVal * 22.0462);
    const mtMid = Math.round(midVal * 22.0462);
    const origStr = hasHigh ? `$${lowVal}–${highVal}/cwt` : `$${lowVal}/cwt`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–$${fmtInt(highVal * 22.0462)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return { priceMt: mtMid, currency: "USD", text: `${mtStr} (原 ${origStr})` };
  }
  if (d.includes("short ton") || d.includes("$/st")) {
    const mtLow = Math.round(lowVal * 1.10231);
    const mtMid = Math.round(midVal * 1.10231);
    const origStr = hasHigh ? `$${lowVal.toLocaleString()}–$${highVal.toLocaleString()}/ST` : `$${lowVal.toLocaleString()}/ST`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–$${fmtInt(highVal * 1.10231)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return { priceMt: mtMid, currency: "USD", text: `${mtStr} (原 ${origStr})` };
  }
  if (d.includes("€/tonne") || d.includes("eur/tonne")) {
    const text = hasHigh ? `€${lowVal.toLocaleString()}–€${highVal.toLocaleString()}/MT` : `€${lowVal.toLocaleString()}/MT`;
    return { priceMt: Math.round(midVal * 10) / 10, currency: "EUR", text };
  }
  if (d.includes("$/tonne") || d.includes("usd/tonne")) {
    const text = hasHigh ? `$${lowVal.toLocaleString()}–$${highVal.toLocaleString()}/MT` : `$${lowVal.toLocaleString()}/MT`;
    return { priceMt: Math.round(midVal * 10) / 10, currency: "USD", text };
  }
  let unit = " /MT";
  if (d.includes("reais")) unit = " BRL/MT";
  else if (d.includes("rupees")) unit = " INR/MT";
  else if (d.includes("yuan")) unit = " RMB/MT";
  const text = hasHigh ? `${lowVal.toLocaleString()}–${highVal.toLocaleString()}${unit}` : `${lowVal.toLocaleString()}${unit}`;
  return { priceMt: midVal, currency: "LOCAL", text };
}

function parseEnDateToIso(s) {
  const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };
  const m = s.match(/(\d{1,2})\s+([A-Za-z]{3})\s+(20\d{2})/);
  if (m) {
    return `${m[3]}-${monthMap[m[2].toLowerCase()] || "01"}-${m[1].padStart(2, "0")}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function parseFastmarketsBlockWithHistory(rawText) {
  const latestList = [];
  const historyList = [];
  const lines = rawText.split("\n").map(l => l.trim()).filter(l => l);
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
        if (line.startsWith("This material is provided") || line.endsWith("prices")) {
          blocks.push(current);
          current = null;
        } else {
          current.rest.push(line);
        }
      }
    });
    if (current) blocks.push(current);

    const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };

    blocks.forEach(b => {
      const fullText = b.rest.join(" ");
      const dateMatch = fullText.match(/(\d{1,2}\s+[A-Za-z]{3}\s+20\d{2})/);
      if (!dateMatch) return;

      const desc = fullText.slice(0, fullText.indexOf(dateMatch[0])).replace(/\|/g, " ").replace(/\s+/g, " ").trim();
      const product = detectProductTag(desc, b.symbol);
      if (product === "OTHER") return;

      const isoDate = parseEnDateToIso(dateMatch[1]);
      const afterDate = fullText.slice(fullText.indexOf(dateMatch[0]) + dateMatch[0].length);
      const monthMatch = afterDate.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(20\d{2})\b/);
      const priceZone = monthMatch ? afterDate.slice(0, afterDate.indexOf(monthMatch[0])) : afterDate;
      const avgZone = monthMatch ? afterDate.slice(afterDate.indexOf(monthMatch[0]) + monthMatch[0].length) : "";
      const avgIsoDate = monthMatch ? `${monthMatch[2]}-${monthMap[monthMatch[1].toLowerCase()]}-30` : null;

      const changeMatch = priceZone.match(/([+-]?\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?%)\)/);
      const changeStr = changeMatch ? `漲跌 ${changeMatch[1]} (${changeMatch[2]})` : "Fastmarkets 評估價";
      const purePricePart = changeMatch ? priceZone.slice(0, priceZone.indexOf(changeMatch[0])) : priceZone;

      const nums = (purePricePart.replace(/\|/g, " ").match(/\d+(?:\.\d+)?/g) || []).map(Number);
      if (nums.length > 0 && desc) {
        const lowVal = nums[0];
        const highVal = nums.length >= 2 ? nums[1] : null;
        const { region, country } = detectRegionAndCountry(desc);
        const cleanDesc = desc.replace(/,\s*(?:\$\/cwt|\$\/short ton|€\/tonne|\$\/tonne|Reais\/tonne|rupees\/tonne|yuan\/tonne).*$/i, "");
        const conv = convertPriceToMtObject(desc, lowVal, highVal);

        latestList.push({
          region,
          country,
          mill: `${cleanDesc} (${b.symbol})`,
          product,
          price: conv.text,
          note: `[${isoDate}] ${changeStr}`
        });

        if (conv.currency === "USD" || conv.currency === "EUR") {
          historyList.push({
            date: isoDate,
            symbol: b.symbol,
            product,
            region,
            country,
            label: `${cleanDesc} (${b.symbol})`,
            priceMt: conv.priceMt,
            currency: conv.currency,
            rawPrice: conv.text,
            change: changeMatch ? changeMatch[2] : "0.00%"
          });

          if (avgIsoDate && avgZone) {
            const avgNums = (avgZone.replace(/\|/g, " ").match(/\d+(?:\.\d+)?/g) || []).map(Number);
            if (avgNums.length > 0) {
              const aConv = convertPriceToMtObject(desc, avgNums[0], avgNums.length >= 2 ? avgNums[1] : null);
              historyList.push({
                date: avgIsoDate,
                symbol: b.symbol,
                product,
                region,
                country,
                label: `${cleanDesc} (${b.symbol})`,
                priceMt: aConv.priceMt,
                currency: aConv.currency,
                rawPrice: `${aConv.text} [上月均價]`,
                change: "月均基準"
              });
            }
          }
        }
      }
    });
  }
  return { latestList, historyList };
}

function mergePriceHistory(newEntries) {
  const dbHist = Array.isArray(window.DB?.priceHistory) ? window.DB.priceHistory : [];
  const map = new Map();
  [...dbHist, ...extraPriceHistory].forEach(item => {
    map.set(`${item.date}_${item.symbol}`, item);
  });
  newEntries.forEach(item => {
    map.set(`${item.date}_${item.symbol}`, item);
  });
  const merged = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  extraPriceHistory = merged;
  localStorage.setItem("p15_price_history_extra", JSON.stringify(merged));
  if (window.DB) {
    window.DB.priceHistory = merged;
  }
  return merged;
}

function getAllPriceHistory() {
  if (extraPriceHistory.length > 0) return extraPriceHistory;
  return Array.isArray(window.DB?.priceHistory) ? window.DB.priceHistory : [];
}

function setChartProduct(prod) {
  currentChartProduct = prod;
  const idMap = { "CR": "chart-btn-CR", "HR": "chart-btn-HR", "HDG/GL": "chart-btn-HDG" };
  Object.entries(idMap).forEach(([k, btnId]) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.className = "chart-prod-btn px-3 py-1.5 rounded-lg text-xs font-bold " +
      (k === prod ? "bg-blue-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
  });
  renderPriceTrendChart();
}

function renderPriceTrendChart() {
  const canvas = document.getElementById("priceTrendCanvas");
  if (!canvas || typeof Chart === "undefined") return;

  const history = getAllPriceHistory();
  const region = window.CURRENT_REGION || "ALL";

  let filtered = history.filter(h => h.product === currentChartProduct);
  if (region !== "ALL") {
    const regFiltered = filtered.filter(h => h.region && h.region.includes(region));
    if (regFiltered.length > 0) filtered = regFiltered;
  }

  const prioritySymbols = [
    "MB-STE-0185", "MB-STE-0181", "MB-STE-0026", "MB-STE-0044", "MB-STE-0103", "MB-STE-0145",
    "MB-STE-0184", "MB-STE-0180", "MB-STE-0028", "MB-STE-0046", "MB-STE-0102", "MB-STE-0144",
    "MB-STE-0186", "MB-STE-0030", "MB-STE-0091", "MB-STE-0104", "MB-STE-0009"
  ];

  const allDates = Array.from(new Set(filtered.map(h => h.date))).sort();
  const bySymbol = {};
  filtered.forEach(item => {
    if (!bySymbol[item.symbol]) {
      bySymbol[item.symbol] = {
        symbol: item.symbol,
        label: item.label.replace(/\s*\(MB-STE-\d+\)/, ""),
        currency: item.currency,
        region: item.region,
        points: {}
      };
    }
    bySymbol[item.symbol].points[item.date] = item.priceMt;
  });

  let seriesList = Object.values(bySymbol);
  seriesList.sort((a, b) => {
    const ia = prioritySymbols.indexOf(a.symbol);
    const ib = prioritySymbols.indexOf(b.symbol);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  seriesList = seriesList.slice(0, 7);

  const palette = ["#1d4ed8", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2", "#4b5563"];
  const datasets = seriesList.map((s, idx) => {
    const color = palette[idx % palette.length];
    return {
      label: `${s.label} (${s.currency}/MT)`,
      data: allDates.map(d => s.points[d] !== undefined ? s.points[d] : null),
      borderColor: color,
      backgroundColor: color + "22",
      yAxisID: s.currency === "EUR" ? "yEUR" : "yUSD",
      tension: 0.25,
      spanGaps: true,
      borderWidth: 2.5,
      pointRadius: 4,
      pointHoverRadius: 6
    };
  });

  if (priceChartInstance) {
    priceChartInstance.destroy();
  }

  priceChartInstance = new Chart(canvas, {
    type: "line",
    data: { labels: allDates, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y !== null ? ctx.parsed.y.toLocaleString() : "-"}`
          }
        }
      },
      scales: {
        yUSD: {
          type: "linear",
          position: "left",
          title: { display: true, text: "USD / MT", font: { size: 11, weight: "bold" } },
          ticks: { font: { size: 10 } }
        },
        yEUR: {
          type: "linear",
          position: "right",
          grid: { drawOnChartArea: false },
          title: { display: true, text: "EUR / MT", font: { size: 11, weight: "bold" } },
          ticks: { font: { size: 10 } }
        },
        x: { ticks: { font: { size: 11 } } }
      }
    }
  });
}

function exportPriceHistoryCsv() {
  const history = getAllPriceHistory();
  if (!history.length) {
    alert("目前尚無歷史價格資料可匯出。");
    return;
  }
  const header = ["日期", "代碼", "鋼種", "區域", "國家", "報價指標", "公噸均價", "幣別", "原始報價區間", "漲跌幅"];
  const rows = history.map(h => [
    h.date, h.symbol, h.product, h.region, h.country,
    `"${(h.label || "").replace(/"/g, '""')}"`,
    h.priceMt, h.currency,
    `"${(h.rawPrice || "").replace(/"/g, '""')}"`,
    h.change || ""
  ].join(","));
  const csvContent = "\uFEFF" + [header.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `P15_Fastmarkets_PriceHistory_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function getAllMarketSummaries() {
  const dbSums = Array.isArray(window.DB?.marketSummaries) ? window.DB.marketSummaries : [];
  const map = new Map();
  dbSums.forEach(s => map.set(s.date, s));
  extraMarketSummaries.forEach(s => map.set(s.date, s));
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function renderMarketSummaries() {
  syncLocalGeminiKeyInput();
  const selectEl = document.getElementById("summaryDateSelect");
  const container = document.getElementById("marketSummaryContainer");
  if (!selectEl || !container) return;

  const summaries = getAllMarketSummaries();
  if (summaries.length === 0) {
    selectEl.innerHTML = `<option value="">尚無摘要</option>`;
    container.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-slate-500 text-center">尚無新聞摘要（拖曳上傳 Fastmarkets PDF 或點擊右上角「新增 / 編輯當日摘要」即可建立）。</div>`;
    return;
  }

  const prevVal = selectEl.value;
  selectEl.innerHTML = summaries.map(s => `<option value="${s.date}">${s.date}（${s.source || "Fastmarkets"}）</option>`).join("");
  if (prevVal && summaries.some(s => s.date === prevVal)) {
    selectEl.value = prevVal;
  }

  const chosen = summaries.find(s => s.date === selectEl.value) || summaries[0];
  const renderBullets = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return `<p class="text-slate-400">無重點紀錄</p>`;
    return `<ul class="list-disc pl-4 space-y-1.5 text-slate-700 leading-relaxed">${arr.map(line => `<li>${line}</li>`).join("")}</ul>`;
  };

  const isAutoDraft = String(chosen.source || "").includes("自動萃取");
  const autoNotice = isAutoDraft
    ? `<div class="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 flex flex-wrap items-center justify-between gap-2">
        <span>💡 <b>目前為離線分欄快篩版：</b>若已設定本機 Gemini API Key，拖曳 PDF 時會自動產出中文四大摘要與 P15 建議；未設定 Key 也可點「<b>📋 複製精簡新聞給 AI（省 85% Token）</b>」後貼回。</span>
       </div>`
    : "";

  container.innerHTML = `
    ${autoNotice}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <div class="font-extrabold text-slate-900 text-xs">1. 總體經濟與政策</div>
        ${renderBullets(chosen.macroPolicy)}
      </div>
      <div class="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
        <div class="font-extrabold text-blue-950 text-xs">2. 鋼鐵與產業動態</div>
        ${renderBullets(chosen.steelDynamics)}
      </div>
      <div class="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
        <div class="font-extrabold text-amber-950 text-xs">3. 競爭鋼廠與企業動態</div>
        ${renderBullets(chosen.competitorMoves)}
      </div>
      <div class="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
        <div class="font-extrabold text-emerald-950 text-xs">4. 台灣與亞洲相關</div>
        ${renderBullets(chosen.taiwanAsia)}
      </div>
    </div>
    ${chosen.p15Action ? `
      <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 leading-relaxed">
        <span class="font-extrabold text-rose-800 mr-1">🎯 P15 業務行動建議：</span>${chosen.p15Action}
      </div>
    ` : ""}
  `;
}

function copyCompactNewsPromptForAi() {
  const summaries = getAllMarketSummaries();
  const selectEl = document.getElementById("summaryDateSelect");
  const current = summaries.find(s => s.date === selectEl?.value) || summaries[0];
  const date = current?.date || new Date().toISOString().slice(0, 10);
  const source = (current?.source || "Fastmarkets Steel prices & news Daily").replace(" (自動萃取)", "");
  const cachedText = cleanNewsCache[date] || current?.cleanNewsText || "";

  if (!cachedText) {
    alert("⚠️ 目前選取的日期尚無本機淨化新聞純文字快取。\n請先將當日 Fastmarkets PDF 拖曳至上方虛線框，再點擊此按鈕！");
    return;
  }

  const promptText = [
    `請將以下已去除價格表的 Fastmarkets 精簡新聞純文字，整理為中貿國際 P15（扁平材外銷：冷軋 CR、電磁鋼 ES、電鍍鋅 EG）戰情摘要，嚴格輸出為純 JSON 格式，欄位如下：`,
    `{"date":"${date}","source":"${source}","macroPolicy":[""],"steelDynamics":[""],"competitorMoves":[""],"taiwanAsia":[""],"p15Action":""}`,
    ``,
    `--- 以下為已淨化之新聞純文字（共 ${cachedText.length} 字元，已省去約 85% PDF 表格 Token） ---`,
    cachedText
  ].join("\n");

  navigator.clipboard.writeText(promptText).then(() => {
    alert(`✅ 已複製「精簡新聞＋AI 指令」至剪貼簿！（僅 ${cachedText.length} 字元，省去約 85% Token）`);
  }).catch(() => {
    prompt("請全選複製以下文字貼給 Gemini：", promptText);
  });
}

function applySummaryJsonPaste() {
  const raw = document.getElementById("sum-json-paste")?.value || "";
  if (!raw.trim()) {
    alert("請先貼上 AI 產出的 JSON 內容！");
    return;
  }
  try {
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const obj = JSON.parse(cleaned);
    if (obj.date) document.getElementById("sum-date").value = obj.date;
    if (obj.source) document.getElementById("sum-source").value = obj.source;
    if (Array.isArray(obj.macroPolicy)) document.getElementById("sum-macro").value = obj.macroPolicy.join("\n");
    if (Array.isArray(obj.steelDynamics)) document.getElementById("sum-steel").value = obj.steelDynamics.join("\n");
    if (Array.isArray(obj.competitorMoves)) document.getElementById("sum-comp").value = obj.competitorMoves.join("\n");
    if (Array.isArray(obj.taiwanAsia)) document.getElementById("sum-tw").value = obj.taiwanAsia.join("\n");
    if (obj.p15Action) document.getElementById("sum-action").value = obj.p15Action;
    document.getElementById("sum-json-paste").value = "";
    alert("✅ 已自動解析並填入所有欄位！請檢查無誤後點擊下方「儲存至草稿」。");
  } catch (e) {
    alert("❌ JSON 格式解析失敗，請確認貼上內容完整：\n" + e.message);
  }
}

function openEditSummaryModal() {
  const summaries = getAllMarketSummaries();
  const selectEl = document.getElementById("summaryDateSelect");
  const current = summaries.find(s => s.date === selectEl?.value) || summaries[0];

  document.getElementById("sum-date").value = current?.date || new Date().toISOString().slice(0, 10);
  document.getElementById("sum-source").value = (current?.source || "Fastmarkets Steel prices & news Daily").replace(" (自動萃取)", "");
  document.getElementById("sum-macro").value = (current?.macroPolicy || []).join("\n");
  document.getElementById("sum-steel").value = (current?.steelDynamics || []).join("\n");
  document.getElementById("sum-comp").value = (current?.competitorMoves || []).join("\n");
  document.getElementById("sum-tw").value = (current?.taiwanAsia || []).join("\n");
  document.getElementById("sum-action").value = current?.p15Action || "";
  const pasteBox = document.getElementById("sum-json-paste");
  if (pasteBox) pasteBox.value = "";
  openModal("editSummaryModal");
}

function upsertMarketSummaryObject(summaryObj) {
  if (!summaryObj || !summaryObj.date) return;
  extraMarketSummaries = [summaryObj, ...extraMarketSummaries.filter(s => s.date !== summaryObj.date)];
  localStorage.setItem("p15_market_summaries_extra", JSON.stringify(extraMarketSummaries));
  if (window.DB) {
    window.DB.marketSummaries = getAllMarketSummaries();
    if (typeof saveDraftToLocal === "function") saveDraftToLocal();
  }
}

function saveMarketSummaryForm() {
  const date = document.getElementById("sum-date").value.trim();
  if (!date) {
    alert("請填寫報告日期！");
    return;
  }
  const splitLines = (id) => document.getElementById(id).value.split("\n").map(l => l.trim()).filter(Boolean);
  const newObj = {
    date,
    source: document.getElementById("sum-source").value.trim() || "Fastmarkets 日報",
    macroPolicy: splitLines("sum-macro"),
    steelDynamics: splitLines("sum-steel"),
    competitorMoves: splitLines("sum-comp"),
    taiwanAsia: splitLines("sum-tw"),
    p15Action: document.getElementById("sum-action").value.trim()
  };

  upsertMarketSummaryObject(newObj);
  renderMarketSummaries();
  const selectEl = document.getElementById("summaryDateSelect");
  if (selectEl) {
    selectEl.value = date;
    renderMarketSummaries();
  }
  closeModal("editSummaryModal");
  alert("✅ 已儲存當日重點摘要！若要永久寫入 GitHub 供團隊共享，請點擊頂部「儲存並發布至 GitHub」。");
}

function isWatermarkNoise(line) {
  const low = String(line || "").toLowerCase();
  return (
    low.includes("mail.csc.com.tw") ||
    low.includes("@csc.com.tw") ||
    low.includes("utc") ||
    line.includes("下載")
  );
}

function autoExtractNewsSummaryFromPdfPages(columnAwarePagesArray, reportDate, fileName) {
  const cleanParagraphs = [];

  columnAwarePagesArray.slice(0, 7).forEach((pageColsText, pIdx) => {
    const rawLines = pageColsText.split("\n").map(l => l.trim()).filter(l => {
      if (l.length < 16) return false;
      if (isWatermarkNoise(l)) return false;
      if (l.startsWith("This material is provided") || l.startsWith("Fastmarkets Global") || l.startsWith("Steel prices & news")) return false;
      if (/^Page \d+ of \d+$/i.test(l) || /^\d{1,2} [A-Za-z]+ 20\d{2}$/.test(l)) return false;
      return true;
    });

    let buffer = "";
    rawLines.forEach(line => {
      const normalizedLine = line.replace(/([A-Za-z])-\s+([a-z])/g, "$1$2");
      if (!buffer) {
        buffer = normalizedLine;
      } else if (!/[.!?。”"]$/.test(buffer) && /^[a-z0-9($€£¥,"'—–-]/.test(normalizedLine)) {
        buffer += " " + normalizedLine;
      } else {
        cleanParagraphs.push(`[P.${pIdx + 1}] ${buffer}`);
        buffer = normalizedLine;
      }
    });
    if (buffer) cleanParagraphs.push(`[P.${pIdx + 1}] ${buffer}`);
  });

  const compactNewsText = cleanParagraphs.join("\n").slice(0, 6500);
  cleanNewsCache[reportDate] = compactNewsText;
  localStorage.setItem("p15_clean_news_cache", JSON.stringify(cleanNewsCache));

  const macro = [], steel = [], comp = [], tw = [];
  cleanParagraphs.forEach(p => {
    const low = p.toLowerCase();
    if (p.length < 32) return;
    if (macro.length < 4 && (low.includes("antidumping") || low.includes("anti-dumping") || low.includes("tariff") || low.includes("duty") || low.includes("duties") || low.includes("safeguard") || low.includes("cbam") || low.includes("quota"))) {
      macro.push(p);
    } else if (tw.length < 4 && (low.includes("taiwan") || low.includes("vietnam") || low.includes("formosa") || low.includes("hoa phat") || low.includes("csc") || low.includes("china steel"))) {
      tw.push(p);
    } else if (comp.length < 4 && (low.includes("baosteel") || low.includes("posco") || low.includes("hyundai") || low.includes("vinmetal") || low.includes("primetals") || low.includes("arcelor") || low.includes("nippon") || low.includes("jfe") || low.includes("stegra") || low.includes("tata"))) {
      comp.push(p);
    } else if (steel.length < 4 && (low.includes("midwest") || low.includes("northern europe") || low.includes("cold-rolled") || low.includes("hot-rolled") || low.includes("galvanized") || low.includes("index") || low.includes("hrc") || low.includes("crc"))) {
      steel.push(p);
    }
  });

  const existingDb = (window.DB?.marketSummaries || []).find(s => s.date === reportDate);
  if (existingDb) {
    existingDb.cleanNewsText = compactNewsText;
  }

  const autoObj = {
    date: reportDate,
    source: `${fileName} (自動萃取)`,
    cleanNewsText: compactNewsText,
    macroPolicy: macro.length ? macro : ["本期無新增重大關稅裁決"],
    steelDynamics: steel.length ? steel : ["詳見下方扁平材報價明細表"],
    competitorMoves: comp.length ? comp : ["本期無新增主要競廠調盤公告"],
    taiwanAsia: tw.length ? tw : ["亞洲區域行情持穩盤整"],
    p15Action: "已設定本機 Gemini API Key 者將自動產出中文摘要；未設定者可點「📋 複製精簡新聞給 AI（省 85% Token）」貼回。"
  };

  extraMarketSummaries = [autoObj, ...extraMarketSummaries.filter(s => s.date !== reportDate)];
  localStorage.setItem("p15_market_summaries_extra", JSON.stringify(extraMarketSummaries));
  if (window.DB) {
    window.DB.marketSummaries = getAllMarketSummaries();
  }
  return compactNewsText;
}

function setMarketTableMode(mode) {
  currentMarketTableMode = mode;
  const btnLatest = document.getElementById("tbl-mode-LATEST");
  const btnHist = document.getElementById("tbl-mode-HISTORY");
  if (btnLatest && btnHist) {
    btnLatest.className = "px-3 py-1 " + (mode === "LATEST" ? "font-bold bg-blue-900 text-white" : "font-semibold bg-white text-slate-700 hover:bg-slate-100");
    btnHist.className = "px-3 py-1 " + (mode === "HISTORY" ? "font-bold bg-blue-900 text-white" : "font-semibold bg-white text-slate-700 hover:bg-slate-100");
  }
  renderMarketPrices();
}

function updateMarketDateBadge() {
  const badgeEl = document.getElementById("marketDateBadge");
  if (!badgeEl) return;
  const localMeta = JSON.parse(localStorage.getItem("p15_market_meta") || "null");
  const dbDate = window.DB?.marketUpdatedAt || window.DB?.lastUpdated || "2026-12-07";
  const dbSource = window.DB?.marketSource || "data/db.json 線上資料庫";
  const histCount = getAllPriceHistory().length;

  if (localMeta && localMeta.date) {
    badgeEl.innerText = `📅 目前基準日：${localMeta.date}（歷史庫已累積 ${histCount} 筆）`;
  } else {
    badgeEl.innerText = `📅 目前基準日：${dbDate}（歷史庫已累積 ${histCount} 筆｜${dbSource}）`;
  }
}

function renderMarketPrices() {
  updateMarketDateBadge();
  renderPriceTrendChart();
  renderMarketSummaries();

  const tbody = document.getElementById("competitorTableBody");
  if (!tbody) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  let rowsToRender = [];
  if (currentMarketTableMode === "HISTORY") {
    const hist = getAllPriceHistory().slice().sort((a, b) => b.date.localeCompare(a.date));
    rowsToRender = hist.map(h => ({
      region: h.region,
      country: h.country,
      mill: h.label,
      product: h.product,
      price: h.rawPrice,
      note: `[${h.date}] ${h.change}`
    }));
  } else {
    const dbCompetitors = Array.isArray(window.DB?.competitors) ? window.DB.competitors : [];
    rowsToRender = extraMarketPrices.length > 0
      ? [...extraMarketPrices, ...dbCompetitors.filter(c => !String(c.mill || "").includes("(MB-STE-"))]
      : (dbCompetitors.length > 0 ? dbCompetitors : DEFAULT_FAST_PRICES);
  }

  const filtered = rowsToRender.filter(item => {
    if (region !== "ALL" && item.region && !item.region.includes(region)) return false;
    if (search && !JSON.stringify(item).toLowerCase().includes(search)) return false;
    return true;
  });

  tbody.innerHTML = filtered.map(item => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-2.5 px-4 font-bold text-slate-800 whitespace-nowrap">${item.region || "-"}</td>
      <td class="py-2.5 px-4 font-semibold text-blue-900">
        <span class="text-[11px] text-slate-500 block">${item.country || ""}</span>
        <span>${item.mill || "-"}</span>
      </td>
      <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-slate-100 font-semibold">${item.product || "-"}</span></td>
      <td class="py-2.5 px-4 font-extrabold text-emerald-800 whitespace-nowrap">${item.price || "-"}</td>
      <td class="py-2.5 px-4 text-xs text-slate-600 leading-relaxed">${item.note || "-"}</td>
    </tr>
  `).join("");
}

function handlePdfDragOver(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("pdfDropZone")?.classList.add("border-blue-700", "bg-blue-100", "scale-[1.01]");
}

function handlePdfDragLeave(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("pdfDropZone")?.classList.remove("border-blue-700", "bg-blue-100", "scale-[1.01]");
}

function handlePdfDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("pdfDropZone")?.classList.remove("border-blue-700", "bg-blue-100", "scale-[1.01]");
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    handleFastmarketsPdfUpload({ target: { files: [files[0]], value: "" } });
  }
}

function extractReportDateFromFileOrText(fileName, fullText) {
  const fnMatch = fileName.match(/(20\d{2})(\d{2})(\d{2})/);
  if (fnMatch) return `${fnMatch[1]}-${fnMatch[2]}-${fnMatch[3]}`;
  const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };
  const txtMatch = fullText.match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})/i);
  if (txtMatch) {
    return `${txtMatch[3]}-${monthMap[txtMatch[2].slice(0, 3).toLowerCase()] || "01"}-${txtMatch[1].padStart(2, "0")}`;
  }
  return new Date().toISOString().slice(0, 10);
}

async function handleFastmarketsPdfUpload(event) {
  const file = event.target?.files?.[0];
  if (!file) return;

  const statusEl = document.getElementById("pdfParseStatus");
  if (statusEl) statusEl.innerText = "⏳ 正在解析 PDF 報價表與新聞摘要...";

  const fname = file.name.toLowerCase();
  if (fname.includes("amm news")) {
    alert("⚠️ 您上傳的是「AMM news」（非鐵金屬與廢鋼日報），裡面不包含冷軋、熱軋與鍍鋅價格表！\n\n請改選檔名為「Fastmarkets Steel prices & news Daily ...pdf」的檔案。");
    if (event.target) event.target.value = "";
    if (statusEl) statusEl.innerText = "❌ 檔案不符（非 Steel prices & news）";
    return;
  }
  if (fname.includes("steel news daily") && !fname.includes("prices")) {
    alert("⚠️ 您上傳的是「Steel news Daily」（7 頁純新聞精簡版），裡面沒有完整價格表！\n\n請改選檔名為「Fastmarkets Steel prices & news Daily ...pdf」（約 16 頁完整版）的檔案。");
    if (event.target) event.target.value = "";
    if (statusEl) statusEl.innerText = "❌ 檔案不符（無價格表）";
    return;
  }

  try {
    if (!window.pdfjsLib) {
      throw new Error("PDF 解析元件尚未載入完成，請確認網路連線後重新整理頁面。");
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    let allLatest = [];
    let allHistory = [];
    let pagesTextArray = [];
    let columnAwareNewsArray = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const midX = (viewport.width || 595) * 0.49;
      const textContent = await page.getTextContent();

      const linesMap = {};
      const leftMap = {};
      const rightMap = {};

      textContent.items.forEach(item => {
        const x = item.transform[4];
        const y = Math.round(item.transform[5] / 4) * 4;
        if (!linesMap[y]) linesMap[y] = [];
        linesMap[y].push({ x, str: item.str });

        const targetCol = x < midX ? leftMap : rightMap;
        if (!targetCol[y]) targetCol[y] = [];
        targetCol[y].push({ x, str: item.str });
      });

      const buildLines = (mapObj) => Object.keys(mapObj).map(Number).sort((a, b) => b - a).map(y =>
        mapObj[y].sort((a, b) => a.x - b.x).map(i => i.str).join(" ").replace(/\s+/g, " ").trim()
      ).filter(Boolean);

      const pageText = buildLines(linesMap).join("\n");
      pagesTextArray.push(pageText);

      const colText = [...buildLines(leftMap), ...buildLines(rightMap)].join("\n");
      columnAwareNewsArray.push(colText);

      if (pageText.includes("MB-STE-")) {
        const { latestList, historyList } = parseFastmarketsBlockWithHistory(pageText);
        allLatest.push(...latestList);
        allHistory.push(...historyList);
      }
    }

    const uniqueMap = new Map();
    allLatest.forEach(item => {
      const codeMatch = item.mill.match(/\((MB-[A-Z]{3}-\d{4})\)/);
      const key = codeMatch ? codeMatch[1] : item.mill;
      if (!uniqueMap.has(key)) uniqueMap.set(key, item);
    });
    const finalItems = Array.from(uniqueMap.values());

    if (finalItems.length === 0) {
      alert("⚠️ 未在 PDF 中偵測到冷軋 (CR)、熱軋 (HR) 或鍍鋅 (HDG/GL) 價格代碼。\n請確認上傳的是「Fastmarkets Steel prices & news Daily」完整版 PDF。");
      if (statusEl) statusEl.innerText = "⚠️ 未找到扁平材價格表";
    } else {
      const reportDate = extractReportDateFromFileOrText(file.name, pagesTextArray[0] || "");
      localStorage.setItem("p15_market_meta", JSON.stringify({ date: reportDate, source: file.name }));

      extraMarketPrices = finalItems;
      localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));

      const totalHist = mergePriceHistory(allHistory);
      const compactNewsText = autoExtractNewsSummaryFromPdfPages(columnAwareNewsArray, reportDate, file.name);

      let aiSummaryGenerated = false;
      if (getLocalGeminiApiKey() && compactNewsText) {
        if (statusEl) statusEl.innerText = "🤖 正在透過本機 Gemini API Key 產出中文四大摘要與 P15 建議...";
        try {
          const aiObj = await generateSummaryViaLocalGemini(compactNewsText, reportDate, file.name);
          if (aiObj) {
            upsertMarketSummaryObject({
              date: aiObj.date || reportDate,
              source: aiObj.source || `${file.name} (Gemini 摘要)`,
              cleanNewsText: compactNewsText,
              macroPolicy: Array.isArray(aiObj.macroPolicy) ? aiObj.macroPolicy : [],
              steelDynamics: Array.isArray(aiObj.steelDynamics) ? aiObj.steelDynamics : [],
              competitorMoves: Array.isArray(aiObj.competitorMoves) ? aiObj.competitorMoves : [],
              taiwanAsia: Array.isArray(aiObj.taiwanAsia) ? aiObj.taiwanAsia : [],
              p15Action: aiObj.p15Action || ""
            });
            aiSummaryGenerated = true;
          }
        } catch (aiErr) {
          console.warn("本機 Gemini 摘要呼叫略過（保留離線快篩摘要）:", aiErr);
        }
      }

      if (window.DB) {
        const oldManualCompetitors = (window.DB.competitors || []).filter(c => !String(c.mill || "").includes("(MB-STE-"));
        window.DB.competitors = [...finalItems, ...oldManualCompetitors];
        window.DB.marketUpdatedAt = reportDate;
        window.DB.marketSource = file.name;
        if (typeof saveDraftToLocal === "function") saveDraftToLocal();
      }

      renderMarketPrices();
      if (typeof checkStaleDataReminder === "function") checkStaleDataReminder();

      const crCount = finalItems.filter(i => i.product === "CR").length;
      const hrCount = finalItems.filter(i => i.product === "HR").length;
      const hdgCount = finalItems.filter(i => i.product === "HDG/GL").length;
      if (statusEl) {
        statusEl.innerText = `✅ 已更新 ${reportDate} 報價（CR ${crCount} / HR ${hrCount} / HDG ${hdgCount}）｜歷史庫累計 ${totalHist.length} 筆${aiSummaryGenerated ? "｜已產出中文四大摘要" : ""}`;
      }
      alert(`✅ PDF 解析與歷史累加完成！（基準日：${reportDate}）\n• 本次最新報價：CR ${crCount} 筆、HR ${hrCount} 筆、HDG/GL ${hdgCount} 筆\n• 歷史價格資料庫累計：${totalHist.length} 筆數據點\n• 新聞摘要：${aiSummaryGenerated ? "已透過本機 Gemini API Key 自動產出中文四大摘要與 P15 建議" : "已建立精簡快取（可一鍵複製省 85% Token）"}`);
    }
  } catch (err) {
    console.error("PDF 解析失敗:", err);
    alert("❌ 解析 PDF 時發生錯誤：" + err.message);
    if (statusEl) statusEl.innerText = "❌ 解析失敗";
  } finally {
    if (event.target) event.target.value = "";
  }
}

function importFastmarketsText() {
  const raw = document.getElementById("fastmarketsPasteInput")?.value || "";
  if (!raw.trim()) return;
  const parts = raw.split(",").map(s => s.trim());
  if (parts.length >= 4) {
    extraMarketPrices.unshift({
      region: parts[0] || "北美",
      country: parts[1] || "市場指標",
      mill: parts[2] || "手動快貼",
      product: parts[3] || "CR",
      price: parts[4] || "-",
      note: parts[5] || "手動快貼補充"
    });
    localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));
    document.getElementById("fastmarketsPasteInput").value = "";
    renderMarketPrices();
  }
}

function resetMarketPrices() {
  if (confirm("確定要清除本機瀏覽器暫存，還原為 GitHub 線上版 data/db.json 的歷史價格與摘要嗎？")) {
    extraMarketPrices = [];
    extraPriceHistory = [];
    extraMarketSummaries = [];
    cleanNewsCache = {};
    localStorage.removeItem("p15_market_prices_extra");
    localStorage.removeItem("p15_price_history_extra");
    localStorage.removeItem("p15_market_summaries_extra");
    localStorage.removeItem("p15_clean_news_cache");
    localStorage.removeItem("p15_market_meta");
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

window.getLocalGeminiApiKey = getLocalGeminiApiKey;
window.syncLocalGeminiKeyInput = syncLocalGeminiKeyInput;
window.saveLocalGeminiApiKey = saveLocalGeminiApiKey;
window.clearLocalGeminiApiKey = clearLocalGeminiApiKey;
window.setChartProduct = setChartProduct;
window.renderPriceTrendChart = renderPriceTrendChart;
window.exportPriceHistoryCsv = exportPriceHistoryCsv;
window.renderMarketSummaries = renderMarketSummaries;
window.copyCompactNewsPromptForAi = copyCompactNewsPromptForAi;
window.applySummaryJsonPaste = applySummaryJsonPaste;
window.openEditSummaryModal = openEditSummaryModal;
window.saveMarketSummaryForm = saveMarketSummaryForm;
window.setMarketTableMode = setMarketTableMode;
window.renderMarketPrices = renderMarketPrices;
window.handlePdfDragOver = handlePdfDragOver;
window.handlePdfDragLeave = handlePdfDragLeave;
window.handlePdfDrop = handlePdfDrop;
window.handleFastmarketsPdfUpload = handleFastmarketsPdfUpload;
window.importFastmarketsText = importFastmarketsText;
window.resetMarketPrices = resetMarketPrices;
window.renderTradeBarriers = renderTradeBarriers;
window.addNewBarrierRule = addNewBarrierRule;

document.addEventListener("DOMContentLoaded", () => {
  syncLocalGeminiKeyInput();
  renderMarketPrices();
  renderTradeBarriers();
});
