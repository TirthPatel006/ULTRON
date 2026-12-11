export type GeminiVoiceInfo = {
  id: string;
  characteristic: string;
  tone: string;
};

export const DEFAULT_GEMINI_VOICE = 'Charon';

export const GEMINI_NATIVE_VOICES: readonly GeminiVoiceInfo[] = [
  { id: 'Achernar', characteristic: 'Soft', tone: 'Gentle and measured' },
  { id: 'Achird', characteristic: 'Friendly', tone: 'Approachable and warm' },
  { id: 'Algenib', characteristic: 'Gravelly', tone: 'Deep, textured, and authoritative' },
  { id: 'Algieba', characteristic: 'Smooth', tone: 'Polished and composed' },
  { id: 'Alnilam', characteristic: 'Firm', tone: 'Direct and steady' },
  { id: 'Aoede', characteristic: 'Breezy', tone: 'Light and conversational' },
  { id: 'Autonoe', characteristic: 'Bright', tone: 'Alert and expressive' },
  { id: 'Callirrhoe', characteristic: 'Easy-going', tone: 'Relaxed and natural' },
  { id: 'Charon', characteristic: 'Informative', tone: 'Calm, clear, and analytical' },
  { id: 'Despina', characteristic: 'Smooth', tone: 'Fluid and poised' },
  { id: 'Enceladus', characteristic: 'Breathy', tone: 'Quiet and intimate' },
  { id: 'Erinome', characteristic: 'Clear', tone: 'Crisp and articulate' },
  { id: 'Fenrir', characteristic: 'Excitable', tone: 'Energetic and bold' },
  { id: 'Gacrux', characteristic: 'Mature', tone: 'Seasoned and grounded' },
  { id: 'Iapetus', characteristic: 'Clear', tone: 'Focused and precise' },
  { id: 'Kore', characteristic: 'Firm', tone: 'Confident and decisive' },
  { id: 'Laomedeia', characteristic: 'Upbeat', tone: 'Lively and positive' },
  { id: 'Leda', characteristic: 'Youthful', tone: 'Fresh and agile' },
  { id: 'Orus', characteristic: 'Firm', tone: 'Resolute and commanding' },
  { id: 'Puck', characteristic: 'Upbeat', tone: 'Quick and spirited' },
  { id: 'Pulcherrima', characteristic: 'Forward', tone: 'Assertive and bright' },
  { id: 'Rasalgethi', characteristic: 'Informative', tone: 'Structured and articulate' },
  { id: 'Sadachbia', characteristic: 'Lively', tone: 'Dynamic and engaging' },
  { id: 'Sadaltager', characteristic: 'Knowledgeable', tone: 'Thoughtful and assured' },
  { id: 'Schedar', characteristic: 'Even', tone: 'Balanced and neutral' },
  { id: 'Sulafat', characteristic: 'Warm', tone: 'Welcoming and steady' },
  { id: 'Umbriel', characteristic: 'Easy-going', tone: 'Unruffled and calm' },
  { id: 'Vindemiatrix', characteristic: 'Gentle', tone: 'Soft-spoken and patient' },
  { id: 'Zephyr', characteristic: 'Bright', tone: 'Crisp and energetic' },
  { id: 'Zubenelgenubi', characteristic: 'Casual', tone: 'Natural and unhurried' }
] as const;

export function isKnownGeminiVoice(name: string): boolean {
  return GEMINI_NATIVE_VOICES.some(voice => voice.id.toLowerCase() === name.trim().toLowerCase());
}

export function findGeminiVoice(name: string): GeminiVoiceInfo | undefined {
  return GEMINI_NATIVE_VOICES.find(voice => voice.id.toLowerCase() === name.trim().toLowerCase());
}
