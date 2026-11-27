import React, { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { PageHeader, StatusLabel, formatCNY } from '../../components/ui/CommonUI';
import { usePlatform } from '../../store/PlatformContext';
import { PageId } from '../../types/domain';

export const SystemAdminView: React.FC<{ page: PageId }> = ({ page }) => {
  const { state, pushToast } = usePlatform();
  const [empSearch, setEmpSearch] = useState('');
  const [integrations, setIntegrations] = useState([
    {
      id: 'int-1',
      name: '用友/金蝶 ERP 总账接口',
      category: '财务核算集成',
      endpoint: 'ERP-GL-SYNC-V3',
      lastSync: '2026-11-25 09:30',
      enabled: true,
    },
    {
      id: 'int-2',
      name: '携程商旅 & 航旅纵横直连',
      category: '商旅消费同步',
      endpoint: 'TRAVEL-ORDER-FEED',
      lastSync: '2026-11-25 10:15',
      enabled: true,
    },
    {
      id: 'int-3',
      name: '国家税务总局数电票查验接口',
      category: '电子发票验真',
      endpoint: 'TAX-EINVOICE-CHECK',
      lastSync: '2026-11-25 10:20',
      enabled: true,
    },
    {
      id: 'int-4',
      name: '招商银行 CBS / 工商银行银企直联',
      category: '资金支付通道',
      endpoint: 'BANK-CBS-PAY',
      lastSync: '2026-11-25 09:50',
      enabled: true,
    },
    {
      id: 'int-5',
      name: '滴滴企业版出行月结对账',
      category: '市内交通聚合',
      endpoint: 'DIDI-ENT-BILL',
      lastSync: '2026-11-25 08:00',
      enabled: true,
    },
  ]);

  if (page === 'sys-orgs') {
    const entities = state.organizations.filter((o) => o.type === 'legal_entity');
    const depts = state.organizations.filter((o) => o.type === 'department');
    return (
      <div className="space-y-5">
        <PageHeader
          title="组织管理"
          subtitle="维护集团法人主体、纳税人识别号、成本中心与业务部门层级架构。"
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
              法人主体 ({entities.length})
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {entities.map((e) => (
                <div key={e.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{e.name}</div>
                    <div className="font-mono text-slate-500 mt-0.5">
                      {e.code} · 税号 {e.taxId} · 成本中心 {e.costCenterCode}
                    </div>
                  </div>
                  <StatusLabel label="启用" tone="success" />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-900">
              业务部门 ({depts.length})
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {depts.map((d) => {
                const head = state.employees.find((e) => e.id === d.headEmployeeId);
                const le = entities.find((e) => e.id === d.legalEntityId);
                const memberCnt = state.employees.filter((e) => e.departmentId === d.id).length;
                return (
                  <div key={d.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900">{d.name}</div>
                      <div className="text-slate-500 mt-0.5">
                        隶属：{le?.name} · 负责人：{head?.name} · 成员 {memberCnt} 人
                      </div>
                    </div>
                    <span className="font-mono text-slate-400">{d.costCenterCode}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'sys-employees') {
    const q = empSearch.trim().toLowerCase();
    const list = state.employees.filter(
      (e) =>
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.empNo.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q)
    );
    return (
      <div className="space-y-5">
        <PageHeader
          title="员工管理"
          subtitle={`全集团共 ${state.employees.length} 名在职员工，关联职级费用标准、审批汇报线与报销收款银行账户。`}
          actions={
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="搜索姓名、工号或岗位..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
              />
            </div>
          }
        />
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="px-4 py-3 font-medium">工号 / 姓名</th>
                  <th className="px-4 py-3 font-medium">岗位与职级</th>
                  <th className="px-4 py-3 font-medium">所属部门</th>
                  <th className="px-4 py-3 font-medium">直属上级</th>
                  <th className="px-4 py-3 font-medium">收款银行账号</th>
                  <th className="px-4 py-3 font-medium text-right">未冲销借款</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((e) => {
                  const dept = state.organizations.find((o) => o.id === e.departmentId);
                  const mgr = state.employees.find((m) => m.id === e.managerId);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{e.name}</div>
                        <div className="font-mono text-slate-400">{e.empNo}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="text-slate-800">{e.title}</div>
                        <div className="font-mono text-slate-500">{e.jobLevelLabel}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{dept?.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{mgr?.name || '董事会'}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">
                        {e.bankName} · {e.bankAccount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {e.advanceBalance > 0 ? formatCNY(e.advanceBalance) : '¥0'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'sys-roles') {
    const matrix = [
      {
        role: '普通员工 (Employee)',
        demoUser: '张明（大客户销售经理）',
        menus: 'A. 员工工作台全部模块',
        perms: '自然语言发起申请、同步消费、传票查重、生成与提交报销、查看个人预算与进度',
      },
      {
        role: '部门管理者 (Manager)',
        demoUser: '陈志远（华东销售总监）',
        menus: 'C. 管理者工作台 + A. 员工工作台',
        perms: '审批事前申请与例外单（通过/拒绝/转交/补正）、监控部门预算、项目费用与风险分析',
      },
      {
        role: '财务专员/经理 (Finance)',
        demoUser: '林静（费用审核与税务经理）',
        menus: 'B. 财务管理中心 + A. 员工工作台',
        perms: '费用精审与低风险批审、配置与测试费用规则、预算编制调剂、会计制证、银企付款与归档',
      },
      {
        role: '系统管理员 (Admin)',
        demoUser: '周维（财务数字化架构师）',
        menus: '全平台 A/B/C/D 全部模块',
        perms: '维护组织架构、员工主数据、RBAC 权限、审批流路由、外部系统集成与操作审计日志',
      },
    ];
    return (
      <div className="space-y-5">
        <PageHeader
          title="角色权限矩阵 (RBAC)"
          subtitle="严格遵循职责分离（SoD）原则，确保不同角色进入符合其业务职责的工作台并受权限边界约束。"
        />
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-medium">角色名称</th>
                <th className="px-4 py-3 font-medium">演示默认账号</th>
                <th className="px-4 py-3 font-medium">可见工作台范围</th>
                <th className="px-4 py-3 font-medium">核心功能权限</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrix.map((r) => (
                <tr key={r.role}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.role}</td>
                  <td className="px-4 py-3 text-slate-700">{r.demoUser}</td>
                  <td className="px-4 py-3 text-blue-700 font-medium">{r.menus}</td>
                  <td className="px-4 py-3 text-slate-600">{r.perms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (page === 'sys-workflows') {
    const flows = [
      {
        name: '常规差旅事前申请审批流',
        trigger: '申请总额 ≤ ¥10,000 且预算充足',
        steps: '直属部门总监（SLA 24h） → 自动生效并锁定预算占用',
        timeoutAction: '超过 24h 自动触发超时告警并推送管理者待办',
      },
      {
        name: '大额或超预算升级审批流',
        trigger: '申请总额 > ¥15,000 或超出可用预算',
        steps: '直属部门总监 → 财务预算复核（林静） → 集团 CFO 特批（方正华）',
        timeoutAction: '超过 48h 升级推送集团运营通知',
      },
      {
        name: '低风险合规报销自动/批量审核通道',
        trigger: '规则引擎全部通过 + 发票验真唯一 + 在事前预算内',
        steps: '业务审批 → 财务低风险批量通过 → 自动核算制证 → 银企付款归档',
        timeoutAction: 'T+1 工作日内完成自动结算',
      },
      {
        name: '高风险异常与超标例外审批流',
        trigger: '触发重复发票 / 住宿超标 / 招待超人均 / 缺少凭证',
        steps: '阻断项退回员工补正；超标例外经总监签批 → 财务人工精审记录理由',
        timeoutAction: '禁止 AI 或系统自动放行，必须人工介入',
      },
    ];
    return (
      <div className="space-y-5">
        <PageHeader
          title="审批流程引擎配置"
          subtitle="工作流引擎负责动态路由、任务分配、SLA 超时监控、转交与异常退回处理。"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {flows.map((f) => (
            <div key={f.name} className="bg-white border border-slate-200 rounded-lg p-5 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900">{f.name}</div>
              <div className="text-slate-500">触发条件：{f.trigger}</div>
              <div className="text-slate-800 font-medium pt-1">路由链路：{f.steps}</div>
              <div className="text-amber-700">超时与风控策略：{f.timeoutAction}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'sys-integrations') {
    return (
      <div className="space-y-5">
        <PageHeader
          title="系统集成管理（模拟连接器）"
          subtitle="展示企业商旅、数电票税务查验、ERP 总账与银企直联通道状态，原型环境采用本地业务引擎模拟。"
        />
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {integrations.map((item) => (
            <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <div className="text-sm font-semibold text-slate-900">{item.name}</div>
                <div className="text-slate-500 mt-0.5 font-mono">
                  {item.category} · {item.endpoint} · 最近同步 {item.lastSync}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusLabel
                  label={item.enabled ? '模拟通道已连接' : '已暂停'}
                  tone={item.enabled ? 'success' : 'neutral'}
                />
                <button
                  onClick={() =>
                    pushToast(`已完成模拟数据同步：${item.name}`, '本地模拟连接器响应正常', 'success')
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>测试同步</span>
                </button>
                <button
                  onClick={() =>
                    setIntegrations((prev) =>
                      prev.map((x) => (x.id === item.id ? { ...x, enabled: !x.enabled } : x))
                    )
                  }
                  className="text-blue-700 hover:underline"
                >
                  {item.enabled ? '暂停' : '启用'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // sys-audit-logs
  return (
    <div className="space-y-5">
      <PageHeader
        title="操作审计日志"
        subtitle="全平台所有申请、规则变更、预算调整、审批与付款操作均自动留痕，满足企业内控与外部审计要求。"
      />
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-medium">时间</th>
                <th className="px-4 py-3 font-medium">操作人 / 角色</th>
                <th className="px-4 py-3 font-medium">业务模块</th>
                <th className="px-4 py-3 font-medium">动作与目标单号</th>
                <th className="px-4 py-3 font-medium">详细记录</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {log.actorName} <span className="text-slate-400 font-normal">({log.actorRole})</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{log.module}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="ml-2 font-mono text-blue-700">{log.targetCode}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
