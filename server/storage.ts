import { 
  type User, 
  type InsertUser, 
  type Transaction, 
  type InsertTransaction, 
  type RecurringTransaction, 
  type InsertRecurringTransaction,
  users,
  transactions,
  recurringTransactions,
  deletedRecurringTransactions
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, asc, and, gte, lte } from "drizzle-orm";

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Transaction methods
  getTransactions(): Promise<Transaction[]>;
  getTransaction(id: string): Promise<Transaction | undefined>;
  getTransactionsByDateRange(startDate: string, endDate: string): Promise<Transaction[]>;
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  updateTransaction(id: string, updates: Partial<InsertTransaction>): Promise<Transaction | undefined>;
  deleteTransaction(id: string): Promise<boolean>;
  
  // Recurring transaction methods
  getRecurringTransactions(): Promise<RecurringTransaction[]>;
  getRecurringTransaction(id: string): Promise<RecurringTransaction | undefined>;
  createRecurringTransaction(recurringTransaction: InsertRecurringTransaction): Promise<RecurringTransaction>;
  updateRecurringTransaction(id: string, updates: Partial<InsertRecurringTransaction>): Promise<RecurringTransaction | undefined>;
  deleteRecurringTransaction(id: string): Promise<boolean>;
  
  // Projected transactions
  getProjectedTransactions(startDate: Date, endDate: Date): Promise<Transaction[]>;
  
  // Advanced transaction operations
  convertToRecurring(transactionId: string, frequency: string): Promise<{ transaction: Transaction; recurringTransaction: RecurringTransaction } | undefined>;
  convertToOneTime(transactionId: string, changeScope: "this-only" | "all-future"): Promise<Transaction | undefined>;
  updateRecurringFrequency(transactionId: string, frequency: string, changeScope: "this-only" | "all-future"): Promise<Transaction | undefined>;
}

export class DatabaseStorage implements IStorage {
  // User methods
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  // Transaction methods
  async getTransactions(): Promise<Transaction[]> {
    return await db
      .select()
      .from(transactions)
      .orderBy(asc(transactions.date));
  }

  async getTransaction(id: string): Promise<Transaction | undefined> {
    const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
    return transaction || undefined;
  }

  async getTransactionsByDateRange(startDate: string, endDate: string): Promise<Transaction[]> {
    return await db
      .select()
      .from(transactions)
      .where(
        and(
          gte(transactions.date, new Date(startDate)),
          lte(transactions.date, new Date(endDate))
        )
      )
      .orderBy(asc(transactions.date));
  }

  async createTransaction(insertTransaction: InsertTransaction): Promise<Transaction> {
    const [transaction] = await db
      .insert(transactions)
      .values({
        ...insertTransaction,
        amount: insertTransaction.amount.toString(),
      })
      .returning();
    return transaction;
  }

  async updateTransaction(id: string, updates: Partial<InsertTransaction>): Promise<Transaction | undefined> {
    const updateData: any = { ...updates };
    if (updates.amount !== undefined) {
      updateData.amount = updates.amount.toString();
    }

    const [transaction] = await db
      .update(transactions)
      .set(updateData)
      .where(eq(transactions.id, id))
      .returning();
    return transaction || undefined;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    const result = await db
      .delete(transactions)
      .where(eq(transactions.id, id));
    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Recurring transaction methods
  async getRecurringTransactions(): Promise<RecurringTransaction[]> {
    return await db
      .select()
      .from(recurringTransactions)
      .orderBy(desc(recurringTransactions.createdAt));
  }

  async getRecurringTransaction(id: string): Promise<RecurringTransaction | undefined> {
    const [recurringTransaction] = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.id, id));
    return recurringTransaction || undefined;
  }

  async createRecurringTransaction(insertRecurring: InsertRecurringTransaction): Promise<RecurringTransaction> {
    const [recurringTransaction] = await db
      .insert(recurringTransactions)
      .values({
        ...insertRecurring,
        amount: insertRecurring.amount.toString(),
      })
      .returning();
    return recurringTransaction;
  }

  async updateRecurringTransaction(id: string, updates: Partial<InsertRecurringTransaction>): Promise<RecurringTransaction | undefined> {
    const updateData: any = { ...updates };
    if (updates.amount !== undefined) {
      updateData.amount = updates.amount.toString();
    }

    const [recurringTransaction] = await db
      .update(recurringTransactions)
      .set(updateData)
      .where(eq(recurringTransactions.id, id))
      .returning();
    return recurringTransaction || undefined;
  }

  async deleteRecurringTransaction(id: string): Promise<boolean> {
    console.log(`[Storage] Deleting recurring transaction ${id} and all its deletion records`);
    
    // Also clean up deletion records for this recurring transaction
    await db
      .delete(deletedRecurringTransactions)
      .where(eq(deletedRecurringTransactions.recurringTransactionId, id));
    
    const result = await db
      .delete(recurringTransactions)
      .where(eq(recurringTransactions.id, id));
    
    console.log(`[Storage] Recurring transaction deletion result: ${result.rowCount ? 'SUCCESS' : 'NOT FOUND'}`);
    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Projected transactions based on recurring rules
  async getProjectedTransactions(startDate: Date, endDate: Date): Promise<Transaction[]> {
    // Get all active recurring transactions
    const activeRecurring = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.isActive, true));

    const projectedTransactions: Transaction[] = [];

    for (const recurring of activeRecurring) {
      const generated = this.generateTransactionsFromRecurring(recurring, startDate, endDate);
      projectedTransactions.push(...generated);
    }

    return projectedTransactions.sort((a, b) => 
      new Date(a.date).getTime() - new Date(b.date).getTime()
    );
  }

  private generateTransactionsFromRecurring(
    recurring: RecurringTransaction, 
    startDate: Date, 
    endDate: Date
  ): Transaction[] {
    const transactions: Transaction[] = [];
    let currentDate = new Date(Math.max(recurring.startDate.getTime(), startDate.getTime()));
    let occurrenceCount = 0;

    // Helper function to add time based on frequency
    const addTimeByFrequency = (date: Date, frequency: string): Date => {
      const newDate = new Date(date);
      switch (frequency) {
        case 'weekly':
          newDate.setDate(newDate.getDate() + 7);
          break;
        case 'bi-weekly':
          newDate.setDate(newDate.getDate() + 14);
          break;
        case 'monthly':
          newDate.setMonth(newDate.getMonth() + 1);
          break;
        case 'bi-monthly':
          newDate.setMonth(newDate.getMonth() + 2);
          break;
      }
      return newDate;
    };

    while (currentDate <= endDate) {
      // Check if we've exceeded max occurrences
      if (recurring.maxOccurrences && occurrenceCount >= recurring.maxOccurrences) {
        break;
      }

      // Check if we've exceeded end date
      if (recurring.endDate && currentDate > recurring.endDate) {
        break;
      }

      // Create projected transaction
      transactions.push({
        id: `${recurring.id}-projected-${currentDate.getTime()}`,
        type: recurring.type,
        date: new Date(currentDate),
        description: `${recurring.description} (Projected)`,
        category: recurring.category,
        amount: recurring.amount,
        recurringTransactionId: recurring.id,
        isProjected: true,
      });

      currentDate = addTimeByFrequency(currentDate, recurring.frequency);
      occurrenceCount++;
    }

    return transactions;
  }

  // Advanced transaction operations
  async convertToRecurring(transactionId: string, frequency: string): Promise<{ transaction: Transaction; recurringTransaction: RecurringTransaction } | undefined> {
    const transaction = await this.getTransaction(transactionId);
    if (!transaction) return undefined;

    // Create recurring transaction rule
    const recurringTransaction = await this.createRecurringTransaction({
      type: transaction.type,
      description: transaction.description,
      category: transaction.category,
      amount: parseFloat(transaction.amount),
      frequency: frequency as "weekly" | "bi-weekly" | "monthly" | "bi-monthly",
      startDate: transaction.date,
    });

    // Update the original transaction to link to the recurring rule
    const updatedTransaction = await this.updateTransaction(transactionId, {
      recurringTransactionId: recurringTransaction.id,
    });

    if (!updatedTransaction) return undefined;

    return { transaction: updatedTransaction, recurringTransaction };
  }

  async convertToOneTime(transactionId: string, changeScope: "this-only" | "all-future"): Promise<Transaction | undefined> {
    const transaction = await this.getTransaction(transactionId);
    if (!transaction || !transaction.recurringTransactionId) return undefined;

    if (changeScope === "this-only") {
      // Just remove the link to the recurring transaction for this transaction
      return await this.updateTransaction(transactionId, {
        recurringTransactionId: null,
      });
    } else {
      // "all-future": Deactivate the recurring rule and unlink all future transactions
      await this.updateRecurringTransaction(transaction.recurringTransactionId, {
        isActive: false,
      });

      // Unlink all transactions from this recurring rule
      await db
        .update(transactions)
        .set({ recurringTransactionId: null })
        .where(eq(transactions.recurringTransactionId, transaction.recurringTransactionId));

      return await this.getTransaction(transactionId);
    }
  }

  async updateRecurringFrequency(transactionId: string, frequency: string, changeScope: "this-only" | "all-future"): Promise<Transaction | undefined> {
    const transaction = await this.getTransaction(transactionId);
    if (!transaction || !transaction.recurringTransactionId) return undefined;

    if (changeScope === "this-only") {
      // Create a new recurring rule for this transaction only
      const newRecurringTransaction = await this.createRecurringTransaction({
        type: transaction.type,
        description: transaction.description,
        category: transaction.category,
        amount: parseFloat(transaction.amount),
        frequency: frequency as "weekly" | "bi-weekly" | "monthly" | "bi-monthly",
        startDate: transaction.date,
      });

      // Update this transaction to use the new recurring rule
      return await this.updateTransaction(transactionId, {
        recurringTransactionId: newRecurringTransaction.id,
      });
    } else {
      // "all-future": Update the existing recurring rule
      await this.updateRecurringTransaction(transaction.recurringTransactionId, {
        frequency: frequency as "weekly" | "bi-weekly" | "monthly" | "bi-monthly",
      });

      return await this.getTransaction(transactionId);
    }
  }
}

export const storage = new DatabaseStorage();
