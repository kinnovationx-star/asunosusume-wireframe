/* アスノススメ 確認用コメント機能
 * 「コメント」ボタンでコメントモード → 文字をクリック → コメントを書く／直す／消す。
 * 保存先：API が空ならこのブラウザ（localStorage）。Google スプレッドシートの
 * Apps Script の URL を API に入れると、全員のコメントが共有される。
 */
(() => {
  const API = window.ASU_COMMENT_API || "";
  const LS = "asu_comments_v1", SSMODE = "asu_comment_mode";
  const SEL = "h1,h2,h3,h4,h5,h6,p,li,dt,dd,th,td,figcaption,label,blockquote,.btn-main,.btn-line,.btn,a,span.en,.ja,.num,img,svg.jmap,.phead,.contact-band,.works-bg";
  const BG = ".phead,.contact-band,.works-bg";
  const page = location.pathname.replace(/index\.html$/, "");
  let list = load(), on = false, pop = null, panel = null;

  function load() { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (_) { return []; } }
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(list)); return true; }
    catch (_) { toast("保存できる容量がいっぱいです。「画像つきで保存」で送ってから、古いコメントを削除してください"); return false; }
  }
  /* 画像は長い辺 1280px の JPEG に縮めて保存する（容量を節約） */
  function shrink(file) {
    return new Promise((ok, ng) => {
      const fr = new FileReader();
      fr.onload = () => { const im = new Image(); im.onload = () => {
        const k = Math.min(1, 1280 / Math.max(im.width, im.height)), cv = document.createElement("canvas");
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
        ok(cv.toDataURL("image/jpeg", 0.78)); }; im.onerror = ng; im.src = fr.result; };
      fr.onerror = ng; fr.readAsDataURL(file);
    });
  }
  const thumbs = (imgs, rm) => (imgs || []).map((src, i) => `<span class="th"><img src="${src}" alt="添付画像${i + 1}" data-zoom="${i}">${rm ? `<button class="x" type="button" data-rm="${i}" aria-label="画像を外す">×</button>` : ""}</span>`).join("");
  function zoom(src) {
    const z = document.createElement("div"); z.className = "asu-c-zoom asu-c-ui";
    z.innerHTML = `<img src="${src}" alt="添付画像"><button type="button" aria-label="閉じる">×</button>`;
    z.onclick = () => z.remove(); document.body.appendChild(z);
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fname = u => { try { return decodeURIComponent(new URL(u, location.href).pathname.split("/").pop()); } catch (_) { return ""; } };
  /* 画像（写真・背景）をクリックしたときは、その画像の場所を覚えておく */
  const imgSrc = el => el.tagName === "IMG" ? el.currentSrc || el.src
    : el.matches(BG) ? (getComputedStyle(el).backgroundImage.match(/url\("?(.*?)"?\)/) || [])[1] || "" : "";
  const snip = el => {
    if (el.tagName === "IMG") {
      const box = el.closest("li,article,.card,figure,div"), hd = box && box.querySelector("h2,h3,h4,h5");
      return "画像：" + (el.alt || (hd ? hd.innerText.trim() + " の写真" : fname(el.src)));
    }
    if (el.matches("svg.jmap")) return "日本地図";
    if (el.matches(BG)) { const t = el.querySelector(".en"); return "背景画像：" + (t ? t.innerText.trim() + " の背景" : fname(imgSrc(el))); }
    return (el.innerText || el.getAttribute("alt") || el.querySelector("img")?.alt || "").replace(/\s+/g, " ").trim().slice(0, 60);
  };
  const quote = (text, src) => `${src ? `<img class="tg" src="${esc(src)}" alt="">` : ""}${esc(text)}`;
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
  .asu-c-pop{position:fixed;z-index:9999;width:min(360px,calc(100vw - 24px));background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.25);padding:14px;max-height:calc(100vh - 16px);overflow:auto}
  .asu-c-pop .q{font-size:12px;color:#555;background:#f3f4fa;border-left:3px solid #1D2088;padding:6px 8px;margin-bottom:10px;max-height:190px;overflow:hidden}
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
  .asu-c-pop .q img.tg{display:block;max-width:100%;max-height:120px;border-radius:4px;margin-bottom:6px}
  body.asu-c-on img[data-asu-hit],body.asu-c-on svg[data-asu-hit]{outline-width:3px}
  .asu-c-imgs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
  .asu-c-ui .th{position:relative;display:inline-block}
  .asu-c-ui .th img{width:72px;height:54px;object-fit:cover;border-radius:6px;border:1px solid #dde;cursor:zoom-in;display:block}
  .asu-c-ui .th .x{position:absolute;top:-7px;right:-7px;width:20px;height:20px;border-radius:50%;border:0;background:#c92a2a;color:#fff;font-size:13px;line-height:20px;padding:0;cursor:pointer}
  .asu-c-drop{margin-top:8px;border:2px dashed #ccd;border-radius:8px;padding:10px;text-align:center;font-size:12px;color:#667;line-height:1.5}
  .asu-c-drop.over{border-color:#1D2088;background:#f3f4fa}
  .asu-c-drop button{margin-top:6px}
  .asu-c-zoom{position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;cursor:zoom-out}
  .asu-c-zoom img{max-width:92vw;max-height:88vh;border-radius:6px;background:#fff}
  .asu-c-zoom button{position:absolute;top:16px;right:20px;background:none;border:0;color:#fff;font-size:32px;cursor:pointer}
  .asu-c-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:10000;background:#222;color:#fff;padding:10px 16px;border-radius:8px;font:13px/1.4 sans-serif}
  .asu-c-hint{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:9998;background:#e8590c;color:#fff;padding:8px 16px;border-radius:999px;font:600 13px/1.3 "Noto Sans JP",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.2);pointer-events:none}`;
  document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

  const bar = document.createElement("div");
  bar.className = "asu-c-bar asu-c-ui";
  bar.innerHTML = `<button class="list" type="button">一覧<span class="n">0</span></button><button class="main" type="button">💬 コメントする</button>`;
  document.body.appendChild(bar);
  const hint = document.createElement("div");
  hint.className = "asu-c-hint asu-c-ui"; hint.textContent = "コメントしたい文字や画像をクリックしてください"; hint.hidden = true;
  document.body.appendChild(hint);
  bar.querySelector(".main").onclick = () => mode(!on);
  bar.querySelector(".list").onclick = () => panel ? closePanel() : openPanel();

  function toast(msg) {
    document.querySelectorAll(".asu-c-toast").forEach(x => x.remove());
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
    const ed = items.find(c => c.id === editId);
    let draft = ed ? [...(ed.imgs || [])] : [];
    pop = document.createElement("div"); pop.className = "asu-c-pop asu-c-ui";
    pop.innerHTML = `<div class="q">${quote(snip(el) || "（空欄）", imgSrc(el))}</div>
      ${items.map(c => `<div class="asu-c-item"><div class="meta"><span>${fmt(c.updated || c.time)}</span>
        <span class="acts"><button class="s" data-ed="${c.id}" type="button">編集</button><button class="s d" data-del="${c.id}" type="button">削除</button></span></div>
        <div class="body">${esc(c.body)}</div>${c.imgs && c.imgs.length ? `<div class="asu-c-imgs">${thumbs(c.imgs)}</div>` : ""}</div>`).join("")}
      <textarea placeholder="ここに直したい内容・コメントを書いてください">${ed ? esc(ed.body) : ""}</textarea>
      <div class="asu-c-drop"><div class="asu-c-imgs dr"></div>画像は、ここに貼り付け（コピーして ⌘V / Ctrl+V）<br>またはドラッグでも追加できます<br><button class="b" data-add type="button">🖼 画像を選ぶ</button><input type="file" accept="image/*" multiple hidden></div>
      <div class="row"><button class="b" data-x type="button">閉じる</button><button class="b p" data-save type="button">${ed ? "更新する" : "保存する"}</button></div>`;
    document.body.appendChild(pop);
    const r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let top = r.bottom + 8; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 8);
    pop.style.top = top + "px"; pop.style.left = Math.min(Math.max(8, r.left), innerWidth - w - 12) + "px";
    const ta = pop.querySelector("textarea"); ta.focus();
    const dz = pop.querySelector(".asu-c-drop"), dr = pop.querySelector(".dr"), fi = dz.querySelector("input[type=file]");
    const drawDraft = () => {
      dr.innerHTML = thumbs(draft, true);
      dr.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { draft.splice(+b.dataset.rm, 1); drawDraft(); });
      dr.querySelectorAll("[data-zoom]").forEach(i => i.onclick = () => zoom(i.src));
    };
    const addFiles = async files => {
      const imgs = [...files].filter(f => f.type.startsWith("image/"));
      if (!imgs.length) return false;
      for (const f of imgs) { try { draft.push(await shrink(f)); } catch (_) { toast("この画像は読み込めませんでした"); } }
      drawDraft(); toast(`画像を${imgs.length}枚追加しました`); return true;
    };
    drawDraft();
    dz.querySelector("[data-add]").onclick = () => fi.click();
    fi.onchange = () => { addFiles(fi.files); fi.value = ""; };
    pop.addEventListener("paste", e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.some(f => f.type.startsWith("image/"))) { e.preventDefault(); addFiles(fs); } });
    pop.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); });
    pop.addEventListener("dragleave", e => { if (!pop.contains(e.relatedTarget)) dz.classList.remove("over"); });
    pop.addEventListener("drop", e => { e.preventDefault(); dz.classList.remove("over"); addFiles(e.dataTransfer.files); });
    pop.querySelectorAll(".asu-c-item [data-zoom]").forEach(i => i.onclick = () => zoom(i.src));
    pop.querySelector("[data-x]").onclick = closePop;
    pop.querySelector("[data-save]").onclick = () => {
      const body = ta.value.trim();
      if (!body && !draft.length) { ta.focus(); return; }
      let c;
      if (ed) { const old = { body: ed.body, imgs: ed.imgs, updated: ed.updated }; Object.assign(ed, { body, imgs: draft, updated: Date.now() }); c = ed;
        if (!save()) { Object.assign(ed, old); return; } push("update", c); }
      else { c = { id: uid(), page, view: location.hash, key, snippet: snip(el), src: imgSrc(el) ? fname(imgSrc(el)) : "", body, imgs: draft, time: Date.now(), updated: 0 }; list.push(c);
        if (!save()) { list.pop(); return; } push("add", c); }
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
      <div class="tools"><button class="b p" data-html type="button">画像つきで保存</button><button class="b" data-csv type="button">CSVで保存</button><button class="b" data-copy type="button">文章でコピー</button><button class="b d" data-all type="button">すべて削除</button></div>
      <div class="ls"></div>`;
    document.body.appendChild(panel);
    panel.querySelector(".hd button").onclick = closePanel;
    panel.querySelector("[data-csv]").onclick = csv;
    panel.querySelector("[data-html]").onclick = report;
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
    if (!list.length) { ls.innerHTML = `<p class="empty">まだコメントはありません。<br>「💬 コメントする」を押して、文字や画像をクリックしてください。</p>`; return; }
    ls.innerHTML = Object.keys(g).map(p => `<h4>${esc(p)}（${g[p].length}件）</h4>` + g[p].map(c => `
      <div class="asu-c-item"><div class="q" data-go="${c.id}">「${esc(c.snippet || "（空欄）")}」</div>
      <div class="meta"><span>${fmt(c.updated || c.time)}</span>
      <span class="acts"><button class="s" data-ed="${c.id}" type="button">編集</button><button class="s d" data-del="${c.id}" type="button">削除</button></span></div>
      <div class="body">${esc(c.body)}</div>${c.imgs && c.imgs.length ? `<div class="asu-c-imgs">${thumbs(c.imgs)}</div>` : ""}</div>`).join("")).join("");
    ls.querySelectorAll("[data-zoom]").forEach(i => i.onclick = () => zoom(i.src));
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
    return [...list].sort((a, b) => a.time - b.time).map(c => [label(c.page, c.view), c.snippet, c.body, (c.imgs || []).length, fmt(c.updated || c.time)]);
  }
  function csv() {
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const text = "﻿" + [["ページ", "対象の文字", "コメント", "画像の枚数", "日時"], ...rows()].map(r => r.map(q).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = "アスノススメ_コメント.csv"; a.click();
  }
  function copy() {
    const text = rows().map(r => `【${r[0]}】「${r[1]}」\n→ ${r[2] || "（画像のみ）"}${r[3] ? `（画像${r[3]}枚あり。画像は「画像つきで保存」で送ってください）` : ""}`).join("\n\n");
    navigator.clipboard.writeText(text).then(() => toast("コピーしました。メールなどに貼り付けられます"), () => toast("コピーできませんでした"));
  }

  /* 画像ごと1つのファイル（HTML）にまとめて保存。メールに添付して送れる */
  function report() {
    if (!list.length) { toast("まだコメントがありません"); return; }
    const g = groups(), d = new Date();
    const body = Object.keys(g).map(p => `<h2>${esc(p)}</h2>` + g[p].map(c => `<div class="c"><p class="q">「${esc(c.snippet || "（画像・空欄）")}」</p>
      <p class="b">${esc(c.body || "（画像のみ）")}</p>${(c.imgs || []).map(s => `<img src="${s}" alt="">`).join("")}<p class="t">${fmt(c.updated || c.time)}</p></div>`).join("")).join("");
    const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>アスノススメ サイトへのコメント</title>
<style>body{font-family:sans-serif;max-width:860px;margin:32px auto;padding:0 16px;color:#222;line-height:1.7}h1{color:#1D2088;font-size:22px}h2{color:#1D2088;font-size:17px;border-bottom:2px solid #e9eaf7;padding-bottom:4px;margin-top:32px}
.c{border:1px solid #e3e5f2;border-radius:10px;padding:14px 16px;margin:12px 0}.q{color:#555;font-size:13px;background:#f3f4fa;border-left:3px solid #1D2088;padding:4px 8px;margin:0}.b{white-space:pre-wrap;margin:8px 0}
img{max-width:100%;border:1px solid #ddd;border-radius:6px;margin:6px 0;display:block}.t{color:#999;font-size:12px;margin:0}</style></head>
<body><h1>アスノススメ サイトへのコメント（${list.length}件）</h1><p>${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} 書き出し</p>${body}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    a.download = `アスノススメ_コメント_${d.getMonth() + 1}月${d.getDate()}日.html`; a.click();
    toast("保存しました。このファイルをメールに添付して送ってください");
  }

  /* ---------- 起動 ---------- */
  const qs = new URLSearchParams(location.search);
  let startOn = qs.get("comment") === "1";
  try { startOn = startOn || sessionStorage.getItem(SSMODE) === "1"; } catch (_) {}
  if (startOn) mode(true); else paint();
  pull().then(() => { const id = qs.get("cm"); if (id) setTimeout(() => go(id, qs.get("cmedit") === "1"), 300); });
})();
