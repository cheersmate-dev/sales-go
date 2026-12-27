// 面談の録画を出す・リクエスト式のフィードバック（Sales GO!-046・2026-12-09）
// SHUHEY「Sales GOに動画をアップロードする仕組み」「フィードバックの仕組み」「フィードバック動画をSales GOの中で（今はLoom）」
// - 面談カード：「🎬 録画を出す」→ 8MB ずつ中継（/rec）へ。中継が Dropbox の専用箱へつなぐ。名前（日付・お客様・担当）は自動
// - 動画タブ・面談タブのいちばん上：「🎬 録画・文字起こしを出す」→ だれの面談かを選ぶ → ファイルを選ぶ（GB-20261227-0108・SHUHEY 12/27「押してから、だれの面談だったかを選べる方が分かりやすい」）
// - 動画タブ：「提出したて」（夜の取り込みを待たずに見られる）と「🙋 フィードバック」（聞きたい場面のリクエストとコーチの答え）
// - 過去の商談の動画の下：「🙋 この場面を聞きたい」（いま再生している秒が入る）
// - コーチ（YUSUKE先生など）：答えをことばで、または「🎥 画面と声で撮る」（パソコン）・「カメラで撮る」（スマホ）で返す。Loom はいらない
// index.html の api・openSheet・closeSheet・esc・toast・errMsg・D・DEMO・KEY・RELAY・$ と past-meetings.js の PM を使う。
// 公開リポジトリなので、お客様の名前・データ・秘密の値はここに書かない（見本は架空）。
(function () {
  'use strict';
  const CHUNK = 8 * 1024 * 1024, REC_MAX = 4 * 1024 * 1024 * 1024, FB_MAX = 1024 * 1024 * 1024;
  const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', vtt: 'text/vtt', txt: 'text/plain', srt: 'application/x-subrip' };   // 文字起こしも（SHUHEY 12/9）
  const isText = t => /^text\/|subrip/.test(String(t || ''));
  const S = { recs: {}, fresh: null, fb: null, coach: false, ready: true, up: null, loading: false, rec: null, busy: false, q: '', picked: false };
  const typeOf = f => { const ext = (String(f.name || '').split('.').pop() || '').toLowerCase(); if (ext === 'vtt' || ext === 'srt') return TYPES[ext];   // 端末によって vtt が text/plain や空で来る
    const t = String(f.type || '').toLowerCase(); if (Object.values(TYPES).includes(t)) return t; if (t === 'audio/x-m4a') return 'audio/mp4';
    return TYPES[(String(f.name || '').split('.').pop() || '').toLowerCase()] || ''; };
  const mb = n => n >= 1024 * 1024 * 1024 ? (n / 1024 / 1024 / 1024).toFixed(1) + 'GB' : Math.max(1, Math.round(n / 1024 / 1024)) + 'MB';
  const clock = n => { n = Math.floor(+n || 0); const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), x = n % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const md = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Number(m[2]) + '/' + Number(m[3]) : ''; };
  const ago = t => { const d = Math.floor(Date.now() / 1000) - t; return d < 3600 ? Math.max(1, Math.floor(d / 60)) + '分前' : d < 86400 ? Math.floor(d / 3600) + '時間前' : Math.floor(d / 86400) + '日前'; };
  const top = t => '<div class="sh-top"><h3>' + t + '</h3><button class="x" type="button" data-close>閉じる</button></div>';
  const isDemo = () => typeof DEMO !== 'undefined' && !!DEMO;   // index.html の本体はこのあとで読まれるので、使うときに見る
  const call = (a, b) => isDemo() ? demo(a, b || {}) : api(a, b || {});
  const pastOf = r => r && (r.past === '1' || r.report === 'needed' || r.report === 'done' || (typeof parse === 'function' && parse(r.start) && parse(r.start) <= new Date()));

  // ---- 送る（8MB ずつ・かけらごとに3回までやり直す・途中で止まったら「続きから」） ----
  async function upload(file, kind, meta, onPct) {
    const type = typeOf(file), size = file.size, n = Math.ceil(size / CHUNK);
    const u = S.up && S.up.file === file && S.up.kind === kind ? S.up : (S.up = { file, kind, id: '', got: 0 });
    for (let i = u.got; i < n; i++) {
      const part = file.slice(i * CHUNK, Math.min(size, (i + 1) * CHUNK));
      let j = null;
      for (let t = 0; t < 3 && !(j && j.ok); t++) {
        if (t) await new Promise(r => setTimeout(r, 1500 * t));
        if (isDemo()) { await new Promise(r => setTimeout(r, 120)); j = { ok: true, id: u.id || 'demo' + Date.now().toString(16).padStart(28, '0'), got: i + 1, done: i === n - 1 }; break; }
        const q = `?kind=${kind}&i=${i}&n=${n}&size=${size}&type=${encodeURIComponent(type)}${u.id ? '&id=' + u.id : ''}`;
        const h = { 'X-SG-Key': String(typeof KEY !== 'undefined' ? KEY : '') };
        if (i === 0 && meta) h['X-SG-Meta'] = encodeURIComponent(JSON.stringify(meta));
        try { const r = await fetch(RELAY.replace(/\/$/, '') + '/rec' + q, { method: 'POST', headers: h, body: part }); j = await r.json().catch(() => ({ ok: false })); j._st = r.status; }
        catch (e) { j = { ok: false, error: '通信が切れました' }; }
        if (j && !j.ok && j._st && j._st < 500 && j._st !== 409) break;   // 中継が理由を返した（やり直しても同じ）
        if (j && !j.ok && j._st === 409 && j.got >= 0) { u.got = j.got; i = j.got - 1; j = { ok: true, id: u.id, got: u.got, skip: true }; break; }
      }
      if (!j || !j.ok) { S.up = u; throw Object.assign(new Error('up'), { why: (j && j.error) || '送れませんでした' }); }
      if (j.skip) continue;
      u.id = j.id; u.got = j.got || i + 1;
      onPct && onPct(Math.min(100, Math.floor(u.got / n * 100)));
    }
    S.up = null;
    return u.id;
  }

  // ---- 面談カード ----
  function cardBtn(r) {
    if (!r || !r.applicant_id || r.kind === 'tabi2' && !r.name || !pastOf(r)) return '';
    const got = S.recs[r.applicant_id];
    const n = got ? got.filter(x => x.status !== 'up').length : 0;
    return '<div class="act"><button class="go second" type="button" data-rec-up="' + esc(r.applicant_id) + '">🎬 ' + (n ? '録画・文字起こし（' + n + '）を見る・足す' : '録画・文字起こしを出す（Zoom のファイルをそのまま）') + '</button></div>';
  }
  // ---- 入口：先に押して、だれの面談かを選ぶ（GB-20261227-0108） ----
  function entry() {
    return '<div class="rec-entry"><button class="go" type="button" data-rec-pick>🎬 録画・文字起こしを出す</button><div class="note">だれの面談かを選んで、ファイルを出します。</div></div>';
  }
  const pickRows = () => (typeof rowsAll === 'function' ? rowsAll() : []).filter(r => r && r.applicant_id && !(r.kind === 'tabi2' && !r.name) && pastOf(r) && !(parse(r.start) > nowD()))   // 先の日付のキャンセルは出さない
    .sort((a, b) => String(b.start).localeCompare(String(a.start)));
  function pickList() {
    const all = pickRows(), q = S.q.trim().toLowerCase();
    const rows = all.filter(r => !q || (custName(r) + ' ' + (r.member || '') + ' ' + md(r.start) + ' ' + (r.project || '')).toLowerCase().includes(q));
    if (!all.length) return '<div class="empty">始まった面談がまだありません。面談が始まると、ここに出ます。</div>';
    if (!rows.length) return '<div class="empty">見つかりません。名前を短くしてさがしてみてください。</div>';
    const row = r => { const got = (S.recs[r.applicant_id] || []).filter(x => x.status !== 'up'), v = got.some(x => !x.text), w = got.some(x => x.text);   // 録画と文字起こしは分けて出す（片方の出し忘れに気づける）
      return '<button type="button" class="mc" data-rec-up="' + esc(r.applicant_id) + '" data-rec-from="pick"><span class="t">' + esc(md(r.start)) + '</span><span><span class="nm">' + custName(r) + '</span><span class="sb" style="display:block">' + esc(r.project || '') + '・担当 ' + esc(r.member || '未確認') + '</span></span><span class="go-r">' + (v || w ? (v ? '✓録画' : '録画まだ') + '<br>' + (w ? '✓文字' : '文字まだ') : '選ぶ') + '</span></button>'; };
    return rows.map(row).join('');
  }
  function drawPick() {
    openSheet(top('🎬 だれの面談の録画ですか？') + (pickRows().length > 6 ? '<input type="search" class="rec-q" data-rec-q placeholder="お客様の名前・日付でさがす" aria-label="面談をさがす" autocomplete="off" value="' + esc(S.q) + '">' : '') +
      '<div id="recPickL">' + pickList() + '</div><div class="note">新しい順に、14日前までの面談が出ます。それより前の録画は、今までどおり Dropbox のファイルリクエストで出してください。</div>', 'recpick');
  }
  async function openPick() {
    if (S.busy) { drawRec('', true); return; }
    S.q = ''; drawPick();
    const j = await call('rec_list', {});   // 出したことがある面談に「✓ 出した」を付ける（読めなくても選べる）
    if (!j.ok) return;
    const by = {}; (j.recs || []).forEach(x => { if (x.case) (by[x.case] = by[x.case] || []).push(x); });
    Object.assign(S.recs, by);
    const l = $('#recPickL'); if (l && $('#sheet').dataset.kind === 'recpick') l.innerHTML = pickList();
  }
  async function openRec(id, picked) {
    if (S.busy) { toast('いま送っています。終わってから次の面談を選んでください'); drawRec('', true); return; }
    const r = typeof meetingById === 'function' ? meetingById(id) : null;
    if (!r) return;
    S.rec = r; S.picked = !!picked;
    openSheet(top('🎬 面談の録画') + '<div class="note">読み込んでいます…</div>', 'rec');
    const j = await call('rec_list', { case: id });
    if (j.ok) { S.recs[id] = j.recs || []; S.ready = j.ready !== false; }
    if (S.rec !== r || S.busy || $('#sheet').dataset.kind !== 'rec' || !$('#sheet').classList.contains('on')) return;   // 読んでいる間に閉じた・別の面談を選んだ
    drawRec(j.ok ? '' : errMsg(j));
  }
  function drawRec(err, busy) {
    const r = S.rec; if (!r) return;
    const list = S.recs[r.applicant_id] || [];
    let h = top('🎬 面談の録画') + '<div class="rec-who"><b>' + custName(r) + '</b><small>' + esc(md(r.start)) + '・担当 ' + esc(r.member || '') + '</small>' + (S.picked && !busy ? '<button type="button" class="rec-back" data-rec-pick>‹ 面談を選び直す</button>' : '') + '</div>';
    if (err) h += '<div class="box y">' + esc(err) + '</div>';
    if (!S.ready) h += '<div class="box y">録画の置き場の準備がまだです。もうしばらくは、今までどおり Dropbox のファイルリクエストで出してください。</div>';
    h += list.filter(x => x.status !== 'up').map(x => '<div class="rec-item"><span>' + (x.text ? '📝 ' : '🎬 ') + esc(md(x.date)) + (x.text ? ' の文字起こし' : ' の録画') + '<small>' + mb(x.mb * 1024 * 1024) + '・' + esc(x.by) + '・' + ago(x.at) + '</small></span>' +
      (x.status === 'moved' ? '<small class="rec-st">担当の受け皿へ移しました（過去の商談に出ます）</small>' : '<button type="button" class="go second" data-rec-play="' + esc(x.id) + '">見る</button>') + '</div>').join('');
    if (S.up && S.up.kind === 'rec' && S.up.caseId === r.applicant_id && !busy) h += '<div class="box y">送るのが途中で止まりました（' + Math.round(S.up.got * CHUNK / S.up.file.size * 100) + '%まで）。<button type="button" class="go" data-rec-resume style="margin-top:8px">続きから送る</button></div>';
    if (S.ready) h += busy ? '<div class="rec-bar"><i id="recPct" style="width:0%"></i></div><div class="note" id="recPctT">送っています… 0%（大きい録画は数分かかります。画面を閉じないでください）</div>'
      : '<label class="go rec-pick"><input type="file" multiple accept="video/*,.mp4,.mov,.m4v,.webm,.m4a,.mp3,.vtt,.txt,.srt" data-rec-file hidden>📁 録画・文字起こしを選んで出す</label>' +
        '<div class="note">Zoom の録画（mp4）と文字起こし（vtt・txt）を、いっしょに選べます（録画は4GBまで）。名前は「日付_お客様_録画」「日付_お客様_文字起こし」に自動でそろえて、担当の Dropbox のフォルダ（例：10_HIROE_ZOOM）に入ります（毎晩3時）。出した録画は、すぐここと「動画」タブの「提出したて」で見られます。目次と解説は、翌朝の取り込みのあとにつきます。</div>';
    h += '<div class="note">お客様の顔と声が映る大切な記録です。社外の人に見せたり、画面を撮って送ったりしないでください。</div>';
    openSheet(h, 'rec');
  }
  async function sendRecs(files) {   // 録画と文字起こしを続けて送る
    if (S.busy) return;
    for (const f of files) { const ok = await sendRec(f, files.length > 1); if (!ok) return; }
  }
  async function sendRec(file, many) {
    const r = S.rec; if (!r || !file || S.busy) return false;
    const type = typeOf(file);
    if (!type) { toast('録画は MP4・MOV・WebM、文字起こしは VTT・TXT を選んでください（' + (file.name || '') + '）'); return false; }
    if (file.size > (isText(type) ? 50 * 1024 * 1024 : REC_MAX)) { toast((isText(type) ? '文字起こしは50MB' : '録画は4GB') + 'までです（いま' + mb(file.size) + '）'); return false; }
    const start = String(r.start || '').slice(0, 10);
    const meta = { case: r.applicant_id, date: /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : '', name: r.kind === 'tabi2' ? (r.name || r.insta || '') : (r.name || ''), member: r.member || '', cat: r.project === '旅キャリ' ? '旅キャリ' : '広告経由' };
    S.busy = true;   // 送っている間は、ほかの面談に切り替えない（2つ目のファイルが別の人に付くのを防ぐ）
    drawRec('', true);
    try {
      await upload(file, 'rec', meta, p => { const b = $('#recPct'), t = $('#recPctT'); if (b) b.style.width = p + '%'; if (t) t.textContent = '送っています… ' + p + '%（画面を閉じないでください）'; });
      toast((isText(type) ? '文字起こし' : '録画') + 'を出しました。ありがとうございます！', 'ok');
      const j = await call('rec_list', { case: r.applicant_id }); if (j.ok) S.recs[r.applicant_id] = j.recs || [];
      S.busy = false;
      drawRec('');
      load(() => { if (typeof TAB !== 'undefined' && TAB === 'video' && window.PM && PM.render) PM.render(); });   // 動画タブの「提出したて」にすぐ出す
      if (typeof render === 'function') render();
      return true;
    } catch (e) {
      S.busy = false;
      if (S.up) S.up.caseId = r.applicant_id;
      drawRec(e.why || '送れませんでした');
      return false;
    }
  }
  async function play(id, title) {
    const j = await call('rec_link', { id });
    if (!j.ok) { toast(errMsg(j)); return; }
    if (j.rec && j.rec.text) { window.open(j.url, '_blank', 'noopener'); return; }   // 文字起こしは別のタブで
    openSheet(top('🎬 ' + esc(title || '録画')) + '<video class="pm-player" controls playsinline autoplay preload="metadata" controlslist="nodownload" disablepictureinpicture oncontextmenu="return false" src="' + esc(j.url) + '"></video>' +
      '<div class="note">このリンクは4時間で切れます。社外の人に見せないでください。</div>', 'recv');
  }

  // ---- 動画タブ：提出したて・フィードバック ----
  async function load(redraw) {
    if (S.loading) return; S.loading = true;
    const [a, b] = await Promise.all([call('rec_list', {}), call('fb_list', {})]);
    S.loading = false;
    S.fresh = a.ok ? (a.recs || []).filter(x => x.status === 'done' && !x.text) : [];   // 提出したては録画だけ
    if (b.ok) { S.fb = b.list || []; S.coach = !!b.coach; S.newAns = b.new_answers || 0; S.waiting = b.waiting || 0; } else S.fb = [];
    redraw && redraw();
  }
  function freshHtml() {
    if (!S.fresh || !S.fresh.length) return '';
    return '<details class="pm-grp rec-fresh" open><summary><b>🆕 提出したて（目次は翌朝つきます）</b><span>' + S.fresh.length + '本</span></summary>' +
      S.fresh.slice(0, 20).map(x => '<button type="button" class="pm-card" data-rec-play="' + esc(x.id) + '" data-rec-title="' + esc(x.name) + '"><span class="pm-l"><b>' + esc(x.name || 'お客様') + '</b><small>' + esc(md(x.date)) + '・' + esc(x.member) + '・' + esc(x.cat) + '</small></span>' +
        '<span class="pm-r"><span class="pm-res pend">' + ago(x.at) + '</span><span class="pm-ic">🎬</span></span></button>').join('') + '</details>';
  }
  function fbBadge() { return S.newAns ? '（新しい答え ' + S.newAns + '）' : S.coach && S.waiting ? '（答え待ち ' + S.waiting + '）' : ''; }
  function fbView() {
    if (!S.fb) return '<div class="note">読み込んでいます…</div>';
    const wait = S.fb.filter(x => !x.answered_at), done = S.fb.filter(x => x.answered_at);
    let h = '<div class="note" style="margin:0 0 8px">過去の商談の動画で、聞きたい場面の「🙋 この場面を聞きたい」を押すとここに並びます。' + (S.coach ? 'コーチは「答える」から、ことばか動画（画面と声）で返せます。' : 'コーチの答え（ことば・動画）が届くとここに出ます。') + '</div>';
    const row = x => '<div class="fb-item' + (x.mine && x.answered_at && !x.seen ? ' new' : '') + '">' +
      '<div class="fb-q"><button type="button" class="fb-at" data-fb-open="' + esc(x.lib_id) + '" data-fb-t="' + x.t + '">▶ ' + clock(x.t) + '</button><b>' + esc(x.title || '面談') + '</b><small>' + esc(x.asker) + (x.mine ? '（自分）' : '') + '・' + ago(x.at) + '</small></div>' +
      '<p>' + esc(x.ask) + '</p>' +
      (x.answered_at ? '<div class="fb-a"><b>💬 ' + esc(x.coach) + '</b>' + (x.answer ? '<p>' + esc(x.answer) + '</p>' : '') + (x.video_id ? '<button type="button" class="go second" data-rec-play="' + esc(x.video_id) + '" data-rec-title="フィードバック" data-fb-seen="' + esc(x.id) + '">🎥 フィードバック動画を見る</button>' : '') + '</div>'
        : (S.coach ? '<button type="button" class="go" data-fb-answer="' + esc(x.id) + '">答える</button>' : '<small class="rec-st">コーチの答えを待っています</small>')) + '</div>';
    h += '<div class="sec-h"><h2>答え待ち</h2><span class="hint">' + wait.length + '件</span></div>' + (wait.length ? wait.map(row).join('') : '<div class="empty">いまはありません。</div>');
    h += '<div class="sec-h"><h2>答えが届いた</h2><span class="hint">' + done.length + '件・みんなの学び</span></div>' + (done.length ? done.map(row).join('') : '<div class="empty">まだありません。</div>');
    S.fb.filter(x => x.mine && x.answered_at && !x.seen && !x.video_id).forEach(x => { x.seen = true; call('fb_seen', { id: x.id }); });
    return h;
  }
  // 過去の商談の動画の下
  function detailHtml(m) {
    if (!m || !m.id) return '';
    const mine = (S.fb || []).filter(x => x.lib_id === m.id);
    return '<div class="fb-ask"><button type="button" class="go second" data-fb-ask="' + esc(m.id) + '" data-fb-title="' + esc(md(m.date) + ' ' + (m.member || '') + 'の面談') + '">🙋 この場面を聞きたい（コーチにリクエスト）</button><div id="fbAskBox"></div></div>' +
      (mine.length ? '<div class="sec-h"><h2>🙋 この面談へのリクエスト</h2></div>' + mine.map(x => '<div class="fb-item"><div class="fb-q"><button type="button" class="fb-at" data-pm-seek="' + x.t + '">▶ ' + clock(x.t) + '</button><small>' + esc(x.asker) + '</small></div><p>' + esc(x.ask) + '</p>' +
        (x.answered_at ? '<div class="fb-a"><b>💬 ' + esc(x.coach) + '</b>' + (x.answer ? '<p>' + esc(x.answer) + '</p>' : '') + (x.video_id ? '<button type="button" class="go second" data-rec-play="' + esc(x.video_id) + '" data-rec-title="フィードバック" data-fb-seen="' + esc(x.id) + '">🎥 フィードバック動画を見る</button>' : '') + '</div>' : '<small class="rec-st">答え待ち</small>') + '</div>').join('') : '');
  }
  function askForm(libId, title) {
    const v = $('#pmVideo'), t = v ? Math.floor(v.currentTime || 0) : 0;
    if (v) v.pause();
    const box = $('#fbAskBox'); if (!box) return;
    box.innerHTML = '<div class="fb-form"><div class="note">▶ ' + clock(t) + ' の場面について聞きます（動画を動かしてから押し直すと時刻が変わります）</div>' +
      '<textarea id="fbAskT" rows="3" maxlength="600" placeholder="例：値段を伝えたあと、お客様が黙ったところ。ここはどう返すとよかったですか？"></textarea>' +
      '<button type="button" class="go" data-fb-send="' + esc(libId) + '" data-fb-t="' + t + '" data-fb-title="' + esc(title) + '">リクエストを出す</button></div>';
    const ta = $('#fbAskT'); if (ta) ta.focus();
  }
  async function sendAsk(b) {
    const ask = ($('#fbAskT') || {}).value || '';
    if (!ask.trim()) { toast('聞きたいことを書いてください'); return; }
    b.disabled = true;
    const j = await call('fb_new', { lib_id: b.dataset.fbSend, t: +b.dataset.fbT, ask, title: b.dataset.fbTitle });
    b.disabled = false;
    if (!j.ok) { toast(errMsg(j)); return; }
    toast('リクエストを出しました。コーチの答えは「動画」タブの「フィードバック」に届きます', 'ok');
    const box = $('#fbAskBox'); if (box) box.innerHTML = '<div class="box info">リクエストを出しました。答えが届いたら「動画」→ 見方「フィードバック」に出ます。</div>';
    S.fb = null; load();
  }

  // ---- コーチの答え：ことば＋動画（画面と声で撮る・カメラで撮る・ファイル） ----
  const R = { rec: null, chunks: [], blob: null, streams: [], t0: 0, tick: 0 };
  function answerSheet(id) {
    const x = (S.fb || []).find(y => y.id === id); if (!x) return;
    R.blob = null; R.for = id;
    const canScreen = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
    openSheet(top('💬 フィードバックを返す') +
      '<div class="fb-item"><div class="fb-q"><button type="button" class="fb-at" data-fb-open="' + esc(x.lib_id) + '" data-fb-t="' + x.t + '">▶ ' + clock(x.t) + ' の場面を開く</button><b>' + esc(x.title) + '</b><small>' + esc(x.asker) + '</small></div><p>' + esc(x.ask) + '</p></div>' +
      '<label class="l">ことばで（動画だけでも大丈夫）</label><textarea id="fbAnsT" rows="4" maxlength="2000" placeholder="例：まず「そう感じますよね」と受けとめてから、払い方の例を1つ見せると…"></textarea>' +
      '<div class="sec-h"><h2>🎥 動画で返す（Loom の代わり）</h2></div><div id="fbRecBox">' + recBox(canScreen) + '</div>' +
      '<button type="button" class="go" data-fb-done="' + esc(id) + '" style="margin-top:12px">この内容で返す</button>' +
      '<div class="note">返すと、リクエストした人の「フィードバック」に届きます。動画は会社の Dropbox の専用箱に残ります。</div>', 'fbans');
  }
  function recBox(canScreen) {
    if (R.rec) return '<div class="fb-recing"><span class="dot"></span>録画中 <b id="fbRecT">0:00</b></div><button type="button" class="go undo" data-fb-stop>■ 止める</button>';
    if (R.blob) return '<video class="pm-player" controls playsinline src="' + URL.createObjectURL(R.blob) + '"></video><div class="note">' + mb(R.blob.size) + '・この動画で返します</div><button type="button" class="go second" data-fb-redo>撮り直す</button>';
    return (canScreen ? '<button type="button" class="go second" data-fb-rec="screen">🖥 画面と声で撮る（パソコン）</button><div class="note">Sales GO! の動画を開いたタブを選ぶと、動画を見せながら話せます。</div>' : '') +
      '<button type="button" class="go second" data-fb-rec="cam">🤳 カメラで撮る</button>' +
      '<label class="go second rec-pick"><input type="file" accept="video/*" data-fb-file hidden>📁 撮った動画を選ぶ</label>';
  }
  const paintRec = () => { const b = $('#fbRecBox'); if (b) b.innerHTML = recBox(!!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)); };
  async function startRec(how) {
    try {
      let stream;
      if (how === 'screen') {
        const scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: true });
        let mic = null; try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {}
        R.streams = [scr, mic].filter(Boolean);
        const tracks = [...scr.getVideoTracks()];
        const aud = [scr, mic].filter(s => s && s.getAudioTracks().length);
        if (aud.length > 1) {   // 画面の音とマイクを1本にまとめる
          const ac = new AudioContext(), dst = ac.createMediaStreamDestination();
          aud.forEach(s => ac.createMediaStreamSource(s).connect(dst)); R.ac = ac; tracks.push(...dst.stream.getAudioTracks());
        } else if (aud.length) tracks.push(...aud[0].getAudioTracks());
        stream = new MediaStream(tracks);
        scr.getVideoTracks()[0].addEventListener('ended', () => stopRec());   // ブラウザの「共有を停止」でも止まる
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 1280 }, audio: true }); R.streams = [stream];
      }
      const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
      R.chunks = []; R.rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1500000 } : undefined);
      R.rec.ondataavailable = e => { if (e.data && e.data.size) R.chunks.push(e.data); };
      R.rec.onstop = () => { const t = (R.rec && R.rec.mimeType || 'video/webm').split(';')[0]; R.blob = new Blob(R.chunks, { type: t }); R.blob.name = 'feedback.' + (t === 'video/mp4' ? 'mp4' : 'webm'); R.rec = null; R.streams.forEach(s => s.getTracks().forEach(k => k.stop())); if (R.ac) { R.ac.close(); R.ac = null; } clearInterval(R.tick); paintRec(); };
      R.rec.start(1000); R.t0 = Date.now(); paintRec();
      R.tick = setInterval(() => { const e = $('#fbRecT'); if (e) e.textContent = clock((Date.now() - R.t0) / 1000); if (Date.now() - R.t0 > 30 * 60 * 1000) stopRec(); }, 500);
    } catch (e) { toast(e && e.name === 'NotAllowedError' ? '画面・マイクの使用が許可されませんでした' : 'この端末では撮れませんでした。撮った動画を選んでください'); R.rec = null; paintRec(); }
  }
  function stopRec() { if (R.rec && R.rec.state !== 'inactive') R.rec.stop(); }
  async function sendAnswer(b) {
    const text = ($('#fbAnsT') || {}).value || '';
    if (!text.trim() && !R.blob) { toast('ことばか動画で返してください'); return; }
    if (R.rec) { toast('先に録画を止めてください'); return; }
    if (R.blob && R.blob.size > FB_MAX) { toast('動画は1GBまでです'); return; }
    b.disabled = true; let vid = '';
    try {
      if (R.blob) { const f = R.blob; if (!f.name) f.name = 'feedback.webm'; vid = await upload(f, 'fb', null, p => { b.textContent = '動画を送っています… ' + p + '%'; }); }
      b.textContent = '返しています…';
      const j = await call('fb_answer', { id: b.dataset.fbDone, text, video_id: vid });
      if (!j.ok) throw Object.assign(new Error('x'), { why: errMsg(j) });
      toast('フィードバックを返しました。ありがとうございます！', 'ok'); R.blob = null; closeSheet(); S.fb = null; load(() => window.PM && PM.render());
    } catch (e) { toast(e.why || '送れませんでした。もう一度押してください'); b.disabled = false; b.textContent = 'この内容で返す'; }
  }

  // ---- クリック ----
  document.addEventListener('click', e => {
    const t = e.target;
    const up = t.closest('[data-rec-up]'); if (up) { e.stopPropagation(); openRec(up.dataset.recUp, up.dataset.recFrom === 'pick'); return; }
    if (t.closest('[data-rec-pick]')) { e.stopPropagation(); openPick(); return; }
    const pl = t.closest('[data-rec-play]'); if (pl) { if (pl.dataset.fbSeen) { call('fb_seen', { id: pl.dataset.fbSeen }); const x = (S.fb || []).find(y => y.id === pl.dataset.fbSeen); if (x) x.seen = true; } play(pl.dataset.recPlay, pl.dataset.recTitle || '録画'); return; }
    if (t.closest('[data-rec-resume]')) { sendRec(S.up && S.up.file); return; }
    const ak = t.closest('[data-fb-ask]'); if (ak) { askForm(ak.dataset.fbAsk, ak.dataset.fbTitle); return; }
    const sd = t.closest('[data-fb-send]'); if (sd) { sendAsk(sd); return; }
    const an = t.closest('[data-fb-answer]'); if (an) { answerSheet(an.dataset.fbAnswer); return; }
    const op = t.closest('[data-fb-open]'); if (op && window.PM && PM.detail) { PM.detail(op.dataset.fbOpen, +op.dataset.fbT); return; }
    const rc = t.closest('[data-fb-rec]'); if (rc) { startRec(rc.dataset.fbRec); return; }
    if (t.closest('[data-fb-stop]')) { stopRec(); return; }
    if (t.closest('[data-fb-redo]')) { R.blob = null; paintRec(); return; }
    const dn = t.closest('[data-fb-done]'); if (dn) { sendAnswer(dn); return; }
    if ((t.closest('[data-close]') || t.id === 'scrim') && R.rec) stopRec();
  }, true);
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches && t.matches('[data-rec-file]') && t.files && t.files[0]) { S.up = null; const fs = [...t.files].sort((a, b) => a.size - b.size); sendRecs(fs); }   // 小さい文字起こしを先に
    if (t.matches && t.matches('[data-fb-file]') && t.files && t.files[0]) { const f = t.files[0]; if (!typeOf(f)) { toast('動画を選んでください'); return; } R.blob = f; paintRec(); }
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.matches && t.matches('[data-rec-q]')) { S.q = t.value; const l = $('#recPickL'); if (l) l.innerHTML = pickList(); }
  });

  // ---- 見本（?demo=1）。すべて架空 ----
  const DM = { recs: [], fb: [{ id: 'f1', lib_id: 'd1', title: '12/2 KAZUKIの面談', t: 760, ask: '家族の反対の話が出たところ。ここで材料を渡す前に、もう一歩聞くならどう聞きますか？', asker: 'みほん', mine: true, at: Math.floor(Date.now() / 1000) - 7200, answer: '', video_id: '', coach: '', answered_at: 0, seen: false },
    { id: 'f2', lib_id: 'd5', title: '12/2 HIROEの面談', t: 420, ask: '比べる材料が無かったところ、どの順番で見せるとよかったですか？', asker: 'みほん2', mine: false, at: Math.floor(Date.now() / 1000) - 86400, answer: '価格の前に「自分でやった場合」の1枚を。順番は 痛み → 自分でやると → 私たちと の3つです。', video_id: 'demov', coach: 'コーチ', answered_at: Math.floor(Date.now() / 1000) - 3600, seen: true }] };
  function demo(a, b) {
    const now = Math.floor(Date.now() / 1000);
    if (a === 'rec_list') return Promise.resolve({ ok: true, ready: true, recs: b.case ? DM.recs.filter(x => x.case === b.case) : DM.recs.concat([{ id: 'demofresh', name: '見本 みなみ', date: '2026-12-09', member: 'HIROE', cat: '旅キャリ', status: 'done', at: now - 1800, mb: 420, by: 'HIROE' }]) });
    if (a === 'rec_link') return Promise.resolve({ ok: false, error: 'state', message: '見本なので動画はありません' });
    if (a === 'fb_list') { const coach = new URLSearchParams(location.search).has('coach'); return Promise.resolve({ ok: true, coach, list: DM.fb, waiting: DM.fb.filter(x => !x.answered_at).length, new_answers: 0 }); }
    if (a === 'fb_new') { DM.fb.unshift({ id: 'f' + now, lib_id: b.lib_id, title: b.title, t: b.t, ask: b.ask, asker: 'みほん', mine: true, at: now, answered_at: 0 }); return Promise.resolve({ ok: true }); }
    if (a === 'fb_answer') { const x = DM.fb.find(y => y.id === b.id); Object.assign(x, { answer: b.text, video_id: b.video_id, coach: 'コーチ', answered_at: now }); return Promise.resolve({ ok: true }); }
    return Promise.resolve({ ok: true });
  }
  // 見本で面談カードの「録画を出す」を押したあとの一覧
  const _upload = upload;
  upload = async function (f, k, m, p) { const id = await _upload(f, k, m, p); if (isDemo() && k === 'rec') DM.recs.unshift({ id, text: isText(typeOf(f)), case: m.case, name: m.name, date: m.date, member: m.member, cat: m.cat, status: 'done', at: Math.floor(Date.now() / 1000), mb: Math.round(f.size / 1048576), by: 'みほん' }); return id; };

  window.RecFb = { entry, cardBtn, load, freshHtml, fbView, fbBadge, detailHtml, state: S };
})();
