import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Transaction } from "@shared/schema";
import SummaryCards from "@/components/summary-cards";
import TransactionForm from "@/components/transaction-form";
import TransactionLedger from "@/components/transaction-ledger";
import EditTransactionModal from "@/components/edit-transaction-modal";
import QuickStats from "@/components/quick-stats";
import CategoryBreakdown from "@/components/category-breakdown";
import RecurringTransactions from "@/components/recurring-transactions";
import ProjectedTransactions from "@/components/projected-transactions";

export default function ExpensePlanner() {
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  
  const { data: transactions = [], isLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/transactions"],
  });

  // Get current month transactions (both one-time and recurring)
  const { data: allCurrentMonthTransactions = [], isLoading: isCurrentMonthLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/current-month-transactions"],
  });

  // Fetch projected transactions for the next month
  const nextMonthStart = new Date();
  nextMonthStart.setMonth(nextMonthStart.getMonth() + 1, 1);
  const nextMonthEnd = new Date();
  nextMonthEnd.setMonth(nextMonthEnd.getMonth() + 2, 0);
  
  const { data: nextMonthProjections = [] } = useQuery<Transaction[]>({
    queryKey: ["/api/projected-transactions", nextMonthStart.toISOString().split('T')[0], nextMonthEnd.toISOString().split('T')[0]],
    queryFn: async () => {
      const response = await fetch(`/api/projected-transactions?startDate=${nextMonthStart.toISOString().split('T')[0]}&endDate=${nextMonthEnd.toISOString().split('T')[0]}`);
      if (!response.ok) throw new Error('Failed to fetch projected transactions');
      return response.json();
    },
  });

  // Calculate financial summaries using the comprehensive current month data
  const monthlyIncome = allCurrentMonthTransactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const monthlyExpenses = allCurrentMonthTransactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const remainingBalance = monthlyIncome - monthlyExpenses;

  // Calculate projected income and expenses for next month
  const projectedIncome = nextMonthProjections
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const projectedExpenses = nextMonthProjections
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  // Calculate running balances for transactions
  const transactionsWithBalance = transactions
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .reduce((acc, transaction) => {
      const previousBalance = acc.length > 0 ? acc[acc.length - 1].runningBalance : 0;
      const amount = parseFloat(transaction.amount);
      const balanceChange = transaction.type === "income" ? amount : -amount;
      const runningBalance = previousBalance + balanceChange;
      
      return [...acc, { ...transaction, runningBalance }];
    }, [] as Array<Transaction & { runningBalance: number }>);


  return (
    <div className="min-h-screen bg-background">
      <div className="w-[90%] mx-auto px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-8">
          <div className="border-b border-border pb-6">
            <h1 className="text-3xl font-bold text-primary" data-testid="title-main">Monthly Expense Planner</h1>
            <p className="text-muted-foreground mt-2" data-testid="text-subtitle">
              Track your income and expenses with professional ledger-style management
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[3fr,1fr] gap-8">
          {/* Main Content Area */}
          <div className="space-y-6">
            <SummaryCards 
              monthlyIncome={monthlyIncome}
              monthlyExpenses={monthlyExpenses}
              remainingBalance={remainingBalance}
              projectedIncome={projectedIncome}
              projectedExpenses={projectedExpenses}
              isLoading={isCurrentMonthLoading}
            />
            
            <TransactionLedger 
              transactions={transactionsWithBalance}
              isLoading={isLoading}
              onEditTransaction={setEditingTransaction}
            />
            
            <RecurringTransactions />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <TransactionForm />
            <QuickStats 
              transactions={allCurrentMonthTransactions}
              isLoading={isCurrentMonthLoading}
            />
            <CategoryBreakdown 
              transactions={allCurrentMonthTransactions}
              isLoading={isCurrentMonthLoading}
            />
            <ProjectedTransactions monthsAhead={2} />
          </div>
        </div>

        {/* Edit Transaction Modal */}
        {editingTransaction && (
          <EditTransactionModal 
            transaction={editingTransaction}
            onClose={() => setEditingTransaction(null)}
          />
        )}

      </div>
    </div>
  );
}
