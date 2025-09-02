import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar, TrendingUp, TrendingDown } from "lucide-react";
import type { Transaction } from "@shared/schema";

interface ProjectedTransactionProps {
  monthsAhead?: number;
}

export default function ProjectedTransactions({ monthsAhead = 2 }: ProjectedTransactionProps) {
  // Create stable date strings to avoid re-creating query keys
  const today = new Date().toISOString().split('T')[0];
  const endDateString = (() => {
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + monthsAhead);
    return endDate.toISOString().split('T')[0];
  })();
  
  const { data: projectedTransactions = [], isLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/projected-transactions", today, endDateString],
    queryFn: async () => {
      const response = await fetch(`/api/projected-transactions?startDate=${today}&endDate=${endDateString}`);
      if (!response.ok) throw new Error('Failed to fetch projected transactions');
      return response.json();
    },
  });

  const formatCurrency = (amount: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(parseFloat(amount));
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  };

  const getCategoryLabel = (category: string) => {
    const categoryMap: Record<string, string> = {
      salary: "Salary",
      freelance: "Freelance",
      investments: "Investments",
      "other-income": "Other Income",
      housing: "Housing",
      food: "Food",
      transportation: "Transportation",
      utilities: "Utilities",
      entertainment: "Entertainment",
      healthcare: "Healthcare",
      "other-expense": "Other Expense",
    };
    return categoryMap[category] || category;
  };

  // Group transactions by week for better visualization
  const groupTransactionsByWeek = (transactions: Transaction[]) => {
    const weeks = new Map<string, Transaction[]>();
    
    transactions.forEach(transaction => {
      const date = new Date(transaction.date);
      const weekStart = new Date(date);
      weekStart.setDate(date.getDate() - date.getDay());
      const weekKey = weekStart.toISOString().split('T')[0];
      
      if (!weeks.has(weekKey)) {
        weeks.set(weekKey, []);
      }
      weeks.get(weekKey)!.push(transaction);
    });
    
    return Array.from(weeks.entries()).sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime());
  };

  const groupedTransactions = groupTransactionsByWeek(projectedTransactions.slice(0, 10)); // Show first 10

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <div className="border rounded-lg p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-3 w-40" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2" data-testid="text-projected-title">
          <Calendar className="w-5 h-5" />
          <span>Upcoming Projected Transactions</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {groupedTransactions.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground" data-testid="text-no-projections">
            <Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>No projected transactions</p>
            <p className="text-sm">Set up recurring transactions to see future projections</p>
          </div>
        ) : (
          groupedTransactions.map(([weekStart, weekTransactions]) => {
            const weekStartDate = new Date(weekStart);
            const weekEndDate = new Date(weekStart);
            weekEndDate.setDate(weekEndDate.getDate() + 6);
            
            const weekIncome = weekTransactions
              .filter(t => t.type === "income")
              .reduce((sum, t) => sum + parseFloat(t.amount), 0);
            
            const weekExpenses = weekTransactions
              .filter(t => t.type === "expense")
              .reduce((sum, t) => sum + parseFloat(t.amount), 0);

            return (
              <div key={weekStart} className="space-y-2">
                <div className="flex justify-between items-center">
                  <h4 className="text-sm font-medium text-muted-foreground" data-testid={`text-week-${weekStart}`}>
                    Week of {formatDate(weekStartDate)} - {formatDate(weekEndDate)}
                  </h4>
                  <div className="flex space-x-2 text-xs">
                    {weekIncome > 0 && (
                      <span className="income" data-testid={`text-week-income-${weekStart}`}>
                        +{formatCurrency(weekIncome.toString())}
                      </span>
                    )}
                    {weekExpenses > 0 && (
                      <span className="expense" data-testid={`text-week-expenses-${weekStart}`}>
                        -{formatCurrency(weekExpenses.toString())}
                      </span>
                    )}
                  </div>
                </div>
                
                <div className="space-y-1">
                  {weekTransactions.map((transaction) => (
                    <div 
                      key={transaction.id}
                      className="border rounded-lg p-3 bg-muted/20 border-dashed"
                      data-testid={`card-projected-${transaction.id}`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2">
                            {transaction.type === "income" ? (
                              <TrendingUp className="w-4 h-4 text-green-600" />
                            ) : (
                              <TrendingDown className="w-4 h-4 text-red-600" />
                            )}
                            <span className="text-sm font-medium" data-testid={`text-proj-description-${transaction.id}`}>
                              {transaction.description}
                            </span>
                          </div>
                          <div className="flex items-center space-x-2 mt-1">
                            <Badge 
                              variant="outline" 
                              className="text-xs"
                              data-testid={`badge-proj-category-${transaction.id}`}
                            >
                              {getCategoryLabel(transaction.category)}
                            </Badge>
                            <span className="text-xs text-muted-foreground" data-testid={`text-proj-date-${transaction.id}`}>
                              {formatDate(transaction.date)}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p 
                            className={`font-medium ${transaction.type === "income" ? "income" : "expense"}`}
                            data-testid={`text-proj-amount-${transaction.id}`}
                          >
                            {transaction.type === "income" ? "+" : "-"}{formatCurrency(transaction.amount)}
                          </p>
                          <Badge 
                            variant="secondary" 
                            className="text-xs mt-1"
                            data-testid={`badge-proj-status-${transaction.id}`}
                          >
                            Projected
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
        
        {projectedTransactions.length > 10 && (
          <div className="text-center pt-4 border-t">
            <p className="text-sm text-muted-foreground" data-testid="text-more-projections">
              ... and {projectedTransactions.length - 10} more projected transactions
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}