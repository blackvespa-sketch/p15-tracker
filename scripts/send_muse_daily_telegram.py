#!/usr/bin/env python3
"""Send data/muse_daily.json (schema v1.1) to Telegram as a visual card PNG.

Usage:
  python scripts/send_muse_daily_telegram.py [--dry-run] [path/to/muse_daily.json]

Env (GitHub Actions secrets):
  TELEGRAM_BOT_TOKEN  required unless --dry-run
  TELEGRAM_CHAT_ID    required unless --dry-run
  DRY_RUN             optional ('true' enables dry-run mode)

Design notes:
  - Uses Playwright (via render_muse_daily_card.py) to render a 2x Retina PNG
    briefing card and sends it via Telegram Bot API `sendPhoto` with an inline
    button linking to the P15 GitHub Pages dashboard.
  - Uses stdlib only (urllib) for Telegram HTTP calls (multipart/form-data).
  - Automatically falls back to the original plain-text push if card rendering
    or photo upload fails, ensuring the daily briefing is never missed.
  - Validates the v1.1 fields before sending; fails loudly instead of pushing
    a malformed message.
"""
import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import sys
import time
import urllib.error
import urllib.request
import uuid

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from render_muse_daily_card import load_json_optional, render_card_png

SENTIMENT_ICON = {"bullish": "🟢", "bearish": "🔴", "neutral": "⚪"}
SIGNAL_ICON = {"green": "🟢", "yellow": "🟡", "red": "🔴"}
SIGNAL_ORDER = {"red": 0, "yellow": 1, "green": 2}
ALERT_LEVEL_ICON = {"red": "🔴", "yellow": "🟡", "blue": "🔵"}
ALERT_LEVEL_ORDER = {"red": 0, "yellow": 1, "blue": 2}
DEFAULT_DEDUPE_CACHE = "out/last_sent_hash.txt"
MAX_CHUNK = 3800
MAX_CAPTION = 1024
DASHBOARD_URL = "https://blackvespa-sketch.github.io/p15-tracker/"
BRIEFING_URL = "https://blackvespa-sketch.github.io/p15-tracker/briefing.html"
DEFAULT_INDICATORS_PATH = "data/muse_indicators.json"
DEFAULT_CARD_OUT = "out/muse_daily_card.png"


def esc(text):
    return html.escape(str(text or ""), quote=False)


def validate(data):
    errors = []
    if not data.get("date"):
        errors.append("missing top-level `date`")
    highlights = data.get("highlights")
    if not isinstance(highlights, list) or not highlights:
        errors.append("`highlights` must be a non-empty list")
    else:
        for i, h in enumerate(highlights, 1):
            for field in ("title", "impact", "sentiment", "en_ammo"):
                if not h.get(field):
                    errors.append(f"highlights[{i}] missing `{field}`")
            if h.get("sentiment") not in SENTIMENT_ICON:
                errors.append(f"highlights[{i}] sentiment not in bullish/bearish/neutral")
    remedies = data.get("trade_remedies")
    if not isinstance(remedies, list):
        errors.append("`trade_remedies` must be a list")
    else:
        for i, r in enumerate(remedies, 1):
            for field in ("importing_country", "target_countries", "product", "stage", "taiwan_signal"):
                if r.get(field) in (None, "", []):
                    errors.append(f"trade_remedies[{i}] missing `{field}`")
            if r.get("taiwan_signal") not in SIGNAL_ICON:
                errors.append(f"trade_remedies[{i}] taiwan_signal not in green/yellow/red")
    cards = data.get("action_cards")
    if cards is not None:
        if not isinstance(cards, list) or len(cards) > 3:
            errors.append("`action_cards` must be a list of at most 3")
        else:
            for i, c in enumerate(cards, 1):
                for field in ("priority", "market", "action_type", "headline", "rationale", "en_ammo"):
                    if not c.get(field):
                        errors.append(f"action_cards[{i}] missing `{field}`")
                if c.get("priority") not in ("high", "medium"):
                    errors.append(f"action_cards[{i}] priority not in high/medium")
                if c.get("action_type") not in ("挺價", "讓價", "搶轉單", "控風險"):
                    errors.append(f"action_cards[{i}] action_type invalid")
    policy_alerts = data.get("policy_alerts")
    if policy_alerts is not None:
        if not isinstance(policy_alerts, list):
            errors.append("`policy_alerts` must be a list")
        else:
            for i, a in enumerate(policy_alerts, 1):
                if not isinstance(a, dict):
                    errors.append(f"policy_alerts[{i}] must be an object")
                    continue
                if a.get("level") not in ("red", "yellow", "blue"):
                    errors.append(f"policy_alerts[{i}] level not in red/yellow/blue")
                if not a.get("topic"):
                    errors.append(f"policy_alerts[{i}] missing `topic`")
    comp_watch = data.get("competitor_watch")
    if comp_watch is not None:
        if not isinstance(comp_watch, list):
            errors.append("`competitor_watch` must be a list")
        else:
            for i, w in enumerate(comp_watch, 1):
                if not isinstance(w, dict):
                    errors.append(f"competitor_watch[{i}] must be an object")
                    continue
                if not (w.get("mill") or w.get("move")):
                    errors.append(f"competitor_watch[{i}] missing `mill`/`move`")
    return errors


def build_lines(data):
    lines = []
    date = esc(data.get("date", ""))
    through = esc(data.get("data_through", ""))
    lines.append(f"📊 <b>鋼鐵市場早報 {date}</b>" + (f"（資料至 {through}）" if through else ""))
    lines.append("")

    cards = data.get("action_cards") or []
    if cards:
        lines.append("⚡ <b>今日行動卡</b>")
        for c in cards:
            dot = "🔴" if c.get("priority") == "high" else "🟡"
            lines.append(f"{dot} <b>{esc(c.get('market'))}｜{esc(c.get('action_type'))}｜{esc(c.get('headline'))}</b>")
            lines.append(esc(c.get("rationale")))
            lines.append(f"<i>EN: {esc(c.get('en_ammo'))}</i>")
            lines.append("")

    policy_alerts = sorted(
        [a for a in (data.get("policy_alerts") or []) if isinstance(a, dict)],
        key=lambda a: ALERT_LEVEL_ORDER.get(str(a.get("level") or "").lower(), 9),
    )
    lines.append("🏛️ <b>政策與關稅雷達</b>")
    if policy_alerts:
        for a in policy_alerts:
            lv = str(a.get("level") or "blue").lower()
            icon = ALERT_LEVEL_ICON.get(lv, "🔵")
            region = esc(a.get("region") or "")
            topic = esc(a.get("topic") or "")
            impact = esc(a.get("impact") or "")
            lines.append(f"{icon} <b>[{region}] {topic}</b>" + (f"：{impact}" if impact else ""))
    else:
        lines.append("• 今日無重大異動")
    lines.append("")

    comp_watch = [w for w in (data.get("competitor_watch") or []) if isinstance(w, dict)]
    lines.append("🏭 <b>競廠動態雷達</b>")
    if comp_watch:
        for w in comp_watch:
            mill = esc(w.get("mill") or "")
            country = esc(w.get("country") or "")
            product = esc(w.get("product") or "")
            move = esc(w.get("move") or "")
            tip = esc(w.get("tip") or "")
            meta = "・".join([x for x in (country, product) if x])
            lines.append(f"• <b>{mill}</b>" + (f"（{meta}）" if meta else "") + f"：{move}")
            if tip:
                lines.append(f"  <i>建議：{tip}</i>")
    else:
        lines.append("• 今日無重大異動")
    lines.append("")

    highlights = sorted(data.get("highlights", []), key=lambda h: h.get("rank", 99))
    for h in highlights:
        icon = SENTIMENT_ICON.get(h.get("sentiment"), "⚪")
        lines.append(f"{icon} <b>{esc(h.get('rank', ''))}. {esc(h.get('title'))}</b>")
        if h.get("impact"):
            lines.append(esc(h["impact"]))
        if h.get("en_ammo"):
            lines.append(f"<i>EN: {esc(h['en_ammo'])}</i>")
        lines.append("")

    remedies = sorted(
        data.get("trade_remedies", []),
        key=lambda r: SIGNAL_ORDER.get(r.get("taiwan_signal"), 3),
    )
    if remedies:
        lines.append("⚖️ <b>貿易救濟台灣訊號</b>")
        for r in remedies:
            icon = SIGNAL_ICON.get(r.get("taiwan_signal"), "⚪")
            targets = "、".join(str(t) for t in r.get("target_countries", []))
            duty = r.get("duty_rate") or "稅率未定"
            lines.append(
                f"{icon} {esc(r.get('importing_country'))} → {esc(targets)}｜"
                f"{esc(r.get('product'))}｜{esc(r.get('stage'))}｜{esc(duty)}"
            )
        lines.append("")

    watch = data.get("watch_today") or []
    if watch:
        lines.append("👀 <b>今日關注</b>")
        for w in watch[:5]:
            lines.append(f"• {esc(w)}")
        lines.append("")

    lines.append(
        '原始 JSON：<a href="https://github.com/blackvespa-sketch/p15-tracker/blob/main/data/muse_daily.json">data/muse_daily.json</a>'
    )
    return lines


def chunk_lines(lines, limit=MAX_CHUNK):
    chunks, current = [], ""
    for line in lines:
        candidate = f"{current}\n{line}" if current else line
        if len(candidate) > limit and current:
            chunks.append(current)
            current = line
        else:
            current = candidate
    if current.strip():
        chunks.append(current)
    return chunks


def build_caption(data, limit=MAX_CAPTION):
    """3-line copyable plain text below photo: key move + 1 EN ammo + ?tab= link."""
    cards = data.get("action_cards") or []
    highlights = sorted(data.get("highlights") or [], key=lambda h: h.get("rank", 99))
    key_move = ""
    en_ammo = ""
    if cards:
        c0 = cards[0]
        key_move = f"📌 {c0.get('market', '')}｜{c0.get('action_type', '')}：{c0.get('headline', '')}"
        en_ammo = str(c0.get("en_ammo") or "").strip()
    elif highlights:
        h0 = highlights[0]
        key_move = f"📌 {h0.get('title', '')}"
        en_ammo = str(h0.get("en_ammo") or "").strip()
    if not key_move:
        key_move = f"📌 P15 鋼市早報 {data.get('date', '')}"
    if not en_ammo:
        en_ammo = "Our Taiwan-origin coil remains within quota on an FOB basis with traceable CBAM data."

    policy_alerts = [a for a in (data.get("policy_alerts") or []) if isinstance(a, dict)]
    alert_ry_cnt = sum(1 for a in policy_alerts if str(a.get("level") or "").lower() in ("red", "yellow"))
    comp_cnt = len([w for w in (data.get("competitor_watch") or []) if isinstance(w, dict)])
    line1 = esc(key_move)
    line_radar = f"🏛️ 政策警戒 {alert_ry_cnt} 則（不含 blue）｜🏭 競廠動態 {comp_cnt} 則"
    line2 = f"EN: {esc(en_ammo)}"
    line3 = f"互動早報：{BRIEFING_URL}?tab=brief"
    caption = f"{line1}\n{line_radar}\n{line2}\n{line3}"
    if len(caption) > limit:
        caption = caption[: limit - 1].rstrip() + "…"
    return caption


def build_reply_markup():
    return {
        "inline_keyboard": [
            [
                {"text": "📰 今日快報", "url": f"{BRIEFING_URL}?tab=brief"},
                {"text": "🧮 關稅算盤", "url": f"{BRIEFING_URL}?tab=calc"},
            ],
            [
                {"text": "🇪🇺 配額切換", "url": f"{BRIEFING_URL}?tab=quota"},
                {"text": "💬 英文談判", "url": f"{BRIEFING_URL}?tab=en"},
            ],
            [{"text": "📊 開啟 P15 戰情室", "url": DASHBOARD_URL}],
        ]
    }


def encode_multipart_form(fields, files):
    boundary = f"----p15boundary{uuid.uuid4().hex}"
    body = bytearray()

    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        body.extend(str(value).encode("utf-8"))
        body.extend(b"\r\n")

    for name, (filename, content, content_type) in files.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(
            f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'.encode("utf-8")
        )
        body.extend(f"Content-Type: {content_type}\r\n\r\n".encode("utf-8"))
        body.extend(content)
        body.extend(b"\r\n")

    body.extend(f"--{boundary}--\r\n".encode("utf-8"))
    return bytes(body), f"multipart/form-data; boundary={boundary}"


def send_photo(token, chat_id, photo_path, caption, reply_markup=None):
    with open(photo_path, "rb") as f:
        photo_bytes = f.read()

    fields = {
        "chat_id": str(chat_id),
        "caption": caption,
        "parse_mode": "HTML",
    }
    if reply_markup:
        fields["reply_markup"] = json.dumps(reply_markup, ensure_ascii=False)

    payload, content_type = encode_multipart_form(
        fields=fields,
        files={"photo": (Path(photo_path).name, photo_bytes, "image/png")},
    )
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendPhoto",
        data=payload,
        headers={"Content-Type": content_type},
        method="POST",
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            if body.get("ok"):
                return body
            raise RuntimeError(f"Telegram API not ok: {body}")
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            if e.code == 429 and attempt < 2:
                try:
                    wait = json.loads(body).get("parameters", {}).get("retry_after", 5)
                except Exception:
                    wait = 5
                time.sleep(min(int(wait), 60))
                continue
            raise RuntimeError(f"Telegram HTTP {e.code}: {body[:500]}") from e
    raise RuntimeError("Telegram sendPhoto failed after retries")


def send_chunk(token, chat_id, text):
    payload = json.dumps(
        {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            if body.get("ok"):
                return body
            raise RuntimeError(f"Telegram API not ok: {body}")
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            if e.code == 429 and attempt < 2:
                try:
                    wait = json.loads(body).get("parameters", {}).get("retry_after", 5)
                except Exception:
                    wait = 5
                time.sleep(min(int(wait), 60))
                continue
            raise RuntimeError(f"Telegram HTTP {e.code}: {body[:500]}") from e
    raise RuntimeError("Telegram send failed after retries")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("path", nargs="?", default="data/muse_daily.json")
    parser.add_argument("--indicators", default=DEFAULT_INDICATORS_PATH, help="path to muse_indicators.json")
    parser.add_argument("--card-out", default=DEFAULT_CARD_OUT, help="output path for rendered PNG card")
    parser.add_argument("--dedupe-file", default=DEFAULT_DEDUPE_CACHE, help="path to store last sent content hash")
    parser.add_argument("--dry-run", action="store_true", help="validate, render card, and print without sending")
    args = parser.parse_args()

    dry_run = args.dry_run or os.environ.get("DRY_RUN", "").strip().lower() == "true"

    with open(args.path, encoding="utf-8") as f:
        data = json.load(f)

    dedupe_key = f"{data.get('date', '')}|{data.get('generated_at', '')}"
    content_hash = hashlib.sha256(dedupe_key.encode("utf-8")).hexdigest()[:16]
    dedupe_path = Path(args.dedupe_file)
    if not dry_run and dedupe_path.exists():
        prev_hash = dedupe_path.read_text(encoding="utf-8").strip()
        if prev_hash == content_hash:
            print(f"SKIP: Duplicate content hash {content_hash} ({dedupe_key}); already sent.")
            return 0

    errors = validate(data)
    if errors:
        print("VALIDATION FAILED:", file=sys.stderr)
        for e in errors:
            print(f" - {e}", file=sys.stderr)
        return 1

    indicators = load_json_optional(args.indicators)
    caption = build_caption(data)
    reply_markup = build_reply_markup()
    chunks = chunk_lines(build_lines(data))

    print(
        f"OK: {args.path} valid, caption_len={len(caption)}, "
        f"fallback_chunks={len(chunks)}, lengths={[len(c) for c in chunks]}"
    )

    card_path = None
    try:
        card_path = render_card_png(data, indicators, args.card_out)
        print(f"OK: Rendered visual briefing card -> {card_path}")
    except Exception as exc:
        print(f"WARNING: Visual card rendering failed, will fall back to text push: {exc}", file=sys.stderr)

    if dry_run:
        print("\n----- DRY RUN caption (sendPhoto) -----\n" + caption)
        print("\n----- DRY RUN reply_markup -----\n" + json.dumps(reply_markup, ensure_ascii=False, indent=2))
        if not card_path:
            for i, c in enumerate(chunks, 1):
                print(f"\n----- DRY RUN fallback text {i}/{len(chunks)} -----\n{c}")
        return 0

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        print("Missing TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID secrets.", file=sys.stderr)
        return 2

    if card_path:
        try:
            send_photo(token, chat_id, card_path, caption, reply_markup=reply_markup)
            dedupe_path.parent.mkdir(parents=True, exist_ok=True)
            dedupe_path.write_text(content_hash, encoding="utf-8")
            print(f"Sent visual briefing card ({card_path}) to Telegram chat {chat_id}.")
            return 0
        except Exception as exc:
            print(f"WARNING: sendPhoto failed, falling back to text push: {exc}", file=sys.stderr)

    for c in chunks:
        send_chunk(token, chat_id, c)
    dedupe_path.parent.mkdir(parents=True, exist_ok=True)
    dedupe_path.write_text(content_hash, encoding="utf-8")
    print(f"Sent {len(chunks)} fallback text message(s) to Telegram chat {chat_id}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
