// LINE GO!（Sales GO! の6つ目のタブ・Sales GO!-007・2026-11-28）
// 芯：「予定は Sales GO!、ことばは LINE GO!。お客様のカルテは1つ」。予定を変えるのは Sales GO! だけ。送る文は送る前の見張りを通ったものだけ。
// 受け口の line_inbox（読むだけ）・line_decide（ボタン4つ）・line_seed（スキルの芽）を使う。受け口の SGO_FEATURES の line_go が off ならタブごと出さない。
// 名前・本文の全文はここに来ない（要約30字・案の名前は「◯◯」）。全文は UTAGE のトークで見る。公開リポジトリなので、データも秘密の値もここに書かない。
// index.html のあとで呼ばれる関数だけを置く（D・api・esc などは index.html のもの）。
// トークの「出来事」（友だち追加・ブロック）は吹き出しでなく真ん中に小さく。メニューの切り替えは出さない（GB-20261219-0082・Sales GO!-064）
// 前は［メッセージ］の吹き出しになり、お客様の文が見えないように見えた。tabi-line.js も使う
window.SGTalk = (function () {
  const EV = { follow: '友だちになりました', unfollow: 'ブロックされました' }, HIDE = { richmenuswitch: 1 };
  const list = ms => (ms || []).map((m, i) => [m, i]).filter(x => !HIDE[x[0].kind])
    .sort((a, b) => String(a[0].at) < String(b[0].at) ? -1 : String(a[0].at) > String(b[0].at) ? 1 : ((a[0].kind === 'follow' ? 0 : 1) - (b[0].kind === 'follow' ? 0 : 1)) || a[1] - b[1]).map(x => x[0]);
  const ev = m => EV[m && m.kind] || '';
  const last = ms => { const l = list(ms); return l[l.length - 1]; };
  return { list, ev, last };
})();
(function () {
  'use strict';
  const LG = { more: {}, asking: {}, D: null, sub: 'talk', sel: '', fil: 'all', showing: false, err: '', loading: false, late: {}, refused: {}, dup: {}, edit: '', pend: {}, busy: '' };
  const FLAG = { ai: 'AIの案', guard: '送る前に確認', human: '人が見る', hand: '任された', auto: '自動で返した', none: '返事不要', done: '対応済み' };
  const WAIT = { ai: 1, guard: 1, human: 1, hand: 1 };
  const FILTERS = [['all', 'すべて'], ['wait', '返事まち'], ['ai', 'AIの案'], ['guard', '送る前に確認'], ['human', '人が見る'], ['done', '済み']];
  const STEPS = ['友だち', 'セミナー', '面談予約', 'ヒアリング', '面談', '結果'];
  const LV = { 1: '案だけ', 2: 'ボタンで送る', 3: '自動で返す' };
  const SUBS = [['talk', 'トーク'], ['stall', '止まった'], ['bridge', '依頼'], ['skills', 'スキル帳'], ['rules', 'ルール']];
  // 作戦：止まった状況（LINE GO!-005・2026-11-28 SHUHEY「期限つきのメッセージを送ってないから、ずっと残る。状況ごとに作戦を打ち込んで、次は自動で」）
  // 見分け方は Mac mini（sgo_line_go.py の situation_of）と同じ。受け口からは tactics（作戦）と bridges の kind=stalled／close が来る
  const SITS = [['noshow_nohearing', '面談の時間を過ぎた・ヒアリングも未'], ['noshow', '面談の時間を過ぎた・参加したか分からない'], ['hearing_late', '面談が24時間以内なのに、ヒアリングが未'],
    ['price_decline', '値段をお伝えしたら「難しそう」と返事']];   // Sales GO!-012：無職・パートの方に先に値段と規模感 →「難しそう」→ お礼でしめくくる（期限なし）
  const CLOSE = { cancel: '自動でキャンセルにする', hand: '担当に任せる', none: 'なにもしない（待つ）' };
  const AFTER = { cancel: 'お礼を送ったら、面談を自動でキャンセルにする', hand: '担当に任せる（面談はそのまま）', none: 'なにもしない' };   // 期限の無い作戦（Sales GO!-012）
  const noDl = tc => !!tc && (tc.deadline === false || tc.key === 'price_decline');
  const WD = '日月火水木金土';
  const CHAT_N = 5;   // スマホで最初に出すトークの数
  const LATE = '返信がおそくなってしまい、すみません！\n';
  // 送る前の見張り（Mac mini の guard_check）と同じ線を、押す前に画面でも見る（Sales GO!-018：「このまま送る」が見張りで止まって届かなかった件）
  // 相手の最後の連絡から3時間（キャンセル・日程は1時間）か、夜をまたいだら、気づけるように1行だけ出す（止めはしない。人が押した送るはそのまま送る・SHUHEY 12/2）
  function lateWhy(t) {
    const at = parse(t.last_at), now = new Date(); if (!at) return '';
    const h = (now - at) / 3600000, lim = /キャンセル|日程/.test((t.draft_skill || '') + (t.intent || '')) ? 1 : 3;
    if (ymd(at) < ymd(now)) return mdt(t.last_at) + 'の連絡から、夜をまたいでいます';
    return h > lim ? mdt(t.last_at) + 'の連絡から' + (Math.round(h * 10) / 10) + '時間たっています' : '';
  }
  function withLate(x) {   // 「さちこさん、」のような呼びかけの行があれば、その次の行におわびを入れる
    x = String(x || ''); const m = x.match(/^([^\n]{1,20}(さん|様)[、,！!]?)\n?/);
    if (m && m[0].length < x.length) return m[1].replace(/[、,]$/, '') + '\n' + LATE + x.slice(m[0].length).replace(/^\n/, '');
    return LATE + x;
  }

  const NOISE = { 'その他': 1, '関係なし': 1, 'なし': 1, '不明': 1 };

  const on = () => !!(D && D.features && (D.features.line_go === 'read' || D.features.line_go === 'send'));
  const canSend = () => !!(LG.D && LG.D.mode === 'send');
  const th = fid => ((LG.D && LG.D.threads) || []).find(t => t.fid === fid);
  const waiting = () => ((LG.D && LG.D.threads) || []).filter(t => WAIT[t.flag] && !t.sending);
  const isStall = b => b.kind === 'stalled' || b.kind === 'close';
  const plainBr = () => ((LG.D && LG.D.bridges) || []).filter(b => !isStall(b));
  const stalls = () => ((LG.D && LG.D.bridges) || []).filter(isStall);
  const sitOf = b => { const m = String(b.id || '').match(/^(?:st|cl):tc:([a-z_]+):/); return m ? m[1] : ''; };
  const tacticOf = k => ((LG.D && LG.D.tactics) || []).find(t => t.key === k) || null;
  const fidOf = r => { const m = String((r && r.talk_url) || '').match(/#([A-Za-z0-9_-]{6,})$/); return m ? m[1] : ''; };
  const threadOfMeeting = r => ((LG.D && LG.D.threads) || []).find(t => t.applicant_id === r.applicant_id) || null;
  const stCls = s => /キャンセル|見送り|失注/.test(s) ? 'lg-st-x' : /セミナー/.test(s) ? 'lg-st-s' : s ? 'lg-st-m' : '';
  const when = s => { const d = parse(s); return d ? (String(s).slice(0, 10) === (D && D.today) ? hm(s) : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(s)) : ''; };

  // ---- 送った文をすぐトークに出す（Sales GO!-016・2026-12-01 SHUHEY「送ったあとすぐ反映されないのが見づらい」） ----
  // 押した瞬間に緑の吹き出しを「送信中…」で出す → 見張りを通ったら「送りました」→ Mac mini がトークを書き直したら本物と入れ替える。
  // 送る道は今までどおり line_decide の1本だけ（見張りを通る）。ここは画面に出すだけ。ページを開き直しても30分は残す（このタブの中だけ）。
  const PEND_KEY = 'sgo_lg_pend', PEND_MS = 30 * 60 * 1000;
  try { const v = JSON.parse(sessionStorage.getItem(PEND_KEY) || '{}'); if (v && typeof v === 'object') LG.pend = v; } catch (e) {}
  function pendSave() { try { sessionStorage.setItem(PEND_KEY, JSON.stringify(LG.pend)); } catch (e) {} }
  function pendAdd(fid, text) {
    const p = { id: Math.random().toString(36).slice(2, 9), text: String(text || ''), at: stamp(new Date()), ms: Date.now(), st: 'wait', why: '' };
    (LG.pend[fid] = LG.pend[fid] || []).push(p); pendSave(); return p;
  }
  function pendSet(fid, id, o) { const p = (LG.pend[fid] || []).find(x => x.id === id); if (p) { Object.assign(p, o); pendSave(); } }
  function pendDrop(fid, id) { LG.pend[fid] = (LG.pend[fid] || []).filter(x => x.id !== id); if (!LG.pend[fid].length) delete LG.pend[fid]; pendSave(); }
  const squash = s => String(s || '').replace(/\s+/g, '');
  function sameMsg(m, p) {   // 本物が届いたか：送ったあと（2分の余裕）の自分の吹き出しで、◯◯（名前）以外の文が全部入っている
    if (m.dir !== 'out') return false;
    const d = parse(m.at); if (!d || d.getTime() < p.ms - 2 * 60 * 1000) return false;
    const parts = String(p.text).split('◯◯').map(squash).filter(x => x.length >= 2), body = squash(m.text);
    return parts.length ? parts.every(x => body.indexOf(x) >= 0) : !!body;
  }
  function pendOf(fid, ms) {   // まだ本物が来ていない分だけ返す。来た分・古い分は消す
    const list = LG.pend[fid]; if (!list) return [];
    const keep = list.filter(p => Date.now() - p.ms < PEND_MS && !ms.some(m => sameMsg(m, p)));
    if (keep.length !== list.length) { if (keep.length) LG.pend[fid] = keep; else delete LG.pend[fid]; pendSave(); }
    return keep;
  }
  const sentPend = fid => (LG.pend[fid] || []).some(p => p.st !== 'ng' && Date.now() - p.ms < PEND_MS);
  const PEND_ST = { wait: '送信中…', ok: '送りました', ng: '送れませんでした' };
  const pendBubble = p => '<div class="lg-b out pend ' + p.st + '"><p>' + esc(p.text) + '</p><time>' + (p.st === 'ok' ? '✓ ' : p.st === 'ng' ? '✕ ' : '') + esc(PEND_ST[p.st]) +
    (p.st !== 'wait' ? '<br>' + esc(hm(p.at)) : '') + '</time></div>' + (p.st === 'ng' && p.why ? '<div class="lg-pend-why">' + esc(p.why) + '</div>' : '');
  function showChat() {   // 送った吹き出しが見える所まで画面を戻す（下の欄で押しても、すぐ目に入るように）
    const c = document.querySelector('.lg-talk.showing .lg-chat') || document.querySelector('.lg-chat'); if (!c) return;
    const r = c.getBoundingClientRect(), hd = document.querySelector('header'), top = hd ? Math.max(0, hd.getBoundingClientRect().bottom) : 0, bottom = window.innerHeight - (window.innerWidth < 1000 ? 270 : 120);   // スマホは下の「一覧にもどる」と知らせの上に
    if (r.bottom > bottom || r.bottom < top + 120) window.scrollBy({ top: r.bottom - bottom, behavior: 'smooth' });
  }
  let syncT = [];
  function syncSoon() {   // 本物のトークを取りにいく（Mac mini は1分おきに書き直すので、すぐ・40秒後・90秒後・3分後）
    syncT.forEach(clearTimeout); syncT = [0, 40, 90, 180].map(s => setTimeout(() => { if (Object.keys(LG.pend).length) load(); }, s * 1000));
  }

  function step(t) {
    const m = t.applicant_id ? meetingById(t.applicant_id) : null;
    if (!m) return /セミナー/.test(t.stage || '') ? 1 : 0;
    if (m.report === 'done') return 5;
    if (parse(m.start) && parse(m.start) <= nowD()) return 4;
    if (m.hearing || m.hearing_kind === 'submitted') return 3;
    return 2;
  }

  // ---- 読み込み（me のあとに1回。失敗しても Sales GO! の画面は止めない） ----
  let readyDone; const readyP = new Promise(r => { readyDone = r; });   // 最初の読み込みが終わったら（Chatwork のリンクで開くとき・Sales GO!-058）
  const ready = () => readyP;
  async function load() {
    if (window.TL && TL.on()) TL.load();   // 旅キャリの LINE（Sales GO!-026）。失敗しても広告側は止めない
    if (!on()) { LG.D = null; syncTab(); readyDone(); return; }
    if (LG.loading) return; LG.loading = true;
    const j = await api('line_inbox', isAdmin() && FM ? { who: FM } : {});
    LG.loading = false;
    if (!j.ok) { LG.err = errMsg(j); LG.D = LG.D || null; } else { LG.err = ''; LG.D = j; }
    syncTab(); if (TAB === 'line' || TAB === 'today' || TAB === 'meet') render();
    readyDone();
  }
  // その方のトークを開く（?f=<友だちID>・Sales GO!-058）。一覧に無ければ false（呼んだ側が面談カードを探す）
  function openFid(fid) {
    if (!on() || !LG.D || !th(fid)) return false;
    if (window.TL && TL.toAd) TL.toAd();   // 旅キャリに切り替えたままだと広告のトークが出ないので（Sales GO!-060）
    LG.sel = fid; LG.sub = 'talk'; LG.showing = true; LG.fil = 'all';
    if (window.innerWidth < 1000) { try { history.pushState({ lg: 1 }, ''); } catch (e) {} }
    if (TAB !== 'line') showTab('line'); else view();
    window.scrollTo(0, 0); return true;
  }
  function syncTab() {
    const b = document.querySelector('.tab[data-tab="line"]'); if (!b) return;
    b.hidden = !on();
    const n = LG.D ? waiting().length : 0, bd = b.querySelector('.badge');
    if (bd) { bd.hidden = !n; bd.textContent = n; }
  }

  // ---- 今日タブ：返事まちの帯・きょうの1件だけ・LINEからの依頼 ----
  function todayBand() {
    if (!on() || !LG.D) return '';
    const w = waiting(), br = plainBr(), tk = LG.D.taught, sl = stalls().filter(b => !/^auto/.test(b.detail)), cl = sl.filter(b => b.kind === 'close').length;
    const one = w.find(t => t.flag === 'ai');
    let h = '<button type="button" class="lg-band" data-lg-go="wait"><span class="lg-band-h"><span>💬 LINEの返事まち</span><b>' + w.length + '<small>件</small></b></span>' +
      '<span class="lg-band-s">' + (w.length ? '見る →' : 'ゼロです！🎉 いい感じ') + '</span></button>';
    if (one && canSend()) h += '<button type="button" class="lg-one" data-lg-open="' + esc(one.fid) + '"><b>きょうの1件だけ</b><span>AIの案を1通見て押すだけ。30秒で、スキルが1つ育ちます</span>' +
      (tk ? '<small>先週のあなた：教えた ' + (tk.last_week || 0) + '回 → 今週：' + (tk.this_week || 0) + '回</small>' : '') + '</button>';
    if (sl.length) h += '<button type="button" class="lg-band lg-band-st" data-lg-sub="stall"><span class="lg-band-h"><span>🚦 止まったお客様</span><b>' + sl.length + '<small>人</small></b></span>' +
      '<span class="lg-band-s">' + (cl ? '期限が来た ' + cl + '人 → 締める' : '期限つきのひと声で動かす →') + '</span></button>';
    if (br.length) h += '<button type="button" class="lg-band lg-band-b" data-lg-sub="bridge"><span class="lg-band-h"><span>📨 LINEからの依頼</span><b>' + br.length + '<small>件</small></b></span><span class="lg-band-s">予約の依頼・キャンセルの確認・フォロー</span></button>';
    return h;
  }

  // ---- 面談カード：面談の準備の「LINE」・トークを開く ----
  function cardLink(r) {
    if (!on()) return r.talk_url ? '<div class="act"><a class="go second" style="display:block;text-align:center;text-decoration:none" href="' + esc(r.talk_url) + '" target="_blank" rel="noopener noreferrer">💬 LINEトークを開く（1対1）</a></div>' : '';
    const fid = fidOf(r);
    if (!fid) return '';
    if (r.project === '旅キャリ') return window.TL ? TL.cardLink(r, fid) : '';   // 旅キャリの方のトークは旅キャリの一覧にある（Sales GO!-069）
    return '<div class="act"><button type="button" class="go second" data-lg-open="' + esc(fid) + '">💬 LINE GO! でこの方のトークを開く</button>' +
      '<div class="note"><a href="' + esc(r.talk_url) + '" target="_blank" rel="noopener noreferrer">UTAGE のトークで全文を見る</a></div></div>';
  }
  function hasPrep() { return on(); }
  function prepLabel(r) { const s = LG.D && LG.D.summaries && LG.D.summaries[r.applicant_id]; return s ? 'あり' : 'なし'; }
  function prepPane(r) {
    const s = LG.D && LG.D.summaries && LG.D.summaries[r.applicant_id];
    const t = threadOfMeeting(r), fid = fidOf(r) || (t && t.fid);
    let h = s ? '<div class="lg-sum"><div><small>いちばんの心配</small><b>' + esc(s.worry) + '</b></div><div><small>温度</small><b>' + esc(s.temp) + '</b></div><div><small>約束したこと</small><b>' + esc(s.promise) + '</b></div></div>' +
      '<div class="note">LINEでの最近のやり取りから Claude がまとめた3行です（' + esc(s.msg_at ? mdt(s.msg_at) + 'までの分' : '') + '）。本文は残していません。決めつけず、面談で確かめてください。</div>'
      : '<div class="note" style="margin:0">まだありません。面談の48時間前から、LINEでやり取りがあればここに3行で出ます。</div>';
    if (t) h += '<div class="lg-mini">' + esc(FLAG[t.flag] || '') + '・' + esc(t.summary || '') + '</div>';
    if (fid) h += '<button type="button" class="go second" style="margin-top:8px" data-lg-open="' + esc(fid) + '">LINE GO! でこの方のトークを開く</button>';
    return h;
  }

  // ---- LINE タブ ----
  function view() {
    document.body.classList.toggle('lg-wide', TAB === 'line');
    const v = document.getElementById('v-line'); if (!v) return;
    const sw = window.TL && TL.on() ? TL.switcher() : '';   // 「広告｜旅キャリ」の切り替え（Sales GO!-026。受け口の tabi_line が off なら出さない＝今までどおり）
    if (sw && TL.active()) { v.innerHTML = sw + TL.view(); const c = document.getElementById('tlChat'); if (c) c.scrollTop = c.scrollHeight; return; }
    if (!on()) { v.innerHTML = '<div class="empty">LINE GO! は準備中です。</div>'; return; }
    if (!LG.D) { v.innerHTML = sw + (LG.err ? '<div class="empty">' + esc(LG.err) + '</div>' : '<div class="gm-sk" aria-busy="true" aria-label="読み込み中"><i></i><i></i><i></i><i></i><i></i><i></i></div>'); return; }   // 読み込み中は骨組み（スケルトン）
    const nb = plainBr().length, ns = stalls().length;
    let h = '<div class="lg-subs">' + SUBS.map(([k, n]) => '<button type="button" data-lg-sub="' + k + '" class="' + (LG.sub === k ? 'on' : '') + '">' + n +
      (k === 'talk' && waiting().length ? '<span class="n">' + waiting().length + '</span>' : '') + (k === 'bridge' && nb ? '<span class="n">' + nb + '</span>' : '') + (k === 'stall' && ns ? '<span class="n st">' + ns + '</span>' : '') + '</button>').join('') + '</div>';
    if (LG.D.mode !== 'send') h += '<div class="box info lg-readonly">いまは<b>見るだけ</b>の段です。返信は UTAGE のトークから。ボタンで送れるようになったら、ここに出ます。</div>';
    h += LG.sub === 'stall' ? viewStall() : LG.sub === 'bridge' ? viewBridge() : LG.sub === 'skills' ? viewSkills() : LG.sub === 'rules' ? viewRules() : viewTalk();
    h += '<div class="note lg-upd">LINE GO! の一覧の更新 ' + esc(LG.D.updated_at ? mdt(LG.D.updated_at) : '未取得') + '（Mac mini が1分おきに書き直します）</div>';
    const keep = ['lgDirect', 'lgDraft', 'lgAsk'].filter(k => !(LG.fresh && k !== 'lgDirect')).map(k => { const e = document.getElementById(k); return e ? { k, v: e.value, f: document.activeElement === e } : null; }).filter(Boolean), was = v.dataset.sel;
    const sy = window.scrollY;
    v.innerHTML = sw + h; v.dataset.sel = LG.sel;
    LG.fresh = false;
    if (was === LG.sel) keep.forEach(o => { const e = document.getElementById(o.k); if (e && !e.readOnly) { e.value = o.v; if (o.f) e.focus(); } });   // 本物のトークを取り直しても、書きかけは消さない（Sales GO!-016）
    const c = document.getElementById('lgChat'); if (c) c.scrollTop = c.scrollHeight;
    if (window.innerWidth < 1000) {   // スマホ：案の欄も中でスクロールさせず、文の長さまで広げる（スクロールは画面ぜんたいの1本だけ）
      const ta = document.getElementById('lgDraft'); if (ta) { const fit = () => { const y = window.scrollY; ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 4) + 'px'; if (window.scrollY !== y) window.scrollTo(0, y); }; fit(); ta.addEventListener('input', fit); }
    }
    if (window.scrollY !== sy) window.scrollTo(0, sy);   // 読み直しで描き直しても、見ている位置はそのまま（Sales GO!-018）
  }

  function viewTalk() {
    const all = LG.D.threads || [];
    const pick = t => LG.fil === 'all' || (LG.fil === 'wait' ? WAIT[t.flag] : LG.fil === 'done' ? (t.flag === 'done' || t.flag === 'auto' || t.flag === 'none') : t.flag === LG.fil);
    const list = all.filter(pick);
    if (!LG.sel && list[0] && window.innerWidth >= 1000) LG.sel = list[0].fid;
    const t = th(LG.sel);
    const fil = FILTERS.map(([k, n]) => '<button type="button" data-lg-fil="' + k + '" class="' + (LG.fil === k ? 'on' : '') + '">' + n + '<span class="n">' + all.filter(x => k === 'all' || (k === 'wait' ? WAIT[x.flag] : k === 'done' ? /done|auto|none/.test(x.flag) : x.flag === k)).length + '</span></button>').join('');
    const items = list.length ? list.map(x => '<div class="lg-thw"><button type="button" class="lg-th' + (x.fid === LG.sel ? ' sel' : '') + '" data-lg-open="' + esc(x.fid) + '">' +
      '<span class="r1"><span class="nm">' + esc(name(x)) + '</span><span class="tm">' + esc(when(x.last_at)) + '</span></span>' +
      '<span class="last">' + esc(x.summary || '') + '</span><span class="chips2">' + noBook(x) + (x.stage ? '<span class="lg-chip ' + stCls(x.stage) + '">' + esc(x.stage) + '</span>' : '') +
      '<span class="lg-chip f-' + esc(x.flag) + '">' + (x.sending ? (sentPend(x.fid) ? '送っています…' : '処理中…') : LG.refused[x.fid] ? '⚠️ 送れませんでした' : esc(FLAG[x.flag] || x.flag)) + '</span>' + (isAdmin() && x.member ? '<span class="lg-chip">担当 ' + esc(x.member) + '</span>' : '') + '</span></button>' + doneBtn(x, 'q') + '</div>').join('')
      : '<div class="empty">ここに入る連絡はありません' + (LG.fil === 'wait' ? '。返事まちゼロ！🎉' : '') + '</div>';
    return '<div class="lg-talk' + (LG.showing ? ' showing' : '') + '"><section class="lg-list" aria-label="受信一覧"><div class="chips lg-fil">' + fil + '</div>' + items + '</section>' +
      '<section class="lg-conv" aria-label="トーク">' + (t ? viewConv(t) : '<div class="empty">一覧から1人えらんでください</div>') + '</section>' +
      '<aside class="lg-side" aria-label="この方のいま">' + (t ? viewFacts(t) : '') + '</aside></div>' +
      (LG.showing ? '<button type="button" class="lg-backfab" data-lg-back="1"><span aria-hidden="true">‹</span> 一覧にもどる' + (waiting().length ? '<small>返事まち ' + waiting().length + '</small>' : '') + '</button>' : '');   // トークからすぐ一覧へ（2026-11-28 SHUHEY）
  }
  function booked(t) { return !!(t.applicant_id && meetingById(t.applicant_id)); }
  function name(t) {   // 予約が無くても UTAGE の LINE 名を出す（Sales GO!-014・2026-11-30 SHUHEY）
    const m = t.applicant_id ? meetingById(t.applicant_id) : null;
    if (m) return m.name ? m.name + ' さん' : custName(m);
    return t.line_name ? t.line_name + ' さん' : 'LINEの友だち（名前を読みこみ中）';
  }
  const noBook = t => booked(t) ? '' : '<span class="lg-chip nobook">予約なし</span>';
  // 対応完了（Sales GO!-018・2026-12-02 SHUHEY「対応完了済みだっていうのをポチッと押したら消える」）。中身は「返さない」と同じ記録（お客様には何も送らない）。
  // 押すと返事まちから消え、お客様から新しい連絡が来たら、また返事まちに出る
  // AIに指示（Sales GO!-018・2026-12-02 SHUHEY「クロードに指示する感覚で、音声入力とか指示を出したらその通りに考えて」）。案を作り直すだけで、送るのは人が押したとき
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const askBox = t => !canSend() || t.sending || sentPend(t.fid) ? '' : LG.asking[t.fid]
    ? '<div class="lg-ask busy" aria-live="polite"><span class="lg-spin" aria-hidden="true"></span> AIが考えています…「' + esc(LG.asking[t.fid]) + '」（30秒〜1分）</div>'
    : '<div class="lg-ask"><label for="lgAsk"><b>🗣 AIに指示</b><span>声か文で。例「48時間見られるアーカイブを送って」「面談の候補を2つ出して」</span></label>' +
      '<div class="r"><textarea id="lgAsk" rows="2" maxlength="300" placeholder="こう返して、と書く（マイクで話してもOK）"></textarea>' + (SR ? '<button type="button" class="lg-mic' + (window.SGVoice && SGVoice.isOn('lgAsk') ? ' on' : '') + '" data-lg-mic="1" data-voice="lgAsk" aria-label="声で指示する（もう一度押すまで聞きます）">🎤</button>' : '') + '</div>' +
      '<button type="button" class="go second" data-lg-ask="' + esc(t.fid) + '">✨ AIに作り直してもらう</button></div>';
  const doneBtn = (t, k) => canSend() && WAIT[t.flag] && t.flag !== 'hand' && !t.sending && !sentPend(t.fid)
    ? '<button type="button" class="lg-done' + (k === 'q' ? ' q' : '') + '" data-lg-act="skip" data-done="1" data-fid="' + esc(t.fid) + '" aria-label="' + esc(name(t)) + ' を対応完了にする">✅ 対応完了</button>' : '';

  function viewConv(t) {
    const s = step(t);
    const steps = STEPS.map((n, i) => '<li class="' + (i < s ? 'done' : i === s ? 'cur' : '') + '"><span class="dot">' + (i < s ? '✓' : i + 1) + '</span>' + n + '</li>').join('');
    let h = '<div class="lg-conv-h"><div class="r1"><button type="button" class="lg-back" data-lg-back="1" aria-label="一覧にもどる"><span aria-hidden="true">‹</span> 一覧</button><h2>' + esc(name(t)) + '</h2>' +
      (t.applicant_id && meetingById(t.applicant_id) ? '<button type="button" class="lg-card-go" data-go-meet="' + esc(t.applicant_id) + '" data-from="line">面談カード <span aria-hidden="true">›</span></button>' : '') +   // その人の面談カードへ直接（Sales GO!-012）
      '</div>' + (window.CaseAsk ? CaseAsk.btn({ aid: t.applicant_id, fid: t.fid, title: (meetingById(t.applicant_id) || {}).name || t.line_name || '' }, 'sm') : '') + (t.stage || !booked(t) ? '<div class="lg-stage-row">' + noBook(t) + (t.stage ? '<span class="lg-chip ' + stCls(t.stage) + '">' + esc(t.stage) + '</span>' : '') + '</div>' : '') + '<ol class="lg-steps" aria-label="この方の歩み">' + steps + '</ol></div>';
    const ms = SGTalk.list(LG.D.talks && LG.D.talks[t.fid]), pd = pendOf(t.fid, ms);
    const chip = v => v && !NOISE[v] ? '<span class="lg-chip">' + esc(v) + '</span>' : '';   // 「その他」「関係なし」は出さない（2026-11-28）
    if (ms.length || pd.length) {   // トークの中身（最新20通・2026-11-28 SHUHEY）＋送ったばかりの吹き出し（Sales GO!-016）
      let day = '';
      // スマホはトークの中にスクロールを作らない（画面ぜんたいの1本だけ・Sales GO!-018 SHUHEY「スクロールがしづらい」）。新しい5通を出し、前のやり取りはボタンで開く
      const phone = window.innerWidth < 1000, cut = phone && !LG.more[t.fid] && ms.length > CHAT_N ? ms.length - CHAT_N : 0;
      const older = cut ? '<button type="button" class="lg-older" data-lg-more="' + esc(t.fid) + '">▲ 前のやり取りを見る（' + cut + '通）</button>' : '';
      h += '<section class="lg-chat" aria-label="トーク"><div class="lg-chat-h"><b>トーク</b><span>' + (ms.length ? '最新' + ms.length + '通' : '送ったばかり') + '</span>' + chip(t.intent) + chip(t.action) + '</div><div class="lg-chat-b" id="lgChat">' + older +
        ms.slice(cut).map(m => { const d = String(m.at).slice(0, 10), sep = d !== day ? '<div class="lg-day">' + esc(md(d)) + '</div>' : ''; day = d;
          if (SGTalk.ev(m)) return sep + '<div class="lg-ev">' + esc(hm(m.at)) + ' ' + esc(SGTalk.ev(m)) + '</div>';
          return sep + '<div class="lg-b ' + (m.dir === 'out' ? 'out' : 'in') + (m.kind !== 'text' ? ' k' : '') + '"><p>' + esc(m.text) + '</p><time>' + esc(hm(m.at)) + '</time></div>'; }).join('') +
        pd.map(p => { const d = String(p.at).slice(0, 10), sep = d !== day ? '<div class="lg-day">' + esc(md(d)) + '</div>' : ''; day = d; return sep + pendBubble(p); }).join('') +
        '</div>' + (t.stop_reason ? '<div class="note">止めた理由：' + esc(t.stop_reason) + '</div>' : '') +
        '<a class="lg-utage" href="' + esc(t.talk_url) + '" target="_blank" rel="noopener noreferrer">もっと前のやり取りは UTAGE のトークで</a></section>';
    } else {
      h += '<div class="lg-msg"><div class="note">これまでのやり取りを読みこみ中です（1〜2分で出ます）</div><small>届いた連絡（要約）・' + esc(when(t.last_at)) + (t.count ? '・' + esc(t.count) + '通' : '') + '</small><p>' + esc(t.summary || '（要約なし）') + '</p>' +
        chip(t.intent) + chip(t.action) + (t.stop_reason ? '<div class="note">止めた理由：' + esc(t.stop_reason) + '</div>' : '') +
        '<a class="lg-utage" href="' + esc(t.talk_url) + '" target="_blank" rel="noopener noreferrer">UTAGE のトークで全文を見る</a></div>';
    }
    const sb = t.applicant_id && stalls().find(b => b.applicant_id === t.applicant_id);
    if (sb) { const tc = tacticOf(sitOf(sb)); h += '<div class="lg-stallbar"><b>🚦 止まっています</b><span>' + esc(sb.title) + '</span>' + (tc && tc.on ? '<small>作戦「' + esc(tc.name) + '」' + (sb.due_at && sb.detail !== 'nostrat' && !noDl(tc) ? '・期限 ' + esc(dlJa(sb.due_at)) : '') + '</small>' : '<small>作戦がまだです。「止まった」タブで打ち込めます</small>') + '</div>'; }
    h += hearingBtn(t) + viewDraft(t);
    if (canSend() && !t.sending && !sentPend(t.fid) && t.flag !== 'done') h += '<label class="lg-direct"><span class="hint">直接返信（自分のことばで。送った文もスキルの材料に）</span><textarea id="lgDirect" rows="2" maxlength="1000" placeholder="お名前は ◯◯ と書けば、送るときに入ります"></textarea><button type="button" class="go" data-lg-direct="' + esc(t.fid) + '">送る</button></label>';
    return h;
  }

  // 送れなかった理由。二重送信の止めなら「確かめたので送る」（Sales GO!-047：自動の配信を返事とまちがえて止めた件のあと、人が確かめて送れる道）
  function refBox(fid) {
    if (!LG.refused[fid]) return '';
    const d = LG.dup[fid];
    return '<div class="box ng lg-refused">⚠️ 送れませんでした：' + esc(LG.refused[fid]) +
      (d && canSend() ? '<div class="lg-btns"><button type="button" class="go" data-lg-dup="' + esc(fid) + '">トークを確かめたので送る</button></div>' : '') + '</div>';
  }

  function viewDraft(t) {
    const sent = sentPend(t.fid);   // 送ったばかりで、トークの書き直しを待っている間はボタンを出さない（二重に送らない）
    if (t.sending || sent) { const nx = waiting().find(x => x.fid !== t.fid && !sentPend(x.fid));   // 送ったあとはこの方のトークのまま。次へは自分で（Sales GO!-016）
      return (t.sending ? (sentPend(t.fid) ? '<div class="result wait">送っています…（数秒〜1分ほど）。上のトークに先に出しています。送れなかったときは、ここと吹き出しに赤で理由が出ます</div>' : '<div class="result wait">処理中です…（数秒〜1分ほど）</div>')
        : '<div class="result ok">送りました。トークの更新を待っています（1〜2分）</div>') +
        (nx ? '<button type="button" class="go second lg-next" data-lg-open="' + esc(nx.fid) + '">次の返事まち（' + esc(name(nx)) + '）へ <span aria-hidden="true">›</span></button>' : ''); }
    const ref0 = refBox(t.fid);
    if (t.flag === 'done' || t.flag === 'auto' || t.flag === 'none') return ref0 + '<div class="box ok">' + esc(t.done_note || FLAG[t.flag]) + '</div>';
    if (!t.draft_id) return ref0 + (t.flag === 'hand' ? '<div class="box y">' + esc(t.done_note || '担当に任されました') + '。UTAGE のトークで返すか、下の直接返信から</div>'
      : '<div class="box y lg-noai">AIの案はまだありません。新しい連絡には、AIが作戦と返事の案を考えて1〜2分で出します。いますぐなら下の「AIに指示」へ。返事が要らなければ「対応完了」へ</div>' + askBox(t) + doneBtn(t));
    const hole = String(t.draft_text || '').indexOf('【ここに') >= 0;   // 分からない所は【ここに…】の穴。うめてから送る（Sales GO!-018）
    const lv = +t.draft_lv || 1;
    const head = '<div class="r1"><span class="lg-chip f-ai">AIの案</span><b>スキル「' + esc(t.draft_skill) + '」</b><span class="lg-lv l' + lv + '">Lv' + lv + ' ' + LV[lv] + '</span></div>';
    const pl = String(t.draft_plan || '').split('｜');
    const plan = t.draft_plan ? '<div class="lg-aiplan" aria-label="AIの作戦"><b>🧠 AIの作戦</b>' + [['気持ち', pl[0]], ['ねらい', pl[1]], ['次の一歩', pl[2]]].map(r => r[1] ? '<div class="r"><small>' + r[0] + '</small><span>' + esc(r[1]) + '</span></div>' : '').join('') + '</div>' : '';
    const ta = plan + '<textarea id="lgDraft" rows="5" aria-label="返信の案"' + (canSend() ? '' : ' readonly') + '>' + esc(LG.late[t.fid] ? withLate(t.draft_text) : t.draft_text) + '</textarea>' +
      (hole && canSend() ? '<div class="hint lg-hole">【ここに…】の所をうめてから「直して送る」で送ってください（そのままでは送れません）</div>' : '');
    if (!canSend()) return '<section class="lg-draft">' + head + ta + '<div class="hint">見るだけの段なので、ボタンはまだ出ません</div></section>';
    const ref = ref0;

    return '<section class="lg-draft">' + ref + (canSend() && (t.flag === 'guard' || lateWhy(t)) ? '<div class="hint lg-latebox">⏰ ' + esc(t.flag === 'guard' ? (t.guard_why || '時間がたっています') : lateWhy(t)) + '。おわびを入れたいときは、案を直して「直して送る」へ（そのままでも送れます）</div>' : '') + head + ta +
      '<div class="lg-btns"><button type="button" class="go" data-lg-act="send" data-fid="' + esc(t.fid) + '"' + (LG.late[t.fid] || hole ? ' hidden' : '') + '>このまま送る</button>' +
      '<button type="button" class="go' + (LG.late[t.fid] || hole ? '' : ' second') + '" data-lg-act="edit" data-fid="' + esc(t.fid) + '">' + '直して送る（AIが覚える）' + '</button>' +
      '<button type="button" class="go second" data-lg-act="skip" data-done="1" data-fid="' + esc(t.fid) + '">✅ 対応完了（返さない）</button><button type="button" class="go second" data-lg-act="hand" data-fid="' + esc(t.fid) + '">担当に任せる</button></div>' +
      (lv < 3 && t.draft_next ? '<div class="hint">あと <b>' + esc(t.draft_next) + '回</b> 直されずに送れたら、このスキルは Lv' + (lv + 1) + '（' + LV[lv + 1] + '）に' + (lv === 2 ? '（SHUHEYのOKつき）' : '') + '</div>' : '') +
      (t.draft_skill === 'AIが考えた返事' || !t.draft_id || /^ai:/.test(t.draft_id) ? askBox(t) : '') + '</section>';
  }

  function viewFacts(t) {
    const m = t.applicant_id ? meetingById(t.applicant_id) : null;
    const row = (i, k, v, n) => '<div class="lg-fact"><i>' + i + '</i><div><small>' + k + '</small><b>' + esc(v || '—') + '</b>' + (n ? '<span>' + esc(n) + '</span>' : '') + '</div></div>';
    let h = '<div class="lg-facts"><h3>この方の いま</h3>';
    if (m) {
      h += row('面', '面談', mdt(m.start), m.stage) + row('ヒ', 'ヒアリング', m.hearing ? '提出済み' : m.hearing_kind === 'submitted' ? '提出済み（取り込み中）' : m.project === '旅キャリ' ? 'なし' : 'まだ') +
        row('担', '担当', m.member) + row('報', '前回の報告', m.report === 'done' ? (m.report_summary || '報告済み') : m.report === 'needed' ? '報告がまだ' : '—') +
        row('止', '自動返信', m.muted === '1' ? '止めています' : '動いています');
      const s = LG.D.summaries && LG.D.summaries[m.applicant_id];
      if (s) h += '<div class="lg-sum sm"><div><small>心配</small><b>' + esc(s.worry) + '</b></div><div><small>温度</small><b>' + esc(s.temp) + '</b></div><div><small>約束</small><b>' + esc(s.promise) + '</b></div></div>';
      h += '<button type="button" class="go" data-go-meet="' + esc(m.applicant_id) + '" data-from="line">📋 面談カードを開く</button><div class="note">日程の変更・キャンセル・担当の変更は、面談カードで（予定を変えるのは Sales GO! だけ）</div>';
    } else {
      h += row('面', '面談', 'まだ予約がありません') + '<div class="note">日時の希望が届いていたら「依頼」に出ます。予約は Sales GO! の「UTAGEに無い予約を登録」から</div>';
    }
    return h + '</div>';
  }

  function viewBridge() {
    const B = plainBr();
    const KIND = { booking: ['📅', '予約の依頼'], cancel: ['🙏', 'キャンセルの確認'], followup: ['📝', 'フォローの案'] };
    const cards = B.map(b => {
      const k = KIND[b.kind] || ['・', b.kind], m = b.applicant_id ? meetingById(b.applicant_id) : null;
      const act = b.kind === 'booking' ? '<button type="button" class="go" data-lg-ext="1">Sales GO! で予約を登録する</button>'
        : b.kind === 'cancel' && m ? '<button type="button" class="go undo" data-lg-cancel="' + esc(b.applicant_id) + '">この面談をキャンセルにする</button><div class="note">お礼の返事は LINE GO! が返しています。面談を消すかは担当が決めます</div>'
          : b.kind === 'followup' && th(b.fid) ? '<button type="button" class="go" data-lg-open="' + esc(b.fid) + '">案を見て送る</button>' : '<div class="note">' + esc(b.due_at ? mdt(b.due_at) + ' に案が入ります' : '') + '</div>';
      return '<div class="lg-br"><div class="r1"><span class="ic">' + k[0] + '</span><b>' + esc(k[1]) + '</b>' + (m ? '<span class="lg-chip">' + esc(m.name ? m.name + ' さん' : custName(m)) + '</span>' : '') +
        (isAdmin() && b.member ? '<span class="lg-chip">担当 ' + esc(b.member) + '</span>' : '') + '</div><div>' + esc(b.title) + '</div>' + (b.detail ? '<div class="lg-mini">' + esc(b.detail) + '</div>' : '') + act + '</div>';
    }).join('');
    return '<div class="sec-h"><h2>LINE からの依頼</h2><span class="hint">どれも「案・依頼」まで。確定はあなたが押します</span></div>' + (cards || '<div class="empty">いまは依頼がありません</div>');
  }

  // ---- 止まった：状況ごとの作戦と、いま止まっているお客様（LINE GO!-005） ----
  function dlJa(s) { const d = parse(s); return d ? (d.getMonth() + 1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）' + d.getHours() + '時' : ''; }
  function sampleDl(days, hour) { const n = nowD(), d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + (+days || 0), Math.max(8, Math.min(21, +hour || 21)));
    if (d - n < 3 * 3600e3) d.setDate(d.getDate() + 1); return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）' + d.getHours() + '時'; }
  function fillSample(text, days, hour) { return String(text || '').split('{期限}').join(sampleDl(days, hour)).split('◯◯').join('山田'); }
  function whoName(aid) { const m = aid ? meetingById(aid) : null; return m ? (m.name ? m.name + ' さん' : custName(m)) : 'お客様'; }

  function viewStall() {
    const S = stalls(), cl = S.filter(b => b.kind === 'close');
    let h = '<div class="sec-h"><h2>止まったお客様</h2><span class="hint">期限つきで締める</span></div>';
    if (cl.length) h += '<div class="sec-h"><h2>⏰ 締めるお客様 <span class="lg-cnt">' + cl.length + '</span></h2><span class="hint">作戦どおり自動で締めます</span></div>' + cl.map(b => {
      const m = b.applicant_id ? meetingById(b.applicant_id) : null;
      const ty = sitOf(b) === 'price_decline';
      if (/^auto/.test(b.detail)) return '<div class="lg-br lg-close auto"><div class="r1"><span class="ic">' + (b.detail === 'auto' ? '✅' : '⏳') + '</span><b>' + esc(whoName(b.applicant_id)) + '</b>' + (isAdmin() && b.member ? '<span class="lg-chip">担当 ' + esc(b.member) + '</span>' : '') + '</div><div>' + esc(b.title) + '</div>' +
        '<div class="note">作戦どおり、お客様には何も送らずに UTAGE の予約をキャンセルにしました（Sales GO! のキャンセルと同じ流れ）。もう一度受けたいと連絡が来たら、ふつうに予約を取り直せます</div></div>';
      const act = b.detail === 'cancel' && m ? '<button type="button" class="go undo" data-lg-cancel="' + esc(b.applicant_id) + '">この面談をキャンセルにする</button><div class="note">お客様への連絡は' + (ty ? 'お礼の文' : '作戦の文') + 'で済んでいます。押すと Sales GO! のキャンセルと同じ流れです</div>'
        : '<div class="note">作戦は「担当に任せる」です。UTAGE のトークで最後のひと声をかけるか、面談カードで結果を決めてください</div>' + (m ? '<button type="button" class="go second" data-go-meet="' + esc(b.applicant_id) + '">面談カードを開く</button>' : '');
      return '<div class="lg-br lg-close"><div class="r1"><span class="ic">' + (ty ? '🙏' : '⏰') + '</span><b>' + esc(whoName(b.applicant_id)) + '</b>' + (isAdmin() && b.member ? '<span class="lg-chip">担当 ' + esc(b.member) + '</span>' : '') + '</div><div>' + esc(b.title) + '</div>' + act + '</div>';
    }).join('');
    const tacs = (LG.D.tactics && LG.D.tactics.length) ? LG.D.tactics : SITS.map(([key, label]) => ({ key, label, on: false }));
    h += '<div class="lg-stall-grid">' + tacs.map(tc => {
      const key = tc.key, label = tc.label || (SITS.find(x => x[0] === key) || [])[1] || key;
      const ppl = S.filter(b => b.kind === 'stalled' && sitOf(b) === key);
      if (LG.edit === key) return viewTacticEdit(tc, label, ppl.length);
      const st = tc.on ? '<span class="lg-chip f-auto">作戦オン</span><span class="lg-lv l' + (tc.lv || 1) + '">Lv' + (tc.lv || 1) + ' ' + LV[tc.lv || 1] + '</span>' : tc.saved ? '<span class="lg-chip f-none">作戦オフ</span>' : '<span class="lg-chip f-guard">作戦がまだ</span>';
      let c = '<article class="lg-sit' + (tc.on ? ' on' : '') + '"><div class="r1"><h3>' + esc(label) + '</h3><span class="lg-cnt' + (ppl.length ? '' : ' z') + '">' + ppl.length + '人</span></div><div class="chips2">' + st + '</div>' +
        '';
      if (tc.text) c += '<div class="lg-plan"><div class="r"><small>作戦</small><b>' + esc(tc.name || '') + '</b></div>' +
        (noDl(tc) ? '<div class="r"><small>いつ</small><span>「難しそう」が届いたら、すぐ（3時間以内）</span></div><div class="r"><small>送ったあと</small><span>' + esc(AFTER[tc.close] || AFTER.cancel) + '</span></div>'
          : '<div class="r"><small>期限</small><span>' + ((+tc.days || 0) === 0 ? 'その日' : (+tc.days) + '日後') + 'の ' + esc(tc.hour || 21) + '時まで</span></div><div class="r"><small>期限が来たら</small><span>' + esc(CLOSE[tc.close] || CLOSE.hand) + '</span></div>') +
        (tc.on && (tc.lv || 1) < 3 ? '<div class="hint">あと <b>' + esc(tc.next || '—') + '回</b> 直さずに送れたら Lv' + ((tc.lv || 1) + 1) + '。Lv3＋SHUHEYのOKで、自動で送れるように</div>' : '') +
        (tc.on && tc.lv === 3 ? '<div class="hint">' + (tc.auto ? '🤖 自動で送ります（夜・直前の送信・状態の変化は見張りが止めます）' : 'Lv3 です。作戦を直す から「自動で送る」をオンにできます') + '</div>' : '') + '</div>';
      c += LG.D.admin ? '<button type="button" class="go' + (tc.on ? ' second' : '') + '" data-lg-tedit="' + esc(key) + '">' + (tc.saved ? '作戦を直す' : '✍️ 作戦を打ち込む') + '</button>'
        : (tc.on ? '' : '<div class="note">作戦は SHUHEY が決めます。それまでは UTAGE のトークで、' + (noDl(tc) ? 'お礼のひと声を' : '期限つきのひと声を') + '</div>');
      if (ppl.length) c += '<div class="lg-ppl">' + ppl.map(b => {
        const lab = b.detail === 'draft' ? '<span class="lg-chip ' + (key === 'price_decline' ? 'f-thanks">お礼の案あり' : 'f-ai">案あり') + '</span>' : b.detail === 'wait' ? '<span class="lg-chip f-none">期限まち ' + esc(dlJa(b.due_at)) + '</span>' : '<span class="lg-chip f-guard">作戦まち</span>';
        const m = b.applicant_id ? meetingById(b.applicant_id) : null;
        const btn = b.detail === 'draft' && th(b.fid) ? '<button type="button" class="go" data-lg-open="' + esc(b.fid) + '">案を見て送る</button>' : th(b.fid) ? '<button type="button" class="go second" data-lg-open="' + esc(b.fid) + '">トーク</button>'
          : m ? '<button type="button" class="go second" data-go-meet="' + esc(b.applicant_id) + '" data-from="line">面談カード</button>' : '';
        return '<div class="lg-p"><div class="t"><b>' + esc(whoName(b.applicant_id)) + '</b><span>' + (m ? '面談 ' + esc(mdt(m.manual_new_start || m.start)) : '') + (isAdmin() && b.member ? '・担当 ' + esc(b.member) : '') + '</span>' + lab + '</div>' + btn + '</div>';
      }).join('') + '</div>';
      else c += '<div class="note">いまは止まっている方はいません 🎉</div>';
      return c + '</article>';
    }).join('') + '</div>';
    h += '<div class="lg-ladder"><h3>作戦が自動になるまで</h3><div><span class="lg-lv l1">Lv1</span><span><b>案だけ</b>　作戦の文で案が出る。送るのは人</span></div><div><span class="lg-lv l2">Lv2</span><span><b>ボタンで送る</b>　10回のうち9回、直さずに送れたら</span></div>' +
      '<div><span class="lg-lv l3">Lv3</span><span><b>自動で送る</b>　20回つづけて直しなし＋SHUHEYのOK＋作戦の「自動で送る」。夜・直前に送った方・状態が変わった方は、見張りが止めます</span></div></div>';
    return h;
  }

  function viewTacticEdit(tc, label, n) {
    const nd = noDl(tc), days = tc.days == null ? 2 : +tc.days, hour = +tc.hour || 21, close = tc.close || (nd ? 'cancel' : 'hand'), text = tc.text || '';
    const CL = nd ? AFTER : CLOSE;
    const opt = (v, cur, lab) => '<option value="' + v + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + lab + '</option>';
    return '<article class="lg-sit edit"><div class="r1"><h3>' + esc(label) + '</h3><span class="lg-cnt' + (n ? '' : ' z') + '">' + n + '人</span></div>' +
      '<div class="lg-form"><label><span>作戦の名前</span><input id="lgTName" maxlength="30" value="' + esc(tc.name || '') + '" placeholder="例：期限つきで、もう一度えらんでもらう"></label>' +
      '<label><span>ねらい（どうなってほしいか）</span><input id="lgTGoal" maxlength="100" value="' + esc(tc.goal || '') + '" placeholder="例：期限までに「受け直す／見送る」を決めてもらう"></label>' +
      '<label><span>送る文</span><textarea id="lgTText" rows="8" maxlength="800">' + esc(text) + '</textarea></label>' +
      '<div class="lg-ins"><button type="button" data-lg-ins="◯◯">＋ お名前（◯◯）</button>' + (nd ? '' : '<button type="button" data-lg-ins="{期限}">＋ 期限</button><button type="button" data-lg-ins="\n① \n② ">＋ 選択肢①②</button>') + '</div>' +
      (nd ? '<div class="lg-why">この作戦に<b>期限はありません</b>。「難しそう」への返事なので、届いてから3時間以内に送ります（それを過ぎたら、見張りが止めて「遅れたおわび」に直してから送れます）。</div>'
        : '<div class="lg-row2"><label><span>期限</span><select id="lgTDays">' + [0, 1, 2, 3, 5, 7].map(d => opt(d, days, d ? d + '日後' : 'その日')).join('') + '</select></label>' +
          '<label><span>時刻</span><select id="lgTHour">' + [12, 15, 18, 20, 21].map(x => opt(x, hour, x + '時まで')).join('') + '</select></label></div>') +
      '<fieldset class="lg-radio"><legend>' + (nd ? 'お礼を送ったあと' : '期限までに返事がなければ') + '</legend>' + Object.keys(CL).map(k => '<label><input type="radio" name="lgTClose" value="' + k + '"' + (close === k ? ' checked' : '') + '> ' + CL[k] + '</label>').join('') + '</fieldset>' +
      '<label class="lg-sw"><input type="checkbox" id="lgTOn"' + (tc.on || !tc.saved ? ' checked' : '') + '> <span><b>この作戦を使う</b>　同じ状況の方に、この文で案を出す（送るのは人が押したとき）</span></label>' +
      '<label class="lg-sw"><input type="checkbox" id="lgTAuto"' + (tc.auto ? ' checked' : '') + '> <span><b>Lv3 になったら自動で送る</b>　20回つづけて直しなし＋SHUHEYのOKのあとだけ。それまでは案のまま</span></label>' +
      '<div class="lg-prev"><small>お客様にはこう届きます（見本）</small><div class="lg-bub"><p id="lgTPrev">' + esc(fillSample(text, days, hour)) + '</p><time>見本</time></div><div class="hint" id="lgTWarn">' + (!nd && text.indexOf('{期限}') < 0 ? '⚠️ {期限} が入っていません。期限つきの連絡にするため、入れてください' : '') + '</div></div>' +
      '<div class="lg-btns"><button type="button" class="go" data-lg-tsave="' + esc(tc.key || '') + '">この作戦で入れる</button><button type="button" class="go second" data-lg-tcancel="1">やめる</button></div>' +
      '<div class="note">入れても、お客様には何も送りません。次の見回り（1分ほど）から案が出ます</div></div></article>';
  }
  function tacticForm() {
    const v = id => (document.getElementById(id) || {}).value || '';
    const r = document.querySelector('input[name="lgTClose"]:checked');
    return { name: v('lgTName').trim(), goal: v('lgTGoal').trim(), text: v('lgTText'), days: +v('lgTDays') || 0, hour: +v('lgTHour') || 21, close: r ? r.value : 'hand',
      on: !!(document.getElementById('lgTOn') || {}).checked, auto: !!(document.getElementById('lgTAuto') || {}).checked };
  }
  document.addEventListener('input', e => {
    if (!e.target.closest || !e.target.closest('.lg-sit.edit')) return;
    const f = tacticForm(), p = document.getElementById('lgTPrev'), w = document.getElementById('lgTWarn');
    if (p) p.textContent = fillSample(f.text, f.days, f.hour);
    if (w) w.textContent = !noDl(tacticOf(LG.edit) || { key: LG.edit }) && f.text.indexOf('{期限}') < 0 ? '⚠️ {期限} が入っていません。期限つきの連絡にするため、入れてください' : '';
  });
  async function saveTactic(key) {
    const f = tacticForm();
    if (f.on && !f.text.trim()) { nudge('#lgTText', '送る文を書いてください'); return; }
    if (f.on && !noDl(tacticOf(key) || { key }) && f.text.indexOf('{期限}') < 0) { nudge('#lgTText', '送る文のどこかに {期限} を入れてください'); return; }
    const L = busyBtn(document.querySelector('[data-lg-tsave]'));
    const j = await api('line_tactic', Object.assign({ client_id: cid('tc'), tkey: key }, f));
    if (!j.ok) { L.fail(false); toast(errMsg(j)); return; }
    L.done(); await new Promise(r => setTimeout(r, 450));   // ✓ を一瞬見せてから一覧へ
    const t = tacticOf(key);
    if (t) Object.assign(t, f, { saved: true }); else (LG.D.tactics = LG.D.tactics || []).push(Object.assign({ key, saved: true }, f));
    LG.edit = ''; toast(f.on ? '作戦を入れました！1分ほどで、同じ状況の方に案が出はじめます' : '作戦を控えにしました（オフ）'); view();
  }

  function viewSkills() {
    const S = LG.D.skills || [], seeds = LG.D.seeds || [], tk = LG.D.taught;
    let h = '<div class="sec-h"><h2>スキル帳</h2><span class="hint">返した1通1通が、チームのスキルになります</span></div>';
    if (tk) h += '<div class="lg-taught"><div><small>今週あなたが教えた</small><b>' + (tk.this_week || 0) + '</b><span>回</span></div><div><small>先週のあなた</small><b>' + (tk.last_week || 0) + '</b><span>回</span></div>' +
      '<div><small>今週さばいた連絡</small><b>' + (tk.handled || 0) + '</b><span>通</span></div></div><div class="note">順位は出しません。比べるのは先週の自分。1回の「直して送る」が、チーム全員の返信を楽にします</div>';
    h += S.length ? '<div class="lg-skills">' + S.map(k => '<article class="lg-sk l' + k.lv + '"><div class="r1"><span class="lg-lv l' + k.lv + '">Lv' + k.lv + ' ' + LV[k.lv] + '</span>' + (k.need_ok ? '<span class="lg-chip f-guard">SHUHEYのOK待ち</span>' : '') + '</div>' +
      '<h3>' + esc(k.name) + '</h3><div class="lg-bar"><i style="width:' + Math.max(4, Math.min(100, k.pct || 0)) + '%"></i></div>' +
      '<div class="foot"><span>' + (k.lv === 3 ? 'いちばん上の段' : '次の段まで あと' + (k.next || 0) + '回') + '</span><span>今週 ' + (k.used || 0) + '回</span><span>直された ' + (k.fixed || 0) + '</span><span>教えた人 ' + (k.teachers || 0) + '人</span></div></article>').join('') + '</div>'
      : '<div class="empty">まだスキルの記録がありません。ボタンを押すたびにたまっていきます</div>';
    if (LG.D.admin) h += '<div class="sec-h"><h2>新しいスキルの芽</h2><span class="hint">成約した会話から週に1回（月曜）。スキルにすると Lv1（案だけ）から</span></div>' +
      (seeds.length ? seeds.map(s => '<div class="lg-seed"><span class="n">' + (s.count || 1) + '</span><div class="t"><b>' + esc(s.name) + '</b><span>' + esc(s.when || '') + '</span>' + (s.sample ? '<em>' + esc(s.sample) + '</em>' : '') +
        (s.members && s.members.length ? '<small>教えた人：' + esc(s.members.join('・')) + '</small>' : '') + '</div><div class="act2"><button type="button" class="go" data-lg-seed="' + esc(s.name) + '" data-v="make">スキルにする</button><button type="button" class="go second" data-lg-seed="' + esc(s.name) + '" data-v="skip">見送り</button></div></div>').join('')
        : '<div class="empty">今週の芽はまだありません</div>');
    h += '<div class="lg-ladder"><h3>スキルの3つの段</h3><div><span class="lg-lv l1">Lv1</span><span><b>案だけ</b>　AIが下書き。送るのは人</span></div><div><span class="lg-lv l2">Lv2</span><span><b>ボタンで送る</b>　10回のうち9回、直さずに送れたら上がる</span></div>' +
      '<div><span class="lg-lv l3">Lv3</span><span><b>自動で返す</b>　20回つづけて直しなし＋SHUHEYの「OK」で上がる。まちがいが出たら1段もどる</span></div></div>';
    return h;
  }

  function viewRules() {
    return '<div class="sec-h"><h2>送る前の見張り</h2><span class="hint">どこから出る文も、ここを1回通ります</span></div><div class="lg-rules">' +
      '<div>⏱ 相手の最後の連絡から <b>3時間</b> を超えた（キャンセル・日程は <b>1時間</b>）</div><div>🌙 夜をまたいだ（相手の連絡が前の日で、送るのが翌朝）・夜（22時〜7時台）は送らない</div>' +
      '<div>↔️ その間に、人の返信・別の自動の文・相手の次の連絡があった（直しても送りません）</div><div>🔁 案を作ったときと今とで、相手の状態が変わった（キャンセル済・面談済・日程変更）</div>' +
      '<div>📤 Sales GO! の「LINEで送る」も同じ見張り：見送り・キャンセルの方、10分以内に別の文が出た方には送りません</div></div>' +
      '<div class="note">時間・夜またぎだけのときは「遅れたおわびに直す」で、人が直してから送れます。止めた件は理由つきで記録します</div>' +
      '<div class="sec-h"><h2>線引き</h2></div><div class="lg-rules"><div>📅 予定を変えるのは Sales GO! だけ（日程変更・キャンセル・担当）</div><div>💬 お客様に文を送るのは LINE GO! の見張りを通ったものだけ</div><div>🧭 旅キャリ（YUSUKE先生側）はまだ入れていません</div></div>';
  }

  // ---- 一覧にもどる（ボタン・スマホの「戻る」どちらでも） ----
  function back() {
    if (history.state && history.state.lg) { history.back(); return; }
    LG.showing = false; view(); listBack();
  }
  // 一覧の位置を覚えて、トークから戻ったら同じ所へ（Sales GO!-018 SHUHEY「スクロールしたら元に戻ってしまう」）
  function listBack() { const y = LG.listY || 0; window.scrollTo(0, y); requestAnimationFrame(() => { if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); }); }
  // 面談カードから戻ってきたとき（state.lg）は、トークのまま（Sales GO!-012）
  window.addEventListener('popstate', () => { if (LG.showing && !(history.state && history.state.lg)) { LG.showing = false; if (TAB === 'line') { view(); listBack(); } } });

  // ---- 右へスワイプで一覧にもどる（スマホ・2026-11-28 SHUHEY） ----
  const SW = { on: false, x: 0, y: 0, dx: 0, el: null, lock: '' };
  document.addEventListener('touchstart', e => {
    if (TAB !== 'line' || !LG.showing || window.innerWidth >= 1000 || e.touches.length !== 1) return;
    if (e.target.closest('textarea,input,select,[contenteditable]')) return;
    const el = document.querySelector('.lg-talk.showing .lg-conv'); if (!el || !el.contains(e.target)) return;
    SW.on = true; SW.x = e.touches[0].clientX; SW.y = e.touches[0].clientY; SW.dx = 0; SW.el = el; SW.lock = '';
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!SW.on) return;
    const dx = e.touches[0].clientX - SW.x, dy = e.touches[0].clientY - SW.y;
    if (!SW.lock) { if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return; SW.lock = (dx >= 14 && Math.abs(dx) > Math.abs(dy) * 2) ? 'x' : 'y'; }   // 斜めの縦スクロールを「戻る」と取り違えない（Sales GO!-018）
    if (SW.lock !== 'x') { SW.on = false; return; }
    SW.dx = Math.max(0, dx);
    SW.el.style.transition = 'none'; SW.el.style.transform = 'translateX(' + SW.dx + 'px)'; SW.el.style.opacity = String(Math.max(.4, 1 - SW.dx / 500));
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  function swEnd() {
    if (!SW.on) return; SW.on = false;
    const el = SW.el, far = SW.dx > Math.min(110, window.innerWidth * .28);
    if (!el) return;
    el.style.transition = 'transform .18s ease, opacity .18s ease';
    if (far) { el.style.transform = 'translateX(100%)'; el.style.opacity = '0'; setTimeout(back, 160); }
    else { el.style.transform = ''; el.style.opacity = ''; setTimeout(() => { el.style.transition = ''; }, 200); }
  }
  document.addEventListener('touchend', swEnd, { passive: true });
  document.addEventListener('touchcancel', swEnd, { passive: true });

  // ---- 押した ----
  async function decide(fid, choice, text, extra) {
    const t = th(fid); if (!t || LG.busy === fid) return;
    const sends = choice === 'send' || choice === 'edit' || choice === 'direct';
    // 送る文は押した瞬間にトークへ（Sales GO!-016）。「このまま送る」は案の文、ほかは書いた文
    const p = sends ? pendAdd(fid, choice === 'send' ? t.draft_text : text) : null;
    if (p) { LG.busy = fid; t.sending = '1'; delete LG.refused[fid]; view(); showChat(); }
    const j = await api('line_decide', Object.assign({ client_id: cid('lg'), fid, choice, draft_id: t.draft_id || '', text: text || '' }, extra || {}));
    LG.busy = '';
    if (!j.ok) {   // 受け付けられなかった：吹き出しを消して、書いた文は直接返信の欄に戻す
      if (p) { pendDrop(fid, p.id); t.sending = ''; view(); if (choice === 'direct') { const d = document.getElementById('lgDirect'); if (d) d.value = text; } }
      toast(errMsg(j)); return;
    }
    if (choice === 'skip') { t.sending = ''; t.flag = 'done'; t.done_note = '対応完了にしました'; t.draft_id = ''; } else t.sending = '1';   // 対応完了は、押したらすぐ返事まちから消す（Sales GO!-018）
    delete LG.late[fid];
    if (sends) {
      toast('送っています…トークに先に出しています');   // 送ったあとはこの方のトークのまま（次へは下のボタンで）
    } else {
      const next = waiting().find(x => x.fid !== fid);
      toast(choice === 'skip' ? '対応完了にしました ✅ 新しい連絡が来たら、また返事まちに出ます' : '担当に任せました');
      if (next) { LG.sel = next.fid; } else { LG.showing = false; }
    }
    view(); syncTab();
    poll(j.id, q => {
      if (q.status === 'timeout') { toast(TIMEOUT_TEXT); load(); return; }
      // 待つ間に一覧を読み直していると、t は古いもの。いまの一覧の同じ方にも結果を重ねる（Sales GO!-018：止まったのに「送る予約」のまま残った件）
      [t, th(fid)].filter((x, i, a) => x && a.indexOf(x) === i).forEach(x => {
        x.sending = ''; x.flag = q.status === 'done' ? (choice === 'hand' ? 'hand' : 'done') : x.flag;
        x.done_note = (q.result_title || '') + (q.result_lines ? '：' + q.result_lines : '');
      });
      if (sends) { if (q.status === 'done') delete LG.refused[fid]; else LG.refused[fid] = (q.result_title || '送れませんでした') + (q.result_lines ? '：' + q.result_lines : '');
        if (q.status !== 'done' && /二重に送らない/.test(q.result_title || '') && !(extra && extra.ack_dup)) LG.dup[fid] = { choice, text: text || '', extra: extra || null }; else delete LG.dup[fid]; }
      if (p) { if (q.status === 'done') { pendSet(fid, p.id, { st: 'ok' }); syncSoon(); } else pendSet(fid, p.id, { st: 'ng', why: (q.result_title || '送れませんでした') + (q.result_lines ? '（' + q.result_lines + '）' : '') }); }
      if (q.status !== 'done') toast((q.result_title || '送れませんでした') + (q.result_lines ? '（' + q.result_lines + '）' : ''));
      if (TAB === 'line') view(); syncTab();
      setTimeout(() => load(), 1500);   // 結果のあとに一覧も新しくする（表示が古いまま残らないように）
    });
  }

  async function ask(fid, text) {
    const t = th(fid); if (!t || LG.asking[fid]) return;
    LG.asking[fid] = text.slice(0, 40); view();
    const j = await api('line_decide', { client_id: cid('lg'), fid, choice: 'ask', draft_id: t.draft_id || '', text });
    if (!j.ok) { delete LG.asking[fid]; view(); const a = document.getElementById('lgAsk'); if (a) a.value = text; toast(errMsg(j)); return; }
    poll(j.id, q => {
      delete LG.asking[fid];
      if (q.status === 'done') {
        let r = {}; try { r = JSON.parse(q.result_lines || '{}'); } catch (e) {}
        if (r.text) { Object.assign(t, { draft_id: r.id, draft_text: r.text, draft_plan: r.plan || '', draft_skill: r.skill || 'AIが考えた返事', draft_lv: t.draft_lv || '1', flag: 'ai' }); delete LG.late[fid]; LG.fresh = true; }
        toast('AIが案を作り直しました ✨ 確かめて送ってください');
      } else { toast(q.status === 'timeout' ? TIMEOUT_TEXT : (q.result_title || '作り直せませんでした') + (q.result_lines ? '（' + q.result_lines + '）' : '')); }
      if (TAB === 'line') view();
      const d = document.getElementById('lgDraft'); if (d && q.status === 'done') d.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }
  // ヒアリングのリマインドの1つ目の文を、AIに LINE のやりとりから下書きしてもらう（Sales GO!-049）。道は「AIに作り直してもらう」と同じ line_decide の ask（送らない）
  const threadOfAid = aid => ((LG.D && LG.D.threads) || []).find(t => t.applicant_id === aid) || null;
  function hearingCanAsk(aid) { const t = threadOfAid(aid); return !!(t && canSend() && !t.sending && !LG.asking[t.fid] && ((LG.D.talks && LG.D.talks[t.fid]) || []).length); }
  async function hearingAsk(aid, ins, cb) {
    const t = threadOfAid(aid); if (!t) { cb('', 'この方の LINE のやりとりが見つかりません'); return; }
    if (LG.asking[t.fid]) { cb('', 'AIがほかの案を考えています。少し待ってください'); return; }
    LG.asking[t.fid] = 'ヒアリングのリマインド';
    const j = await api('line_decide', { client_id: cid('lg'), fid: t.fid, choice: 'ask', draft_id: t.draft_id || '', text: ins });
    if (!j.ok) { delete LG.asking[t.fid]; cb('', errMsg(j)); return; }
    poll(j.id, q => {
      delete LG.asking[t.fid];
      let r = {}; try { r = JSON.parse(q.result_lines || '{}'); } catch (e) {}
      if (q.status === 'done' && r.text) {
        Object.assign(t, { draft_id: r.id, draft_text: r.text, draft_plan: r.plan || '', draft_skill: r.skill || 'AIが考えた返事', draft_lv: t.draft_lv || '1', flag: 'ai' });
        cb(r.text, '');
      } else cb('', q.status === 'timeout' ? TIMEOUT_TEXT : (q.result_title || '作れませんでした') + (q.result_lines ? '（' + q.result_lines + '）' : ''));
      if (TAB === 'line') view();
    });
  }
  // トークからもヒアリングのリマインド（面談カードと同じ画面を開く・index.html の hearingRemindBtn と同じ条件）
  function hearingBtn(t) {
    const m = t.applicant_id ? meetingById(t.applicant_id) : null;
    if (!m || !canSend() || typeof hearingRemindBtn !== 'function' || !hearingRemindBtn(m) || m.hearing || m.hearing_kind === 'submitted') return '';
    return '<div class="lg-hearing"><button type="button" class="go second" data-hearing="' + esc(m.applicant_id) + '">📨 ヒアリングのリマインドを送る</button>' +
      '<span class="hint">やりとりを踏まえた文＋ヒアリングシートのテンプレートの2つで送ります</span></div>';
  }
  function mic(btn) {   // 声で指示。押すと聞き始め、もう一度押すまで止めない（Sales GO!-028・中身は voice-in.js）。送るのは「AIに作り直してもらう」を押したとき
    if (window.SGVoice) SGVoice.toggle(btn, 'lgAsk');
  }

  function click(e) {
    if (window.TL && TL.click(e)) return true;   // 「広告｜旅キャリ」の切り替えと旅キャリの一覧（Sales GO!-026）
    const t = e.target;
    const op = t.closest('[data-lg-open]');
    if (op) { if (!LG.showing && TAB === 'line') LG.listY = window.scrollY; if (TAB !== 'line') LG.listY = 0; if (!LG.showing && window.innerWidth < 1000) { try { history.pushState({ lg: 1 }, ''); } catch (e) {} } LG.sel = op.dataset.lgOpen; LG.sub = 'talk'; LG.showing = true; if (LG.fil !== 'all' && !(th(LG.sel) && (LG.fil === 'wait' ? WAIT[th(LG.sel).flag] : th(LG.sel).flag === LG.fil))) LG.fil = 'all'; if (TAB !== 'line') showTab('line'); else view(); window.scrollTo(0, 0); return true; }
    const go = t.closest('[data-lg-go]'); if (go) { LG.sub = 'talk'; LG.fil = 'wait'; LG.showing = false; showTab('line'); return true; }
    const sb = t.closest('[data-lg-sub]'); if (sb) { LG.sub = sb.dataset.lgSub; if (TAB !== 'line') showTab('line'); else view(); return true; }
    const ak = t.closest('[data-lg-ask]'); if (ak) { if (window.SGVoice) SGVoice.stop(); const v = ((document.getElementById('lgAsk') || {}).value || '').trim(); if (!v) { nudge('#lgAsk', 'AIへの指示を書いてください'); return true; } ask(ak.dataset.lgAsk, v); return true; }
    const mc = t.closest('[data-lg-mic]'); if (mc) { mic(mc); return true; }
    const mo = t.closest('[data-lg-more]'); if (mo) { const y = window.scrollY, hb = document.documentElement.scrollHeight; LG.more[mo.dataset.lgMore] = 1; view(); window.scrollTo(0, y + document.documentElement.scrollHeight - hb); return true; }   // 開いても、いま見ている吹き出しの位置はそのまま
    const fl = t.closest('[data-lg-fil]'); if (fl) { LG.fil = fl.dataset.lgFil; view(); return true; }
    if (t.closest('[data-lg-back]')) { back(); return true; }
    const te = t.closest('[data-lg-tedit]'); if (te) { LG.edit = te.dataset.lgTedit; view(); const a = document.querySelector('.lg-sit.edit'); if (a) a.scrollIntoView({ block: 'start' }); return true; }
    if (t.closest('[data-lg-tcancel]')) { LG.edit = ''; view(); return true; }
    const ts = t.closest('[data-lg-tsave]'); if (ts) { saveTactic(ts.dataset.lgTsave); return true; }
    const ins = t.closest('[data-lg-ins]');
    if (ins) { const ta = document.getElementById('lgTText'); if (ta) { const a = ta.selectionStart || ta.value.length, b = ta.selectionEnd || a, v = ins.dataset.lgIns;
      ta.value = ta.value.slice(0, a) + v + ta.value.slice(b); ta.focus(); ta.setSelectionRange(a + v.length, a + v.length); ta.dispatchEvent(new Event('input', { bubbles: true })); } return true; }
    if (t.closest('[data-lg-ext]')) { openExt(); return true; }
    const cx = t.closest('[data-lg-cancel]'); if (cx) { askCancel(cx.dataset.lgCancel); return true; }
    const sd = t.closest('[data-lg-seed]');
    if (sd) {
      api('line_seed', { client_id: cid('sd'), seed: sd.dataset.lgSeed, do: sd.dataset.v }).then(j => {
        if (!j.ok) { toast(errMsg(j)); return; }
        LG.D.seeds = (LG.D.seeds || []).filter(s => s.name !== sd.dataset.lgSeed);
        toast(sd.dataset.v === 'make' ? 'スキルの案にしました。過去の受信で試してから、Lv1 で入ります' : '見送りにしました'); view();
      });
      return true;
    }
    const du = t.closest('[data-lg-dup]');
    if (du) { const fid = du.dataset.lgDup, d = LG.dup[fid]; if (!d) return true; delete LG.dup[fid]; decide(fid, d.choice, d.text, Object.assign({}, d.extra || {}, { ack_dup: true })); return true; }
    const dr = t.closest('[data-lg-direct]');
    if (dr) { const v = (document.getElementById('lgDirect') || {}).value || ''; if (!v.trim()) { nudge('#lgDirect', '送る文を書いてください'); return true; } decide(dr.dataset.lgDirect, 'direct', v); return true; }
    const ac = t.closest('[data-lg-act]');
    if (ac) {
      const fid = ac.dataset.fid, x = th(fid), ta = document.getElementById('lgDraft'), a = ac.dataset.lgAct;
      if (!x) return true;
      if (a === 'late') { LG.late[fid] = 1; view(); const n = document.getElementById('lgDraft'); if (n) { n.focus(); const i = Math.max(0, n.value.indexOf(LATE)); n.setSelectionRange(i, i + LATE.length); } toast('おわびを足しました。確かめて「直して送る」へ'); return true; }
      if (a === 'edit') {
        const v = ta ? ta.value : '';
        if (!LG.late[fid] && v === x.draft_text) { if (ta) ta.focus(); toast('案を直してから、もう一度押してください'); return true; }
        decide(fid, 'edit', v, LG.late[fid] ? { ack_guard: true } : null); return true;
      }
      decide(fid, a, ''); return true;
    }
    return false;
  }

  // ---- 見本（?demo=1）：架空のお客様。どこにも送らない ----
  function demoData(dd, now) {
    const at = (n, h, mi = 0) => stamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, h, mi));
    const me = (dd.user && dd.user.member) || 'MIKA';
    const T = (o) => Object.assign({ fid: '', applicant_id: '', member: me, project: '広告', last_at: '', count: '1', summary: '', intent: '', target: '', flag: 'none', action: '', stop_reason: '', guard_why: '',
      stage: '', start: '', hearing: '', talk_url: 'https://example.com/line/talk#', draft_id: '', draft_skill: '', draft_lv: '', draft_text: '', draft_next: '', updated_at: at(0, 12, 59) }, o, { talk_url: 'https://example.com/line/talk#' + o.fid });
    const dl2 = (() => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 21); return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）21時'; })();
    const TC1 = '◯◯様\nご予約いただいていた面談のお時間が過ぎてしまいましたが、大丈夫でしたか？\nお忙しい中だったと思います😊\n\nもしまだ受けてみたいお気持ちがあれば、\n① 日程をえらび直す\n② 今回は見送る\nのどちらか、番号だけで大丈夫なので{期限}までに返していただけますか？\n\n期限までにご連絡がなければ、いったん今回のご予約は締め切らせていただきますね。';
    const TC2 = '◯◯様\n本日の面談、お時間が合わなかったでしょうか？\nご都合が悪くなることもありますよね、気にしないでください😊\n\n{期限}までに「日程をえらび直したい」とひとこと返していただければ、新しい日時をご案内します。\nご連絡がなければ、今回のご予約は締め切らせていただきます。';
    const TC4 = '◯◯様\nお返事いただき、ありがとうございます！\n事前にしっかりご検討いただけて、こちらとしても大変ありがたく思っております。\n\n今回のご予約は、こちらで締めさせていただきますね。直前など、まったくお気になさらないでください😊\n\nもしこれから、ご状況やご予算が整ったタイミングで「また話を聞いてみたい」と思われたときは、いつでもこのLINEにご連絡ください。\n◯◯様のこれからを、心から応援しております！';
    const threads = [
      T({ fid: 'Ufdemo13', applicant_id: 'demo13', last_at: at(0, 12, 50), summary: '値段をお伝えしたら「難しそう」と返事。お礼でしめくくる案です（予算的に難しそうなのでキャンセルしたい）', intent: 'お断り', flag: 'ai', stage: 'ロードマップ面談・ヒアリング済',
        draft_id: 'tc:price_decline:demo13:x', draft_skill: '作戦：お礼で気持ちよくしめくくる', draft_lv: '1', draft_next: '8', draft_text: TC4 }),
      T({ fid: 'Ufdemo03', applicant_id: 'demo03', last_at: at(0, 12, 41), summary: '今夜のZoom、スマホからでも入れますか？', intent: '入室・接続', flag: 'ai', stage: 'ロードマップ面談', draft_id: 'd1', draft_skill: '入室・接続', draft_lv: '2', draft_next: '3',
        draft_text: '◯◯様\nご連絡ありがとうございます！スマホからでも大丈夫です😊\nZoomのアプリを入れておいていただくと、20時になったら案内のリンクを押すだけで入れます。\n分からないことがあれば、いつでもこのLINEで聞いてくださいね！' }),
      T({ fid: 'Ufdemo11', applicant_id: 'demo11', last_at: at(-1, 21, 12), summary: '日程を少し後ろにずらせますか？', intent: '日程変更したい', flag: 'guard', stage: 'ロードマップ面談', guard_why: '最後の連絡から15.8時間・夜をまたいでいる', draft_id: 'd2', draft_skill: '日程変更したい', draft_lv: '3',
        draft_text: '◯◯様\nご連絡ありがとうございます！日程の変更、もちろん大丈夫です。\nご都合のよい日時をいくつか教えていただけますか？' }),
      T({ fid: 'Ufdemo10', applicant_id: 'demo10', last_at: at(0, 9, 5), summary: '分割だと月いくらになりますか', intent: 'お金の質問', flag: 'human', stage: 'ロードマップ面談（2回目以降）', stop_reason: 'お金の話は人へ（止めるルール）' }),
      T({ fid: 'Ufdemo08', applicant_id: 'demo08', last_at: at(0, 10, 0), count: '', summary: '面談のフォロー（3日後に連絡）', intent: 'フォロー', flag: 'ai', stage: 'ロードマップ面談', draft_id: 'fu:demo', draft_skill: '面談のあとのフォロー', draft_lv: '1', draft_next: '9',
        draft_text: '◯◯様\n先日は面談のお時間をいただき、ありがとうございました！\nその後、ご検討の中で気になっていることや、もう少し聞いてみたいことはありませんか？\nどんな小さなことでも、このLINEで気軽に送ってくださいね😊' }),
      T({ fid: 'Ufdemo99', line_name: 'さくら🌸', last_at: at(0, 11, 30), summary: '12/3の14時か、12/4の夜はどうですか？', intent: '希望の日時', flag: 'human', stage: 'セミナー参加' }),
      T({ fid: 'Ufdemo98', line_name: 'Yuki', last_at: at(0, 9, 17), count: '2', summary: '海外在住なので、何か自分にできることがあるのでは？と思って…', intent: 'その他', action: '関係なし', flag: 'human', stage: '' }),
      T({ fid: 'Ufdemo97', line_name: 'Sachi', last_at: at(0, 7, 7), summary: 'アーカイブ視聴中に眠ってしまいました。もう一度見たいです', intent: 'その他', flag: 'ai', stage: '', stop_reason: 'お客様が自分で書いた文（自動では返していない）',
        draft_id: 'ai:Ufdemo97:x', draft_skill: 'AIが考えた返事', draft_lv: '1', draft_next: '10', draft_plan: '興味は強い・眠って申し訳ない｜気軽にもう一度見てもらい、熱を保つ｜アーカイブを再送→面談の案内',
        draft_text: '◯◯さん、ご連絡ありがとうございます😊\nお疲れのところ見てくださって、うれしいです！眠ってしまうこともありますよね、気にしないでください。\n\nもう一度ご覧いただけるよう、こちらからどうぞ👇\n【ここにアーカイブのURL】\n\n「素敵な働き方」と感じていただけたなら、見終わったあとに個別でお話しする時間もご用意できます。気になったことがあれば、いつでも聞いてくださいね！' }),
      T({ fid: 'Ufdemo07', applicant_id: 'demo07', last_at: at(0, 8, 2), summary: 'リンク届きました！ありがとうございます', intent: '届いたか確認', flag: 'auto', action: '自動で返した（Lv3）', stage: 'ロードマップ面談' }),
      T({ fid: 'Ufdemo01', applicant_id: 'demo01', last_at: at(0, 10), count: '', summary: '止まっています：面談の時間を過ぎた・ヒアリングも未', intent: '作戦', flag: 'ai', stage: '面談時刻を過ぎた（参加状況は未記録）・ヒアリング未',
        draft_id: 'tc:noshow_nohearing:demo01:x', draft_skill: '作戦：期限つきで、もう一度えらんでもらう', draft_lv: '1', draft_next: '7', draft_text: TC1.split('{期限}').join(dl2) }),
      T({ fid: 'Ufdemo12', applicant_id: 'demo12', last_at: at(0, 7, 40), summary: 'スタンプ', intent: 'スタンプ', flag: 'none', stage: 'ロードマップ面談' })
    ];
    [dd, D].forEach(x => ((x && x.meetings) || []).forEach(m => { const t = threads.find(y => y.applicant_id === m.applicant_id); if (t) m.talk_url = t.talk_url; }));
    return {
      ok: true, mode: params.get('lg') === 'read' ? 'read' : 'send', now: at(0, 13), updated_at: at(0, 12, 59), threads, admin: isAdmin(),
      bridges: [
        { id: 'bk:demo', kind: 'booking', applicant_id: '', fid: 'Ufdemo99', member: me, title: '希望の日時が届きました', detail: '12/3の14時か、12/4の夜はどうですか？', due_at: at(0, 11, 30), status: 'open' },
        { id: 'cx:demo', kind: 'cancel', applicant_id: 'demo11', fid: 'Ufdemo11', member: me, title: '見送りの連絡がありました。この面談をキャンセルにしますか', detail: '今回はローンが通らず見送ります', due_at: at(0, 10, 20), status: 'open' },
        { id: 'st:tc:price_decline:demo13:x', kind: 'stalled', applicant_id: 'demo13', fid: 'Ufdemo13', member: me, title: '値段をお伝えしたら「難しそう」と返事', detail: 'draft', due_at: at(0, 12, 50), draft_id: 'tc:price_decline:demo13:x', status: 'open' },
        { id: 'st:tc:noshow_nohearing:demo01:x', kind: 'stalled', applicant_id: 'demo01', fid: 'Ufdemo01', member: me, title: '面談の時間を過ぎた・ヒアリングも未', detail: 'draft', due_at: at(2, 21), draft_id: 'tc:noshow_nohearing:demo01:x', status: 'open' },
        { id: 'cl:tc:noshow:demo12:x', kind: 'close', applicant_id: 'demo12', fid: 'Ufdemo12', member: me, title: '期限（' + (() => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 21); return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）21時'; })() + '）までに返事が無かったので、自動でキャンセルにしました', detail: 'auto', due_at: at(-1, 21), status: 'open' },
        ...(isAdmin() ? [{ id: 'st:tc:noshow:demo21:x', kind: 'stalled', applicant_id: 'demo21', fid: 'Ufdemo21', member: 'RYO', title: '面談の時間を過ぎた・参加したか分からない', detail: 'wait', due_at: at(1, 21), status: 'open' }] : []),
        { id: 'fu:demo', kind: 'followup', applicant_id: 'demo08', fid: 'Ufdemo08', member: me, title: '面談のフォローの日です', detail: '3日後に連絡', due_at: at(0, 10, 0), draft_id: 'fu:demo', status: 'open' }],
      summaries: { demo03: { worry: '分割の回数と、毎月の支払い', temp: '前向き。家族に相談中', promise: '料金表を送る', msg_at: at(0, 12, 41) },
        demo10: { worry: '会社員を続けながらできるか', temp: '迷っている（時間）', promise: 'なし', msg_at: at(0, 9, 5) } },
      skills: [{ name: '日程変更したい', lv: 3, next: 0, pct: 100, used: 12, fixed: 1, teachers: 3 }, { name: '入室・接続', lv: 2, next: 3, pct: 85, used: 9, fixed: 1, teachers: 2 },
        { name: 'キャンセル・参加できない', lv: 2, next: 6, pct: 70, used: 5, fixed: 0, teachers: 1, need_ok: false }, { name: '面談のあとのフォロー', lv: 1, next: 9, pct: 10, used: 1, fixed: 0, teachers: 0 }],
      seeds: isAdmin() ? [{ name: '家族に相談したい', when: '「家族と相談します」と来たとき', sample: '◯◯様 もちろんです！ご家族に見ていただける資料もお送りしますね', count: 3, members: ['MIKA', 'RYO'] },
        { name: '支払いの不安', when: '「払えるか不安」と来たとき（借入れは勧めない）', sample: '◯◯様 不安なお気持ち、よく分かります。面談で一緒に考えましょう', count: 2, members: ['NAO'] }] : [],
      taught: { this_week: 3, last_week: 1, handled: 14 },
      tactics: [
        { key: 'noshow_nohearing', label: '面談の時間を過ぎた・ヒアリングも未', hint: '参加したか分からず、ヒアリングも出ていない。期限が無いので、お客様もこちらも動けない', saved: true, on: true, auto: false,
          name: '期限つきで、もう一度えらんでもらう', goal: 'あいまいなまま待たない。期限までに「受け直す／今回は見送る」を決めてもらう', text: TC1, days: 2, hour: 21, close: 'cancel', lv: 1, next: 7, used: 3 },
        { key: 'noshow', label: '面談の時間を過ぎた・参加したか分からない', hint: 'ヒアリングは出ているのに、面談の記録が無い（来なかったかも）', saved: true, on: true, auto: true,
          name: '参加できたかを1タップで聞く', goal: '来られなかった方に気まずさなく戻ってきてもらう。期限で締める', text: TC2, days: 2, hour: 21, close: 'cancel', lv: 3, next: 0, used: 21 },
        { key: 'hearing_late', label: '面談が24時間以内なのに、ヒアリングが未', hint: 'このままだと面談ができない。今日中の期限で背中を押す', saved: false, on: false, auto: false,
          name: '今日中の期限でヒアリングをお願いする', goal: '面談をムダにしない。間に合わなければ日程を変える',
          text: '◯◯様\n面談の前に、ヒアリングシートのご回答をお願いしております🙏\nあなたに合ったお話をするための大事なシートなので、{期限}までにご回答いただけますか？\n\n間に合わなさそうでしたら、遠慮なく日程の変更もできますので、ひとこと返してくださいね。', days: 0, hour: 21, close: 'hand', lv: 1 },
        { key: 'price_decline', label: '値段をお伝えしたら「難しそう」と返事', hint: '無職・パートの方に、面談の前に値段と規模感をお伝えした。それでも難しいと返ってきたので、お礼で気持ちよくしめくくる', saved: true, on: true, auto: false, deadline: false,
          name: 'お礼で気持ちよくしめくくる', goal: '正直に返してくれたことに感謝を返す。ドアは開けたまま、予約はこちらで締める', text: TC4, days: 0, hour: 21, close: 'cancel', lv: 1, next: 8, used: 2 }],
      talks: {
        Ufdemo13: [['out', -1, 18, 0, 'ご予約ありがとうございます！個別ロードマップ面談、楽しみにしています😊'], ['in', 0, 7, 33, 'どれくらい稼げるのか、目安を知りたいです！'],
          ['out', 0, 8, 50, '◯◯さん おはようございます！面談のお時間を有意義なものにするため、事前に1点だけ大切なご案内です。受講費用は、Lightプラン 125万円（税込）〜 となっております。それでも挑戦してみたい！というお気持ちがあれば、ぜひお話ししましょう'],
          ['in', 0, 12, 50, '費用感について、お返事ありがとうございます！予算と検討し、難しそうなのでキャンセルさせていただいてもよろしいでしょうか？直前になってしまいすみません。']].map(m => ({ dir: m[0], at: at(m[1], m[2], m[3]), text: m[4], kind: 'text' })),
        Ufdemo03: [['out', -1, 20, 0, 'ご予約ありがとうございます！明日20時からのロードマップ面談、Zoomでお待ちしています😊'], ['in', -1, 20, 12, 'よろしくお願いします！'], ['out', 0, 7, 30, '【本日20時】面談のご案内です。時間になったらこちらのリンクから入ってください'],
          ['in', 0, 12, 40, '今夜のZoom、スマホからでも入れますか？'], ['in', 0, 12, 41, '［スタンプ］', 'sticker']].map(m => ({ dir: m[0], at: at(m[1], m[2], m[3]), text: m[4], kind: m[5] || 'text' })),
        Ufdemo98: [['out', -2, 18, 0, '友だち追加ありがとうございます！無料セミナーのご案内です'], ['in', 0, 9, 15, 'はじめまして。いま海外に住んでいます'],
          ['in', 0, 9, 17, '海外在住なので、何か自分にできることがあるのでは？と思って登録しました。日本の仕事もしてみたいです']].map(m => ({ dir: m[0], at: at(m[1], m[2], m[3]), text: m[4], kind: 'text' })),
        Ufdemo97: [['out', -1, 20, 0, '本日のセミナーのアーカイブです。期間限定なので、お早めにご覧ください！'], ['in', 0, 7, 7, '◯◯さん、アーカイブ視聴中に眠ってしまいました。\n最後まで拝見できず、もう一度視聴させていただけましたら幸いです。\n\nとても素敵な働き方だなぁととても興味があります☺️']].map(m => ({ dir: m[0], at: at(m[1], m[2], m[3]), text: m[4], kind: 'text' })),
        Ufdemo10: [['in', 0, 9, 5, '分割だと月いくらになりますか？12回くらいを考えています']].map(m => ({ dir: m[0], at: at(m[1], m[2], m[3]), text: m[4], kind: 'text' }))
      }
    };
  }
  function demoApi(action, body) {
    if (action === 'line_inbox') return Promise.resolve(JSON.parse(JSON.stringify(LG.demo || (LG.demo = demoData(DEMO_D || {}, demoNow())))));
    if (action === 'line_decide') {
      const id = 'demo-lg-' + Math.random().toString(36).slice(2, 8); DEMO_REQ[id] = { t: Date.now(), kind: 'lg', choice: body.choice, text: body.text, fid: body.fid };
      if (body.choice === 'ask') return Promise.resolve({ ok: true, id });
      const dm = LG.demo, x = dm && dm.threads.find(y => y.fid === body.fid);   // 見本：送った文を「本物のトーク」にも足す（次の読み直しで入れ替わるのを見せる）
      if (x && /^(send|edit|direct)$/.test(body.choice)) { const tx = (body.choice === 'send' ? x.draft_text : body.text).split('◯◯').join('山田');
        (dm.talks[x.fid] = dm.talks[x.fid] || []).push({ dir: 'out', at: stamp(new Date()), text: tx, kind: 'text' }); x.flag = 'done'; x.draft_id = ''; x.done_note = '（見本）送りました'; }
      return Promise.resolve({ ok: true, id });
    }
    if (action === 'line_seed') return Promise.resolve({ ok: true, id: 'demo-sd' });
    if (action === 'line_tactic') return Promise.resolve({ ok: true, id: 'demo-tc' });   // 見本：どこにも入れない
    return null;
  }
  function demoRequest(q, id) {
    if (!q || q.kind !== 'lg') return null;
    if (q.choice === 'ask') {   // 見本：指示に「アーカイブ」があれば、資料タブの48時間のアーカイブで作り直したふり
      const arc = /アーカイブ/.test(q.text || '');
      return { ok: true, request: { id, status: 'done', result_title: 'AIが案を作り直しました', result_lines: JSON.stringify({ id: 'ai:' + q.fid + ':ask', skill: 'AIが考えた返事', plan: arc ? 'もう一度見たい・興味は強い｜48時間のうちに見てもらう｜アーカイブ→見終わったら面談へ' : 'ご連絡の気持ちを受けとめる｜指示どおりに返す｜次の一歩をそっと案内',
        text: arc ? '◯◯さん、ご連絡ありがとうございます😊\n眠ってしまうこと、ありますよね！気にしないでください。\n\nもう一度ご覧いただけるアーカイブをお送りしますね👇\nhttps://example.com/archive（見本）\n※開いてから48時間ご覧いただけます\n\n見終わったら、ぜひ感想を聞かせてください。気になったことがあれば、個別にお話しする時間もご用意できます！'
          : '◯◯さん、ご連絡ありがとうございます😊\n（見本：ここに、指示「' + String(q.text || '').slice(0, 30) + '」どおりの返事が入ります）' }) } };
    }
    const n = { send: '（見本）送りました', edit: '（見本）直した文を送りました', direct: '（見本）送りました', skip: '対応完了にしました', hand: '担当に任せました' }[q.choice];
    return { ok: true, request: { id, status: 'done', result_title: n, result_lines: '見本なので、どこにも送っていません' } };
  }

  // ---- 数字タブのいちばん下：教えた数（順位なし） ----
  function afterNum() {
    if (!on() || !LG.D || !LG.D.taught) return;
    const v = document.getElementById('v-num'); if (!v) return;
    const tk = LG.D.taught;
    v.insertAdjacentHTML('beforeend', '<div class="sec-h"><h2>LINE GO! で教えたこと</h2><span class="hint">比べるのは先週の自分</span></div><div class="lg-taught"><div><small>今週 教えた</small><b>' + (tk.this_week || 0) + '</b><span>回</span></div>' +
      '<div><small>先週</small><b>' + (tk.last_week || 0) + '</b><span>回</span></div><div><small>今週さばいた連絡</small><b>' + (tk.handled || 0) + '</b><span>通</span></div></div>');
  }

  window.LG = { ready, openFid, hearingCanAsk, hearingAsk, on, load, syncTab, todayBand, cardLink, hasPrep, prepLabel, prepPane, view, click, demoApi, demoRequest, afterNum, state: LG };
})();
