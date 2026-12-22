#!/usr/bin/env python3
"""Render P15 Steel Market Daily Briefing visual card (PNG) via Playwright.

Reads:
  - data/muse_daily.json
  - data/muse_indicators.json

Outputs:
  - High-resolution PNG card (width=1000px, device_scale_factor=2, auto height)

Standalone usage:
  python scripts/render_muse_daily_card.py
  python scripts/render_muse_daily_card.py --out out/muse_daily_card.png
  python scripts/render_muse_daily_card.py --html-only --out out/muse_daily_card.html
"""
import argparse
from datetime import date as _date, datetime as _datetime, timedelta as _timedelta, timezone as _timezone
import html
import json
import os
import re
from pathlib import Path

NOISE_RE = re.compile(r"(鋼筋|長材|線材|黃金|美股|標普|那斯達克|道瓊|rebar|wire rod|long steel|gold|s&p|nasdaq|dow jones)", re.I)

CARD_WIDTH = 1000

LEVEL_STYLES = {
    "red": {
        "bar": "#DC2626",
        "bg": "#FEF2F2",
        "text": "#991B1B",
        "border": "#FECACA",
        "label": "高優先",
    },
    "yellow": {
        "bar": "#D97706",
        "bg": "#FFFBEB",
        "text": "#92400E",
        "border": "#FDE68A",
        "label": "警戒",
    },
    "blue": {
        "bar": "#2563EB",
        "bg": "#EFF6FF",
        "text": "#1E40AF",
        "border": "#BFDBFE",
        "label": "動態",
    },
}

SIGNAL_BADGE = {
    "bullish": ("偏多", "#ECFDF5", "#065F46", "#A7F3D0"),
    "bearish": ("偏空", "#FEF2F2", "#991B1B", "#FECACA"),
    "neutral": ("中性", "#F1F5F9", "#334155", "#CBD5E1"),
}

MARKET_META = {
    "EU": ("🇪🇺", "歐盟 EU"),
    "US": ("🇺🇸", "美國 US"),
    "USA": ("🇺🇸", "美國 US"),
    "ASIA": ("🌏", "亞洲 Asia"),
    "SEA": ("🌏", "東南亞 SEA"),
    "TW": ("🇹🇼", "台灣 TW"),
    "台灣": ("🇹🇼", "台灣 TW"),
    "歐盟": ("🇪🇺", "歐盟 EU"),
    "美國": ("🇺🇸", "美國 US"),
    "CN": ("🇨🇳", "中國 CN"),
    "中國": ("🇨🇳", "中國 CN"),
    "JP": ("🇯🇵", "日本 JP"),
    "日本": ("🇯🇵", "日本 JP"),
    "KR": ("🇰🇷", "韓國 KR"),
    "韓國": ("🇰🇷", "韓國 KR"),
    "BR": ("🇧🇷", "巴西 BR"),
    "巴西": ("🇧🇷", "巴西 BR"),
    "MX": ("🇲🇽", "墨西哥 MX"),
    "墨西哥": ("🇲🇽", "墨西哥 MX"),
    "IN": ("🇮🇳", "印度 IN"),
    "印度": ("🇮🇳", "印度 IN"),
    "VN": ("🇻🇳", "越南 VN"),
    "越南": ("🇻🇳", "越南 VN"),
    "UK": ("🇬🇧", "英國 UK"),
    "英國": ("🇬🇧", "英國 UK"),
    "CA": ("🇨🇦", "加拿大 CA"),
    "加拿大": ("🇨🇦", "加拿大 CA"),
    "TR": ("🇹🇷", "土耳其 TR"),
    "土耳其": ("🇹🇷", "土耳其 TR"),
}

LAMP_COLORS = {
    "red": "#DC2626",
    "yellow": "#D97706",
    "green": "#059669",
    "blue": "#2563EB",
    "none": "#CBD5E1",
}


def resolve_flag(label):
    raw = str(label or "").strip()
    if not raw:
        return "🌐"
    key = raw.upper()
    if key in MARKET_META:
        return MARKET_META[key][0]
    for k, (flag, _) in MARKET_META.items():
        if k in raw:
            return flag
    return "🌐"


def resolve_lamp_emoji(level):
    lv = str(level or "").strip().lower()
    if lv in ("red", "high"):
        return "🔴"
    if lv in ("yellow", "medium"):
        return "🟡"
    if lv in ("blue", "info", "low", "green"):
        return "🔵"
    return "⚪"


def is_noise_text(*parts):
    return bool(NOISE_RE.search(" ".join(str(p or "") for p in parts)))


def fmt_arrow_change(obj):
    if not isinstance(obj, dict):
        return ""
    if obj.get("change_pct") is not None:
        v = float(obj["change_pct"])
        if v > 0:
            return f"▲ +{v:.1f}%（FOB 挺價）"
        if v < 0:
            return f"▼ {v:.1f}%（FOB 承壓）"
        return "→ 0.0%（FOB 中性）"
    if obj.get("change") is not None:
        v = float(obj["change"])
        u = obj.get("change_unit") or ""
        if v > 0:
            return f"▲ +{v:g} {u}（FOB 挺價）"
        if v < 0:
            return f"▼ {v:g} {u}（FOB 承壓）"
        return f"→ 0 {u}（FOB 中性）"
    return ""


def render_opportunity_zone(daily_data):
    raw_date = str((daily_data or {}).get("date") or "").strip()[:10]
    try:
        today = _date.fromisoformat(raw_date)
    except ValueError:
        tz_tw = _timezone(_timedelta(hours=8))
        today = _datetime.now(tz_tw).date()
    d_mtc = (_date(2026, 10, 1) - today).days
    d_cbam_sale = (_date(2027, 2, 1) - today).days
    d_cbam_decl = (_date(2027, 9, 30) - today).days
    mtc_text = f"倒數 {d_mtc} 天" if d_mtc >= 0 else f"已生效（第 {abs(d_mtc)} 天）"

    green_remedies = [
        r for r in (daily_data.get("trade_remedies") or [])
        if isinstance(r, dict) and r.get("taiwan_signal") == "green" and not is_noise_text(r.get("product"))
    ]
    ad_summary = " · ".join(
        f"{resolve_flag(r.get('importing_country'))} {esc(r.get('importing_country'))}{esc(r.get('product'))}({esc(r.get('stage'))})"
        for r in green_remedies[:3]
    ) or "持續監控各國重大 AD 立案"

    return f"""
      <section class="section">
        <div class="section-title">
          <span class="section-bar" style="background:#DC2626;"></span>
          <span>🚨 轉單與銷售機會專區</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;">
          <div class="action-card" style="border-left-color:#DC2626;padding:12px 14px;">
            <div style="font-size:12px;font-weight:800;color:#991B1B;">⚖️ 重大 AD 立案與轉單</div>
            <div style="font-size:12.5px;color:#334155;line-height:1.45;">{ad_summary}</div>
          </div>
          <div class="action-card" style="border-left-color:#D97706;padding:12px 14px;">
            <div style="font-size:12px;font-weight:800;color:#92400E;">🇪🇺 歐盟 50% 超額關稅</div>
            <div style="font-size:12.5px;color:#334155;line-height:1.45;">優先鎖定配額內訂單，競國配額耗盡時守台灣 FOB 溢價。</div>
          </div>
          <div class="action-card" style="border-left-color:#0284C7;padding:12px 14px;">
            <div style="font-size:12px;font-weight:800;color:#075985;">📜 2026/10/01 Melt &amp; Pour MTC 查驗</div>
            <div style="font-size:12.5px;color:#334155;line-height:1.45;">{esc(mtc_text)} · 報價須確認可追溯熔鑄產地 MTC。</div>
          </div>
          <div class="action-card" style="border-left-color:#059669;padding:12px 14px;">
            <div style="font-size:12px;font-weight:800;color:#065F46;">🌿 CBAM 憑證與首次申報倒數</div>
            <div style="font-size:12.5px;color:#334155;line-height:1.45;">2027/02/01 開賣：<b>{d_cbam_sale} 天</b> ｜ 2027/09/30 首報：<b>{d_cbam_decl} 天</b></div>
          </div>
        </div>
      </section>
    """


def esc(value):
    return html.escape(str(value if value is not None else ""), quote=True)


def fmt_num(val, decimals=0):
    if val is None:
        return "—"
    try:
        num = float(val)
    except (TypeError, ValueError):
        return esc(val)
    if decimals == 0:
        return f"{num:,.0f}"
    return f"{num:,.{decimals}f}"


def fmt_signed(val, decimals=1, suffix=""):
    if val is None:
        return "—"
    try:
        num = float(val)
    except (TypeError, ValueError):
        return esc(val)
    sign = "+" if num > 0 else ""
    return f"{sign}{num:.{decimals}f}{suffix}"


def resolve_action_level(card):
    explicit = str(card.get("level") or card.get("signal") or card.get("color") or "").strip().lower()
    if explicit in LEVEL_STYLES:
        return explicit
    priority = str(card.get("priority") or "").strip().lower()
    action_type = str(card.get("action_type") or "").strip()
    if priority == "high":
        return "red"
    if action_type == "控風險":
        return "yellow"
    return "blue"


def format_market(market):
    raw = str(market or "").strip()
    if not raw:
        return "🌐 市場"
    key = raw.upper()
    if key in MARKET_META:
        flag, label = MARKET_META[key]
        return f"{flag} {label}"
    return esc(raw)


def render_kpi_cards(indicators_data):
    inds = (indicators_data or {}).get("indicators") or {}
    cards = []

    # 1. AISI 產能利用率
    aisi = inds.get("aisi") or {}
    util = aisi.get("capability_utilization_pct")
    prev_util = aisi.get("prev_week_utilization_pct")
    wow_pct = aisi.get("production_wow_pct")
    aisi_sig = str(aisi.get("signal") or "neutral").lower()
    sig_label, sig_bg, sig_fg, sig_bd = SIGNAL_BADGE.get(aisi_sig, SIGNAL_BADGE["neutral"])
    aisi_sub_parts = []
    if prev_util is not None:
        aisi_sub_parts.append(f"前週 {fmt_num(prev_util, 1)}%")
    if wow_pct is not None:
        aisi_sub_parts.append(f"產量 {fmt_signed(wow_pct, 1, '%')}")
    aisi_sub = " · ".join(aisi_sub_parts) or "美國粗鋼週度數據"
    aisi_date = aisi.get("as_of") or aisi.get("week_ending") or ""

    cards.append(f"""
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">🇺🇸 AISI 產能利用率</span>
          <span class="pill" style="background:{sig_bg};color:{sig_fg};border-color:{sig_bd};">{esc(sig_label)}</span>
        </div>
        <div class="kpi-value">{fmt_num(util, 1)}<span class="kpi-unit">%</span></div>
        <div class="kpi-meta">{esc(aisi_sub)}</div>
        <div class="kpi-date">基準 {esc(aisi_date)} · ≥78% 偏多</div>
      </div>
    """)

    # 2. SIMA 台灣輸美冷軋（量 / 單價）
    sima = inds.get("sima_crc") or {}
    countries = sima.get("countries") or []
    tw = next((c for c in countries if str(c.get("country", "")).lower() == "taiwan"), None)
    periods = sorted((tw or {}).get("periods") or [], key=lambda p: p.get("period", ""))
    latest_p = periods[-1] if periods else {}
    prev_p = periods[-2] if len(periods) >= 2 else {}

    tw_qty = latest_p.get("quantity_mt")
    tw_unit = latest_p.get("unit_value_usd_mt")
    prev_unit = prev_p.get("unit_value_usd_mt")
    period_label = latest_p.get("period") or ""
    is_partial = "partial" in str(latest_p.get("data_type", "")).lower()
    unit_delta_pct = None
    if tw_unit is not None and prev_unit:
        unit_delta_pct = (float(tw_unit) - float(prev_unit)) / float(prev_unit) * 100.0

    if unit_delta_pct is not None and unit_delta_pct >= 5:
        s_badge = SIGNAL_BADGE["bullish"]
        s_text = f"單價 {fmt_signed(unit_delta_pct, 1, '%')}"
    elif unit_delta_pct is not None and unit_delta_pct <= -5:
        s_badge = SIGNAL_BADGE["bearish"]
        s_text = f"單價 {fmt_signed(unit_delta_pct, 1, '%')}"
    else:
        s_badge = SIGNAL_BADGE["neutral"]
        s_text = f"單價 {fmt_signed(unit_delta_pct, 1, '%')}" if unit_delta_pct is not None else "許可量"

    qty_str = f"{fmt_num(tw_qty, 0)}" if tw_qty is not None else "—"
    unit_str = f"${fmt_num(tw_unit, 0)}/MT" if tw_unit is not None else "—"
    partial_tag = "（未滿月）" if is_partial else ""
    sima_date = sima.get("as_of") or period_label

    cards.append(f"""
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">🇹🇼 SIMA 輸美冷軋</span>
          <span class="pill" style="background:{s_badge[1]};color:{s_badge[2]};border-color:{s_badge[3]};">{esc(s_text)}</span>
        </div>
        <div class="kpi-value">{qty_str}<span class="kpi-unit"> MT</span></div>
        <div class="kpi-meta">申報均價 <strong>{esc(unit_str)}</strong> · {esc(period_label)}{esc(partial_tag)}</div>
        <div class="kpi-date">基準 {esc(sima_date)}</div>
      </div>
    """)

    # 3. SMU 庫存月數
    msci = inds.get("msci") or {}
    smu = msci.get("smu_proxy") or {}
    months = msci.get("flat_rolled_months_on_hand")
    if months is None:
        months = smu.get("flat_rolled_months_of_supply")
    prev_months = smu.get("prev_month_months_of_supply")
    ship_days = smu.get("shipping_days_of_supply")
    if months is not None and float(months) < 2.2:
        m_badge = SIGNAL_BADGE["bullish"]
    else:
        m_badge = SIGNAL_BADGE["neutral"]
    smu_sub_parts = []
    if prev_months is not None:
        smu_sub_parts.append(f"前月 {fmt_num(prev_months, 2)}")
    if ship_days is not None:
        smu_sub_parts.append(f"{fmt_num(ship_days, 1)} 出貨日")
    smu_sub = " · ".join(smu_sub_parts) or "北美服務中心扁平材"
    smu_date = msci.get("as_of") or ""

    cards.append(f"""
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">🇺🇸 SMU 庫存月數</span>
          <span class="pill" style="background:{m_badge[1]};color:{m_badge[2]};border-color:{m_badge[3]};">{esc(m_badge[0])}</span>
        </div>
        <div class="kpi-value">{fmt_num(months, 2)}<span class="kpi-unit"> 月</span></div>
        <div class="kpi-meta">{esc(smu_sub)}</div>
        <div class="kpi-date">基準 {esc(smu_date)} · &lt;2.2 偏多</div>
      </div>
    """)

    # 4. 歐盟 TARIC 配額餘額
    eu = inds.get("eu_taric_cat2") or {}
    rem_mt = eu.get("remaining_mt")
    rem_pct = eu.get("remaining_pct")
    critical = bool(eu.get("critical"))
    if critical or (rem_pct is not None and float(rem_pct) < 15):
        eu_badge = ("緊張", "#FEF2F2", "#991B1B", "#FECACA")
        bar_color = "#DC2626"
    elif rem_pct is not None and float(rem_pct) < 40:
        eu_badge = ("留意", "#FFFBEB", "#92400E", "#FDE68A")
        bar_color = "#D97706"
    else:
        eu_badge = ("充裕", "#ECFDF5", "#065F46", "#A7F3D0")
        bar_color = "#059669"

    bar_width = 0.0 if rem_pct is None else max(0.0, min(100.0, float(rem_pct)))
    eu_date = eu.get("as_of") or ""
    order_no = eu.get("order_number") or ""

    cards.append(f"""
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">🇪🇺 EU 配額餘額</span>
          <span class="pill" style="background:{eu_badge[1]};color:{eu_badge[2]};border-color:{eu_badge[3]};">{esc(eu_badge[0])}</span>
        </div>
        <div class="kpi-value">{fmt_num(rem_pct, 1)}<span class="kpi-unit">%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:{bar_width:.1f}%;background:{bar_color};"></div></div>
        <div class="kpi-date">剩 {fmt_num(rem_mt, 0)} MT · {esc(order_no)} · {esc(eu_date)}</div>
      </div>
    """)

    return "\n".join(cards)


def render_action_cards(daily_data):
    cards = daily_data.get("action_cards") or []
    if not cards:
        return ""
    items = []
    for c in cards:
        level = resolve_action_level(c)
        st = LEVEL_STYLES[level]
        market = format_market(c.get("market"))
        action_type = esc(c.get("action_type") or "")
        headline = esc(c.get("headline") or "")
        rationale = esc(c.get("rationale") or "")
        badge_text = action_type or st["label"]
        # 減法原則：不放入 en_ammo，保持圖卡清爽好掃讀
        items.append(f"""
          <div class="action-card" style="border-left-color:{st['bar']};">
            <div class="action-head">
              <div class="action-tags">
                <span class="tag-level" style="background:{st['bg']};color:{st['text']};border-color:{st['border']};">{badge_text}</span>
                <span class="tag-market">{market}</span>
              </div>
              <span class="lamp-dot" style="background:{st['bar']};"></span>
            </div>
            <div class="action-headline">{headline}</div>
            <div class="action-rationale">{rationale}</div>
          </div>
        """)
    return f"""
      <section class="section">
        <div class="section-title">
          <span class="section-bar"></span>
          <span>今日業務決策行動卡</span>
          <span class="section-count">{len(cards)} 項</span>
        </div>
        <div class="action-list">
          {''.join(items)}
        </div>
      </section>
    """


def render_policy_alerts(daily_data):
    alerts = daily_data.get("policy_alerts") or []
    if not isinstance(alerts, list) or not alerts:
        return ""
    rows = []
    for a in alerts:
        if not isinstance(a, dict):
            continue
        if is_noise_text(a.get("topic"), a.get("impact")):
            continue
        level = str(a.get("level") or "blue").strip().lower()
        st = LEVEL_STYLES.get(level, LEVEL_STYLES["blue"])
        flag = resolve_flag(a.get("region"))
        lamp = resolve_lamp_emoji(level)
        region = esc(a.get("region") or "")
        topic = esc(a.get("topic") or "")
        impact = esc(a.get("impact") or "")
        rows.append(f"""
          <div class="radar-item" style="border-left-color:{st['bar']};">
            <div class="radar-head" style="justify-content:space-between;flex-wrap:nowrap;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                <span class="tag-level" style="background:{st['bg']};color:{st['text']};border-color:{st['border']};">{flag} {region or st['label']}</span>
                <span class="radar-topic">{topic}</span>
              </div>
              <span style="font-size:13px;line-height:1;flex-shrink:0;" title="燈號">{lamp}</span>
            </div>
            <div class="radar-body">{impact}</div>
          </div>
        """)
    if not rows:
        return ""
    return f"""
      <div class="radar-col">
        <div class="radar-title">🏛️ 政策與關稅雷達</div>
        <div class="radar-list">{''.join(rows)}</div>
      </div>
    """


def render_competitor_watch(daily_data):
    watches = daily_data.get("competitor_watch") or []
    if not isinstance(watches, list) or not watches:
        return ""
    rows = []
    for w in watches:
        if not isinstance(w, dict):
            continue
        if is_noise_text(w.get("mill"), w.get("product"), w.get("move")):
            continue
        mill = esc(w.get("mill") or "")
        country = str(w.get("country") or "").strip()
        flag = resolve_flag(country)
        lamp = resolve_lamp_emoji(w.get("level") or w.get("signal") or "")
        product = str(w.get("product") or "").strip()
        meta = "・".join([p for p in (country, product) if p])
        move = esc(w.get("move") or "")
        tip = esc(w.get("tip") or "")
        tip_html = f'<div class="radar-tip">建議：{tip}</div>' if tip else ""
        rows.append(f"""
          <div class="radar-item radar-comp">
            <div class="radar-head" style="justify-content:space-between;flex-wrap:nowrap;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                <span class="comp-mill">{flag} {mill}</span>
                <span class="comp-meta">{esc(meta)}</span>
              </div>
              <span style="font-size:13px;line-height:1;flex-shrink:0;" title="燈號">{lamp}</span>
            </div>
            <div class="radar-body">{move}</div>
            {tip_html}
          </div>
        """)
    if not rows:
        return ""
    return f"""
      <div class="radar-col">
        <div class="radar-title">🏭 競廠動態雷達</div>
        <div class="radar-list">{''.join(rows)}</div>
      </div>
    """


def render_dual_radar(daily_data):
    policy_html = render_policy_alerts(daily_data)
    comp_html = render_competitor_watch(daily_data)
    if not policy_html and not comp_html:
        return ""
    grid_class = "radar-grid two-col" if (policy_html and comp_html) else "radar-grid one-col"
    return f"""
      <section class="section">
        <div class="section-title">
          <span class="section-bar radar-bar"></span>
          <span>雙雷達動態</span>
        </div>
        <div class="{grid_class}">
          {policy_html}
          {comp_html}
        </div>
      </section>
    """


def build_html(daily_data, indicators_data):
    date = esc(daily_data.get("date") or "")
    through = esc(daily_data.get("data_through") or "")
    date_sub = f"資料至 {through}" if through else "每日自動更新"

    kpi_html = render_kpi_cards(indicators_data)
    opp_html = render_opportunity_zone(daily_data)
    action_html = render_action_cards(daily_data)
    radar_html = render_dual_radar(daily_data)

    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>P15 鋼市決策早報 {date}</title>
<style>
  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }}
  body {{
    width: {CARD_WIDTH}px;
    background: #F1F5F9;
    color: #0F172A;
    font-family: "Noto Sans CJK TC", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    font-variant-numeric: tabular-nums;
  }}
  .card-shell {{
    width: {CARD_WIDTH}px;
    background: #F1F5F9;
    overflow: hidden;
  }}

  /* Header */
  .header {{
    background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%);
    color: #FFFFFF;
    padding: 28px 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 4px solid #0EA5E9;
  }}
  .header-left {{
    display: flex;
    flex-direction: column;
    gap: 6px;
  }}
  .eyebrow {{
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #7DD3FC;
    text-transform: uppercase;
  }}
  .main-title {{
    font-size: 32px;
    font-weight: 800;
    letter-spacing: 0.02em;
    line-height: 1.2;
  }}
  .header-right {{
    text-align: right;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-radius: 12px;
    padding: 12px 18px;
  }}
  .date-main {{
    font-size: 22px;
    font-weight: 800;
    color: #F8FAFC;
    line-height: 1.2;
  }}
  .date-sub {{
    font-size: 13px;
    color: #CBD5E1;
    margin-top: 4px;
  }}

  /* Content */
  .content {{
    padding: 24px 36px 20px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }}
  .section {{
    display: flex;
    flex-direction: column;
    gap: 12px;
  }}
  .section-title {{
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 17px;
    font-weight: 800;
    color: #1E293B;
    letter-spacing: 0.02em;
  }}
  .section-bar {{
    width: 5px;
    height: 18px;
    border-radius: 3px;
    background: #0EA5E9;
    display: inline-block;
  }}
  .radar-bar {{
    background: #6366F1;
  }}
  .section-count {{
    margin-left: auto;
    font-size: 12px;
    font-weight: 700;
    color: #64748B;
    background: #E2E8F0;
    padding: 2px 10px;
    border-radius: 999px;
  }}

  /* KPI Grid */
  .kpi-grid {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
  }}
  .kpi-card {{
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 14px;
    padding: 16px 16px 14px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }}
  .kpi-top {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }}
  .kpi-label {{
    font-size: 13px;
    font-weight: 700;
    color: #334155;
    white-space: nowrap;
  }}
  .pill {{
    font-size: 11px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid transparent;
    white-space: nowrap;
  }}
  .kpi-value {{
    font-size: 32px;
    font-weight: 800;
    color: #0F172A;
    line-height: 1.05;
    letter-spacing: -0.02em;
  }}
  .kpi-unit {{
    font-size: 15px;
    font-weight: 700;
    color: #64748B;
    margin-left: 2px;
  }}
  .kpi-meta {{
    font-size: 12.5px;
    color: #475569;
    line-height: 1.35;
  }}
  .kpi-date {{
    font-size: 11.5px;
    color: #94A3B8;
    margin-top: auto;
    padding-top: 2px;
  }}
  .progress-track {{
    width: 100%;
    height: 7px;
    background: #E2E8F0;
    border-radius: 999px;
    overflow: hidden;
    margin-top: 2px;
  }}
  .progress-fill {{
    height: 100%;
    border-radius: 999px;
  }}

  /* Action Cards */
  .action-list {{
    display: flex;
    flex-direction: column;
    gap: 12px;
  }}
  .action-card {{
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-left-width: 7px;
    border-left-style: solid;
    border-radius: 14px;
    padding: 16px 20px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }}
  .action-head {{
    display: flex;
    align-items: center;
    justify-content: space-between;
  }}
  .action-tags {{
    display: flex;
    align-items: center;
    gap: 8px;
  }}
  .tag-level {{
    font-size: 12px;
    font-weight: 800;
    padding: 3px 10px;
    border-radius: 6px;
    border: 1px solid transparent;
    white-space: nowrap;
  }}
  .tag-market {{
    font-size: 13px;
    font-weight: 700;
    color: #334155;
    background: #F1F5F9;
    padding: 3px 10px;
    border-radius: 6px;
  }}
  .lamp-dot {{
    width: 11px;
    height: 11px;
    border-radius: 999px;
  }}
  .action-headline {{
    font-size: 20px;
    font-weight: 800;
    color: #0F172A;
    line-height: 1.3;
  }}
  .action-rationale {{
    font-size: 14.5px;
    color: #475569;
    line-height: 1.5;
  }}

  /* Dual Radar */
  .radar-grid.two-col {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }}
  .radar-grid.one-col {{
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
  }}
  .radar-col {{
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 14px;
    padding: 16px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }}
  .radar-title {{
    font-size: 14px;
    font-weight: 800;
    color: #1E293B;
    padding-bottom: 6px;
    border-bottom: 1px solid #F1F5F9;
  }}
  .radar-list {{
    display: flex;
    flex-direction: column;
    gap: 10px;
  }}
  .radar-item {{
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-left: 4px solid #2563EB;
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }}
  .radar-comp {{
    border-left-color: #475569;
  }}
  .radar-head {{
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }}
  .radar-topic {{
    font-size: 14px;
    font-weight: 700;
    color: #0F172A;
  }}
  .comp-mill {{
    font-size: 14px;
    font-weight: 800;
    color: #0F172A;
  }}
  .comp-meta {{
    font-size: 12px;
    font-weight: 600;
    color: #64748B;
    background: #E2E8F0;
    padding: 1px 7px;
    border-radius: 999px;
  }}
  .radar-body {{
    font-size: 13px;
    color: #475569;
    line-height: 1.45;
  }}
  .radar-tip {{
    font-size: 12.5px;
    font-weight: 700;
    color: #1E40AF;
    margin-top: 2px;
  }}

  /* Footer */
  .footer {{
    padding: 14px 36px 20px;
    text-align: center;
    font-size: 12.5px;
    font-weight: 600;
    color: #64748B;
    letter-spacing: 0.04em;
  }}
</style>
</head>
<body>
  <div class="card-shell" id="briefing-card">
    <header class="header">
      <div class="header-left">
        <div class="eyebrow">P15 Daily Executive Briefing</div>
        <h1 class="main-title">P15 鋼市決策早報</h1>
      </div>
      <div class="header-right">
        <div class="date-main">{date}</div>
        <div class="date-sub">{date_sub}</div>
      </div>
    </header>

    <main class="content">
      {opp_html}

      <section class="section">
        <div class="section-title">
          <span class="section-bar"></span>
          <span>核心領先指標</span>
        </div>
        <div class="kpi-grid">
          {kpi_html}
        </div>
      </section>

      {action_html}

      {radar_html}
    </main>

    <footer class="footer">
      P15 外銷決策戰情室 • 自動化情報系統
    </footer>
  </div>
</body>
</html>
"""


def render_card_png(daily_data, indicators_data, output_path):
    """Render HTML card to PNG using Playwright headless Chromium (2x DPR)."""
    from playwright.sync_api import sync_playwright

    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    html_content = build_html(daily_data, indicators_data)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            context = browser.new_context(
                viewport={"width": CARD_WIDTH, "height": 800},
                device_scale_factor=2,
            )
            page = context.new_page()
            page.set_content(html_content, wait_until="load")
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            card_el = page.locator("#briefing-card")
            card_el.screenshot(path=str(output_path), type="png")
        finally:
            browser.close()

    return str(output_path)


def load_json_optional(path):
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def main():
    parser = argparse.ArgumentParser(description="Render P15 daily briefing visual card")
    parser.add_argument("--daily", default="data/muse_daily.json")
    parser.add_argument("--indicators", default="data/muse_indicators.json")
    parser.add_argument("--out", default="out/muse_daily_card.png")
    parser.add_argument("--html-only", action="store_true", help="write HTML instead of PNG")
    args = parser.parse_args()

    with open(args.daily, encoding="utf-8") as f:
        daily_data = json.load(f)
    indicators_data = load_json_optional(args.indicators)

    if args.html_only:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(build_html(daily_data, indicators_data), encoding="utf-8")
        print(f"Wrote HTML card to {out_path}")
        return 0

    out_path = render_card_png(daily_data, indicators_data, args.out)
    print(f"Rendered PNG card to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
