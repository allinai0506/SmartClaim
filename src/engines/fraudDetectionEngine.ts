import {
  BusinessEvent,
  Employee,
  ExpenseItem,
  FraudRiskSignal,
  Invoice,
  Reimbursement,
  Transaction,
} from '../types/domain';

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * 财务守恒统一口径：获取报销单中企业实际承担/可报销金额（严格剔除员工自付差额）
 */
export function getReimbursableAmount(
  rbm: Pick<Reimbursement, 'totalAmount' | 'employeeCoPayAmount' | 'reimbursableAmount'>
): number {
  const coPay = Math.max(0, Math.min(rbm.totalAmount, rbm.employeeCoPayAmount || 0));
  if (typeof rbm.reimbursableAmount === 'number' && !Number.isNaN(rbm.reimbursableAmount)) {
    return round2(Math.max(0, Math.min(rbm.totalAmount, rbm.reimbursableAmount)));
  }
  return round2(rbm.totalAmount - coPay);
}

/**
 * 财务守恒统一口径：获取单笔费用明细的企业承担金额
 */
export function getItemReimbursableAmount(
  item: Pick<ExpenseItem, 'amount' | 'employeeCoPayAmount' | 'reimbursableAmount'>
): number {
  const coPay = Math.max(0, Math.min(item.amount, item.employeeCoPayAmount || 0));
  if (typeof item.reimbursableAmount === 'number' && !Number.isNaN(item.reimbursableAmount)) {
    return round2(Math.max(0, Math.min(item.amount, item.reimbursableAmount)));
  }
  return round2(item.amount - coPay);
}

// ==================== 1. 明细级敏感品名扫描规则库 ====================
interface SensitiveKeywordRule {
  keyword: string;
  category: 'alcohol_tobacco' | 'personal_service' | 'stored_value' | 'luxury_food';
  label: string;
  hardSensitive: boolean; // 即使低额也属明确高敏感项（如香烟、购物卡、会员充值）
}

const SENSITIVE_LINE_ITEM_RULES: SensitiveKeywordRule[] = [
  { keyword: '茅台', category: 'alcohol_tobacco', label: '高档白酒/茅台', hardSensitive: true },
  { keyword: '五粮液', category: 'alcohol_tobacco', label: '高档白酒/五粮液', hardSensitive: true },
  { keyword: '香烟', category: 'alcohol_tobacco', label: '烟草制品', hardSensitive: true },
  { keyword: '雪茄', category: 'alcohol_tobacco', label: '烟草制品', hardSensitive: true },
  { keyword: '烟酒', category: 'alcohol_tobacco', label: '烟酒类支出', hardSensitive: true },
  { keyword: '高档酒水', category: 'alcohol_tobacco', label: '高档酒水', hardSensitive: true },
  { keyword: '白酒', category: 'alcohol_tobacco', label: '白酒酒水', hardSensitive: false },
  { keyword: '洋酒', category: 'alcohol_tobacco', label: '洋酒酒水', hardSensitive: false },
  { keyword: '红酒', category: 'alcohol_tobacco', label: '红酒酒水', hardSensitive: false },
  { keyword: '酒水', category: 'alcohol_tobacco', label: '酒水消费', hardSensitive: false },
  { keyword: '购物卡', category: 'stored_value', label: '购物卡/预付卡', hardSensitive: true },
  { keyword: '预付卡', category: 'stored_value', label: '购物卡/预付卡', hardSensitive: true },
  { keyword: '礼品卡', category: 'stored_value', label: '礼品卡/储值卡', hardSensitive: true },
  { keyword: '会员充值', category: 'stored_value', label: '会员储值充值', hardSensitive: true },
  { keyword: '储值卡', category: 'stored_value', label: '会员储值充值', hardSensitive: true },
  { keyword: '洗衣费', category: 'personal_service', label: '个人洗衣费', hardSensitive: false },
  { keyword: '干洗', category: 'personal_service', label: '个人干洗服务', hardSensitive: false },
  { keyword: '健身', category: 'personal_service', label: '健身娱乐', hardSensitive: true },
  { keyword: '按摩', category: 'personal_service', label: '按摩保健', hardSensitive: true },
  { keyword: 'SPA', category: 'personal_service', label: 'SPA 休闲', hardSensitive: true },
  { keyword: '足疗', category: 'personal_service', label: '足疗休闲', hardSensitive: true },
  { keyword: 'KTV', category: 'personal_service', label: '娱乐场所消费', hardSensitive: true },
  { keyword: '鲍参翅肚', category: 'luxury_food', label: '高档奢华菜品', hardSensitive: true },
  { keyword: '海参', category: 'luxury_food', label: '高档食材', hardSensitive: false },
  { keyword: '燕窝', category: 'luxury_food', label: '高档滋补品', hardSensitive: true },
];

const ALCOHOL_HIGH_RISK_THRESHOLD = 500;
const SPLIT_EVASION_DEFAULT_THRESHOLD = 2000;

const SUSPICIOUS_PDF_GENERATORS = [
  'photoshop',
  'adobe photoshop',
  'canva',
  'illustrator',
  '美图',
  'ps ',
  'wps edit',
  'pdf-editor',
  'tampered',
  'fake',
];

const TAMPER_KEYWORD_PATTERN =
  /伪造|篡改|PS|翻拍|字体不一致|排版错位|监制章缺失|印章模糊|印章异常|大写.*不一致|涂改|拼接|截图/;

const CHINA_HOLIDAY_MONTH_DAYS = new Set([
  '01-01',
  '05-01',
  '05-02',
  '05-03',
  '10-01',
  '10-02',
  '10-03',
]);

export interface SensitiveLineMatch {
  lineName: string;
  amount: number;
  matchedKeyword: string;
  label: string;
  category: SensitiveKeywordRule['category'];
  hardSensitive: boolean;
}

export function matchSensitiveLineItems(invoice: Invoice): {
  matches: SensitiveLineMatch[];
  totalExclusionAmount: number;
} {
  if (!invoice.lineItems || invoice.lineItems.length === 0) {
    return { matches: [], totalExclusionAmount: 0 };
  }
  const matches: SensitiveLineMatch[] = [];
  for (const li of invoice.lineItems) {
    const targetText = `${li.name || ''} ${li.specification || ''}`;
    const upperText = targetText.toUpperCase();
    const hit = SENSITIVE_LINE_ITEM_RULES.find((rule) =>
      upperText.includes(rule.keyword.toUpperCase())
    );
    if (hit) {
      matches.push({
        lineName: li.name,
        amount: round2(Number(li.amount || 0)),
        matchedKeyword: hit.keyword,
        label: hit.label,
        category: hit.category,
        hardSensitive: hit.hardSensitive,
      });
    }
  }
  const totalExclusionAmount = round2(matches.reduce((s, m) => s + m.amount, 0));
  return { matches, totalExclusionAmount };
}

export function calculateSensitiveExclusionAmount(invoices: Invoice[]): number {
  return round2(
    invoices.reduce((sum, inv) => sum + matchSensitiveLineItems(inv).totalExclusionAmount, 0)
  );
}

function parseDateToEpochDay(dateStr?: string): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor(d.getTime() / 86_400_000);
}

function isWeekendOrHoliday(dateStr?: string): { hit: boolean; reasonLabel: string } {
  if (!dateStr) return { hit: false, reasonLabel: '' };
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { hit: false, reasonLabel: '' };
  const monthDay = `${m[2]}-${m[3]}`;
  if (CHINA_HOLIDAY_MONTH_DAYS.has(monthDay)) {
    return { hit: true, reasonLabel: `法定节假日（${monthDay}）` };
  }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) {
    return { hit: true, reasonLabel: dow === 6 ? '周六非工作日' : '周日非工作日' };
  }
  return { hit: false, reasonLabel: '' };
}

function isLateNightTimestamp(ts?: string): { hit: boolean; hourLabel: string } {
  if (!ts) return { hit: false, hourLabel: '' };
  const m = ts.match(/\b(\d{2}):(\d{2})/);
  if (!m) return { hit: false, hourLabel: '' };
  const hour = Number(m[1]);
  if (hour >= 22 || hour < 6) {
    return { hit: true, hourLabel: `${m[1]}:${m[2]}` };
  }
  return { hit: false, hourLabel: '' };
}

function extractNumericSuffix(invoiceNumber: string): bigint | null {
  const digits = invoiceNumber.replace(/\D/g, '');
  if (digits.length < 4) return null;
  try {
    return BigInt(digits);
  } catch {
    return null;
  }
}

function normalizeCity(city?: string): string {
  return (city || '').replace(/市$/, '').trim();
}

/**
 * 规则 1 + 3 + 4：针对单张电子发票执行假票、敏感明细与连号风控扫描（供电子凭证中心与报销审单共用）
 */
export function analyzeInvoiceFraudSignals(params: {
  invoice: Invoice;
  allInvoices: Invoice[];
  allItems?: ExpenseItem[];
  allEmployees?: Employee[];
  managerApprovalThreshold?: number;
}): FraudRiskSignal[] {
  const {
    invoice,
    allInvoices,
    allItems = [],
    allEmployees = [],
    managerApprovalThreshold = SPLIT_EVASION_DEFAULT_THRESHOLD,
  } = params;
  const signals: FraudRiskSignal[] = [];

  // 规则 1：明细敏感品名扫描
  const { matches, totalExclusionAmount } = matchSensitiveLineItems(invoice);
  if (matches.length > 0) {
    const hasHighRiskAmount = totalExclusionAmount >= ALCOHOL_HIGH_RISK_THRESHOLD;
    const hasStoredValueOrTobacco = matches.some(
      (m) =>
        m.category === 'stored_value' ||
        m.matchedKeyword === '香烟' ||
        m.matchedKeyword === '雪茄'
    );
    const severity: FraudRiskSignal['severity'] =
      hasHighRiskAmount || hasStoredValueOrTobacco ? 'high' : 'warning';
    const itemDesc = matches
      .map((m) => `「${m.lineName}」¥${m.amount.toLocaleString()}`)
      .join('、');

    signals.push({
      id: `frd-sens-${invoice.id}`,
      code: 'FRAUD-LINE-SENSITIVE',
      severity,
      title: hasHighRiskAmount
        ? `票面明细命中高额敏感/酒水项（建议核减 ¥${totalExclusionAmount.toLocaleString()}）`
        : `票面明细含敏感消费项目（涉及 ¥${totalExclusionAmount.toLocaleString()}）`,
      detail: `发票 ${invoice.invoiceNumber}（${invoice.sellerName}）明细扫描检出 ${matches.length} 项敏感品名：${itemDesc}，合计 ¥${totalExclusionAmount.toLocaleString()}${
        hasHighRiskAmount ? `（超过单张 ¥${ALCOHOL_HIGH_RISK_THRESHOLD} 高风险阈值）` : ''
      }。`,
      evidenceField: `invoice.lineItems (${matches.map((m) => m.matchedKeyword).join('/')})`,
      suggestedAction: `建议财务核减非因公/违规敏感明细 ¥${totalExclusionAmount.toLocaleString()}，或退回员工补传分项合规清单与特批说明。`,
      suggestedExclusionAmount: totalExclusionAmount,
    });
  }

  // 规则 4：AI 伪造/篡改票据特征位 + PDF 元数据/XML 签名校验
  const tamperReasons: string[] = [];
  let hasHardTamper = false;

  if (invoice.tamperSignals && invoice.tamperSignals.length > 0) {
    tamperReasons.push(...invoice.tamperSignals);
    if (
      invoice.tamperSignals.some((t) =>
        /PS|篡改|伪造|监制章缺失|印章缺失|涂改|拼接|异常软件/.test(t)
      )
    ) {
      hasHardTamper = true;
    }
  }

  if (invoice.riskSignals && invoice.riskSignals.length > 0) {
    for (const rs of invoice.riskSignals) {
      if (
        rs.level === 'high' &&
        (TAMPER_KEYWORD_PATTERN.test(rs.message) || TAMPER_KEYWORD_PATTERN.test(rs.category))
      ) {
        if (!tamperReasons.includes(rs.message)) {
          tamperReasons.push(`${rs.category}：${rs.message}`);
        }
        hasHardTamper = true;
      }
    }
  }

  if (invoice.pdfGeneratorMeta) {
    const lowerMeta = invoice.pdfGeneratorMeta.toLowerCase();
    const badGen = SUSPICIOUS_PDF_GENERATORS.find((g) => lowerMeta.includes(g));
    if (badGen) {
      tamperReasons.push(`PDF 元数据生成器异常：检测到「${invoice.pdfGeneratorMeta}」二次编辑痕迹`);
      hasHardTamper = true;
    }
  }

  if (invoice.type === 'vat_electronic' && invoice.xmlSignatureValid === false) {
    tamperReasons.push('数电票 XML 税务数字签名缺失或校验未通过（疑似非税控原件）');
    hasHardTamper = true;
  }

  if (tamperReasons.length > 0) {
    signals.push({
      id: `frd-tamper-${invoice.id}`,
      code: 'FRAUD-AI-TAMPER',
      severity: hasHardTamper ? 'block' : 'high',
      title: hasHardTamper
        ? '疑似伪造/篡改电子票据（强制人工复核·锁定自动审批）'
        : 'AI 识别到票面视觉/版式可疑特征',
      detail: `发票 ${invoice.invoiceNumber}（${invoice.fileName}）检出 ${tamperReasons.length} 项防伪异常：${tamperReasons.join('；')}。`,
      evidenceField: 'invoice.tamperSignals / pdfGeneratorMeta / xmlSignatureValid',
      suggestedAction:
        '严禁自动或批量通过！请财务登录全国增值税发票查验平台人工核验原件，并要求员工提供原始数电票 XML/OFD 源文件与支付流水。',
    });
  }

  // 规则 3：连号发票与疑似拆分规避检测
  const sellerTaxId = (invoice.sellerTaxId || '').trim();
  const isValidTaxId =
    sellerTaxId.length >= 10 &&
    !sellerTaxId.includes('待核验') &&
    !sellerTaxId.includes('SIM-');
  const myNum = extractNumericSuffix(invoice.invoiceNumber);
  const myEpoch = parseDateToEpochDay(invoice.issueDate);
  const myOwner = allEmployees.find((e) => e.id === invoice.ownerId);

  if (isValidTaxId && myNum !== null && myEpoch !== null) {
    const consecutivePeers: Invoice[] = [];
    const sameDaySameMerchantPeers: Invoice[] = [];

    for (const other of allInvoices) {
      if (other.id === invoice.id) continue;
      if ((other.sellerTaxId || '').trim() !== sellerTaxId) continue;

      const otherOwner = allEmployees.find((e) => e.id === other.ownerId);
      const sameEmp = other.ownerId === invoice.ownerId;
      const sameDept =
        Boolean(myOwner?.departmentId) &&
        Boolean(otherOwner?.departmentId) &&
        myOwner?.departmentId === otherOwner?.departmentId;
      if (!sameEmp && !sameDept) continue;

      const otherEpoch = parseDateToEpochDay(other.issueDate);
      if (otherEpoch === null) continue;
      const dayDiff = Math.abs(myEpoch - otherEpoch);
      if (dayDiff > 7) continue;

      const otherNum = extractNumericSuffix(other.invoiceNumber);
      if (otherNum !== null) {
        const diffBig = myNum > otherNum ? myNum - otherNum : otherNum - myNum;
        if (diffBig >= 1n && diffBig <= 2n) {
          consecutivePeers.push(other);
        }
      }

      if (dayDiff === 0 && sameEmp) {
        sameDaySameMerchantPeers.push(other);
      }
    }

    if (consecutivePeers.length > 0) {
      const peerDesc = consecutivePeers
        .map((p) => `${p.invoiceNumber}（${p.issueDate} · ¥${p.totalAmount.toLocaleString()}）`)
        .join('、');
      signals.push({
        id: `frd-consec-${invoice.id}`,
        code: 'FRAUD-CONSECUTIVE-INV',
        severity: 'high',
        title: `7日内同销方连号发票预警（共关联 ${consecutivePeers.length + 1} 张）`,
        detail: `同销方（${invoice.sellerName}，税号 ${sellerTaxId}）在 7 日内由同一员工/同部门连续提交号段相差 ≤2 的发票：本票 ${invoice.invoiceNumber}（¥${invoice.totalAmount.toLocaleString()}）与 ${peerDesc} 连号，存在拆票套现或规避审批风险。`,
        evidenceField: `invoice.sellerTaxId (${sellerTaxId}) + invoiceNumber`,
        suggestedAction:
          '请核查是否将同一笔大额消费拆开开票以规避单笔限额或主管审批，建议合并单据复核支付水单。',
      });
    }

    if (sameDaySameMerchantPeers.length > 0) {
      const combined = round2(
        invoice.totalAmount + sameDaySameMerchantPeers.reduce((s, p) => s + p.totalAmount, 0)
      );
      const allIndividuallyBelow =
        invoice.totalAmount <= managerApprovalThreshold &&
        sameDaySameMerchantPeers.every((p) => p.totalAmount <= managerApprovalThreshold);

      if (combined > managerApprovalThreshold && allIndividuallyBelow) {
        signals.push({
          id: `frd-split-${invoice.id}`,
          code: 'FRAUD-SPLIT-EVASION',
          severity: 'high',
          title: `疑似同日同商户拆分报销规避审批阈值（累计 ¥${combined.toLocaleString()}）`,
          detail: `同一员工于 ${invoice.issueDate} 在「${invoice.sellerName}」提交 ${sameDaySameMerchantPeers.length + 1} 张同日发票，单张均低于 ¥${managerApprovalThreshold.toLocaleString()} 审批门槛，但当日累计达 ¥${combined.toLocaleString()}，疑似人为拆单规避主管/高管审批。`,
          evidenceField: `invoice.issueDate (${invoice.issueDate}) + sellerTaxId`,
          suggestedAction:
            '按合并累计金额重新评估审批权限，必要时升级至部门总监及财务人工复核。',
        });
      }
    }
  }

  // 防止同一张票在同一报销单外还有相同商户同日拆分（按 expenseItems 补充兜底）
  if (allItems.length > 0 && !signals.some((s) => s.code === 'FRAUD-SPLIT-EVASION')) {
    const linked = allItems.find((it) => it.invoiceId === invoice.id);
    if (linked) {
      const sameDayPeers = allItems.filter(
        (it) =>
          it.id !== linked.id &&
          it.employeeId === linked.employeeId &&
          it.incurredDate === linked.incurredDate &&
          it.merchant === linked.merchant &&
          it.reimbursementId !== linked.reimbursementId
      );
      if (sameDayPeers.length > 0) {
        const combined = round2(
          linked.amount + sameDayPeers.reduce((s, p) => s + p.amount, 0)
        );
        if (
          combined > managerApprovalThreshold &&
          linked.amount <= managerApprovalThreshold &&
          sameDayPeers.every((p) => p.amount <= managerApprovalThreshold)
        ) {
          signals.push({
            id: `frd-split-item-${invoice.id}`,
            code: 'FRAUD-SPLIT-EVASION',
            severity: 'high',
            title: `疑似跨报销单同日同商户拆单（累计 ¥${combined.toLocaleString()}）`,
            detail: `同一员工于 ${linked.incurredDate} 在「${linked.merchant}」跨多张报销单申报合计 ¥${combined.toLocaleString()}，超过单笔 ¥${managerApprovalThreshold.toLocaleString()} 审批门槛。`,
            evidenceField: `expenseItems.merchant (${linked.merchant}) + incurredDate`,
            suggestedAction: '请合并核验当日所有关联报销单及真实消费水单。',
          });
        }
      }
    }
  }

  return signals;
}

/**
 * 规则 1~5 全量整单风控体检引擎（供 ruleEngine、PlatformContext、FinanceAuditPage 与 ManagerWorkspacePages 共用）
 */
export function analyzeReimbursementFraudSignals(params: {
  reimbursement?: Pick<
    Reimbursement,
    'id' | 'code' | 'applicantId' | 'businessEventId' | 'expenseItemIds' | 'totalAmount'
  >;
  items: ExpenseItem[];
  invoices: Invoice[];
  allInvoices: Invoice[];
  allItems: ExpenseItem[];
  allEvents: BusinessEvent[];
  allEmployees: Employee[];
  allTransactions?: Transaction[];
  managerApprovalThreshold?: number;
}): FraudRiskSignal[] {
  const {
    reimbursement,
    items,
    invoices,
    allInvoices,
    allItems,
    allEvents,
    allEmployees,
    allTransactions = [],
    managerApprovalThreshold = SPLIT_EVASION_DEFAULT_THRESHOLD,
  } = params;

  const signals: FraudRiskSignal[] = [];
  const seenKey = new Set<string>();
  const pushUnique = (sig: FraudRiskSignal) => {
    const key = `${sig.code}::${sig.evidenceField}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    signals.push(sig);
  };

  // 1, 3, 4: 对本单关联的每张发票运行票面与连号/拆分/防伪检测
  for (const inv of invoices) {
    const invSignals = analyzeInvoiceFraudSignals({
      invoice: inv,
      allInvoices,
      allItems,
      allEmployees,
      managerApprovalThreshold,
    });
    for (const s of invSignals) pushUnique(s);
  }

  const applicantId = reimbursement?.applicantId || items[0]?.employeeId;
  const currentEvent = reimbursement?.businessEventId
    ? allEvents.find((e) => e.id === reimbursement.businessEventId)
    : items[0]?.businessEventId
    ? allEvents.find((e) => e.id === items[0].businessEventId)
    : undefined;

  const empEvents = allEvents.filter(
    (e) => e.ownerId === applicantId && e.type === 'business_travel'
  );
  const empComparisonItems = allItems.filter(
    (it) => it.employeeId === applicantId && it.status !== 'unmatched'
  );
  // 合并本单明细（避免调用方未把草稿明细合入 allItems 时漏检单内冲突）
  const empAllCandidateItems = [
    ...empComparisonItems,
    ...items.filter((cur) => !empComparisonItems.some((ex) => ex.id === cur.id)),
  ];

  // 2. 时空冲突交叉校验（同一员工同日跨城非起降/中转日消费，或异地酒店时间重叠）
  for (const item of items) {
    const itemCity = normalizeCity(item.city);
    const itemEpoch = parseDateToEpochDay(item.incurredDate);
    if (!itemCity || itemEpoch === null) continue;

    const isTransitLeg = item.categoryId === 'cat-flight' || item.categoryId === 'cat-train';

    // (2a) 与该员工的商旅出差行程交叉比对：若在出差中间日（非出发日/返程日）在非目的地城市发生非机票/火车类消费
    if (!isTransitLeg) {
      for (const evt of empEvents) {
        const destCity = normalizeCity(evt.destinationCity);
        const startEp = parseDateToEpochDay(evt.startDate);
        const endEp = parseDateToEpochDay(evt.endDate);
        if (!destCity || startEp === null || endEp === null) continue;
        // 严格中间驻留日（非出发/返程中转日）
        if (itemEpoch > startEp && itemEpoch < endEp && destCity !== itemCity) {
          pushUnique({
            id: `frd-geo-evt-${item.id}-${evt.id}`,
            code: 'FRAUD-SPATIOTEMPORAL',
            severity: 'high',
            title: `时空冲突预警：出差驻留${destCity}期间出现${itemCity}异地消费`,
            detail: `明细 ${item.code}（${item.incurredDate} · ${itemCity} · ${item.merchant} ¥${item.amount.toLocaleString()}）发生于该员工商旅事件「${evt.title}」（${evt.startDate} 至 ${evt.endDate} · 目的地${destCity}）的中间驻留日，非出发/返程中转日，存在异地替票或虚假报销嫌疑。`,
            evidenceField: `spatiotemporal:${item.incurredDate}:${itemCity}<>${destCity}`,
            suggestedAction:
              '请核对员工当日真实登机牌/铁路行程记录，确认是否存在他人发票混报或代报情形。',
          });
        }
      }
    }

    // (2b) 与该员工同日其他已提交或同单明细比对：同日两城同时发生非交通中转类消费（如两城同日酒店/同日市内打车餐饮）
    for (const peer of empAllCandidateItems) {
      if (peer.id === item.id) continue;
      const peerCity = normalizeCity(peer.city);
      if (!peerCity || peerCity === itemCity) continue;
      if (peer.incurredDate !== item.incurredDate) continue;

      const peerIsTransit = peer.categoryId === 'cat-flight' || peer.categoryId === 'cat-train';
      const hasSameDayTransit =
        isTransitLeg ||
        peerIsTransit ||
        allItems.some(
          (x) =>
            x.employeeId === applicantId &&
            x.incurredDate === item.incurredDate &&
            (x.categoryId === 'cat-flight' || x.categoryId === 'cat-train')
        );

      // 若两笔都是酒店，或当日并无机票/火车行程却在两座城市消费
      const bothHotels = item.categoryId === 'cat-hotel' && peer.categoryId === 'cat-hotel';
      if (bothHotels || !hasSameDayTransit) {
        pushUnique({
          id: `frd-geo-peer-${item.id}-${peer.id}`,
          code: 'FRAUD-SPATIOTEMPORAL',
          severity: 'high',
          title: bothHotels
            ? `异地酒店住宿冲突：${item.incurredDate} 同时申报${itemCity}与${peerCity}住宿`
            : `同日跨城消费冲突：${item.incurredDate} 在${itemCity}与${peerCity}同时产生费用`,
          detail: `员工在 ${item.incurredDate} 同时申报了${itemCity}「${item.merchant}」（¥${item.amount.toLocaleString()}）与${peerCity}「${peer.merchant}」（¥${peer.amount.toLocaleString()}），且当日无对应跨城机票/高铁行程佐证。`,
          evidenceField: `spatiotemporal:${item.incurredDate}:${[itemCity, peerCity].sort().join('<>')}`,
          suggestedAction:
            '请财务核实当日真实行程凭证，拦截重复住宿报销或非本人异地发票。',
        });
      }
    }
  }

  // 5. 周末/节假日或深夜异常办公消费提示（非出差场景）
  const isTravelContext = currentEvent?.type === 'business_travel';
  if (!isTravelContext) {
    for (const item of items) {
      const isCheckedCat = [
        'cat-meal',
        'cat-local-transport',
        'cat-hospitality',
        'cat-office',
      ].includes(item.categoryId);
      if (!isCheckedCat || item.amount < 200) continue;

      const weekendInfo = isWeekendOrHoliday(item.incurredDate);
      const linkedTxn = item.transactionId
        ? allTransactions.find((t) => t.id === item.transactionId)
        : undefined;
      const lateNightInfo = isLateNightTimestamp(linkedTxn?.transactedAt);

      if (weekendInfo.hit || lateNightInfo.hit) {
        const timeTag = [
          weekendInfo.hit ? weekendInfo.reasonLabel : '',
          lateNightInfo.hit ? `深夜 ${lateNightInfo.hourLabel}` : '',
        ]
          .filter(Boolean)
          .join('且');
        pushUnique({
          id: `frd-offhours-${item.id}`,
          code: 'FRAUD-OFFHOURS-WEEKEND',
          severity: 'warning',
          title: `非出差${timeTag}大额消费提示（¥${item.amount.toLocaleString()}）`,
          detail: `明细 ${item.code}（${item.incurredDate} · ${item.merchant} ¥${item.amount.toLocaleString()}）属于非商旅场景下的${timeTag}消费，需确认是否确属加班或紧急客户接待。`,
          evidenceField: `offhours:${item.id}:${item.incurredDate}`,
          suggestedAction: '建议核对加班审批/值班记录或客户拜访纪要后再放行。',
        });
      }
    }
  }

  return signals;
}

export function hasBlockingOrHighFraudRisk(signals?: FraudRiskSignal[]): boolean {
  if (!signals || signals.length === 0) return false;
  return signals.some((s) => s.severity === 'high' || s.severity === 'block');
}

export function getFraudSummary(signals?: FraudRiskSignal[]): {
  totalCount: number;
  highOrBlockCount: number;
  warningCount: number;
  hasCritical: boolean;
  totalSuggestedExclusion: number;
  highestSeverity: FraudRiskSignal['severity'] | 'none';
} {
  if (!signals || signals.length === 0) {
    return {
      totalCount: 0,
      highOrBlockCount: 0,
      warningCount: 0,
      hasCritical: false,
      totalSuggestedExclusion: 0,
      highestSeverity: 'none',
    };
  }
  const hasBlock = signals.some((s) => s.severity === 'block');
  const hasHigh = signals.some((s) => s.severity === 'high');
  const hasWarn = signals.some((s) => s.severity === 'warning');
  const highOrBlockCount = signals.filter(
    (s) => s.severity === 'high' || s.severity === 'block'
  ).length;
  const warningCount = signals.filter((s) => s.severity === 'warning').length;
  const totalSuggestedExclusion = round2(
    signals.reduce((sum, s) => sum + (s.suggestedExclusionAmount || 0), 0)
  );
  return {
    totalCount: signals.length,
    highOrBlockCount,
    warningCount,
    hasCritical: hasBlock || hasHigh,
    totalSuggestedExclusion,
    highestSeverity: hasBlock ? 'block' : hasHigh ? 'high' : hasWarn ? 'warning' : 'info',
  };
}
