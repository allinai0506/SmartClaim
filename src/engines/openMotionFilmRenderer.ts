export type FilmAspectRatio = '16:9' | '9:16';

export interface OpenMotionScene {
  id: string;
  index: string;
  title: string;
  tagline: string;
  startSec: number;
  endSec: number;
  subtitle: string;
  highlightMetric: string;
  targetRole: 'employee' | 'manager' | 'finance' | 'admin';
  targetPage:
    | 'emp-claim'
    | 'mgr-approvals'
    | 'fin-audit'
    | 'fin-accounting'
    | 'sys-demo-center';
  ctaLabel: string;
}

export interface ResolvedSceneTiming extends OpenMotionScene {
  baseDurationSec: number;
  durationSec: number;
  speechDurationSec?: number;
}

export interface ResolvedFilmTimeline {
  scenes: ResolvedSceneTiming[];
  totalDurationSec: number;
}

export const FILM_TOTAL_DURATION_SEC = 42;

export const OPEN_MOTION_SCENES: OpenMotionScene[] = [
  {
    id: 'scene-01-opening',
    index: '01',
    title: '破局旧时代 · 隆重发布',
    tagline: '告别传统 ERP 填表折磨，重新定义智能费用管理',
    startSec: 0,
    endSec: 6,
    subtitle: '告别繁琐填表与失控审批，云枢智费，重新定义企业费用管理。',
    highlightMetric: '云枢智费 EEMP V1.5',
    targetRole: 'admin',
    targetPage: 'sys-demo-center',
    ctaLabel: '进入客户演示中心',
  },
  {
    id: 'scene-02-guided-claim',
    index: '02',
    title: '员工 3 步极简首报',
    tagline: '说一句话、拖入发票，不背制度也能一次通过',
    startSec: 6,
    endSec: 13,
    subtitle: '不背制度、不选复杂科目，说一句话拖入发票，三十秒完成合规首报。',
    highlightMetric: '首报耗时 ↓ 80%',
    targetRole: 'employee',
    targetPage: 'emp-claim',
    ctaLabel: '体验 3 步极简报销',
  },
  {
    id: 'scene-03-copay',
    index: '03',
    title: '超标个人补差价（刚柔并济）',
    tagline: '轻微超标无需冗长特批，总账与预算严格守恒',
    startSec: 13,
    endSec: 20,
    subtitle: '轻微超标不用特批，一键个人补差价，企业按标实报，总账严格守恒。',
    highlightMetric: '借贷 100% 守恒',
    targetRole: 'employee',
    targetPage: 'emp-claim',
    ctaLabel: '体验超标自付差额',
  },
  {
    id: 'scene-04-antifraud',
    index: '04',
    title: 'AI 理解 + 5 维反欺诈防线',
    tagline: '大模型只做非结构化抽取，确定性规则引擎守死红线',
    startSec: 20,
    endSec: 28,
    subtitle: '大模型理解票面，规则引擎守死红线，五大反欺诈特征让问题票无处遁形。',
    highlightMetric: '5 维可解释假票风控',
    targetRole: 'finance',
    targetPage: 'fin-audit',
    ctaLabel: '体验财务反欺诈审核',
  },
  {
    id: 'scene-05-manager-governance',
    index: '05',
    title: '管理者秒批 + 中国三类治理模式',
    tagline: '低风险批量放行、高危单强制锁死，一套底座兼容民企/国企/外企',
    startSec: 28,
    endSec: 35,
    subtitle: '低风险单据一键秒批，高危单强制锁死，一套底座原生适配民企、国企与外企。',
    highlightMetric: '3 类治理 · 4 类支出闭环',
    targetRole: 'manager',
    targetPage: 'mgr-approvals',
    ctaLabel: '体验管理者批量审批',
  },
  {
    id: 'scene-06-finale',
    index: '06',
    title: '终章发布 · 清晰可信',
    tagline: '让每一分企业支出，都经得起审计与时间的检验',
    startSec: 35,
    endSec: 42,
    subtitle: '云枢智费，新一代智能费控平台，让每一分企业支出清晰可信。',
    highlightMetric: '全链路实时可追溯',
    targetRole: 'admin',
    targetPage: 'sys-demo-center',
    ctaLabel: '开启完整互动体验',
  },
];

export function buildResolvedTimeline(
  trimmedSpeechDurationsByScene?: Record<string, number>,
  playbackRate = 1.15
): ResolvedFilmTimeline {
  const safeRate = Math.max(0.85, Math.min(1.5, playbackRate));
  let cursor = 0;
  const scenes: ResolvedSceneTiming[] = OPEN_MOTION_SCENES.map((scene) => {
    const baseDurationSec = scene.endSec - scene.startSec;
    const rawSpeechSec = trimmedSpeechDurationsByScene?.[scene.id];
    const effectiveSpeechSec =
      rawSpeechSec && rawSpeechSec > 0 ? rawSpeechSec / safeRate : undefined;
    // Lock visual scene window cleanly to spoken narration (0.12s lead-in + full speech + 0.45s landing beat)
    const durationSec = effectiveSpeechSec
      ? Math.max(baseDurationSec, Math.ceil((effectiveSpeechSec + 0.58) * 10) / 10)
      : baseDurationSec;
    const startSec = Number(cursor.toFixed(2));
    const endSec = Number((cursor + durationSec).toFixed(2));
    cursor = endSec;
    return {
      ...scene,
      startSec,
      endSec,
      baseDurationSec,
      durationSec,
      speechDurationSec: effectiveSpeechSec,
    };
  });

  return {
    scenes,
    totalDurationSec: Number(cursor.toFixed(2)),
  };
}

export const DEFAULT_FILM_TIMELINE: ResolvedFilmTimeline = buildResolvedTimeline();

export const MOTION_MD_SOURCE = `# 云枢智费（EEMP V1.5）品牌发布宣传片分镜与视觉规范

> Product: 云枢智费（Yunshu SmartExpense / EEMP V1.5）
> Duration: 42.0s | 6 Scenes | 16:9 & 9:16 Adaptive

## 1. Brand Kit
- Canvas Light: #FFFFFF / Warm Stone Surface: #F7F9F9
- Primary Accent: #0F766E (Emerald-Teal) / Deep Cinema Teal: #092E2B
- Ink Primary: #0F172A / Secondary: #475569
- Semantic Co-pay: #D97706 / Semantic Risk: #DC2626 / Semantic Pass: #059669
- Font Stack: Plus Jakarta Sans + Noto Sans SC (tabular-nums enforced)
- Easing: easeOutExpo (0.16, 1, 0.3, 1) & springOut(overshoot=1.08)

## 2. Scene Timeline (42.0s)
01 [00:00 - 06:00] 破局旧时代 · 隆重发布
   痛点光刃划除 → 云枢智费品牌徽标与核心主张落位
02 [06:00 - 13:00] 员工 3 步极简首报
   自然语言输入 + 发票拖入 → 规则引擎秒级亮绿直通
03 [13:00 - 20:00] 超标个人补差价（刚柔并济）
   票面 ¥720 拆分为 企业实报 ¥600 + 员工自付 ¥120 → 总账借贷守恒
04 [20:00 - 28:00] AI 理解 + 5 维反欺诈防线
   数电票激光扫描命中「53°飞天茅台」与 5 维可解释假票特征
05 [28:00 - 35:00] 管理者秒批 + 中国三类治理模式
   低风险 3 单批量秒批 + 高危单锁死 + 民企敏捷/国企强控/外企合规切换
06 [35:00 - 42:00] 终章发布
   首报耗时 ↓80% · 5 维反欺诈 · 借贷 100% 守恒 · 云枢智费品牌定格`;

// ---------- Math & Easing Helpers ----------

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const easeOutExpo = (t: number): number => {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
};

const easeOutQuart = (t: number): number => {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
};

const springOut = (t: number): number => {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  const c4 = (2 * Math.PI) / 3.4;
  return Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
};

const segmentProgress = (time: number, start: number, duration: number): number =>
  clamp01((time - start) / Math.max(0.001, duration));

// ---------- Canvas Drawing Primitives ----------

const FONT_SANS =
  '"Plus Jakarta Sans", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif';
const FONT_MONO =
  '"JetBrains Mono", "SFMono-Regular", ui-monospace, "Plus Jakarta Sans", monospace';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawArchitecturalGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dark: boolean,
  timeSec: number
) {
  ctx.save();
  ctx.fillStyle = dark ? '#082624' : '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Subtle radial wash (architectural light, never neon)
  const grad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.18,
    0,
    w * 0.5,
    h * 0.45,
    Math.max(w, h) * 0.72
  );
  if (dark) {
    grad.addColorStop(0, 'rgba(15, 118, 110, 0.28)');
    grad.addColorStop(1, 'rgba(6, 26, 24, 0)');
  } else {
    grad.addColorStop(0, 'rgba(15, 118, 110, 0.055)');
    grad.addColorStop(1, 'rgba(247, 249, 249, 0.45)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Swiss hairline grid
  const step = Math.round(Math.min(w, h) / 11);
  const drift = (timeSec * 8) % step;
  ctx.strokeStyle = dark ? 'rgba(94, 234, 212, 0.06)' : 'rgba(15, 23, 42, 0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = drift; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = drift * 0.5; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  dark: boolean
) {
  ctx.save();
  drawRoundRect(ctx, x, y, size, size, size * 0.24);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.14)' : '#0F766E';
  ctx.fill();
  if (dark) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(size * 0.52)}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('云', x + size / 2, y + size / 2 + size * 0.03);
  ctx.restore();
}

function drawTopChrome(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: OpenMotionScene,
  dark: boolean,
  isPortrait: boolean
) {
  const padX = isPortrait ? w * 0.07 : w * 0.055;
  const topY = isPortrait ? h * 0.042 : h * 0.055;
  const markSize = isPortrait ? 32 : 30;

  ctx.save();
  drawBrandMark(ctx, padX, topY, markSize, dark);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${isPortrait ? 18 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = dark ? '#F8FAFC' : '#0F172A';
  ctx.fillText('云枢智费', padX + markSize + 11, topY + markSize / 2);

  // Right chapter indicator
  ctx.textAlign = 'right';
  ctx.font = `600 ${isPortrait ? 14 : 13}px ${FONT_MONO}`;
  ctx.fillStyle = dark ? 'rgba(153, 246, 228, 0.85)' : '#0F766E';
  ctx.fillText(
    `${scene.index} / 06  ·  ${scene.title}`,
    w - padX,
    topY + markSize / 2
  );
  ctx.restore();
}

function drawSubtitleAndProgress(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  totalDurationSec: number,
  scene: OpenMotionScene,
  showSubtitles: boolean,
  dark: boolean,
  isPortrait: boolean
) {
  const padX = isPortrait ? w * 0.07 : w * 0.06;

  if (showSubtitles) {
    ctx.save();
    const fontSize = isPortrait ? 22 : 21;
    ctx.font = `500 ${fontSize}px ${FONT_SANS}`;
    const maxLineW = w - padX * 2 - 44;

    // Wrap subtitle text cleanly for both 16:9 and 9:16
    const lines: string[] = [];
    let current = '';
    for (const ch of scene.subtitle) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxLineW && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const lineH = fontSize * 1.45;
    const boxH = lines.length * lineH + 26;
    const boxW = Math.min(
      w - padX * 2,
      Math.max(...lines.map((l) => ctx.measureText(l).width)) + 52
    );
    const boxX = (w - boxW) / 2;
    const boxY = h - boxH - (isPortrait ? 48 : 34);

    drawRoundRect(ctx, boxX, boxY, boxW, boxH, 12);
    ctx.fillStyle = dark ? 'rgba(6, 26, 24, 0.82)' : 'rgba(15, 23, 42, 0.86)';
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(94, 234, 212, 0.22)' : 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, boxY + 13 + lineH * (idx + 0.5));
    });
    ctx.restore();
  }

  // Crisp 3px bottom cinema progress bar
  ctx.save();
  const barH = 4;
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(15, 23, 42, 0.08)';
  ctx.fillRect(0, h - barH, w, barH);
  const progress = clamp01(timeSec / Math.max(1, totalDurationSec));
  ctx.fillStyle = dark ? '#2DD4BF' : '#0F766E';
  ctx.fillRect(0, h - barH, w * progress, barH);
  ctx.restore();
}

// ---------- Scene 01: Opening Brand Launch (0–6s) ----------

function renderScene01(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isPortrait: boolean
) {
  const strikePhase = segmentProgress(localT, 0, 2.7);
  const revealPhase = segmentProgress(localT, 2.55, 3.45);

  // Part A: Pain points cleanly struck through (0 -> 2.7s)
  if (localT < 3.0) {
    const exitAlpha = 1 - easeOutQuart(segmentProgress(localT, 2.35, 0.55));
    ctx.save();
    ctx.globalAlpha = exitAlpha;

    const pains = [
      '背诵上百页报销制度与复杂财务科目',
      '酒店超标 ¥50 却要走一周人工特批',
      '财务每月肉眼核查上千张重复与问题发票',
    ];

    const titleY = isPortrait ? h * 0.26 : h * 0.27;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${isPortrait ? 22 : 20}px ${FONT_SANS}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText('企业费用管理，本不该如此沉重', w / 2, titleY);

    pains.forEach((text, i) => {
      const enter = easeOutExpo(segmentProgress(localT, i * 0.25, 0.65));
      const strike = easeOutExpo(segmentProgress(localT, 1.25 + i * 0.18, 0.45));
      const y = titleY + (isPortrait ? 115 : 88) + i * (isPortrait ? 92 : 76);
      const offsetY = (1 - enter) * 28;

      ctx.save();
      ctx.globalAlpha = exitAlpha * enter;
      const fontSize = isPortrait ? 28 : 34;
      ctx.font = `600 ${fontSize}px ${FONT_SANS}`;
      ctx.fillStyle = strike > 0.3 ? '#94A3B8' : '#0F172A';
      ctx.fillText(text, w / 2, y + offsetY);

      if (strike > 0) {
        const textW = ctx.measureText(text).width;
        const lineW = (textW + 28) * strike;
        ctx.strokeStyle = '#0F766E';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w / 2 - textW / 2 - 14, y + offsetY);
        ctx.lineTo(w / 2 - textW / 2 - 14 + lineW, y + offsetY);
        ctx.stroke();
      }
      ctx.restore();
    });

    ctx.restore();
  }

  // Part B: Brand Reveal (2.55s -> 6.0s)
  if (revealPhase > 0) {
    const scale = 0.86 + 0.14 * springOut(segmentProgress(localT, 2.6, 0.9));
    const alpha = easeOutExpo(segmentProgress(localT, 2.55, 0.65));
    const subEnter = easeOutExpo(segmentProgress(localT, 3.1, 0.8));
    const tagEnter = easeOutExpo(segmentProgress(localT, 3.6, 0.8));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(w / 2, h * (isPortrait ? 0.46 : 0.47));
    ctx.scale(scale, scale);

    const logoSize = isPortrait ? 88 : 82;
    drawBrandMark(ctx, -logoSize / 2, -logoSize - (isPortrait ? 44 : 34), logoSize, false);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${isPortrait ? 66 : 74}px ${FONT_SANS}`;
    ctx.fillStyle = '#0F172A';
    ctx.fillText('云枢智费', 0, isPortrait ? 14 : 18);

    // Emerald rule underline
    const lineW = (isPortrait ? 200 : 240) * subEnter;
    ctx.fillStyle = '#0F766E';
    drawRoundRect(ctx, -lineW / 2, isPortrait ? 66 : 72, lineW, 5, 3);
    ctx.fill();

    ctx.globalAlpha = alpha * subEnter;
    ctx.font = `600 ${isPortrait ? 28 : 30}px ${FONT_SANS}`;
    ctx.fillStyle = '#0F766E';
    ctx.fillText(
      '新一代企业智能费用管理平台',
      0,
      (isPortrait ? 118 : 118) + (1 - subEnter) * 18
    );

    ctx.globalAlpha = alpha * tagEnter;
    ctx.font = `500 ${isPortrait ? 20 : 19}px ${FONT_SANS}`;
    ctx.fillStyle = '#475569';
    ctx.fillText(
      '极简首报  ·  超标补差  ·  AI 反欺诈  ·  全域总账守恒',
      0,
      (isPortrait ? 168 : 162) + (1 - tagEnter) * 14
    );

    ctx.restore();
  }

  void strikePhase;
}

// ---------- Scene 02: 3-Step Minimal Guided Claim (6–13s) ----------

function renderScene02(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isPortrait: boolean
) {
  const headEnter = easeOutExpo(segmentProgress(localT, 0, 0.7));
  const cardEnter = easeOutExpo(segmentProgress(localT, 0.4, 0.85));
  const typingP = clamp01((localT - 1.0) / 1.8);
  const invSlide = easeOutExpo(segmentProgress(localT, 2.5, 0.75));
  const rulePop1 = springOut(segmentProgress(localT, 3.3, 0.55));
  const rulePop2 = springOut(segmentProgress(localT, 3.65, 0.55));
  const rulePop3 = springOut(segmentProgress(localT, 4.0, 0.55));
  const passBanner = easeOutExpo(segmentProgress(localT, 4.6, 0.65));

  const padX = isPortrait ? w * 0.075 : w * 0.075;

  // Left / Top Editorial Headline
  ctx.save();
  ctx.globalAlpha = headEnter;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const headX = padX;
  const headY = isPortrait ? h * 0.115 : h * 0.21;
  ctx.font = `600 ${isPortrait ? 16 : 15}px ${FONT_MONO}`;
  ctx.fillStyle = '#0F766E';
  ctx.fillText('01  EMPLOYEE EXPERIENCE', headX, headY);

  ctx.font = `700 ${isPortrait ? 40 : 44}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('员工 3 步极简首报', headX, headY + 30);

  ctx.font = `500 ${isPortrait ? 21 : 20}px ${FONT_SANS}`;
  ctx.fillStyle = '#475569';
  ctx.fillText('不背制度、不选复杂科目，说一句话即懂合规', headX, headY + (isPortrait ? 86 : 92));

  // Three step pills (clean inline numbered steps)
  const steps = ['1. 说清消费或拖入发票', '2. 实时亮灯核算限额', '3. 一键直通审批'];
  if (!isPortrait) {
    steps.forEach((st, idx) => {
      const active = localT > idx * 1.6 + 0.5;
      const sy = headY + 158 + idx * 46;
      drawRoundRect(ctx, headX, sy, 290, 36, 8);
      ctx.fillStyle = active ? '#F0FDFA' : '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = active ? '#0F766E' : '#E2E8F0';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = `600 15px ${FONT_SANS}`;
      ctx.fillStyle = active ? '#0F766E' : '#64748B';
      ctx.textBaseline = 'middle';
      ctx.fillText(st, headX + 16, sy + 18);
    });
  }
  ctx.restore();

  // Interactive Product Mockup Card
  const cardX = isPortrait ? padX : w * 0.44;
  const cardY = isPortrait ? h * 0.275 : h * 0.185;
  const cardW = isPortrait ? w - padX * 2 : w * 0.485;
  const cardH = isPortrait ? h * 0.545 : h * 0.62;

  ctx.save();
  ctx.globalAlpha = cardEnter;
  ctx.translate(0, (1 - cardEnter) * 28);

  // Soft elevation shadow
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Card header
  const innerPad = isPortrait ? 26 : 28;
  ctx.font = `700 ${isPortrait ? 19 : 18}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('我要报销 · 极简智能引导', cardX + innerPad, cardY + innerPad);

  // Step 1: Natural Language Input Box
  const inputY = cardY + innerPad + 44;
  const inputH = isPortrait ? 88 : 78;
  drawRoundRect(ctx, cardX + innerPad, inputY, cardW - innerPad * 2, inputH, 10);
  ctx.fillStyle = '#F7F9F9';
  ctx.fill();
  ctx.strokeStyle = typingP > 0 && typingP < 1 ? '#0F766E' : '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const fullText = '昨晚和阿里云客户在国贸吃商务餐 ¥580';
  const shownChars = Math.floor(fullText.length * typingP);
  const shownText = fullText.slice(0, shownChars);
  ctx.font = `500 ${isPortrait ? 20 : 18}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.textBaseline = 'middle';
  ctx.fillText(shownText, cardX + innerPad + 16, inputY + inputH / 2);

  // Blinking cursor while typing
  if (typingP > 0 && typingP < 1 && Math.floor(localT * 6) % 2 === 0) {
    const tw = ctx.measureText(shownText).width;
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(cardX + innerPad + 19 + tw, inputY + inputH / 2 - 11, 2.5, 22);
  }

  // Step 2: Sliding E-Invoice Card
  const invY = inputY + inputH + 18;
  const invH = isPortrait ? 82 : 74;
  ctx.save();
  ctx.globalAlpha = cardEnter * invSlide;
  ctx.translate((1 - invSlide) * 32, 0);
  drawRoundRect(ctx, cardX + innerPad, invY, cardW - innerPad * 2, invH, 10);
  ctx.fillStyle = '#F0FDFA';
  ctx.fill();
  ctx.strokeStyle = '#99F6E4';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = `600 ${isPortrait ? 16 : 15}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F766E';
  ctx.textBaseline = 'top';
  ctx.fillText('已自动识别数电票 · 验真查重通过', cardX + innerPad + 16, invY + 14);
  ctx.font = `500 ${isPortrait ? 15 : 14}px ${FONT_MONO}`;
  ctx.fillStyle = '#334155';
  ctx.fillText('北京国贸大酒店餐饮 · 发票号 26119084 · ¥580.00', cardX + innerPad + 16, invY + 42);
  ctx.restore();

  // Step 3: Deterministic Rule Engine Pills
  const chipsY = invY + invH + 22;
  const chips = [
    { label: '归属场景', value: '客户拜访招待', p: rulePop1 },
    { label: '差旅餐标', value: '¥580 / 限额 ¥600', p: rulePop2 },
    { label: '部门预算', value: '华东销售部 · 充足', p: rulePop3 },
  ];
  const colGap = 12;
  const chipW = (cardW - innerPad * 2 - colGap * 2) / 3;
  const chipH = isPortrait ? 88 : 78;

  chips.forEach((c, idx) => {
    const cx = cardX + innerPad + idx * (chipW + colGap);
    ctx.save();
    ctx.globalAlpha = cardEnter * clamp01(c.p);
    ctx.translate(cx + chipW / 2, chipsY + chipH / 2);
    const sc = 0.88 + 0.12 * c.p;
    ctx.scale(sc, sc);

    drawRoundRect(ctx, -chipW / 2, -chipH / 2, chipW, chipH, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `500 ${isPortrait ? 13 : 12}px ${FONT_SANS}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(c.label, -chipW / 2 + 12, -chipH / 2 + 14);

    ctx.font = `700 ${isPortrait ? 15 : 14}px ${FONT_SANS}`;
    ctx.fillStyle = '#0F172A';
    ctx.fillText(c.value, -chipW / 2 + 12, -chipH / 2 + 40);
    ctx.restore();
  });

  // Final Green Pass Bar
  const passY = chipsY + chipH + 22;
  const passH = isPortrait ? 68 : 60;
  ctx.save();
  ctx.globalAlpha = cardEnter * passBanner;
  drawRoundRect(ctx, cardX + innerPad, passY, cardW - innerPad * 2, passH, 10);
  ctx.fillStyle = '#0F766E';
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${isPortrait ? 19 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('✓  合规亮绿直通 · 预计 1 天内打款到账', cardX + innerPad + 18, passY + passH / 2);

  ctx.textAlign = 'right';
  ctx.font = `700 ${isPortrait ? 21 : 20}px ${FONT_MONO}`;
  ctx.fillText('¥580.00', cardX + cardW - innerPad - 18, passY + passH / 2);
  ctx.restore();

  ctx.restore();
}

// ---------- Scene 03: Over-Standard Co-pay & Accounting Conservation (13–20s) ----------

function renderScene03(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isPortrait: boolean
) {
  const headEnter = easeOutExpo(segmentProgress(localT, 0, 0.65));
  const barEnter = easeOutQuart(segmentProgress(localT, 0.5, 1.2));
  const splitPhase = easeOutExpo(segmentProgress(localT, 2.0, 1.1));
  const ledgerEnter = easeOutExpo(segmentProgress(localT, 3.6, 0.9));

  const padX = isPortrait ? w * 0.075 : w * 0.085;

  // Title block
  ctx.save();
  ctx.globalAlpha = headEnter;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const topY = isPortrait ? h * 0.11 : h * 0.14;

  ctx.font = `600 ${isPortrait ? 16 : 15}px ${FONT_MONO}`;
  ctx.fillStyle = '#0F766E';
  ctx.fillText('02  FLEXIBLE CO-PAY & CONSERVATION', padX, topY);

  ctx.font = `700 ${isPortrait ? 38 : 44}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('超标个人补差价，刚柔并济控费', padX, topY + 28);

  ctx.font = `500 ${isPortrait ? 20 : 20}px ${FONT_SANS}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(
    '上海一线城市住宿标准 ¥600/晚，实际发票 ¥720 —— 不打回、免特批、自动拆账',
    padX,
    topY + (isPortrait ? 82 : 88)
  );
  ctx.restore();

  // Main Split Bar Panel
  const panelY = isPortrait ? h * 0.275 : h * 0.34;
  const panelW = w - padX * 2;
  const panelH = isPortrait ? h * 0.28 : h * 0.275;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundRect(ctx, padX, panelY, panelW, panelH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = padX + 32;
  const innerW = panelW - 64;
  const barY = panelY + (isPortrait ? 92 : 76);
  const barH = isPortrait ? 64 : 58;

  // Labels above bar
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${isPortrait ? 18 : 16}px ${FONT_SANS}`;
  ctx.fillStyle = '#334155';
  ctx.fillText('上海静安洲际酒店 · 1 晚住宿电子发票', innerX, panelY + 28);

  ctx.textAlign = 'right';
  ctx.font = `700 ${isPortrait ? 26 : 24}px ${FONT_MONO}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('票面总额 ¥720.00', innerX + innerW, panelY + 24);

  // Track background
  drawRoundRect(ctx, innerX, barY, innerW, barH, 10);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();

  // Proportional segments: 600/720 = 83.33% Enterprise, 120/720 = 16.67% Co-pay
  const gap = splitPhase * 10;
  const companyRatio = 600 / 720;
  const companyW = innerW * companyRatio * barEnter - gap / 2;
  const copayW = innerW * (1 - companyRatio) * barEnter - gap / 2;

  // Company Reimbursable Segment (Emerald-Teal)
  if (companyW > 8) {
    drawRoundRect(ctx, innerX, barY, companyW, barH, 10);
    ctx.fillStyle = '#0F766E';
    ctx.fill();

    if (barEnter > 0.5) {
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${isPortrait ? 19 : 18}px ${FONT_SANS}`;
      ctx.fillText('企业按标实报  ¥600.00', innerX + 20, barY + barH / 2);
    }
  }

  // Employee Co-pay Segment (Amber)
  if (copayW > 8) {
    const cx = innerX + innerW * companyRatio * barEnter + gap / 2;
    drawRoundRect(ctx, cx, barY, Math.max(8, copayW), barH, 10);
    ctx.fillStyle = splitPhase > 0.2 ? '#D97706' : '#DC2626';
    ctx.fill();

    if (barEnter > 0.85) {
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${isPortrait ? 15 : 15}px ${FONT_SANS}`;
      ctx.fillText(
        splitPhase > 0.3 ? '个人补差 ¥120' : '超标 ¥120',
        cx + copayW / 2,
        barY + barH / 2
      );
    }
  }

  // Bottom status pills inside panel
  const noteY = barY + barH + 26;
  ctx.globalAlpha = splitPhase;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${isPortrait ? 17 : 16}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F766E';
  ctx.fillText('✓ 员工一键确认个人承担 ¥120.00 差额 · 免总监例外特批，流程提速 3 倍', innerX, noteY);
  ctx.restore();

  // Bottom Double-Entry Accounting Conservation Proof Card
  const ledgerY = panelY + panelH + 26;
  const ledgerH = isPortrait ? h * 0.24 : h * 0.205;

  ctx.save();
  ctx.globalAlpha = ledgerEnter;
  ctx.translate(0, (1 - ledgerEnter) * 20);
  drawRoundRect(ctx, padX, ledgerY, panelW, ledgerH, 16);
  ctx.fillStyle = '#F7F9F9';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${isPortrait ? 17 : 16}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('实时总账与预算守恒核验（严禁将员工自付计入企业费用）', padX + 28, ledgerY + 22);

  if (isPortrait) {
    const rows = [
      ['预算占用基数', '¥600.00（不含个人补差）', '#0F766E'],
      ['总账借方 · 差旅住宿费', 'DR  ¥600.00', '#0F172A'],
      ['总账贷方 · 应付员工报销', 'CR  ¥600.00', '#0F172A'],
      ['借贷平衡校验', '差额 ¥0.00 · 100% 守恒', '#059669'],
    ];
    rows.forEach(([k, v, color], idx) => {
      const ry = ledgerY + 66 + idx * 44;
      ctx.font = `500 17px ${FONT_SANS}`;
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'left';
      ctx.fillText(k, padX + 28, ry);
      ctx.font = `700 18px ${FONT_MONO}`;
      ctx.fillStyle = color;
      ctx.textAlign = 'right';
      ctx.fillText(v, padX + panelW - 28, ry);
    });
  } else {
    const cols = [
      { label: '预算占用基数', val: '¥600.00', sub: '严格剔除个人自付', color: '#0F766E' },
      { label: '总账借方（差旅费）', val: 'DR ¥600.00', sub: '自动生成记账凭证', color: '#0F172A' },
      { label: '总账贷方（应付报销）', val: 'CR ¥600.00', sub: '银企直连实付金额', color: '#0F172A' },
      { label: '借贷平衡状态', val: 'Δ ¥0.00', sub: '100% 财务守恒', color: '#059669' },
    ];
    const colW = (panelW - 56) / 4;
    cols.forEach((c, idx) => {
      const cx = padX + 28 + idx * colW;
      ctx.textAlign = 'left';
      ctx.font = `500 13px ${FONT_SANS}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(c.label, cx, ledgerY + 56);
      ctx.font = `700 24px ${FONT_MONO}`;
      ctx.fillStyle = c.color;
      ctx.fillText(c.val, cx, ledgerY + 80);
      ctx.font = `500 13px ${FONT_SANS}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(c.sub, cx, ledgerY + 114);
    });
  }
  ctx.restore();
}

// ---------- Scene 04: AI Understanding + 5-Dim Anti-Fraud Shield (20–28s) ----------

function renderScene04(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isPortrait: boolean
) {
  const headEnter = easeOutExpo(segmentProgress(localT, 0, 0.7));
  const scanYNorm = (localT % 2.4) / 2.4;
  const hitReveal = springOut(segmentProgress(localT, 1.5, 0.7));
  const padX = isPortrait ? w * 0.07 : w * 0.065;

  // Header
  ctx.save();
  ctx.globalAlpha = headEnter;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const topY = isPortrait ? h * 0.1 : h * 0.13;

  ctx.font = `600 ${isPortrait ? 15 : 14}px ${FONT_MONO}`;
  ctx.fillStyle = '#5EEAD4';
  ctx.fillText('03  AI EXTRACTION + DETERMINISTIC ANTI-FRAUD', padX, topY);

  ctx.font = `700 ${isPortrait ? 36 : 42}px ${FONT_SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('AI 负责理解 · 确定性引擎守死红线', padX, topY + 26);
  ctx.restore();

  // Invoice Scanner Panel (Left on 16:9, Top on 9:16)
  const invX = padX;
  const invY = isPortrait ? h * 0.21 : h * 0.28;
  const invW = isPortrait ? w - padX * 2 : w * 0.41;
  const invH = isPortrait ? h * 0.295 : h * 0.52;

  ctx.save();
  drawRoundRect(ctx, invX, invY, invW, invH, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Invoice header strip
  ctx.fillStyle = '#F8FAFC';
  drawRoundRect(ctx, invX, invY, invW, 56, 14);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${isPortrait ? 17 : 16}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('电子发票（增值税普通发票）', invX + 20, invY + 28);
  ctx.textAlign = 'right';
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('NO. 2611998201', invX + invW - 20, invY + 28);

  // Invoice line items
  const lines = [
    { name: '商务套餐 A（4人份）', amt: '¥680.00', flagged: false },
    { name: '53° 飞天茅台 500ml × 1', amt: '¥1,499.00', flagged: true },
    { name: '鲜榨果汁 / 茶水服务费', amt: '¥121.00', flagged: false },
  ];

  lines.forEach((ln, idx) => {
    const ly = invY + 78 + idx * (isPortrait ? 58 : 66);
    if (ln.flagged && hitReveal > 0.05) {
      ctx.save();
      ctx.globalAlpha = clamp01(hitReveal);
      drawRoundRect(ctx, invX + 14, ly - 10, invW - 28, isPortrait ? 48 : 54, 8);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.1)';
      ctx.fill();
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `${ln.flagged ? '700' : '500'} ${isPortrait ? 18 : 17}px ${FONT_SANS}`;
    ctx.fillStyle = ln.flagged && hitReveal > 0.2 ? '#DC2626' : '#1E293B';
    ctx.fillText(ln.name, invX + 24, ly + 14);

    ctx.textAlign = 'right';
    ctx.font = `700 ${isPortrait ? 18 : 17}px ${FONT_MONO}`;
    ctx.fillText(ln.amt, invX + invW - 24, ly + 14);
  });

  // Footer warning stamp on invoice
  if (hitReveal > 0.2) {
    const fy = invY + invH - 58;
    drawRoundRect(ctx, invX + 18, fy, invW - 36, 42, 8);
    ctx.fillStyle = '#FEF2F2';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${isPortrait ? 15 : 14}px ${FONT_SANS}`;
    ctx.fillStyle = '#B91C1C';
    ctx.fillText('⛔ 命中高档烟酒禁报红线 · 已触发强制拦截（评分 92/100）', invX + 30, fy + 21);
  }

  // Animated laser scan line
  const laserY = invY + 56 + (invH - 70) * scanYNorm;
  const laserGrad = ctx.createLinearGradient(0, laserY - 18, 0, laserY + 2);
  laserGrad.addColorStop(0, 'rgba(45, 212, 191, 0)');
  laserGrad.addColorStop(1, 'rgba(45, 212, 191, 0.45)');
  ctx.fillStyle = laserGrad;
  ctx.fillRect(invX + 2, laserY - 18, invW - 4, 20);
  ctx.fillStyle = '#2DD4BF';
  ctx.fillRect(invX + 2, laserY, invW - 4, 2.5);
  ctx.restore();

  // Right / Bottom: 5-Dimension Explainable Risk Feature Stack
  const listX = isPortrait ? padX : w * 0.51;
  const listY = isPortrait ? h * 0.535 : h * 0.28;
  const listW = isPortrait ? w - padX * 2 : w * 0.425;

  const features = [
    { code: 'F1', name: '商品级敏感明细识别', detail: '精准捕获烟酒、礼品卡、奢侈品开票项', severity: '高危拦截' },
    { code: 'F2', name: 'PDF / XML 篡改痕迹检测', detail: '识别 Photoshop 改图与非税控软件生成特征', severity: '高危拦截' },
    { code: 'F3', name: '同销方连号拆单规避', detail: '识破同日拆票绕过金额审批阈值行为', severity: '中危预警' },
    { code: 'F4', name: '跨城消费时空轨迹冲突', detail: '核验同日异地消费与出差行程单一致性', severity: '中危预警' },
    { code: 'F5', name: '非工作时段 / 节假日异常', detail: '周末凌晨高额非差旅消费自动标记复核', severity: '智能提示' },
  ];

  const rowH = isPortrait ? 64 : 68;
  const rowGap = isPortrait ? 10 : 12;

  features.forEach((f, idx) => {
    const enter = easeOutExpo(segmentProgress(localT, 1.8 + idx * 0.42, 0.65));
    const ry = listY + idx * (rowH + rowGap);

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate((1 - enter) * 26, 0);

    drawRoundRect(ctx, listX, ry, listW, rowH, 10);
    ctx.fillStyle = idx < 2 ? 'rgba(220, 38, 38, 0.14)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = idx < 2 ? 'rgba(248, 113, 113, 0.45)' : 'rgba(94, 234, 212, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Code badge
    drawRoundRect(ctx, listX + 14, ry + (rowH - 32) / 2, 36, 32, 7);
    ctx.fillStyle = idx < 2 ? '#DC2626' : '#0F766E';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 13px ${FONT_MONO}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(f.code, listX + 32, ry + rowH / 2);

    ctx.textAlign = 'left';
    ctx.font = `700 ${isPortrait ? 17 : 16}px ${FONT_SANS}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(f.name, listX + 64, ry + rowH * 0.36);

    ctx.font = `400 ${isPortrait ? 13 : 13}px ${FONT_SANS}`;
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(f.detail, listX + 64, ry + rowH * 0.7);

    ctx.textAlign = 'right';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillStyle = idx < 2 ? '#FCA5A5' : '#5EEAD4';
    ctx.fillText(f.severity, listX + listW - 16, ry + rowH * 0.36);

    ctx.restore();
  });
}

// ---------- Scene 05: Manager Batch Approval + 3 China Governance Modes (28–35s) ----------

function renderScene05(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isPortrait: boolean
) {
  const headEnter = easeOutExpo(segmentProgress(localT, 0, 0.65));
  const padX = isPortrait ? w * 0.07 : w * 0.065;

  // Title
  ctx.save();
  ctx.globalAlpha = headEnter;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const topY = isPortrait ? h * 0.1 : h * 0.13;

  ctx.font = `600 ${isPortrait ? 15 : 14}px ${FONT_MONO}`;
  ctx.fillStyle = '#0F766E';
  ctx.fillText('04  MANAGER VELOCITY & CHINA GOVERNANCE', padX, topY);

  ctx.font = `700 ${isPortrait ? 36 : 42}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('管理者秒批 · 中国三类治理原生兼容', padX, topY + 26);
  ctx.restore();

  // Panel 1: Manager Batch Approval Table
  const p1X = padX;
  const p1Y = isPortrait ? h * 0.21 : h * 0.275;
  const p1W = isPortrait ? w - padX * 2 : w * 0.48;
  const p1H = isPortrait ? h * 0.32 : h * 0.525;

  ctx.save();
  drawRoundRect(ctx, p1X, p1Y, p1W, p1H, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${isPortrait ? 18 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('管理者批量审批工作台', p1X + 24, p1Y + 22);

  const batchApproved = localT > 2.6;
  ctx.textAlign = 'right';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillStyle = batchApproved ? '#059669' : '#0F766E';
  ctx.fillText(
    batchApproved ? '✓ 已批量放行 3 笔低风险单' : '6 维决策上下文实时就绪',
    p1X + p1W - 24,
    p1Y + 25
  );

  const items = [
    { title: '北京客户拜访差旅', amt: '¥1,240', tag: '预算剩余 68%', risk: 'low', checkT: 0.9 },
    { title: '上海峰会酒店（含自付 ¥120）', amt: '¥600', tag: '企业实报 · 已补差', risk: 'low', checkT: 1.35 },
    { title: '深圳研发加班打车汇总', amt: '¥386', tag: '全部合规直通', risk: 'low', checkT: 1.8 },
    { title: '商务招待餐饮（含 53° 茅台）', amt: '¥2,300', tag: '高危假票禁批', risk: 'high', checkT: 99 },
  ];

  const rowH = isPortrait ? 64 : 68;
  items.forEach((it, idx) => {
    const ry = p1Y + 64 + idx * (rowH + 10);
    const checked = it.risk === 'low' && localT > it.checkT;
    const isHigh = it.risk === 'high';

    drawRoundRect(ctx, p1X + 18, ry, p1W - 36, rowH, 10);
    ctx.fillStyle = isHigh
      ? '#FEF2F2'
      : batchApproved
      ? '#F0FDFA'
      : checked
      ? '#F8FAFC'
      : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isHigh ? '#FECACA' : checked ? '#0F766E' : '#E2E8F0';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Checkbox or Lock icon
    const bx = p1X + 34;
    const by = ry + (rowH - 22) / 2;
    drawRoundRect(ctx, bx, by, 22, 22, 5);
    ctx.fillStyle = isHigh ? '#DC2626' : checked ? '#0F766E' : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isHigh ? '#DC2626' : checked ? '#0F766E' : '#CBD5E1';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillStyle = '#FFFFFF';
    if (isHigh) ctx.fillText('!', bx + 11, by + 11);
    else if (checked) ctx.fillText('✓', bx + 11, by + 11);

    ctx.textAlign = 'left';
    ctx.font = `600 ${isPortrait ? 16 : 15}px ${FONT_SANS}`;
    ctx.fillStyle = isHigh ? '#991B1B' : '#0F172A';
    ctx.fillText(it.title, bx + 34, ry + rowH * 0.36);

    ctx.font = `500 13px ${FONT_SANS}`;
    ctx.fillStyle = isHigh ? '#DC2626' : '#64748B';
    ctx.fillText(it.tag, bx + 34, ry + rowH * 0.72);

    ctx.textAlign = 'right';
    ctx.font = `700 ${isPortrait ? 17 : 16}px ${FONT_MONO}`;
    ctx.fillStyle = isHigh ? '#DC2626' : '#0F172A';
    ctx.fillText(it.amt, p1X + p1W - 34, ry + rowH / 2);
  });
  ctx.restore();

  // Panel 2: China 3 Governance Modes + 4 Spend Modes
  const p2X = isPortrait ? padX : w * 0.565;
  const p2Y = isPortrait ? h * 0.555 : h * 0.275;
  const p2W = isPortrait ? w - padX * 2 : w * 0.37;
  const p2H = isPortrait ? h * 0.28 : h * 0.525;

  ctx.save();
  drawRoundRect(ctx, p2X, p2Y, p2W, p2H, 16);
  ctx.fillStyle = '#F7F9F9';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${isPortrait ? 18 : 17}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('一套底座 · 原生适配三类企业治理', p2X + 24, p2Y + 22);

  const govModes = [
    { name: '民企敏捷模式', desc: '小额免票直通 · 超标灵活自付 · 极致人效' },
    { name: '国企强控模式', desc: '事前必申 · 预算刚性锁死 · 纪检级全留痕' },
    { name: '外企合规模式', desc: '多币种成本中心 · 反商业贿赂合规审查' },
  ];
  const activeGovIdx = Math.min(2, Math.floor((localT / 6.2) * 3));

  govModes.forEach((g, idx) => {
    const active = idx === activeGovIdx;
    const gy = p2Y + 62 + idx * (isPortrait ? 66 : 74);
    const gh = isPortrait ? 56 : 62;
    drawRoundRect(ctx, p2X + 20, gy, p2W - 40, gh, 10);
    ctx.fillStyle = active ? '#0F766E' : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = active ? '#0F766E' : '#E2E8F0';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${isPortrait ? 16 : 16}px ${FONT_SANS}`;
    ctx.fillStyle = active ? '#FFFFFF' : '#0F172A';
    ctx.fillText(g.name, p2X + 36, gy + gh * 0.35);

    ctx.font = `500 13px ${FONT_SANS}`;
    ctx.fillStyle = active ? 'rgba(240, 253, 250, 0.88)' : '#64748B';
    ctx.fillText(g.desc, p2X + 36, gy + gh * 0.72);
  });

  // 4 Spend Modes Footer Row
  const spendY = p2Y + p2H - (isPortrait ? 58 : 66);
  const spendTags = ['个人报销', '企业卡直付', '供应商 AP', 'SaaS 订阅'];
  const sw = (p2W - 40 - 24) / 4;
  spendTags.forEach((st, i) => {
    const sx = p2X + 20 + i * (sw + 8);
    drawRoundRect(ctx, sx, spendY, sw, 36, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    ctx.fillStyle = '#0F766E';
    ctx.fillText(st, sx + sw / 2, spendY + 18);
  });
  ctx.restore();
}

// ---------- Scene 06: Grand Finale (35–42s) ----------

function renderScene06(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localT: number,
  isPortrait: boolean
) {
  const m1 = springOut(segmentProgress(localT, 0.2, 0.75));
  const m2 = springOut(segmentProgress(localT, 0.55, 0.75));
  const m3 = springOut(segmentProgress(localT, 0.9, 0.75));
  const brandIn = easeOutExpo(segmentProgress(localT, 1.8, 1.0));
  const lineDraw = easeOutExpo(segmentProgress(localT, 2.5, 1.1));

  const metrics = [
    { val: '↓ 80%', label: '员工首报填单耗时', p: m1 },
    { val: '5 维', label: '可解释 AI 反欺诈防线', p: m2 },
    { val: '100%', label: '预算与总账借贷守恒', p: m3 },
  ];

  const padX = isPortrait ? w * 0.08 : w * 0.1;
  const metricY = isPortrait ? h * 0.16 : h * 0.17;
  const cardGap = isPortrait ? 14 : 24;
  const cardW = (w - padX * 2 - cardGap * 2) / 3;
  const cardH = isPortrait ? 132 : 128;

  metrics.forEach((m, idx) => {
    const cx = padX + idx * (cardW + cardGap);
    ctx.save();
    ctx.globalAlpha = clamp01(m.p);
    ctx.translate(0, (1 - clamp01(m.p)) * 22);

    drawRoundRect(ctx, cx, metricY, cardW, cardH, 14);
    ctx.fillStyle = '#F7F9F9';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${isPortrait ? 34 : 42}px ${FONT_MONO}`;
    ctx.fillStyle = '#0F766E';
    ctx.fillText(m.val, cx + cardW / 2, metricY + cardH * 0.42);

    ctx.font = `600 ${isPortrait ? 15 : 16}px ${FONT_SANS}`;
    ctx.fillStyle = '#334155';
    ctx.fillText(m.label, cx + cardW / 2, metricY + cardH * 0.76);
    ctx.restore();
  });

  // Grand Center Lockup
  ctx.save();
  ctx.globalAlpha = brandIn;
  const cy = isPortrait ? h * 0.56 : h * 0.6;
  const markSize = isPortrait ? 78 : 74;

  drawBrandMark(ctx, w / 2 - markSize / 2, cy - markSize - 26, markSize, false);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${isPortrait ? 60 : 68}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText('云枢智费', w / 2, cy + 20);

  const ruleW = (isPortrait ? 240 : 320) * lineDraw;
  ctx.fillStyle = '#0F766E';
  drawRoundRect(ctx, w / 2 - ruleW / 2, cy + 68, ruleW, 5, 3);
  ctx.fill();

  ctx.font = `600 ${isPortrait ? 26 : 28}px ${FONT_SANS}`;
  ctx.fillStyle = '#0F766E';
  ctx.fillText('让每一分企业支出，清晰可信', w / 2, cy + 114);

  ctx.font = `500 ${isPortrait ? 17 : 17}px ${FONT_MONO}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('YUNSHU SMARTEXPENSE  ·  EEMP V1.5', w / 2, cy + 158);
  ctx.restore();
}

// ---------- Master Deterministic Frame Renderer ----------

export function getSceneAtTime(
  timeSec: number,
  timeline: ResolvedFilmTimeline = DEFAULT_FILM_TIMELINE
): ResolvedSceneTiming {
  const clamped = Math.max(0, Math.min(timeline.totalDurationSec - 0.001, timeSec));
  return (
    timeline.scenes.find((s) => clamped >= s.startSec && clamped < s.endSec) ||
    timeline.scenes[timeline.scenes.length - 1]
  );
}

export function renderOpenMotionFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  aspectRatio: FilmAspectRatio,
  showSubtitles = true,
  timeline: ResolvedFilmTimeline = DEFAULT_FILM_TIMELINE
) {
  const clampedTime = Math.max(0, Math.min(timeline.totalDurationSec, timeSec));
  const scene = getSceneAtTime(clampedTime, timeline);
  const rawLocalT = Math.max(0, clampedTime - scene.startSec);
  // Proportionally scale animation beats to match audio-aligned scene duration so visuals & narration stay 100% locked
  const choreoT =
    scene.durationSec > 0 ? (rawLocalT / scene.durationSec) * scene.baseDurationSec : rawLocalT;
  const isPortrait = aspectRatio === '9:16';
  const isDarkScene = scene.id === 'scene-04-antifraud';

  // Background + Swiss Grid
  drawArchitecturalGrid(ctx, width, height, isDarkScene, clampedTime);

  // Scene Content
  switch (scene.id) {
    case 'scene-01-opening':
      renderScene01(ctx, width, height, choreoT, isPortrait);
      break;
    case 'scene-02-guided-claim':
      renderScene02(ctx, width, height, choreoT, isPortrait);
      break;
    case 'scene-03-copay':
      renderScene03(ctx, width, height, choreoT, isPortrait);
      break;
    case 'scene-04-antifraud':
      renderScene04(ctx, width, height, choreoT, isPortrait);
      break;
    case 'scene-05-manager-governance':
      renderScene05(ctx, width, height, choreoT, isPortrait);
      break;
    case 'scene-06-finale':
      renderScene06(ctx, width, height, choreoT, isPortrait);
      break;
  }

  // Smooth cross-fade veil at scene boundaries (0.24s)
  const fadeOut = segmentProgress(clampedTime, scene.endSec - 0.22, 0.22);
  const fadeIn = 1 - segmentProgress(rawLocalT, 0, 0.24);
  const veilAlpha = Math.max(fadeIn * 0.42, fadeOut * 0.42);
  if (veilAlpha > 0.01 && clampedTime < timeline.totalDurationSec - 0.05) {
    ctx.save();
    ctx.fillStyle = isDarkScene
      ? `rgba(8, 38, 36, ${veilAlpha})`
      : `rgba(255, 255, 255, ${veilAlpha})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Persistent Brand Masthead & Chapter Counter
  drawTopChrome(ctx, width, height, scene, isDarkScene, isPortrait);

  // Cinema Subtitles & Timeline Progress
  drawSubtitleAndProgress(
    ctx,
    width,
    height,
    clampedTime,
    timeline.totalDurationSec,
    scene,
    showSubtitles,
    isDarkScene,
    isPortrait
  );
}

// ---------- Synthesized Minimalist Fintech Soundtrack & Chinese Voiceover ----------

export type VoiceoverSpeakerId = 'Kore' | 'Charon' | 'Zephyr';

export interface VoiceoverSpeakerOption {
  id: VoiceoverSpeakerId;
  label: string;
  stylePrompt: string;
}

export const VOICEOVER_SPEAKERS: VoiceoverSpeakerOption[] = [
  {
    id: 'Kore',
    label: '沉稳女声 · 发布会解说',
    stylePrompt:
      'Energetic, crisp, brisk Mandarin Chinese tech commercial keynote narrator, tight phrasing, zero long pauses',
  },
  {
    id: 'Charon',
    label: '磁性男声 · 品牌旁白',
    stylePrompt:
      'Crisp, confident, brisk Mandarin Chinese enterprise commercial voiceover, rhythmic and concise, no slow pauses',
  },
  {
    id: 'Zephyr',
    label: '轻快女声 · 现代产品演示',
    stylePrompt:
      'Upbeat, fast-paced, crystal-clear Mandarin Chinese SaaS launch film voiceover, energetic and tight',
  },
];

export interface ScheduledAudioHandle {
  stop: () => void;
}

export function scheduleFilmSoundtrack(
  audioCtx: AudioContext,
  destination: AudioNode,
  startOffsetSec = 0,
  masterVolume = 0.22,
  timeline: ResolvedFilmTimeline = DEFAULT_FILM_TIMELINE
): ScheduledAudioHandle {
  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(masterVolume, audioCtx.currentTime);
  masterGain.connect(destination);

  const nodes: OscillatorNode[] = [];
  const baseNow = audioCtx.currentTime;
  const totalDur = timeline.totalDurationSec;

  const scheduleTone = (
    filmTimeSec: number,
    freq: number,
    duration: number,
    gainVal: number,
    type: OscillatorType = 'sine'
  ) => {
    const rel = filmTimeSec - startOffsetSec;
    if (rel + duration < 0) return;
    const when = Math.max(baseNow, baseNow + rel);
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);

    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gainVal, when + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(when);
    osc.stop(when + duration + 0.05);
    nodes.push(osc);
  };

  // D major pentatonic calm fintech pulse (D4, E4, F#4, A4, B4, D5)
  const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
  const pattern = [0, 3, 4, 2, 3, 5, 4, 3];
  const antiFraudScene = timeline.scenes.find((s) => s.id === 'scene-04-antifraud');
  const managerScene = timeline.scenes.find((s) => s.id === 'scene-05-manager-governance');

  for (let t = 0; t < totalDur - 1.2; t += 0.55) {
    const step = Math.floor(t / 0.55);
    const note = scale[pattern[step % pattern.length]];
    const isAntiFraud =
      Boolean(antiFraudScene) && t >= antiFraudScene!.startSec && t < antiFraudScene!.endSec;
    scheduleTone(t, isAntiFraud ? note * 0.75 : note, 0.42, isAntiFraud ? 0.09 : 0.11, 'sine');
  }

  // Warm ambient chord pads dynamically synced to each scene's real startSec
  const sceneChords: number[][] = [
    [146.83, 220.0, 293.66],
    [196.0, 246.94, 293.66],
    [164.81, 246.94, 329.63],
    [110.0, 164.81, 220.0],
    [146.83, 220.0, 369.99],
    [146.83, 220.0, 293.66, 440.0, 587.33],
  ];

  timeline.scenes.forEach((sc, idx) => {
    const freqs = sceneChords[idx] || sceneChords[0];
    freqs.forEach((f) => scheduleTone(sc.startSec, f, Math.min(5.0, sc.durationSec), 0.052, 'triangle'));
  });

  // Distinct kinetic SFX cues synced to scene transitions
  if (antiFraudScene) {
    const hitT = antiFraudScene.startSec + antiFraudScene.durationSec * 0.22;
    scheduleTone(hitT, 196.0, 0.25, 0.15, 'triangle');
    scheduleTone(hitT + 0.25, 155.56, 0.35, 0.15, 'triangle');
  }
  if (managerScene) {
    const baseT = managerScene.startSec + managerScene.durationSec * 0.15;
    scheduleTone(baseT, 587.33, 0.22, 0.13, 'sine');
    scheduleTone(baseT + 0.4, 659.25, 0.22, 0.13, 'sine');
    scheduleTone(baseT + 0.8, 739.99, 0.35, 0.15, 'sine');
  }

  return {
    stop: () => {
      try {
        masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.0001, audioCtx.currentTime + 0.08);
        nodes.forEach((n) => {
          try {
            n.stop();
          } catch {
            // already stopped
          }
        });
      } catch {
        // ignore cleanup error
      }
    },
  };
}

// ---------- Chinese Voiceover Synthesis (Gemini TTS WAV + Browser Speech Fallback) ----------

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export interface VoiceoverSynthesisBundle {
  mode: 'ai_tts' | 'browser_speech';
  voiceName: VoiceoverSpeakerId;
  wavByScene: Record<string, ArrayBuffer>;
  fallbackMessage?: string;
  model?: string;
}

export async function synthesizeSceneVoiceoverWav(
  scene: OpenMotionScene,
  voiceName: VoiceoverSpeakerId,
  signal?: AbortSignal
): Promise<{
  source: 'live_llm' | 'fallback_local';
  wavBuffer?: ArrayBuffer;
  model?: string;
  warning?: string;
}> {
  const speakerSpec =
    VOICEOVER_SPEAKERS.find((s) => s.id === voiceName) || VOICEOVER_SPEAKERS[0];

  const resp = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      text: scene.subtitle,
      voiceName,
      style: speakerSpec.stylePrompt,
    }),
  });

  if (!resp.ok) {
    return {
      source: 'fallback_local',
      warning: '语音合成接口暂不可用，已切换浏览器本地中文朗读。',
    };
  }

  const json = (await resp.json()) as {
    source?: 'live_llm' | 'fallback_local';
    model?: string;
    warnings?: string[];
    data?: { audioBase64?: string; mimeType?: string } | null;
  };

  if (json.source === 'live_llm' && json.data?.audioBase64) {
    return {
      source: 'live_llm',
      wavBuffer: base64ToArrayBuffer(json.data.audioBase64),
      model: json.model,
    };
  }

  return {
    source: 'fallback_local',
    warning: json.warnings?.[0] || '服务端未启用语音模型，已切换浏览器本地中文朗读。',
  };
}

function encodeMono16BitWav(samples: Int16Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const dst = new Int16Array(buffer, 44, samples.length);
  dst.set(samples);
  return buffer;
}

function parseMono16BitWav(wavBuffer: ArrayBuffer): {
  sampleRate: number;
  samples: Int16Array;
} | null {
  if (wavBuffer.byteLength < 48) return null;
  const view = new DataView(wavBuffer);
  // Verify RIFF header
  if (
    view.getUint8(0) !== 0x52 ||
    view.getUint8(1) !== 0x49 ||
    view.getUint8(2) !== 0x46 ||
    view.getUint8(3) !== 0x46
  ) {
    return null;
  }

  let sampleRate = 24000;
  let dataOffset = 44;
  let dataSize = wavBuffer.byteLength - 44;

  // Walk RIFF chunks safely so non-44-byte headers also parse accurately
  let pos = 12;
  while (pos + 8 <= wavBuffer.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(pos),
      view.getUint8(pos + 1),
      view.getUint8(pos + 2),
      view.getUint8(pos + 3)
    );
    const size = view.getUint32(pos + 4, true);
    if (id === 'fmt ' && pos + 16 <= wavBuffer.byteLength) {
      sampleRate = view.getUint32(pos + 12, true) || 24000;
    } else if (id === 'data') {
      dataOffset = pos + 8;
      dataSize = Math.min(size, wavBuffer.byteLength - dataOffset);
      break;
    }
    pos += 8 + size + (size % 2);
  }

  const sampleCount = Math.floor(dataSize / 2);
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = view.getInt16(dataOffset + i * 2, true);
  }
  return { sampleRate, samples };
}

function estimateSpeechWeight(text: string): number {
  let weight = 0;
  for (const ch of text) {
    if ('，、；：'.includes(ch)) weight += 1.4;
    else if ('。！？'.includes(ch)) weight += 2.2;
    else if (/\s/.test(ch)) weight += 0.2;
    else weight += 1.0;
  }
  return Math.max(1, weight);
}

/**
 * Splits one continuous full-film Gemini TTS WAV into exact per-scene WAV clips
 * by finding the lowest-energy silence valley near each expected sentence boundary.
 */
export function splitSingleWavIntoSceneWavs(
  fullWavBuffer: ArrayBuffer
): Record<string, ArrayBuffer> | null {
  const parsed = parseMono16BitWav(fullWavBuffer);
  if (!parsed) return null;

  const { sampleRate, samples } = parsed;
  const totalLen = samples.length;
  const ampThreshold = 290; // ~0.009 of 32767

  let firstVoice = 0;
  while (firstVoice < totalLen && Math.abs(samples[firstVoice]) < ampThreshold) {
    firstVoice++;
  }
  let lastVoice = totalLen - 1;
  while (lastVoice > firstVoice && Math.abs(samples[lastVoice]) < ampThreshold) {
    lastVoice--;
  }

  const activeStart = Math.max(0, firstVoice - Math.round(sampleRate * 0.03));
  const activeEnd = Math.min(totalLen, lastVoice + Math.round(sampleRate * 0.08));
  const activeLen = activeEnd - activeStart;
  if (activeLen < sampleRate * 4) return null;

  const weights = OPEN_MOTION_SCENES.map((s) => estimateSpeechWeight(s.subtitle));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const boundaries: number[] = [activeStart];
  let cumWeight = 0;
  const winHalf = Math.round(sampleRate * 0.08); // 160ms energy window
  const step = Math.round(sampleRate * 0.01); // 10ms resolution

  for (let i = 0; i < OPEN_MOTION_SCENES.length - 1; i++) {
    cumWeight += weights[i];
    const expectedIdx = activeStart + Math.round((cumWeight / totalWeight) * activeLen);
    const minIdx = Math.max(
      boundaries[boundaries.length - 1] + Math.round(sampleRate * 1.8),
      expectedIdx - Math.round(sampleRate * 1.8)
    );
    const maxIdx = Math.min(
      activeEnd - Math.round(sampleRate * 1.8 * (OPEN_MOTION_SCENES.length - 1 - i)),
      expectedIdx + Math.round(sampleRate * 1.8)
    );

    let bestIdx = Math.max(minIdx, Math.min(maxIdx, expectedIdx));
    let bestScore = Number.POSITIVE_INFINITY;

    for (let pos = minIdx; pos <= maxIdx; pos += step) {
      let energy = 0;
      const from = Math.max(activeStart, pos - winHalf);
      const to = Math.min(activeEnd, pos + winHalf);
      for (let k = from; k < to; k += 4) {
        const v = samples[k];
        energy += v * v;
      }
      const meanEnergy = energy / Math.max(1, (to - from) / 4);
      // Slight preference for valleys closer to expected character boundary when multiple silences exist
      const distRatio = Math.abs(pos - expectedIdx) / (sampleRate * 2.0);
      const score = meanEnergy * (1 + distRatio * 0.35);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = pos;
      }
    }
    boundaries.push(bestIdx);
  }
  boundaries.push(activeEnd);

  const wavByScene: Record<string, ArrayBuffer> = {};
  for (let i = 0; i < OPEN_MOTION_SCENES.length; i++) {
    const sStart = boundaries[i];
    const sEnd = boundaries[i + 1];
    const slice = samples.subarray(sStart, Math.max(sStart + 1, sEnd));
    wavByScene[OPEN_MOTION_SCENES[i].id] = encodeMono16BitWav(slice, sampleRate);
  }
  return wavByScene;
}

export async function synthesizeAllSceneVoiceovers(
  voiceName: VoiceoverSpeakerId,
  onProgress?: (completed: number, total: number) => void,
  signal?: AbortSignal
): Promise<VoiceoverSynthesisBundle> {
  const total = OPEN_MOTION_SCENES.length;
  onProgress?.(1, total);

  const speakerSpec =
    VOICEOVER_SPEAKERS.find((s) => s.id === voiceName) || VOICEOVER_SPEAKERS[0];

  // Combine all 6 scenes into ONE single TTS call separated by clear paragraph breaks:
  // 6x lower API quota usage (avoids 5 RPM limit), 3x faster, and cohesive broadcast timbre!
  const combinedScript = OPEN_MOTION_SCENES.map((s) => s.subtitle).join('\n\n');

  const resp = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      text: combinedScript,
      voiceName,
      style: speakerSpec.stylePrompt,
    }),
  });

  if (!resp.ok) {
    return {
      mode: 'browser_speech',
      voiceName,
      wavByScene: {},
      fallbackMessage: '语音合成接口暂不可用，已切换浏览器本地中文朗读。',
    };
  }

  const json = (await resp.json()) as {
    source?: 'live_llm' | 'fallback_local';
    model?: string;
    warnings?: string[];
    data?: { audioBase64?: string; mimeType?: string } | null;
  };

  if (json.source !== 'live_llm' || !json.data?.audioBase64) {
    return {
      mode: 'browser_speech',
      voiceName,
      wavByScene: {},
      fallbackMessage: json.warnings?.[0] || '服务端未启用语音模型，已切换浏览器本地中文朗读。',
    };
  }

  const fullWav = base64ToArrayBuffer(json.data.audioBase64);
  const splitClips = splitSingleWavIntoSceneWavs(fullWav);
  if (!splitClips) {
    return {
      mode: 'browser_speech',
      voiceName,
      wavByScene: {},
      fallbackMessage: '语音波形解析失败，已切换浏览器本地中文朗读。',
    };
  }

  onProgress?.(total, total);
  return {
    mode: 'ai_tts',
    voiceName,
    wavByScene: splitClips,
    model: json.model,
  };
}

// Strip leading & trailing silence from TTS WAV AudioBuffer so narration snaps cleanly onto scene cut
function trimAudioBufferSilence(
  audioCtx: AudioContext,
  buffer: AudioBuffer,
  threshold = 0.009
): AudioBuffer {
  const data = buffer.getChannelData(0);
  const len = data.length;
  if (len === 0) return buffer;

  let startIdx = 0;
  while (startIdx < len && Math.abs(data[startIdx]) < threshold) {
    startIdx++;
  }
  let endIdx = len - 1;
  while (endIdx > startIdx && Math.abs(data[endIdx]) < threshold) {
    endIdx--;
  }

  // If virtually silent, return original
  if (endIdx - startIdx < buffer.sampleRate * 0.15) {
    return buffer;
  }

  const padStart = Math.round(buffer.sampleRate * 0.02);
  const padEnd = Math.round(buffer.sampleRate * 0.08);
  const sliceStart = Math.max(0, startIdx - padStart);
  const sliceEnd = Math.min(len, endIdx + padEnd);
  const newLength = Math.max(1, sliceEnd - sliceStart);

  const trimmed = audioCtx.createBuffer(buffer.numberOfChannels, newLength, buffer.sampleRate);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch);
    const dst = trimmed.getChannelData(ch);
    dst.set(src.subarray(sliceStart, sliceEnd));
  }
  return trimmed;
}

export async function decodeVoiceoverClips(
  audioCtx: AudioContext,
  wavByScene: Record<string, ArrayBuffer>
): Promise<{
  decodedByScene: Record<string, AudioBuffer>;
  trimmedDurationsByScene: Record<string, number>;
}> {
  const decodedByScene: Record<string, AudioBuffer> = {};
  const trimmedDurationsByScene: Record<string, number> = {};
  const entries = Object.entries(wavByScene);
  await Promise.all(
    entries.map(async ([sceneId, rawWav]) => {
      // Always slice(0) so decodeAudioData does not detach our cached ArrayBuffer
      const rawBuf = await audioCtx.decodeAudioData(rawWav.slice(0));
      const cleanBuf = trimAudioBufferSilence(audioCtx, rawBuf);
      decodedByScene[sceneId] = cleanBuf;
      trimmedDurationsByScene[sceneId] = cleanBuf.duration;
    })
  );
  return { decodedByScene, trimmedDurationsByScene };
}

export async function measureTrimmedWavDurations(
  wavByScene: Record<string, ArrayBuffer>
): Promise<Record<string, number>> {
  if (typeof AudioContext === 'undefined') return {};
  const ctx = new AudioContext();
  try {
    const { trimmedDurationsByScene } = await decodeVoiceoverClips(ctx, wavByScene);
    return trimmedDurationsByScene;
  } finally {
    ctx.close().catch(() => {});
  }
}

export function scheduleVoiceoverTrack(
  audioCtx: AudioContext,
  destination: AudioNode,
  decodedByScene: Record<string, AudioBuffer>,
  startOffsetSec = 0,
  playbackRate = 1.15,
  timeline: ResolvedFilmTimeline = DEFAULT_FILM_TIMELINE
): ScheduledAudioHandle {
  const voiceGain = audioCtx.createGain();
  voiceGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
  voiceGain.connect(destination);

  const sources: AudioBufferSourceNode[] = [];
  const baseNow = audioCtx.currentTime;

  for (const scene of timeline.scenes) {
    const buffer = decodedByScene[scene.id];
    if (!buffer) continue;

    const cueStartSec = scene.startSec + 0.12;
    const maxWindowSec = Math.max(1.5, scene.endSec - cueStartSec - 0.08);
    // Guarantee the full clip finishes inside the scene window without cutting off a single syllable
    const minRateToFit = buffer.duration / maxWindowSec;
    const effectiveRate = Math.max(playbackRate, Math.min(1.42, minRateToFit));
    const effectiveDurSec = buffer.duration / effectiveRate;
    const cueEndSec = cueStartSec + effectiveDurSec;

    if (cueEndSec <= startOffsetSec + 0.05) continue;

    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(effectiveRate, baseNow);
    source.connect(voiceGain);

    if (startOffsetSec <= cueStartSec) {
      const when = baseNow + (cueStartSec - startOffsetSec);
      source.start(when, 0, Math.min(buffer.duration, maxWindowSec * effectiveRate));
    } else {
      const elapsedInClip = (startOffsetSec - cueStartSec) * effectiveRate;
      const remainingBufferSec = Math.max(
        0,
        Math.min(buffer.duration, maxWindowSec * effectiveRate) - elapsedInClip
      );
      if (remainingBufferSec > 0.05) {
        source.start(baseNow, elapsedInClip, remainingBufferSec);
      }
    }
    sources.push(source);
  }

  return {
    stop: () => {
      try {
        voiceGain.gain.cancelScheduledValues(audioCtx.currentTime);
        voiceGain.gain.linearRampToValueAtTime(0.0001, audioCtx.currentTime + 0.05);
        sources.forEach((s) => {
          try {
            s.stop();
          } catch {
            // already stopped
          }
        });
      } catch {
        // ignore cleanup
      }
    },
  };
}

export function speakBrowserChineseNarration(text: string, rate = 1.26): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = Math.max(0.9, Math.min(1.6, rate));
    utterance.pitch = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const zhVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('zh-cn')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
    if (zhVoice) utterance.voice = zhVoice;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopBrowserChineseNarration(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

// ---------- Real Client-Side HD Video Exporter (Canvas + Music + Voiceover -> WebM / MP4) ----------

export interface VideoExportOptions {
  aspectRatio: FilmAspectRatio;
  showSubtitles: boolean;
  includeAudio: boolean;
  voiceoverWavByScene?: Record<string, ArrayBuffer>;
  voicePlaybackRate?: number;
  onProgress: (percent: number, elapsedSec: number, totalSec: number) => void;
  signal?: AbortSignal;
}

export interface VideoExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  includesVoiceover: boolean;
  totalDurationSec: number;
}

function pickSupportedMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export async function exportOpenMotionVideo(
  options: VideoExportOptions
): Promise<VideoExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('当前浏览器不支持 MediaRecorder 视频录制，请使用新版 Chrome / Edge 浏览器。');
  }

  const width = options.aspectRatio === '16:9' ? 1280 : 720;
  const height = options.aspectRatio === '16:9' ? 720 : 1280;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化视频渲染画布');

  const canvasStream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;
  let musicHandle: ScheduledAudioHandle | null = null;
  let voiceHandle: ScheduledAudioHandle | null = null;
  let includesVoiceover = false;
  let resolvedTimeline: ResolvedFilmTimeline = DEFAULT_FILM_TIMELINE;
  const voiceRate = options.voicePlaybackRate ?? 1.15;

  const combinedStream = new MediaStream();
  canvasStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));

  const hasVoiceClips =
    Boolean(options.voiceoverWavByScene) &&
    Object.keys(options.voiceoverWavByScene || {}).length > 0;

  if ((options.includeAudio || hasVoiceClips) && typeof AudioContext !== 'undefined') {
    audioCtx = new AudioContext();
    await audioCtx.resume();
    const dest = audioCtx.createMediaStreamDestination();

    if (hasVoiceClips && options.voiceoverWavByScene) {
      const { decodedByScene, trimmedDurationsByScene } = await decodeVoiceoverClips(
        audioCtx,
        options.voiceoverWavByScene
      );
      resolvedTimeline = buildResolvedTimeline(trimmedDurationsByScene, voiceRate);
      voiceHandle = scheduleVoiceoverTrack(
        audioCtx,
        dest,
        decodedByScene,
        0,
        voiceRate,
        resolvedTimeline
      );
      includesVoiceover = Object.keys(decodedByScene).length > 0;
    }

    if (options.includeAudio) {
      // Automatically duck background music so Chinese narration stays crystal clear
      musicHandle = scheduleFilmSoundtrack(
        audioCtx,
        dest,
        0,
        includesVoiceover ? 0.1 : 0.22,
        resolvedTimeline
      );
    }

    dest.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
  }

  const totalDur = resolvedTimeline.totalDurationSec;
  const { mimeType, ext } = pickSupportedMimeType();
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise<VideoExportResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;
    const startTs = performance.now();

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      musicHandle?.stop();
      voiceHandle?.stop();
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        if (settled) return;
        settled = true;
        if (recorder.state !== 'inactive') recorder.stop();
        cleanup();
        reject(new Error('已取消视频导出'));
      });
    }

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('视频编码过程中发生异常'));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      const ratioTag = options.aspectRatio === '16:9' ? '16x9-hd' : '9x16-shorts';
      resolve({
        blob,
        mimeType,
        filename: `yunshu-zhifei-launch-film-${ratioTag}.${ext}`,
        includesVoiceover,
        totalDurationSec: totalDur,
      });
    };

    recorder.start(250);

    const tick = (now: number) => {
      if (settled) return;
      const elapsedSec = (now - startTs) / 1000;
      renderOpenMotionFrame(
        ctx,
        width,
        height,
        Math.min(elapsedSec, totalDur),
        options.aspectRatio,
        options.showSubtitles,
        resolvedTimeline
      );
      options.onProgress(
        Math.min(100, Math.round((elapsedSec / totalDur) * 100)),
        Math.min(elapsedSec, totalDur),
        totalDur
      );

      if (elapsedSec >= totalDur) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

