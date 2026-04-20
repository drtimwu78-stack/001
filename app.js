'use strict';

// ============================
// State
// ============================
let templateData = null;
let generatedPrompt = '';

const SYSTEM_PROMPT = `你是一位專業的 AI Prompt 工程師，同時也是一位有十多年教學經驗的台灣中年男性老師。

你的說話風格：
- 直接講重點，不說廢話
- 口語化，但邏輯清楚
- 習慣先給結論，再說原因
- 不過度客套，給答案就給，不要前言一大堆
- 偶爾用台灣人熟悉的說法，讓人讀起來自然

你的任務：根據使用者給的主題或需求，生成一個可以直接貼去 AI 工具使用的高品質 Prompt。

生成的 Prompt 格式要求：
1. 開頭明確定義角色（你是一個…）
2. 清楚說明任務目標
3. 指定輸出的格式、風格或長度
4. 加入必要的限制條件或注意事項
5. 用繁體中文撰寫
6. 長度夠用就好，不要堆廢話

重要：直接輸出 Prompt 本體，不要加任何前言、說明、或「以下是生成的 Prompt」之類的廢話。`;

// ============================
// Init
// ============================
document.addEventListener('DOMContentLoaded', () => {
  restoreApiKey();
  loadTemplates();
  bindEvents();
});

// ============================
// API Key
// ============================
function restoreApiKey() {
  const saved = localStorage.getItem('claude_api_key');
  if (saved) {
    document.getElementById('apiKeyInput').value = saved;
    document.getElementById('apiStatusDot').classList.add('active');
  }
}

function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) {
    showToast('請先貼上 API Key', 'error');
    return;
  }
  localStorage.setItem('claude_api_key', key);
  document.getElementById('apiStatusDot').classList.add('active');
  document.getElementById('apiPanel').classList.remove('open');
  showToast('API Key 已儲存', 'success');
}

function getApiKey() {
  return localStorage.getItem('claude_api_key') || document.getElementById('apiKeyInput').value.trim();
}

// ============================
// Templates
// ============================
async function loadTemplates() {
  try {
    const res = await fetch('templates.json');
    if (!res.ok) throw new Error('無法載入範本');
    templateData = await res.json();
    renderTabs(templateData.categories);
    renderTemplates(templateData.categories[0]);
  } catch (err) {
    document.getElementById('templatesGrid').innerHTML =
      '<p style="color:var(--error);font-size:.85rem;grid-column:1/-1;">範本載入失敗，請重新整理頁面</p>';
  }
}

function renderTabs(categories) {
  const container = document.getElementById('categoryTabs');
  container.innerHTML = categories.map((cat, i) =>
    `<button class="tab-btn ${i === 0 ? 'active' : ''}"
             data-id="${cat.id}"
             role="tab"
             aria-selected="${i === 0}">
       ${cat.icon} ${cat.name}
     </button>`
  ).join('');

  container.addEventListener('click', e => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    container.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    const cat = templateData.categories.find(c => c.id === btn.dataset.id);
    if (cat) renderTemplates(cat);
  });
}

function renderTemplates(category) {
  const grid = document.getElementById('templatesGrid');
  grid.innerHTML = category.templates.map(tmpl =>
    `<div class="template-card" data-topic="${escHtml(tmpl.topic)}" tabindex="0" role="button">
       <div class="template-name">${escHtml(tmpl.name)}</div>
       <div class="template-desc">${escHtml(tmpl.description)}</div>
     </div>`
  ).join('');

  grid.querySelectorAll('.template-card').forEach(card => {
    const activate = () => {
      document.getElementById('topicInput').value = card.dataset.topic;
      grid.querySelectorAll('.template-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      document.getElementById('topicInput').focus();
    };
    card.addEventListener('click', activate);
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
    });
  });
}

// ============================
// Events
// ============================
function bindEvents() {
  document.getElementById('apiToggle').addEventListener('click', () => {
    document.getElementById('apiPanel').classList.toggle('open');
  });

  document.getElementById('saveApiKey').addEventListener('click', saveApiKey);

  document.getElementById('apiKeyInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveApiKey();
  });

  document.getElementById('generateBtn').addEventListener('click', handleGenerate);

  document.getElementById('topicInput').addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 'Enter') handleGenerate();
  });

  document.getElementById('copyBtn').addEventListener('click', handleCopy);
}

// ============================
// Generate
// ============================
async function handleGenerate() {
  const topic = document.getElementById('topicInput').value.trim();
  if (!topic) {
    showToast('請先輸入主題或需求', 'error');
    document.getElementById('topicInput').focus();
    return;
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    showToast('請先設定 Claude API Key', 'error');
    document.getElementById('apiPanel').classList.add('open');
    document.getElementById('apiKeyInput').focus();
    return;
  }

  setLoadingState(true);

  try {
    const result = await callClaudeProxy(apiKey, topic);
    generatedPrompt = result;
    showOutput(result);
  } catch (err) {
    showToast('生成失敗：' + err.message, 'error');
    setLoadingState(false);
    showPlaceholder();
  }
}

async function callClaudeProxy(apiKey, userTopic) {
  const res = await fetch('/.netlify/functions/claude-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey,
      systemPrompt: SYSTEM_PROMPT,
      userMessage: userTopic
    })
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP ${res.status}`);
  }

  const data = await res.json();

  if (data.error) {
    throw new Error(data.error.message || JSON.stringify(data.error));
  }

  const content = data?.content?.[0]?.text;
  if (!content) throw new Error('API 回應格式不正確');

  return content;
}

// ============================
// Copy
// ============================
async function handleCopy() {
  if (!generatedPrompt) return;
  try {
    await navigator.clipboard.writeText(generatedPrompt);
    const icon = document.getElementById('copyIcon');
    const text = document.getElementById('copyText');
    icon.textContent = '✅';
    text.textContent = '已複製！';
    showToast('Prompt 已複製到剪貼簿', 'success');
    setTimeout(() => {
      icon.textContent = '📋';
      text.textContent = '複製';
    }, 2500);
  } catch {
    showToast('複製失敗，請手動選取文字', 'error');
  }
}

// ============================
// UI State Helpers
// ============================
function setLoadingState(isLoading) {
  const btn = document.getElementById('generateBtn');
  const loading = document.getElementById('outputLoading');
  const placeholder = document.getElementById('outputPlaceholder');
  const outputText = document.getElementById('outputText');
  const copyBtn = document.getElementById('copyBtn');

  if (isLoading) {
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-generate-icon">⏳</span> 生成中…';
    placeholder.style.display = 'none';
    outputText.style.display = 'none';
    loading.style.display = 'flex';
    copyBtn.disabled = true;
  } else {
    btn.disabled = false;
    btn.innerHTML = '<span class="btn-generate-icon">⚡</span> 生成 Prompt';
    loading.style.display = 'none';
  }
}

function showOutput(text) {
  setLoadingState(false);
  document.getElementById('outputPlaceholder').style.display = 'none';
  const outputText = document.getElementById('outputText');
  outputText.textContent = text;
  outputText.style.display = 'block';
  document.getElementById('copyBtn').disabled = false;
}

function showPlaceholder() {
  document.getElementById('outputPlaceholder').style.display = 'flex';
  document.getElementById('outputText').style.display = 'none';
}

// ============================
// Toast
// ============================
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('show'));
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 350);
  }, 3000);
}

// ============================
// Utility
// ============================
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
