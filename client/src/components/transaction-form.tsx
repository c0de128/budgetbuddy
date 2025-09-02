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
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertTransactionSchema } from "@shared/schema";

const formSchema = insertTransactionSchema.extend({
  date: z.string().min(1, "Date is required"),
});

type FormData = z.infer<typeof formSchema>;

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

  const mutation = useMutation({
    mutationFn: async (data: FormData) => {
      return apiRequest("POST", "/api/transactions", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      form.reset({
        type: transactionType,
        date: new Date().toISOString().split('T')[0],
        description: "",
        category: "",
        amount: undefined,
      });
      toast({
        title: "Success",
        description: "Transaction added successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add transaction",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: FormData) => {
    mutation.mutate({ ...data, type: transactionType });
  };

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
          
          {/* Date */}
          <div>
            <Label htmlFor="date" className="block text-sm font-medium text-foreground mb-2">
              Date
            </Label>
            <Input
              type="date"
              id="date"
              {...form.register("date")}
              data-testid="input-date"
            />
            {form.formState.errors.date && (
              <p className="text-sm text-destructive mt-1" data-testid="error-date">
                {form.formState.errors.date.message}
              </p>
            )}
          </div>
          
          {/* Description */}
          <div>
            <Label htmlFor="description" className="block text-sm font-medium text-foreground mb-2">
              Description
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
                {form.formState.errors.description.message}
              </p>
            )}
          </div>
          
          {/* Category */}
          <div>
            <Label htmlFor="category" className="block text-sm font-medium text-foreground mb-2">
              Category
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
                {form.formState.errors.category.message}
              </p>
            )}
          </div>
          
          {/* Amount */}
          <div>
            <Label htmlFor="amount" className="block text-sm font-medium text-foreground mb-2">
              Amount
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
                {form.formState.errors.amount.message}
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
