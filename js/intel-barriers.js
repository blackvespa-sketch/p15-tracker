// js/intel-barriers.js - V6.16 全球行情長期趨勢圖 (Chart.js) + 每日新聞摘要庫 + Fastmarkets PDF 拖曳自動擷取 + 本機 Gemini API Key + 各國貿易壁壘庫

const DEFAULT_FAST_PRICES = [
  { region: "北美", country: "美國", mill: "Steel cold-rolled coil, fob mill US (MB-STE-0185)", product: "CR", price: "\$1,764/MT (原 \$80/cwt)", note: "[2026-12-03] 漲跌 1 (1.27%)" },
  { region: "北美", country: "美國", mill: "Steel cold-rolled coil, import, ddp Houston (MB-STE-0181)", product: "CR", price: "\$1,301–\$1,356/MT (原 \$1,180–\$1,230/ST)", note: "[2026-12-02] 漲跌 -30 (-2.43%)" },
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
      { item: "Section 232 鋼鐵關稅", rate: "50% (現行稅率)", status: "本土冷軋達 \$1,600~1,700/ST，進口仍具套利空間" },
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
    cons: "① 杭鋼低價冷軋（CFR \$670~680）成為一般級比價基準；② 英國加工後若再銷往歐盟，客戶會顧慮原產地追溯與歐盟 AD 連動。"
  },
  {
    region: "韓國",
    country: "🇰🇷 韓國 (South Korea)",
    badge: "零關稅｜對中熱軋實施 MIP",
    badgeColor: "bg-blue-100 text-blue-900 border-blue-300",
    tariffs: [
      { item: "MFN 基礎關稅 / 冷軋 AD", rate: "0% (自由貿易)", status: "船期短（2-3 天），補庫快速" },
      { item: "對中國熱軋反傾銷 MIP", rate: "最低限價約 \$731~737", status: "預計 1 月終裁，越南料趁勢搶進" }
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

// ==================== 0. 本機 Gemini API Key 管理（僅存瀏覽器 localStorage） ====================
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
      ? `✅ 已設定本機 Gemini API Key（僅存於本機 localStorage，不會上傳 GitHub）`
      : `ℹ️ 未設定本機 Key（目前使用「一鍵複製精簡新聞」搭配外部 Gemini 對話框，省約 85% Token）`;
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
  alert("✅ 已儲存本機 Gemini API Key（僅存於此瀏覽器 localStorage，不會寫入 GitHub 儲存庫）。");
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
    throw new Error("此 API Key 帳號目前沒有任何支援文字生成的可用模型，請至 Google AI Studio 確認專案權限。");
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

// ==================== 1. 智慧單位換算與區域/產品辨識 ====================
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

  if (d.includes("\$/cwt") || d.includes("usd/cwt")) {
    const mtLow = Math.round(lowVal * 22.0462);
    const mtMid = Math.round(midVal * 22.0462);
    const origStr = hasHigh ? `$${lowVal}–${highVal}/cwt` : `$${lowVal}/cwt`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–$${fmtInt(highVal * 22.0462)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return { priceMt: mtMid, currency: "USD", text: `${mtStr} (原 ${origStr})` };
  }
  if (d.includes("short ton") || d.includes("\$/st")) {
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
  if (d.includes("\$/tonne") || d.includes("usd/tonne")) {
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
  const symbolRegex = /^(MB-[A-Z]{3}-\d{4})\b(.*)\$/;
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

    const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug