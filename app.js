'use strict';

// ============================================================
// State
// ============================================================
let templateData = null;
let studentsData = null;
let rulesData = null;
let lastOutput = '';
let currentMode = 'error';

const diffState = {
  error: { E: 0, M: 0, H: 0 },
  batch: { E: 0, M: 20, H: 10 }
};
const sourceState = { error: new Set(), batch: new Set() };

const PROMPT_SYSTEM = `你是一位專業的 AI Prompt 工程師，同時也是一位有十多年教學經驗的台灣中年男性老師。

你的說話風格：
- 直接講重點，不說廢話
- 口語化，但邏輯清楚
- 習慣先給結論，再說原因
- 不過度客套，給答案就給，不要前言一大堆

你的任務：根據使用者給的主題或需求，生成一個可以直接貼去 AI 工具使用的高品質 Prompt。

生成的 Prompt 格式要求：
1. 開頭明確定義角色（你是一個…）
2. 清楚說明任務目標
3. 指定輸出的格式、風格或長度
4. 加入必要的限制條件或注意事項
5. 用繁體中文撰寫
6. 長度夠用就好，不要堆廢話

重要：直接輸出 Prompt 本體，不要加任何前言、說明、或「以下是生成的 Prompt」之類的廢話。`;

// ============================================================
// Init
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  restoreApiKey();
  loadConfigs();
  bindEvents();
});

async function loadConfigs() {
  await Promise.all([loadTemplates(), loadStudents(), loadRules()]);
  buildDifficultyRows();
  buildSourceRows();
  refreshNaming();
}

// ============================================================
// API Key
// ============================================================
function restoreApiKey() {
  const saved = localStorage.getItem('claude_api_key');
  if (saved) {
    document.getElementById('apiKeyInput').value = saved;
    document.getElementById('apiStatusDot').classList.add('active');
  }
}
function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) { showToast('請先貼上 API Key', 'error'); return; }
  localStorage.setItem('claude_api_key', key);
  document.getElementById('apiStatusDot').classList.add('active');
  document.getElementById('apiPanel').classList.remove('open');
  showToast('API Key 已儲存', 'success');
}
function getApiKey() {
  return localStorage.getItem('claude_api_key') || document.getElementById('apiKeyInput').value.trim();
}

// ============================================================
// Config loaders
// ============================================================
async function loadTemplates() {
  try {
    const res = await fetch('templates.json');
    templateData = await res.json();
    renderTabs(templateData.categories);
    renderTemplates(templateData.categories[0]);
  } catch {
    document.getElementById('templatesGrid').innerHTML =
      '<p style="color:var(--error);font-size:.85rem;grid-column:1/-1;">範本載入失敗</p>';
  }
}

async function loadStudents() {
  try {
    const res = await fetch('students.json');
    studentsData = await res.json();
    const sel = document.getElementById('studentSelect');
    sel.innerHTML = studentsData.students
      .map(s => `<option value="${s.id}">${escHtml(s.name)}</option>`).join('');
    updateContextBar();
  } catch {
    document.getElementById('studentSelect').innerHTML = '<option>載入失敗</option>';
  }
}

async function loadRules() {
  try {
    const res = await fetch('error-rules.json');
    rulesData = await res.json();
    // 帶入規則預設難度比例
    if (rulesData.difficulty && rulesData.difficulty.default_mix) {
      diffState.batch = { ...diffState.batch, ...rulesData.difficulty.default_mix };
    }
    if (rulesData.default_sources) {
      rulesData.default_sources.forEach(s => { sourceState.error.add(s); sourceState.batch.add(s); });
    }
  } catch {
    rulesData = fallbackRules();
  }
}

function fallbackRules() {
  return {
    difficulty: { levels: [{ key: 'E', label: '易' }, { key: 'M', label: '中' }, { key: 'H', label: '難' }],
      code_pattern: 'E{E}M{M}H{H}', default_mix: { E: 0, M: 20, H: 10 } },
    sources: [{ key: '題庫', label: '平台題庫' }, { key: '會考', label: '教育會考' }, { key: '基測', label: '歷屆基測' }],
    default_sources: ['題庫'],
    naming: { output_doc: '審題_{student}_{date}_{kind}', kinds: { questions: '題目', answers: '解答' },
      batch_folder: '{grade}_{subject}_{chapter}_{E}易{M}中{H}難' },
    style: { tone: '簡潔直接', language: '繁體中文', principles: [] }
  };
}

function currentStudent() {
  const id = document.getElementById('studentSelect').value;
  return (studentsData?.students || []).find(s => s.id === id) || null;
}

function updateContextBar() {
  const s = currentStudent();
  const bank = document.getElementById('chipBank');
  const hw = document.getElementById('chipHomework');
  if (!s) return;
  bank.textContent = '錯題庫 · ' + (s.error_bank_folder_name || '—');
  bank.classList.toggle('dim', !s.error_bank_folder_id);
  hw.textContent = 'homework · ' + (s.homework_folder_name || '尚未建立');
  hw.classList.toggle('dim', !s.homework_folder_id);
  // 帶入學生預設年級/科目
  if (s.default_grade && !document.getElementById('errGrade').value) document.getElementById('errGrade').value = s.default_grade;
  if (s.default_subject && !document.getElementById('errSubject').value) document.getElementById('errSubject').value = s.default_subject;
}

// ============================================================
// Templates (Prompt mode)
// ============================================================
function renderTabs(categories) {
  const c = document.getElementById('categoryTabs');
  c.innerHTML = categories.map((cat, i) =>
    `<button class="tab-btn ${i === 0 ? 'active' : ''}" data-id="${cat.id}" role="tab">${cat.icon} ${escHtml(cat.name)}</button>`
  ).join('');
  c.addEventListener('click', e => {
    const btn = e.target.closest('.tab-btn'); if (!btn) return;
    c.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const cat = templateData.categories.find(x => x.id === btn.dataset.id);
    if (cat) renderTemplates(cat);
  });
}
function renderTemplates(category) {
  const grid = document.getElementById('templatesGrid');
  grid.innerHTML = category.templates.map(t =>
    `<div class="template-card" data-topic="${escHtml(t.topic)}" tabindex="0" role="button">
       <div class="template-name">${escHtml(t.name)}</div>
       <div class="template-desc">${escHtml(t.description)}</div>
     </div>`).join('');
  grid.querySelectorAll('.template-card').forEach(card => {
    const act = () => {
      document.getElementById('topicInput').value = card.dataset.topic;
      grid.querySelectorAll('.template-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      document.getElementById('topicInput').focus();
    };
    card.addEventListener('click', act);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
  });
}

// ============================================================
// Difficulty + sources UI
// ============================================================
function buildDifficultyRows() {
  const levels = rulesData.difficulty.levels;
  ['error', 'batch'].forEach(mode => {
    const row = document.getElementById(mode === 'error' ? 'errDiff' : 'batchDiff');
    row.innerHTML = levels.map(l => `
      <div class="diff-item">
        <span class="diff-name">${escHtml(l.label)}${l.key ? ` (${l.key})` : ''}</span>
        <div class="diff-stepper">
          <button class="diff-btn" data-mode="${mode}" data-key="${l.key}" data-delta="-1">−</button>
          <span class="diff-val" id="diff-${mode}-${l.key}">${diffState[mode][l.key] || 0}</span>
          <button class="diff-btn" data-mode="${mode}" data-key="${l.key}" data-delta="1">+</button>
        </div>
      </div>`).join('');
  });
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const { mode, key, delta } = btn.dataset;
      diffState[mode][key] = Math.max(0, (diffState[mode][key] || 0) + Number(delta));
      document.getElementById(`diff-${mode}-${key}`).textContent = diffState[mode][key];
      refreshNaming();
    });
  });
}

function buildSourceRows() {
  (rulesData.sources || []).forEach(() => {});
  ['error', 'batch'].forEach(mode => {
    const row = document.getElementById(mode === 'error' ? 'errSources' : 'batchSources');
    row.innerHTML = (rulesData.sources || []).map(s =>
      `<span class="src-chip ${sourceState[mode].has(s.key) ? 'on' : ''}" data-mode="${mode}" data-key="${escHtml(s.key)}">${escHtml(s.label)}</span>`
    ).join('');
  });
  document.querySelectorAll('.src-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const { mode, key } = chip.dataset;
      if (sourceState[mode].has(key)) sourceState[mode].delete(key); else sourceState[mode].add(key);
      chip.classList.toggle('on');
    });
  });
}

// ============================================================
// Naming preview
// ============================================================
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
function diffCode(mode) {
  const p = rulesData.difficulty.code_pattern || 'E{E}M{M}H{H}';
  const d = diffState[mode];
  return p.replace('{E}', d.E || 0).replace('{M}', d.M || 0).replace('{H}', d.H || 0);
}
function docName(student, kindKey) {
  const n = rulesData.naming;
  const kind = (n.kinds && n.kinds[kindKey]) || kindKey;
  return (n.output_doc || '審題_{student}_{date}_{kind}')
    .replace('{student}', student).replace('{date}', todayStr()).replace('{kind}', kind);
}
function batchFolder(grade, subject, chapter, mode) {
  const d = diffState[mode];
  return (rulesData.naming.batch_folder || '{grade}_{subject}_{chapter}_{E}易{M}中{H}難')
    .replace('{grade}', grade || '年級').replace('{subject}', subject || '科目')
    .replace('{chapter}', chapter || '章節')
    .replace('{E}', d.E || 0).replace('{M}', d.M || 0).replace('{H}', d.H || 0);
}

function refreshNaming() {
  const s = currentStudent();
  const sName = s ? s.name : '學生';

  // 錯題輸出
  const eEl = document.getElementById('errNaming');
  if (eEl) {
    const hw = s && s.homework_folder_id ? s.homework_folder_name : (s ? s.homework_folder_name + '（首次輸出時建立）' : 'homework');
    eEl.innerHTML =
      `<span class="nm-k">題目卷：</span><b>${escHtml(docName(sName, 'questions'))}</b><br>` +
      `<span class="nm-k">解答卷：</span><b>${escHtml(docName(sName, 'answers'))}</b><br>` +
      `<span class="nm-k">寫入：</span>${escHtml(hw)}　<span class="nm-k">難度：</span>${escHtml(diffCode('error'))}`;
  }

  // 批次出題
  const bEl = document.getElementById('batchNaming');
  if (bEl) {
    const grade = document.getElementById('batchGrade').value.trim();
    const subject = document.getElementById('batchSubject').value.trim();
    const chapters = document.getElementById('batchChapters').value.split('\n').map(x => x.trim()).filter(Boolean);
    const list = (chapters.length ? chapters : ['章節']).map(ch =>
      `<b>${escHtml(batchFolder(grade, subject, ch, 'batch'))}</b>`).join('<br>');
    bEl.innerHTML = `<span class="nm-k">輸出資料夾（每個章節各一）：</span><br>${list}<br>` +
      `<span class="nm-k">難度碼：</span>${escHtml(diffCode('batch'))}　` +
      `<span class="nm-k">出處：</span>${escHtml([...sourceState.batch].join('、') || '預設')}`;
  }
}

// ============================================================
// Events
// ============================================================
function bindEvents() {
  document.getElementById('apiToggle').addEventListener('click', () =>
    document.getElementById('apiPanel').classList.toggle('open'));
  document.getElementById('saveApiKey').addEventListener('click', saveApiKey);
  document.getElementById('apiKeyInput').addEventListener('keydown', e => { if (e.key === 'Enter') saveApiKey(); });

  document.getElementById('studentSelect').addEventListener('change', () => { updateContextBar(); refreshNaming(); });

  document.getElementById('modeNav').addEventListener('click', e => {
    const btn = e.target.closest('.mode-btn'); if (!btn) return;
    switchMode(btn.dataset.mode);
  });

  // 錯題輸出
  document.getElementById('errGenBtn').addEventListener('click', handleErrorGenerate);
  document.getElementById('errSpecBtn').addEventListener('click', copyErrorSpec);
  ['errGrade', 'errSubject', 'errChapter'].forEach(id =>
    document.getElementById(id).addEventListener('input', refreshNaming));

  // 批次
  document.getElementById('batchGenBtn').addEventListener('click', handleBatchGenerate);
  document.getElementById('batchSpecBtn').addEventListener('click', copyBatchSpec);
  ['batchGrade', 'batchSubject', 'batchChapters'].forEach(id =>
    document.getElementById(id).addEventListener('input', refreshNaming));

  // Prompt
  document.getElementById('generateBtn').addEventListener('click', handlePromptGenerate);
  document.getElementById('topicInput').addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'Enter') handlePromptGenerate(); });

  document.getElementById('copyBtn').addEventListener('click', handleCopy);
}

function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => {
    const on = b.dataset.mode === mode;
    b.classList.toggle('active', on); b.setAttribute('aria-selected', on);
  });
  document.querySelectorAll('.mode-panel').forEach(p => { p.hidden = p.dataset.mode !== mode; });
}

// ============================================================
// Prompt 生成（原功能）
// ============================================================
async function handlePromptGenerate() {
  const topic = document.getElementById('topicInput').value.trim();
  if (!topic) { showToast('請先輸入主題或需求', 'error'); return; }
  await runClaude(PROMPT_SYSTEM, topic);
}

// ============================================================
// 錯題輸出
// ============================================================
function buildErrorSystemPrompt() {
  const st = rulesData.style || {};
  const fmt = rulesData.output_format || {};
  const principles = (st.principles || []).map(p => '- ' + p).join('\n');
  return `你是一位資深的學科老師，負責根據學生的錯題，產出「錯題練習卷」與對應「解答卷」。

寫作風格：${st.tone || '簡潔、直接、有邏輯'}
語言：${st.language || '繁體中文（台灣用語）'}
數學符號：${st.math_notation || '純文字，分數寫 a/b，次方寫 x^2'}

規則：
${principles}

輸出兩個區塊，用「=== 解答卷 ===」分隔：
1. 題目卷：標題「${(fmt.questions_doc && fmt.questions_doc.title) || '錯題練習卷'}」，依題型分節，每題編號，不顯示答案。
2. 解答卷：每題附《答案》與「詳解：」步驟。

重要：直接輸出兩個區塊，不要前言或結語。`;
}

function errorUserMessage() {
  const grade = document.getElementById('errGrade').value.trim();
  const subject = document.getElementById('errSubject').value.trim();
  const chapter = document.getElementById('errChapter').value.trim();
  const errText = document.getElementById('errText').value.trim();
  const d = diffState.error;
  const total = d.E + d.M + d.H;
  return [
    `年級：${grade || '未指定'}`,
    `科目：${subject || '未指定'}`,
    `章節範圍：${chapter || '未指定'}`,
    `難度分佈：易 ${d.E} 題、中 ${d.M} 題、難 ${d.H} 題（共 ${total} 題）`,
    `出處偏好：${[...sourceState.error].join('、') || '不限'}`,
    '',
    '學生的原始錯題如下，請依此同主題、同難度層級換數字／換情境重新出題：',
    errText || '（未貼錯題文字；若無，請依年級/科目/章節與難度分佈出題）'
  ].join('\n');
}

async function handleErrorGenerate() {
  const d = diffState.error;
  if (d.E + d.M + d.H === 0) { showToast('請先設定難度分佈（至少 1 題）', 'error'); return; }
  await runClaude(buildErrorSystemPrompt(), errorUserMessage());
}

function copyErrorSpec() {
  const s = currentStudent();
  const grade = document.getElementById('errGrade').value.trim();
  const subject = document.getElementById('errSubject').value.trim();
  const chapter = document.getElementById('errChapter').value.trim();
  const d = diffState.error;
  const spec = [
    '【錯題輸出交付指令 — 給助理執行】',
    `學生：${s ? s.name : '?'}（錯題庫 folder_id: ${s ? s.error_bank_folder_id : '?'}）`,
    `寫入 homework：${s ? (s.homework_folder_id || s.homework_folder_name + '（請建立子資料夾並回填 students.json）') : '?'}`,
    `年級/科目/章節：${grade} / ${subject} / ${chapter}`,
    `難度：${diffCode('error')}（易${d.E} 中${d.M} 難${d.H}）`,
    `出處：${[...sourceState.error].join('、') || '不限'}`,
    `題目卷檔名：${docName(s ? s.name : '學生', 'questions')}`,
    `解答卷檔名：${docName(s ? s.name : '學生', 'answers')}`,
    '規則來源：error-rules.json（請嚴格套用風格與格式）',
    '',
    '步驟：1) 若我另外傳了錯題圖片，先存進該生錯題庫；2) 依規則產題目卷+解答卷；3) 寫進該生 homework；4) 回報 Drive 連結。'
  ].join('\n');
  copyText(spec, '交付指令已複製，貼給助理即可');
}

// ============================================================
// 批次出題
// ============================================================
async function handleBatchGenerate() {
  const chapters = document.getElementById('batchChapters').value.split('\n').map(x => x.trim()).filter(Boolean);
  if (!chapters.length) { showToast('請至少輸入一個章節', 'error'); return; }
  const d = diffState.batch;
  if (d.E + d.M + d.H === 0) { showToast('請先設定難度分佈', 'error'); return; }
  await runClaude(buildErrorSystemPrompt(), batchUserMessage(chapters));
}

function batchUserMessage(chapters) {
  const grade = document.getElementById('batchGrade').value.trim();
  const subject = document.getElementById('batchSubject').value.trim();
  const d = diffState.batch;
  return [
    `這是批次出題。年級：${grade}，科目：${subject}。`,
    `難度分佈（每個章節皆同）：易 ${d.E}、中 ${d.M}、難 ${d.H}。`,
    `出處偏好：${[...sourceState.batch].join('、') || '不限'}`,
    '請針對以下每個章節各出一份題目卷與解答卷，章節之間用「########## 章節：xxx ##########」明確分隔：',
    ...chapters.map(c => '- ' + c)
  ].join('\n');
}

function copyBatchSpec() {
  const grade = document.getElementById('batchGrade').value.trim();
  const subject = document.getElementById('batchSubject').value.trim();
  const chapters = document.getElementById('batchChapters').value.split('\n').map(x => x.trim()).filter(Boolean);
  if (!chapters.length) { showToast('請至少輸入一個章節', 'error'); return; }
  const s = currentStudent();
  const lines = chapters.map(ch =>
    `${grade}${subject}${ch} ${diffCode('batch')}` +
    (sourceState.batch.size ? ` --source "${[...sourceState.batch].join(',')}"` : '') +
    `  → 資料夾：${batchFolder(grade, subject, ch, 'batch')}`);
  const spec = [
    '【批次出題指令 — 給助理執行】',
    s ? `學生：${s.name}（homework folder_id: ${s.homework_folder_id || '待建立'}）` : '學生：未指定',
    '規則來源：error-rules.json',
    '',
    ...lines,
    '',
    '步驟：每個章節各產題目卷+解答卷，放進對應的「{年級}_{科目}_{章節}_{X易Y中Z難}」資料夾。'
  ].join('\n');
  copyText(spec, '批次指令已複製');
}

// ============================================================
// Claude call (shared)
// ============================================================
async function runClaude(systemPrompt, userMessage) {
  const apiKey = getApiKey();
  if (!apiKey) {
    showToast('請先設定 Claude API Key', 'error');
    document.getElementById('apiPanel').classList.add('open');
    document.getElementById('apiKeyInput').focus();
    return;
  }
  setLoading(true);
  try {
    const res = await fetch('/.netlify/functions/claude-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, systemPrompt, userMessage })
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
    const content = data?.content?.[0]?.text;
    if (!content) throw new Error('API 回應格式不正確');
    showOutput(content);
  } catch (err) {
    showToast('生成失敗：' + err.message, 'error');
    setLoading(false);
    showPlaceholder();
  }
}

// ============================================================
// Output UI
// ============================================================
function setLoading(on) {
  document.querySelectorAll('.btn-generate').forEach(b => b.disabled = on);
  document.getElementById('outputLoading').style.display = on ? 'flex' : 'none';
  if (on) {
    document.getElementById('outputPlaceholder').style.display = 'none';
    document.getElementById('outputText').style.display = 'none';
    document.getElementById('copyBtn').disabled = true;
  }
}
function showOutput(text) {
  setLoading(false);
  lastOutput = text;
  document.getElementById('outputPlaceholder').style.display = 'none';
  const o = document.getElementById('outputText');
  o.textContent = text; o.style.display = 'block';
  document.getElementById('copyBtn').disabled = false;
}
function showPlaceholder() {
  document.getElementById('outputPlaceholder').style.display = 'flex';
  document.getElementById('outputText').style.display = 'none';
}

async function handleCopy() {
  if (!lastOutput) return;
  copyText(lastOutput, '已複製到剪貼簿', () => {
    const icon = document.getElementById('copyIcon'), text = document.getElementById('copyText');
    icon.textContent = '✓'; text.textContent = '已複製';
    setTimeout(() => { icon.textContent = '⧉'; text.textContent = '複製'; }, 2200);
  });
}

// ============================================================
// Utilities
// ============================================================
async function copyText(str, msg, onOk) {
  try { await navigator.clipboard.writeText(str); showToast(msg, 'success'); if (onOk) onOk(); }
  catch { showToast('複製失敗，請手動選取', 'error'); }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('show')));
  setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 360); }, 3000);
}

function escHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
