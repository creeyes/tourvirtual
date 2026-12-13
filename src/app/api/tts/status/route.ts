import { connection } from "next/server";
import { getTtsStatus } from "@/lib/tts";

/** GET /api/tts/status — indica si hay proveedor TTS configurado en .env.local. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json(getTtsStatus());
}
