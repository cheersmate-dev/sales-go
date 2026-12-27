// 過去の商談（2026-12-07 SHUHEY「Sales GO! の中で過去の商談動画を見られるように」）
// 結果が決まった面談（成約／失注／キャンセル等）の一覧と学びメモを、営業メンバー全員が見られる。下のタブ「動画」（一覧・カレンダー・成約者・担当者の4つの見方）。
// 受け口の past_meetings（id なし＝一覧・id あり＝学びメモ・動画と文字起こしの4時間リンク付きの1件）を読むだけ。
// 動画は Dropbox の4時間リンクを <video> でそのまま再生（Sales GO! を通らない）。ダウンロードのボタンは出さない。
// index.html の api・openSheet・esc・toast・errMsg・D・DEMO を使う。公開リポジトリなので、お客様の名前・データ・秘密の値はここに書かない（見本は架空）。
(function () {
  'use strict';
  // 2026-12-07 SHUHEY「動画っていうタブを作って…カレンダーからも、一覧からも、成約者からも、担当者からでも見れる」→ 下のタブ「動画」に4つの見方
  const S = { list: null, updated: '', err: '', loading: false, view: 'list', f: { res: '', cat: '', who: '', q: '', attr: '', worry: '' }, like: null, show: 60, cur: null, ym: '', day: '' };
  const VIEWS = [['list', '一覧'], ['cal', 'カレンダー'], ['won', '成約者'], ['who', '担当者'], ['mtg', '📅 定例会議'], ['fb', '🙋 フィードバック']];   // フィードバック（Sales GO!-046・rec-fb.js）
  // 定例会議（Sales GO!-056・2026-12-16 SAKI「毎週のミーティングの録画を面談みたいに分けて、何分でこういうことを話してるかが見られると探しやすい」）
  // 受付役が cat=定例会議 の行で一覧に入れる。面談の見方（一覧・カレンダー・成約者・担当者）には混ぜない（成約率に数えない）
  const MTG = '定例会議';
  const isMtg = m => m && m.cat === MTG;
  const RES = [['', '結果：すべて'], ['成約', '成約'], ['失注', '失注'], ['一次', '二次に進まず'], ['途中', '二次待ち・検討中'], ['他', 'キャンセル・その他'], ['未', '未確定']];
  // 結果が決まっていない面談（顧客マスターが空・保留・未実施・マスターに無い）も出す（2026-12-07 社長指示）
  // 旅キャリは一次面談DB から「どこまで進んだか」が入る（2026-12-07：二次に進まず・二次面談 予定・二次 キャンセル など）
  const MID = new Set(['二次面談 予定', '二次面談 決定', '二次面談 延期', '二次後 検討中', '保留']);
  const OTHER = new Set(['キャンセル', 'クーオフ', '対象外', '中途解約', '一部中途解約', '強制退会', 'お断り', '一次 不参加', '二次 キャンセル', '二次 不参加']);
  const grp = r => r === '成約' ? '成約' : r === '失注' ? '失注' : r === '二次に進まず' ? '一次' : MID.has(r) ? '途中' : OTHER.has(r) ? '他' : '未';
  const isPend = r => grp(r) === '未' || grp(r) === '途中';
  const CAT = [['', '経路：すべて'], ['広告経由', '広告経由'], ['旅キャリ', '旅キャリ']];
  const me = () => { try { return String((D && D.user && (D.user.member || D.user.name)) || '').toUpperCase(); } catch (e) { return ''; } };
  const top = t => '<div class="sh-top"><h3>' + t + '</h3><button class="x" type="button" data-close>閉じる</button></div>';
  const ymd = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[1] + '/' + Number(m[2]) + '/' + Number(m[3]) : esc(s); };
  const resCls = r => ({ 成約: 'ok', 失注: 'ng', 一次: 'ng', 途中: 'mid', 他: 'etc' })[grp(r)] || 'pend';
  // 旅キャリの面談の流れ（一次面談 → 二次面談 → 結果）のどこで止まったか
  const FLOW = {
    '一次 不参加': [['x', '一次面談', '不参加']],
    '二次に進まず': [['ok', '一次面談', '実施'], ['x', '二次面談', '進まず']],
    '二次面談 決定': [['ok', '一次面談', '実施'], ['wait', '二次面談', '決定']],
    '二次面談 予定': [['ok', '一次面談', '実施'], ['wait', '二次面談', '予定']],
    '二次面談 延期': [['ok', '一次面談', '実施'], ['wait', '二次面談', '延期']],
    '二次 キャンセル': [['ok', '一次面談', '実施'], ['x', '二次面談', 'キャンセル']],
    '二次 不参加': [['ok', '一次面談', '実施'], ['x', '二次面談', '不参加']],
    '二次後 検討中': [['ok', '一次面談', '実施'], ['ok', '二次面談', '実施'], ['wait', '結果', '検討中']],
    '保留': [['ok', '一次面談', '実施'], ['ok', '二次面談', '実施'], ['wait', '結果', '保留']],
    '成約': [['ok', '一次面談', '実施'], ['ok', '二次面談', '実施'], ['ok', '結果', '成約']],
    '失注': [['ok', '一次面談', '実施'], ['ok', '二次面談', '実施'], ['x', '結果', '失注']]
  };
  const flow = m => {
    if (m.cat !== '旅キャリ') return '';
    const st = FLOW[m.result];
    if (!st) return '<div class="pm-flow"><span class="wait">一次面談の結果がまだ記録されていません</span></div>';
    return '<div class="pm-flow">' + st.map(x => '<span class="' + x[0] + '">' + esc(x[1]) + '<b>' + (x[0] === 'ok' ? '✓ ' : x[0] === 'x' ? '✕ ' : '… ') + esc(x[2]) + '</b></span>').join('<i>→</i>') + '</div>';
  };
  const box = () => document.getElementById('v-video');
  // お客様の属性・悩みの札（2026-12-24 要望 GB-20261224-0089/0090）。受け口が一覧の1件ずつに tags を付ける。付いていなければ何も出さない
  const TAGK = [['work', '働き方'], ['field', '業種'], ['age', '年代'], ['eng', '英語力']];
  const tv = (m, k) => { const v = m.tags && m.tags[k]; return Array.isArray(v) ? v : v ? [v] : []; };
  const allTags = m => TAGK.reduce((a, k) => a.concat(tv(m, k[0])), []).concat(tv(m, 'worry'));
  const tagLine = (m, hit) => { const xs = allTags(m); return xs.length ? '<span class="pm-tags">' + xs.map(x => '<em' + (hit && hit.includes(x) ? ' class="on">✓ ' : '>') + esc(x) + '</em>').join('') + '</span>' : ''; };
  const AGES = ['10代', '20代', '30代', '40代', '50代', '60代以上'], ENGS = ['英語 初級', '英語 中級', '英語 上級'];
  // プルダウンの中身：いまの一覧にある札だけ、件数つき（年代・英語力は順番どおり、ほかは多い順）
  function tagOpts(rows, k) {
    const n = {}; rows.forEach(m => tv(m, k).forEach(x => { n[x] = (n[x] || 0) + 1; }));
    const ord = k === 'age' ? AGES : k === 'eng' ? ENGS : null;
    return Object.keys(n).sort((a, b) => ord ? ord.indexOf(a) - ord.indexOf(b) : n[b] - n[a]).map(x => [x, x + '（' + n[x] + '）']);
  }

  function entry() { return ''; }   // 資料タブの入口は「動画」タブに移した（呼ばれても何も出さない）

  async function get(body) {
    if (DEMO) return demo(body);
    return api('past_meetings', body || {});
  }

  async function load() {
    if (S.loading) return; S.loading = true; S.err = '';
    const j = await get({});
    S.loading = false;
    if (!j.ok) S.err = j.error === 'action' ? 'この機能は準備中です。まもなく見られるようになります。' : errMsg(j);
    else { S.list = j.meetings || []; S.updated = j.updated || ''; }
    draw();
  }

  // 下のタブ「動画」を描く（render() から毎回呼ばれる。動画タブを開いているときだけ描く）
  function render() {
    if (typeof TAB === 'undefined' || TAB !== 'video' || !box()) return;
    if (window.RecFb && !S.rf) { S.rf = 1; RecFb.load(() => { if (TAB === 'video' && S.list) draw(); }); }   // 提出したて・フィードバック（Sales GO!-046）
    if (!S.list && !S.err) { box().innerHTML = (window.RecFb ? RecFb.entry() : '') + '<div class="sec-h"><h2>🎬 過去の商談</h2></div><div class="note">読み込んでいます…</div>'; load(); return; }
    if (document.activeElement && /^pmQ$/.test(document.activeElement.id)) return;   // 打っている途中に読み直しが来ても描き直さない
    draw();
  }
  function open() { if (typeof showTab === 'function') showTab('video'); }

  function pass(m, skip) {   // skip＝見ない条件（1つか配列）
    const f = S.f, no = k => Array.isArray(skip) ? skip.includes(k) : skip === k;
    if (isMtg(m)) return false;   // 定例会議は「📅 定例会議」の見方だけに出す
    if (!no('res') && f.res && grp(m.result) !== f.res) return false;
    if (f.cat && m.cat !== f.cat) return false;
    if (!no('who') && (f.who === '@others' ? m.member === me() : (f.who && m.member !== f.who))) return false;
    if (f.q) { const q = f.q.replace(/\s/g, ''); if ((m.name + m.plan + m.member + allTags(m).join('/')).replace(/\s/g, '').indexOf(q) < 0) return false; }
    if (f.attr && !no('attr')) { const i = f.attr.indexOf(':'); if (!tv(m, f.attr.slice(0, i)).includes(f.attr.slice(i + 1))) return false; }
    if (f.worry && !no('worry') && !tv(m, 'worry').includes(f.worry)) return false;
    return true;
  }

  const card = (m, hit) => '<button type="button" class="pm-card" data-pm-id="' + esc(m.id) + '">' +
    '<span class="pm-l"><b>' + esc(m.name) + '</b><small>' + ymd(m.date) + '・' + esc(m.member) + '・' + esc(m.cat) + (m.plan ? '・' + esc(m.plan) : '') + '</small>' + tagLine(m, hit) + '</span>' +
    '<span class="pm-r"><span class="pm-res ' + resCls(m.result) + '">' + esc(m.result) + '</span><span class="pm-ic">' +
    (m.video ? '<span title="動画">🎬</span>' : '') + (m.has_memo ? '<span title="学びメモ">📝</span>' : '') + (m.trans ? '<span title="文字起こし">💬</span>' : '') + (m.has_chapters ? '<span title="目次">📍</span>' : '') + '</span></span></button>';
  const more = n => n > S.show ? '<button type="button" class="go second" data-pm-more style="margin-top:8px">もっと見る（あと' + (n - S.show) + '件）</button>' : '';
  const empty = all => '<div class="empty">' + (all ? '条件に合う面談がありません。' : 'まだありません。結果が決まった面談が、毎晩ここに増えていきます。') + '</div>';

  function draw() {
    const el = box(); if (!el) return;
    let h = (window.RecFb ? RecFb.entry() : '') + '<div class="sec-h"><h2>🎬 過去の商談</h2><span class="hint">押すと動画と学びメモ</span></div>';
    if (S.err) { el.innerHTML = h + '<div class="box y">' + esc(S.err) + '</div>'; return; }
    const all = (S.list || []).filter(m => !isMtg(m)), mtgs = (S.list || []).filter(isMtg);
    const members = [...new Set(all.map(m => m.member))].sort();
    // 2026-12-07 SHUHEY「プルダウンの方が見やすい。全部出ちゃってて…すごくシンプルに」→ 見方・結果・経路・担当はプルダウン、検索窓は残す
    const opt = (o, cur) => '<option value="' + esc(o[0]) + '"' + (cur === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    const sel = (k, label, opts, cur) => '<label class="pm-sel"><span>' + label + '</span><select data-pm-sel="' + k + '">' +
      opts.map(o => Array.isArray(o[1]) ? '<optgroup label="' + esc(o[0]) + '">' + o[1].map(x => opt(x, cur)).join('') + '</optgroup>' : opt(o, cur)).join('') + '</select></label>';
    const tagged = all.some(m => m.tags);
    if (!tagged) S.f.attr = S.f.worry = '';
    const base = S.view === 'won' ? ['res'] : S.view === 'who' ? ['who'] : [];   // 件数は、ほかの絞り込み（もう一方の札も）をかけたあとの数
    const rowsFor = k => all.filter(m => (S.view !== 'won' || m.result === '成約') && pass(m, base.concat(k)));
    const keep = (os, v) => v && !os.some(o => o[0] === v) ? os.concat([[v, v + '（0）']]) : os;   // 選んでいる札は0件でも残す（消えると「すべて」に見える）
    const ra = rowsFor('attr');
    h += '<div class="pm-search"><input id="pmQ" type="search" placeholder="' + (S.view === 'mtg' ? '会議の題・日付でさがす' : tagged ? '名前・プラン・属性・悩みでさがす' : 'お客様の名前・プランでさがす') + '" value="' + esc(S.f.q) + '" autocomplete="off"></div>';
    const vws = VIEWS.map(v => v[0] === 'fb' && window.RecFb ? [v[0], v[1] + RecFb.fbBadge()] : v).filter(v => v[0] !== 'fb' || window.RecFb);
    if (S.view === 'fb' && window.RecFb) { el.innerHTML = h + '<div class="pm-sels">' + sel('view', '見方', vws, S.view) + '</div>' + RecFb.fbView(); return; }
    if (S.view === 'mtg') { el.innerHTML = h + '<div class="pm-sels">' + sel('view', '見方', vws, S.view) + '</div>' + drawMtg(mtgs); return; }
    h += '<div class="pm-sels">' + sel('view', '見方', vws, S.view) +
      (S.view !== 'won' ? sel('res', '結果', [['', 'すべて']].concat(RES.slice(1)), S.f.res) : '') +
      sel('cat', '経路', [['', 'すべて']].concat(CAT.slice(1)), S.f.cat) +
      (S.view !== 'who' ? sel('who', '担当', [['', '全員'], ['@others', '自分以外']].concat(members.map(m => [m, m])), S.f.who) : '') +
      (tagged ? sel('attr', '属性', [['', 'すべて']].concat(TAGK.map(k => [k[1], keep(tagOpts(ra, k[0]), S.f.attr.indexOf(k[0] + ':') === 0 ? S.f.attr.slice(k[0].length + 1) : '').map(o => [k[0] + ':' + o[0], o[1]])]).filter(g => g[1].length)), S.f.attr) +
        sel('worry', '悩み', [['', 'すべて']].concat(keep(tagOpts(rowsFor('worry'), 'worry'), S.f.worry)), S.f.worry) : '') + '</div>' +
      (S.f.attr || S.f.worry ? '<div class="note pm-tnote">ヒアリングの記録がある方だけが出ます。記録のない面談は、この絞り込みには出ません。</div>' : '');
    if (S.view === 'list' && window.RecFb && !S.f.attr && !S.f.worry) h += RecFb.freshHtml();   // 出したばかりの録画（夜の取り込みの前）
    if (S.view === 'cal') h += drawCal(all);
    else if (S.view === 'won') h += drawWon(all);
    else if (S.view === 'who') h += drawWho(all);
    else { const rows = all.filter(m => pass(m)); h += '<div class="pm-count">' + rows.length + '件' + (rows.length !== all.length ? '（全' + all.length + '件）' : '') + '</div>' + (rows.length ? '<div class="pm-two">' + rows.slice(0, S.show).map(m => card(m)).join('') + '</div>' + more(rows.length) : empty(all.length)); }
    h += '<div class="note">' + (tagged ? '属性・悩みは、ヒアリングの言葉から自動で付けた目安です。' : '') + '録画のある面談がすべて出ます（旅キャリは一次・二次のどこまで進んだか、記録がまだの面談は「未確定」・毎晩更新' + (S.updated ? '・' + esc(S.updated) : '') + '）。お客様の顔と声が映る大切な記録です。社外の人に見せたり、画面を撮って送ったりしないでください。</div>';
    el.innerHTML = h;
  }

  // 定例会議：新しい順。押すと動画と目次（何分で何を話したか）
  const mcard = m => '<button type="button" class="pm-card" data-pm-id="' + esc(m.id) + '">' +
    '<span class="pm-l"><b>' + esc(m.name) + '</b><small>' + ymd(m.date) + '・定例会議</small></span>' +
    '<span class="pm-r"><span class="pm-ic">' + (m.video ? '<span title="動画">🎬</span>' : '') + (m.trans ? '<span title="文字起こし">💬</span>' : '') +
    (m.has_chapters ? '<span title="目次">📍</span>' : '<small class="pm-wait">' + (m.trans ? '目次は準備中' : '文字起こしが無いので目次なし') + '</small>') + '</span></span></button>';
  function drawMtg(rows) {
    const q = S.f.q.replace(/\s/g, '');
    const xs = rows.filter(m => !q || (m.name + m.date).replace(/\s/g, '').indexOf(q) >= 0).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    let h = '<div class="pm-count">' + xs.length + '回' + (xs.length !== rows.length ? '（全' + rows.length + '回）' : '') + '</div>';
    h += xs.length ? xs.map(mcard).join('') : '<div class="empty">' + (rows.length ? '条件に合う会議がありません。' : 'まだありません。定例会議の録画が置かれると、翌日ごろここに出ます。') + '</div>';
    return h + '<div class="note">毎週の定例会議の録画です。目次（何分で何を話したか）は文字起こしから AI が作ります（録画が置かれてから、たいてい1〜2日）。社内の会議の記録なので、チームの外に見せないでください。</div>';
  }

  // カレンダー：月ごとのマス。日を押すと、その日の面談が下に出る
  function drawCal(all) {
    const rows = all.filter(m => pass(m));
    if (!S.ym) { const d = rows.map(m => String(m.date).slice(0, 7)).sort().pop(); S.ym = d || new Date().toISOString().slice(0, 7); }
    const [y, mo] = S.ym.split('-').map(Number);
    const byDay = {};
    rows.forEach(m => { if (String(m.date).slice(0, 7) === S.ym) (byDay[Number(String(m.date).slice(8, 10))] = byDay[Number(String(m.date).slice(8, 10))] || []).push(m); });
    const first = new Date(y, mo - 1, 1).getDay(), days = new Date(y, mo, 0).getDate();
    const n = Object.values(byDay).reduce((a, x) => a + x.length, 0);
    let h = '<div class="pm-cal-nav"><button type="button" data-pm-ym="-1" aria-label="前の月">‹</button><b>' + y + '年' + mo + '月</b><span>' + n + '件</span><button type="button" data-pm-ym="1" aria-label="次の月">›</button></div>';
    h += '<div class="pm-cal">' + ['日', '月', '火', '水', '木', '金', '土'].map(w => '<span class="w">' + w + '</span>').join('');
    for (let i = 0; i < first; i++) h += '<span></span>';
    for (let d = 1; d <= days; d++) {
      const xs = byDay[d] || [], key = S.ym + '-' + String(d).padStart(2, '0');
      h += xs.length ? '<button type="button" class="d has' + (S.day === key ? ' on' : '') + '" data-pm-day="' + key + '"><i>' + d + '</i><span class="dots">' +
        xs.slice(0, 3).map(m => '<em class="' + resCls(m.result) + '"></em>').join('') + '</span>' + (xs.length > 1 ? '<small>' + xs.length + '</small>' : '') + '</button>'
        : '<span class="d"><i>' + d + '</i></span>';
    }
    h += '</div><div class="pm-legend"><span><em class="ok"></em>成約</span><span><em class="ng"></em>失注</span><span><em class="mid"></em>二次待ち・検討中</span><span><em class="etc"></em>キャンセル・その他</span><span><em class="pend"></em>未確定</span></div>';
    if (S.day && S.day.slice(0, 7) === S.ym) {
      const xs = rows.filter(m => String(m.date).slice(0, 10) === S.day);
      h += '<div class="sec-h"><h2>' + ymd(S.day) + '</h2><span class="hint">' + xs.length + '件</span></div>' + (xs.length ? xs.map(m => card(m)).join('') : empty(1));
    } else h += '<div class="note" style="margin-top:6px">色のついた日を押すと、その日の面談が出ます。</div>';
    return h;
  }

  // 成約者：成約したお客様だけを、プランごとに
  function drawWon(all) {
    const rows = all.filter(m => m.result === '成約' && pass(m, 'res'));
    if (!rows.length) return empty(all.length);
    const g = {};
    rows.forEach(m => (g[m.plan || 'プラン未記入'] = g[m.plan || 'プラン未記入'] || []).push(m));
    const keys = Object.keys(g).sort((a, b) => g[b].length - g[a].length);
    return '<div class="pm-count">成約 ' + rows.length + '人</div>' + keys.map(k =>
      '<details class="pm-grp" open><summary><b>' + esc(k) + '</b><span>' + g[k].length + '人</span></summary>' + g[k].map(m => card(m)).join('') + '</details>').join('');
  }

  // 担当者：1人ずつ件数と成約の数。押すとその人の一覧へ
  function drawWho(all) {
    const rows = all.filter(m => pass(m, 'who'));
    const g = {};
    rows.forEach(m => { const x = g[m.member] = g[m.member] || { n: 0, ok: 0, ng: 0, pd: 0 }; x.n++; if (m.result === '成約') x.ok++; else if (m.result === '失注') x.ng++; else if (isPend(m.result)) x.pd++; });   // 二次に進まず・キャンセルは成約率に数えない
    const keys = Object.keys(g).sort((a, b) => g[b].n - g[a].n);
    if (!keys.length) return empty(all.length);
    return '<div class="pm-who">' + keys.map(k => { const x = g[k], r = x.ok + x.ng ? Math.round(x.ok * 100 / (x.ok + x.ng)) : 0;
      return '<button type="button" class="pm-wcard" data-pm-who="' + esc(k) + '"><b>' + esc(k) + (k === me() ? '<small>（自分）</small>' : '') + '</b>' +
        '<span class="n">' + x.n + '<small>件</small></span><span class="s">成約 ' + x.ok + '・失注 ' + x.ng + (x.ok + x.ng ? '・成約率 ' + r + '%' : '') + '</span>' +
        '<span class="bar"><i style="width:' + r + '%"></i></span></button>'; }).join('') + '</div>';
  }

  // 面談の準備 →「似ている成約の方の動画」（2026-12-24 要望 GB-20261224-0089）。受け口がヒアリングシートの札とくらべて、近い順に5本まで返す
  async function like(id, name) {
    const head = top('🎬 似ている成約の方') + '<div class="pm-head">' + esc(name || '') + (name ? 'さんの' : '') + 'ヒアリングシートと、属性・悩みが近い順</div>';
    openSheet(head + '<div class="note">さがしています…</div>', 'pm'); S.like = null;
    const seq = S.lseq = (S.lseq || 0) + 1, j = await get({ like: id });
    if (seq !== S.lseq || !$('#sheet').classList.contains('on') || $('#sheet').dataset.kind !== 'pm') return;   // 閉じた・ほかを開いたあとの返事は出さない
    const L = j.like;
    S.like = { head, id, name, html: !j.ok ? '<div class="box y">' + esc(errMsg(j)) + '</div>' : !L ? '<div class="box y">いまは読み込めませんでした。少し時間をおいて、もう一度開いてください。</div>' : !L.ready ? '<div class="box info">動画の属性・悩みを準備しています。まもなく見られるようになります。</div>' :
      (L.tags ? '<div class="pm-mine"><small>この方の属性・悩み</small>' + tagLine(L) + '</div>' : '') +
      ((L.meetings || []).length ? L.meetings.map(m => card(m, m.hit)).join('') + '<div class="note">✓ が付いたところが同じです。押すと動画と学びメモが開きます。ヒアリングの言葉から自動で選んだ目安です。</div>' :
        '<div class="empty">属性・悩みが近い成約の方は、まだ見つかりませんでした。「動画」タブの「属性」「悩み」でもさがせます。</div>') };
    openSheet(head + S.like.html, 'pm');
  }

  async function detail(id, at, back) {
    if (!back) S.like = null;
    const m0 = (S.list || []).find(x => x.id === id) || {};
    openSheet(top('🎬 ' + esc(m0.name || '過去の商談')) + '<div class="note">読み込んでいます…</div>', 'pm');
    const j = await get({ id });
    if (!$('#sheet').classList.contains('on')) return;
    if (!j.ok) { openSheet(top('🎬 過去の商談') + '<div class="box y">' + esc(errMsg(j)) + '</div>', 'pm'); return; }
    const m = S.cur = j.meeting, mt = isMtg(m);
    let h = top((mt ? '📅 ' : '🎬 ') + esc(m.name));
    if (S.like) h += '<button type="button" class="pm-back" data-pm-back>‹ 似ている方の一覧に戻る</button>';
    h += mt ? '<div class="pm-head">' + ymd(m.date) + '・定例会議</div>' :
      '<div class="pm-head"><span class="pm-res ' + resCls(m.result) + '">' + esc(m.result) + '</span>' + ymd(m.date) + '・担当 ' + esc(m.member) + '・' + esc(m.cat) + (m.plan ? '・' + esc(m.plan) : '') + '</div>' + tagLine(m) + flow(m);
    // 目次は配列、解説（2026-12-07）があると {chapters, review} の形で届く
    const cw = m.chapters || [], rv = Array.isArray(cw) ? null : cw.review;
    const chs = (Array.isArray(cw) ? cw : (cw.chapters || [])).filter(c => c && c.t != null).sort((a, b) => a.t - b.t);
    const pts = rv && Array.isArray(rv.points) ? rv.points.filter(p => p && p.t != null).sort((a, b) => a.t - b.t) : [];
    if (m.video_url) h += '<div class="pm-vwrap"><video class="pm-player" id="pmVideo" controls playsinline preload="metadata" controlslist="nodownload" disablepictureinpicture oncontextmenu="return false" src="' + esc(m.video_url) + '"></video>' +
      (chs.length ? '<div class="pm-ov" id="pmOv" hidden></div>' : '') + '</div>' +
      '<div class="note">動画は ' + (m.video_mb ? '約' + (m.video_mb >= 1000 ? (m.video_mb / 1000).toFixed(1) + 'GB' : m.video_mb + 'MB') : '') + '。Wi-Fi で見るのがおすすめです。</div>';
    else h += '<div class="pm-video">' + (m.video ? 'いまは動画を開けません。少し時間をおいて開き直してください' : mt ? 'この会議は録画がありません' : 'この面談は録画がありません') + '</div>';
    if (chs.length) {
      h += '<div class="pm-tline" id="pmTline" aria-label="場面の切れ目">' + '<i class="pm-head-pos" id="pmPos"></i></div>';
      if (rv) h += review(m, rv, pts);
      h += '<div class="sec-h"><h2>📍 目次</h2><span class="hint">押すとその場面から再生</span></div><div class="pm-chs">' + chs.map((c, i) =>
        '<button type="button" class="pm-ch" data-pm-seek="' + c.t + '" data-pm-ci="' + i + '"><span class="tm">' + clock(c.t) + '</span><span class="tx"><b>' + (c.star ? '<em class="st">' + (mt ? '★見返したい' : '★学びどころ') + '</em>' : '') +
        (c.kind ? '<em class="k ' + kcls(c.kind) + '">' + esc(c.kind) + '</em>' : '') + esc(c.title) + '</b>' + (c.note || c.who ? '<small>' + (c.who ? esc(c.who) + 'さんの質問。' : '') + esc(c.note || '') + '</small>' : '') + '</span></button>').join('') + '</div>' +
        '<div class="note">目次は文字起こしから AI が作った見立てです。時刻が少しずれることがあります。</div>';
    }
    else if (mt && m.trans) h += '<div class="note">目次はまだです。録画が置かれてから、たいてい1〜2日でできます。それまでは下の文字起こしを言葉で探せます。</div>';
    if (window.RecFb && !mt) h += RecFb.detailHtml(m);   // 🙋 この場面を聞きたい（Sales GO!-046・面談だけ）
    if (m.trans_url) h += '<div class="sec-h"><h2>💬 文字起こし</h2></div><div id="pmTrans"><button type="button" class="go second" data-pm-trans>文字起こしを開く（話した言葉で探せます）</button></div>';
    if (mt) h += '<div class="note">社内の定例会議の記録です。チームの外に見せたり、画面を撮って送ったりしないでください。開いた記録が残ります。</div>';
    else {
      h += '<div class="sec-h"><h2>📝 学びメモ</h2></div>';
      h += m.memo ? '<div class="pm-memo">' + md(m.memo) + '</div>' :
        '<div class="empty">' + (m.member === 'SHUHEY' ? '社長の面談の学びメモは準備中です。' : 'この面談は学びメモがありません。') + '</div>';
      h += '<div class="note">お客様の顔と声が映る大切な記録です。社外の人に見せたり、画面を撮って送ったりしないでください。開いた記録が残ります。</div>';
    }
    openSheet(h, 'pm');
    S.chs = chs; S.pts = pts; S.ci = -1;
    if (chs.length) wireChapters();
    if (at != null) { const v = $('#pmVideo'); if (v) { const go = () => { v.currentTime = Number(at) || 0; }; if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true }); } }   // フィードバックから開いたときはその場面へ
  }

  // 解説（2026-12-07 SHUHEY「この成約がなぜ良かったのか」「失注した人がなぜ失注したのか、マーケの観点と、セールスの流れからの添削。そのポイントがわかるように」）
  const PT = { good: ['✓', '良かった'], fix: ['✎', '直すなら'], need: ['💡', 'ニーズ'] };
  function review(m, rv, pts) {
    const won = m.result === '成約';
    return '<div class="sec-h"><h2>🧭 解説</h2><span class="hint">押すとその場面から再生</span></div><div class="pm-rv">' +
      '<div class="pm-rv-why ' + (won ? 'ok' : 'ng') + '"><b>' + (won ? 'なぜ成約できたか' : 'なぜ失注したか') + '</b><p>' + esc(rv.why || '') + '</p></div>' +
      (rv.need ? '<div class="pm-rv-need"><b>そもそものニーズ（マーケの観点）</b><p>' + esc(rv.need) + '</p></div>' : '') +
      (pts.length ? '<div class="pm-pts">' + pts.map(p => { const k = PT[p.type] || PT.need;
        return '<button type="button" class="pm-pt ' + esc(p.type) + '" data-pm-seek="' + p.t + '"><span class="tm">' + clock(p.t) + '</span><span class="tx"><b><em>' + k[0] + ' ' + k[1] + '</em>' +
          esc(p.title || '') + '</b><small>' + esc(p.text || '') + '</small></span></button>'; }).join('') + '</div>' : '') +
      '</div><div class="note">解説は、過去の成約・失注の分析を物差しに AI が文字起こしから作った見立てです。最後は録画で確かめてください。</div>';
  }

  // 動画の目次：再生している場面を、動画の上の札・下の帯・目次で光らせる（2026-12-07 SHUHEY「動画の中にタイムスタンプを置いて、分析した内容が表示される」）
  const KIND = { 'つかみ': 'k1', 'ヒアリング': 'k2', '説明': 'k3', '提案': 'k4', '反論': 'k5', 'クロージング': 'k6', '手続き': 'k7',
    '質問': 'k2', '共有': 'k3', '数字': 'k4', '宿題': 'k5', '決定': 'k7', 'ロープレ': 'k1' };   // 定例会議の種類は面談の色を借りる（赤＝危険なので決定には使わない）
  const kcls = k => KIND[k] || 'k0';
  function wireChapters() {
    const v = $('#pmVideo'), chs = S.chs;
    const drawLine = () => {
      const el = $('#pmTline'); if (!el) return;
      const d = (v && isFinite(v.duration) && v.duration > 0) ? v.duration : chs[chs.length - 1].t + 300;
      el.querySelectorAll('.seg').forEach(x => x.remove());
      chs.forEach((c, i) => {
        const end = i + 1 < chs.length ? chs[i + 1].t : d;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'seg ' + kcls(c.kind) + (c.star ? ' star' : ''); b.dataset.pmSeek = c.t; b.dataset.pmCi = i;
        b.style.left = (c.t / d * 100) + '%'; b.style.width = Math.max(0.6, (end - c.t) / d * 100) + '%';
        b.title = clock(c.t) + ' ' + c.title; b.setAttribute('aria-label', clock(c.t) + ' ' + c.title);
        el.insertBefore(b, el.firstChild);
      });
      el.querySelectorAll('.pin').forEach(x => x.remove());
      (S.pts || []).forEach(p => {   // 解説の場面を帯の上に小さな印で出す
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'pin ' + p.type; b.dataset.pmSeek = p.t; b.style.left = (p.t / d * 100) + '%';
        b.title = clock(p.t) + ' ' + (PT[p.type] || PT.need)[1] + '：' + (p.title || ''); b.setAttribute('aria-label', b.title);
        el.appendChild(b);
      });
      S.dur = d;
    };
    drawLine();
    if (!v) return;
    v.addEventListener('loadedmetadata', drawLine);
    v.addEventListener('timeupdate', () => {
      const t = v.currentTime; let i = -1;
      chs.forEach((c, k) => { if (c.t <= t + 0.5) i = k; });
      const pos = $('#pmPos'); if (pos && S.dur) pos.style.left = Math.min(100, t / S.dur * 100) + '%';
      if (i === S.ci) return;
      S.ci = i;
      document.querySelectorAll('[data-pm-ci]').forEach(x => x.classList.toggle('on', Number(x.dataset.pmCi) === i));
      const ov = $('#pmOv');
      if (ov) { if (i < 0) ov.hidden = true; else { const c = chs[i]; ov.hidden = false; ov.innerHTML = '<span class="tm">' + clock(c.t) + '</span><b>' + (c.star ? '★ ' : '') + esc(c.title) + '</b>' + (c.note ? '<small>' + esc(c.note) + '</small>' : ''); } }
    });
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
        if (/^\*\*.+\*\*$/.test(l) || /^#\s/.test(l)) return;   // 社長の文字起こし.md の話した人の行・題名
        const m = l.match(/^[\[（(]?(\d{1,2}:\d{2}(?::\d{2})?)[\]）)]?\s*(.*)$/);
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
    const lk = t.closest('[data-pm-like]'); if (lk) { like(lk.dataset.pmLike, lk.dataset.nm); return; }
    const inTab = t.closest('#v-video'), sh = t.closest('#sheet');
    if (inTab) {
      const vw = t.closest('[data-pm-view]'); if (vw) { S.view = vw.dataset.pmView; S.show = 60; draw(); return; }
      const f = t.closest('[data-pm-f]'); if (f) { S.f[f.dataset.pmF] = f.dataset.v; S.show = 60; draw(); return; }
      if (t.closest('[data-pm-more]')) { S.show += 60; draw(); return; }
      const ym = t.closest('[data-pm-ym]');
      if (ym) { const [y, m] = S.ym.split('-').map(Number), d = new Date(y, m - 1 + Number(ym.dataset.pmYm), 1); S.ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); S.day = ''; draw(); return; }
      const dy = t.closest('[data-pm-day]'); if (dy) { S.day = S.day === dy.dataset.pmDay ? '' : dy.dataset.pmDay; draw(); return; }
      const w = t.closest('[data-pm-who]'); if (w) { S.f.who = w.dataset.pmWho; S.view = 'list'; S.show = 60; draw(); window.scrollTo(0, 0); return; }
      const c = t.closest('[data-pm-id]'); if (c) detail(c.dataset.pmId);
      return;
    }
    if (!sh || sh.dataset.kind !== 'pm') return;
    if (t.closest('[data-pm-back]') && S.like) { openSheet(S.like.head + S.like.html, 'pm'); return; }
    const lc = t.closest('[data-pm-id]'); if (lc) { detail(lc.dataset.pmId, null, true); return; }   // 似ている方の一覧から
    if (t.closest('[data-pm-trans]')) { openTrans(); return; }
    const sk = t.closest('[data-pm-seek]');
    if (sk) { const v = $('#pmVideo'); if (v) { v.currentTime = Number(sk.dataset.pmSeek); v.play().catch(() => {}); if (!sk.closest('#pmTline')) v.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }
  });
  document.addEventListener('change', e => {
    const k = e.target.dataset && e.target.dataset.pmSel; if (!k) return;
    if (k === 'view') S.view = e.target.value; else S.f[k] = e.target.value;
    S.show = 60; draw();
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
      const pos = e.target.selectionStart; draw();
      const q = $('#pmQ'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
    }, 250);
  });

  // 見本（?demo=1）。名前はすべて架空
  const DEMO_LIST = [
    { id: 'd1', date: '2026-12-02', member: 'KAZUKI', cat: '広告経由', result: '成約', plan: 'キャリア', name: '見本 はなこ', video: true, video_mb: 410, trans: true, has_memo: true, has_chapters: true },
    { id: 'd5', date: '2026-12-02', member: 'HIROE', cat: '旅キャリ', result: '失注', plan: '', name: '見本 みのる', video: true, video_mb: 380, trans: true, has_memo: true },
    { id: 'd6', date: '2026-12-04', member: 'SHUHEY', cat: '広告経由', result: '成約', plan: '貿易', name: '見本 ゆうき', video: true, video_mb: 900, trans: true, has_memo: true },
    { id: 'd7', date: '2026-12-05', member: 'YUSUKE', cat: '旅キャリ', result: '成約', plan: 'キャリア', name: '見本 あおい', video: true, video_mb: 300, trans: true, has_memo: true },
    { id: 'd2', date: '2026-11-28', member: 'SHUHEY', cat: '広告経由', result: '失注', plan: '英語', name: '見本 たろう', video: true, video_mb: 820, trans: false, has_memo: false },
    { id: 'd3', date: '2026-11-20', member: 'HIROE', cat: '旅キャリ', result: '成約', plan: '貿易', name: '見本 さくら', video: true, video_mb: 350, trans: true, has_memo: true },
    { id: 'd8', date: '2026-11-14', member: 'KAZUKI', cat: '広告経由', result: '失注', plan: '', name: '見本 けん', video: true, video_mb: 420, trans: true, has_memo: true },
    { id: 'd4', date: '2026-11-11', member: 'YUSUKE', cat: '広告経由', result: 'クーオフ', plan: 'キャリア', name: '見本 じろう', video: true, video_mb: 290, trans: true, has_memo: false },
    { id: 'd9', date: '2026-11-08', member: 'YUSUKE', cat: '旅キャリ', result: '二次に進まず', plan: '', name: '見本 みさき', video: true, video_mb: 310, trans: true, has_memo: true },
    { id: 'd10', date: '2026-11-22', member: 'YUSUKE', cat: '旅キャリ', result: '二次 キャンセル', plan: '', name: '見本 りょう', video: true, video_mb: 280, trans: true, has_memo: false },
    { id: 'd11', date: '2026-12-03', member: 'HIROE', cat: '旅キャリ', result: '二次面談 予定', plan: '', name: '見本 えり', video: true, video_mb: 260, trans: true, has_memo: true },
    { id: 'd12', date: '2026-10-02', member: 'YUSUKE', cat: '旅キャリ', result: '未確定', plan: '', name: '見本 たみ', video: true, video_mb: 240, trans: false, has_memo: false },
    { id: 'm1', date: '2026-12-16', member: 'チーム', cat: '定例会議', result: '', plan: '', name: '営業MTG（質問回答・紹介ページ・録画の目次）', video: true, video_mb: 900, trans: true, has_memo: false, has_chapters: true },
    { id: 'm2', date: '2026-12-02', member: 'チーム', cat: '定例会議', result: '', plan: '', name: '旅キャリセールスチームMTG（11月の数字振り返り・12月の動き方）', video: true, video_mb: 1100, trans: true, has_memo: false, has_chapters: false }
  ];
  const DEMO_MTG_CH = [
    { t: 120, title: '始まり・今日の流れ', note: '参加メンバーの紹介と、今日は質問に答えていく流れを共有', kind: '共有', star: false },
    { t: 610, title: '質問：海外イベントの実例', note: 'メンバーが海外の展示会や現地のアポに一緒に回った例を3つ紹介。見せ方も共有', kind: '質問', who: 'みほん', star: true },
    { t: 1180, title: '根拠をまとめたページ', note: '面談で話したことの根拠（声・やりとり・カリキュラム）を1か所にまとめると決定', kind: '決定', star: true },
    { t: 1650, title: '質問：動画視聴後の提出率', note: '見る理由と期限の伝え方を先に作る返しを共有', kind: '質問', who: 'みほん', star: false },
    { t: 2300, title: '次回までにやること', note: 'ページの項目出しと、録画の目次づくり', kind: '宿題', star: false }
  ];
  const DEMO_VIDEO = () => new URLSearchParams(location.search).get('pmvideo') || '';   // 見本で動画を試すとき ?pmvideo=…（ふだんは空）
  const DEMO_CH = [
    { t: 5, title: 'あいさつ・今日の流れ', note: '担当が面談の進め方を先に伝え、お客様が安心して話し始める', kind: 'つかみ', star: false },
    { t: 72, title: 'ヒアリング：費用の不安', note: 'お客様が費用とローンが一番不安だと打ち明ける。担当は否定せず理由を聞いている', kind: 'ヒアリング', star: true },
    { t: 420, title: '1年後の働き方を描く', note: '今の仕事とやりたいことの差を一緒に言葉にしていく', kind: 'ヒアリング', star: false },
    { t: 760, title: '家族への説明の材料', note: '家族の反対を気にするお客様に、相談に使える材料を渡すと伝える', kind: '反論', star: true },
    { t: 1100, title: 'プランの説明', note: 'キャリアプランの中身と、最初の3か月でやることを説明', kind: '説明', star: false },
    { t: 1500, title: 'クロージング', note: 'お客様から「やってみたい」が出て、申し込みの手順へ進む', kind: 'クロージング', star: true }
  ];
  const DEMO_RV = {
    '成約': { why: '費用の不安を最初に聞き、払い方の目処が立ってから中身に入ったので、「やってみたい」が本人から出た。', need: '今の働き方が窮屈で、海外経験を仕事に活かしたい人。成約した人の型（痛みがあり、払える）にそのまま当たる。',
      points: [{ t: 72, type: 'need', title: '本音は「費用が不安」', text: '最初に一番の不安を言えたので、その後の説明が全部この不安への答えとして聞けている。' },
        { t: 760, type: 'good', title: '家族への説明の材料', text: '反対を否定せず、相談に使える材料を渡すと約束。押し売りにならず安心につながった。' },
        { t: 1500, type: 'good', title: '本人から「やりたい」', text: '価格の前に「やってみたい」が本人の言葉で出ている。この順番をまねしたい。' }] },
    '失注': { why: '旅行は好きだが今の暮らしに不満が少なく、「今これを選ぶ理由」が最後まで出なかった。', need: 'すでに自由に働けていて、海外へ行く手段もほかにある。失注した人の型 A（払えるが今は要らない）。',
      points: [{ t: 72, type: 'need', title: '満足度が高い', text: '今の暮らしに8割満足と答えている。ここで「このままでいいのか」を深掘りするとよかった。' },
        { t: 420, type: 'fix', title: '比較の材料がない', text: '「自分でもできそう」に、自分でやった場合との比較を価格の前に1枚見せたい。' },
        { t: 1100, type: 'fix', title: '当日限定で押さない', text: '「考えたい」に特典で押すより、「今日決める／見送る」を短く聞いて終えるのがよい。' }] }
  };
  const DEMO_MEMO = '## 1. 結論\n- **成約**。決め手は「1年後の働き方」が具体的に描けたこと\n## 4. 結果の見立てと根拠\n- 費用の不安は、分割の例を先に見せて解消\n## 5. 担当者の進め方\n- 良かった点：最初の10分を聞く時間にあてた\n- 次に良くなる点：家族への説明の材料を最後に渡す';
  const DEMO_VTT = 'data:text/plain;charset=utf-8,' + encodeURIComponent('WEBVTT\n\n1\n00:00:05.000 --> 00:00:09.000\n担当: 今日はよろしくお願いします\n\n2\n00:01:12.000 --> 00:01:18.000\nお客様: 費用とローンのことが一番不安です\n\n3\n00:12:40.000 --> 00:12:47.000\n担当: 家族に相談するときの材料もお渡ししますね\n');
  const T = (work, field, age, eng, worry) => ({ work, field, age, eng: '英語 ' + eng, worry });
  const DEMO_TAGS = {
    d1: T('契約・派遣', ['IT・Web', '事務・経理'], '30代', '初級', ['将来の不安', '始め方が分からない']), d6: T('会社経営', ['飲食'], '40代', '中級', ['時間が足りない', '場所に縛られる']),
    d7: T('契約・派遣', ['観光・宿泊'], '20代', '中級', ['将来の不安', 'お金・収入']), d3: T('会社員', ['製造・物流', '営業・販売'], '40代', '中級', ['時間が足りない', '家族・子育て']),
    d5: T('公務員', [], '30代', '初級', ['やりがい・心の余裕がない']), d2: T('会社員', ['医療・福祉'], '50代', '初級', ['英語力に自信がない'])
  };
  DEMO_LIST.forEach(m => { if (DEMO_TAGS[m.id]) m.tags = DEMO_TAGS[m.id]; });
  const DEMO_LIKE = { demo03: [DEMO_TAGS.d1, [['d1', ['契約・派遣', 'IT・Web', '事務・経理', '30代', '英語 初級', '将来の不安', '始め方が分からない']], ['d7', ['契約・派遣', '将来の不安']]]],
    demo10: [DEMO_TAGS.d3, [['d3', ['会社員', '製造・物流', '営業・販売', '40代', '英語 中級', '時間が足りない', '家族・子育て']], ['d6', ['40代', '英語 中級', '時間が足りない']]]] };
  function demo(b) {
    if (b && b.like) { const x = DEMO_LIKE[b.like] || [null, []]; return Promise.resolve({ ok: true, like: { ready: true, tags: x[0], meetings: x[1].map(y => Object.assign({}, DEMO_LIST.find(m => m.id === y[0]), { hit: y[1] })) } }); }
    if (b && b.id) { const m = DEMO_LIST.find(x => x.id === b.id); return Promise.resolve(m ? { ok: true, meeting: Object.assign({}, m, { memo: m.has_memo ? DEMO_MEMO : '', video_url: DEMO_VIDEO(), trans_url: m.trans ? DEMO_VTT : '', chapters: isMtg(m) ? (m.has_chapters ? DEMO_MTG_CH : []) : m.trans ? (m.result === '成約' || m.result === '失注' ? { chapters: DEMO_CH, review: DEMO_RV[m.result] } : DEMO_CH) : [] }) } : { ok: false, error: 'state' }); }
    return Promise.resolve({ ok: true, updated: '2026-12-07 03:30', meetings: DEMO_LIST });
  }

  window.PM = { entry, open, render, detail, like, tagged: () => !S.list || S.list.some(m => m.tags) };   // tagged＝札が届いていないと分かったら、面談の準備のボタンも出さない
})();
