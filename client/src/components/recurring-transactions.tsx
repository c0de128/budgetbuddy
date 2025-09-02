import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { RecurringTransaction } from "@shared/schema";
import { Play, Pause, Trash2, Plus, Calendar, Download, ChevronUp, ChevronDown, Edit2, TrendingUp, TrendingDown } from "lucide-react";

type SortField = 'description' | 'type' | 'amount' | 'frequency' | 'startDate' | 'category';
type SortOrder = 'asc' | 'desc';

export default function RecurringTransactions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // State for table functionality
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [sortField, setSortField] = useState<SortField>('startDate');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [selectedTransactions, setSelectedTransactions] = useState<string[]>([]);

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

  // Sorting function
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  // Sort recurring transactions
  const sortedTransactions = [...recurringTransactions].sort((a, b) => {
    let aValue: any;
    let bValue: any;
    
    switch (sortField) {
      case 'description':
        aValue = a.description.toLowerCase();
        bValue = b.description.toLowerCase();
        break;
      case 'type':
        aValue = a.type;
        bValue = b.type;
        break;
      case 'amount':
        aValue = parseFloat(a.amount);
        bValue = parseFloat(b.amount);
        break;
      case 'frequency':
        aValue = a.frequency;
        bValue = b.frequency;
        break;
      case 'startDate':
        aValue = new Date(a.startDate).getTime();
        bValue = new Date(b.startDate).getTime();
        break;
      case 'category':
        aValue = a.category.toLowerCase();
        bValue = b.category.toLowerCase();
        break;
      default:
        return 0;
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

  // Bulk actions
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTransactions(paginatedTransactions.map(t => t.id));
    } else {
      setSelectedTransactions([]);
    }
  };

  const handleSelectTransaction = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedTransactions([...selectedTransactions, id]);
    } else {
      setSelectedTransactions(selectedTransactions.filter(tId => tId !== id));
    }
  };

  // Export functionality
  const handleExport = () => {
    const csvContent = [
      ['Description', 'Type', 'Amount', 'Frequency', 'Category', 'Start Date', 'End Date', 'Max Occurrences', 'Status'].join(','),
      ...sortedTransactions.map(t => [
        `"${t.description}"`,
        t.type,
        parseFloat(t.amount),
        t.frequency,
        getCategoryLabel(t.category),
        formatDate(t.startDate),
        t.endDate ? formatDate(t.endDate) : '',
        t.maxOccurrences || '',
        t.isActive ? 'Active' : 'Paused'
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recurring-transactions-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    
    toast({
      title: "Export Complete",
      description: "Recurring transactions exported successfully",
    });
  };

  // Sortable column header component
  const SortableHeader = ({ field, children, className = "" }: { 
    field: SortField; 
    children: React.ReactNode; 
    className?: string;
  }) => (
    <th 
      className={`cursor-pointer hover:bg-muted/50 transition-colors ${className}`}
      onClick={() => handleSort(field)}
    >
      <div className="flex items-center space-x-1 py-3 px-4 text-sm font-medium text-muted-foreground">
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
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left py-3 px-4 w-12"><Skeleton className="h-4 w-4" /></th>
                  <th className="text-left py-3 px-4"><Skeleton className="h-4 w-20" /></th>
                  <th className="text-left py-3 px-4"><Skeleton className="h-4 w-24" /></th>
                  <th className="text-left py-3 px-4"><Skeleton className="h-4 w-20" /></th>
                  <th className="text-left py-3 px-4"><Skeleton className="h-4 w-16" /></th>
                  <th className="text-right py-3 px-4"><Skeleton className="h-4 w-20" /></th>
                  <th className="text-left py-3 px-4"><Skeleton className="h-4 w-20" /></th>
                  <th className="text-left py-3 px-4"><Skeleton className="h-4 w-16" /></th>
                  <th className="text-center py-3 px-4"><Skeleton className="h-4 w-20" /></th>
                </tr>
              </thead>
              <tbody>
                {[...Array(3)].map((_, i) => (
                  <tr key={i} className={i % 2 === 0 ? "bg-background" : "bg-muted/20"}>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-4" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-32" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-16" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-16" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-20 ml-auto" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-20" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-16" /></td>
                    <td className="py-3 px-4"><Skeleton className="h-4 w-16 mx-auto" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-primary" data-testid="text-recurring-title">
              Recurring Transactions
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {sortedTransactions.length} recurring rules
            </p>
          </div>
          <div className="flex items-center space-x-2">
            {selectedTransactions.length > 0 && (
              <div className="flex items-center space-x-2">
                <span className="text-sm text-muted-foreground">
                  {selectedTransactions.length} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    selectedTransactions.forEach(id => deleteMutation.mutate(id));
                    setSelectedTransactions([]);
                  }}
                  disabled={deleteMutation.isPending}
                  className="text-destructive hover:text-destructive/80"
                >
                  <Trash2 className="w-4 h-4 mr-1" />
                  Delete Selected
                </Button>
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={sortedTransactions.length === 0}
            >
              <Download className="w-4 h-4 mr-1" />
              Export CSV
            </Button>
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
                <SortableHeader field="description" className="text-left min-w-[150px]">Description</SortableHeader>
                <SortableHeader field="type" className="text-left min-w-[80px]">Type</SortableHeader>
                <SortableHeader field="category" className="text-left min-w-[120px] hidden md:table-cell">Category</SortableHeader>
                <SortableHeader field="amount" className="text-right min-w-[100px]">Amount</SortableHeader>
                <SortableHeader field="frequency" className="text-left min-w-[100px] hidden lg:table-cell">Frequency</SortableHeader>
                <SortableHeader field="startDate" className="text-left min-w-[100px] hidden xl:table-cell">Start Date</SortableHeader>
                <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground min-w-[80px]">Status</th>
                <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground min-w-[150px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-muted-foreground" data-testid="text-no-recurring">
                    <div className="flex flex-col items-center space-y-2">
                      <Plus className="w-12 h-12 opacity-20" />
                      <p className="text-lg font-medium">No recurring transactions</p>
                      <p className="text-sm">Use the form above to create your first recurring transaction</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((recurring, index) => (
                  <tr 
                    key={recurring.id} 
                    className={`
                      ${index % 2 === 0 ? "bg-background" : "bg-muted/20"} 
                      hover:bg-muted/40 transition-colors border-b border-border/50
                    `}
                    data-testid={`row-recurring-${recurring.id}`}
                  >
                    <td className="py-3 px-4">
                      <Checkbox
                        checked={selectedTransactions.includes(recurring.id)}
                        onCheckedChange={(checked) => 
                          handleSelectTransaction(recurring.id, checked as boolean)
                        }
                        data-testid={`checkbox-${recurring.id}`}
                      />
                    </td>
                    <td className="py-3 px-4 text-sm" data-testid={`text-description-${recurring.id}`}>
                      <div className="max-w-[200px] truncate font-medium" title={recurring.description}>
                        {recurring.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm" data-testid={`text-type-${recurring.id}`}>
                      <div className="flex items-center space-x-1">
                        {recurring.type === "income" ? (
                          <TrendingUp className="w-4 h-4 text-green-600" />
                        ) : (
                          <TrendingDown className="w-4 h-4 text-red-600" />
                        )}
                        <span className={recurring.type === "income" ? "text-green-700" : "text-red-700"}>
                          {recurring.type === "income" ? "Income" : "Expense"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground hidden md:table-cell" data-testid={`text-category-${recurring.id}`}>
                      {getCategoryLabel(recurring.category)}
                    </td>
                    <td className={`py-3 px-4 text-sm text-right font-semibold ${recurring.type === "income" ? "income" : "expense"}`} data-testid={`text-amount-${recurring.id}`}>
                      {recurring.type === "income" ? "+" : "-"}{formatCurrency(recurring.amount)}
                    </td>
                    <td className="py-3 px-4 text-sm hidden lg:table-cell" data-testid={`text-frequency-${recurring.id}`}>
                      <Badge variant="outline" className="text-xs">
                        {getFrequencyLabel(recurring.frequency)}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground hidden xl:table-cell" data-testid={`text-start-date-${recurring.id}`}>
                      {formatDate(recurring.startDate)}
                    </td>
                    <td className="py-3 px-4 text-center" data-testid={`text-status-${recurring.id}`}>
                      <div className="flex items-center justify-center space-x-2">
                        <Switch
                          checked={recurring.isActive}
                          onCheckedChange={(checked) =>
                            toggleMutation.mutate({ id: recurring.id, isActive: checked })
                          }
                          disabled={toggleMutation.isPending}
                          data-testid={`switch-active-${recurring.id}`}
                        />
                        <span className={`text-xs ${recurring.isActive ? "text-green-600" : "text-red-600"}`}>
                          {recurring.isActive ? "Active" : "Paused"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex justify-center space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => generateMutation.mutate(recurring.id)}
                          disabled={generateMutation.isPending || !recurring.isActive}
                          className="text-primary hover:text-primary/80 p-1 h-8 w-8"
                          data-testid={`button-generate-${recurring.id}`}
                          title="Generate transactions"
                        >
                          <Calendar className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-muted-foreground hover:text-foreground p-1 h-8 w-8"
                          title="Edit recurring transaction"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteMutation.mutate(recurring.id)}
                          disabled={deleteMutation.isPending}
                          className="text-destructive hover:text-destructive/80 p-1 h-8 w-8"
                          data-testid={`button-delete-${recurring.id}`}
                          title="Delete recurring transaction"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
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
              Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, sortedTransactions.length)} of {sortedTransactions.length} recurring transactions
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
    </Card>
  );
}