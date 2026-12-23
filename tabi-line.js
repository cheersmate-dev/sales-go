// 旅キャリの LINE（Sales GO!-026・2026-12-03）— LINE タブの上の「広告｜旅キャリ」の切り替えと、旅キャリ公式LINEの受信一覧・トーク（読むだけ）
// 受け口の tabi_line_inbox を使う。受け口の SGO_FEATURES の tabi_line が "read" のときだけ切り替えを出す（off なら LINE タブは今までと同じ）。
// 見せる人は受け口が決める（予約あり＝面談担当＋SHUHEY・YUSUKE／予約なし＝面談担当4人）。
// 段2（tabi_line が "send" のときだけ）：返信ボタンとAIの案。送るのは人が押したときだけ（自動では送らない）。夜でも止めない・止めるのは二重送信だけ（Sales GO!-018）。
//   送れなかったら赤で理由。自動の案内の前後10分は黄色の注意だけ（押せば送れる）。日時を書いた文に「日本時間」が無ければ、送る前に確かめる。
// 公開リポジトリなので、データも秘密の値もここに書かない。index.html の esc・api・hm などを使う。
(function () {
  'use strict';
  const SGTalk = window.SGTalk || { list: ms => (ms || []).slice(), ev: () => '', last: ms => (ms || [])[(ms || []).length - 1] };   // line-go.js が読めなかったときも落ちない
  const TL = { src: 'ad', D: null, err: '', loading: false, sel: '', showing: false, listY: 0, fil: 'all', sending: {}, res: {}, asking: {}, jst: null, dup: null, sent: {} };
  const STAGES = ['友だち', '一次予約', '一次面談', '二次面談', '成約'];
  const KEY = 'sgo_tl_src';
  try { if (sessionStorage.getItem(KEY) === 'tabi') TL.src = 'tabi'; } catch (e) {}
  const STAFF = { YUSUKE: 1, HIROE: 1, YURIE: 1, SAKI: 1 };   // 旅キャリの面談担当4人。ほかの担当（KAZUKI など）には切り替えも出さない（管理者は出す）
  const on = () => !!(D && D.features && (D.features.tabi_line === 'read' || D.features.tabi_line === 'send') && (DEMO || isAdmin() || STAFF[String((D.user && D.user.member) || '').toUpperCase()]));
  const canSend = () => !!(TL.D && TL.D.mode === 'send' && D.features.tabi_line === 'send');
  const waiting = () => ((TL.D && TL.D.threads) || []).filter(t => t.flag === 'wait' && !TL.sending[t.fid]);
  const JST_RE = /\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\/\d{1,2}|\d{1,2}\s*[:：]\s*\d{2}|\d{1,2}\s*時|午前|午後|明日|明後日|今夜|今晩|来週/;   // 受け口（sgo_tabi_line.py の JST_RE）と同じ
  const needsJst = s => JST_RE.test(String(s || '')) && String(s || '').indexOf('日本時間') < 0;
  const active = () => on() && TL.src === 'tabi';
  const th = fid => ((TL.D && TL.D.threads) || []).find(t => t.fid === fid);
  const when = s => { const d = parse(s); return d ? (String(s).slice(0, 10) === (D && D.today) ? hm(s) : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(s)) : ''; };
  const nm = t => t.line_name ? t.line_name + ' さん' : 'LINEの友だち';
  const unread = () => ((TL.D && TL.D.threads) || []).filter(t => +t.unread > 0).length;

  let readyDone; const readyP = new Promise(r => { readyDone = r; });   // 最初の読み込みが終わったら（Chatwork のリンク ?f= で開くとき・Sales GO!-060）
  const ready = () => readyP;
  async function load() {
    if (!on()) { TL.D = null; readyDone(); return; }
    if (TL.loading) return; TL.loading = true;
    try {
      const j = await api('tabi_line_inbox', isAdmin() && FM ? { who: FM } : {});
      if (!j || !j.ok) { TL.err = errMsg(j || {}); } else { TL.err = ''; TL.D = j; }
    } finally { TL.loading = false; readyDone(); }
    if (TAB === 'line' && window.LG) LG.view();
  }
  // 旅キャリの方のトークを開く（?f=<友だちID>・Sales GO!-060）。一覧に無ければ false（呼んだ側が面談カードを探す）
  function openFid(fid) {
    if (!on() || !TL.D || !th(fid)) return false;
    TL.src = 'tabi'; try { sessionStorage.setItem(KEY, TL.src); } catch (x) {}
    TL.sel = fid; TL.showing = true; TL.fil = 'all'; TL.jst = null;
    if (TAB !== 'line') showTab('line'); else if (window.LG) LG.view();   // 戻るは画面の「一覧」で（旅キャリのトークは履歴を積まない作りのまま）
    window.scrollTo(0, 0); return true;
  }
  // 面談カードの「トークを開く」（Sales GO!-069）。旅キャリの LINE が見られない人には UTAGE のトークだけ
  function cardLink(r, fid) {
    const u = ' href="' + esc(r.talk_url) + '" target="_blank" rel="noopener noreferrer">';
    if (!on()) return '<div class="act"><a class="go second" style="display:block;text-align:center;text-decoration:none"' + u + '💬 LINEトークを開く（1対1）</a></div>';
    return '<div class="act"><button type="button" class="go second" data-tl-card="' + esc(fid) + '">💬 旅キャリの LINE でこの方のトークを開く</button><div class="note"><a' + u + 'UTAGE（旅キャリ側）のトークで全文を見る</a></div></div>';
  }
  // トークのリンク → LINE の表示名（送る前に届く先を確かめる）。一覧にいなければ ''
  function nameOf(url) { const t = th(String(url || '').split('#')[1] || ''); return (t && t.line_name) || ''; }
  // この友だちの面談（面談カードのトークのリンクで結ぶ）。いくつかあれば新しいほう
  function meetOf(fid) {
    return ((D && D.meetings) || []).filter(m => m.project === '旅キャリ' && String(m.talk_url || '').endsWith('#' + fid)).sort((a, b) => String(a.start) < String(b.start) ? 1 : -1)[0] || null;
  }
  // 広告の方のトークを開くときは、切り替えを「広告」に戻す（LINE GO! の openFid から）
  function toAd() { TL.src = 'ad'; try { sessionStorage.setItem(KEY, TL.src); } catch (x) {} }

  function switcher() {
    if (!on()) return '';
    const n = canSend() ? waiting().length : unread();
    return '<div class="tl-sw" role="tablist" aria-label="どの公式LINEを見るか">' +
      [['ad', '広告'], ['tabi', '旅キャリ']].map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (TL.src === k) + '" data-tl-sw="' + k + '" class="' + (TL.src === k ? 'on' : '') + '">' + l +
        (k === 'tabi' && n ? '<span class="n">' + n + '</span>' : '') + '</button>').join('') + '</div>';
  }

  function view() {
    if (!TL.D) return TL.err ? '<div class="empty">' + esc(TL.err) + '</div>' : '<div class="gm-sk" aria-busy="true" aria-label="読み込み中"><i></i><i></i><i></i><i></i></div>';
    const every = TL.D.threads || [];
    if (!canSend()) TL.fil = 'all';
    const all = TL.fil === 'wait' ? every.filter(x => x.flag === 'wait' || TL.sending[x.fid] || x.fid === TL.sel) : every;
    if (!TL.sel && all[0] && window.innerWidth >= 1000) TL.sel = all[0].fid;
    const t = th(TL.sel);
    const items = all.length ? all.map(x => '<div class="lg-thw"><button type="button" class="lg-th' + (x.fid === TL.sel ? ' sel' : '') + '" data-tl-open="' + esc(x.fid) + '">' +
      '<span class="r1"><span class="nm">' + esc(nm(x)) + '</span><span class="tm">' + esc(when(x.last_at)) + '</span></span>' +
      '<span class="last">' + esc(lastText(x)) + '</span><span class="chips2">' + (x.booked ? '' : '<span class="lg-chip nobook">予約なし</span>') +
      flagChip(x) + '<span class="lg-chip ' + stCls(x.stage) + '">' + esc(x.stage || '友だち') + '</span>' + (+x.unread > 0 ? '<span class="lg-chip f-human">未読 ' + esc(x.unread) + '</span>' : '') +
      (x.member ? '<span class="lg-chip">担当 ' + esc(x.member) + '</span>' : '') + '</span></button></div>').join('')
      : '<div class="empty">' + (TL.fil === 'wait' ? '返事まちの旅キャリの連絡はありません 🎉' : 'いま見られる旅キャリの連絡はありません') + '</div>';
    const w = waiting().length;
    return (canSend() ? '<div class="tl-fil" role="group" aria-label="しぼりこみ">' + [['all', 'すべて ' + every.length], ['wait', '返事まち ' + w]].map(([k, l]) =>
        '<button type="button" data-tl-fil="' + k + '" aria-pressed="' + (TL.fil === k) + '" class="' + (TL.fil === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>'
      : '<div class="box info lg-readonly">旅キャリ公式LINEを<b>見るだけ</b>の段です。返信は UTAGE（旅キャリ側）のトークから。</div>') +
      '<div class="lg-talk' + (TL.showing ? ' showing' : '') + '"><section class="lg-list" aria-label="旅キャリの受信一覧">' + items + '</section>' +
      '<section class="lg-conv" aria-label="トーク">' + (t ? conv(t) : '<div class="empty">一覧から1人えらんでください</div>') + '</section>' +
      '<aside class="lg-side" aria-label="この方のいま">' + (t ? facts(t) : '') + '</aside></div>' +
      (TL.showing ? '<button type="button" class="lg-backfab" data-tl-back="1"><span aria-hidden="true">‹</span> 一覧にもどる</button>' : '') +
      '<div class="note lg-upd">旅キャリの一覧の更新 ' + esc(TL.D.updated_at ? mdt(TL.D.updated_at) : '未取得') + '（Mac mini が1〜2分おきに書き直します）</div>';
  }
  function flagChip(x) {
    if (!canSend()) return '';
    if (TL.sending[x.fid]) return '<span class="lg-chip f-human">送っています…</span>';
    if (TL.res[x.fid] && !TL.res[x.fid].ok) return '<span class="lg-chip tl-ng">⚠️ 送れませんでした</span>';
    return x.flag === 'wait' ? '<span class="lg-chip f-human">返事まち</span>' : '';
  }
  function stCls(s) { return s === '成約' ? 'f-done' : s === '友だち' || !s ? 'f-none' : 'lg-st-m'; }
  function lastText(x) { const m = SGTalk.last((TL.D.talks || {})[x.fid]); return !m ? '' : SGTalk.ev(m) || (m.dir === 'out' ? 'こちら：' : '') + m.text; }

  function steps(t) {
    const s = Math.max(0, STAGES.indexOf(t.stage || '友だち'));
    return '<ol class="lg-steps tl-steps" aria-label="この方の歩み">' + STAGES.map((n, i) => '<li class="' + (i < s ? 'done' : i === s ? 'cur' : '') + '"><span class="dot">' + (i < s ? '✓' : i + 1) + '</span>' + n + '</li>').join('') + '</ol>';
  }

  function conv(t) {
    const mt = meetOf(t.fid);
    let h = '<div class="lg-conv-h"><div class="r1"><button type="button" class="lg-back" data-tl-back="1" aria-label="一覧にもどる"><span aria-hidden="true">‹</span> 一覧</button><h2>' + esc(nm(t)) + '</h2>' +
      (mt ? '<button type="button" class="lg-card-go" data-go-meet="' + esc(mt.applicant_id) + '" data-from="line">面談カード <span aria-hidden="true">›</span></button>' : '') + '</div>' +
      (window.CaseAsk && D.features.tabi_case === 'on' ? CaseAsk.btn({ aid: mt ? mt.applicant_id : '', fid: t.fid, title: t.line_name || '' }, 'sm') : '') +
      '<div class="lg-stage-row">' + (t.booked ? '' : '<span class="lg-chip nobook">予約なし</span>') + '<span class="lg-chip ' + stCls(t.stage) + '">' + esc(t.stage || '友だち') + '</span></div>' + steps(t) + '</div>';
    const ms = SGTalk.list((TL.D.talks || {})[t.fid]).concat(TL.sent[t.fid] || []);
    if (ms.length) {
      let day = '';
      h += '<section class="lg-chat" aria-label="トーク"><div class="lg-chat-h"><b>トーク</b><span>最新' + ms.length + '通</span></div><div class="lg-chat-b" id="tlChat">' +
        ms.map(m => { const d = String(m.at).slice(0, 10), sep = d !== day ? '<div class="lg-day">' + esc(md(d)) + '</div>' : ''; day = d;
          if (SGTalk.ev(m)) return sep + '<div class="lg-ev">' + esc(hm(m.at)) + ' ' + esc(SGTalk.ev(m)) + '</div>';
          return sep + '<div class="lg-b ' + (m.dir === 'out' ? 'out' : 'in') + (m.kind !== 'text' ? ' k' : '') + (m.st ? ' tl-' + m.st : '') + '"><p>' + esc(m.text) + '</p><time>' + esc(m.st === 'wait' ? '送っています…' : m.st === 'ng' ? '送れませんでした' : hm(m.at)) + '</time></div>'; }).join('') +
        '</div>' + (t.talk_url ? '<a class="lg-utage" href="' + esc(t.talk_url) + '" target="_blank" rel="noopener noreferrer">' + (canSend() ? 'もっと前のやり取りは' : 'もっと前のやり取り・返信は') + ' UTAGE（旅キャリ側）のトークで</a>' : '') + '</section>';
    } else {
      h += '<div class="lg-msg"><div class="note">やり取りを読みこみ中です（1〜2分で出ます）</div>' + (t.talk_url ? '<a class="lg-utage" href="' + esc(t.talk_url) + '" target="_blank" rel="noopener noreferrer">UTAGE（旅キャリ側）のトークで見る</a>' : '') + '</div>';
    }
    return h + act(t);
  }

  // ---- 段2：返信ボタン・AIの案（送るのは人が押したときだけ） ----
  function act(t) {
    if (!canSend()) return '';
    const f = t.fid, r = TL.res[f];
    let h = '<section class="tl-act" aria-label="返信">';
    if (TL.sending[f]) return h + '<div class="result wait" aria-live="polite">送っています…（数秒〜1分ほど）。送れなかったときは、ここに赤で理由が出ます</div></section>';
    if (r) h += '<div class="result ' + (r.ok ? 'ok' : 'ng') + '" role="' + (r.ok ? 'status' : 'alert') + '">' + (r.ok ? '✓ ' : '⚠️ ') + '<b>' + esc(r.title) + '</b>' + (r.lines ? '\n' + esc(r.lines) : '') + '</div>' +
      (!r.ok && TL.dup && TL.dup.fid === f ? '<div class="lg-btns"><button type="button" class="go" data-tl-dup="go">トークを確かめたので送る</button></div>' : '');   // 二重送信の止めのあと、人が確かめて送る（Sales GO!-047）
    if (TL.jst && TL.jst.fid === f) return h + jstBox() + '</section>';
    if (t.auto_note) h += '<div class="box y tl-auto" role="note">⏰ ' + esc(t.auto_note) + '<small>注意だけです。このまま押しても送れます</small></div>';
    if (t.flag === 'wait' && t.draft_text) {
      const plan = String(t.draft_plan || '').split('｜').filter(Boolean);
      h += '<div class="lg-draft tl-draft"><div class="r1"><b>✨ AIの返事の案</b><span class="hint">お名前は ◯◯ のまま。送るときに入ります</span></div>' +
        (plan.length ? '<div class="lg-plan">' + plan.slice(0, 3).map((x, i) => '<div class="r"><small>' + ['相手の気持ち', 'ねらい', '流れ'][i] + '</small><span>' + esc(x) + '</span></div>').join('') + '</div>' : '') +
        '<textarea id="tlDraft" rows="6" maxlength="1000" aria-label="返事の案（直してから送れます）">' + esc(t.draft_text) + '</textarea>' +
        '<div class="lg-btns"><button type="button" class="go" data-tl-act="send">このまま送る</button><button type="button" class="go second" data-tl-act="edit">直して送る</button>' +
        '<button type="button" class="lg-done tl-done" data-tl-act="skip">✅ 対応完了（送らない）</button></div></div>';
    } else if (t.flag === 'wait') {
      h += '<div class="note tl-nodraft">AIの案はまだありません。下の「AIに指示」で作ってもらうか、直接返信で送れます</div>' +
        '<div class="lg-btns"><button type="button" class="lg-done tl-done" data-tl-act="skip">✅ 対応完了（送らない）</button></div>';
    }
    h += TL.asking[f]
      ? '<div class="lg-ask busy" aria-live="polite"><span class="lg-spin" aria-hidden="true"></span> AIが考えています…「' + esc(TL.asking[f]) + '」（30秒〜1分）</div>'
      : '<div class="lg-ask"><label for="tlAsk"><b>🗣 AIに指示</b><span>例「面談の候補を2つ出して」「やさしく、短く」</span></label><div class="r"><textarea id="tlAsk" rows="2" maxlength="300" placeholder="こう返して、と書く"></textarea></div>' +
        '<button type="button" class="go second" data-tl-ask="1">✨ AIに作り直してもらう</button></div>';
    h += '<label class="lg-direct"><span class="hint">直接返信（自分のことばで）</span><textarea id="tlDirect" rows="2" maxlength="1000" placeholder="お名前は ◯◯ と書けば、送るときに入ります"></textarea><button type="button" class="go" data-tl-act="direct">送る</button></label>';
    return h + '</section>';
  }
  function jstBox() {
    const j = TL.jst;
    return '<div class="box y tl-jst" role="alertdialog" aria-label="日本時間の確認"><b>🕘 「日本時間」が入っていません</b>' +
      '<p>日時が書いてあります。旅キャリの方は海外にいることがあるので、時刻には「日本時間」を添えるのがおすすめです。</p>' +
      '<blockquote>' + esc(j.text) + '</blockquote>' +
      '<div class="lg-btns"><button type="button" class="go second" data-tl-jst="back">もどって直す</button><button type="button" class="go" data-tl-jst="go">このまま送る（確かめました）</button></div></div>';
  }
  function textOf(f, choice) {
    const t = th(f) || {};
    if (choice === 'direct') return ((document.getElementById('tlDirect') || {}).value || '').trim();
    const v = (document.getElementById('tlDraft') || {}).value;
    return v == null ? String(t.draft_text || '').trim() : v.trim();
  }
  function press(choice) {
    const t = th(TL.sel); if (!t || TL.sending[t.fid]) return;
    let c = choice, text = '';
    if (c !== 'skip') {
      text = textOf(t.fid, c);
      if (c === 'send' && text !== String(t.draft_text || '').trim()) c = 'edit';   // 案を直してから「このまま送る」を押したら、直した文を送る
      if (!text) { nudge(c === 'direct' ? '#tlDirect' : '#tlDraft', '送る文を書いてください'); return; }
      if (needsJst(text)) { TL.jst = { fid: t.fid, choice: c, text }; LG.view(); return; }
    }
    decide(t.fid, c, text, false);
  }
  function dropWait(fid) { TL.sent[fid] = (TL.sent[fid] || []).filter(m => m.st !== 'wait'); }
  async function decide(fid, choice, text, ackJst, ackDup) {
    const t = th(fid); if (!t || TL.sending[fid]) return;
    const sends = choice !== 'skip';
    TL.jst = null; TL.dup = null; delete TL.res[fid];
    if (sends) { TL.sending[fid] = 1; (TL.sent[fid] = TL.sent[fid] || []).push({ dir: 'out', at: stamp(new Date()), text, kind: 'text', st: 'wait' }); }
    LG.view();
    const j = await api('tabi_line_decide', { client_id: cid('tl'), fid, choice, draft_id: t.draft_id || '', text: choice === 'send' ? '' : text, ack_jst: !!ackJst, ack_dup: !!ackDup });
    if (!j || !j.ok) {   // 受け付けられなかった：赤で理由を出し、書いた文は直接返信の欄に戻す
      delete TL.sending[fid]; dropWait(fid);
      TL.res[fid] = { ok: false, title: '送れませんでした', lines: errMsg(j || {}) };
      LG.view(); if (choice === 'direct') { const d = document.getElementById('tlDirect'); if (d) d.value = text; }
      return;
    }
    if (!sends) { t.flag = 'done'; TL.res[fid] = { ok: true, title: '対応完了にしました', lines: 'お客様には何も送っていません' }; LG.view(); }
    poll(j.id, q => {
      delete TL.sending[fid];
      const ok = q.status === 'done';
      const why = q.status === 'timeout' ? TIMEOUT_TEXT : (q.result_lines || '');
      TL.res[fid] = { ok, title: q.status === 'timeout' ? '結果が返ってきません' : (q.result_title || (ok ? '送りました' : '送れませんでした')), lines: why };
      (TL.sent[fid] || []).forEach(m => { if (m.st === 'wait') m.st = ok ? 'ok' : 'ng'; });
      if (ok) [t, th(fid)].forEach(x => { if (x) x.flag = 'done'; });
      else if (!ackDup && /二重に送らない/.test(q.result_title || '')) TL.dup = { fid, choice, text, ackJst };
      else if (choice === 'direct') setTimeout(() => { const d = document.getElementById('tlDirect'); if (d && !d.value) d.value = text; }, 0);
      if (!ok) toast(TL.res[fid].title + (why ? '（' + why.split('\n')[0] + '）' : ''));
      if (TAB === 'line') LG.view();
      setTimeout(load, 1500);
    });
  }
  async function ask(text) {
    const t = th(TL.sel); if (!t || TL.asking[t.fid]) return;
    const fid = t.fid;
    TL.asking[fid] = text.slice(0, 40); LG.view();
    const j = await api('tabi_line_decide', { client_id: cid('tl'), fid, choice: 'ask', draft_id: t.draft_id || '', text });
    if (!j || !j.ok) { delete TL.asking[fid]; LG.view(); const a = document.getElementById('tlAsk'); if (a) a.value = text; toast(errMsg(j || {})); return; }
    poll(j.id, q => {
      delete TL.asking[fid];
      if (q.status === 'done') {
        let r = {}; try { r = JSON.parse(q.result_lines || '{}'); } catch (e) {}
        if (r.text) [t, th(fid)].forEach(x => { if (x) Object.assign(x, { draft_id: r.id, draft_text: r.text, draft_plan: r.plan || '', flag: 'wait' }); });
        toast('AIが案を作り直しました ✨ 確かめて送ってください');
      } else toast(q.status === 'timeout' ? TIMEOUT_TEXT : (q.result_title || '作り直せませんでした') + (q.result_lines ? '（' + q.result_lines + '）' : ''));
      if (TAB === 'line') LG.view();
    });
  }

  function facts(t) {
    const row = (i, k, v, n) => '<div class="lg-fact"><i>' + i + '</i><div><small>' + k + '</small><b>' + esc(v || '—') + '</b>' + (n ? '<span>' + esc(n) + '</span>' : '') + '</div></div>';
    return '<div class="lg-facts tl-facts"><h3>この方の いま</h3>' +
      row('段', 'いまの段', t.stage || '友だち', t.next_at ? '次の一次面談 ' + mdt(t.next_at) : '') +
      row('担', '面談担当', t.member || (t.booked ? '確認中' : 'まだ決まっていません'), t.member ? '参加URLの Zoom で判定' : '') +
      row('ア', 'アポインター', t.appointer || '—', t.appointer ? '登録経路「個別URL」' : '') +
      '<div class="note">旅キャリの予約・キャンセル・日程変更は、面談タブの旅キャリの面談カードから' + (canSend() ? '' : '（このタブは見るだけ）') + '</div></div>';
  }

  function click(e) {
    const t = e.target;
    const sw = t.closest('[data-tl-sw]');
    if (sw) { TL.src = sw.dataset.tlSw === 'tabi' ? 'tabi' : 'ad'; try { sessionStorage.setItem(KEY, TL.src); } catch (x) {} if (TL.src === 'tabi' && !TL.D) load(); if (window.LG) LG.view(); return true; }
    const cd = t.closest('[data-tl-card]');
    if (cd) { (async () => { if (!TL.D) await load(); if (!openFid(cd.dataset.tlCard)) toast('旅キャリの一覧（最近30日に動いた方）にいません。下の「UTAGE（旅キャリ側）のトーク」から開いてください', 'warn', 6000); })(); return true; }
    const op = t.closest('[data-tl-open]');
    if (op) { if (!TL.showing) TL.listY = window.scrollY; TL.sel = op.dataset.tlOpen; TL.showing = true; TL.jst = null; if (window.LG) LG.view(); window.scrollTo(0, 0); return true; }
    const fl = t.closest('[data-tl-fil]'); if (fl) { TL.fil = fl.dataset.tlFil === 'wait' ? 'wait' : 'all'; LG.view(); return true; }
    const ac = t.closest('[data-tl-act]'); if (ac) { press(ac.dataset.tlAct); return true; }
    if (t.closest('[data-tl-dup]')) { const d = TL.dup; if (d) decide(d.fid, d.choice, d.text, d.ackJst, true); return true; }
    const jb = t.closest('[data-tl-jst]'); if (jb) { const j = TL.jst; if (!j) return true; if (jb.dataset.tlJst === 'go') decide(j.fid, j.choice, j.text, true); else { TL.jst = null; LG.view(); const d = document.getElementById(j.choice === 'direct' ? 'tlDirect' : 'tlDraft'); if (d) { d.value = j.text; d.focus(); } } return true; }
    if (t.closest('[data-tl-ask]')) { const v = ((document.getElementById('tlAsk') || {}).value || '').trim(); if (!v) { nudge('#tlAsk', 'AIへの指示を書いてください'); return true; } ask(v); return true; }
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
    if (D.features.tabi_line === 'send') {   // 段2の見本：返事まち・AIの案・自動の案内の注意
      Object.assign(threads[0], { flag: 'wait', draft_id: 'tl:Tfdemo1:demo', draft_plan: '当日の参加方法が不安｜安心して参加してもらう｜スマホでOK→Zoomの入り方→明日20時（日本時間）にお待ちしています',
        draft_text: '◯◯さん、ご連絡ありがとうございます😊\nはい、スマホからでも大丈夫です！\nZoomのアプリを入れておくと、当日はリンクを押すだけで入れます。\n\n明日20時（日本時間）にお待ちしていますね✈️',
        auto_note: 'いま自動の案内が出たところです（予約直後の案内・12:35）。重ならないか確かめてから送ってください' });
      Object.assign(threads[1], { flag: 'wait', draft_id: 'tl:Tfdemo2:demo', draft_plan: '何から始めればいいか知りたい｜まず面談で話を聞いてもらう｜興味を受けとめる→面談の案内',
        draft_text: '◯◯さん、ご連絡ありがとうございます！\n海外を回りながら働く方、旅キャリにはたくさんいます🌏\n\n最初の一歩として、30分の無料面談で今の状況をお聞きしています。明日の20時はいかがですか？' });
    }
    return { ok: true, mode: D.features.tabi_line === 'send' ? 'send' : 'read', now: at(0, 13), updated_at: at(0, 12, 59), threads,
      talks: {
        Tfdemo1: k([['out', -1, 19, 0, '友だち追加ありがとうございます！旅をしながら働く「旅キャリ」のご案内です✈️'], ['in', -1, 19, 30, '面談の予約をしました！よろしくお願いします'],
          ['out', 0, 9, 0, 'ご予約ありがとうございます！明日20時からの面談、Zoomでお待ちしています😊'], ['in', 0, 12, 40, '当日はスマホからでも参加できますか？']]),
        Tfdemo2: k([['out', -1, 10, 0, '友だち追加ありがとうございます！'], ['out', -1, 10, 0, '', 'richmenuswitch'], ['in', -1, 10, 0, '［メッセージ］', 'follow'], ['in', 0, 11, 5, '海外を回りながらできる仕事に興味があります。まず何をすればいいですか？']]),
        Tfdemo3: k([['out', 0, 9, 0, '二次面談の日程のご案内です'], ['in', 0, 9, 30, '［スタンプ］', 'sticker']])
      } };
  }
  function demoApi(action, body) {
    if (action === 'tabi_line_inbox') return Promise.resolve(JSON.parse(JSON.stringify(TL.demo || (TL.demo = demoData(demoNow())))));
    if (action === 'tabi_line_decide') {   // 見本：どこにも送らない。本文に「失敗」があれば送れなかったふり（赤い理由の見本）
      const id = 'tl-demo-' + Date.now();
      DEMO_REQ[id] = { t: Date.now(), kind: 'tl', fid: body.fid, choice: body.choice, text: body.text || '', ack: body.ack_jst };
      return Promise.resolve({ ok: true, id });
    }
    return null;
  }
  function demoRequest(q, id) {
    if (q.choice === 'ask') return { ok: true, request: { id, status: 'done', result_title: 'AIが案を作り直しました', result_lines: JSON.stringify({ id: 'tl:' + q.fid + ':ask', plan: 'ご連絡の気持ちを受けとめる｜指示どおりに返す｜次の一歩をそっと案内',
      text: '◯◯さん、ご連絡ありがとうございます😊\n（見本：ここに、指示「' + String(q.text).slice(0, 30) + '」どおりの返事が入ります）' }) } };
    if (q.choice === 'skip') return { ok: true, request: { id, status: 'done', result_title: '対応完了にしました', result_lines: 'お客様には何も送っていません' } };
    if (/失敗/.test(q.text)) return { ok: true, request: { id, status: 'error', result_title: '送れませんでした', result_lines: 'HTTP 400（friend_blocked）：この方にブロックされているため送れません（見本）' } };
    return { ok: true, request: { id, status: 'done', result_title: '（見本）送りました', result_lines: '見本なので、どこにも送っていません\nこの方のトークを既読にしました' } };
  }

  window.TL = { ready, openFid, cardLink, nameOf, toAd, on, active, canSend, needsJst, load, switcher, view, click, demoApi, demoRequest, state: TL };
})();
