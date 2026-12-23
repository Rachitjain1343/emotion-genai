// Browser fallback. Expo resolves alerts.native.ts on Android.
import type { Schedule, Mark } from "./routine";
export async function permission() {
  return false;
}
export async function schedule(_s?: Schedule, _marks?: Mark[]) {}
