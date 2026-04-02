export type SessionType = "text" | "voice" | "video";

export interface BackendSession {
  id: string;
  session_type: SessionType;
  started_at: string | null;
  ended_at: string | null;
  summary: string;
  dominant_emotion: string;
  emotion_summary: Record<string, number>;
  sentiment: number;
  embedded: boolean;
  transcript?: string;
  message_count?: number;
  messages?: Array<{
    role: string;
    content: string;
    created_at?: string | null;
  }>;
}

export interface SessionCardView {
  id: string;
  date: string;
  time: string;
  emotion: string;
  sentiment: number;
  type: SessionType;
  duration: string;
  notes: string;
}

export interface SessionDetailView extends SessionCardView {
  transcript: string;
  messages: Array<{
    role: string;
    content: string;
    created_at?: string | null;
  }>;
  insights: string[];
  emotions: Record<string, number>;
  recommendations: string[];
}

function toDate(dateValue: string | null): Date | null {
  if (!dateValue) return null;
  const value = new Date(dateValue);
  return Number.isNaN(value.getTime()) ? null : value;
}

function formatDateLabel(dateValue: string | null): string {
  const value = toDate(dateValue);
  if (!value) return "Unknown date";
  return value.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTimeLabel(dateValue: string | null): string {
  const value = toDate(dateValue);
  if (!value) return "Unknown time";
  return value.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatEmotion(value?: string): string {
  const raw = (value || "reflective").replace(/_/g, " ").trim();
  if (!raw) return "Reflective";
  return raw
    .split(" ")
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1))
    .join(" ");
}

function normalizeSentiment(value: number | undefined): number {
  const score = typeof value === "number" ? value : 0.5;
  if (score < 0) return 0;
  if (score > 1) return 1;
  return score;
}

function formatDuration(startedAt: string | null, endedAt: string | null): string {
  const started = toDate(startedAt);
  const ended = toDate(endedAt);
  if (!started || !ended) return "0 min";

  const ms = Math.max(0, ended.getTime() - started.getTime());
  const mins = Math.max(1, Math.round(ms / 60000));
  return `${mins} min`;
}

export function mapToSessionCard(item: BackendSession): SessionCardView {
  return {
    id: item.id,
    date: formatDateLabel(item.started_at),
    time: formatTimeLabel(item.started_at),
    emotion: formatEmotion(item.dominant_emotion),
    sentiment: normalizeSentiment(item.sentiment),
    type: item.session_type,
    duration: formatDuration(item.started_at, item.ended_at),
    notes: item.summary || "Session completed. Summary is not available yet.",
  };
}

export function mapToSessionDetail(item: BackendSession): SessionDetailView {
  const card = mapToSessionCard(item);
  const emotionLabel = formatEmotion(item.dominant_emotion);

  const emotionScores = item.emotion_summary && Object.keys(item.emotion_summary).length
    ? item.emotion_summary
    : { [emotionLabel.toLowerCase()]: normalizeSentiment(item.sentiment) };

  const summaryText = item.summary || "You completed this reflection session.";

  return {
    ...card,
    transcript: item.transcript || "Transcript is not available for this session.",
    messages: Array.isArray(item.messages)
      ? item.messages.filter((entry) => entry && entry.content)
      : [],
    insights: [
      `Primary emotional tone: ${emotionLabel}.`,
      `Session length: ${card.duration}.`,
      "You completed this session and captured your reflection.",
    ],
    emotions: emotionScores,
    recommendations: [
      "Continue short daily reflections to build consistency.",
      "Review this summary before your next session.",
      `Notice how ${emotionLabel.toLowerCase()} patterns change over time.`,
    ],
  };
}
