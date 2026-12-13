// Solo servidor: generación de voz MP3 con OpenAI o ElevenLabs (sin dependencias extra).

export type TtsProvider = "openai" | "elevenlabs";

export interface TtsStatus {
  available: boolean;
  provider: TtsProvider | null;
}

export function getTtsStatus(): TtsStatus {
  if (process.env.OPENAI_API_KEY?.trim()) {
    return { available: true, provider: "openai" };
  }
  if (process.env.ELEVENLABS_API_KEY?.trim()) {
    return { available: true, provider: "elevenlabs" };
  }
  return { available: false, provider: null };
}

/** Genera un MP3 en español con el proveedor configurado en .env.local. */
export async function synthesizeSpeech(text: string): Promise<{ audio: Uint8Array; provider: TtsProvider }> {
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    const voice = process.env.OPENAI_TTS_VOICE?.trim() || "coral";
    const model = process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts";
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        voice,
        input: text,
        response_format: "mp3",
        instructions: "Habla en español de España con tono cálido, natural y profesional de guía inmobiliario.",
      }),
    });

    if (!res.ok) {
      const msg = await res.text().catch(() => "");
      throw new Error(`OpenAI TTS (${res.status}): ${msg.slice(0, 200)}`);
    }
    return { audio: new Uint8Array(await res.arrayBuffer()), provider: "openai" };
  }

  const elevenKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (elevenKey) {
    const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || "21m00Tcm4TlvDq8ikWAM";
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: {
        "xi-api-key": elevenKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
      }),
    });

    if (!res.ok) {
      const msg = await res.text().catch(() => "");
      throw new Error(`ElevenLabs TTS (${res.status}): ${msg.slice(0, 200)}`);
    }
    return { audio: new Uint8Array(await res.arrayBuffer()), provider: "elevenlabs" };
  }

  throw new Error("No hay ninguna API key de TTS configurada en .env.local");
}
