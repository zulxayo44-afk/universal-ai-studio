/**
 * Model catalog shared by UI and server validation.
 * Values follow the official provider docs (Runway API v2024-11-06, Gemini image generation,
 * ElevenLabs TTS). Update here when providers change their model lists.
 */

export const IMAGE_ASPECTS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4", "21:9"] as const;
export type ImageAspect = (typeof IMAGE_ASPECTS)[number];

/** Runway gen4_image needs pixel ratios — map our aspect choices to supported values. */
export const RUNWAY_IMAGE_RATIO: Partial<Record<ImageAspect, string>> = {
  "1:1": "1024:1024",
  "16:9": "1920:1080",
  "9:16": "1080:1920",
  "4:3": "1440:1080",
  "3:4": "1080:1440",
};

export const IMAGE_SIZES = ["1K", "2K", "4K"] as const;

export type VideoOperation = "text_to_video" | "image_to_video" | "video_to_video";

export type VideoModel = {
  id: string;
  label: string;
  ops: VideoOperation[];
  ratios: Partial<Record<VideoOperation, string[]>>;
  durations: number[];
  note?: string;
};

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const VIDEO_MODELS: VideoModel[] = [
  {
    id: "gen4.5",
    label: "Runway Gen-4.5",
    ops: ["text_to_video", "image_to_video"],
    ratios: {
      text_to_video: ["1280:720", "720:1280"],
      image_to_video: ["1280:720", "720:1280", "1104:832", "960:960", "832:1104", "1584:672"],
    },
    durations: range(2, 10),
    note: "Flagship model. Text or image input.",
  },
  {
    id: "gen4_turbo",
    label: "Runway Gen-4 Turbo",
    ops: ["image_to_video"],
    ratios: { image_to_video: ["1280:720", "720:1280", "1104:832", "832:1104", "960:960", "1584:672"] },
    durations: range(2, 10),
    note: "Fast and cheap. Requires a start image.",
  },
  {
    id: "veo3.1_fast",
    label: "Google Veo 3.1 Fast (via Runway)",
    ops: ["text_to_video", "image_to_video"],
    ratios: {
      text_to_video: ["1280:720", "720:1280", "1920:1080", "1080:1920"],
      image_to_video: ["1280:720", "720:1280", "1920:1080", "1080:1920"],
    },
    durations: [4, 6, 8],
  },
  {
    id: "aleph2",
    label: "Runway Aleph 2 (video editing)",
    ops: ["video_to_video"],
    ratios: { video_to_video: [] },
    durations: [],
    note: "Edits an input video (≤30s) with a text instruction.",
  },
];

export const CAMERA_MOVES = [
  { id: "none", label: "No preference", prompt: "" },
  { id: "static", label: "Static shot", prompt: "Static locked-off camera." },
  { id: "dolly_in", label: "Dolly in", prompt: "Camera slowly dollies in toward the subject." },
  { id: "dolly_out", label: "Dolly out", prompt: "Camera slowly dollies out, revealing the scene." },
  { id: "pan_left", label: "Pan left", prompt: "Camera pans smoothly to the left." },
  { id: "pan_right", label: "Pan right", prompt: "Camera pans smoothly to the right." },
  { id: "tilt_up", label: "Tilt up", prompt: "Camera tilts up." },
  { id: "orbit", label: "Orbit", prompt: "Camera orbits around the subject." },
  { id: "handheld", label: "Handheld", prompt: "Handheld camera with subtle natural shake." },
  { id: "drone", label: "Drone / aerial", prompt: "Aerial drone shot gliding forward." },
  { id: "crane_up", label: "Crane up", prompt: "Camera cranes up and over the scene." },
] as const;

export const TTS_LANGUAGES = [
  "English", "Russian", "Uzbek (via multilingual)", "Spanish", "French", "German", "Italian", "Portuguese",
  "Turkish", "Arabic", "Hindi", "Chinese", "Japanese", "Korean", "Polish", "Dutch", "Ukrainian",
] as const;

export const IMAGE_OPERATIONS = [
  { id: "text_to_image", label: "Generate", desc: "Create images from a prompt" },
  { id: "image_edit", label: "Edit", desc: "Change an image with instructions" },
  { id: "remove_background", label: "Remove BG", desc: "Cut the subject out cleanly" },
  { id: "replace_background", label: "Replace BG", desc: "Put the subject in a new scene" },
] as const;
export type ImageOperation = (typeof IMAGE_OPERATIONS)[number]["id"];
