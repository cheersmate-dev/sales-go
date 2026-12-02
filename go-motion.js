/* GO!シリーズ共通：小さな動き16選（2026-12-02 GO!シリーズ全体-006・SHUHEY OKで全アプリの基準）
   元：東大Codex研究所「アプリの小さな動き16選」。名前で頼めば、どのアプリでも同じ動きになる1ファイル。
   決まり（PARENT.md）：お祝いは「動いたこと」に出す／リングは先週の自分と比べる／シェイクは責めない／
   バッジは数を積まず次の1つ／取り返しのつかない操作はスワイプ確定／速さ0.12〜0.32秒・ダーク・動きを減らす設定に対応。

   使い方（読み込む前に・全部なくても動く）：
     window.GO_MOTION = {
       accent: "",          // アプリの主の色（空なら紺）。--gm-accent を CSS で上書きしてもよい
       ok: "",              // できた・チェックの色（空なら緑）
       dark: "auto",        // "auto"＝アプリがダークに対応している（color-scheme に dark）ときだけ端末に合わせる／true／false
       autoPress: true,     // すべての button と .btn に「ボタンプレス」を付ける
       sound: false         // 音は出さない（将来用）
     };

   16個の呼び方（HTMLだけで使えるものは data-gm / class）：
     01 ボタンプレス        自動（autoPress）か class="gm-press"
     02 トグルスイッチ      <input type="checkbox" class="gm-toggle">
     03 いいねアニメ        GoMotion.like(el, {big:false})        小さな1歩にも同じ大きさで
     04 プログレスリング    GoMotion.ring(el, {now:0.6, last:0.4}) 先週の自分（last）をうすく重ねる。順位には使わない
     05 チェックアニメ      GoMotion.check(el) / GoMotion.checkAll(list)
     06 スワイプ確定        GoMotion.swipe(el, {label, done, onConfirm})   お客様への送信・申し込み・お金
     07 送信アニメ          GoMotion.send(btn, {text:"送信しました"})
     08 スケルトン          const back = GoMotion.skeleton(box, 3); … back()
     09 トースト通知        GoMotion.toast("保存しました", {kind:"ok"|"info"|"warn"})
     10 リップル            data-gm="ripple"
     11 ローディング完了    const L = GoMotion.loading(btnOrBox); … L.done() / L.fail()
     12 シェイク            GoMotion.shake(input, "直し方を1行で")      責めない・1回だけ
     13 通知バッジ          GoMotion.badge(el, true|false|"次")        数は出さない（点か短い字）
     14 プルトゥリフレッシュ GoMotion.pull(scrollBox, async () => {…})
     15 ボトムシート        GoMotion.sheet({title, items:[{label, sub}], onPick})
     16 フローティングラベル <div class="gm-float"><input placeholder=" " id="x"><label for="x">名前</label></div>
   どれも「動きを減らす」設定では動かさず、結果だけ見せる。 */
(function () {
  "use strict";
  if (window.GoMotion) return;
  const C = Object.assign({accent: "", ok: "", dark: "auto", autoPress: true}, window.GO_MOTION || {});
  const root = document.documentElement;
  const reduce = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  const wait = ms => new Promise(r => setTimeout(r, reduce() ? 0 : ms));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const $ = (el) => typeof el === "string" ? document.querySelector(el) : el;
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ---------- 見た目（gm- で始まる名前だけ） ---------- */
  const css = `
  :root{--gm-accent:#2F3FC8;--gm-ok:#12936B;--gm-hot:#F0562E;--gm-ink:#151A3A;--gm-sub:#5A6185;--gm-line:#DDE0F0;--gm-card:#fff;--gm-soft:#EEF0FA;--gm-toast:#151A3A;--gm-toast-ink:#fff;
    --gm-ease:cubic-bezier(.2,.8,.2,1);--gm-fast:.12s;--gm-mid:.22s;--gm-slow:.32s}
  :root[data-gm-dark]{--gm-ink:#EEF0FF;--gm-sub:#A4AAD0;--gm-line:#2C3260;--gm-card:#181C38;--gm-soft:#252B57;--gm-toast:#EEF0FF;--gm-toast-ink:#0E1124}
  /* 01 ボタンプレス */
  .gm-press{transition:transform var(--gm-fast) var(--gm-ease),filter var(--gm-fast)}
  .gm-press:active:not(:disabled){transform:translateY(2px) scale(.97);filter:brightness(.95)}
  /* 02 トグルスイッチ */
  input.gm-toggle{appearance:none;-webkit-appearance:none;width:52px;height:30px;border-radius:99px;background:var(--gm-line);position:relative;cursor:pointer;transition:background var(--gm-mid);margin:0;flex:none;vertical-align:middle}
  input.gm-toggle::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0004;transition:transform var(--gm-mid) var(--gm-ease)}
  input.gm-toggle:checked{background:var(--gm-accent)}input.gm-toggle:checked::after{transform:translateX(22px)}
  input.gm-toggle:focus-visible{outline:3px solid var(--gm-accent);outline-offset:2px}
  /* 03 いいねアニメ */
  .gm-like-host{position:relative}
  .gm-pop{animation:gm-pop var(--gm-slow) var(--gm-ease)}
  @keyframes gm-pop{0%{transform:scale(1)}45%{transform:scale(1.3)}100%{transform:scale(1)}}
  .gm-dot{position:absolute;left:50%;top:50%;width:7px;height:7px;border-radius:50%;pointer-events:none;z-index:2;animation:gm-burst .55s var(--gm-ease) forwards}
  @keyframes gm-burst{0%{opacity:1;transform:translate(-50%,-50%)}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(.4)}}
  /* 04 プログレスリング */
  .gm-ring{position:relative;display:inline-grid;place-items:center}
  .gm-ring svg{display:block;transform:rotate(-90deg)}
  .gm-ring circle{fill:none;stroke-linecap:round}
  .gm-ring .gm-r-track{stroke:var(--gm-line)}
  .gm-ring .gm-r-last{stroke:var(--gm-sub);opacity:.35}
  .gm-ring .gm-r-now{stroke:var(--gm-accent);transition:stroke-dashoffset 1s var(--gm-ease),stroke .3s}
  .gm-ring.gm-beat .gm-r-now{stroke:var(--gm-ok)}
  .gm-ring .gm-r-tx{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font-weight:900;font-size:var(--gm-ring-font,14px);color:var(--gm-ink);line-height:1.15}
  .gm-ring .gm-r-tx small{display:block;font-size:.65em;font-weight:700;color:var(--gm-sub)}
  /* 05 チェックアニメ */
  .gm-checked{animation:gm-pop var(--gm-slow) var(--gm-ease)}
  .gm-checkmark{display:inline-grid;place-items:center;width:1.25em;height:1.25em;border-radius:.35em;background:var(--gm-ok);color:#fff;font-weight:900;font-size:1em;line-height:1;animation:gm-pop var(--gm-slow) var(--gm-ease)}
  /* 06 スワイプ確定 */
  .gm-swipe{position:relative;height:52px;border-radius:99px;background:var(--gm-soft);overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:pan-y;color:var(--gm-accent);font-weight:700;font-size:14px}
  .gm-swipe .gm-s-fill{position:absolute;inset:0 auto 0 0;width:0;background:color-mix(in srgb,var(--gm-accent) 18%,transparent)}
  .gm-swipe .gm-s-tx{position:absolute;inset:0;display:grid;place-items:center;padding-left:40px;pointer-events:none}
  .gm-swipe .gm-s-knob{position:absolute;top:4px;left:4px;width:44px;height:44px;border-radius:50%;background:var(--gm-accent);color:#fff;display:grid;place-items:center;font-size:18px;cursor:grab;touch-action:none;transition:transform var(--gm-mid) var(--gm-ease)}
  .gm-swipe.gm-drag .gm-s-knob{transition:none;cursor:grabbing}
  .gm-swipe .gm-s-knob:focus-visible{outline:3px solid var(--gm-hot);outline-offset:2px}
  .gm-swipe.gm-done{background:var(--gm-ok);color:#fff}.gm-swipe.gm-done .gm-s-knob{background:#fff;color:var(--gm-ok)}
  /* 07 送信アニメ */
  .gm-plane{position:fixed;z-index:2147483000;font-size:22px;color:var(--gm-accent);pointer-events:none;animation:gm-fly .65s ease-in forwards}
  @keyframes gm-fly{0%{opacity:1;transform:translate(0,0) rotate(0)}100%{opacity:0;transform:translate(130px,-80px) rotate(-18deg) scale(.6)}}
  /* 08 スケルトン */
  .gm-sk{display:flex;flex-direction:column;gap:10px;padding:4px 0}
  .gm-sk i{display:block;height:12px;border-radius:6px;background:linear-gradient(90deg,var(--gm-line) 25%,var(--gm-soft) 50%,var(--gm-line) 75%);background-size:200% 100%;animation:gm-sh 1.1s linear infinite}
  .gm-sk i:nth-child(3n+1){width:62%}.gm-sk i:nth-child(3n){height:32px}
  @keyframes gm-sh{to{background-position:-200% 0}}
  .gm-fadein{animation:gm-fade var(--gm-mid) ease-out}@keyframes gm-fade{from{opacity:0;transform:translateY(4px)}}
  /* 09 トースト通知 */
  .gm-toasts{position:fixed;z-index:2147483001;left:0;right:0;top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;padding:0 max(16px,env(safe-area-inset-right,0px)) 0 max(16px,env(safe-area-inset-left,0px))}
  .gm-toast{max-width:520px;background:var(--gm-toast);color:var(--gm-toast-ink);font-weight:700;font-size:14px;line-height:1.5;border-radius:12px;padding:10px 16px;box-shadow:0 8px 24px #0003;display:flex;gap:8px;align-items:center;transform:translateY(-140%);opacity:0;transition:transform var(--gm-slow) var(--gm-ease),opacity var(--gm-mid)}
  .gm-toast.gm-on{transform:none;opacity:1}
  .gm-toast b{flex:none;width:8px;height:8px;border-radius:50%;background:var(--gm-ok)}
  .gm-toast.gm-info b{background:var(--gm-accent)}.gm-toast.gm-warn b{background:var(--gm-hot)}
  /* 10 リップル */
  [data-gm~="ripple"]{position:relative;overflow:hidden}
  .gm-wave{position:absolute;width:12px;height:12px;border-radius:50%;background:currentColor;opacity:.25;transform:translate(-50%,-50%);pointer-events:none;animation:gm-rip .55s ease-out forwards}
  @keyframes gm-rip{to{transform:translate(-50%,-50%) scale(30);opacity:0}}
  /* 11 ローディング完了 */
  .gm-loading{position:relative;color:transparent!important;pointer-events:none}
  .gm-loading>*{visibility:hidden}
  .gm-loading::after,.gm-ok-mark::after{content:"";position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-12px 0 0 -12px;border-radius:50%;border:3px solid color-mix(in srgb,currentColor 0%,var(--gm-line));border-top-color:var(--gm-accent);animation:gm-rot .8s linear infinite;visibility:visible}
  .gm-on-accent.gm-loading::after{border-color:#fff6;border-top-color:#fff}
  .gm-ok-mark{position:relative;color:transparent!important}.gm-ok-mark>*{visibility:hidden}
  .gm-ok-mark::after{content:"✓";border:0;width:24px;height:24px;margin:-12px 0 0 -12px;background:var(--gm-ok);color:#fff;display:grid;place-items:center;font-weight:900;font-size:14px;animation:gm-pop var(--gm-slow) var(--gm-ease)}
  @keyframes gm-rot{to{transform:rotate(360deg)}}
  /* 12 シェイク */
  .gm-shake{animation:gm-shake .36s;border-color:var(--gm-hot)!important}
  @keyframes gm-shake{20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
  .gm-fix{display:block;font-size:12.5px;font-weight:700;color:var(--gm-hot);margin-top:4px;line-height:1.5}
  /* 13 通知バッジ */
  .gm-badge-host{position:relative}
  .gm-badge{position:absolute;top:-3px;right:-3px;min-width:10px;height:10px;border-radius:99px;background:var(--gm-hot);box-shadow:0 0 0 2px var(--gm-card);transform:scale(0);transition:transform var(--gm-slow) var(--gm-ease);pointer-events:none}
  .gm-badge.gm-on{transform:scale(1)}
  .gm-badge.gm-word{height:18px;top:-8px;right:-10px;padding:0 6px;color:#fff;font-size:10.5px;font-weight:900;line-height:18px;text-align:center}
  .gm-ring-bell{animation:gm-bell .5s}@keyframes gm-bell{25%{transform:rotate(12deg)}50%{transform:rotate(-10deg)}75%{transform:rotate(5deg)}}
  /* 14 プルトゥリフレッシュ */
  .gm-pull-ind{display:flex;justify-content:center;align-items:center;height:0;overflow:hidden;transition:height var(--gm-mid) var(--gm-ease)}
  .gm-pull-ind i{width:20px;height:20px;border-radius:50%;border:3px solid var(--gm-line);border-top-color:var(--gm-accent)}
  .gm-pull-ind.gm-spin i{animation:gm-rot .7s linear infinite}
  /* 15 ボトムシート */
  .gm-sheet-wrap{position:fixed;inset:0;z-index:2147483002;display:flex;align-items:flex-end;justify-content:center}
  .gm-sheet-dim{position:absolute;inset:0;background:#0008;opacity:0;transition:opacity var(--gm-mid)}
  .gm-sheet{position:relative;width:100%;max-width:560px;max-height:85vh;overflow:auto;background:var(--gm-card);color:var(--gm-ink);border-radius:20px 20px 0 0;padding:10px max(16px,env(safe-area-inset-right,0px)) calc(16px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));transform:translateY(105%);transition:transform var(--gm-slow) var(--gm-ease);box-sizing:border-box}
  .gm-sheet-wrap.gm-on .gm-sheet-dim{opacity:1}.gm-sheet-wrap.gm-on .gm-sheet{transform:none}
  .gm-sheet-grip{width:40px;height:5px;border-radius:3px;background:var(--gm-line);margin:0 auto 10px}
  .gm-sheet h2{font-size:16px;font-weight:900;margin:0 0 10px}
  .gm-sheet button.gm-item{display:block;width:100%;text-align:left;font:inherit;font-size:15px;color:var(--gm-ink);background:var(--gm-soft);border:0;border-radius:12px;padding:12px 14px;margin:0 0 8px;cursor:pointer}
  .gm-sheet button.gm-item small{display:block;font-size:12px;color:var(--gm-sub);margin-top:2px}
  .gm-sheet button.gm-item:focus-visible{outline:3px solid var(--gm-accent)}
  /* 16 フローティングラベル */
  .gm-float{position:relative;padding-top:8px}
  .gm-float input,.gm-float textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:12px;border:1.5px solid var(--gm-line);border-radius:12px;background:var(--gm-card);color:var(--gm-ink)}
  .gm-float label{position:absolute;left:10px;top:21px;padding:0 4px;font-size:15px;color:var(--gm-sub);background:var(--gm-card);pointer-events:none;transition:all var(--gm-mid) var(--gm-ease)}
  .gm-float input:focus,.gm-float textarea:focus{outline:0;border-color:var(--gm-accent)}
  .gm-float input:focus+label,.gm-float input:not(:placeholder-shown)+label,.gm-float textarea:focus+label,.gm-float textarea:not(:placeholder-shown)+label{top:0;font-size:11.5px;font-weight:700;color:var(--gm-accent)}
  @media (prefers-reduced-motion: reduce){
    .gm-press,.gm-press:active,input.gm-toggle,input.gm-toggle::after,.gm-toast,.gm-sheet,.gm-sheet-dim,.gm-badge,.gm-ring .gm-r-now,.gm-float label{transition:none!important}
    .gm-pop,.gm-checked,.gm-checkmark,.gm-shake,.gm-ring-bell,.gm-fadein,.gm-ok-mark::after{animation:none!important}
    .gm-dot,.gm-plane,.gm-wave{display:none!important}
    .gm-sk i,.gm-loading::after,.gm-pull-ind.gm-spin i{animation-duration:2.4s!important}
  }`;
  function boot() {
    if (!document.getElementById("gm-style")) {
      const st = document.createElement("style"); st.id = "gm-style"; st.textContent = css; document.head.appendChild(st);
    }
    if (C.accent) root.style.setProperty("--gm-accent", C.accent);
    if (C.ok) root.style.setProperty("--gm-ok", C.ok);
    setDark();
    if (C.autoPress) markPress(document);
  }
  function setDark() {
    let on = false;
    if (C.dark === true) on = true;
    else if (C.dark === "auto") {
      let cs = ""; try { cs = getComputedStyle(root).colorScheme || ""; } catch (e) {}
      const dataDark = root.getAttribute("data-theme") === "dark" || root.classList.contains("dark");
      const sys = (() => { try { return matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; } })();
      on = dataDark || (/dark/.test(cs) && !/^light$/.test(cs.trim()) && (cs.trim() === "dark" || sys));
    }
    if (on) root.setAttribute("data-gm-dark", ""); else root.removeAttribute("data-gm-dark");
  }
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", setDark); } catch (e) {}
  function markPress(scope) {
    (scope.querySelectorAll ? scope : document).querySelectorAll("button:not(.gm-nopress),.btn:not(.gm-nopress),[role=button]:not(.gm-nopress)").forEach(b => b.classList.add("gm-press"));
  }
  if (C.autoPress) {
    try { new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches("button,.btn,[role=button]") && !n.classList.contains("gm-nopress")) n.classList.add("gm-press"); markPress(n); } }))).observe(document.documentElement, {childList: true, subtree: true}); } catch (e) {}
  }

  /* 03 いいねアニメ：小さな1歩にも同じ大きさ。big は自己ベスト・連続のときだけ（粒が増える） */
  function like(el, o) {
    el = $(el); if (!el) return; o = o || {};
    restart(el, "gm-pop");
    if (reduce()) return;
    const host = el; if (getComputedStyle(host).position === "static") host.classList.add("gm-like-host");
    const n = o.big ? 14 : 8, dist = o.big ? 54 : 40, colors = ["var(--gm-hot)", "var(--gm-accent)", "var(--gm-ok)"];
    for (let k = 0; k < n; k++) {
      const d = document.createElement("i"); d.className = "gm-dot"; const a = k * 2 * Math.PI / n;
      d.style.setProperty("--x", Math.cos(a) * dist + "px"); d.style.setProperty("--y", Math.sin(a) * dist + "px");
      d.style.background = colors[k % (o.big ? 3 : 1)];
      host.appendChild(d); setTimeout(() => d.remove(), 600);
    }
  }

  /* 04 プログレスリング：now と last は 0〜1（1を超えたら2周目）。順位・他人比較には使わない */
  function ring(el, o) {
    el = $(el); if (!el) return; o = o || {};
    const size = o.size || 72, sw = o.stroke || 7, r = (size - sw) / 2, L = 2 * Math.PI * r;
    if (!el.querySelector(".gm-r-now")) {
      el.classList.add("gm-ring");
      el.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
        <circle class="gm-r-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}"/>
        <circle class="gm-r-last" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}" stroke-dasharray="${L}" stroke-dashoffset="${L}"/>
        <circle class="gm-r-now" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}" stroke-dasharray="${L}" stroke-dashoffset="${L}"/></svg><span class="gm-r-tx"></span>`;
      el.setAttribute("role", "img");
    }
    const now = Math.max(0, +o.now || 0), last = o.last == null ? null : Math.max(0, +o.last || 0);
    const off = v => L * (1 - (v <= 1 ? v : Math.min(1, v - 1)));   // 1を超えたら2周目（色は gm-beat で変わる）
    const lastC = el.querySelector(".gm-r-last"), nowC = el.querySelector(".gm-r-now");
    lastC.style.display = last == null ? "none" : ""; if (last != null) lastC.setAttribute("stroke-dashoffset", L * (1 - Math.min(1, last)));
    requestAnimationFrame(() => nowC.setAttribute("stroke-dashoffset", off(now)));
    const beat = last != null && now > last;
    el.classList.toggle("gm-beat", beat);
    const tx = o.text != null ? o.text : Math.round(now * 100) + "%";
    el.querySelector(".gm-r-tx").innerHTML = esc(tx) + (o.sub ? `<small>${esc(o.sub)}</small>` : (beat ? "<small>先週超え</small>" : ""));
    el.setAttribute("aria-label", `${tx}${last != null ? `（先週 ${Math.round(last * 100)}%）` : ""}`);
    if (beat && o.celebrate !== false && el.dataset.gmBeat !== "1") { el.dataset.gmBeat = "1"; setTimeout(() => like(el, {big: now >= 1}), reduce() ? 0 : 900); }
    if (!beat) el.dataset.gmBeat = "";
  }

  /* 05 チェックアニメ */
  function check(el) { el = $(el); if (!el) return; el.classList.add("gm-done-item"); restart(el, "gm-checked"); }
  async function checkAll(list, gap) { for (const el of list) { check(el); await wait(gap || 260); } }

  /* 06 スワイプ確定：右端まで引いたら onConfirm。キーボードは Enter を長押し代わりに2回 */
  function swipe(el, o) {
    el = $(el); if (!el) return; o = o || {};
    el.classList.add("gm-swipe"); el.innerHTML = `<span class="gm-s-fill"></span><span class="gm-s-tx">${esc(o.label || "スワイプで確定")}</span><span class="gm-s-knob" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="${esc(o.label || "スワイプで確定")}">→</span>`;
    const knob = el.querySelector(".gm-s-knob"), fill = el.querySelector(".gm-s-fill"), tx = el.querySelector(".gm-s-tx");
    let x0 = 0, x = 0, max = 0, armed = false, locked = false;
    const set = v => { x = Math.max(0, Math.min(max, v)); knob.style.transform = `translateX(${x}px)`; fill.style.width = (x + 48) + "px"; knob.setAttribute("aria-valuenow", Math.round(max ? x / max * 100 : 0)); };
    const reset = () => { el.classList.remove("gm-done"); tx.textContent = o.label || "スワイプで確定"; knob.textContent = "→"; locked = false; set(0); };
    const finish = async () => {
      locked = true; set(max); el.classList.add("gm-done"); tx.textContent = o.done || "確定しました"; knob.textContent = "✓";
      try { if (o.onConfirm) await o.onConfirm(); } catch (e) { reset(); toast("うまく確定できませんでした。もう一度どうぞ", {kind: "warn"}); return; }
      if (o.keep !== true) setTimeout(reset, 1600);
    };
    knob.addEventListener("pointerdown", e => { if (locked) return; max = el.clientWidth - 52; x0 = e.clientX - x; el.classList.add("gm-drag"); try { knob.setPointerCapture(e.pointerId); } catch (_) {} });
    knob.addEventListener("pointermove", e => { if (el.classList.contains("gm-drag")) set(e.clientX - x0); });
    const up = () => { if (!el.classList.contains("gm-drag")) return; el.classList.remove("gm-drag"); if (x >= max * 0.9) finish(); else set(0); };
    knob.addEventListener("pointerup", up); knob.addEventListener("pointercancel", up);
    knob.addEventListener("keydown", e => {
      if (locked) return;
      if (e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); max = el.clientWidth - 52;
        if (!armed) { armed = true; set(max * 0.5); tx.textContent = "もう一度で確定"; setTimeout(() => { if (!locked) { armed = false; reset(); } }, 2500); }
        else { armed = false; finish(); } }
    });
    return {reset};
  }

  /* 07 送信アニメ：ボタンから紙飛行機が飛んで、トーストで届いたことを返す */
  function send(btn, o) {
    btn = $(btn); o = o || {};
    if (btn && !reduce()) {
      const r = btn.getBoundingClientRect(), p = document.createElement("span"); p.className = "gm-plane"; p.textContent = "➤";
      p.style.left = (r.left + r.width / 2 - 10) + "px"; p.style.top = (r.top + r.height / 2 - 12) + "px";
      document.body.appendChild(p); setTimeout(() => p.remove(), 700);
    }
    if (o.text !== false) setTimeout(() => toast(o.text || "送信しました", {kind: "ok"}), reduce() ? 0 : 350);
  }

  /* 08 スケルトン：中身を骨組みにして、戻す関数を返す */
  function skeleton(box, rows) {
    box = $(box); if (!box) return () => {};
    const keep = document.createDocumentFragment(); while (box.firstChild) keep.appendChild(box.firstChild);
    const sk = document.createElement("div"); sk.className = "gm-sk"; sk.setAttribute("aria-busy", "true"); sk.setAttribute("aria-label", "読み込み中");
    sk.innerHTML = "<i></i>".repeat(rows || 3); box.appendChild(sk);
    return (html) => { sk.remove(); if (html != null) box.innerHTML = html; else box.appendChild(keep); box.classList.remove("gm-fadein"); void box.offsetWidth; box.classList.add("gm-fadein"); };
  }

  /* 09 トースト通知 */
  let tbox = null;
  function toast(text, o) {
    o = o || {};
    if (!tbox) { tbox = document.createElement("div"); tbox.className = "gm-toasts"; tbox.setAttribute("role", "status"); tbox.setAttribute("aria-live", "polite"); document.body.appendChild(tbox); }
    const t = document.createElement("div"); t.className = "gm-toast gm-" + (o.kind || "ok"); t.innerHTML = `<b></b><span>${esc(text)}</span>`;
    tbox.appendChild(t); while (tbox.children.length > 3) tbox.firstChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add("gm-on")));
    setTimeout(() => { t.classList.remove("gm-on"); setTimeout(() => t.remove(), 350); }, o.ms || 2200);
  }

  /* 10 リップル */
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest && e.target.closest('[data-gm~="ripple"]'); if (!el || reduce()) return;
    const r = el.getBoundingClientRect(), w = document.createElement("i"); w.className = "gm-wave";
    w.style.left = (e.clientX - r.left) + "px"; w.style.top = (e.clientY - r.top) + "px"; el.appendChild(w); setTimeout(() => w.remove(), 600);
  }, true);

  /* 11 ローディング完了 */
  function loading(el) {
    el = $(el); if (!el) return {done() {}, fail() {}};
    const bg = getComputedStyle(el).backgroundColor, acc = /rgb\((\d+), (\d+), (\d+)\)/.exec(bg);
    if (acc && (+acc[1] * 299 + +acc[2] * 587 + +acc[3] * 114) / 1000 < 140) el.classList.add("gm-on-accent");
    const wasDis = el.disabled; el.classList.add("gm-loading"); el.setAttribute("aria-busy", "true"); if ("disabled" in el) el.disabled = true;
    const end = () => { el.classList.remove("gm-loading", "gm-on-accent"); el.removeAttribute("aria-busy"); if ("disabled" in el) el.disabled = wasDis; };
    return {
      done(o) { o = o || {}; end(); el.classList.add("gm-ok-mark"); setTimeout(() => el.classList.remove("gm-ok-mark"), o.ms || 1100); if (o.toast) toast(o.toast); },
      fail(msg) { end(); if (msg !== false) toast(msg || "うまくいきませんでした。もう一度どうぞ", {kind: "warn"}); }
    };
  }

  /* 12 シェイク：小さく1回。直し方を1行（責めない言い方で） */
  function shake(el, fix) {
    el = $(el); if (!el) return;
    restart(el, "gm-shake"); setTimeout(() => el.classList.remove("gm-shake"), 1400);
    let m = el.parentElement && el.parentElement.querySelector(":scope > .gm-fix[data-for='" + (el.id || "") + "']");
    if (fix) {
      if (!m) { m = document.createElement("span"); m.className = "gm-fix"; m.dataset.for = el.id || ""; m.setAttribute("role", "status"); (el.closest(".gm-float") || el).insertAdjacentElement("afterend", m); }
      m.textContent = fix;
      const clear = () => { m.remove(); el.removeEventListener("input", clear); }; el.addEventListener("input", clear);
    }
    try { el.focus({preventScroll: true}); } catch (e) {}
  }

  /* 13 通知バッジ：数は出さない。true＝点、"次" などの短い字（3文字まで） */
  function badge(el, on) {
    el = $(el); if (!el) return;
    if (getComputedStyle(el).position === "static") el.classList.add("gm-badge-host");
    let b = el.querySelector(":scope > .gm-badge"); if (!b) { b = document.createElement("span"); b.className = "gm-badge"; b.setAttribute("aria-hidden", "true"); el.appendChild(b); }
    const word = typeof on === "string" ? on.slice(0, 3) : "";
    b.textContent = word; b.classList.toggle("gm-word", !!word);
    const was = b.classList.contains("gm-on"); b.classList.toggle("gm-on", !!on);
    if (on && !was) restart(el, "gm-ring-bell");
  }

  /* 14 プルトゥリフレッシュ：いちばん上で下へ引くと onRefresh */
  function pull(box, onRefresh) {
    box = $(box); if (!box) return;
    const ind = document.createElement("div"); ind.className = "gm-pull-ind"; ind.innerHTML = "<i></i>"; box.prepend(ind);
    let y0 = null, d = 0, busy = false;
    const top = () => (box.scrollTop || 0) <= 0 && (box === document.scrollingElement || box === document.body ? (window.scrollY || 0) <= 0 : true);
    box.addEventListener("touchstart", e => { if (!busy && top()) y0 = e.touches[0].clientY; }, {passive: true});
    box.addEventListener("touchmove", e => { if (y0 == null) return; d = Math.max(0, Math.min(80, (e.touches[0].clientY - y0) * .5)); ind.style.height = d + "px"; ind.querySelector("i").style.transform = `rotate(${d * 4}deg)`; }, {passive: true});
    const go = async () => {
      busy = true; ind.style.height = "44px"; ind.classList.add("gm-spin");
      try { await onRefresh(); } catch (e) { toast("更新できませんでした", {kind: "warn"}); }
      ind.classList.remove("gm-spin"); ind.style.height = "0"; busy = false;
    };
    box.addEventListener("touchend", () => { if (y0 == null) return; y0 = null; if (d >= 56) go(); else ind.style.height = "0"; d = 0; });
    return {refresh: go};
  }

  /* 15 ボトムシート */
  function sheet(o) {
    o = o || {};
    const w = document.createElement("div"); w.className = "gm-sheet-wrap";
    w.innerHTML = `<div class="gm-sheet-dim"></div><div class="gm-sheet" role="dialog" aria-modal="true" aria-label="${esc(o.title || "えらぶ")}"><div class="gm-sheet-grip"></div>${o.title ? `<h2>${esc(o.title)}</h2>` : ""}<div class="gm-sheet-body"></div></div>`;
    const body = w.querySelector(".gm-sheet-body"), last = document.activeElement;
    if (o.html) body.innerHTML = o.html;
    (o.items || []).forEach((it, i) => { const b = document.createElement("button"); b.type = "button"; b.className = "gm-item"; b.innerHTML = esc(it.label) + (it.sub ? `<small>${esc(it.sub)}</small>` : ""); b.addEventListener("click", () => { close(); if (o.onPick) o.onPick(it, i); }); body.appendChild(b); });
    const close = () => { w.classList.remove("gm-on"); document.removeEventListener("keydown", key); setTimeout(() => w.remove(), reduce() ? 0 : 330); try { last && last.focus(); } catch (e) {} if (o.onClose) o.onClose(); };
    const key = e => { if (e.key === "Escape") close(); };
    w.querySelector(".gm-sheet-dim").addEventListener("click", close); document.addEventListener("keydown", key);
    document.body.appendChild(w); requestAnimationFrame(() => requestAnimationFrame(() => { w.classList.add("gm-on"); const f = w.querySelector("button,input,textarea,select"); if (f) f.focus({preventScroll: true}); }));
    return {close, body};
  }

  window.GoMotion = {like, ring, check, checkAll, swipe, send, skeleton, toast, loading, shake, badge, pull, sheet, markPress, refreshDark: setDark, version: "2026-12-02"};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
