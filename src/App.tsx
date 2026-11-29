/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { ObjectTraceDrawer, ToastContainer } from './components/ui/CommonUI';
import { DemoCenterPage } from './pages/admin/DemoCenterPage';
import { LaunchVideoStudioPage } from './pages/admin/LaunchVideoStudioPage';
import { LoginPage } from './pages/auth/LoginPage';
import { IntegrationCenterPage } from './pages/admin/IntegrationCenterPage';
import { PocConfigWizardPage } from './pages/admin/PocConfigWizardPage';
import { SystemAdminView } from './pages/admin/SystemAdminPages';
import { AIExpenseAssistantPage } from './pages/employee/AIExpenseAssistantPage';
import { EmployeeAdvancesPage } from './pages/employee/EmployeeAdvancesPage';
import {
  BusinessEventsPage,
  EmployeeTodosPage,
} from './pages/employee/EmployeeHomeAndEvents';
import { EmployeeMinimalHome } from './pages/employee/EmployeeMinimalHome';
import { GuidedClaimPage } from './pages/employee/GuidedClaimPage';
import {
  EmployeeMessagesPage,
  EmployeeMyExpensesPage,
  EmployeePolicyHelpPage,
} from './pages/employee/EmployeeExpensesAndMessages';
import {
  ExpenseRequestsPage,
  MyTransactionsPage,
} from './pages/employee/ExpenseRequestsAndConsumption';
import { MyReimbursementsPage } from './pages/employee/MyReimbursementsPage';
import {
  AccountingPage,
  ArchivesPage,
  BudgetManagementPage,
  PaymentsPage,
} from './pages/finance/BudgetAndSettlementPages';
import { EVoucherCenterPage } from './pages/finance/EVoucherCenterPage';
import { CorporateSpendPage } from './pages/finance/CorporateSpendPage';
import { SupplierAndApPage } from './pages/finance/SupplierAndApPage';
import { SaasSubscriptionPage } from './pages/finance/SaasSubscriptionPage';
import {
  FinanceAuditPage,
  FinanceWorkbenchPage,
  RiskManagementPage,
} from './pages/finance/FinanceAuditPage';
import {
  ExpenseCategoriesPage,
  ExpenseStandardsPage,
  RulesCenterPage,
} from './pages/finance/RulesCenterPage';
import {
  ExecutiveAnalyticsPage,
  ManagerApprovalsPage,
} from './pages/manager/ManagerWorkspacePages';
import { PlatformProvider, usePlatform } from './store/PlatformContext';

const ActivePageRouter: React.FC = () => {
  const { state } = usePlatform();

  switch (state.activePage) {
    // A. 员工工作台（V1.3 极简引导体验 + 完整保留既有底层视图）
    case 'emp-home':
      return <EmployeeMinimalHome />;
    case 'emp-claim':
      return <GuidedClaimPage />;
    case 'emp-expenses':
      return <EmployeeMyExpensesPage />;
    case 'emp-messages':
      return <EmployeeMessagesPage />;
    case 'emp-policy-help':
      return <EmployeePolicyHelpPage />;
    case 'emp-events':
      return <BusinessEventsPage />;
    case 'emp-requests':
      return <ExpenseRequestsPage />;
    case 'emp-transactions':
      return <MyTransactionsPage />;
    case 'emp-reimbursements':
      return <MyReimbursementsPage />;
    case 'emp-advances':
      return <EmployeeAdvancesPage />;
    case 'emp-todos':
      return <EmployeeTodosPage />;
    case 'emp-invoices':
      return <EVoucherCenterPage scope="employee" />;
    case 'emp-ai':
      return <AIExpenseAssistantPage />;

    // B. 财务管理中心
    case 'fin-workbench':
      return <FinanceWorkbenchPage />;
    case 'fin-audit':
      return <FinanceAuditPage />;
    case 'fin-card-spend':
      return <CorporateSpendPage />;
    case 'fin-suppliers-ap':
      return <SupplierAndApPage />;
    case 'fin-saas-subs':
      return <SaasSubscriptionPage />;
    case 'fin-risk':
      return <RiskManagementPage />;
    case 'fin-rules':
      return <RulesCenterPage />;
    case 'fin-budgets':
      return <BudgetManagementPage />;
    case 'fin-standards':
      return <ExpenseStandardsPage />;
    case 'fin-categories':
      return <ExpenseCategoriesPage />;
    case 'fin-accounting':
      return <AccountingPage />;
    case 'fin-payments':
      return <PaymentsPage />;
    case 'fin-invoices':
      return <EVoucherCenterPage scope="finance" />;
    case 'fin-archives':
      return <ArchivesPage />;
    case 'fin-analytics':
      return <ExecutiveAnalyticsPage mode="finance_analytics" />;

    // C. 管理者工作台
    case 'mgr-overview':
      return <ExecutiveAnalyticsPage mode="overview" />;
    case 'mgr-dept-budget':
      return <BudgetManagementPage managerScope />;
    case 'mgr-projects':
      return <ExecutiveAnalyticsPage mode="projects" />;
    case 'mgr-approvals':
      return <ManagerApprovalsPage />;
    case 'mgr-trends':
      return <ExecutiveAnalyticsPage mode="trends" />;
    case 'mgr-risk':
      return <ExecutiveAnalyticsPage mode="risk" />;

    // D. 系统管理、客户演示中心与 POC 配置
    case 'sys-demo-center':
      return <DemoCenterPage />;
    case 'sys-poc-config':
      return <PocConfigWizardPage />;
    case 'sys-integrations':
      return <IntegrationCenterPage />;
    case 'sys-orgs':
    case 'sys-employees':
    case 'sys-roles':
    case 'sys-workflows':
    case 'sys-audit-logs':
      return <SystemAdminView page={state.activePage} />;

    case 'promo-video':
      return <LaunchVideoStudioPage />;

    default:
      return <EmployeeMinimalHome />;
  }
};

const SessionBoundRouter: React.FC = () => {
  const { state, sessionRevision } = usePlatform();
  const sessionKey = `${state.activeDemoScenarioId || state.activePocProfileId || 'default'}-rev-${sessionRevision}`;
  return (
    <React.Fragment key={sessionKey}>
      <ActivePageRouter />
    </React.Fragment>
  );
};

const AuthenticatedApp: React.FC = () => {
  const { isAuthenticated } = usePlatform();
  if (!isAuthenticated) {
    return <LoginPage />;
  }
  return (
    <>
      <AppShell>
        <SessionBoundRouter />
      </AppShell>
      <ObjectTraceDrawer />
    </>
  );
};

export default function App() {
  return (
    <PlatformProvider>
      <AuthenticatedApp />
      <ToastContainer />
    </PlatformProvider>
  );
}
