const questions = [
  {
    id: 1,
    text: '您今天的心情如何？',
    options: [
      { label: '開心愉快', value: '今天心情開心愉快，充滿正能量' },
      { label: '平靜安穩', value: '今天心情平靜安穩，沒有特別波動' },
      { label: '疲倦無力', value: '今天覺得疲倦無力，提不起勁' },
      { label: '煩躁焦慮', value: '今天感到煩躁焦慮，心神不寧' },
      { label: '悲傷難過', value: '今天心情悲傷難過，想找人傾訴' },
    ],
  },
  {
    id: 2,
    text: '最近生活中，哪件事最讓您有感觸？',
    options: [
      { label: '工作學業', value: '最近在工作或學業上遇到了一些挑戰和壓力' },
      { label: '人際關係', value: '最近在人際關係或家庭相處上有些體會和感觸' },
      { label: '健康身心', value: '最近在健康和身心狀態上有些需要關注的地方' },
      { label: '人生方向', value: '最近在思考人生方向和未來的規劃' },
      { label: '日常點滴', value: '最近在生活中感受到一些微小但溫暖的時刻' },
    ],
  },
  {
    id: 3,
    text: '此刻的您，最需要什麼？',
    options: [
      { label: '平靜', value: '我需要內心的平靜，讓自己安定下來' },
      { label: '鼓勵', value: '我需要被鼓勵，給自己繼續前進的力量' },
      { label: '智慧', value: '我需要智慧，看清眼前的困惑和選擇' },
      { label: '陪伴', value: '我需要被理解與陪伴，感受溫暖' },
      { label: '放下', value: '我需要學會放下，不再執著於某些事情' },
    ],
  },
];

let currentStep = 0;
let answers = [];
let resultData = null;

const questionContent = document.getElementById('question-content');
const questionsContainer = document.getElementById('questions-container');
const loadingContainer = document.getElementById('loading-container');
const resultContainer = document.getElementById('result-container');
const resultContent = document.getElementById('result-content');
const progressFill = document.getElementById('progress-fill');
const restartBtn = document.getElementById('restart-btn');

function updateProgress() {
  const pct = ((currentStep + 1) / questions.length) * 100;
  progressFill.style.width = `${pct}%`;

  document.querySelectorAll('.step').forEach((el) => {
    const stepNum = parseInt(el.dataset.step, 10);
    el.classList.toggle('active', stepNum === currentStep + 1);
    el.classList.toggle('done', stepNum <= currentStep);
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
        ${opt.label}
      </button>`
    )
    .join('');

  questionContent.innerHTML = `
    <div class="question-label">問題 ${currentStep + 1} / ${questions.length}</div>
    <div class="question-text">${q.text}</div>
    <div class="mcq-grid">
      ${optionsHtml}
    </div>
    <div class="button-row">
      ${currentStep > 0 ? '<button class="btn-secondary" id="prev-btn">上一題</button>' : ''}
      <button class="btn-primary" id="next-btn" ${!selected ? 'disabled' : ''}>
        ${currentStep < questions.length - 1 ? '下一題' : '看看靜思語'}
      </button>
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
  const prevBtn = document.getElementById('prev-btn');

  nextBtn.addEventListener('click', () => {
    if (!answers[currentStep]) return;
    currentStep++;
    updateProgress();
    renderQuestion();
  });

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      currentStep--;
      updateProgress();
      renderQuestion();
    });
  }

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

  try {
    await fetch('/api/ping', { method: 'GET' });
  } catch {}
  await new Promise((r) => setTimeout(r, 2000));

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: combinedPrompt }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 5000));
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

function showResult(data) {
  loadingContainer.classList.add('hidden');
  resultContainer.classList.remove('hidden');

  let html = '';

  if (data.quote) {
    html += `<div class="result-quote-label">— 靜思語 —</div>`;
    html += `<div class="result-quote-text">「${data.quote}」</div>`;
  }

  if (data.zh_reply) {
    html += `<div class="zh-block">${data.zh_reply.replace(/\n/g, '<br>')}</div>`;
  }

  if (data.en_reply) {
    html += `<div class="divider"><span>✦</span></div>`;
    html += `<div class="en-block">${data.en_reply.replace(/\n/g, '<br>')}</div>`;
  }

  html += `<div class="export-section">
    <div class="export-label">— 匯出為圖片 —</div>
    <div class="export-buttons">
      <button class="btn-export" data-lang="zh">中文</button>
      <button class="btn-export" data-lang="en">English</button>
      <button class="btn-export" data-lang="both">雙語</button>
    </div>
  </div>`;

  resultContent.innerHTML = html;

  document.querySelectorAll('.btn-export').forEach((btn) => {
    btn.addEventListener('click', () => exportImage(btn.dataset.lang));
  });
}

async function exportImage(lang) {
  const imgUrl = '/静思语.jpeg';
  const bg = new Image();
  bg.crossOrigin = 'anonymous';

  bg.onload = () => {
    const W = 1080;
    const H = 1920;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(bg, 0, 0, W, H);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';

    const quote = resultData.quote;
    const zh = resultData.zh_reply || '';
    const en = resultData.en_reply || '';

    if (lang === 'zh' || lang === 'both') {
      drawWrappedText(ctx, quote, W / 2, 340, W - 160, 52, '#fff');
      drawWrappedText(ctx, zh, W / 2, 520, W - 180, 40, '#f0e8d8');
      if (lang === 'both') {
        const divider = W / 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const topDivider = 520 + measureHeight(zh, W - 180, 40) + 40;
        ctx.moveTo(120, topDivider);
        ctx.lineTo(W - 120, topDivider);
        ctx.stroke();
        drawWrappedText(ctx, en, W / 2, topDivider + 60, W - 180, 34, '#d8d0c0');
      }
    } else {
      drawWrappedText(ctx, quote, W / 2, 340, W - 160, 48, '#fff');
      drawWrappedText(ctx, en, W / 2, 520, W - 180, 38, '#f0e8d8');
    }

    const link = document.createElement('a');
    link.download = `静思语_${lang}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };
  bg.src = imgUrl;
}

function drawWrappedText(ctx, text, x, startY, maxWidth, fontSize, color) {
  ctx.font = `normal ${fontSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';

  const chars = text.split('');
  let lines = [];
  let line = '';

  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
    } else if (ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);

  const lineHeight = fontSize * 1.6;
  const totalHeight = lines.length * lineHeight;

  lines.forEach((l, i) => {
    ctx.fillText(l, x, startY + i * lineHeight);
  });

  return totalHeight;
}

function measureHeight(text, maxWidth, fontSize) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `normal ${fontSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;

  const chars = text.split('');
  let lines = 0;
  let line = '';

  for (const ch of chars) {
    if (ch === '\n') {
      lines++;
      line = '';
    } else if (ctx.measureText(line + ch).width > maxWidth) {
      lines++;
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines++;
  return lines * fontSize * 1.6;
}

function restart() {
  currentStep = 0;
  answers = [];
  resultData = null;
  resultContainer.classList.add('hidden');
  loadingContainer.classList.add('hidden');
  questionsContainer.classList.remove('hidden');
  renderQuestion();
}

restartBtn.addEventListener('click', restart);

renderQuestion();