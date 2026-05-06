import { z } from "zod";
import { pgTable, text, serial, integer, boolean, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { relations } from "drizzle-orm";

export const SourceLanguages = ["en", "es", "pt", "fr", "ko", "zh", "tl"] as const;
export const TargetLanguages = ["en", "es", "pt", "fr", "ko", "zh", "tl"] as const;
export const SupportedLanguages = ["en", "es", "pt", "fr", "ko", "zh", "tl"] as const;
export type SupportedLanguage = typeof SupportedLanguages[number];
export type SourceLanguage = typeof SourceLanguages[number];
export type TargetLanguage = typeof TargetLanguages[number];

export const languageLabels: Record<SupportedLanguage, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
  fr: "Français",
  ko: "한국어",
  zh: "中文",
  tl: "Tagalog",
};

export const sourceLanguageLabels: Record<SourceLanguage, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
  fr: "Français",
  ko: "한국어",
  zh: "中文",
  tl: "Tagalog",
};

export const targetLanguageLabels: Record<TargetLanguage, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
  fr: "Français",
  ko: "한국어",
  zh: "中文",
  tl: "Tagalog",
};

export const whisperLanguageCodes: Record<SourceLanguage, string> = {
  en: "en",
  es: "es",
  pt: "pt",
  fr: "fr",
  ko: "ko",
  zh: "zh",
  tl: "tl",
};

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  password: text("password").notNull(),
  name: varchar("name", { length: 255 }),
  churchId: integer("church_id").references(() => churches.id),
  role: varchar("role", { length: 50 }).notNull().default("member"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one }) => ({
  church: one(churches, {
    fields: [users.churchId],
    references: [churches.id],
  }),
}));

export const churches = pgTable("churches", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  adminEmail: varchar("admin_email", { length: 255 }).notNull(),
  planId: varchar("plan_id", { length: 50 }).notNull().default("free"),
  stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
  stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
  subscriptionStatus: varchar("subscription_status", { length: 50 }).default("inactive"),
  maxViewers: integer("max_viewers").notNull().default(30),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const churchesRelations = relations(churches, ({ many }) => ({
  users: many(users),
  sessions: many(translationSessions),
}));

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  token: varchar("token", { length: 255 }).notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const translationSessions = pgTable("translation_sessions", {
  id: serial("id").primaryKey(),
  churchId: integer("church_id").references(() => churches.id).notNull(),
  sourceLanguage: varchar("source_language", { length: 10 }).notNull().default("en"),
  isActive: boolean("is_active").notNull().default(true),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
  viewerCount: integer("viewer_count").default(0),
});

export const translationSessionsRelations = relations(translationSessions, ({ one }) => ({
  church: one(churches, {
    fields: [translationSessions.churchId],
    references: [churches.id],
  }),
}));

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertChurchSchema = createInsertSchema(churches).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTranslationSessionSchema = createInsertSchema(translationSessions).omit({
  id: true,
  startedAt: true,
  endedAt: true,
});

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Church = typeof churches.$inferSelect;
export type InsertChurch = z.infer<typeof insertChurchSchema>;
export type DbTranslationSession = typeof translationSessions.$inferSelect;
export type InsertTranslationSession = z.infer<typeof insertTranslationSessionSchema>;

export const translationSessionSchema = z.object({
  id: z.string(),
  isActive: z.boolean(),
  sourceLanguage: z.enum(SupportedLanguages),
  createdAt: z.string(),
});

export type TranslationSession = z.infer<typeof translationSessionSchema>;

export const transcriptionSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  originalText: z.string(),
  sourceLanguage: z.enum(SupportedLanguages),
  timestamp: z.string(),
  translations: z.record(z.enum(SupportedLanguages), z.string()),
});

export type Transcription = z.infer<typeof transcriptionSchema>;

export const subtitleSchema = z.object({
  id: z.string(),
  originalText: z.string(),
  translatedText: z.string(),
  targetLanguage: z.enum(SupportedLanguages),
  timestamp: z.string(),
});

export type Subtitle = z.infer<typeof subtitleSchema>;

export const insertSessionSchema = z.object({
  sourceLanguage: z.enum(SupportedLanguages),
});

export type InsertSession = z.infer<typeof insertSessionSchema>;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  confirmPassword: z.string().min(6),
  churchName: z.string().min(2),
  name: z.string().min(2),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
