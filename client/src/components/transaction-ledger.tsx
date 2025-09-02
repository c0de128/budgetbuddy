import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { Transaction } from "@shared/schema";

interface TransactionLedgerProps {
  transactions: Array<Transaction & { runningBalance: number }>;
  isLoading: boolean;
  onEditTransaction: (transaction: Transaction) => void;
}

export default function TransactionLedger({ 
  transactions, 
  isLoading, 
  onEditTransaction 
}: TransactionLedgerProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/transactions/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      toast({
        title: "Success",
        description: "Transaction deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete transaction",
        variant: "destructive",
      });
    },
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const formatDate = (date: string | Date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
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

  const currentMonth = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long'
  });

  return (
    <Card>
      <div className="p-6 border-b border-border">
        <h2 className="text-xl font-semibold text-primary" data-testid="text-ledger-title">
          Transaction Ledger
        </h2>
        <p className="text-sm text-muted-foreground mt-1" data-testid="text-current-month">
          {currentMonth}
        </p>
      </div>
      
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="text-left py-3 px-6 text-sm font-medium text-muted-foreground">Date</th>
                <th className="text-left py-3 px-6 text-sm font-medium text-muted-foreground">Description</th>
                <th className="text-left py-3 px-6 text-sm font-medium text-muted-foreground">Category</th>
                <th className="text-right py-3 px-6 text-sm font-medium text-muted-foreground">Amount</th>
                <th className="text-right py-3 px-6 text-sm font-medium text-muted-foreground">Balance</th>
                <th className="text-center py-3 px-6 text-sm font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    <td className="py-4 px-6"><Skeleton className="h-4 w-20" /></td>
                    <td className="py-4 px-6"><Skeleton className="h-4 w-32" /></td>
                    <td className="py-4 px-6"><Skeleton className="h-4 w-16" /></td>
                    <td className="py-4 px-6"><Skeleton className="h-4 w-20 ml-auto" /></td>
                    <td className="py-4 px-6"><Skeleton className="h-4 w-20 ml-auto" /></td>
                    <td className="py-4 px-6"><Skeleton className="h-4 w-16 mx-auto" /></td>
                  </tr>
                ))
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-6 text-center text-muted-foreground" data-testid="text-no-transactions">
                    No transactions found for this month. Add your first transaction to get started.
                  </td>
                </tr>
              ) : (
                transactions.map((transaction) => (
                  <tr 
                    key={transaction.id} 
                    className="hover:bg-muted/50 transition-colors"
                    data-testid={`row-transaction-${transaction.id}`}
                  >
                    <td className="py-4 px-6 text-sm" data-testid={`text-date-${transaction.id}`}>
                      {formatDate(transaction.date)}
                    </td>
                    <td className="py-4 px-6 text-sm font-medium" data-testid={`text-description-${transaction.id}`}>
                      {transaction.description}
                    </td>
                    <td className="py-4 px-6 text-sm text-muted-foreground" data-testid={`text-category-${transaction.id}`}>
                      {getCategoryLabel(transaction.category)}
                    </td>
                    <td className={`py-4 px-6 text-sm text-right font-semibold ${transaction.type === "income" ? "income" : "expense"}`} data-testid={`text-amount-${transaction.id}`}>
                      {transaction.type === "income" ? "+" : "-"}{formatCurrency(parseFloat(transaction.amount))}
                    </td>
                    <td className={`py-4 px-6 text-sm text-right font-semibold ${transaction.runningBalance >= 0 ? "balance-positive" : "balance-negative"}`} data-testid={`text-balance-${transaction.id}`}>
                      {formatCurrency(transaction.runningBalance)}
                    </td>
                    <td className="py-4 px-6 text-center">
                      <div className="flex justify-center space-x-2">
                        <Button
                          variant="link"
                          size="sm"
                          className="text-primary hover:text-primary/80 p-0 h-auto"
                          onClick={() => onEditTransaction(transaction)}
                          data-testid={`button-edit-${transaction.id}`}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="link"
                          size="sm"
                          className="text-destructive hover:text-destructive/80 p-0 h-auto"
                          onClick={() => deleteMutation.mutate(transaction.id)}
                          disabled={deleteMutation.isPending}
                          data-testid={`button-delete-${transaction.id}`}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
