import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Transaction } from "@shared/schema";
import SummaryCards from "@/components/summary-cards";
import TransactionForm from "@/components/transaction-form";
import QuickStats from "@/components/quick-stats";
import CategoryBreakdown from "@/components/category-breakdown";
import RecurringTransactions from "@/components/recurring-transactions";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export default function ExpensePlanner() {
  // Month navigation state - lifted up to parent level
  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState(now.getMonth() + 1); // 1-based month
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  
  const { data: transactions = [], isLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/transactions"],
  });

  // Get current month transactions (both one-time and recurring) with month/year filtering
  const { data: allCurrentMonthTransactions = [], isLoading: isCurrentMonthLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/current-month-transactions", currentMonth, currentYear],
    queryFn: async () => {
      // Pass month and year parameters to get month-specific data
      const url = new URL("/api/current-month-transactions", window.location.origin);
      url.searchParams.set("month", currentMonth.toString());
      url.searchParams.set("year", currentYear.toString());
      
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error('Failed to fetch transactions');
      return response.json();
    },
  });


  // Calculate financial summaries using the comprehensive current month data
  const monthlyIncome = allCurrentMonthTransactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const monthlyExpenses = allCurrentMonthTransactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + parseFloat(t.amount), 0);

  const remainingBalance = monthlyIncome - monthlyExpenses;




  return (
    <div className="min-h-screen bg-background">
      <div className="w-[90%] mx-auto px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-8">
          <div className="border-b border-border pb-6">
            <h1 className="text-3xl font-bold text-primary" data-testid="title-main">Monthly Expense Planner</h1>
            <p className="text-muted-foreground mt-2" data-testid="text-subtitle">
              Track your income and expenses with professional ledger-style management
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[3fr,1fr] gap-8">
          {/* Main Content Area */}
          <div className="space-y-6">
            <SummaryCards 
              monthlyIncome={monthlyIncome}
              monthlyExpenses={monthlyExpenses}
              remainingBalance={remainingBalance}
              isLoading={isCurrentMonthLoading}
            />
            
            {/* Collapsible Stats Sections */}
            <Accordion type="multiple" className="space-y-4">
              <AccordionItem value="quick-stats" className="border border-border rounded-lg">
                <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50 rounded-t-lg data-[state=open]:rounded-t-lg data-[state=closed]:rounded-lg">
                  <span className="text-lg font-semibold text-primary">Quick Stats</span>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <QuickStats 
                    transactions={allCurrentMonthTransactions}
                    isLoading={isCurrentMonthLoading}
                  />
                </AccordionContent>
              </AccordionItem>
              
              <AccordionItem value="category-breakdown" className="border border-border rounded-lg">
                <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50 rounded-t-lg data-[state=open]:rounded-t-lg data-[state=closed]:rounded-lg">
                  <span className="text-lg font-semibold text-primary">Category Breakdown</span>
                </AccordionTrigger>
                <AccordionContent className="px-6 pb-4">
                  <CategoryBreakdown 
                    transactions={allCurrentMonthTransactions}
                    isLoading={isCurrentMonthLoading}
                  />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
            
            <RecurringTransactions 
              currentMonth={currentMonth}
              currentYear={currentYear}
              onMonthChange={setCurrentMonth}
              onYearChange={setCurrentYear}
            />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <TransactionForm />
          </div>
        </div>


      </div>
    </div>
  );
}
