import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertTransactionSchema, insertRecurringTransactionSchema } from "@shared/schema";

const baseTransactionSchema = insertTransactionSchema.extend({
  date: z.string().min(1, "Date is required"),
  description: z.string().min(1, "Description cannot be empty"),
  category: z.string().min(1, "Please select a category"),
  amount: z.number().positive("Amount is required and must be greater than 0"),
});

const recurringFormSchema = insertRecurringTransactionSchema.extend({
  startDate: z.string().min(1, "Start date is required"),
  description: z.string().min(1, "Description cannot be empty"),
  category: z.string().min(1, "Please select a category"),
  amount: z.number().positive("Amount is required and must be greater than 0"),
  endDate: z.string().optional(),
});

const combinedFormSchema = z.union([
  baseTransactionSchema,
  recurringFormSchema.extend({
    maxOccurrences: z.coerce.number().positive().optional(),
  }),
]);

type TransactionFormData = z.infer<typeof baseTransactionSchema>;
type RecurringFormData = z.infer<typeof recurringFormSchema> & { maxOccurrences?: number };

const categories = {
  income: [
    { value: "salary", label: "Salary" },
    { value: "freelance", label: "Freelance" },
    { value: "investments", label: "Investments" },
    { value: "other-income", label: "Other Income" },
  ],
  expense: [
    { value: "housing", label: "Housing" },
    { value: "food", label: "Food" },
    { value: "transportation", label: "Transportation" },
    { value: "utilities", label: "Utilities" },
    { value: "entertainment", label: "Entertainment" },
    { value: "healthcare", label: "Healthcare" },
    { value: "other-expense", label: "Other Expense" },
  ],
};

export default function TransactionForm() {
  const [transactionType, setTransactionType] = useState<"income" | "expense">("expense");
  const [isRecurring, setIsRecurring] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<any>({
    resolver: zodResolver(isRecurring ? recurringFormSchema : baseTransactionSchema),
    defaultValues: {
      type: "expense",
      date: "",
      description: "",
      category: "",
      amount: undefined,
      // Recurring fields
      frequency: "monthly",
      startDate: "",
      endDate: "",
      maxOccurrences: undefined,
    },
  });

  const mutation = useMutation({
    mutationFn: async (data: any) => {
      if (isRecurring) {
        return apiRequest("POST", "/api/recurring-transactions", data);
      } else {
        return apiRequest("POST", "/api/transactions", data);
      }
    },
    onMutate: async (newTransaction) => {
      // Optimistic update: add transaction immediately for non-recurring transactions
      if (!isRecurring) {
        // Cancel outgoing refetches
        await queryClient.cancelQueries({ queryKey: ["/api/transactions"] });
        await queryClient.cancelQueries({ queryKey: ["/api/current-month-transactions"] });
        
        // Snapshot previous values
        const previousTransactions = queryClient.getQueryData(["/api/transactions"]);
        const previousCurrentMonth = queryClient.getQueryData(["/api/current-month-transactions"]);
        
        // Optimistically update transaction lists
        const optimisticTransaction = {
          id: `temp-${Date.now()}`, // Temporary ID
          ...newTransaction,
          amount: newTransaction.amount.toString(),
          date: newTransaction.date,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        
        if (Array.isArray(previousTransactions)) {
          queryClient.setQueryData(["/api/transactions"], [...previousTransactions, optimisticTransaction]);
        }
        
        if (Array.isArray(previousCurrentMonth)) {
          queryClient.setQueryData(["/api/current-month-transactions"], [...previousCurrentMonth, optimisticTransaction]);
        }
        
        return { previousTransactions, previousCurrentMonth };
      }
    },
    onSuccess: () => {
      // CRITICAL FIX: Aggressive query invalidation for immediate real-time updates
      console.log(`[TransactionForm] Successfully added ${isRecurring ? "recurring" : "regular"} transaction - invalidating all queries`);
      
      // Invalidate ALL transaction-related queries to ensure immediate UI updates
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/recurring-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/current-month-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projected-transactions"] });
      
      // For recurring transactions, wait a moment for backend generation, then refetch
      if (isRecurring) {
        console.log(`[TransactionForm] Forcing immediate refetch for recurring transaction`);
        setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: ["/api/current-month-transactions"] });
        }, 100);
      }
      
      form.reset({
        type: transactionType,
        date: "",
        description: "",
        category: "",
        amount: undefined,
        frequency: "monthly",
        startDate: "",
        endDate: "",
        maxOccurrences: undefined,
      });
      toast({
        title: "Success",
        description: `${isRecurring ? "Recurring transaction" : "Transaction"} added successfully - refreshing display`,
      });
    },
    onError: (err, newTransaction, context) => {
      // Rollback optimistic update on error
      if (context?.previousTransactions) {
        queryClient.setQueryData(["/api/transactions"], context.previousTransactions);
      }
      if (context?.previousCurrentMonth) {
        queryClient.setQueryData(["/api/current-month-transactions"], context.previousCurrentMonth);
      }
      
      toast({
        title: "Error",
        description: `Failed to add ${isRecurring ? "recurring transaction" : "transaction"}`,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: any) => {
    if (isRecurring) {
      const recurringData = {
        ...data,
        type: transactionType,
        startDate: data.startDate,
        endDate: data.endDate || undefined,
        maxOccurrences: data.maxOccurrences || undefined,
      };
      mutation.mutate(recurringData);
    } else {
      mutation.mutate({ ...data, type: transactionType });
    }
  };

  const frequencyOptions = [
    { value: "weekly", label: "Weekly" },
    { value: "bi-weekly", label: "Bi-weekly (every 2 weeks)" },
    { value: "monthly", label: "Monthly" },
    { value: "bi-monthly", label: "Bi-monthly (every 2 months)" },
  ];

  return (
    <Card>
      <CardContent className="p-6">
        <h3 className="text-lg font-semibold text-primary mb-4" data-testid="text-form-title">
          Add Transaction
        </h3>
        
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* Transaction Type */}
          <div>
            <Label className="block text-sm font-medium text-foreground mb-2">Type</Label>
            <div className="flex space-x-2">
              <Button
                type="button"
                variant={transactionType === "income" ? "default" : "outline"}
                className="flex-1"
                onClick={() => {
                  setTransactionType("income");
                  form.setValue("type", "income");
                  form.setValue("category", "");
                }}
                data-testid="button-select-income"
              >
                Income
              </Button>
              <Button
                type="button"
                variant={transactionType === "expense" ? "default" : "outline"}
                className="flex-1"
                onClick={() => {
                  setTransactionType("expense");
                  form.setValue("type", "expense");
                  form.setValue("category", "");
                }}
                data-testid="button-select-expense"
              >
                Expense
              </Button>
            </div>
          </div>
          
          {/* Recurring Transaction Toggle */}
          <div className="flex items-center space-x-2">
            <Switch
              id="recurring-toggle"
              checked={isRecurring}
              onCheckedChange={(checked) => {
                setIsRecurring(checked);
                // Reset form when toggling
                form.reset({
                  type: transactionType,
                  date: "",
                  description: "",
                  category: "",
                  amount: undefined,
                  frequency: "monthly",
                  startDate: "",
                  endDate: "",
                  maxOccurrences: undefined,
                });
              }}
              data-testid="switch-recurring"
            />
            <Label htmlFor="recurring-toggle" className="text-sm font-medium text-foreground">
              Make this a recurring transaction
            </Label>
          </div>

          {/* Date or Start Date */}
          <div>
            <Label htmlFor={isRecurring ? "startDate" : "date"} className="block text-sm font-medium text-foreground mb-2">
              {isRecurring ? "Start Date" : "Date"} <span className="text-red-500">*</span>
            </Label>
            <Input
              type="date"
              id={isRecurring ? "startDate" : "date"}
              {...form.register(isRecurring ? "startDate" : "date")}
              data-testid={isRecurring ? "input-start-date" : "input-date"}
            />
            {form.formState.errors[isRecurring ? "startDate" : "date"] && (
              <p className="text-sm text-destructive mt-1" data-testid={isRecurring ? "error-start-date" : "error-date"}>
                {String(form.formState.errors[isRecurring ? "startDate" : "date"]?.message || "")}
              </p>
            )}
          </div>

          {/* Recurring-specific fields */}
          {isRecurring && (
            <>
              {/* Frequency */}
              <div>
                <Label className="block text-sm font-medium text-foreground mb-2">
                  Frequency
                </Label>
                <Select 
                  value={form.watch("frequency")} 
                  onValueChange={(value) => form.setValue("frequency", value)}
                >
                  <SelectTrigger data-testid="select-frequency">
                    <SelectValue placeholder="Select frequency" />
                  </SelectTrigger>
                  <SelectContent>
                    {frequencyOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {form.formState.errors.frequency && (
                  <p className="text-sm text-destructive mt-1" data-testid="error-frequency">
                    {String(form.formState.errors.frequency.message || "")}
                  </p>
                )}
              </div>

              {/* End Date */}
              <div>
                <Label htmlFor="endDate" className="block text-sm font-medium text-foreground mb-2">
                  End Date (Optional)
                </Label>
                <Input
                  type="date"
                  id="endDate"
                  {...form.register("endDate")}
                  data-testid="input-end-date"
                />
                {form.formState.errors.endDate && (
                  <p className="text-sm text-destructive mt-1" data-testid="error-end-date">
                    {String(form.formState.errors.endDate.message || "")}
                  </p>
                )}
              </div>

              {/* Max Occurrences */}
              <div>
                <Label htmlFor="maxOccurrences" className="block text-sm font-medium text-foreground mb-2">
                  Max Occurrences (Optional)
                </Label>
                <Input
                  type="number"
                  id="maxOccurrences"
                  placeholder="Leave empty for unlimited"
                  {...form.register("maxOccurrences")}
                  data-testid="input-max-occurrences"
                />
                {form.formState.errors.maxOccurrences && (
                  <p className="text-sm text-destructive mt-1" data-testid="error-max-occurrences">
                    {String(form.formState.errors.maxOccurrences.message || "")}
                  </p>
                )}
              </div>
            </>
          )}
          
          {/* Description */}
          <div>
            <Label htmlFor="description" className="block text-sm font-medium text-foreground mb-2">
              Description <span className="text-red-500">*</span>
            </Label>
            <Input
              type="text"
              id="description"
              placeholder="Enter description"
              {...form.register("description")}
              data-testid="input-description"
            />
            {form.formState.errors.description && (
              <p className="text-sm text-destructive mt-1" data-testid="error-description">
                {String(form.formState.errors.description.message || "")}
              </p>
            )}
          </div>
          
          {/* Category */}
          <div>
            <Label htmlFor="category" className="block text-sm font-medium text-foreground mb-2">
              Category <span className="text-red-500">*</span>
            </Label>
            <Select 
              value={form.watch("category")} 
              onValueChange={(value) => form.setValue("category", value)}
            >
              <SelectTrigger data-testid="select-category">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories[transactionType].map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.formState.errors.category && (
              <p className="text-sm text-destructive mt-1" data-testid="error-category">
                {String(form.formState.errors.category.message || "")}
              </p>
            )}
          </div>
          
          {/* Amount */}
          <div>
            <Label htmlFor="amount" className="block text-sm font-medium text-foreground mb-2">
              Amount <span className="text-red-500">*</span>
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-muted-foreground text-sm">$</span>
              <Input
                type="number"
                id="amount"
                step="0.01"
                placeholder="0.00"
                className="pl-8"
                {...form.register("amount", { valueAsNumber: true })}
                data-testid="input-amount"
              />
            </div>
            {form.formState.errors.amount && (
              <p className="text-sm text-destructive mt-1" data-testid="error-amount">
                {String(form.formState.errors.amount.message || "")}
              </p>
            )}
          </div>
          
          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full"
            disabled={mutation.isPending}
            data-testid="button-add-transaction"
          >
            {mutation.isPending ? "Adding..." : "Add Transaction"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
