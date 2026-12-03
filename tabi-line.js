// 旅キャリの LINE（Sales GO!-026・2026-12-03）— LINE タブの上の「広告｜旅キャリ」の切り替えと、旅キャリ公式LINEの受信一覧・トーク（読むだけ）
// 受け口の tabi_line_inbox を使う。受け口の SGO_FEATURES の tabi_line が "read" のときだけ切り替えを出す（off なら LINE タブは今までと同じ）。
// 見せる人は受け口が決める（予約あり＝面談担当＋SHUHEY・YUSUKE／予約なし＝面談担当4人）。ここには送るボタンを置かない（段2まで）。
// 公開リポジトリなので、データも秘密の値もここに書かない。index.html の esc・api・hm などを使う。
(function () {
  'use strict';
  const TL = { src: 'ad', D: null, err: '', loading: false, sel: '', showing: false, listY: 0 };
  const STAGES = ['友だち', '一次予約', '一次面談', '二次面談', '成約'];
  const KEY = 'sgo_tl_src';
  try { if (sessionStorage.getItem(KEY) === 'tabi') TL.src = 'tabi'; } catch (e) {}
  const STAFF = { YUSUKE: 1, HIROE: 1, YURIE: 1, SAKI: 1 };   // 旅キャリの面談担当4人。ほかの担当（KAZUKI など）には切り替えも出さない（管理者は出す）
  const on = () => !!(D && D.features && D.features.tabi_line === 'read' && (DEMO || isAdmin() || STAFF[String((D.user && D.user.member) || '').toUpperCase()]));
  const active = () => on() && TL.src === 'tabi';
  const th = fid => ((TL.D && TL.D.threads) || []).find(t => t.fid === fid);
  const when = s => { const d = parse(s); return d ? (String(s).slice(0, 10) === (D && D.today) ? hm(s) : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(s)) : ''; };
  const nm = t => t.line_name ? t.line_name + ' さん' : 'LINEの友だち';
  const unread = () => ((TL.D && TL.D.threads) || []).filter(t => +t.unread > 0).length;

  async function load() {
    if (!on()) { TL.D = null; return; }
    if (TL.loading) return; TL.loading = true;
    const j = await api('tabi_line_inbox', isAdmin() && FM ? { who: FM } : {});
    TL.loading = false;
    if (!j || !j.ok) { TL.err = errMsg(j || {}); } else { TL.err = ''; TL.D = j; }
    if (TAB === 'line' && window.LG) LG.view();
  }

  function switcher() {
    if (!on()) return '';
    const n = unread();
    return '<div class="tl-sw" role="tablist" aria-label="どの公式LINEを見るか">' +
      [['ad', '広告'], ['tabi', '旅キャリ']].map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (TL.src === k) + '" data-tl-sw="' + k + '" class="' + (TL.src === k ? 'on' : '') + '">' + l +
        (k === 'tabi' && n ? '<span class="n">' + n + '</span>' : '') + '</button>').join('') + '</div>';
  }

  function view() {
    if (!TL.D) return TL.err ? '<div class="empty">' + esc(TL.err) + '</div>' : '<div class="gm-sk" aria-busy="true" aria-label="読み込み中"><i></i><i></i><i></i><i></i></div>';
    const all = TL.D.threads || [];
    if (!TL.sel && all[0] && window.innerWidth >= 1000) TL.sel = all[0].fid;
    const t = th(TL.sel);
    const items = all.length ? all.map(x => '<div class="lg-thw"><button type="button" class="lg-th' + (x.fid === TL.sel ? ' sel' : '') + '" data-tl-open="' + esc(x.fid) + '">' +
      '<span class="r1"><span class="nm">' + esc(nm(x)) + '</span><span class="tm">' + esc(when(x.last_at)) + '</span></span>' +
      '<span class="last">' + esc(lastText(x)) + '</span><span class="chips2">' + (x.booked ? '' : '<span class="lg-chip nobook">予約なし</span>') +
      '<span class="lg-chip ' + stCls(x.stage) + '">' + esc(x.stage || '友だち') + '</span>' + (+x.unread > 0 ? '<span class="lg-chip f-human">未読 ' + esc(x.unread) + '</span>' : '') +
      (x.member ? '<span class="lg-chip">担当 ' + esc(x.member) + '</span>' : '') + '</span></button></div>').join('')
      : '<div class="empty">いま見られる旅キャリの連絡はありません</div>';
    return '<div class="box info lg-readonly">旅キャリ公式LINEを<b>見るだけ</b>の段です。返信は UTAGE（旅キャリ側）のトークから。</div>' +
      '<div class="lg-talk' + (TL.showing ? ' showing' : '') + '"><section class="lg-list" aria-label="旅キャリの受信一覧">' + items + '</section>' +
      '<section class="lg-conv" aria-label="トーク">' + (t ? conv(t) : '<div class="empty">一覧から1人えらんでください</div>') + '</section>' +
      '<aside class="lg-side" aria-label="この方のいま">' + (t ? facts(t) : '') + '</aside></div>' +
      (TL.showing ? '<button type="button" class="lg-backfab" data-tl-back="1"><span aria-hidden="true">‹</span> 一覧にもどる</button>' : '') +
      '<div class="note lg-upd">旅キャリの一覧の更新 ' + esc(TL.D.updated_at ? mdt(TL.D.updated_at) : '未取得') + '（Mac mini が1〜2分おきに書き直します）</div>';
  }
  function stCls(s) { return s === '成約' ? 'f-done' : s === '友だち' || !s ? 'f-none' : 'lg-st-m'; }
  function lastText(x) { const ms = (TL.D.talks || {})[x.fid] || []; const m = ms[ms.length - 1]; return m ? (m.dir === 'out' ? 'こちら：' : '') + m.text : ''; }

  function steps(t) {
    const s = Math.max(0, STAGES.indexOf(t.stage || '友だち'));
    return '<ol class="lg-steps tl-steps" aria-label="この方の歩み">' + STAGES.map((n, i) => '<li class="' + (i < s ? 'done' : i === s ? 'cur' : '') + '"><span class="dot">' + (i < s ? '✓' : i + 1) + '</span>' + n + '</li>').join('') + '</ol>';
  }

  function conv(t) {
    let h = '<div class="lg-conv-h"><div class="r1"><button type="button" class="lg-back" data-tl-back="1" aria-label="一覧にもどる"><span aria-hidden="true">‹</span> 一覧</button><h2>' + esc(nm(t)) + '</h2></div>' +
      '<div class="lg-stage-row">' + (t.booked ? '' : '<span class="lg-chip nobook">予約なし</span>') + '<span class="lg-chip ' + stCls(t.stage) + '">' + esc(t.stage || '友だち') + '</span></div>' + steps(t) + '</div>';
    const ms = (TL.D.talks || {})[t.fid] || [];
    if (ms.length) {
      let day = '';
      h += '<section class="lg-chat" aria-label="トーク"><div class="lg-chat-h"><b>トーク</b><span>最新' + ms.length + '通</span></div><div class="lg-chat-b" id="tlChat">' +
        ms.map(m => { const d = String(m.at).slice(0, 10), sep = d !== day ? '<div class="lg-day">' + esc(md(d)) + '</div>' : ''; day = d;
          return sep + '<div class="lg-b ' + (m.dir === 'out' ? 'out' : 'in') + (m.kind !== 'text' ? ' k' : '') + '"><p>' + esc(m.text) + '</p><time>' + esc(hm(m.at)) + '</time></div>'; }).join('') +
        '</div>' + (t.talk_url ? '<a class="lg-utage" href="' + esc(t.talk_url) + '" target="_blank" rel="noopener noreferrer">もっと前のやり取り・返信は UTAGE（旅キャリ側）のトークで</a>' : '') + '</section>';
    } else {
      h += '<div class="lg-msg"><div class="note">やり取りを読みこみ中です（1〜2分で出ます）</div>' + (t.talk_url ? '<a class="lg-utage" href="' + esc(t.talk_url) + '" target="_blank" rel="noopener noreferrer">UTAGE（旅キャリ側）のトークで見る</a>' : '') + '</div>';
    }
    return h;
  }

  function facts(t) {
    const row = (i, k, v, n) => '<div class="lg-fact"><i>' + i + '</i><div><small>' + k + '</small><b>' + esc(v || '—') + '</b>' + (n ? '<span>' + esc(n) + '</span>' : '') + '</div></div>';
    return '<div class="lg-facts tl-facts"><h3>この方の いま</h3>' +
      row('段', 'いまの段', t.stage || '友だち', t.next_at ? '次の一次面談 ' + mdt(t.next_at) : '') +
      row('担', '面談担当', t.member || (t.booked ? '確認中' : 'まだ決まっていません'), t.member ? '参加URLの Zoom で判定' : '') +
      row('ア', 'アポインター', t.appointer || '—', t.appointer ? '登録経路「個別URL」' : '') +
      '<div class="note">旅キャリの予約・キャンセル・日程変更は、面談タブの旅キャリの面談カードから（このタブは見るだけ）</div></div>';
  }

  function click(e) {
    const t = e.target;
    const sw = t.closest('[data-tl-sw]');
    if (sw) { TL.src = sw.dataset.tlSw === 'tabi' ? 'tabi' : 'ad'; try { sessionStorage.setItem(KEY, TL.src); } catch (x) {} if (TL.src === 'tabi' && !TL.D) load(); if (window.LG) LG.view(); return true; }
    const op = t.closest('[data-tl-open]');
    if (op) { if (!TL.showing) TL.listY = window.scrollY; TL.sel = op.dataset.tlOpen; TL.showing = true; if (window.LG) LG.view(); window.scrollTo(0, 0); return true; }
    if (t.closest('[data-tl-back]')) { TL.showing = false; if (window.LG) LG.view(); window.scrollTo(0, TL.listY || 0); return true; }
    return false;
  }

  // ---- 見本（?demo=1&tl=1）：架空の方。どこにも送らない ----
  function demoData(now) {
    const at = (n, h, mi = 0) => stamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, h, mi));
    const me = (D && D.user && D.user.member) || 'HIROE';
    const T = o => Object.assign({ unread: '0', booked: '', next_at: '', member: '', appointer: '', talk_url: 'https://example.com/line/talk#' + o.fid, updated_at: at(0, 12, 59) }, o);
    const threads = [
      T({ fid: 'Tfdemo1', line_name: 'Mai', last_at: at(0, 12, 40), unread: '1', stage: '一次予約', booked: 'はい', next_at: at(1, 20), member: me, appointer: '見本アポA' }),
      T({ fid: 'Tfdemo2', line_name: 'ゆか✈️', last_at: at(0, 11, 5), stage: '友だち', appointer: '見本アポB' }),
      T({ fid: 'Tfdemo3', line_name: 'Kana', last_at: at(0, 9, 30), stage: '二次面談', booked: 'はい', member: me, appointer: '見本アポA' }),
      T({ fid: 'Tfdemo4', line_name: 'Rie', last_at: at(-1, 21, 10), stage: '一次面談', booked: 'はい', member: me, appointer: '' }),
      T({ fid: 'Tfdemo5', line_name: 'あや', last_at: at(-2, 18, 0), stage: '成約', booked: 'はい', member: me, appointer: '見本アポC' })];
    const k = (rows) => rows.map((m, i) => ({ i, dir: m[0], at: at(m[1], m[2], m[3]), text: m[4], kind: m[5] || 'text' }));
    return { ok: true, mode: 'read', now: at(0, 13), updated_at: at(0, 12, 59), threads,
      talks: {
        Tfdemo1: k([['out', -1, 19, 0, '友だち追加ありがとうございます！旅をしながら働く「旅キャリ」のご案内です✈️'], ['in', -1, 19, 30, '面談の予約をしました！よろしくお願いします'],
          ['out', 0, 9, 0, 'ご予約ありがとうございます！明日20時からの面談、Zoomでお待ちしています😊'], ['in', 0, 12, 40, '当日はスマホからでも参加できますか？']]),
        Tfdemo2: k([['out', -1, 10, 0, '友だち追加ありがとうございます！'], ['in', 0, 11, 5, '海外を回りながらできる仕事に興味があります。まず何をすればいいですか？']]),
        Tfdemo3: k([['out', 0, 9, 0, '二次面談の日程のご案内です'], ['in', 0, 9, 30, '［スタンプ］', 'sticker']])
      } };
  }
  function demoApi(action) {
    if (action === 'tabi_line_inbox') return Promise.resolve(JSON.parse(JSON.stringify(TL.demo || (TL.demo = demoData(demoNow())))));
    return null;
  }

  window.TL = { on, active, load, switcher, view, click, demoApi, state: TL };
})();
