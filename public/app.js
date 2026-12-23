const questions = [
  {
    id: 1,
    text: { zh: '您今天的心情如何？', en: 'How are you feeling today?' },
    options: [
      { label: { zh: '開心愉快', en: 'Happy & Joyful' }, value: '今天心情開心愉快，充滿正能量' },
      { label: { zh: '平靜安穩', en: 'Calm & Peaceful' }, value: '今天心情平靜安穩，沒有特別波動' },
      { label: { zh: '疲倦無力', en: 'Tired & Drained' }, value: '今天覺得疲倦無力，提不起勁' },
      { label: { zh: '煩躁焦慮', en: 'Anxious & Restless' }, value: '今天感到煩躁焦慮，心神不寧' },
      { label: { zh: '悲傷難過', en: 'Sad & Upset' }, value: '今天心情悲傷難過，想找人傾訴' },
    ],
  },
  {
    id: 2,
    text: { zh: '最近生活中，哪件事最讓您有感觸？', en: 'What has touched you most recently?' },
    options: [
      { label: { zh: '工作學業', en: 'Work / Study' }, value: '最近在工作或學業上遇到了一些挑戰和壓力' },
      { label: { zh: '人際關係', en: 'Relationships' }, value: '最近在人際關係或家庭相處上有些體會和感觸' },
      { label: { zh: '健康身心', en: 'Health & Body' }, value: '最近在健康和身心狀態上有些需要關注的地方' },
      { label: { zh: '人生方向', en: 'Life Direction' }, value: '最近在思考人生方向和未來的規劃' },
      { label: { zh: '日常點滴', en: 'Daily Moments' }, value: '最近在生活中感受到一些微小但溫暖的時刻' },
    ],
  },
  {
    id: 3,
    text: { zh: '此刻的您，最需要什麼？', en: 'What do you need most right now?' },
    options: [
      { label: { zh: '平靜', en: 'Peace' }, value: '我需要內心的平靜，讓自己安定下來' },
      { label: { zh: '鼓勵', en: 'Encouragement' }, value: '我需要被鼓勵，給自己繼續前進的力量' },
      { label: { zh: '智慧', en: 'Wisdom' }, value: '我需要智慧，看清眼前的困惑和選擇' },
      { label: { zh: '陪伴', en: 'Companionship' }, value: '我需要被理解與陪伴，感受溫暖' },
      { label: { zh: '放下', en: 'Letting Go' }, value: '我需要學會放下，不再執著於某些事情' },
    ],
  },
];

let currentStep = -1;
let answers = [];
let resultData = null;
let selectedLang = 'zh';

const questionContent = document.getElementById('question-content');
const questionsContainer = document.getElementById('questions-container');
const loadingContainer = document.getElementById('loading-container');
const resultContainer = document.getElementById('result-container');
const resultContent = document.getElementById('result-content');
const progressFill = document.getElementById('progress-fill');

const ui = {
  '問題': { zh: '問題', en: 'Question' },
  '下一題': { zh: '下一題', en: 'Next' },
  '看看靜思語': { zh: '看看靜思語', en: 'See my quote' },
  '語言': { zh: '語言', en: 'Language' },
  '選擇語言': { zh: '選擇語言', en: 'Choose language' },
  '匯出': { zh: '匯出', en: 'Export' },
  '匯出圖片': { zh: '匯出圖片', en: 'Export Image' },
  '重新開始': { zh: '重新開始', en: 'Restart' },
};

function t(obj) {
  return selectedLang === 'both' ? `${obj.zh} / ${obj.en}` : obj[selectedLang];
}

function ut(key) {
  return t(ui[key]);
}

function updateProgress() {
  const showing = currentStep >= 0;
  document.querySelector('.step-indicators').classList.toggle('hidden', !showing);
  document.querySelector('.progress-bar').classList.toggle('hidden', !showing);

  const pct = currentStep < 0 ? 0 : ((currentStep + 1) / questions.length) * 100;
  progressFill.style.width = `${pct}%`;

  document.querySelectorAll('.step').forEach((el) => {
    const stepNum = parseInt(el.dataset.step, 10);
    el.classList.toggle('active', stepNum === currentStep + 1);
    el.classList.toggle('done', stepNum <= currentStep);
  });
}

function renderLanguagePicker() {
  currentStep = -1;
  updateProgress();
  questionContent.innerHTML = `
    <div class="question-label">${ut('選擇語言')}</div>
    <div class="lang-picker">
      <button class="mcq-option" data-lang="zh">繁體中文</button>
      <button class="mcq-option" data-lang="en">English</button>
      <button class="mcq-option" data-lang="both">雙語 / Both</button>
    </div>
  `;
  document.querySelectorAll('.lang-picker .mcq-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedLang = btn.dataset.lang;
      document.getElementById('loading-text').textContent =
        selectedLang === 'en' ? 'Finding the perfect Jing Si aphorism for you...' : '正在為您尋找最適合的靜思語...';
      document.getElementById('loading-hint').textContent =
        selectedLang === 'en' ? 'Calm your mind, await wisdom' : '沉澱心情，靜待智慧';
      currentStep = 0;
      renderQuestion();
    });
  });
}

function renderQuestion() {
  if (currentStep >= questions.length) {
    submitAnswers();
    return;
  }

  const q = questions[currentStep];
  const selected = answers[currentStep];

  const optionsHtml = q.options
    .map(
      (opt) => `
      <button class="mcq-option${selected === opt.value ? ' selected' : ''}"
              data-value="${opt.value}">
        ${t(opt.label)}
      </button>`
    )
    .join('');

  const nextLabel = currentStep < questions.length - 1 ? ut('下一題') : ut('看看靜思語');
  questionContent.innerHTML = `
    <div class="question-label">${ut('問題')} ${currentStep + 1} / ${questions.length}</div>
    <div class="question-text">${t(q.text)}</div>
    <div class="mcq-grid">
      ${optionsHtml}
    </div>
    <div class="button-row">
      <button class="btn-secondary" id="back-lang-btn">← ${ut('語言')}</button>
      <button class="btn-primary" id="next-btn" ${!selected ? 'disabled' : ''}>${nextLabel}</button>
    </div>
  `;

  document.querySelectorAll('.mcq-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mcq-option').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      answers[currentStep] = btn.dataset.value;
      document.getElementById('next-btn').disabled = false;
    });
  });

  const nextBtn = document.getElementById('next-btn');
  nextBtn.addEventListener('click', () => {
    if (!answers[currentStep]) return;
    currentStep++;
    updateProgress();
    renderQuestion();
  });

  document.getElementById('back-lang-btn').addEventListener('click', renderLanguagePicker);

  updateProgress();
}

async function submitAnswers() {
  const combinedPrompt = `我回答了三個關於生活的問題，請根據這些回答給予我靜思語的啟發：

1. 今天的心情：${answers[0]}
2. 最近有感觸的事：${answers[1]}
3. 我需要的：${answers[2]}

請根據這些分享，給予我最適合的靜思語。`;

  questionsContainer.classList.add('hidden');
  loadingContainer.classList.remove('hidden');

  for (let warmup = 0; warmup < 6; warmup++) {
    try {
      await fetch('/api/ping', { method: 'GET' });
      await new Promise((r) => setTimeout(r, 1000));
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 8000));
    }
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: combinedPrompt }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 8000));
          continue;
        }
        throw new Error('伺服器尚未準備好，請稍後再試');
      }

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '請求失敗');
      }

      const data = await res.json();
      resultData = data;
      showResult(data);
      return;
    } catch (err) {
      if (attempt >= 2) {
        loadingContainer.classList.add('hidden');
        questionsContainer.classList.remove('hidden');
        alert('發生錯誤：' + err.message);
        return;
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

function formatReply(text) {
  if (!text) return '';
  const parts = text.split('\n\n');
  const rest = parts.slice(2).join('\n\n');
  let html = '';
  for (let i = 0; i < Math.min(2, parts.length); i++) {
    if (parts[i]) {
      html += `<div class="quote-line">${parts[i].replace(/\n/g, '<br>')}</div>`;
    }
  }
  if (rest) {
    html += `<div class="message-body">${rest.replace(/\n/g, '<br>')}</div>`;
  }
  return html;
}

function showResult(data) {
  loadingContainer.classList.add('hidden');
  document.querySelector('.result-header h2').textContent =
    selectedLang === 'en' ? 'A Jing Si Aphorism for You' : '獻給您的靜思語';
  resultContainer.classList.remove('hidden');

  const isBoth = selectedLang === 'both';
  let html = '';

  if (selectedLang === 'en') {
    html += formatReply(data.en_reply || data.zh_reply);
  } else if (isBoth) {
    html += `<div class="zh-block bilingual">${formatReply(data.zh_reply || '')}</div>`;
    html += `<div class="divider"><span>✦</span></div>`;
    html += `<div class="en-block bilingual">${formatReply(data.en_reply || '')}</div>`;
  } else {
    html += formatReply(data.zh_reply || '');
  }

  html += `<div class="action-row">
    <button class="btn-export" id="export-btn">🖼️ ${isBoth ? ut('匯出') : ut('匯出圖片')}</button>
    <button class="btn-secondary" id="restart-from-result-btn">↺ ${ut('重新開始')}</button>
  </div>`;

  resultContent.innerHTML = html;
  document.getElementById('export-btn').addEventListener('click', exportImage);
  document.getElementById('restart-from-result-btn').addEventListener('click', restart);
}

async function exportImage() {
  const imgUrl = '/静思语.jpeg';
  const bg = new Image();
  bg.crossOrigin = 'anonymous';

  bg.onload = () => {
    const W = 720;
    const H = 1280;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(bg, 0, 0, W, H);
    ctx.textAlign = 'center';

    const color = '#306e7f';

    function drawReply(text, startY, quoteSize, bodySize) {
      const bodyText = text.split('\n\n').slice(2).filter(Boolean).join('\n\n');
    if (!bodyText) {
      // No body paragraphs — render entire text as body
      const bodyH = drawWrappedText(ctx, text, W / 2, startY, W - 180, bodySize, color);
      return startY + bodyH + 20;
    }
    const quoteParts = text.split('\n\n').slice(0, 2);
      let y = startY;
      for (let i = 0; i < quoteParts.length; i++) {
        if (quoteParts[i]) {
          ctx.font = `bold ${quoteSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
          ctx.fillStyle = color;
          const wrapLines = wrapText(ctx, quoteParts[i], W - 180);
          const lh = wrapLines.length * quoteSize * 1.8;
          wrapLines.forEach((l, j) => ctx.fillText(l, W / 2, y + j * quoteSize * 1.8));
          y += lh + 10;
        }
      }
      if (bodyText.trim()) {
        y += 6;
        const bodyH = drawWrappedText(ctx, bodyText, W / 2, y, W - 180, bodySize, color);
        y += bodyH + 20;
      }
      return y;
    }

    if (selectedLang === 'en') {
      drawReply(resultData.en_reply || resultData.zh_reply, 220, 29, 23);
    } else if (selectedLang === 'both') {
      const zhEnd = drawReply(resultData.zh_reply || '', 160, 27, 21) + 15;
      ctx.strokeStyle = 'rgba(48,110,127,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(60, zhEnd);
      ctx.lineTo(W - 60, zhEnd);
      ctx.stroke();
      drawReply(resultData.en_reply || '', zhEnd + 25, 25, 19);
    } else {
      drawReply(resultData.zh_reply || '', 220, 32, 26);
    }

    const link = document.createElement('a');
    link.download = `静思语_${selectedLang}.jpg`;
    link.href = canvas.toDataURL('image/jpeg', 0.6);
    link.click();
  };
  bg.src = imgUrl;
}

function _lineWidth(ctx, text) {
  return ctx.measureText(text).width;
}

function _wrapWords(ctx, text, maxWidth) {
  const tokens = text.split(/( +)/);
  const lines = [];
  let line = '';
  for (const t of tokens) {
    if (t === '\n') { lines.push(line); line = ''; continue; }
    const test = line ? line + t : t;
    if (_lineWidth(ctx, test) > maxWidth && line) {
      lines.push(line);
      line = t.trimStart();
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function _wrapChars(ctx, text, maxWidth) {
  const chars = text.split('');
  const lines = [];
  let line = '';
  for (const ch of chars) {
    if (ch === '\n') { lines.push(line); line = ''; }
    else if (_lineWidth(ctx, line + ch) > maxWidth) { lines.push(line); line = ch; }
    else { line += ch; }
  }
  if (line) lines.push(line);
  return lines;
}

function wrapText(ctx, text, maxWidth) {
  return text.includes(' ') ? _wrapWords(ctx, text, maxWidth) : _wrapChars(ctx, text, maxWidth);
}

function drawWrappedText(ctx, text, x, startY, maxWidth, fontSize, color) {
  ctx.font = `normal ${fontSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';

  const paras = text.split('\n\n').filter(Boolean);
  let allLines = [];
  for (let pi = 0; pi < paras.length; pi++) {
    const p = paras[pi];
    const lines = p.includes(' ') ? _wrapWords(ctx, p, maxWidth) : _wrapChars(ctx, p, maxWidth);
    allLines.push(...lines);
    if (pi < paras.length - 1) allLines.push('');
  }
  const lineHeight = fontSize * 1.6;
  allLines.forEach((l, i) => ctx.fillText(l, x, startY + i * lineHeight));
  return allLines.length * lineHeight;
}

function drawWrappedText(ctx, text, x, startY, maxWidth, fontSize, color) {
  ctx.font = `normal ${fontSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';

  const lines = text.includes(' ') ? _wrapWords(ctx, text, maxWidth) : _wrapChars(ctx, text, maxWidth);

  const lineHeight = fontSize * 1.6;
  lines.forEach((l, i) => ctx.fillText(l, x, startY + i * lineHeight));
  return lines.length * lineHeight;
}

function restart() {
  currentStep = -1;
  answers = [];
  resultData = null;
  resultContainer.classList.add('hidden');
  loadingContainer.classList.add('hidden');
  questionsContainer.classList.remove('hidden');
  renderLanguagePicker();
}

renderLanguagePicker();