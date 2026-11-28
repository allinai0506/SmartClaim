import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  CopyCheck,
  FileCode2,
  FileText,
  GitBranch,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Split,
  Upload,
  X,
} from 'lucide-react';
import { formatCNY, MetricStrip, PageHeader, StatusLabel } from '../../components/ui/CommonUI';
import { SIMULATED_OCR_TEMPLATES } from '../../engines/aiEngine';
import {
  analyzeInvoiceFraudSignals,
  getFraudSummary,
  matchSensitiveLineItems,
} from '../../engines/fraudDetectionEngine';
import { AiExecutionSource, parseVoucherFileWithFallback } from '../../services/aiClient';
import { usePlatform } from '../../store/PlatformContext';
import { Invoice } from '../../types/domain';

interface EVoucherCenterPageProps {
  scope: 'employee' | 'finance';
}

function generateFallbackXml(inv: Invoice): string {
  if (inv.xmlPreview) return inv.xmlPreview;
  return `<?xml version="1.0" encoding="UTF-8"?>
<EInvoice version="2.0" mode="SIMULATED_LOCAL_SANDBOX">
  <Header>
    <InvoiceCode>${inv.invoiceCode}</InvoiceCode>
    <InvoiceNumber>${inv.invoiceNumber}</InvoiceNumber>
    <InvoiceType>${inv.typeLabel}</InvoiceType>
    <IssueDate>${inv.issueDate}</IssueDate>
    <VerificationEngine>LOCAL_SIMULATED_ENGINE_NOT_REAL_TAX_API</VerificationEngine>
  </Header>
  <Seller>
    <Name>${inv.sellerName}</Name>
    <TaxId>${inv.sellerTaxId}</TaxId>
  </Seller>
  <Buyer>
    <Name>${inv.buyerName}</Name>
  </Buyer>
  <Summary>
    <AmountWithoutTax>${inv.amount.toFixed(2)}</AmountWithoutTax>
    <TaxAmount>${inv.taxAmount.toFixed(2)}</TaxAmount>
    <TotalAmount>${inv.totalAmount.toFixed(2)}</TotalAmount>
  </Summary>
</EInvoice>`;
}

function verificationBadge(status: Invoice['verificationStatus']) {
  if (status === 'verified') return { label: '模拟验真通过', tone: 'success' as const };
  if (status === 'duplicate') return { label: '重复发票拦截', tone: 'danger' as const };
  if (status === 'quarantined') return { label: '已隔离封存（保留原件）', tone: 'neutral' as const };
  if (status === 'red_flushed') return { label: '已红冲（禁止入账）', tone: 'danger' as const };
  if (status === 'voided') return { label: '已作废（禁止入账）', tone: 'danger' as const };
  if (status === 'mismatch') return { label: '验真异常/待查', tone: 'danger' as const };
  return { label: '待核验', tone: 'warning' as const };
}

export const EVoucherCenterPage: React.FC<EVoucherCenterPageProps> = ({ scope }) => {
  const {
    state,
    uploadSimulatedInvoice,
    batchImportSimulatedInvoices,
    resolveInvoiceAnomaly,
    setInvoiceTaxStatus,
    splitExpenseItemByInvoice,
    openTraceModal,
  } = usePlatform();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'verified' | 'duplicate' | 'invalid' | 'unlinked' | 'multi_item'
  >('all');
  const [drawerInvoiceId, setDrawerInvoiceId] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'voucher' | 'xml'>('voucher');
  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [isOcrUploading, setIsOcrUploading] = useState(false);
  const [ocrUploadStatus, setOcrUploadStatus] = useState<{
    source: AiExecutionSource;
    notice?: string;
  } | null>(null);
  const realFileInputRef = useRef<HTMLInputElement | null>(null);

  // 一票拆多明细 inline 表单状态
  const [splitItemId, setSplitItemId] = useState<string | null>(null);
  const [splitAmount, setSplitAmount] = useState<number>(200);
  const [splitCatId, setSplitCatId] = useState<string>('cat-meal');
  const [splitNote, setSplitNote] = useState<string>('酒店账单内拆分出的餐饮/会务明细');
  const [anomalyNote, setAnomalyNote] = useState<string>('');

  const handleRealVoucherUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || isOcrUploading) return;
    setIsOcrUploading(true);
    try {
      const res = await parseVoucherFileWithFallback(file);
      setOcrUploadStatus({ source: res.source, notice: res.notice });
      const created = uploadSimulatedInvoice(res.templateForLedger);
      setOcrModalOpen(false);
      setDrawerInvoiceId(created.id);
      setPreviewTab('voucher');
    } finally {
      setIsOcrUploading(false);
      if (realFileInputRef.current) realFileInputRef.current.value = '';
    }
  };

  const scopedInvoices = useMemo(() => {
    const base =
      scope === 'employee'
        ? state.invoices.filter((inv) => {
            const linked = state.expenseItems.filter((i) => i.invoiceId === inv.id);
            if (linked.length === 0) return true; // 允许员工查看自己刚上传尚未关联的票据
            return linked.some((i) => i.employeeId === state.currentUserId);
          })
        : state.invoices;

    const q = search.trim().toLowerCase();
    return base.filter((inv) => {
      const linkedItems = state.expenseItems.filter((i) => i.invoiceId === inv.id);
      if (statusFilter === 'verified' && inv.verificationStatus !== 'verified') return false;
      if (
        statusFilter === 'duplicate' &&
        inv.verificationStatus !== 'duplicate' &&
        inv.verificationStatus !== 'mismatch'
      )
        return false;
      if (
        statusFilter === 'invalid' &&
        inv.verificationStatus !== 'red_flushed' &&
        inv.verificationStatus !== 'voided' &&
        inv.verificationStatus !== 'quarantined'
      )
        return false;
      if (statusFilter === 'unlinked' && linkedItems.length > 0) return false;
      if (statusFilter === 'multi_item' && linkedItems.length <= 1) return false;
      if (q) {
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.invoiceCode.toLowerCase().includes(q) ||
          inv.sellerName.toLowerCase().includes(q) ||
          inv.buyerName.toLowerCase().includes(q) ||
          inv.typeLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.invoices, state.expenseItems, state.currentUserId, scope, search, statusFilter]);

  const totalAmount = scopedInvoices.reduce((s, inv) => s + inv.totalAmount, 0);
  const totalTax = scopedInvoices.reduce((s, inv) => s + inv.taxAmount, 0);
  const duplicateCount = state.invoices.filter(
    (inv) => inv.verificationStatus === 'duplicate' || inv.verificationStatus === 'mismatch'
  ).length;
  const invalidTaxCount = state.invoices.filter(
    (inv) =>
      inv.verificationStatus === 'red_flushed' ||
      inv.verificationStatus === 'voided' ||
      inv.verificationStatus === 'quarantined'
  ).length;
  const multiItemInvoiceCount = state.invoices.filter(
    (inv) => state.expenseItems.filter((i) => i.invoiceId === inv.id).length > 1
  ).length;
  const archivedInvoiceCount = state.invoices.filter((inv) =>
    state.archiveRecords.some((arc) => arc.invoiceIds.includes(inv.id))
  ).length;

  const activeInvoice = drawerInvoiceId
    ? state.invoices.find((i) => i.id === drawerInvoiceId) || null
    : null;
  const activeLinkedItems = activeInvoice
    ? state.expenseItems.filter((i) => i.invoiceId === activeInvoice.id)
    : [];
  const activeArchives = activeInvoice
    ? state.archiveRecords.filter((a) => a.invoiceIds.includes(activeInvoice.id))
    : [];
  const activeFraudSignals = useMemo(
    () =>
      activeInvoice
        ? analyzeInvoiceFraudSignals({
            invoice: activeInvoice,
            allInvoices: state.invoices,
            allItems: state.expenseItems,
            allEmployees: state.employees,
          })
        : [],
    [activeInvoice, state.invoices, state.expenseItems, state.employees]
  );
  const activeFraudSummary = useMemo(
    () => getFraudSummary(activeFraudSignals),
    [activeFraudSignals]
  );
  const activeSensitiveNames = useMemo(() => {
    if (!activeInvoice) return new Set<string>();
    return new Set(matchSensitiveLineItems(activeInvoice).matches.map((m) => m.lineName));
  }, [activeInvoice]);

  const handleConfirmSplit = () => {
    if (!splitItemId || splitAmount <= 0) return;
    splitExpenseItemByInvoice(splitItemId, splitAmount, splitCatId, splitNote);
    setSplitItemId(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={scope === 'finance' ? '电子凭证中心（发票池与归档监管）' : '我的电子发票与凭证夹'}
        subtitle="集中管理数电票 XML、PDF/OFD 原始凭证，支持批量模拟导入、重复发票拦截、一票多明细拆分与电子档案全链路追溯"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => batchImportSimulatedInvoices()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-blue-600" />
              <span>批量模拟导入数电票 (3张)</span>
            </button>
            <button
              type="button"
              onClick={() => setOcrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white shadow-xs hover:bg-teal-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>单张 OCR 入库 / 测试查重</span>
            </button>
          </div>
        }
      />

      {/* 明确合规标识：本地模拟验真引擎 */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
        <div className="text-xs text-amber-900 leading-relaxed">
          <strong className="font-semibold">本地模拟验真引擎（非税务总局实网连接）：</strong>
          本凭证中心内置的 OCR 识别、发票代码/号码查重、数电票 XML 结构解析及税额分摊计算均在<strong>本地沙箱环境模拟运行</strong>，未直连国家税务总局全国增值税发票查验平台。
        </div>
      </div>

      <MetricStrip
        items={[
          { label: '当前池内凭证', value: `${scopedInvoices.length} 张`, subtext: '含数电票/专票/电子客票' },
          { label: '价税合计总额', value: formatCNY(totalAmount), subtext: '按票面金额实时汇总' },
          { label: '可抵扣进项税额', value: formatCNY(totalTax, true), tone: 'success', subtext: '支持一票多明细按比例分摊' },
          {
            label: '重复 / 异常发票',
            value: `${duplicateCount} 张`,
            tone: duplicateCount > 0 ? 'danger' : 'success',
            subtext: '自动拦截重复报销风险',
          },
          {
            label: '一票多明细拆分',
            value: `${multiItemInvoiceCount} 张`,
            tone: 'default',
            subtext: '单张发票精确分摊多费用项',
          },
          {
            label: '已封装电子档案',
            value: `${archivedInvoiceCount} 张`,
            subtext: '与记账凭证/银行回单打包留存',
          },
        ]}
      />

      {/* 筛选工具栏 */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: '全部凭证' },
              { id: 'verified', label: '模拟验真通过' },
              { id: 'duplicate', label: `重复/异常 (${duplicateCount})` },
              { id: 'invalid', label: `红冲/作废/封存 (${invalidTaxCount})` },
              { id: 'multi_item', label: `一票多明细 (${multiItemInvoiceCount})` },
              { id: 'unlinked', label: '待关联费用' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                statusFilter === tab.id
                  ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索发票号码、代码、销方或购方..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      {/* 电子凭证台账表 */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">凭证格式 / 发票代码与号码</th>
                <th className="text-left px-4 py-2.5 font-medium">销售方 / 购买方</th>
                <th className="text-left px-4 py-2.5 font-medium">开票日期</th>
                <th className="text-right px-4 py-2.5 font-medium">不含税 / 税额 / 价税合计</th>
                <th className="text-left px-4 py-2.5 font-medium">模拟验真与查重状态</th>
                <th className="text-left px-4 py-2.5 font-medium">费用明细关联 (1:N)</th>
                <th className="text-left px-4 py-2.5 font-medium">归档状态</th>
                <th className="text-right px-4 py-2.5 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {scopedInvoices.map((inv) => {
                const linkedItems = state.expenseItems.filter((i) => i.invoiceId === inv.id);
                const linkedArchive = state.archiveRecords.find((a) => a.invoiceIds.includes(inv.id));
                const badge = verificationBadge(inv.verificationStatus);
                const formatLabel = inv.attachmentFormat || (inv.type === 'vat_electronic' ? 'XML+PDF' : 'PDF');
                const invFraudSignals = analyzeInvoiceFraudSignals({
                  invoice: inv,
                  allInvoices: state.invoices,
                  allItems: state.expenseItems,
                  allEmployees: state.employees,
                });
                const invFraudSummary = getFraudSummary(invFraudSignals);
                return (
                  <tr
                    key={inv.id}
                    className={
                      inv.verificationStatus === 'duplicate' ||
                      inv.verificationStatus === 'mismatch' ||
                      invFraudSummary.hasCritical
                        ? 'bg-rose-50/40 hover:bg-rose-50/70'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-semibold text-teal-800 border border-teal-200 bg-teal-50 px-1.5 py-0.5 rounded">
                          {formatLabel}
                        </span>
                        <span className="font-medium text-slate-900">{inv.typeLabel}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 mt-1 tabular-nums">
                        代码 {inv.invoiceCode} · 号码 {inv.invoiceNumber}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-[230px]">
                      <div className="font-medium text-slate-900 truncate" title={inv.sellerName}>
                        销：{inv.sellerName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5" title={inv.buyerName}>
                        购：{inv.buyerName}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {inv.issueDate}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{formatCNY(inv.totalAmount, true)}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        净 {formatCNY(inv.amount, true)} · 税 {formatCNY(inv.taxAmount, true)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel label={badge.label} tone={badge.tone} />
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {inv.verificationStatus === 'duplicate'
                          ? `与历史票 ${inv.duplicateOfInvoiceId || ''} 撞号`
                          : inv.verificationSource === 'live_llm_ocr'
                          ? '实时多模态识别 · 本地查重'
                          : '本地模拟验真引擎'}
                      </div>
                      {invFraudSignals.length > 0 && (
                        <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-600 shrink-0" />
                          <span>
                            反欺诈预警 ({invFraudSignals.length})：
                            {invFraudSignals[0].title}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {linkedItems.length === 0 ? (
                        <span className="text-amber-700 font-medium">未关联费用明细</span>
                      ) : linkedItems.length === 1 ? (
                        <div>
                          <div className="font-mono text-slate-800">{linkedItems[0].code}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                            {linkedItems[0].merchant}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                            <Layers className="w-3.5 h-3.5" />
                            <span>已拆分为 {linkedItems.length} 笔明细</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            合计 {formatCNY(linkedItems.reduce((s, i) => s + i.amount, 0))}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {linkedArchive ? (
                        <div>
                          <StatusLabel label="已电子归档" tone="success" />
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                            {linkedArchive.archiveNo}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">待付款后归档</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerInvoiceId(inv.id);
                            setPreviewTab('voucher');
                            setSplitItemId(null);
                          }}
                          className="text-blue-700 font-medium hover:underline"
                        >
                          查看原票/拆分
                        </button>
                        {linkedItems[0]?.businessEventId && (
                          <button
                            type="button"
                            onClick={() => openTraceModal(linkedItems[0].businessEventId!)}
                            className="text-slate-500 hover:text-slate-900"
                            title="追溯关联业务事件"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {scopedInvoices.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    当前筛选条件下没有电子凭证记录。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 原始凭证查看、XML 预览、异常处理与一票多明细拆分抽屉 */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs text-blue-700 font-medium">
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>电子凭证原件预览与分摊处理（本地模拟验真）</span>
                </div>
                <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                  {activeInvoice.typeLabel} · {activeInvoice.invoiceNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerInvoiceId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* 视图切换：版式票面 vs 数电票 XML 原文 */}
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('voucher')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                      previewTab === 'voucher'
                        ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>PDF / OFD 模拟票面</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('xml')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                      previewTab === 'xml'
                        ? 'bg-teal-50 text-teal-800 border border-teal-300 font-semibold'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>数电票 XML 结构报文</span>
                  </button>
                </div>
                <StatusLabel
                  label={verificationBadge(activeInvoice.verificationStatus).label}
                  tone={verificationBadge(activeInvoice.verificationStatus).tone}
                />
              </div>

              {previewTab === 'voucher' ? (
                <div className="border border-slate-300 rounded-lg bg-amber-50/20 p-5 space-y-4">
                  <div className="flex items-start justify-between border-b border-rose-200 pb-3">
                    <div>
                      <div className="text-base font-semibold text-rose-800 tracking-wide">
                        {activeInvoice.typeLabel}（模拟版式凭证）
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        附件文件：{activeInvoice.fileName} · OCR 置信度 {(activeInvoice.ocrConfidence * 100).toFixed(0)}% ·{' '}
                        {activeInvoice.verificationSource === 'live_llm_ocr'
                          ? '实时多模态模型识别'
                          : '本地模拟引擎'}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs text-slate-700 space-y-0.5 tabular-nums">
                      <div>发票代码：{activeInvoice.invoiceCode}</div>
                      <div>发票号码：{activeInvoice.invoiceNumber}</div>
                      <div>开票日期：{activeInvoice.issueDate}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="border border-slate-200 rounded p-3 bg-white">
                      <div className="text-[11px] text-slate-400">购买方信息</div>
                      <div className="font-medium text-slate-900 mt-1">{activeInvoice.buyerName}</div>
                    </div>
                    <div className="border border-slate-200 rounded p-3 bg-white">
                      <div className="text-[11px] text-slate-400">销售方信息</div>
                      <div className="font-medium text-slate-900 mt-1">{activeInvoice.sellerName}</div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        税号：{activeInvoice.sellerTaxId}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded overflow-hidden text-xs">
                    <div className="bg-white p-3">
                      <div className="text-slate-500">不含税金额</div>
                      <div className="font-mono font-semibold text-slate-900 text-sm mt-0.5 tabular-nums">
                        {formatCNY(activeInvoice.amount, true)}
                      </div>
                    </div>
                    <div className="bg-white p-3">
                      <div className="text-slate-500">增值税进项税额</div>
                      <div className="font-mono font-semibold text-emerald-700 text-sm mt-0.5 tabular-nums">
                        {formatCNY(activeInvoice.taxAmount, true)}
                      </div>
                    </div>
                    <div className="bg-white p-3">
                      <div className="text-slate-500">价税合计（小写）</div>
                      <div className="font-mono font-semibold text-slate-900 text-sm mt-0.5 tabular-nums">
                        {formatCNY(activeInvoice.totalAmount, true)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <pre className="bg-[#0F2423] text-teal-200 p-4 rounded-xl text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {generateFallbackXml(activeInvoice)}
                </pre>
              )}

              {/* V1.5 电子票据反欺诈体检面板（PDF 元数据、XML 签名、篡改视觉特征、敏感项与连号检测） */}
              <div
                className={`border rounded-lg p-4 space-y-3 text-xs ${
                  activeFraudSummary.hasCritical
                    ? 'border-rose-200 bg-rose-50/40'
                    : activeFraudSignals.length > 0
                    ? 'border-amber-200 bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        activeFraudSummary.hasCritical
                          ? 'bg-rose-600'
                          : activeFraudSignals.length > 0
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                    />
                    <span>电子票据反欺诈体检面板</span>
                  </span>
                  {activeFraudSummary.totalSuggestedExclusion > 0 ? (
                    <span className="font-semibold text-rose-700 tabular-nums">
                      建议剔除敏感金额：{formatCNY(activeFraudSummary.totalSuggestedExclusion)}
                    </span>
                  ) : (
                    <span className="text-slate-600">
                      {activeFraudSignals.length === 0
                        ? '验签与明细体检通过'
                        : `检出 ${activeFraudSignals.length} 项风控特征`}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                  <div>
                    <div className="text-slate-500">PDF/版式生成器来源</div>
                    <div
                      className={`mt-0.5 font-medium ${
                        activeInvoice.pdfGeneratorMeta &&
                        /photoshop|canva|wps|illustrator|edited|modified/i.test(
                          activeInvoice.pdfGeneratorMeta
                        )
                          ? 'text-rose-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {activeInvoice.pdfGeneratorMeta || '国家税务总局数电票标准生成器'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">数电票 XML 签名核验</div>
                    <div
                      className={`mt-0.5 font-medium ${
                        activeInvoice.xmlSignatureValid === false
                          ? 'text-rose-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {activeInvoice.xmlSignatureValid === false
                        ? '验签失败（疑似后期修改）'
                        : '签名完整有效（模拟）'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">多模态视觉篡改特征</div>
                    <div
                      className={`mt-0.5 font-medium ${
                        activeInvoice.tamperSignals && activeInvoice.tamperSignals.length > 0
                          ? 'text-rose-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {activeInvoice.tamperSignals && activeInvoice.tamperSignals.length > 0
                        ? `${activeInvoice.tamperSignals.length} 项疑似篡改线索`
                        : '未见字体/像素重绘异常'}
                    </div>
                  </div>
                </div>

                {activeFraudSignals.length > 0 && (
                  <div className="divide-y divide-rose-200/60 border-t border-slate-200 pt-2">
                    {activeFraudSignals.map((sig) => (
                      <div key={sig.id} className="py-2 first:pt-1 last:pb-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-rose-900">
                            [{sig.code}] {sig.title}
                          </span>
                          <span className="text-slate-500">证据字段：{sig.evidenceField}</span>
                        </div>
                        <div className="text-slate-700 leading-relaxed">{sig.detail}</div>
                        <div className="text-slate-500">处置建议：{sig.suggestedAction}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 多模态提取的票面商品明细与敏感项预警 */}
              {activeInvoice.lineItems && activeInvoice.lineItems.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      票面商品 / 服务明细（共 {activeInvoice.lineItems.length} 项
                      {activeSensitiveNames.size > 0
                        ? ` · 含 ${activeSensitiveNames.size} 项敏感项`
                        : ''}
                      ）
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {activeInvoice.verificationSource === 'live_llm_ocr'
                        ? '实时多模态识别抽取'
                        : '本地规则解析'}
                    </span>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-white border-b border-slate-200 text-[11px] text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-medium">项目名称 / 规格</th>
                        <th className="px-3 py-2 font-medium text-right">数量</th>
                        <th className="px-3 py-2 font-medium text-right">单价</th>
                        <th className="px-4 py-2 font-medium text-right">金额</th>
                        <th className="px-4 py-2 font-medium">税率</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeInvoice.lineItems.map((li, idx) => {
                        const isSensitive = activeSensitiveNames.has(li.name);
                        return (
                          <tr key={idx} className={isSensitive ? 'bg-rose-50/60' : undefined}>
                            <td
                              className={`px-4 py-2 font-medium ${
                                isSensitive ? 'text-rose-800' : 'text-slate-800'
                              }`}
                            >
                              {isSensitive && (
                                <span className="inline-flex items-center gap-1 mr-1.5 text-rose-700 font-semibold">
                                  <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
                                  [敏感项]
                                </span>
                              )}
                              {li.name}
                              {li.specification && (
                                <span className="ml-1 text-[11px] font-normal text-slate-500">
                                  ({li.specification})
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                              {li.quantity ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                              {formatCNY(li.unitPrice, true)}
                            </td>
                            <td
                              className={`px-4 py-2 text-right tabular-nums font-medium ${
                                isSensitive ? 'text-rose-800 font-semibold' : 'text-slate-900'
                              }`}
                            >
                              {formatCNY(li.amount, true)}
                            </td>
                            <td className="px-4 py-2 text-slate-500 tabular-nums">
                              {li.taxRate || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {activeInvoice.riskSignals && activeInvoice.riskSignals.length > 0 && (
                <div className="border border-amber-200 bg-amber-50/70 rounded-lg p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>多模态票面风险线索（共 {activeInvoice.riskSignals.length} 项）</span>
                  </div>
                  <div className="space-y-1.5">
                    {activeInvoice.riskSignals.map((sig, idx) => (
                      <div
                        key={idx}
                        className={`rounded border bg-white px-3 py-2 ${
                          sig.level === 'high'
                            ? 'border-rose-200 text-rose-800'
                            : 'border-amber-200 text-amber-900'
                        }`}
                      >
                        <div className="font-medium">
                          [{sig.level === 'high' ? '高风险' : sig.level === 'warning' ? '风险预警' : '提示'} · {sig.category}]{' '}
                          {sig.message}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 异常发票处置区（重复/验真失败时显示） */}
              {(activeInvoice.verificationStatus === 'duplicate' ||
                activeInvoice.verificationStatus === 'mismatch') && (
                <div className="border border-rose-200 bg-rose-50/70 rounded-lg p-4 space-y-3">
                  <div className="flex items-start gap-2 text-xs text-rose-800">
                    <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold">检测到发票重复或验真异常，已阻断自动入账</div>
                      <div className="mt-0.5">
                        {activeInvoice.duplicateOfInvoiceId
                          ? `该票据与池内历史发票（${activeInvoice.duplicateOfInvoiceId}）发票代码及号码完全一致。`
                          : '该票据处于验真失败/待复核状态。'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={anomalyNote}
                    onChange={(e) => setAnomalyNote(e.target.value)}
                    placeholder="填写财务异常处置说明（如：确认为重复扫描件予以隔离 / 人工核对红冲重开票据后放行）"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-rose-200 rounded"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resolveInvoiceAnomaly(
                          activeInvoice.id,
                          'quarantine_duplicate',
                          anomalyNote.trim() || '确认重复发票，执行隔离封存并留痕'
                        );
                        setAnomalyNote('');
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded bg-rose-700 text-white hover:bg-rose-800"
                    >
                      确认重复并隔离封存
                    </button>
                    {scope === 'finance' && (
                      <button
                        type="button"
                        onClick={() => {
                          resolveInvoiceAnomaly(
                            activeInvoice.id,
                            'mark_verified_manual',
                            anomalyNote.trim() || '财务人工查验红字冲销依据后核准放行'
                          );
                          setAnomalyNote('');
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        人工查验无误 · 标记放行
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 红冲 / 作废 / 已隔离封存凭证状态提示（原件保留审计留痕） */}
              {(activeInvoice.verificationStatus === 'red_flushed' ||
                activeInvoice.verificationStatus === 'voided' ||
                activeInvoice.verificationStatus === 'quarantined') && (
                <div className="border border-amber-200 bg-amber-50/70 rounded-lg p-4 text-xs text-amber-900 space-y-1">
                  <div className="font-semibold">
                    当前凭证处于「{verificationBadge(activeInvoice.verificationStatus).label}」状态
                  </div>
                  <div>说明：{activeInvoice.invalidReason || '已标记不可用于报销入账'}</div>
                  <div className="text-[11px] text-amber-800">
                    合规保障：原始电子文件与 XML 报文已完整封存保留备查（严禁物理删除），规则引擎将强控拦截该票据进入报销流。
                  </div>
                </div>
              )}

              {/* 财务税务状态监管操作：红冲 / 作废标记 */}
              {scope === 'finance' && activeInvoice.verificationStatus === 'verified' && (
                <div className="border border-slate-200 bg-slate-50 rounded-lg p-4 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-800">
                    财务税务状态监管（红冲 / 作废登记 · 保留原始电子凭证）
                  </div>
                  <input
                    type="text"
                    value={anomalyNote}
                    onChange={(e) => setAnomalyNote(e.target.value)}
                    placeholder="填写红冲或作废原因（如：销方已开具红字信息表冲红原票 / 抬头开错已作废重开）"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInvoiceTaxStatus(
                          activeInvoice.id,
                          'red_flushed',
                          anomalyNote.trim() || '销方已开具红字数电票冲红，原票禁止报销入账'
                        );
                        setAnomalyNote('');
                      }}
                      className="px-3 py-1.5 font-medium rounded border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                    >
                      标记为已红冲
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInvoiceTaxStatus(
                          activeInvoice.id,
                          'voided',
                          anomalyNote.trim() || '财务核验该发票已作废，禁止继续入账抵扣'
                        );
                        setAnomalyNote('');
                      }}
                      className="px-3 py-1.5 font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    >
                      标记为已作废
                    </button>
                  </div>
                </div>
              )}

              {/* 关联费用明细与一票拆多明细操作 */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    发票关联的费用明细（共 {activeLinkedItems.length} 笔 · 1 票可分摊至 N 笔明细）
                  </span>
                </div>
                {activeLinkedItems.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500">
                    此发票暂未关联任何费用明细，可在「我的消费与报销」中匹配至对应业务事件。
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {activeLinkedItems.map((item) => {
                      const cat = state.categories.find((c) => c.id === item.categoryId);
                      const isSplitEditing = splitItemId === item.id;
                      const canSplit =
                        item.amount > 100 &&
                        (!item.reimbursementId ||
                          state.reimbursements.find((r) => r.id === item.reimbursementId)?.status === 'draft');
                      return (
                        <div key={item.id} className="p-4 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="font-medium text-slate-900">
                                <span className="font-mono text-slate-500 mr-2">{item.code}</span>
                                {cat?.name || item.categoryId} · {item.merchant}
                              </div>
                              <div className="text-slate-500 mt-0.5">{item.businessNote}</div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="font-semibold text-slate-900">{formatCNY(item.amount, true)}</div>
                              <div className="text-[11px] text-emerald-700">
                                分摊税额 {formatCNY(item.taxAmount, true)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-3 text-[11px] text-slate-500">
                              <span>报销单：{item.reimbursementId || '尚未入单'}</span>
                              {item.businessEventId && (
                                <button
                                  type="button"
                                  onClick={() => openTraceModal(item.businessEventId!)}
                                  className="text-blue-700 hover:underline inline-flex items-center gap-1"
                                >
                                  <GitBranch className="w-3 h-3" />
                                  追溯事件 {item.businessEventId}
                                </button>
                              )}
                            </div>
                            {canSplit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSplitItemId(isSplitEditing ? null : item.id);
                                  setSplitAmount(Math.round(item.amount * 0.3));
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-blue-700 font-medium hover:bg-blue-100"
                              >
                                <Split className="w-3 h-3" />
                                <span>一票拆出第二笔费用明细</span>
                              </button>
                            )}
                          </div>

                          {isSplitEditing && (
                            <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded space-y-2.5">
                              <div className="text-[11px] font-semibold text-slate-800">
                                从当前明细（{formatCNY(item.amount)}）拆出独立科目明细，进项税额按金额比例自动守恒分摊
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] text-slate-600 mb-1">拆出金额 (元)</label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={item.amount - 1}
                                    value={splitAmount}
                                    onChange={(e) => setSplitAmount(Number(e.target.value))}
                                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-600 mb-1">拆出费用科目</label>
                                  <select
                                    value={splitCatId}
                                    onChange={(e) => setSplitCatId(e.target.value)}
                                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                                  >
                                    {state.categories.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name} ({c.accountCode})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div>
                                <label className="block text-[11px] text-slate-600 mb-1">拆出明细业务说明</label>
                                <input
                                  type="text"
                                  value={splitNote}
                                  onChange={(e) => setSplitNote(e.target.value)}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                                />
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSplitItemId(null)}
                                  className="px-2.5 py-1 text-xs border border-slate-300 bg-white rounded text-slate-600"
                                >
                                  取消
                                </button>
                                <button
                                  type="button"
                                  onClick={handleConfirmSplit}
                                  className="px-3 py-1 text-xs bg-blue-700 text-white rounded font-medium hover:bg-blue-800"
                                >
                                  确认拆分并按比例分摊税额
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 电子会计档案关联 */}
              {activeArchives.length > 0 && (
                <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-4 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>已封装至电子会计档案</span>
                  </div>
                  {activeArchives.map((arc) => (
                    <div key={arc.id} className="font-mono text-slate-700">
                      档案号 {arc.archiveNo} · 保管期限 {arc.retentionYears} 年 · 摘要哈希 {arc.integrityHash}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 单张 OCR 模拟上传 / 重复发票测试弹窗 */}
      {ocrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">单张发票多模态 OCR 入库与重复票测试</h3>
              <button
                type="button"
                onClick={() => setOcrModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* 真实文件多模态上传区 */}
              <div className="rounded-lg border border-teal-200/80 bg-teal-50/30 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                    <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                    <span>真实上传发票/小票/水单（多模态模型抽取明细 + 本地查重入库）</span>
                  </div>
                  {ocrUploadStatus && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          ocrUploadStatus.source === 'live_llm' ? 'bg-teal-600' : 'bg-slate-400'
                        }`}
                      />
                      {ocrUploadStatus.source === 'live_llm' ? '实时模型模式' : '本地规则兜底模式'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  支持 JPG、PNG、WEBP、PDF（10MB 以内）。服务端实时抽取票面字段、商品级敏感项（如烟酒/洗衣费）与篡改翻拍线索；未配置模型密钥时自动回退本地规则解析。
                </p>
                <input
                  ref={realFileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  className="hidden"
                  onChange={(e) => void handleRealVoucherUpload(e.target.files)}
                />
                <button
                  type="button"
                  disabled={isOcrUploading}
                  onClick={() => realFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-50"
                >
                  {isOcrUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{isOcrUploading ? '多模态识别并查重入库中…' : '选择本地图片 / PDF 识别入库'}</span>
                </button>
              </div>

              <div className="border-t border-slate-200 pt-3 text-xs text-slate-500">
                或选择预置样例票据执行快速 OCR 与撞号查重测试（重复票据将被立即拦截并标红）：
              </div>
              {SIMULATED_OCR_TEMPLATES.map((tpl) => {
                const isDupTpl = tpl.invoice.verificationStatus === 'duplicate';
                return (
                  <div
                    key={tpl.id}
                    className={`border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isDupTpl ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">{tpl.label}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{tpl.description}</div>
                      <div className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                        {tpl.invoice.sellerName} · {formatCNY(tpl.invoice.totalAmount)} · 号码 {tpl.invoice.invoiceNumber}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const created = uploadSimulatedInvoice(tpl);
                        setOcrModalOpen(false);
                        setDrawerInvoiceId(created.id);
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                        isDupTpl
                          ? 'bg-rose-700 text-white hover:bg-rose-800'
                          : 'bg-teal-700 text-white shadow-xs hover:bg-teal-800 transition-colors'
                      }`}
                    >
                      <CopyCheck className="w-3.5 h-3.5" />
                      <span>{isDupTpl ? '触发重复拦截' : '模拟 OCR 入库'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
