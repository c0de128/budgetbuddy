import { sql } from "drizzle-orm";
import { pgTable, text, varchar, decimal, timestamp, integer, boolean, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const recurringTransactions = pgTable("recurring_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type", { enum: ["income", "expense"] }).notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  frequency: text("frequency", { enum: ["weekly", "bi-weekly", "monthly", "bi-monthly"] }).notNull(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date"),
  maxOccurrences: integer("max_occurrences"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
});

export const transactions = pgTable("transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type", { enum: ["income", "expense"] }).notNull(),
  date: timestamp("date").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  recurringTransactionId: varchar("recurring_transaction_id"),
  isProjected: boolean("is_projected").notNull().default(false),
}, (table) => ({
  // Unique constraint to prevent duplicate recurring transactions on the same date
  uniqueRecurringDate: unique("unique_recurring_date").on(table.recurringTransactionId, table.date),
}));

export const deletedRecurringTransactions = pgTable("deleted_recurring_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recurringTransactionId: varchar("recurring_transaction_id").notNull(),
  deletedDate: timestamp("deleted_date").notNull(),
  createdAt: timestamp("created_at").default(sql`now()`).notNull(),
}, (table) => ({
  // Unique constraint to prevent duplicate deletion records
  uniqueRecurringDeletion: unique("unique_recurring_deletion").on(table.recurringTransactionId, table.deletedDate),
}));

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertTransactionSchema = createInsertSchema(transactions).omit({
  id: true,
}).extend({
  amount: z.coerce.number().positive().multipleOf(0.01),
  date: z.string().transform((str) => new Date(str)),
});

export const insertRecurringTransactionSchema = createInsertSchema(recurringTransactions).omit({
  id: true,
  createdAt: true,
}).extend({
  amount: z.coerce.number().positive().multipleOf(0.01),
  startDate: z.string().transform((str) => new Date(str)),
  endDate: z.union([
    z.string().transform((str) => str === "" ? undefined : new Date(str)),
    z.undefined()
  ]).optional(),
  maxOccurrences: z.union([
    z.string().transform((str) => str === "" ? undefined : parseInt(str)),
    z.number(),
    z.undefined()
  ]).optional(),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type RecurringTransaction = typeof recurringTransactions.$inferSelect;
export type InsertRecurringTransaction = z.infer<typeof insertRecurringTransactionSchema>;
export type DeletedRecurringTransaction = typeof deletedRecurringTransactions.$inferSelect;
