// 声で入れる（Sales GO!-028・2026-12-03 SHUHEY「マイクが1回しか起動しない」「押して切るまで勝手に切らないで。間を開けながら指示するから」）
// - 🎤を押すと聞き始め、もう一度押すまで聞き続ける。ブラウザが無音で切っても、裏で聞き直して文をつなげる
// - 何度でも押せる（前の聞き取りが残っていても、固まらずに次を始める）
// - 画面が書き直されても、話した文は今の欄に入る
// - 画面を離れたとき（別のアプリ・タブ）と、15分たったときは止める
// 使い方：SGVoice.toggle(ボタン, '欄のid')・SGVoice.stop()・SGVoice.isOn('欄のid')。ボタンには data-voice="欄のid" を付ける
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const UA = navigator.userAgent || '';
  const IOS = /iP(hone|ad|od)/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const MOBILE = IOS || /Android/.test(UA);   // スマホは1回ずつ聞いてつなぐ（続けて聞く形は、スマホだと同じ文が重なることがある）
  const MAX_MS = 15 * 60 * 1000;
  let S = null;   // いま聞いている1件

  const say = (m, k) => { try { (window.toast || (() => {}))(m, k || 'warn'); } catch (e) {} };
  const cat = (a, b) => { a = String(a || ''); b = String(b || '').trim(); return !b ? a : !a.trim() ? b : a.replace(/\s+$/, '') + ' ' + b; };
  const box = () => S && document.getElementById(S.id);

  function text() { return cat(cat(S.base, S.done), cat(S.sess, S.live)); }
  function absorb() {   // 聞いている間に手で直していたら、その文を土台にする
    const a = box(); if (!a || S.lastVal == null) return;
    if (a.value !== S.lastVal && a.value !== text()) { S.base = a.value; S.done = ''; S.sess = ''; S.live = ''; }
  }
  function write() { const a = box(); if (!a) return; const v = text(); if (a.value !== v) a.value = v; S.lastVal = v; S.node = a; try { a.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }
  function paint() {
    document.querySelectorAll('[data-voice]').forEach(b => {
      const on = !!(S && b.dataset.voice === S.id);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? '聞いています。もう一度押すと止まります' : '押すと聞き始めます（もう一度押すまで止まりません）';
    });
  }

  function begin() {
    if (!S || !S.want) return;
    const g = ++S.gen;
    let r;
    try { r = new SR(); } catch (e) { return end('このブラウザでは声の入力が使えません。キーボードのマイクでも入れられます'); }
    r.lang = 'ja-JP'; r.interimResults = true; r.continuous = !MOBILE; r.maxAlternatives = 1;
    r.onresult = ev => {
      if (!S || g !== S.gen) return;
      absorb();
      let fin = '', mid = '';
      for (let i = 0; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) fin += x[0].transcript; else mid += x[0].transcript; }
      S.sess = fin; S.live = mid; S.heard = true; S.fails = 0; write();
    };
    r.onerror = ev => {
      if (!S || g !== S.gen) return;
      const er = ev && ev.error;
      if (er === 'not-allowed' || er === 'service-not-allowed') return end('マイクが許可されていません。ブラウザの設定でマイクを「許可」にしてから、もう一度🎤を押してください');
      if (er === 'audio-capture') return end('マイクが見つかりません。ほかのアプリがマイクを使っていないか確かめてください');
      // no-speech（しばらく無言）・aborted・network は、聞き直す（SHUHEY：間を開けても切らない）
    };
    r.onend = () => {
      if (!S || g !== S.gen) return;
      S.done = cat(S.done, cat(S.sess, S.live)); S.sess = ''; S.live = ''; S.rec = null;
      if (!S.heard && Date.now() - S.t1 < 1200) S.fails++;   // すぐ切れたときだけ数える（無言で切れたのは数えない）
      again();
    };
    S.rec = r; S.heard = false; S.t1 = Date.now();
    try { r.start(); } catch (e) { S.rec = null; S.fails++; again(); }
  }
  function again() {
    if (!S || !S.want) return;
    if (Date.now() - S.t0 > MAX_MS) return end('15分たったので、マイクを止めました。続けるときはもう一度🎤を押してください', 'info');
    if (S.fails >= 6) return end('マイクが続けて止まってしまいました。もう一度🎤を押すか、キーボードのマイクで入れてください');
    clearTimeout(S.tm); S.tm = setTimeout(begin, MOBILE ? 350 : 150);
  }
  function end(msg, kind) {
    if (!S) return;
    const s = S; s.want = false; clearTimeout(s.tm); clearInterval(s.tick); s.gen++;
    s.done = cat(s.done, cat(s.sess, s.live)); s.sess = ''; s.live = '';
    write();   // 聞き途中の文も欄に残す
    const r = s.rec; s.rec = null; S = null;
    if (r) { try { r.onresult = r.onend = r.onerror = null; r.stop(); } catch (e) {} setTimeout(() => { try { r.abort(); } catch (e) {} }, 1500); }   // スマホで止まりきらないときも、次の🎤を固めない
    paint();
    if (msg) say(msg, kind);
  }

  function start(btn, id) {
    if (!SR) { say('このブラウザでは声の入力が使えません。キーボードのマイクでも入れられます'); return; }
    if (S) end();
    const a = document.getElementById(id); if (!a) return;
    S = { id, want: true, gen: 0, base: a.value, done: '', sess: '', live: '', lastVal: a.value, fails: 0, t0: Date.now(), t1: 0, rec: null, tm: 0, node: a };
    S.tick = setInterval(() => {   // 画面が書き直されても、ボタンの色と欄の文を合わせる
      if (!S) return;
      const b = box(); if (!b) return end();   // 欄が無くなった（別の画面へ）→ 止める
      if (b !== S.node) { S.node = b; write(); }
      paint();
    }, 400);
    paint(); begin();
    try { a.focus({ preventScroll: true }); } catch (e) {}
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden && S) end('画面を離れたので、マイクを止めました', 'info'); });
  window.addEventListener('pagehide', () => { if (S) end(); });

  window.SGVoice = {
    ok: !!SR,
    isOn: id => !!(S && S.id === id),
    toggle(btn, id) { if (S && S.id === id) end(); else start(btn, id); },
    stop() { if (S) end(); },
    _state: () => S   // 試し用
  };
})();
