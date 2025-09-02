import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { RecurringTransaction } from "@shared/schema";
import { Play, Pause, Trash2, Plus, Calendar } from "lucide-react";

export default function RecurringTransactions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: recurringTransactions = [], isLoading } = useQuery<RecurringTransaction[]>({
    queryKey: ["/api/recurring-transactions"],
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return apiRequest("PATCH", `/api/recurring-transactions/${id}/toggle`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-transactions"] });
      toast({
        title: "Success",
        description: "Recurring transaction status updated",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update recurring transaction status",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/recurring-transactions/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-transactions"] });
      toast({
        title: "Success",
        description: "Recurring transaction deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete recurring transaction",
        variant: "destructive",
      });
    },
  });

  const generateMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("POST", `/api/recurring-transactions/${id}/generate`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      toast({
        title: "Success",
        description: "Transactions generated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to generate transactions",
        variant: "destructive",
      });
    },
  });

  const generateAllDueMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/recurring-transactions/generate-due");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      toast({
        title: "Success",
        description: "All due transactions generated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to generate due transactions",
        variant: "destructive",
      });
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
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getFrequencyLabel = (frequency: string) => {
    const frequencyMap: Record<string, string> = {
      weekly: "Weekly",
      "bi-weekly": "Bi-weekly",
      monthly: "Monthly",
      "bi-monthly": "Bi-monthly",
    };
    return frequencyMap[frequency] || frequency;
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

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="border rounded-lg p-4">
              <div className="flex justify-between items-start mb-3">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-5 w-24" />
                </div>
                <Skeleton className="h-6 w-16" />
              </div>
              <div className="flex justify-between items-center">
                <Skeleton className="h-4 w-40" />
                <div className="flex space-x-2">
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="h-8 w-20" />
                </div>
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
        <div className="flex justify-between items-center">
          <CardTitle data-testid="text-recurring-title">Recurring Transactions</CardTitle>
          <Button
            onClick={() => generateAllDueMutation.mutate()}
            disabled={generateAllDueMutation.isPending}
            size="sm"
            data-testid="button-generate-all-due"
          >
            <Calendar className="w-4 h-4 mr-2" />
            {generateAllDueMutation.isPending ? "Generating..." : "Generate Due"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {recurringTransactions.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground" data-testid="text-no-recurring">
            <Plus className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>No recurring transactions yet</p>
            <p className="text-sm">Use the form above to create your first recurring transaction</p>
          </div>
        ) : (
          recurringTransactions.map((recurring) => (
            <div 
              key={recurring.id}
              className="border rounded-lg p-4 hover:bg-muted/30 transition-colors"
              data-testid={`card-recurring-${recurring.id}`}
            >
              <div className="flex justify-between items-start mb-3">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <h4 className="font-medium" data-testid={`text-description-${recurring.id}`}>
                      {recurring.description}
                    </h4>
                    <Badge
                      variant={recurring.type === "income" ? "default" : "destructive"}
                      className="text-xs"
                      data-testid={`badge-type-${recurring.id}`}
                    >
                      {recurring.type}
                    </Badge>
                  </div>
                  <p 
                    className={`text-lg font-semibold ${recurring.type === "income" ? "income" : "expense"}`}
                    data-testid={`text-amount-${recurring.id}`}
                  >
                    {formatCurrency(recurring.amount)}
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    checked={recurring.isActive}
                    onCheckedChange={(checked) =>
                      toggleMutation.mutate({ id: recurring.id, isActive: checked })
                    }
                    disabled={toggleMutation.isPending}
                    data-testid={`switch-active-${recurring.id}`}
                  />
                  <span className="text-sm text-muted-foreground">
                    {recurring.isActive ? "Active" : "Paused"}
                  </span>
                </div>
              </div>

              <div className="space-y-1 text-sm text-muted-foreground mb-3">
                <p data-testid={`text-frequency-${recurring.id}`}>
                  <strong>Frequency:</strong> {getFrequencyLabel(recurring.frequency)}
                </p>
                <p data-testid={`text-category-${recurring.id}`}>
                  <strong>Category:</strong> {getCategoryLabel(recurring.category)}
                </p>
                <p data-testid={`text-start-date-${recurring.id}`}>
                  <strong>Start Date:</strong> {formatDate(recurring.startDate)}
                </p>
                {recurring.endDate && (
                  <p data-testid={`text-end-date-${recurring.id}`}>
                    <strong>End Date:</strong> {formatDate(recurring.endDate)}
                  </p>
                )}
                {recurring.maxOccurrences && (
                  <p data-testid={`text-max-occurrences-${recurring.id}`}>
                    <strong>Max Occurrences:</strong> {recurring.maxOccurrences}
                  </p>
                )}
              </div>

              <div className="flex justify-between items-center">
                <p className="text-xs text-muted-foreground" data-testid={`text-created-${recurring.id}`}>
                  Created {formatDate(recurring.createdAt)}
                </p>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => generateMutation.mutate(recurring.id)}
                    disabled={generateMutation.isPending || !recurring.isActive}
                    data-testid={`button-generate-${recurring.id}`}
                  >
                    <Calendar className="w-4 h-4 mr-1" />
                    Generate
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => deleteMutation.mutate(recurring.id)}
                    disabled={deleteMutation.isPending}
                    data-testid={`button-delete-${recurring.id}`}
                  >
                    <Trash2 className="w-4 h-4 mr-1" />
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}