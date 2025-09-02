import { db } from "./db";
import { transactions, recurringTransactions } from "@shared/schema";
import { eq, and, lte, isNull, or } from "drizzle-orm";
import type { RecurringTransaction } from "@shared/schema";

export class RecurringTransactionService {
  /**
   * Generate recurring transactions for the current month specifically
   */
  async generateCurrentMonthTransactions(): Promise<void> {
    const now = new Date();
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    // Get all active recurring transactions
    const activeRecurring = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.isActive, true));

    for (const recurring of activeRecurring) {
      await this.processRecurringTransactionUpToDate(recurring, endOfMonth);
    }
  }

  /**
   * Generate actual transactions from due recurring transactions
   */
  async generateDueTransactions(): Promise<void> {
    const now = new Date();
    
    // Get all active recurring transactions
    const activeRecurring = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.isActive, true));

    for (const recurring of activeRecurring) {
      await this.processRecurringTransaction(recurring, now);
    }
  }

  /**
   * Process a single recurring transaction up to a specific date
   */
  private async processRecurringTransactionUpToDate(recurring: RecurringTransaction, upToDate: Date): Promise<void> {
    // Find the last generated transaction for this recurring rule
    const lastGenerated = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.recurringTransactionId, recurring.id),
          eq(transactions.isProjected, false)
        )
      )
      .orderBy(transactions.date)
      .limit(1);

    // Determine the next due date
    let nextDueDate: Date;
    if (lastGenerated.length > 0) {
      nextDueDate = this.getNextDueDate(new Date(lastGenerated[0].date), recurring.frequency);
    } else {
      nextDueDate = new Date(recurring.startDate);
    }

    // Generate transactions until we reach the target date
    let occurrenceCount = await this.getOccurrenceCount(recurring.id);
    
    while (nextDueDate <= upToDate && this.shouldContinueGenerating(recurring, nextDueDate, occurrenceCount)) {
      await this.createActualTransaction(recurring, nextDueDate);
      nextDueDate = this.getNextDueDate(nextDueDate, recurring.frequency);
      occurrenceCount++;
    }
  }

  /**
   * Process a single recurring transaction and generate due transactions
   */
  private async processRecurringTransaction(recurring: RecurringTransaction, currentDate: Date): Promise<void> {
    // Find the last generated transaction for this recurring rule
    const lastGenerated = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.recurringTransactionId, recurring.id),
          eq(transactions.isProjected, false)
        )
      )
      .orderBy(transactions.date)
      .limit(1);

    // Determine the next due date
    let nextDueDate: Date;
    if (lastGenerated.length > 0) {
      nextDueDate = this.getNextDueDate(new Date(lastGenerated[0].date), recurring.frequency);
    } else {
      nextDueDate = new Date(recurring.startDate);
    }

    // Generate transactions until we're caught up to current date
    let occurrenceCount = await this.getOccurrenceCount(recurring.id);
    
    while (nextDueDate <= currentDate && this.shouldContinueGenerating(recurring, nextDueDate, occurrenceCount)) {
      await this.createActualTransaction(recurring, nextDueDate);
      nextDueDate = this.getNextDueDate(nextDueDate, recurring.frequency);
      occurrenceCount++;
    }
  }

  /**
   * Create an actual transaction from a recurring rule
   */
  private async createActualTransaction(recurring: RecurringTransaction, dueDate: Date): Promise<void> {
    await db.insert(transactions).values({
      type: recurring.type,
      date: dueDate,
      description: recurring.description,
      category: recurring.category,
      amount: recurring.amount,
      recurringTransactionId: recurring.id,
      isProjected: false,
    });
  }

  /**
   * Get the next due date based on frequency
   */
  private getNextDueDate(currentDate: Date, frequency: string): Date {
    const nextDate = new Date(currentDate);
    
    switch (frequency) {
      case 'weekly':
        nextDate.setDate(nextDate.getDate() + 7);
        break;
      case 'bi-weekly':
        nextDate.setDate(nextDate.getDate() + 14);
        break;
      case 'monthly':
        nextDate.setMonth(nextDate.getMonth() + 1);
        break;
      case 'bi-monthly':
        nextDate.setMonth(nextDate.getMonth() + 2);
        break;
    }
    
    return nextDate;
  }

  /**
   * Check if we should continue generating transactions
   */
  private shouldContinueGenerating(recurring: RecurringTransaction, currentDate: Date, occurrenceCount: number): boolean {
    // Check if we've exceeded the end date
    if (recurring.endDate && currentDate > recurring.endDate) {
      return false;
    }

    // Check if we've exceeded max occurrences
    if (recurring.maxOccurrences && occurrenceCount >= recurring.maxOccurrences) {
      return false;
    }

    return true;
  }

  /**
   * Get the current occurrence count for a recurring transaction
   */
  private async getOccurrenceCount(recurringId: string): Promise<number> {
    const result = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.recurringTransactionId, recurringId),
          eq(transactions.isProjected, false)
        )
      );
    
    return result.length;
  }

  /**
   * Generate transactions for a specific recurring transaction (manual trigger)
   */
  async generateTransactionsForRecurring(recurringId: string): Promise<void> {
    const recurring = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.id, recurringId))
      .limit(1);

    if (recurring.length === 0) {
      throw new Error('Recurring transaction not found');
    }

    await this.processRecurringTransaction(recurring[0], new Date());
  }

  /**
   * Pause/resume a recurring transaction
   */
  async toggleRecurringTransaction(id: string, isActive: boolean): Promise<void> {
    await db
      .update(recurringTransactions)
      .set({ isActive })
      .where(eq(recurringTransactions.id, id));
  }
}

export const recurringService = new RecurringTransactionService();