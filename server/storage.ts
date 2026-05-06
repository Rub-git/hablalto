import { randomUUID } from "crypto";
import { 
  type TranslationSession, 
  type Transcription,
  type SupportedLanguage,
  type User,
  type InsertUser,
  type Church,
  type InsertChurch,
  users,
  churches,
  translationSessions,
  passwordResetTokens
} from "@shared/schema";
import { db } from "./db";
import { eq, and, gt } from "drizzle-orm";
import bcrypt from "bcrypt";

export interface IStorage {
  createSession(sourceLanguage: SupportedLanguage): Promise<TranslationSession>;
  getSession(id: string): Promise<TranslationSession | undefined>;
  getActiveSession(): Promise<TranslationSession | undefined>;
  updateSession(id: string, updates: Partial<TranslationSession>): Promise<TranslationSession | undefined>;
  endSession(id: string): Promise<void>;
  
  addTranscription(transcription: Omit<Transcription, "id">): Promise<Transcription>;
  getTranscriptionsBySession(sessionId: string): Promise<Transcription[]>;
  
  createUser(data: InsertUser): Promise<User>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserById(id: number): Promise<User | undefined>;
  
  createChurch(data: InsertChurch): Promise<Church>;
  getChurchById(id: number): Promise<Church | undefined>;
  getChurchBySlug(slug: string): Promise<Church | undefined>;
  getChurchByStripeCustomerId(customerId: string): Promise<Church | undefined>;
  updateChurch(id: number, updates: Partial<Church>): Promise<Church | undefined>;
  getAllChurches(): Promise<Church[]>;
  
  createPasswordResetToken(userId: number): Promise<string>;
  getValidPasswordResetToken(token: string): Promise<{ userId: number; token: string } | undefined>;
  markPasswordResetTokenUsed(token: string): Promise<void>;
  updateUserPassword(userId: number, newPassword: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private sessions: Map<string, TranslationSession>;
  private transcriptions: Map<string, Transcription>;

  constructor() {
    this.sessions = new Map();
    this.transcriptions = new Map();
  }

  async createSession(sourceLanguage: SupportedLanguage): Promise<TranslationSession> {
    const session: TranslationSession = {
      id: randomUUID(),
      isActive: true,
      sourceLanguage,
      createdAt: new Date().toISOString(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async getSession(id: string): Promise<TranslationSession | undefined> {
    return this.sessions.get(id);
  }

  async getActiveSession(): Promise<TranslationSession | undefined> {
    return Array.from(this.sessions.values()).find(s => s.isActive);
  }

  async updateSession(id: string, updates: Partial<TranslationSession>): Promise<TranslationSession | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    const updated = { ...session, ...updates };
    this.sessions.set(id, updated);
    return updated;
  }

  async endSession(id: string): Promise<void> {
    const session = this.sessions.get(id);
    if (session) {
      session.isActive = false;
      this.sessions.set(id, session);
    }
  }

  async addTranscription(transcription: Omit<Transcription, "id">): Promise<Transcription> {
    const id = randomUUID();
    const full: Transcription = { ...transcription, id };
    this.transcriptions.set(id, full);
    return full;
  }

  async getTranscriptionsBySession(sessionId: string): Promise<Transcription[]> {
    return Array.from(this.transcriptions.values())
      .filter(t => t.sessionId === sessionId)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  async createUser(data: InsertUser): Promise<User> {
    const hashedPassword = await bcrypt.hash(data.password, 10);
    const [user] = await db.insert(users).values({
      ...data,
      password: hashedPassword,
    }).returning();
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUserById(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async createChurch(data: InsertChurch): Promise<Church> {
    const [church] = await db.insert(churches).values(data).returning();
    return church;
  }

  async getChurchById(id: number): Promise<Church | undefined> {
    const [church] = await db.select().from(churches).where(eq(churches.id, id));
    return church;
  }

  async getChurchBySlug(slug: string): Promise<Church | undefined> {
    const [church] = await db.select().from(churches).where(eq(churches.slug, slug));
    return church;
  }

  async getChurchByStripeCustomerId(customerId: string): Promise<Church | undefined> {
    const [church] = await db.select().from(churches).where(eq(churches.stripeCustomerId, customerId));
    return church;
  }

  async updateChurch(id: number, updates: Partial<Church>): Promise<Church | undefined> {
    const [church] = await db.update(churches)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(churches.id, id))
      .returning();
    return church;
  }

  async getAllChurches(): Promise<Church[]> {
    return await db.select().from(churches);
  }

  async createPasswordResetToken(userId: number): Promise<string> {
    const token = randomUUID();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    
    await db.insert(passwordResetTokens).values({
      userId,
      token,
      expiresAt,
    });
    
    return token;
  }

  async getValidPasswordResetToken(token: string): Promise<{ userId: number; token: string } | undefined> {
    const [result] = await db.select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.token, token),
          eq(passwordResetTokens.used, false),
          gt(passwordResetTokens.expiresAt, new Date())
        )
      );
    
    if (!result) return undefined;
    return { userId: result.userId, token: result.token };
  }

  async markPasswordResetTokenUsed(token: string): Promise<void> {
    await db.update(passwordResetTokens)
      .set({ used: true })
      .where(eq(passwordResetTokens.token, token));
  }

  async updateUserPassword(userId: number, newPassword: string): Promise<void> {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.update(users)
      .set({ password: hashedPassword, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }
}

export const storage = new MemStorage();
