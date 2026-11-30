/* アスノススメ 確認用コメント機能
 * 「コメント」ボタンでコメントモード → 文字をクリック → コメントを書く／直す／消す。
 * 保存先：API が空ならこのブラウザ（localStorage）。Google スプレッドシートの
 * Apps Script の URL を API に入れると、全員のコメントが共有される。
 */
(() => {
  const API = window.ASU_COMMENT_API || "";
  const LS = "asu_comments_v1", LSNAME = "asu_comment_name", SSMODE = "asu_comment_mode";
  const SEL = "h1,h2,h3,h4,h5,h6,p,li,dt,dd,th,td,figcaption,label,blockquote,.btn-main,.btn-line,.btn,a,span.en,.ja,.num";
  const page = location.pathname.replace(/index\.html$/, "");
  let list = load(), on = false, pop = null, panel = null;

  function load() { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (_) { return []; } }
  function save() { try { localStorage.setItem(LS, JSON.stringify(list)); } catch (_) {} }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const snip = el => (el.innerText || el.getAttribute("alt") || el.querySelector("img")?.alt || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const fmt = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function path(el) {
    const parts = [];
    while (el && el !== document.body) {
      if (el.id) { parts.unshift("#" + el.id); break; }
      let i = 1, s = el;
      while ((s = s.previousElementSibling)) if (s.tagName === el.tagName) i++;
      parts.unshift(el.tagName.toLowerCase() + ":nth-of-type(" + i + ")");
      el = el.parentElement;
    }
    return parts.join(">");
  }
  const find = key => { try { return document.querySelector(key.startsWith("#") ? key : "body>" + key); } catch (_) { return null; } };
  const ui = el => el.closest(".asu-c-ui");

  /* ---------- 共有（Apps Script） ---------- */
  async function pull() {
    if (!API) return;
    try { const r = await fetch(API + "?action=list"); list = await r.json(); save(); paint(); }
    catch (_) { toast("共有コメントを読み込めませんでした（この端末の分を表示中）"); }
  }
  async function push(action, c) {
    save(); paint();
    if (!API) return;
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, c }) });
      list = await r.json(); save(); paint();
    } catch (_) { toast("送信に失敗しました。通信を確認してください"); }
  }

  /* ---------- 見た目 ---------- */
  const css = `
  .asu-c-bar{position:fixed;right:16px;bottom:16px;z-index:9998;display:flex;gap:8px;font:600 14px/1 "Noto Sans JP",sans-serif}
  .asu-c-bar button{border:0;border-radius:999px;padding:12px 18px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.18);background:#fff;color:#1D2088}
  .asu-c-bar .main{background:#1D2088;color:#fff}
  .asu-c-bar .main.on{background:#e8590c}
  .asu-c-bar .n{display:inline-block;min-width:20px;padding:3px 6px;margin-left:6px;border-radius:999px;background:#fff;color:#1D2088;font-size:12px}
  body.asu-c-on [data-asu-hit]{outline:2px dashed #e8590c;outline-offset:2px;cursor:copy}
  body.asu-c-on .asu-has{outline:2px solid #e8590c!important;outline-offset:2px;background-color:rgba(232,89,12,.08)!important}
  .asu-flash{animation:asuflash 1.6s}
  @keyframes asuflash{0%,60%{box-shadow:0 0 0 6px rgba(232,89,12,.55)}100%{box-shadow:0 0 0 0 rgba(232,89,12,0)}}
  .asu-c-pop,.asu-c-panel{font:14px/1.6 "Noto Sans JP",sans-serif;color:#222;text-align:left;letter-spacing:0}
  .asu-c-pop{position:fixed;z-index:9999;width:min(360px,calc(100vw - 24px));background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.25);padding:14px}
  .asu-c-pop .q{font-size:12px;color:#555;background:#f3f4fa;border-left:3px solid #1D2088;padding:6px 8px;margin-bottom:10px;max-height:64px;overflow:hidden}
  .asu-c-item{border-bottom:1px solid #eee;padding:8px 0}
  .asu-c-item .meta{font-size:11px;color:#888;display:flex;gap:8px;align-items:center}
  .asu-c-item .meta b{color:#1D2088}
  .asu-c-item .body{white-space:pre-wrap;word-break:break-word;margin-top:2px}
  .asu-c-item .acts{margin-left:auto;display:flex;gap:4px}
  .asu-c-ui textarea,.asu-c-ui input{width:100%;box-sizing:border-box;border:1px solid #ccd;border-radius:8px;padding:8px;font:inherit;margin-top:8px}
  .asu-c-ui textarea{min-height:80px;resize:vertical}
  .asu-c-ui .row{display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap}
  .asu-c-ui button.b{border:1px solid #1D2088;background:#fff;color:#1D2088;border-radius:999px;padding:7px 14px;cursor:pointer;font:600 13px/1 inherit}
  .asu-c-ui button.b.p{background:#1D2088;color:#fff}
  .asu-c-ui button.b.d{border-color:#c92a2a;color:#c92a2a}
  .asu-c-ui button.s{border:0;background:none;color:#1D2088;cursor:pointer;font-size:12px;padding:2px 4px}
  .asu-c-ui button.s.d{color:#c92a2a}
  .asu-c-panel{position:fixed;top:0;right:0;bottom:0;z-index:9999;width:min(400px,100vw);background:#fff;box-shadow:-8px 0 30px rgba(0,0,0,.2);display:flex;flex-direction:column}
  .asu-c-panel .hd{padding:14px 16px;background:#1D2088;color:#fff;display:flex;align-items:center;font-weight:700}
  .asu-c-panel .hd button{margin-left:auto;background:none;border:0;color:#fff;font-size:22px;cursor:pointer}
  .asu-c-panel .tools{padding:10px 16px;border-bottom:1px solid #eee;display:flex;gap:6px;flex-wrap:wrap}
  .asu-c-panel .ls{overflow:auto;padding:0 16px 24px;flex:1}
  .asu-c-panel h4{margin:16px 0 4px;font-size:12px;color:#1D2088;border-bottom:2px solid #e9eaf7;padding-bottom:4px}
  .asu-c-panel .q{font-size:12px;color:#555;cursor:pointer;text-decoration:underline dotted}
  .asu-c-panel .empty{color:#888;padding:24px 0;text-align:center}
  .asu-c-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:10000;background:#222;color:#fff;padding:10px 16px;border-radius:8px;font:13px/1.4 sans-serif}
  .asu-c-hint{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:9998;background:#e8590c;color:#fff;padding:8px 16px;border-radius:999px;font:600 13px/1.3 "Noto Sans JP",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.2);pointer-events:none}`;
  document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

  const bar = document.createElement("div");
  bar.className = "asu-c-bar asu-c-ui";
  bar.innerHTML = `<button class="list" type="button">一覧<span class="n">0</span></button><button class="main" type="button">💬 コメントする</button>`;
  document.body.appendChild(bar);
  const hint = document.createElement("div");
  hint.className = "asu-c-hint asu-c-ui"; hint.textContent = "コメントしたい文字をクリックしてください"; hint.hidden = true;
  document.body.appendChild(hint);
  bar.querySelector(".main").onclick = () => mode(!on);
  bar.querySelector(".list").onclick = () => panel ? closePanel() : openPanel();

  function toast(msg) {
    const t = document.createElement("div"); t.className = "asu-c-toast asu-c-ui"; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  }

  function mode(v) {
    on = v; document.body.classList.toggle("asu-c-on", on);
    const b = bar.querySelector(".main"); b.classList.toggle("on", on); b.textContent = on ? "✕ コメントを終える" : "💬 コメントする";
    hint.hidden = !on;
    try { sessionStorage.setItem(SSMODE, on ? "1" : ""); } catch (_) {}
    if (!on) { closePop(); clearHit(); }
    paint();
  }

  function paint() {
    document.querySelectorAll(".asu-has").forEach(e => e.classList.remove("asu-has"));
    list.filter(c => c.page === page).forEach(c => { const el = find(c.key); if (el) el.classList.add("asu-has"); });
    bar.querySelector(".n").textContent = list.length;
    if (panel) renderPanel();
  }

  /* ---------- クリックで吹き出し ---------- */
  let hit = null;
  const clearHit = () => { if (hit) hit.removeAttribute("data-asu-hit"); hit = null; };
  document.addEventListener("mouseover", e => {
    if (!on || ui(e.target)) return;
    const el = e.target.closest(SEL); if (el === hit) return;
    clearHit(); if (el) { hit = el; el.setAttribute("data-asu-hit", ""); }
  }, true);
  document.addEventListener("click", e => {
    if (!on || ui(e.target)) return;
    const el = e.target.closest(SEL); if (!el) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    openPop(el);
  }, true);
  document.addEventListener("submit", e => { if (on) e.preventDefault(); }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closePop(); closePanel(); } });

  function closePop() { if (pop) { pop.remove(); pop = null; } }

  function openPop(el, editId) {
    closePop();
    const key = path(el), items = list.filter(c => c.page === page && c.key === key);
    const name = localStorage.getItem(LSNAME) || "";
    const ed = items.find(c => c.id === editId);
    pop = document.createElement("div"); pop.className = "asu-c-pop asu-c-ui";
    pop.innerHTML = `<div class="q">${esc(snip(el) || "（画像・空欄）")}</div>
      ${items.map(c => `<div class="asu-c-item"><div class="meta"><b>${esc(c.name || "名前なし")}</b><span>${fmt(c.updated || c.time)}</span>
        <span class="acts"><button class="s" data-ed="${c.id}" type="button">編集</button><button class="s d" data-del="${c.id}" type="button">削除</button></span></div>
        <div class="body">${esc(c.body)}</div></div>`).join("")}
      <textarea placeholder="ここに直したい内容・コメントを書いてください">${ed ? esc(ed.body) : ""}</textarea>
      <input class="nm" placeholder="お名前（例：吉川）" value="${esc(name)}">
      <div class="row"><button class="b" data-x type="button">閉じる</button><button class="b p" data-save type="button">${ed ? "更新する" : "保存する"}</button></div>`;
    document.body.appendChild(pop);
    const r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let top = r.bottom + 8; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 8);
    pop.style.top = top + "px"; pop.style.left = Math.min(Math.max(8, r.left), innerWidth - w - 12) + "px";
    const ta = pop.querySelector("textarea"); ta.focus();
    pop.querySelector("[data-x]").onclick = closePop;
    pop.querySelector("[data-save]").onclick = () => {
      const body = ta.value.trim(), nm = pop.querySelector(".nm").value.trim();
      if (!body) { ta.focus(); return; }
      try { localStorage.setItem(LSNAME, nm); } catch (_) {}
      let c;
      if (ed) { ed.body = body; ed.name = nm; ed.updated = Date.now(); c = ed; push("update", c); }
      else { c = { id: uid(), page, view: location.hash, key, snippet: snip(el), body, name: nm, time: Date.now(), updated: 0 }; list.push(c); push("add", c); }
      toast("保存しました"); openPop(el);
    };
    pop.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => openPop(el, b.dataset.ed));
    pop.querySelectorAll("[data-del]").forEach(b => b.onclick = () => del(b.dataset.del, () => openPop(el)));
  }

  function del(id, after) {
    const c = list.find(x => x.id === id); if (!c) return;
    if (!confirm(`このコメントを削除しますか？\n\n「${c.body.slice(0, 80)}」`)) return;
    list = list.filter(x => x.id !== id); push("delete", c); toast("削除しました"); after && after();
  }

  /* ---------- 一覧 ---------- */
  function openPanel() {
    panel = document.createElement("div"); panel.className = "asu-c-panel asu-c-ui";
    panel.innerHTML = `<div class="hd">コメント一覧<button type="button" aria-label="閉じる">×</button></div>
      <div class="tools"><button class="b" data-csv type="button">CSVで保存</button><button class="b" data-copy type="button">文章でコピー</button><button class="b d" data-all type="button">すべて削除</button></div>
      <div class="ls"></div>`;
    document.body.appendChild(panel);
    panel.querySelector(".hd button").onclick = closePanel;
    panel.querySelector("[data-csv]").onclick = csv;
    panel.querySelector("[data-copy]").onclick = copy;
    panel.querySelector("[data-all]").onclick = () => {
      if (!list.length) return;
      if (!confirm(`コメント ${list.length} 件をすべて削除します。元に戻せません。よろしいですか？`)) return;
      const old = list; list = []; save(); paint();
      if (API) fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "clear" }) }).catch(() => toast("送信に失敗しました"));
      toast(`${old.length} 件を削除しました`);
    };
    renderPanel();
  }
  function closePanel() { if (panel) { panel.remove(); panel = null; } }

  const label = (p, v) => !/\/site\//.test(p) ? "ワイヤーフレーム" + ({ "#company": "・会社概要", "#works": "・実績一覧", "#contact": "・お問い合わせ" }[v] || "・TOP") : ({ "": "TOP", "company/": "会社概要", "works/": "実績一覧", "contact/": "お問い合わせ" }[p.replace(/^.*\/site\//, "")] || p.split("/").filter(Boolean).pop() || "TOP");
  function groups() {
    const g = {};
    [...list].sort((a, b) => a.time - b.time).forEach(c => (g[label(c.page, c.view)] = g[label(c.page, c.view)] || []).push(c));
    return g;
  }
  function renderPanel() {
    const ls = panel.querySelector(".ls"), g = groups();
    if (!list.length) { ls.innerHTML = `<p class="empty">まだコメントはありません。<br>「💬 コメントする」を押して、文字をクリックしてください。</p>`; return; }
    ls.innerHTML = Object.keys(g).map(p => `<h4>${esc(p)}（${g[p].length}件）</h4>` + g[p].map(c => `
      <div class="asu-c-item"><div class="q" data-go="${c.id}">「${esc(c.snippet || "（画像・空欄）")}」</div>
      <div class="meta"><b>${esc(c.name || "名前なし")}</b><span>${fmt(c.updated || c.time)}</span>
      <span class="acts"><button class="s" data-ed="${c.id}" type="button">編集</button><button class="s d" data-del="${c.id}" type="button">削除</button></span></div>
      <div class="body">${esc(c.body)}</div></div>`).join("")).join("");
    ls.querySelectorAll("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
    ls.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => go(b.dataset.ed, true));
    ls.querySelectorAll("[data-del]").forEach(b => b.onclick = () => del(b.dataset.del));
  }

  function go(id, edit) {
    const c = list.find(x => x.id === id); if (!c) return;
    if (c.page !== page) { location.href = c.page + "?cm=" + id + (edit ? "&cmedit=1" : "") + (c.view || ""); return; }
    let el = find(c.key);
    if (el && !el.offsetParent && typeof window.show === "function" && c.view) window.show(c.view.slice(1));
    el = find(c.key);
    if (!el) { toast("その文字はページの変更で見つからなくなりました"); return; }
    if (innerWidth < 700) closePanel();
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("asu-flash"); void el.offsetWidth; el.classList.add("asu-flash");
    if (edit) { if (!on) mode(true); setTimeout(() => openPop(el, id), 450); }
  }

  function rows() {
    return [...list].sort((a, b) => a.time - b.time).map(c => [label(c.page, c.view), c.snippet, c.body, c.name, fmt(c.updated || c.time)]);
  }
  function csv() {
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const text = "﻿" + [["ページ", "対象の文字", "コメント", "名前", "日時"], ...rows()].map(r => r.map(q).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = "アスノススメ_コメント.csv"; a.click();
  }
  function copy() {
    const text = rows().map(r => `【${r[0]}】「${r[1]}」\n→ ${r[2]}（${r[3] || "名前なし"} ${r[4]}）`).join("\n\n");
    navigator.clipboard.writeText(text).then(() => toast("コピーしました。メールなどに貼り付けられます"), () => toast("コピーできませんでした"));
  }

  /* ---------- 起動 ---------- */
  const qs = new URLSearchParams(location.search);
  let startOn = qs.get("comment") === "1";
  try { startOn = startOn || sessionStorage.getItem(SSMODE) === "1"; } catch (_) {}
  if (startOn) mode(true); else paint();
  pull().then(() => { const id = qs.get("cm"); if (id) setTimeout(() => go(id, qs.get("cmedit") === "1"), 300); });
})();
