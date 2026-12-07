// 過去の商談（2026-12-07 SHUHEY「Sales GO! の中で過去の商談動画を見られるように」）
// 結果が決まった面談（成約／失注／キャンセル等）の一覧と学びメモを、営業メンバー全員が見られる。資料タブのいちばん上から開く。
// 受け口の past_meetings（id なし＝一覧・id あり＝学びメモ・動画と文字起こしの4時間リンク付きの1件）を読むだけ。
// 動画は Dropbox の4時間リンクを <video> でそのまま再生（Sales GO! を通らない）。ダウンロードのボタンは出さない。
// index.html の api・openSheet・esc・toast・errMsg・D・DEMO を使う。公開リポジトリなので、お客様の名前・データ・秘密の値はここに書かない（見本は架空）。
(function () {
  'use strict';
  const S = { list: null, updated: '', f: { res: '', cat: '', who: '', q: '' }, show: 60, cur: null };
  const RES = [['', '結果：すべて'], ['成約', '成約'], ['失注', '失注'], ['他', 'キャンセル・その他']];
  const CAT = [['', '経路：すべて'], ['広告経由', '広告経由'], ['旅キャリ', '旅キャリ']];
  const me = () => { try { return String((D && D.user && (D.user.member || D.user.name)) || '').toUpperCase(); } catch (e) { return ''; } };
  const top = t => '<div class="sh-top"><h3>' + t + '</h3><button class="x" type="button" data-close>閉じる</button></div>';
  const ymd = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[1] + '/' + Number(m[2]) + '/' + Number(m[3]) : esc(s); };
  const resCls = r => r === '成約' ? 'ok' : r === '失注' ? 'ng' : 'etc';

  function entry() {
    return '<button type="button" class="pm-entry" data-pm-open><b>🎬 過去の商談</b><span>成約・失注した面談を、ほかの人の分も見て学べます</span><i aria-hidden="true">›</i></button>';
  }

  async function get(body) {
    if (DEMO) return demo(body);
    return api('past_meetings', body || {});
  }

  async function open() {
    S.cur = null;
    if (!S.list) {
      openSheet(top('🎬 過去の商談') + '<div class="note">読み込んでいます…</div>', 'pm');
      const j = await get({});
      if (!$('#sheet').classList.contains('on')) return;
      if (!j.ok) { openSheet(top('🎬 過去の商談') + '<div class="box y">' + (j.error === 'action' ? 'この機能は準備中です。まもなく見られるようになります。' : esc(errMsg(j))) + '</div>', 'pm'); return; }
      S.list = j.meetings || []; S.updated = j.updated || '';
    }
    drawList();
  }

  function pass(m) {
    const f = S.f;
    if (f.res === '他' ? (m.result === '成約' || m.result === '失注') : (f.res && m.result !== f.res)) return false;
    if (f.cat && m.cat !== f.cat) return false;
    if (f.who === '@others' ? m.member === me() : (f.who && m.member !== f.who)) return false;
    if (f.q) { const q = f.q.replace(/\s/g, ''); if ((m.name + m.plan + m.member).replace(/\s/g, '').indexOf(q) < 0) return false; }
    return true;
  }

  function chips(k, opts) {
    return '<div class="chips">' + opts.map(o => '<button type="button" class="' + (S.f[k] === o[0] ? 'on' : '') + '" data-pm-f="' + k + '" data-v="' + esc(o[0]) + '">' + esc(o[1]) + '</button>').join('') + '</div>';
  }

  function drawList(keepScroll) {
    const sy = keepScroll ? $('#sheet').scrollTop : 0;
    const all = S.list || [], rows = all.filter(pass);
    const members = [...new Set(all.map(m => m.member))].sort();
    let h = top('🎬 過去の商談');
    h += '<div class="pm-search"><input id="pmQ" type="search" placeholder="お客様の名前・プランでさがす" value="' + esc(S.f.q) + '" autocomplete="off"></div>';
    h += chips('res', RES) + chips('cat', CAT) +
      chips('who', [['', '担当：全員'], ['@others', '自分以外']].concat(members.map(m => [m, m])));
    h += '<div class="pm-count">' + rows.length + '件' + (rows.length !== all.length ? '（全' + all.length + '件）' : '') + '</div>';
    if (!rows.length) h += '<div class="empty">' + (all.length ? '条件に合う面談がありません。' : 'まだありません。結果が決まった面談が、毎晩ここに増えていきます。') + '</div>';
    h += rows.slice(0, S.show).map(m => '<button type="button" class="pm-card" data-pm-id="' + esc(m.id) + '">' +
      '<span class="pm-l"><b>' + esc(m.name) + '</b><small>' + ymd(m.date) + '・' + esc(m.member) + '・' + esc(m.cat) + (m.plan ? '・' + esc(m.plan) : '') + '</small></span>' +
      '<span class="pm-r"><span class="pm-res ' + resCls(m.result) + '">' + esc(m.result) + '</span><span class="pm-ic">' +
      (m.video ? '<span title="動画">🎬</span>' : '') + (m.has_memo ? '<span title="学びメモ">📝</span>' : '') + (m.trans ? '<span title="文字起こし">💬</span>' : '') + '</span></span></button>').join('');
    if (rows.length > S.show) h += '<button type="button" class="go second" data-pm-more style="margin-top:8px">もっと見る（あと' + (rows.length - S.show) + '件）</button>';
    h += '<div class="note">結果が決まった面談だけが出ます（毎晩更新' + (S.updated ? '・' + esc(S.updated) : '') + '）。お客様の顔と声が映る大切な記録です。社外の人に見せたり、画面を撮って送ったりしないでください。</div>';
    openSheet(h, 'pm');
    $('#sheet').scrollTop = sy;
  }

  async function detail(id) {
    const m0 = (S.list || []).find(x => x.id === id) || {};
    openSheet(top('🎬 ' + esc(m0.name || '過去の商談')) + '<div class="note">読み込んでいます…</div>', 'pm');
    const j = await get({ id });
    if (!$('#sheet').classList.contains('on')) return;
    if (!j.ok) { openSheet(top('🎬 過去の商談') + '<button type="button" class="pm-back" data-pm-back>‹ 一覧へ</button><div class="box y">' + esc(errMsg(j)) + '</div>', 'pm'); return; }
    const m = S.cur = j.meeting;
    let h = top('🎬 ' + esc(m.name)) + '<button type="button" class="pm-back" data-pm-back>‹ 一覧へ</button>';
    h += '<div class="pm-head"><span class="pm-res ' + resCls(m.result) + '">' + esc(m.result) + '</span>' + ymd(m.date) + '・担当 ' + esc(m.member) + '・' + esc(m.cat) + (m.plan ? '・' + esc(m.plan) : '') + '</div>';
    if (m.video_url) h += '<video class="pm-player" id="pmVideo" controls playsinline preload="metadata" controlslist="nodownload" disablepictureinpicture oncontextmenu="return false" src="' + esc(m.video_url) + '"></video>' +
      '<div class="note">動画は ' + (m.video_mb ? '約' + (m.video_mb >= 1000 ? (m.video_mb / 1000).toFixed(1) + 'GB' : m.video_mb + 'MB') : '') + '。Wi-Fi で見るのがおすすめです。</div>';
    else h += '<div class="pm-video">' + (m.video ? 'いまは動画を開けません。少し時間をおいて開き直してください' : 'この面談は録画がありません') + '</div>';
    if (m.trans_url) h += '<div class="sec-h"><h2>💬 文字起こし</h2></div><div id="pmTrans"><button type="button" class="go second" data-pm-trans>文字起こしを開く（話した言葉で探せます）</button></div>';
    h += '<div class="sec-h"><h2>📝 学びメモ</h2></div>';
    h += m.memo ? '<div class="pm-memo">' + md(m.memo) + '</div>' :
      '<div class="empty">' + (m.member === 'SHUHEY' ? '社長の面談の学びメモは準備中です。' : 'この面談は学びメモがありません。') + '</div>';
    h += '<div class="note">お客様の顔と声が映る大切な記録です。社外の人に見せたり、画面を撮って送ったりしないでください。開いた記録が残ります。</div>';
    openSheet(h, 'pm');
  }

  // 文字起こし：Zoom の .vtt（時刻つき）か .txt。時刻つきの行を押すと動画がそこへ飛ぶ
  const sec = t => { const p = String(t).split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  const clock = n => { n = Math.floor(n); const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), x = n % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  function parseTrans(t) {
    const out = [];
    if (/-->/.test(t)) {
      String(t).replace(/\r/g, '').split(/\n\s*\n/).forEach(b => {
        const m = b.match(/(\d{1,2}:\d{2}(?::\d{2})?)[.,]\d+\s*-->[^\n]*\n([\s\S]+)/);
        if (m) out.push({ t: sec(m[1]), s: m[2].trim().replace(/\n/g, ' ') });
      });
    } else {   // .txt・社長の面談の文字起こし.md（「0:44」「44 秒」「話した言葉」の3行ずつ）にも合わせる
      let pend = null;
      String(t).replace(/\r/g, '').split(/\n/).forEach(l => {
        l = l.trim(); if (!l) return;
        const m = l.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(.*)$/);
        if (m && !m[2]) { pend = sec(m[1]); return; }
        if (/^(\d+\s*時間\s*)?(\d+\s*分\s*)?\d+\s*秒$/.test(l)) return;
        if (m) out.push({ t: sec(m[1]), s: m[2] }); else { out.push({ t: pend, s: l }); pend = null; }
      });
    }
    return out;
  }
  async function openTrans() {
    const box = $('#pmTrans'); if (!box || !S.cur) return;
    box.innerHTML = '<div class="note">読み込んでいます…</div>';
    let txt = '';
    try { const r = await fetch(S.cur.trans_url); if (!r.ok) throw new Error(r.status); txt = await r.text(); }
    catch (e) { box.innerHTML = '<div class="box y">文字起こしを開けませんでした。少し時間をおいて開き直してください。</div>'; return; }
    S.lines = parseTrans(txt);
    box.innerHTML = '<div class="pm-search"><input id="pmTq" type="search" placeholder="例：ローン　家族　不安" autocomplete="off"></div><div class="pm-tcount" id="pmTc"></div><div class="pm-trans" id="pmTl"></div>';
    drawTrans('');
  }
  function drawTrans(q) {
    const l = $('#pmTl'); if (!l) return;
    q = String(q || '').trim();
    const hit = q ? S.lines.filter(x => x.s.indexOf(q) >= 0) : S.lines;
    $('#pmTc').textContent = q ? '「' + q + '」が ' + hit.length + ' か所' + (hit.length ? '（押すとその場面から再生）' : '') : S.lines.length + ' 行' + (S.lines.some(x => x.t != null) ? '（時刻を押すとその場面から再生）' : '');
    const mark = s => q ? esc(s).split(esc(q)).join('<mark>' + esc(q) + '</mark>') : esc(s);
    l.innerHTML = hit.slice(0, 1500).map(x => '<div class="pm-tl">' + (x.t != null ? '<button type="button" data-pm-seek="' + x.t + '">' + clock(x.t) + '</button>' : '') + '<span>' + mark(x.s) + '</span></div>').join('');
  }

  // 学びメモ（面談分析の 1・4・5 章）を読みやすく。見出し・箇条書き・太字だけ
  function md(t) {
    return String(t || '').split(/\n/).map(l => {
      let x = esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (/^#{2,4}\s/.test(l)) return '<h4>' + x.replace(/^#+\s*/, '') + '</h4>';
      if (/^\s*[-*・]\s/.test(l)) return '<div class="li">' + x.replace(/^\s*[-*・]\s*/, '') + '</div>';
      if (/^\s*\|/.test(l)) return '<div class="li">' + x.replace(/^\s*\||\|\s*$/g, '').split('|').map(s => s.trim()).filter(s => s && !/^-+$/.test(s)).join('・') + '</div>';
      return x.trim() ? '<p>' + x + '</p>' : '';
    }).join('');
  }

  document.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-pm-open]')) { open(); return; }
    if (t.closest('[data-close]') || t.id === 'scrim') { const v = $('#pmVideo'); if (v) v.pause(); }   // 閉じたら止める
    const sh = t.closest('#sheet'); if (!sh || sh.dataset.kind !== 'pm') return;
    const f = t.closest('[data-pm-f]');
    if (f) { S.f[f.dataset.pmF] = f.dataset.v; S.show = 60; drawList(true); return; }
    if (t.closest('[data-pm-more]')) { S.show += 60; drawList(true); return; }
    if (t.closest('[data-pm-back]')) { const v = $('#pmVideo'); if (v) v.pause(); drawList(); return; }
    if (t.closest('[data-pm-trans]')) { openTrans(); return; }
    const sk = t.closest('[data-pm-seek]');
    if (sk) { const v = $('#pmVideo'); if (v) { v.currentTime = Number(sk.dataset.pmSeek); v.play().catch(() => {}); v.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    const c = t.closest('[data-pm-id]'); if (c) detail(c.dataset.pmId);
  });
  let qt;
  let tt;
  document.addEventListener('input', e => {
    if (e.target.id === 'pmTq') { clearTimeout(tt); tt = setTimeout(() => drawTrans(e.target.value), 200); }
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'pmQ') return;
    clearTimeout(qt);
    qt = setTimeout(() => {
      S.f.q = e.target.value; S.show = 60;
      const pos = e.target.selectionStart; drawList(true);
      const q = $('#pmQ'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
    }, 250);
  });

  // 見本（?demo=1）。名前はすべて架空
  const DEMO_LIST = [
    { id: 'd1', date: '2026-12-02', member: 'KAZUKI', cat: '広告経由', result: '成約', plan: 'キャリア', name: '見本 はなこ', video: true, video_mb: 410, trans: true, has_memo: true },
    { id: 'd2', date: '2026-11-28', member: 'SHUHEY', cat: '広告経由', result: '失注', plan: '英語', name: '見本 たろう', video: true, video_mb: 820, trans: false, has_memo: false },
    { id: 'd3', date: '2026-11-20', member: 'HIROE', cat: '旅キャリ', result: '成約', plan: '貿易', name: '見本 さくら', video: true, video_mb: 350, trans: true, has_memo: true },
    { id: 'd4', date: '2026-11-11', member: 'YUSUKE', cat: '広告経由', result: 'クーオフ', plan: 'キャリア', name: '見本 じろう', video: true, video_mb: 290, trans: true, has_memo: false }
  ];
  const DEMO_MEMO = '## 1. 結論\n- **成約**。決め手は「1年後の働き方」が具体的に描けたこと\n## 4. 結果の見立てと根拠\n- 費用の不安は、分割の例を先に見せて解消\n## 5. 担当者の進め方\n- 良かった点：最初の10分を聞く時間にあてた\n- 次に良くなる点：家族への説明の材料を最後に渡す';
  const DEMO_VTT = 'data:text/plain;charset=utf-8,' + encodeURIComponent('WEBVTT\n\n1\n00:00:05.000 --> 00:00:09.000\n担当: 今日はよろしくお願いします\n\n2\n00:01:12.000 --> 00:01:18.000\nお客様: 費用とローンのことが一番不安です\n\n3\n00:12:40.000 --> 00:12:47.000\n担当: 家族に相談するときの材料もお渡ししますね\n');
  function demo(b) {
    if (b && b.id) { const m = DEMO_LIST.find(x => x.id === b.id); return Promise.resolve(m ? { ok: true, meeting: Object.assign({}, m, { memo: m.has_memo ? DEMO_MEMO : '', video_url: '', trans_url: m.trans ? DEMO_VTT : '' }) } : { ok: false, error: 'state' }); }
    return Promise.resolve({ ok: true, updated: '2026-12-07 03:30', meetings: DEMO_LIST });
  }

  window.PM = { entry, open };
})();
