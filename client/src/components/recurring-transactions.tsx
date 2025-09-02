import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { RecurringTransaction, Transaction } from "@shared/schema";
import { Play, Pause, Trash2, Plus, Calendar, Download, ChevronUp, ChevronDown, Edit2, TrendingUp, TrendingDown } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertTransactionSchema } from "@shared/schema";
import { z } from "zod";

type SortField = 'description' | 'type' | 'amount' | 'category' | 'date';
type SortOrder = 'asc' | 'desc';

export default function RecurringTransactions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // State for table functionality
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [selectedTransactions, setSelectedTransactions] = useState<string[]>([]);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [showFrequencyChangeDialog, setShowFrequencyChangeDialog] = useState(false);
  const [pendingFrequencyChange, setPendingFrequencyChange] = useState<any>(null);
  const [currentFrequency, setCurrentFrequency] = useState<string>("one-time");

  // Edit form schema and setup
  const editFormSchema = insertTransactionSchema.extend({
    id: z.string(),
    date: z.string().min(1, "Date is required"),
    frequency: z.enum(["one-time", "weekly", "bi-weekly", "monthly", "bi-monthly"]).optional(),
    changeScope: z.enum(["this-only", "all-future"]).optional(),
  });

  const editForm = useForm<z.infer<typeof editFormSchema>>({
    resolver: zodResolver(editFormSchema),
    defaultValues: {
      id: "",
      date: new Date().toISOString().split('T')[0],
      description: "",
      category: "",
      type: "expense",
      amount: 0,
    },
  });

  // Get current month transactions (both one-time and recurring)
  const { data: currentMonthTransactions = [], isLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/current-month-transactions"],
  });

  // Get recurring transaction rules for management actions
  const { data: recurringTransactions = [] } = useQuery<RecurringTransaction[]>({
    queryKey: ["/api/recurring-transactions"],
  });

  // Delete transaction mutation
  const deleteTransactionMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/transactions/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/current-month-transactions"] });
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

  // Edit transaction mutation
  const editTransactionMutation = useMutation({
    mutationFn: async (data: z.infer<typeof editFormSchema>) => {
      const { id, ...updateData } = data;
      return apiRequest("PUT", `/api/transactions/${id}`, updateData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/current-month-transactions"] });
      setIsEditDialogOpen(false);
      setEditingTransaction(null);
      editForm.reset();
      toast({
        title: "Success",
        description: "Transaction updated successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update transaction",
        variant: "destructive",
      });
    },
  });

  // Helper functions for edit dialog
  const openEditDialog = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    
    // Determine if this is a recurring transaction and get its frequency
    const isRecurring = !!transaction.recurringTransactionId;
    let transactionFrequency = "one-time";
    
    if (isRecurring) {
      // Find the recurring transaction to get the frequency
      const recurringTx = recurringTransactions.find(rt => rt.id === transaction.recurringTransactionId);
      if (recurringTx) {
        transactionFrequency = recurringTx.frequency;
      }
    }
    
    setCurrentFrequency(transactionFrequency);
    
    editForm.reset({
      id: transaction.id,
      date: typeof transaction.date === 'string' ? transaction.date.split('T')[0] : transaction.date.toISOString().split('T')[0],
      description: transaction.description,
      category: transaction.category,
      type: transaction.type,
      amount: parseFloat(transaction.amount),
      frequency: transactionFrequency as "one-time" | "weekly" | "bi-weekly" | "monthly" | "bi-monthly",
    });
    setIsEditDialogOpen(true);
  };

  const handleEditSubmit = (data: z.infer<typeof editFormSchema>) => {
    const isCurrentlyRecurring = currentFrequency !== "one-time";
    const willBeRecurring = data.frequency && data.frequency !== "one-time";
    const frequencyChanged = data.frequency !== currentFrequency;
    
    // If frequency is changing and affects future transactions, show confirmation dialog
    if (isCurrentlyRecurring && frequencyChanged) {
      setPendingFrequencyChange(data);
      setShowFrequencyChangeDialog(true);
      return;
    }
    
    // For simple edits or new recurring conversions, proceed directly
    processEditSubmission(data);
  };

  const processEditSubmission = (data: z.infer<typeof editFormSchema>) => {
    editTransactionMutation.mutate(data);
  };

  const handleFrequencyChangeConfirmation = (applyToAll: boolean) => {
    if (!pendingFrequencyChange) return;
    
    const finalData = {
      ...pendingFrequencyChange,
      changeScope: applyToAll ? "all-future" : "this-only"
    };
    
    processEditSubmission(finalData);
    setShowFrequencyChangeDialog(false);
    setPendingFrequencyChange(null);
  };

  const formatCurrency = (amount: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(parseFloat(amount));
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const getCategoryLabel = (category: string): string => {
    const categoryMap: Record<string, string> = {
      food: "Food & Dining",
      transportation: "Transportation",
      shopping: "Shopping",
      entertainment: "Entertainment",
      bills: "Bills & Utilities",
      healthcare: "Healthcare",
      education: "Education",
      travel: "Travel",
      salary: "Salary",
      freelance: "Freelance",
      investment: "Investment",
      other: "Other"
    };
    return categoryMap[category] || category;
  };

  // Sorting logic
  const sortedTransactions = [...currentMonthTransactions].sort((a, b) => {
    let aValue: any = a[sortField];
    let bValue: any = b[sortField];

    if (sortField === 'amount') {
      aValue = parseFloat(a.amount);
      bValue = parseFloat(b.amount);
    } else if (sortField === 'date') {
      aValue = new Date(a.date);
      bValue = new Date(b.date);
    }

    if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1;
    if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1;
    return 0;
  });

  // Pagination
  const totalPages = Math.ceil(sortedTransactions.length / itemsPerPage);
  const paginatedTransactions = sortedTransactions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const handleSelectTransaction = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedTransactions([...selectedTransactions, id]);
    } else {
      setSelectedTransactions(selectedTransactions.filter(tid => tid !== id));
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTransactions(paginatedTransactions.map(t => t.id));
    } else {
      setSelectedTransactions([]);
    }
  };

  // Sortable header component
  const SortableHeader = ({ field, children, className = "" }: { 
    field: SortField; 
    children: React.ReactNode; 
    className?: string;
  }) => (
    <th 
      className={`text-left py-3 px-4 text-sm font-medium text-muted-foreground cursor-pointer hover:text-foreground ${className}`}
      onClick={() => handleSort(field)}
    >
      <div className="flex items-center space-x-1">
        <span>{children}</span>
        {sortField === field && (
          sortOrder === 'asc' ? 
          <ChevronUp className="w-4 h-4" /> : 
          <ChevronDown className="w-4 h-4" />
        )}
      </div>
    </th>
  );

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Current Month Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-center">
          <CardTitle className="text-primary">
            Current Month Transactions ({new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })})
          </CardTitle>
          <div className="flex items-center space-x-2">
            <Badge variant="outline" className="text-xs">
              {currentMonthTransactions.length} transactions
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted/50 sticky top-0 z-10">
              <tr>
                <th className="text-left py-3 px-4 w-12">
                  <Checkbox
                    checked={selectedTransactions.length === paginatedTransactions.length && paginatedTransactions.length > 0}
                    onCheckedChange={handleSelectAll}
                    data-testid="checkbox-select-all"
                  />
                </th>
                <SortableHeader field="date" className="text-left min-w-[100px]">Date</SortableHeader>
                <SortableHeader field="description" className="text-left min-w-[150px]">Description</SortableHeader>
                <SortableHeader field="type" className="text-left min-w-[80px]">Type</SortableHeader>
                <SortableHeader field="category" className="text-left min-w-[120px] hidden md:table-cell">Category</SortableHeader>
                <SortableHeader field="amount" className="text-right min-w-[100px]">Amount</SortableHeader>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground min-w-[100px] hidden lg:table-cell">Source</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground min-w-[150px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-muted-foreground" data-testid="text-no-transactions">
                    <div className="flex flex-col items-center space-y-2">
                      <Plus className="w-12 h-12 opacity-20" />
                      <p className="text-lg font-medium">No transactions this month</p>
                      <p className="text-sm">Add transactions or enable recurring transactions to see them here</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((transaction, index) => (
                  <tr 
                    key={transaction.id} 
                    className={`
                      ${index % 2 === 0 ? "bg-background" : "bg-muted/20"} 
                      hover:bg-muted/40 transition-colors border-b border-border/50
                    `}
                    data-testid={`row-transaction-${transaction.id}`}
                  >
                    <td className="py-3 px-4">
                      <Checkbox
                        checked={selectedTransactions.includes(transaction.id)}
                        onCheckedChange={(checked) => 
                          handleSelectTransaction(transaction.id, checked as boolean)
                        }
                        data-testid={`checkbox-${transaction.id}`}
                      />
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground" data-testid={`text-date-${transaction.id}`}>
                      {formatDate(transaction.date)}
                    </td>
                    <td className="py-3 px-4 text-sm" data-testid={`text-description-${transaction.id}`}>
                      <div className="max-w-[200px] truncate font-medium" title={transaction.description}>
                        {transaction.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm" data-testid={`text-type-${transaction.id}`}>
                      <div className="flex items-center space-x-1">
                        {transaction.type === "income" ? (
                          <TrendingUp className="w-4 h-4 text-green-600" />
                        ) : (
                          <TrendingDown className="w-4 h-4 text-red-600" />
                        )}
                        <span className={transaction.type === "income" ? "text-green-700" : "text-red-700"}>
                          {transaction.type === "income" ? "Income" : "Expense"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground hidden md:table-cell" data-testid={`text-category-${transaction.id}`}>
                      {getCategoryLabel(transaction.category)}
                    </td>
                    <td className={`py-3 px-4 text-sm text-right font-semibold ${transaction.type === "income" ? "income" : "expense"}`} data-testid={`text-amount-${transaction.id}`}>
                      {transaction.type === "income" ? "+" : "-"}{formatCurrency(transaction.amount)}
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground hidden lg:table-cell" data-testid={`text-source-${transaction.id}`}>
                      <Badge variant="outline" className="text-xs">
                        {transaction.recurringTransactionId ? "Recurring" : "One-time"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex justify-center space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(transaction)}
                          className="text-muted-foreground hover:text-foreground p-1 h-8 w-8"
                          data-testid={`button-edit-${transaction.id}`}
                          title="Edit transaction"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive/80 p-1 h-8 w-8"
                              data-testid={`button-delete-${transaction.id}`}
                              title="Delete transaction"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete this transaction? This action cannot be undone.
                                <br /><br />
                                <strong>{transaction.description}</strong> - {formatCurrency(transaction.amount)}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => deleteTransactionMutation.mutate(transaction.id)}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-border">
            <div className="text-sm text-muted-foreground">
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, sortedTransactions.length)} of {sortedTransactions.length} transactions
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(currentPage - 1)}
                disabled={currentPage === 1}
                data-testid="button-prev-page"
              >
                Previous
              </Button>
              <div className="flex items-center space-x-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const page = i + 1;
                  return (
                    <Button
                      key={page}
                      variant={currentPage === page ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(page)}
                      className="w-8 h-8 p-0"
                      data-testid={`button-page-${page}`}
                    >
                      {page}
                    </Button>
                  );
                })}
                {totalPages > 5 && (
                  <>
                    <span className="text-muted-foreground">...</span>
                    <Button
                      variant={currentPage === totalPages ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(totalPages)}
                      className="w-8 h-8 p-0"
                      data-testid={`button-page-${totalPages}`}
                    >
                      {totalPages}
                    </Button>
                  </>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                data-testid="button-next-page"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      {/* Edit Transaction Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Transaction</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit(handleEditSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={editForm.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-edit-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={editForm.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-edit-type">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="income">Income</SelectItem>
                          <SelectItem value="expense">Expense</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={editForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input placeholder="Transaction description" {...field} data-testid="input-edit-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={editForm.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-edit-category">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="food">Food & Dining</SelectItem>
                          <SelectItem value="transportation">Transportation</SelectItem>
                          <SelectItem value="shopping">Shopping</SelectItem>
                          <SelectItem value="entertainment">Entertainment</SelectItem>
                          <SelectItem value="bills">Bills & Utilities</SelectItem>
                          <SelectItem value="healthcare">Healthcare</SelectItem>
                          <SelectItem value="education">Education</SelectItem>
                          <SelectItem value="travel">Travel</SelectItem>
                          <SelectItem value="salary">Salary</SelectItem>
                          <SelectItem value="freelance">Freelance</SelectItem>
                          <SelectItem value="investment">Investment</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={editForm.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount ($)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          {...field}
                          onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                          data-testid="input-edit-amount"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={editForm.control}
                name="frequency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Frequency</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edit-frequency">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="one-time">One-time Transaction</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="bi-weekly">Bi-weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="bi-monthly">Bi-monthly</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end space-x-2 pt-4">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsEditDialogOpen(false)}
                  data-testid="button-cancel-edit"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={editTransactionMutation.isPending}
                  data-testid="button-save-edit"
                >
                  {editTransactionMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Frequency Change Confirmation Dialog */}
      <AlertDialog open={showFrequencyChangeDialog} onOpenChange={setShowFrequencyChangeDialog}>
        <AlertDialogContent className="sm:max-w-[600px] w-[90vw] max-h-[80vh] p-6">
          <AlertDialogHeader className="space-y-4">
            <AlertDialogTitle className="text-lg font-semibold">
              Frequency Change Confirmation
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground leading-relaxed">
              This transaction is part of a recurring series. How would you like to apply the frequency change?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex flex-col sm:flex-row gap-3 pt-6">
            <AlertDialogCancel 
              onClick={() => setShowFrequencyChangeDialog(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => handleFrequencyChangeConfirmation(false)}
              data-testid="button-change-this-only"
              className="w-full sm:w-auto"
            >
              This Transaction Only
            </AlertDialogAction>
            <AlertDialogAction 
              onClick={() => handleFrequencyChangeConfirmation(true)}
              data-testid="button-change-all-future"
              className="w-full sm:w-auto"
            >
              All Future Transactions
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}