// js/calc-eu.js - 歐盟 DDP 完稅成本與 CBAM 概算引擎

function calcEU() {
    // 1. 取得美元輸入值與匯率
    const fobUsd = parseFloat(document.getElementById("eu-fob-usd").value) || 0;
    const freightUsd = parseFloat(document.getElementById("eu-freight-usd").value) || 0;
    const marginUsd = parseFloat(document.getElementById("eu-lugano-margin").value) || 0;
    const fx = parseFloat(document.getElementById("eu-fx").value) || 1;
    
    // 計算 USD CIF
    const cifUsd = fobUsd + freightUsd + marginUsd;
    document.getElementById("eu-cif-usd-res").innerText = `$${cifUsd.toFixed(2)}`;
    
    // 換算 EUR CIF
    const cifEur = cifUsd / fx;
    document.getElementById("eu-cif-eur-res").innerText = `€${cifEur.toFixed(2)}`;
    
    // 2. 取得歐洲進口稅費
    const adPct = parseFloat(document.getElementById("eu-ad-pct").value) || 0;
    const cbam = parseFloat(document.getElementById("eu-cbam").value) || 0;
    const port = parseFloat(document.getElementById("eu-port").value) || 0;
    const clearance = parseFloat(document.getElementById("eu-clearance").value) || 0;
    
    // AD 關稅 (依 CIF 基準)
    const adCost = cifEur * (adPct / 100);
    
    // 3. 取得在地交付成本
    const financePct = parseFloat(document.getElementById("eu-finance-pct").value) || 0;
    const financeDays = parseFloat(document.getElementById("eu-finance-days").value) || 0;
    const inland = parseFloat(document.getElementById("eu-inland").value) || 0;
    const commPct = parseFloat(document.getElementById("eu-comm-pct").value) || 0;
    
    // 計算融資成本: (CIF + AD + Port + Clearance) * 年化利率 * (天數/360) (簡化估算)
    const baseForFinance = cifEur + adCost + port + clearance + cbam; 
    const financeCost = baseForFinance * (financePct / 100) * (financeDays / 360);
    
    // 計算目標 DDP 成本 (不含佣金)
    const costBeforeComm = baseForFinance + financeCost + inland;
    
    // 計算佣金 (依最終 DDP 金額反推，或直接以外加計算，此處依外加簡化)
    // 假設佣金 = costBeforeComm * (commPct / (100 - commPct))
    const commCost = costBeforeComm * (commPct / (100 - commPct));
    
    // 最終 DDP
    const finalDDP = costBeforeComm + commCost;
    
    // 4. 更新右側顯示面板
    document.getElementById("res-cif").innerText = `€${cifEur.toFixed(2)}`;
    document.getElementById("res-ad").innerText = `€${adCost.toFixed(2)}`;
    document.getElementById("res-cbam").innerText = `€${cbam.toFixed(2)}`;
    document.getElementById("res-port").innerText = `€${(port + clearance).toFixed(2)}`;
    document.getElementById("res-finance").innerText = `€${financeCost.toFixed(2)}`;
    document.getElementById("res-inland").innerText = `€${inland.toFixed(2)}`;
    document.getElementById("res-comm").innerText = `€${commCost.toFixed(2)}`;
    
    document.getElementById("res-ddp").innerText = `€${finalDDP.toFixed(2)}`;
}

// 頁面載入時自動試算一次
document.addEventListener("DOMContentLoaded", () => {
    // 延遲執行以確保 DOM 完全載入
    setTimeout(calcEU, 500);
});
