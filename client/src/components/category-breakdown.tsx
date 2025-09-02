import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Transaction } from "@shared/schema";

interface CategoryBreakdownProps {
  transactions: Transaction[];
  isLoading: boolean;
}

const categoryColors = [
  "bg-blue-500",
  "bg-green-500", 
  "bg-orange-500",
  "bg-purple-500",
  "bg-red-500",
  "bg-yellow-500",
  "bg-indigo-500",
  "bg-pink-500",
];

export default function CategoryBreakdown({ transactions, isLoading }: CategoryBreakdownProps) {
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
          <Skeleton className="h-6 w-32 mb-4" />
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Skeleton className="w-3 h-3 rounded-full" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <div className="text-right">
                  <Skeleton className="h-4 w-16 mb-1" />
                  <Skeleton className="h-3 w-10" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const expenses = transactions.filter(t => t.type === "expense");
  const totalExpenses = expenses.reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const categoryTotals = expenses.reduce((acc, transaction) => {
    const category = transaction.category;
    acc[category] = (acc[category] || 0) + parseFloat(transaction.amount);
    return acc;
  }, {} as Record<string, number>);

  const categoryData = Object.entries(categoryTotals)
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const getCategoryLabel = (category: string) => {
    const categoryMap: Record<string, string> = {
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

  return (
    <Card>
      <CardContent className="p-6">
        <h3 className="text-lg font-semibold text-primary mb-4" data-testid="text-breakdown-title">
          Category Breakdown
        </h3>
        
        <div className="space-y-3">
          {categoryData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4" data-testid="text-no-categories">
              No expense categories yet
            </p>
          ) : (
            categoryData.map((item, index) => (
              <div 
                key={item.category} 
                className="flex items-center justify-between"
                data-testid={`row-category-${item.category}`}
              >
                <div className="flex items-center space-x-3">
                  <div 
                    className={`w-3 h-3 rounded-full ${categoryColors[index % categoryColors.length]}`}
                  />
                  <span className="text-sm font-medium" data-testid={`text-category-${item.category}`}>
                    {getCategoryLabel(item.category)}
                  </span>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold expense" data-testid={`text-amount-${item.category}`}>
                    {formatCurrency(item.amount)}
                  </div>
                  <div className="text-xs text-muted-foreground" data-testid={`text-percentage-${item.category}`}>
                    {item.percentage.toFixed(1)}%
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
