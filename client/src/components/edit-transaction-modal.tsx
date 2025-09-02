import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertTransactionSchema, type Transaction } from "@shared/schema";

const formSchema = insertTransactionSchema.extend({
  date: z.string().min(1, "Date is required"),
});

type FormData = z.infer<typeof formSchema>;

interface EditTransactionModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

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

export default function EditTransactionModal({ transaction, onClose }: EditTransactionModalProps) {
  const [transactionType, setTransactionType] = useState<"income" | "expense">("expense");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: "expense",
      date: new Date().toISOString().split('T')[0],
      description: "",
      category: "",
      amount: undefined,
    },
  });

  useEffect(() => {
    if (transaction) {
      const dateString = new Date(transaction.date).toISOString().split('T')[0];
      setTransactionType(transaction.type);
      form.reset({
        type: transaction.type,
        date: dateString,
        description: transaction.description,
        category: transaction.category,
        amount: parseFloat(transaction.amount),
      });
    }
  }, [transaction, form]);

  const mutation = useMutation({
    mutationFn: async (data: FormData) => {
      if (!transaction) throw new Error("No transaction to update");
      return apiRequest("PUT", `/api/transactions/${transaction.id}`, data);
    },
    onSuccess: () => {
      // Invalidate all transaction-related queries for real-time updates
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/current-month-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/projected-transactions"] });
      onClose();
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

  const onSubmit = (data: FormData) => {
    mutation.mutate({ ...data, type: transactionType });
  };

  return (
    <Dialog open={!!transaction} onOpenChange={() => onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="modal-edit-transaction">
        <DialogHeader>
          <DialogTitle data-testid="text-modal-title">Edit Transaction</DialogTitle>
        </DialogHeader>
        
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
                data-testid="button-edit-select-income"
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
                data-testid="button-edit-select-expense"
              >
                Expense
              </Button>
            </div>
          </div>
          
          {/* Date */}
          <div>
            <Label htmlFor="editDate" className="block text-sm font-medium text-foreground mb-2">
              Date
            </Label>
            <Input
              type="date"
              id="editDate"
              {...form.register("date")}
              data-testid="input-edit-date"
            />
            {form.formState.errors.date && (
              <p className="text-sm text-destructive mt-1" data-testid="error-edit-date">
                {form.formState.errors.date.message}
              </p>
            )}
          </div>
          
          {/* Description */}
          <div>
            <Label htmlFor="editDescription" className="block text-sm font-medium text-foreground mb-2">
              Description
            </Label>
            <Input
              type="text"
              id="editDescription"
              placeholder="Enter description"
              {...form.register("description")}
              data-testid="input-edit-description"
            />
            {form.formState.errors.description && (
              <p className="text-sm text-destructive mt-1" data-testid="error-edit-description">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>
          
          {/* Category */}
          <div>
            <Label htmlFor="editCategory" className="block text-sm font-medium text-foreground mb-2">
              Category
            </Label>
            <Select 
              value={form.watch("category")} 
              onValueChange={(value) => form.setValue("category", value)}
            >
              <SelectTrigger data-testid="select-edit-category">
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
              <p className="text-sm text-destructive mt-1" data-testid="error-edit-category">
                {form.formState.errors.category.message}
              </p>
            )}
          </div>
          
          {/* Amount */}
          <div>
            <Label htmlFor="editAmount" className="block text-sm font-medium text-foreground mb-2">
              Amount
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-muted-foreground text-sm">$</span>
              <Input
                type="number"
                id="editAmount"
                step="0.01"
                placeholder="0.00"
                className="pl-8"
                {...form.register("amount", { valueAsNumber: true })}
                data-testid="input-edit-amount"
              />
            </div>
            {form.formState.errors.amount && (
              <p className="text-sm text-destructive mt-1" data-testid="error-edit-amount">
                {form.formState.errors.amount.message}
              </p>
            )}
          </div>
          
          <div className="flex space-x-3 pt-4">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onClose}
              data-testid="button-cancel-edit"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={mutation.isPending}
              data-testid="button-update-transaction"
            >
              {mutation.isPending ? "Updating..." : "Update"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
