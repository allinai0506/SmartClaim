import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  FileJson,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatCNY, PageHeader, StatusLabel } from '../../components/ui/CommonUI';
import { INITIAL_CATEGORIES } from '../../data/masterData';
import { GOVERNANCE_MODE_LIST, getGovernanceProfile } from '../../data/governanceModes';
import { POC_PRESET_TEMPLATES } from '../../data/pocTemplates';
import { usePlatform } from '../../store/PlatformContext';
import { PocConfig } from '../../types/domain';

type WizardTab = 'base' | 'org_budget' | 'people_projects' | 'standards' | 'json_io';

function clonePoc(tpl: PocConfig): PocConfig {
  return JSON.parse(JSON.stringify(tpl));
}

export const PocConfigWizardPage: React.FC = () => {
  const {
    state,
    activePocConfig,
    applyPocConfig,
    setEnterpriseGovernanceMode,
    resetDemoData,
    pushToast,
  } = usePlatform();

  const [draft, setDraft] = useState<PocConfig>(() =>
    clonePoc(activePocConfig || POC_PRESET_TEMPLATES[0])
  );
  const [activeTab, setActiveTab] = useState<WizardTab>('base');
  const [jsonBuffer, setJsonBuffer] = useState<string>('');
  const [jsonError, setJsonError] = useState<string>('');

  const handleSelectTemplate = (tpl: PocConfig) => {
    setDraft(clonePoc(tpl));
    setJsonError('');
    pushToast('已载入 POC 模板草稿', `${tpl.enterpriseName}，可按客户需求修改参数后点击「应用配置」`, 'info');
  };

  const handleExportJson = () => {
    const formatted = JSON.stringify(draft, null, 2);
    setJsonBuffer(formatted);
    setActiveTab('json_io');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(formatted).catch(() => {});
    }
    pushToast('POC 配置 JSON 已生成', '已同步至导出框并尝试写入剪贴板，便于保存客户定制方案', 'success');
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(jsonBuffer) as PocConfig;
      if (
        !parsed.enterpriseName ||
        !Array.isArray(parsed.legalEntities) ||
        !Array.isArray(parsed.departments) ||
        !Array.isArray(parsed.employees) ||
        !parsed.standards
      ) {
        setJsonError('JSON 结构不完整：必须包含 enterpriseName、legalEntities、departments、employees 与 standards。');
        return;
      }
      setDraft(parsed);
      setJsonError('');
      pushToast('JSON 配置导入成功', `已载入企业「${parsed.enterpriseName}」，请确认后点击「应用并激活」`, 'success');
    } catch (err) {
      setJsonError(`JSON 解析失败：${err instanceof Error ? err.message : '格式错误'}`);
    }
  };

  const handleAddDepartment = () => {
    const firstLe = draft.legalEntities[0]?.id || 'poc-le-1';
    const nextIdx = draft.departments.length + 1;
    setDraft((prev) => ({
      ...prev,
      departments: [
        ...prev.departments,
        {
          id: `poc-dept-custom-${Date.now()}`,
          name: `新增业务部门 ${nextIdx}`,
          code: `DEPT-0${nextIdx}`,
          legalEntityId: firstLe,
          budgetAmount: 100000,
          controlMode: 'hard_block',
        },
      ],
    }));
  };

  const handleAddProject = () => {
    const firstDept = draft.departments[0]?.id || 'poc-dept-1';
    const nextIdx = draft.projects.length + 1;
    setDraft((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          id: `poc-proj-custom-${Date.now()}`,
          code: `PRJ-NEW-0${nextIdx}`,
          name: `新客户交付项目 ${nextIdx}`,
          customerName: '目标客户企业',
          departmentId: firstDept,
          budgetAmount: 80000,
        },
      ],
    }));
  };

  const toggleCategory = (catId: string) => {
    setDraft((prev) => {
      const exists = prev.enabledCategoryIds.includes(catId);
      const next = exists
        ? prev.enabledCategoryIds.filter((id) => id !== catId)
        : [...prev.enabledCategoryIds, catId];
      return { ...prev, enabledCategoryIds: next.length > 0 ? next : prev.enabledCategoryIds };
    });
  };

  const totalDeptBudget = draft.departments.reduce((s, d) => s + Number(d.budgetAmount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="客户 POC 配置向导"
        subtitle="无需改代码，5 分钟按真实客户的企业组织、多法人、预算池、费用标准与审批路径动态生成隔离演示环境"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出 JSON</span>
            </button>
            <button
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置默认演示数据</span>
            </button>
            <button
              onClick={() => applyPocConfig(draft)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>应用并激活此 POC 企业</span>
            </button>
          </div>
        }
      />

      {/* 当前激活状态条 */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
          <span className="text-slate-600">当前运行企业：</span>
          <span className="font-semibold text-slate-900">{state.enterpriseName}</span>
          <span className="text-slate-300">·</span>
          <span className="text-xs font-medium text-blue-700">
            当前治理模式：{getGovernanceProfile(state.enterpriseGovernanceMode).name}
          </span>
          {state.activePocProfileId ? (
            <StatusLabel label={`已激活自定义 POC（${state.organizations.filter((o) => o.type === 'legal_entity').length} 法人 · ${state.budgets.length} 预算池 · ${state.policies.length} 条制度）`} tone="success" />
          ) : (
            <StatusLabel label="默认标准集团环境（上海云枢科技集团）" tone="neutral" />
          )}
        </div>
        <div className="text-xs text-slate-500">
          生效机制：应用后将实时重建组织、员工、项目、预算池、费用标准规则与审批阈值，所有页面立即按新企业运行。
        </div>
      </div>

      {/* 三套预置企业 POC 模板 */}
      <div>
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
          第一步：选择最贴近客户体量的预置企业模板
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {POC_PRESET_TEMPLATES.map((tpl) => {
            const selected = draft.templateType === tpl.templateType && draft.id === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectTemplate(tpl)}
                className={`text-left bg-white rounded-lg border p-4 transition-colors ${
                  selected ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{tpl.enterpriseName}</span>
                  {selected && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />}
                </div>
                <div className="text-xs text-blue-700 font-medium mt-1">{tpl.industry}</div>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">{tpl.description}</p>
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>{tpl.legalEntities.length} 法人 / {tpl.departments.length} 部门</span>
                  <span>一线住宿 ¥{tpl.standards.tier1HotelLimit}/晚</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 配置编辑器主体 */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="border-b border-slate-200 px-4 flex flex-wrap items-center gap-1 bg-slate-50">
          {(
            [
              { id: 'base', label: '1. 企业基础与法人主体' },
              { id: 'org_budget', label: `2. 部门与预算控制（${draft.departments.length}）` },
              { id: 'people_projects', label: `3. 员工与项目（${draft.employees.length}/${draft.projects.length}）` },
              { id: 'standards', label: '4. 费用标准、审批与启用类别' },
              { id: 'json_io', label: '5. JSON 导入/导出' },
            ] as { id: WizardTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-700 text-blue-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === 'base' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">客户企业名称</label>
                  <input
                    type="text"
                    value={draft.enterpriseName}
                    onChange={(e) => setDraft({ ...draft, enterpriseName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">行业与企业规模描述</label>
                  <input
                    type="text"
                    value={draft.industry}
                    onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* 中国三类企业治理模式配置 */}
              <div className="pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      企业治理与费控风格模式（适配民企 / 国企 / 外企差异化内控）
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      决定员工报销时是否强制关联事前申请、项目/WBS、外企反腐声明及预算余量透出方式；各模式共用同一套底层规则与总账守恒引擎。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEnterpriseGovernanceMode(draft.governanceMode || 'agile_private')
                    }
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    立即将所选模式应用到当前运行环境
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {GOVERNANCE_MODE_LIST.map((mode) => {
                    const isSelected = (draft.governanceMode || 'agile_private') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, governanceMode: mode.id })}
                        className={`text-left rounded-lg border p-3.5 transition-colors ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/20'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {mode.name}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">{mode.tagline}</p>
                        <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                          {mode.highlights.map((h) => (
                            <li key={h} className="leading-snug">
                              · {h}
                            </li>
                          ))}
                        </ul>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-slate-800">法人核算主体（支持多法人独立账套与规则）</div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        legalEntities: [
                          ...prev.legalEntities,
                          {
                            id: `poc-le-${Date.now()}`,
                            name: `${prev.enterpriseName}（新设子公司）`,
                            code: `SUB-0${prev.legalEntities.length + 1}`,
                            taxId: '91310115MA1K99881X',
                            costCenterCode: `CC-SUB-0${prev.legalEntities.length + 1}`,
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增法人主体
                  </button>
                </div>
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">法人名称</th>
                        <th className="text-left px-3 py-2 font-medium">主体编码</th>
                        <th className="text-left px-3 py-2 font-medium">纳税人识别号</th>
                        <th className="text-left px-3 py-2 font-medium">成本中心</th>
                        <th className="w-12 px-3 py-2"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {draft.legalEntities.map((le, idx) => (
                        <tr key={le.id}>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={le.name}
                              onChange={(e) => {
                                const next = [...draft.legalEntities];
                                next[idx] = { ...le, name: e.target.value };
                                setDraft({ ...draft, legalEntities: next });
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={le.code}
                              onChange={(e) => {
                                const next = [...draft.legalEntities];
                                next[idx] = { ...le, code: e.target.value };
                                setDraft({ ...draft, legalEntities: next });
                              }}
                              className="w-28 px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={le.taxId}
                              onChange={(e) => {
                                const next = [...draft.legalEntities];
                                next[idx] = { ...le, taxId: e.target.value };
                                setDraft({ ...draft, legalEntities: next });
                              }}
                              className="w-44 px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={le.costCenterCode}
                              onChange={(e) => {
                                const next = [...draft.legalEntities];
                                next[idx] = { ...le, costCenterCode: e.target.value };
                                setDraft({ ...draft, legalEntities: next });
                              }}
                              className="w-28 px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            {draft.legalEntities.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft({
                                    ...draft,
                                    legalEntities: draft.legalEntities.filter((x) => x.id !== le.id),
                                  })
                                }
                                className="text-slate-400 hover:text-rose-600"
                                title="删除法人"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'org_budget' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-600">
                  部门预算总额合计：<strong className="font-mono tabular-nums text-slate-900">{formatCNY(totalDeptBudget)}</strong>
                  （应用后将自动按 18% 历史已用 + 剩余可用生成部门预算池，控制模式直接生效于事前申请拦截）
                </div>
                <button
                  type="button"
                  onClick={handleAddDepartment}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增部门与预算池
                </button>
              </div>
              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">部门名称</th>
                      <th className="text-left px-3 py-2 font-medium">编码</th>
                      <th className="text-left px-3 py-2 font-medium">归属法人</th>
                      <th className="text-right px-3 py-2 font-medium">年度/季度预算额度 (元)</th>
                      <th className="text-left px-3 py-2 font-medium">超预算控制策略</th>
                      <th className="w-10 px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {draft.departments.map((dept, idx) => (
                      <tr key={dept.id}>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={dept.name}
                            onChange={(e) => {
                              const next = [...draft.departments];
                              next[idx] = { ...dept, name: e.target.value };
                              setDraft({ ...draft, departments: next });
                            }}
                            className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={dept.code}
                            onChange={(e) => {
                              const next = [...draft.departments];
                              next[idx] = { ...dept, code: e.target.value };
                              setDraft({ ...draft, departments: next });
                            }}
                            className="w-24 px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={dept.legalEntityId}
                            onChange={(e) => {
                              const next = [...draft.departments];
                              next[idx] = { ...dept, legalEntityId: e.target.value };
                              setDraft({ ...draft, departments: next });
                            }}
                            className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                          >
                            {draft.legalEntities.map((le) => (
                              <option key={le.id} value={le.id}>
                                {le.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min={1000}
                            step={5000}
                            value={dept.budgetAmount}
                            onChange={(e) => {
                              const next = [...draft.departments];
                              next[idx] = { ...dept, budgetAmount: Math.max(0, Number(e.target.value)) };
                              setDraft({ ...draft, departments: next });
                            }}
                            className="w-28 px-2 py-1 border border-slate-200 rounded text-xs font-mono text-right tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={dept.controlMode}
                            onChange={(e) => {
                              const next = [...draft.departments];
                              next[idx] = {
                                ...dept,
                                controlMode: e.target.value as 'hard_block' | 'soft_warn_exception',
                              };
                              setDraft({ ...draft, departments: next });
                            }}
                            className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                          >
                            <option value="hard_block">硬性阻断（超预算禁止提交）</option>
                            <option value="soft_warn_exception">柔性预警（允许超预算特批）</option>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {draft.departments.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  departments: draft.departments.filter((d) => d.id !== dept.id),
                                })
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'people_projects' && (
            <div className="space-y-6">
              <div>
                <div className="text-xs font-semibold text-slate-800 mb-2">
                  演示账号与角色映射（切换顶部 4 大角色时将自动切换为下方配置的真实姓名与职级）
                </div>
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">姓名</th>
                        <th className="text-left px-3 py-2 font-medium">角色</th>
                        <th className="text-left px-3 py-2 font-medium">职位</th>
                        <th className="text-left px-3 py-2 font-medium">职级</th>
                        <th className="text-left px-3 py-2 font-medium">所属部门</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {draft.employees.map((emp, idx) => (
                        <tr key={emp.id}>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={emp.name}
                              onChange={(e) => {
                                const next = [...draft.employees];
                                next[idx] = { ...emp, name: e.target.value };
                                setDraft({ ...draft, employees: next });
                              }}
                              className="w-28 px-2 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600">{emp.role}</td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={emp.title}
                              onChange={(e) => {
                                const next = [...draft.employees];
                                next[idx] = { ...emp, title: e.target.value };
                                setDraft({ ...draft, employees: next });
                              }}
                              className="w-40 px-2 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={emp.jobLevel}
                              onChange={(e) => {
                                const next = [...draft.employees];
                                next[idx] = { ...emp, jobLevel: e.target.value as typeof emp.jobLevel };
                                setDraft({ ...draft, employees: next });
                              }}
                              className="px-2 py-1 border border-slate-200 rounded text-xs bg-white font-mono"
                            >
                              {['P5', 'P6', 'P7', 'M1', 'M2', 'M3', 'VP'].map((lv) => (
                                <option key={lv} value={lv}>
                                  {lv}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={emp.departmentId}
                              onChange={(e) => {
                                const targetDept = draft.departments.find((d) => d.id === e.target.value);
                                const next = [...draft.employees];
                                next[idx] = {
                                  ...emp,
                                  departmentId: e.target.value,
                                  legalEntityId: targetDept?.legalEntityId || emp.legalEntityId,
                                };
                                setDraft({ ...draft, employees: next });
                              }}
                              className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                            >
                              {draft.departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-slate-800">成本与收入核算项目</div>
                  <button
                    type="button"
                    onClick={handleAddProject}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增项目
                  </button>
                </div>
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">项目编码</th>
                        <th className="text-left px-3 py-2 font-medium">项目名称</th>
                        <th className="text-left px-3 py-2 font-medium">客户单位</th>
                        <th className="text-right px-3 py-2 font-medium">项目预算 (元)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {draft.projects.map((p, idx) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 font-mono">{p.code}</td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={p.name}
                              onChange={(e) => {
                                const next = [...draft.projects];
                                next[idx] = { ...p, name: e.target.value };
                                setDraft({ ...draft, projects: next });
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={p.customerName}
                              onChange={(e) => {
                                const next = [...draft.projects];
                                next[idx] = { ...p, customerName: e.target.value };
                                setDraft({ ...draft, projects: next });
                              }}
                              className="w-40 px-2 py-1 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              value={p.budgetAmount}
                              onChange={(e) => {
                                const next = [...draft.projects];
                                next[idx] = { ...p, budgetAmount: Math.max(0, Number(e.target.value)) };
                                setDraft({ ...draft, projects: next });
                              }}
                              className="w-28 px-2 py-1 border border-slate-200 rounded text-xs font-mono text-right tabular-nums"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'standards' && (
            <div className="space-y-6">
              <div>
                <div className="text-xs font-semibold text-slate-800 mb-3">
                  费用制度标准（应用后将自动编译为财务规则中心的生效制度，真实拦截超标申请与报销）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(
                    [
                      { key: 'tier1HotelLimit', label: '一线城市住宿上限 (元/晚)' },
                      { key: 'tier2HotelLimit', label: '新一线/二线住宿上限 (元/晚)' },
                      { key: 'flightLimit', label: '国内单程机票上限 (元/次)' },
                      { key: 'mealDailyLimit', label: '出差餐饮补贴上限 (元/天)' },
                      { key: 'hospitalityPerCapitaLimit', label: '客户招待人均上限 (元/人)' },
                      { key: 'smallFastTrackLimit', label: '日常小额快审阈值 (元/单)' },
                      { key: 'highAmountApprovalThreshold', label: '大额升级财务总监阈值 (元)' },
                    ] as {
                      key:
                        | 'tier1HotelLimit'
                        | 'tier2HotelLimit'
                        | 'flightLimit'
                        | 'mealDailyLimit'
                        | 'hospitalityPerCapitaLimit'
                        | 'smallFastTrackLimit'
                        | 'highAmountApprovalThreshold';
                      label: string;
                    }[]
                  ).map((field) => (
                    <div key={field.key} className="border border-slate-200 rounded-md p-3">
                      <label className="block text-xs text-slate-600 mb-1.5">{field.label}</label>
                      <input
                        type="number"
                        min={50}
                        value={Number(draft.standards[field.key] ?? 0)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            standards: {
                              ...draft.standards,
                              [field.key]: Math.max(0, Number(e.target.value)),
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-3">审批路由阈值配置</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="border border-slate-200 rounded-md p-3">
                    <label className="block text-xs text-slate-600 mb-1.5">直属主管终审上限 (元)</label>
                    <input
                      type="number"
                      value={draft.approvalRules.directManagerLimit}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          approvalRules: {
                            ...draft.approvalRules,
                            directManagerLimit: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded"
                    />
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <label className="block text-xs text-slate-600 mb-1.5">CFO / VP 加签阈值 (元)</label>
                    <input
                      type="number"
                      value={draft.approvalRules.cfoThreshold}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          approvalRules: {
                            ...draft.approvalRules,
                            cfoThreshold: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded"
                    />
                  </div>
                  <div className="border border-slate-200 rounded-md p-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-medium text-slate-800">强制财务复核关卡</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">所有报销入账前必须经财务审核</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.approvalRules.financeReviewRequired}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          approvalRules: {
                            ...draft.approvalRules,
                            financeReviewRequired: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-blue-700"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-3">
                  V1.2 企业卡、供应商合同与 SaaS 订阅治理策略（应用后同步写入支付工具额度、供应商账期与统一规则中心）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(
                    [
                      { key: 'cardCreditLimit', label: '企业卡/虚拟卡默认授信额度 (元)', fallback: 80000 },
                      { key: 'cardSingleTxnLimit', label: '企业卡单笔授权上限 (元)', fallback: 10000 },
                      { key: 'cardPeriodLimit', label: '企业卡账期累计上限 (元)', fallback: 40000 },
                      { key: 'supplierPaymentTermsDays', label: '供应商默认对公账期 (天)', fallback: 30 },
                      { key: 'contractApprovalThreshold', label: '采购合同升级财务审批阈值 (元)', fallback: 50000 },
                      { key: 'saasRenewalReviewThreshold', label: 'SaaS 续费强制管理复核阈值 (元)', fallback: 20000 },
                      { key: 'saasMinUsageRatePct', label: 'SaaS 最低活跃席位预警线 (%)', fallback: 60 },
                    ] as const
                  ).map((field) => {
                    const currentV12 = draft.v12Config || {
                      cardCreditLimit: 80000,
                      cardSingleTxnLimit: 10000,
                      cardPeriodLimit: 40000,
                      supplierPaymentTermsDays: 30,
                      contractApprovalThreshold: 50000,
                      saasRenewalReviewThreshold: 20000,
                      saasMinUsageRatePct: 60,
                    };
                    return (
                      <div key={field.key} className="border border-slate-200 rounded-md p-3">
                        <label className="block text-xs text-slate-600 mb-1.5">{field.label}</label>
                        <input
                          type="number"
                          min={field.key === 'saasMinUsageRatePct' ? 10 : 1}
                          max={field.key === 'saasMinUsageRatePct' ? 100 : undefined}
                          value={Number(currentV12[field.key] ?? field.fallback)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              v12Config: {
                                ...currentV12,
                                [field.key]: Math.max(0, Number(e.target.value)),
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-2">启用费用类别（控制员工端可选费用科目）</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {INITIAL_CATEGORIES.map((cat) => {
                    const checked = draft.enabledCategoryIds.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className={`flex items-center gap-2 px-3 py-2 rounded-md border text-xs cursor-pointer ${
                          checked ? 'border-blue-600 bg-blue-50/40 text-slate-900' : 'border-slate-200 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat.id)}
                          className="accent-blue-700"
                        />
                        <span className="truncate">{cat.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'json_io' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600 inline-flex items-center gap-1.5">
                  <FileJson className="w-4 h-4 text-blue-600" />
                  <span>支持将当前客户 POC 配置保存为 JSON 文件，或在下次客户拜访前粘贴 JSON 一键还原配置。</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setJsonBuffer(JSON.stringify(draft, null, 2));
                      setJsonError('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    加载当前配置到文本框
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJsonBuffer('');
                      setJsonError('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    清空文本框
                  </button>
                  <button
                    type="button"
                    onClick={handleImportJson}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white shadow-xs hover:bg-teal-800 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    解析并导入草稿
                  </button>
                </div>
              </div>

              {jsonError && (
                <div className="px-3 py-2 rounded-md border border-rose-200 bg-rose-50 text-xs text-rose-700">
                  {jsonError}
                </div>
              )}

              <textarea
                rows={14}
                value={jsonBuffer}
                onChange={(e) => setJsonBuffer(e.target.value)}
                placeholder="点击右上角「加载当前配置到文本框」导出，或在此粘贴已保存的 POC 配置 JSON..."
                className="w-full p-3 font-mono text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
