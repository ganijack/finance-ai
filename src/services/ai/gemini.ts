import { GoogleGenAI } from "@google/genai";

// Initialize the Google GenAI client
// Make sure to never expose this client to the browser directly
// It should only be used in server actions or API routes
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

/**
 * Lazily retrieves a GoogleGenAI client bound to the current GEMINI_API_KEY.
 * Allows CLI scripts that load .env at runtime to reuse the same AI services.
 */
export function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

export const MODEL_NAME = "gemini-3.1-flash-lite";
