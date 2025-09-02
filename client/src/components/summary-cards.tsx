import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, Calendar } from "lucide-react";

interface SummaryCardsProps {
  monthlyIncome: number;
  monthlyExpenses: number;
  remainingBalance: number;
  projectedIncome?: number;
  projectedExpenses?: number;
  isLoading: boolean;
}

export default function SummaryCards({ 
  monthlyIncome, 
  monthlyExpenses, 
  remainingBalance, 
  projectedIncome = 0,
  projectedExpenses = 0,
  isLoading 
}: SummaryCardsProps) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[...Array(3)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <Skeleton className="h-4 w-24 mb-2" />
              <Skeleton className="h-8 w-32 mb-1" />
              <Skeleton className="h-3 w-20" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Monthly Income Card */}
      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2" data-testid="text-income-label">
            Monthly Income
          </h3>
          <p className="text-2xl font-bold income" data-testid="text-monthly-income">
            {formatCurrency(monthlyIncome)}
          </p>
          <div className="flex items-center justify-between mt-1">
            <p className="text-xs text-muted-foreground" data-testid="text-income-change">
              Current month total
            </p>
            {projectedIncome > 0 && (
              <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                <Calendar className="w-3 h-3" />
                <span data-testid="text-projected-income">+{formatCurrency(projectedIncome)} projected</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
      
      {/* Monthly Expenses Card */}
      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2" data-testid="text-expenses-label">
            Monthly Expenses
          </h3>
          <p className="text-2xl font-bold expense" data-testid="text-monthly-expenses">
            {formatCurrency(monthlyExpenses)}
          </p>
          <div className="flex items-center justify-between mt-1">
            <p className="text-xs text-muted-foreground" data-testid="text-expenses-change">
              Current month total
            </p>
            {projectedExpenses > 0 && (
              <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                <Calendar className="w-3 h-3" />
                <span data-testid="text-projected-expenses">+{formatCurrency(projectedExpenses)} projected</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
      
      {/* Remaining Balance Card */}
      <Card>
        <CardContent className="p-6">
          <h3 className="text-sm font-medium text-muted-foreground mb-2" data-testid="text-balance-label">
            Remaining Balance
          </h3>
          <p 
            className={`text-2xl font-bold ${remainingBalance >= 0 ? 'balance-positive' : 'balance-negative'}`}
            data-testid="text-remaining-balance"
          >
            {formatCurrency(remainingBalance)}
          </p>
          <p className="text-xs text-muted-foreground mt-1" data-testid="text-balance-status">
            Available this month
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
