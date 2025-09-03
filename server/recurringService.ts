import { db } from "./db";
import { transactions, recurringTransactions, deletedRecurringTransactions } from "@shared/schema";
import { eq, and, lte, isNull, or, desc, sql, count, isNotNull } from "drizzle-orm";
import type { RecurringTransaction } from "@shared/schema";

export class RecurringTransactionService {
  private lastGenerationTime: Map<string, number> = new Map();
  private readonly GENERATION_COOLDOWN = 5 * 60 * 1000; // 5 minutes
  
  /**
   * Add a deletion record to prevent regeneration of this specific recurring transaction instance
   */
  async addDeletionRecord(recurringTransactionId: string, deletedDate: Date): Promise<void> {
    console.log(`[RecurringService] Adding deletion record for recurring ${recurringTransactionId} on ${deletedDate.toISOString().split('T')[0]}`);
    
    await db.insert(deletedRecurringTransactions).values({
      recurringTransactionId,
      deletedDate,
    });
  }
  
  /**
   * Check if a specific recurring transaction instance was intentionally deleted
   */
  private async wasDeleted(recurringTransactionId: string, date: Date): Promise<boolean> {
    const deletionRecord = await db
      .select()
      .from(deletedRecurringTransactions)
      .where(
        and(
          eq(deletedRecurringTransactions.recurringTransactionId, recurringTransactionId),
          eq(deletedRecurringTransactions.deletedDate, date)
        )
      )
      .limit(1);
    
    return deletionRecord.length > 0;
  }
  /**
   * Generate recurring transactions for the current month specifically with cooldown protection
   */
  async generateCurrentMonthTransactions(): Promise<void> {
    return this.generateCurrentMonthTransactions_Internal(false);
  }
  
  /**
   * Force generation of current month transactions bypassing cooldown (for immediate updates)
   */
  async forceGenerateCurrentMonthTransactions(): Promise<void> {
    console.log(`[RecurringService] FORCE generation requested - bypassing cooldown`);
    return this.generateCurrentMonthTransactions_Internal(true);
  }
  
  /**
   * Generate recurring transactions for a specific month and year
   */
  async generateMonthTransactions(year: number, month: number): Promise<void> {
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const lastGeneration = this.lastGenerationTime.get(monthKey);
    
    // Check if we've generated recently to prevent excessive calls
    if (lastGeneration && (Date.now() - lastGeneration) < this.GENERATION_COOLDOWN) {
      console.log(`[RecurringService] Skipping generation for ${monthKey} - last run ${Math.round((Date.now() - lastGeneration) / 1000)}s ago`);
      return;
    }

    console.log(`[RecurringService] Starting transaction generation for ${monthKey}`);
    
    // Calculate end of the specified month
    const endOfMonth = new Date(year, month, 0); // Last day of the month
    
    // Get all active recurring transactions
    const activeRecurring = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.isActive, true));

    for (const recurring of activeRecurring) {
      await this.processRecurringTransactionUpToDate(recurring, endOfMonth);
    }
    
    // Update last generation time
    this.lastGenerationTime.set(monthKey, Date.now());
    console.log(`[RecurringService] Completed generation for ${monthKey}`);
  }
  
  /**
   * Internal method for current month transaction generation
   */
  private async generateCurrentMonthTransactions_Internal(force: boolean = false): Promise<void> {
    const now = new Date();
    // FIX: Use 1-based month for clearer logging (getMonth() returns 0-11, so add 1)
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const lastGeneration = this.lastGenerationTime.get(monthKey);
    
    // Check if we've generated recently to prevent excessive calls (unless forced)
    if (!force && lastGeneration && (Date.now() - lastGeneration) < this.GENERATION_COOLDOWN) {
      console.log(`[RecurringService] Skipping generation - last run ${Math.round((Date.now() - lastGeneration) / 1000)}s ago`);
      return;
    }

    console.log(`[RecurringService] Starting current month transaction generation for ${monthKey}${force ? ' (FORCED)' : ''}`);
    
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    // Get all active recurring transactions
    const activeRecurring = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.isActive, true));

    for (const recurring of activeRecurring) {
      await this.processRecurringTransactionUpToDate(recurring, endOfMonth);
    }
    
    // Update last generation time
    this.lastGenerationTime.set(monthKey, Date.now());
    console.log(`[RecurringService] Completed generation for ${monthKey}${force ? ' (FORCED)' : ''}`);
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
      .orderBy(desc(transactions.date))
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
      .orderBy(desc(transactions.date))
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
   * Create an actual transaction from a recurring rule with duplicate and deletion prevention
   */
  private async createActualTransaction(recurring: RecurringTransaction, dueDate: Date): Promise<void> {
    // Check if transaction already exists for this date and recurring rule
    const existingTransaction = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.recurringTransactionId, recurring.id),
          eq(transactions.date, dueDate),
          eq(transactions.isProjected, false)
        )
      )
      .limit(1);

    if (existingTransaction.length > 0) {
      console.log(`[RecurringService] Transaction already exists for ${recurring.description} on ${dueDate.toISOString().split('T')[0]} - skipping duplicate creation`);
      return;
    }
    
    // CRITICAL: Check if this transaction was intentionally deleted
    const wasDeleted = await this.wasDeleted(recurring.id, dueDate);
    if (wasDeleted) {
      console.log(`[RecurringService] Transaction for ${recurring.description} on ${dueDate.toISOString().split('T')[0]} was intentionally deleted - skipping regeneration`);
      return;
    }

    console.log(`[RecurringService] Creating transaction for ${recurring.description} on ${dueDate.toISOString().split('T')[0]}`);
    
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
   * Get the next due date based on frequency with proper month-end handling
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
        // Handle month-end dates properly (e.g., Jan 31 -> Feb 28/29)
        const originalDay = nextDate.getDate();
        nextDate.setMonth(nextDate.getMonth() + 1);
        // If the day doesn't exist in the new month, use the last day of that month
        if (nextDate.getDate() !== originalDay) {
          nextDate.setDate(0); // Go to last day of previous month (which is our target month)
        }
        break;
      case 'bi-monthly':
        const originalDayBi = nextDate.getDate();
        nextDate.setMonth(nextDate.getMonth() + 2);
        // If the day doesn't exist in the new month, use the last day of that month
        if (nextDate.getDate() !== originalDayBi) {
          nextDate.setDate(0); // Go to last day of previous month (which is our target month)
        }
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

  /**
   * Clean up duplicate transactions - CRITICAL BUG FIX
   */
  async cleanupDuplicateTransactions(): Promise<number> {
    console.log('[RecurringService] Starting duplicate transaction cleanup...');
    
    // Find all transactions that have duplicates (same recurringTransactionId and date)
    const duplicates = await db
      .select({
        recurringTransactionId: transactions.recurringTransactionId,
        date: transactions.date,
        count: sql<number>`count(*)`.as('count'),
        ids: sql<string[]>`array_agg(${transactions.id} ORDER BY ${transactions.id})`.as('ids')
      })
      .from(transactions)
      .where(
        and(
          isNotNull(transactions.recurringTransactionId),
          eq(transactions.isProjected, false)
        )
      )
      .groupBy(transactions.recurringTransactionId, transactions.date)
      .having(sql`count(*) > 1`);

    let deletedCount = 0;
    
    for (const duplicate of duplicates) {
      // Keep the first transaction (oldest ID), delete the rest
      const [keepId, ...deleteIds] = duplicate.ids;
      
      console.log(`[RecurringService] Found ${duplicate.count} duplicates for recurring ${duplicate.recurringTransactionId} on ${duplicate.date}. Keeping ${keepId}, deleting: ${deleteIds.join(', ')}`);
      
      for (const deleteId of deleteIds) {
        await db
          .delete(transactions)
          .where(eq(transactions.id, deleteId));
        deletedCount++;
      }
    }
    
    console.log(`[RecurringService] Cleanup complete - removed ${deletedCount} duplicate transactions`);
    return deletedCount;
  }

  /**
   * Initialize the service and run cleanup
   */
  async initialize(): Promise<void> {
    console.log('[RecurringService] Initializing...');
    await this.cleanupDuplicateTransactions();
    console.log('[RecurringService] Initialization complete');
  }
}

export const recurringService = new RecurringTransactionService();