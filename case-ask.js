// この方についてAIに聞く（Sales GO!-022・2026-12-02 SHUHEY「案件を開いたまま、この人どんな感じ？ アーカイブのリマインドって送られる？ を聞きたい」）
// 面談カードと LINE のトークに「🤖 この方についてAIに聞く」を出す。押すと下から出る画面で質問できる（声でもOK）。
// 受け口の case_ask に {q, fid, applicant_id, hist} を送り、Mac mini の受付役が事実（予約・LINE・UTAGE の配信予定など）と
// 仕組みの説明を AI に渡して答える。答えるだけで、送る・止める・キャンセルはしない。受け口の SGO_FEATURES の case_ask が on のときだけ出す。
// index.html の api・poll・cid・openSheet・esc・toast・D・DEMO を使う。公開リポジトリなので、データも秘密の値もここに書かない。
(function () {
  'use strict';
  const S = { key: '', ref: null, chats: {}, busy: false };
  const CHIPS = ['いまどんな状態？', 'このあと自動で届くLINEは？', 'アーカイブのリマインドは送られる？', '次に何をすればいい？'];
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const on = () => { try { return !!(D && D.features && D.features.case_ask === 'on'); } catch (e) { return false; } };   // D は index.html の let（window には乗らない）
  const fidOfUrl = u => { const m = String(u || '').match(/#([A-Za-z0-9_-]{6,})$/); return m ? m[1] : ''; };

  // ボタン（面談カード・トークの見出しから呼ぶ）。ref＝{aid, fid, title}
  function btn(ref, cls) {
    if (!on() || !ref || (!ref.aid && !ref.fid)) return '';
    return '<button type="button" class="ca-btn' + (cls ? ' ' + cls : '') + '" data-case-ask="1" data-aid="' + esc(ref.aid || '') + '" data-fid="' + esc(ref.fid || '') +
      '" data-title="' + esc(ref.title || '') + '"><span aria-hidden="true">🤖</span> この方についてAIに聞く</button>';
  }
  const cardBtn = r => btn({ aid: r.applicant_id, fid: fidOfUrl(r.talk_url), title: r.kind === 'tabi2' ? '' : (r.name || '') });

  function open(ref) {
    S.ref = ref; S.key = ref.fid || ref.aid;
    const msgs = S.chats[S.key] || (S.chats[S.key] = []);
    const who = ref.title ? esc(ref.title) + ' さん' : 'この方';
    openSheet('<div class="botwrap ca-wrap"><div class="sh-top"><h3>🤖 ' + who + 'についてAIに聞く</h3><button class="x" type="button" data-close>閉じる</button></div>' +
      '<div class="intro">この方の予約・LINEのやり取り・UTAGEの配信予定と、Sales GO! の裏の仕組みを読んで答えます。<b>答えるだけ</b>で、送ったり止めたりはしません。</div>' +
      '<div class="qchips">' + CHIPS.map((q, i) => '<button type="button" data-ca-chip="' + i + '">' + esc(q) + '</button>').join('') + '</div>' +
      '<div class="chat" id="caChat"></div>' +
      '<div class="ask ca-ask"><textarea id="caQ" maxlength="300" placeholder="例：アーカイブのリマインドって送られる？"></textarea>' +
      (SR ? '<button type="button" class="ca-mic" data-ca-mic="1" aria-label="声で聞く">🎤</button>' : '') +
      '<button class="go" type="button" data-ca-send="1">聞く</button></div></div>', 'case');
    draw();
    if (!msgs.length) { const t = $('#caQ'); if (t && window.innerWidth >= 1000) t.focus(); }
  }

  function draw() {
    const c = $('#caChat'); if (!c) return;
    const msgs = S.chats[S.key] || [];
    c.innerHTML = msgs.length ? msgs.map((m, i) => {
      if (m.who === 'me') return '<div class="bub me">' + esc(m.text) + '</div>';
      if (m.state === 'wait') return '<div class="bub bot wait"><span class="ca-dots" aria-hidden="true"><i></i><i></i><i></i></span> 調べています…（予約・LINE・UTAGEの予定を読むので20秒〜1分）</div>';
      if (m.state === 'ng') return '<div class="bub bot ng">' + esc(m.text) + '<button class="linkbtn" type="button" data-ca-retry="' + i + '" style="display:block">もう一度聞く</button></div>';
      return '<div class="bub bot">' + esc(m.text) + (m.src && m.src.length ? '<span class="src">根拠：' + esc(m.src.join('・')) + '</span>' : '') +
        '<div class="disc">AI の答えです。大事なことは UTAGE のトークやシナリオの画面でも確かめてください。</div></div>';
    }).join('') : '<div class="ca-empty">上のボタンを押すか、下に質問を書いてください 👇</div>';
    const sh = $('#sheet'); if (sh) sh.scrollTop = sh.scrollHeight;
  }

  function hist() {   // これまでの質問と答え（同じ方・新しい3つ）。続けて聞けるように
    const out = [], ms = S.chats[S.key] || [];
    for (let i = 0; i < ms.length - 1; i++) if (ms[i].who === 'me' && ms[i + 1].who === 'bot' && !ms[i + 1].state) out.push({ q: ms[i].text, a: ms[i + 1].text });
    return out.slice(-3);
  }

  async function ask(q, retryAt) {
    if (S.busy) { toast('いま答えを待っています。少しだけお待ちください'); return; }
    const ms = S.chats[S.key] || (S.chats[S.key] = []);
    if (typeof retryAt === 'number') ms.splice(retryAt, 1); else ms.push({ who: 'me', text: q });
    const slot = { who: 'bot', state: 'wait' }; ms.push(slot); S.busy = true; draw();
    const key = S.key, ref = S.ref;
    const fail = text => { slot.state = 'ng'; slot.text = text; S.busy = false; if (S.key === key) draw(); };
    const j = DEMO ? { ok: true, id: 'demo' } : await api('case_ask', { client_id: cid('ca'), q, fid: ref.fid || '', applicant_id: ref.aid || '', hist: hist() });
    if (!j.ok) { fail(errMsg(j)); return; }
    const done = r => {
      if (r.status === 'done' && r.answer) { slot.state = ''; slot.text = r.answer; slot.src = r.sources || []; S.busy = false; if (S.key === key) draw(); }
      else fail(r.status === 'timeout' ? '答えが返ってきませんでした（3分）。Mac mini が混んでいるかもしれません。少し待ってもう一度聞いてください。'
        : (r.result_lines || '答えられませんでした。') + '\n聞き方を変えて、もう一度どうぞ');
    };
    if (DEMO) { setTimeout(() => done(demoAnswer(q)), 1400); return; }
    poll(j.id, done);
  }

  function demoAnswer(q) {
    if (/アーカイブ|リマインド|自動/.test(q)) return { status: 'done', answer: 'はい、送られる予定です。\nこの方は「実現セミナー」のシナリオに入っていて、明日 20:00 に「アーカイブ公開のお知らせ（48時間）」が自動で届きます。\nいまの「拝聴いたします」への返事は、自動では返りません（人が見る になっています）。\n次の一歩：ひとこと「ぜひご覧ください」と返しておくと安心です。', sources: ['UTAGEの配信予定', 'LINEのトーク'] };
    return { status: 'done', answer: '前向きです。\nセミナーのあと「拝聴いたします」と返事があり、面談の予約はまだありません。\n次の一歩：アーカイブが届いた翌日に、面談の候補を2つ送るのがおすすめです。', sources: ['LINEのトーク', '予約の一覧'] };
  }

  function mic(b) {
    if (!SR) return;
    const r = new SR(); r.lang = 'ja-JP'; r.interimResults = false;
    b.classList.add('on'); r.onresult = e => { const t = $('#caQ'); if (t) t.value = (t.value ? t.value + ' ' : '') + e.results[0][0].transcript; };
    r.onend = () => b.classList.remove('on'); r.onerror = () => b.classList.remove('on'); try { r.start(); } catch (e) { b.classList.remove('on'); }
  }

  document.addEventListener('click', e => {
    const t = e.target;
    const b = t.closest('[data-case-ask]');
    if (b) { e.stopPropagation(); open({ aid: b.dataset.aid, fid: b.dataset.fid, title: b.dataset.title }); return; }
    if (!$('#caChat')) return;
    const ch = t.closest('[data-ca-chip]'); if (ch) { ask(CHIPS[+ch.dataset.caChip]); return; }
    if (t.closest('[data-ca-send]')) { const q = $('#caQ'); const v = q ? q.value.trim() : ''; if (!v) { nudge(q, '質問を書いてください'); return; } q.value = ''; ask(v); return; }
    const rt = t.closest('[data-ca-retry]'); if (rt) { const i = +rt.dataset.caRetry, ms = S.chats[S.key] || []; const q = ms[i - 1] && ms[i - 1].text; if (q) ask(q, i); return; }
    const mc = t.closest('[data-ca-mic]'); if (mc) mic(mc);
  }, true);
  document.addEventListener('keydown', e => {   // Ctrl/⌘＋Enter で聞く
    if (e.target && e.target.id === 'caQ' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); const v = e.target.value.trim(); if (v) { e.target.value = ''; ask(v); } }
  });

  window.CaseAsk = { on, btn, cardBtn, open };
})();
