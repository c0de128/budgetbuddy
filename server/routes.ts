import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTransactionSchema, insertRecurringTransactionSchema } from "@shared/schema";
import { recurringService } from "./recurringService";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Get all transactions
  app.get("/api/transactions", async (req, res) => {
    try {
      const transactions = await storage.getTransactions();
      res.json(transactions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch transactions" });
    }
  });

  // Get month transactions (recurring + one-time) - supports month/year parameters
  app.get("/api/current-month-transactions", async (req, res) => {
    try {
      // Parse month and year from query parameters, default to current month
      const now = new Date();
      const requestedMonth = req.query.month ? parseInt(req.query.month as string) : now.getMonth() + 1; // 1-based
      const requestedYear = req.query.year ? parseInt(req.query.year as string) : now.getFullYear();
      
      // Validate month and year
      if (requestedMonth < 1 || requestedMonth > 12) {
        return res.status(400).json({ error: "Month must be between 1 and 12" });
      }
      
      if (requestedYear < 2020 || requestedYear > 2030) {
        return res.status(400).json({ error: "Year must be between 2020 and 2030" });
      }
      
      // Calculate start and end of the requested month
      const startOfMonth = new Date(requestedYear, requestedMonth - 1, 1); // Convert to 0-based month
      const endOfMonth = new Date(requestedYear, requestedMonth, 0); // Last day of month
      
      console.log(`[DEBUG] Current month filtering:`);
      console.log(`[DEBUG] Now: ${now.toISOString()}`);
      console.log(`[DEBUG] Start of month: ${startOfMonth.toISOString()}`);
      console.log(`[DEBUG] End of month: ${endOfMonth.toISOString()}`);
      console.log(`[DEBUG] Date range query: ${startOfMonth.toISOString().split('T')[0]} to ${endOfMonth.toISOString().split('T')[0]}`);
      
      // Ensure recurring transactions for the requested month are generated
      await recurringService.generateMonthTransactions(requestedYear, requestedMonth);
      
      // Get all transactions for the requested month (both one-time and generated recurring)
      const monthTransactions = await storage.getTransactionsByDateRange(
        startOfMonth.toISOString().split('T')[0], 
        endOfMonth.toISOString().split('T')[0]
      );
      
      console.log(`[DEBUG] Retrieved ${monthTransactions.length} transactions:`);
      monthTransactions.forEach(t => {
        console.log(`[DEBUG] - ${t.date}: ${t.description}`);
      });
      
      res.json(monthTransactions);
    } catch (error) {
      console.error('Error fetching month transactions:', error);
      res.status(500).json({ error: "Failed to fetch month transactions" });
    }
  });

  // Create new transaction
  app.post("/api/transactions", async (req, res) => {
    try {
      const validatedData = insertTransactionSchema.parse(req.body);
      const transaction = await storage.createTransaction(validatedData);
      res.status(201).json(transaction);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Invalid transaction data", details: error.errors });
      } else {
        res.status(500).json({ error: "Failed to create transaction" });
      }
    }
  });

  // Update transaction
  app.put("/api/transactions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { frequency, changeScope, ...transactionData } = req.body;
      
      // Validate the transaction data
      const validatedData = insertTransactionSchema.partial().parse(transactionData);
      
      let transaction;
      
      // Handle frequency changes
      if (frequency !== undefined) {
        const currentTransaction = await storage.getTransaction(id);
        if (!currentTransaction) {
          return res.status(404).json({ error: "Transaction not found" });
        }
        
        const isCurrentlyRecurring = !!currentTransaction.recurringTransactionId;
        const willBeRecurring = frequency !== "one-time";
        
        if (!isCurrentlyRecurring && willBeRecurring) {
          // Convert one-time to recurring
          const result = await storage.convertToRecurring(id, frequency);
          if (!result) {
            return res.status(500).json({ error: "Failed to convert to recurring transaction" });
          }
          transaction = result.transaction;
        } else if (isCurrentlyRecurring && !willBeRecurring) {
          // Convert recurring to one-time
          transaction = await storage.convertToOneTime(id, changeScope || "this-only");
        } else if (isCurrentlyRecurring && willBeRecurring) {
          // Update recurring frequency
          transaction = await storage.updateRecurringFrequency(id, frequency, changeScope || "this-only");
        }
      }
      
      // Apply other transaction updates if provided
      if (Object.keys(validatedData).length > 0) {
        transaction = await storage.updateTransaction(id, validatedData);
      }
      
      if (!transaction) {
        return res.status(404).json({ error: "Transaction not found" });
      }
      
      res.json(transaction);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Invalid transaction data", details: error.errors });
      } else {
        console.error('Transaction update error:', error);
        res.status(500).json({ error: "Failed to update transaction" });
      }
    }
  });

  // Delete transaction
  app.delete("/api/transactions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      
      // Get transaction details before deletion to check if it's from recurring rule
      const transaction = await storage.getTransaction(id);
      if (!transaction) {
        return res.status(404).json({ error: "Transaction not found" });
      }
      
      console.log(`[API] Deleting transaction ${id}: ${transaction.description} (recurring: ${transaction.recurringTransactionId ? 'YES' : 'NO'})`);
      
      // If this transaction came from a recurring rule, add it to deletion tracking
      if (transaction.recurringTransactionId) {
        console.log(`[API] Adding recurring transaction deletion tracking for rule ${transaction.recurringTransactionId} on date ${transaction.date}`);
        await recurringService.addDeletionRecord(transaction.recurringTransactionId, new Date(transaction.date));
      }
      
      const deleted = await storage.deleteTransaction(id);
      
      if (!deleted) {
        return res.status(404).json({ error: "Transaction not found" });
      }
      
      console.log(`[API] Successfully deleted transaction ${id}`);
      res.status(204).send();
    } catch (error) {
      console.error(`[API] Error deleting transaction:`, error);
      res.status(500).json({ error: "Failed to delete transaction" });
    }
  });

  // ===== RECURRING TRANSACTIONS ENDPOINTS =====

  // Get all recurring transactions
  app.get("/api/recurring-transactions", async (req, res) => {
    try {
      const recurringTransactions = await storage.getRecurringTransactions();
      res.json(recurringTransactions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch recurring transactions" });
    }
  });

  // Get single recurring transaction
  app.get("/api/recurring-transactions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const recurringTransaction = await storage.getRecurringTransaction(id);
      
      if (!recurringTransaction) {
        return res.status(404).json({ error: "Recurring transaction not found" });
      }
      
      res.json(recurringTransaction);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch recurring transaction" });
    }
  });

  // Create new recurring transaction
  app.post("/api/recurring-transactions", async (req, res) => {
    try {
      const validatedData = insertRecurringTransactionSchema.parse(req.body);
      const recurringTransaction = await storage.createRecurringTransaction(validatedData);
      
      console.log(`[API] Created new recurring transaction: ${recurringTransaction.description} (${recurringTransaction.frequency})`);
      
      // CRITICAL FIX: Force immediate generation of current month transactions
      // This ensures the new recurring transaction appears in "Current Month Transactions" immediately
      console.log(`[API] Forcing current month transaction generation for immediate UI update`);
      await recurringService.forceGenerateCurrentMonthTransactions();
      
      res.status(201).json(recurringTransaction);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Invalid recurring transaction data", details: error.errors });
      } else {
        console.error(`[API] Error creating recurring transaction:`, error);
        res.status(500).json({ error: "Failed to create recurring transaction" });
      }
    }
  });

  // Update recurring transaction
  app.put("/api/recurring-transactions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const validatedData = insertRecurringTransactionSchema.partial().parse(req.body);
      const recurringTransaction = await storage.updateRecurringTransaction(id, validatedData);
      
      if (!recurringTransaction) {
        return res.status(404).json({ error: "Recurring transaction not found" });
      }
      
      console.log(`[API] Updated recurring transaction: ${recurringTransaction.description}`);
      
      // Force generation after update to ensure changes appear immediately
      console.log(`[API] Forcing current month transaction generation after update`);
      await recurringService.forceGenerateCurrentMonthTransactions();
      
      res.json(recurringTransaction);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Invalid recurring transaction data", details: error.errors });
      } else {
        console.error(`[API] Error updating recurring transaction:`, error);
        res.status(500).json({ error: "Failed to update recurring transaction" });
      }
    }
  });

  // Delete recurring transaction
  app.delete("/api/recurring-transactions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteRecurringTransaction(id);
      
      if (!deleted) {
        return res.status(404).json({ error: "Recurring transaction not found" });
      }
      
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete recurring transaction" });
    }
  });

  // Get projected transactions for a date range
  app.get("/api/projected-transactions", async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ error: "startDate and endDate query parameters are required" });
      }
      
      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return res.status(400).json({ error: "Invalid date format" });
      }
      
      const projectedTransactions = await storage.getProjectedTransactions(start, end);
      res.json(projectedTransactions);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch projected transactions" });
    }
  });

  // ===== RECURRING TRANSACTION MANAGEMENT =====

  // Generate due transactions from recurring rules
  app.post("/api/recurring-transactions/generate-due", async (req, res) => {
    try {
      await recurringService.generateDueTransactions();
      res.json({ message: "Due transactions generated successfully" });
    } catch (error) {
      res.status(500).json({ error: "Failed to generate due transactions" });
    }
  });

  // Generate transactions for a specific recurring rule
  app.post("/api/recurring-transactions/:id/generate", async (req, res) => {
    try {
      const { id } = req.params;
      await recurringService.generateTransactionsForRecurring(id);
      res.json({ message: "Transactions generated successfully" });
    } catch (error) {
      res.status(500).json({ error: "Failed to generate transactions for recurring rule" });
    }
  });

  // Toggle recurring transaction active status
  app.patch("/api/recurring-transactions/:id/toggle", async (req, res) => {
    try {
      const { id } = req.params;
      const { isActive } = req.body;
      
      if (typeof isActive !== 'boolean') {
        return res.status(400).json({ error: "isActive must be a boolean" });
      }
      
      await recurringService.toggleRecurringTransaction(id, isActive);
      res.json({ message: `Recurring transaction ${isActive ? 'activated' : 'paused'} successfully` });
    } catch (error) {
      res.status(500).json({ error: "Failed to toggle recurring transaction" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
