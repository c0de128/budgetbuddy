import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Transaction } from "@shared/schema";

interface QuickStatsProps {
  transactions: Transaction[];
  isLoading: boolean;
}

export default function QuickStats({ transactions, isLoading }: QuickStatsProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <Skeleton className="h-6 w-24 mb-4" />
          <div className="space-y-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex justify-between items-center">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const transactionCount = transactions.length;
  const expenses = transactions.filter(t => t.type === "expense");
  const totalExpenses = expenses.reduce((sum, t) => sum + parseFloat(t.amount), 0);
  const avgDailySpending = expenses.length > 0 ? totalExpenses / new Date().getDate() : 0;
  const largestExpense = expenses.length > 0 
    ? Math.max(...expenses.map(t => parseFloat(t.amount))) 
    : 0;
  
  const today = new Date();
  const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysRemaining = lastDayOfMonth - today.getDate();

  return (
    <Card>
      <CardContent className="p-6">
        <h3 className="text-lg font-semibold text-primary mb-4" data-testid="text-stats-title">
          Quick Stats
        </h3>
        
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Transactions This Month</span>
            <span className="text-sm font-semibold" data-testid="text-transaction-count">
              {transactionCount}
            </span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Average Daily Spending</span>
            <span className="text-sm font-semibold expense" data-testid="text-avg-daily-spending">
              {formatCurrency(avgDailySpending)}
            </span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Largest Expense</span>
            <span className="text-sm font-semibold expense" data-testid="text-largest-expense">
              {formatCurrency(largestExpense)}
            </span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">Days Remaining</span>
            <span className="text-sm font-semibold" data-testid="text-days-remaining">
              {daysRemaining}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
