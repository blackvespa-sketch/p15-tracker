// js/p15-shared-config.js
// 全站單一真相共用設定檔（供 index.html 與 briefing.html 共同引用）
(function () {
  window.P15_SHARED_CONFIG = {
    EU_DEFAULTS: {
      discountEur: 40,
      fxEurUsd: 1.07,
      freightUsdMt: 85,      // 統一採較保守海運預設值（USD/MT）
      adRatePct: 20.7,       // (EU) 2026/2547 中鋼／中鴻基準
      adRefNote: "(EU) 2026/2547",
      quotaStatus: "in-quota",
      portEur: 28,
      clearanceEur: 5,
      portCustomsEur: 33,    // 港雜 + 清關（EUR/MT）
      inlandEur: 35,
      marginUsd: 5,
      marginEur: 5
    },
    CBAM: {
      defaultEurMt: 72,
      defaultLabel: "2034 無免費額度全額曝險參考上限",
      linear2027HintEurMt: 4,
      linear2027HintLabel: "簡化 5% 參考 ~€4（不含基準超標差額）｜2034 全額曝險 €72｜買方自理",
      transitional2026Note: "僅供 2026 漸進期 2.5% 基準超標參考：(1.85−1.37)×2.5%×€85＝€1.02/MT；非共用預設 €72／2034 全額上限，亦非 2027 實付值",
      buyerResponsibilityNote: "CBAM 一律買方自理（非我方 FOB/CFR 報價內含項目）"
    },
    US_FALLBACK: {
      crcUsdSt: 1685,
      crcUsdMt: 1857.4,
      asOf: "2026-12-23",
      source: "SteelOrbis（離線預設／未查證）"
    },
    EU_FALLBACK: {
      crcEurMt: 920,
      asOf: "2026-12-16",
      source: "Fastmarkets（離線預設／未查證）"
    }
  };
})();
