import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import OpenAI, { toFile } from "openai";
import { randomUUID } from "crypto";
import { storage } from "./storage";
import { ensureCompatibleFormat } from "./replit_integrations/audio/client";
import { 
  type SupportedLanguage, 
  type SourceLanguage,
  type TargetLanguage,
  SourceLanguages,
  TargetLanguages,
  languageLabels,
  whisperLanguageCodes 
} from "@shared/schema";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

interface ClientInfo {
  ws: WebSocket;
  type: "admin" | "viewer";
  targetLanguage?: TargetLanguage;
  sourceLanguage?: SourceLanguage;
}

interface AudioChunk {
  audio: string;
  format: string;
  receivedAt: number;
}

const clients = new Map<WebSocket, ClientInfo>();
const audioQueues = new Map<WebSocket, AudioChunk[]>();
const processingFlags = new Map<WebSocket, boolean>();
let activeSessionId: string | null = null;
let isSessionActive = false;
let currentSourceLanguage: SourceLanguage = "en";

function broadcastViewerCount() {
  const viewerCount = Array.from(clients.values()).filter(c => c.type === "viewer").length;
  clients.forEach((client) => {
    if (client.type === "admin" && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify({ type: "viewer_count", count: viewerCount }));
    }
  });
}

function broadcastSessionStatus() {
  clients.forEach((client) => {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify({ 
        type: "session_status", 
        active: isSessionActive,
        sourceLanguage: currentSourceLanguage
      }));
    }
  });
}

function broadcastSubtitle(
  id: string,
  originalText: string,
  translations: Record<string, string>,
  timestamp: string
) {
  clients.forEach((client) => {
    if (client.type === "viewer" && client.targetLanguage && client.ws.readyState === WebSocket.OPEN) {
      const translatedText = translations[client.targetLanguage] || originalText;
      client.ws.send(JSON.stringify({
        type: "subtitle",
        id,
        originalText,
        translatedText,
        targetLanguage: client.targetLanguage,
        timestamp
      }));
    }
  });
}

async function transcribeAudio(audioBase64: string, format: string = "wav", sourceLanguage: SourceLanguage = "en"): Promise<string> {
  try {
    const audioBuffer = Buffer.from(audioBase64, "base64");
    
    console.log(`Received audio chunk: ${audioBuffer.length} bytes, format: ${format}`);
    
    if (audioBuffer.length < 1000) {
      console.log("Audio chunk too small, skipping");
      return "";
    }
    
    const whisperCode = whisperLanguageCodes[sourceLanguage] || "en";
    
    const ext = format === "webm" ? "webm" : format === "mp3" ? "mp3" : "wav";
    let fileBuffer = audioBuffer;
    let fileName = `audio.${ext}`;
    
    if (format === "webm") {
      console.log(`Sending WebM directly to OpenAI (${audioBuffer.length} bytes, language: ${whisperCode})...`);
    } else if (format !== "wav" && format !== "mp3") {
      const compatible = await ensureCompatibleFormat(audioBuffer);
      fileBuffer = compatible.buffer;
      fileName = `audio.${compatible.format}`;
      console.log(`Converted to ${compatible.format}: ${fileBuffer.length} bytes`);
    }
    
    const file = await toFile(fileBuffer, fileName);
    
    console.log(`Transcribing ${fileName} (${fileBuffer.length} bytes, language: ${whisperCode})...`);
    const response = await openai.audio.transcriptions.create({
      file,
      model: "gpt-4o-mini-transcribe",
      language: whisperCode,
    });
    
    const text = typeof response === 'string' ? response : (response as any).text || '';
    console.log(`Transcription result: "${text}"`);
    return text.trim();
  } catch (error: any) {
    console.error("Transcription error:", error.message || error);
    if (error.status) console.error("Status:", error.status);
    if (error.error) console.error("Error body:", JSON.stringify(error.error));
    throw error;
  }
}

async function translateText(
  text: string, 
  sourceLanguage: SourceLanguage, 
  targetLanguage: TargetLanguage
): Promise<string> {
  if (sourceLanguage === targetLanguage) {
    return text;
  }
  
  const sourceName = languageLabels[sourceLanguage];
  const targetName = languageLabels[targetLanguage];
  
  try {
    console.log(`Translating from ${sourceName} to ${targetName}: "${text.substring(0, 50)}..."`);
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a professional translator specializing in religious/church content. Translate the given ${sourceName} text to ${targetName}.

Be accurate and respectful of religious terminology. Maintain the same tone and meaning.
Return ONLY the translated text, nothing else.`
        },
        {
          role: "user",
          content: text
        }
      ],
      max_completion_tokens: 1024,
    });

    const translation = response.choices[0]?.message?.content?.trim() || text;
    console.log(`Translation to ${targetName}: "${translation.substring(0, 50)}..."`);
    return translation;
  } catch (error) {
    console.error(`Translation error (${sourceName} -> ${targetName}):`, error);
    return text;
  }
}

async function translateToAllTargetLanguages(
  text: string, 
  sourceLanguage: SourceLanguage
): Promise<Record<string, string>> {
  const translations: Record<string, string> = {
    [sourceLanguage]: text
  };
  
  const activeTargetLanguages = new Set<TargetLanguage>();
  clients.forEach((client) => {
    if (client.type === "viewer" && client.targetLanguage) {
      activeTargetLanguages.add(client.targetLanguage);
    }
  });
  
  const translationPromises: Promise<void>[] = [];
  
  Array.from(activeTargetLanguages).forEach(targetLang => {
    if (targetLang !== sourceLanguage) {
      translationPromises.push(
        translateText(text, sourceLanguage, targetLang).then(translated => {
          translations[targetLang] = translated;
        })
      );
    }
  });
  
  await Promise.all(translationPromises);
  
  return translations;
}

async function processAudioQueue(adminWs: WebSocket) {
  if (processingFlags.get(adminWs)) {
    return;
  }
  
  const queue = audioQueues.get(adminWs);
  if (!queue || queue.length === 0) {
    return;
  }
  
  processingFlags.set(adminWs, true);
  const admin = clients.get(adminWs);
  const sourceLanguage = admin?.sourceLanguage || currentSourceLanguage;
  
  try {
    while (queue.length > 0) {
      const chunk = queue.shift()!;
      
      const age = Date.now() - chunk.receivedAt;
      if (age > 15000) {
        console.log(`Skipping old chunk (${age}ms old), queue size: ${queue.length}`);
        continue;
      }
      
      try {
        const transcribedText = await transcribeAudio(chunk.audio, chunk.format, sourceLanguage);
        
        if (!transcribedText || transcribedText.length < 2) {
          console.log("Transcription too short or empty, skipping");
          continue;
        }

        if (admin && admin.ws.readyState === WebSocket.OPEN) {
          admin.ws.send(JSON.stringify({
            type: "transcription_result",
            id: randomUUID(),
            text: transcribedText
          }));
        }

        const translations = await translateToAllTargetLanguages(transcribedText, sourceLanguage);

        const transcriptionId = randomUUID();
        const timestamp = new Date().toISOString();

        if (activeSessionId) {
          await storage.addTranscription({
            sessionId: activeSessionId,
            originalText: transcribedText,
            sourceLanguage: sourceLanguage,
            timestamp,
            translations
          });
        }

        broadcastSubtitle(transcriptionId, transcribedText, translations, timestamp);
      } catch (error: any) {
        console.error("Error processing audio chunk:", error.message || error);
        if (admin && admin.ws.readyState === WebSocket.OPEN) {
          admin.ws.send(JSON.stringify({
            type: "error",
            message: `Error: ${error.message || "Error procesando audio"}`
          }));
        }
      }
    }
  } finally {
    processingFlags.set(adminWs, false);
  }
}

export function setupWebSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    console.log("New WebSocket connection");

    ws.on("message", async (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());

        switch (message.type) {
          case "admin_join": {
            const sourceLanguage: SourceLanguage = 
              SourceLanguages.includes(message.sourceLanguage) 
                ? message.sourceLanguage 
                : "en";
            
            currentSourceLanguage = sourceLanguage;
            clients.set(ws, { ws, type: "admin", sourceLanguage });
            audioQueues.set(ws, []);
            processingFlags.set(ws, false);
            broadcastViewerCount();
            
            if (!activeSessionId) {
              const session = await storage.createSession(sourceLanguage);
              activeSessionId = session.id;
            }
            
            ws.send(JSON.stringify({ 
              type: "session_status", 
              active: isSessionActive,
              sourceLanguage: currentSourceLanguage
            }));
            break;
          }

          case "viewer_join": {
            const targetLanguage: TargetLanguage = 
              TargetLanguages.includes(message.targetLanguage) 
                ? message.targetLanguage 
                : "es";
            
            clients.set(ws, { 
              ws, 
              type: "viewer", 
              targetLanguage
            });
            broadcastViewerCount();
            ws.send(JSON.stringify({ 
              type: "session_status", 
              active: isSessionActive,
              sourceLanguage: currentSourceLanguage
            }));
            break;
          }

          case "change_language": {
            const client = clients.get(ws);
            if (client && client.type === "viewer") {
              const newTargetLanguage: TargetLanguage = 
                TargetLanguages.includes(message.targetLanguage) 
                  ? message.targetLanguage 
                  : client.targetLanguage || "es";
              
              client.targetLanguage = newTargetLanguage;
              clients.set(ws, client);
              
              ws.send(JSON.stringify({
                type: "language_changed",
                targetLanguage: newTargetLanguage
              }));
            }
            break;
          }

          case "change_source_language": {
            const client = clients.get(ws);
            if (client && client.type === "admin") {
              const newSourceLanguage: SourceLanguage = 
                SourceLanguages.includes(message.sourceLanguage) 
                  ? message.sourceLanguage 
                  : "en";
              
              client.sourceLanguage = newSourceLanguage;
              currentSourceLanguage = newSourceLanguage;
              clients.set(ws, client);
              
              broadcastSessionStatus();
            }
            break;
          }

          case "audio_chunk": {
            if (!isSessionActive) {
              isSessionActive = true;
              broadcastSessionStatus();
            }

            const queue = audioQueues.get(ws);
            if (queue) {
              if (queue.length >= 3) {
                console.log(`Queue full (${queue.length} items), dropping oldest chunk`);
                queue.shift();
              }
              
              queue.push({
                audio: message.audio,
                format: message.format || "webm",
                receivedAt: Date.now()
              });
              
              processAudioQueue(ws);
            }
            break;
          }

          case "end_session": {
            isSessionActive = false;
            broadcastSessionStatus();
            
            const queue = audioQueues.get(ws);
            if (queue) {
              queue.length = 0;
            }
            
            if (activeSessionId) {
              await storage.endSession(activeSessionId);
              activeSessionId = null;
            }
            break;
          }
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
      }
    });

    ws.on("close", () => {
      const client = clients.get(ws);
      clients.delete(ws);
      audioQueues.delete(ws);
      processingFlags.delete(ws);
      
      if (client?.type === "admin") {
        isSessionActive = false;
        broadcastSessionStatus();
      }
      
      broadcastViewerCount();
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
      clients.delete(ws);
      audioQueues.delete(ws);
      processingFlags.delete(ws);
    });
  });

  return wss;
}
