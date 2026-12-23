export const moods = [
  "Happy",
  "Sad",
  "Motivated",
  "Tired",
  "Calm",
  "Stressed",
] as const;

// The hosted web build and API use the same origin. Keep standalone Expo
// and the local static development server compatible with backend/local.py.
const browser = typeof window !== "undefined" && !!window.document;
const standalone =
  browser &&
  ["localhost", "127.0.0.1"].includes(window.location.hostname) &&
  ["8081", "8082"].includes(window.location.port);
export const base =
  process.env.EXPO_PUBLIC_API_URL ||
  (browser
    ? standalone
      ? "http://127.0.0.1:8000"
      : ""
    : "http://10.0.2.2:8000");
export async function preview(mood: (typeof moods)[number]): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const result = await fetch(base + "/v1/check-ins/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mood }),
      signal: controller.signal,
    });
    if (!result.ok) throw new Error("Preview unavailable");
    const data = await result.json();
    if (typeof data.question !== "string") throw new Error("Invalid response");
    return data.question;
  } finally {
    clearTimeout(timeout);
  }
}
