export type ProviderId = "gemini" | "runway" | "elevenlabs";

export type BinaryOutput = { buffer: Buffer; mime: string };

export type PollResult = {
  status: "pending" | "running" | "succeeded" | "failed" | "cancelled";
  progress?: number;
  urls?: string[];
  error?: string;
};

export class ProviderError extends Error {
  constructor(public provider: ProviderId, message: string, public status?: number, public retryable = false) {
    super(message);
  }
}

export class ProviderNotConfiguredError extends Error {
  constructor(public provider: ProviderId) {
    super(`${provider} is not connected. Add its API key on the server (see /setup).`);
  }
}

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  envVar: string;
  docsUrl: string;
  keyUrl: string;
  features: string[];
};

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "gemini",
    name: "Google Gemini (Nano Banana)",
    envVar: "GEMINI_API_KEY",
    docsUrl: "https://ai.google.dev/gemini-api/docs/image-generation",
    keyUrl: "https://aistudio.google.com/apikey",
    features: ["Text → image", "Image editing", "Background remove/replace", "Variations", "Character references", "Script writing"],
  },
  {
    id: "runway",
    name: "Runway",
    envVar: "RUNWAYML_API_SECRET",
    docsUrl: "https://docs.dev.runwayml.com/",
    keyUrl: "https://dev.runwayml.com",
    features: ["Text → video", "Image → video", "Video → video (Aleph)", "Gen-4 image with references", "Scene animation"],
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    envVar: "ELEVENLABS_API_KEY",
    docsUrl: "https://elevenlabs.io/docs/api-reference/text-to-speech/convert",
    keyUrl: "https://elevenlabs.io/app/settings/api-keys",
    features: ["Text → speech", "Male & female voices", "Multilingual", "Multi-speaker dialogue", "Background music"],
  },
];
