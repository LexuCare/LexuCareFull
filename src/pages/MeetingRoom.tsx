import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Mic, MicOff, Bot, AlertTriangle, PhoneOff, FileText,
  Clock, Volume2, CheckCircle2, Loader2,
} from "lucide-react";

interface ConsultationMeta {
  id: string;
  meeting_link: string | null;
  scheduled_at: string;
  status: string;
  meeting_notes?: string | null;
  summary_sent_at?: string | null;
  doctorName: string;
  doctorEmail: string;
  doctorSpecialty: string;
  patientName: string;
  patientEmail: string;
  consultationType: string;
}

type RecordingState = "idle" | "recording" | "paused" | "processing" | "done";
type TranscriptChunk = { timestamp: string; text: string; role: "patient" | "doctor" | "ai" };

const CHUNK_INTERVAL_MS = 30_000; // Send audio to Whisper every 30 seconds

const MeetingRoom = () => {
  const { consultationId } = useParams<{ consultationId: string }>();
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [meta, setMeta] = useState<ConsultationMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [jitsiLoaded, setJitsiLoaded] = useState(false);
  const [recordingState, setRecordingState] = useState<RecordingState>("idle");
  const [transcriptChunks, setTranscriptChunks] = useState<TranscriptChunk[]>([]);
  const [currentLiveText, setCurrentLiveText] = useState("");
  const [meetingStartTime, setMeetingStartTime] = useState<Date | null>(null);
  const [sendingEmails, setSendingEmails] = useState(false);
  const [emailsSent, setEmailsSent] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string>("Waiting to join...");

  const jitsiContainerRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const chunkTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptRef = useRef<TranscriptChunk[]>([]);
  const jitsiApiRef = useRef<any>(null);

  // Sync transcriptChunks to ref so we can use it in callbacks
  useEffect(() => {
    transcriptRef.current = transcriptChunks;
  }, [transcriptChunks]);

  // ─── Fetch consultation metadata ─────────────────────────────────────────────
  useEffect(() => {
    if (!consultationId || loading) return;
    fetchMeta();
  }, [consultationId, loading]);

  const fetchMeta = async () => {
    if (!consultationId) return;
    setLoadingMeta(true);
    try {
      // Cast through any to bypass stale TS types until migration is applied
      const { data, error } = await (supabase as any)
        .from("consultations")
        .select(`
          id, meeting_link, scheduled_at, status, meeting_notes, summary_sent_at,
          doctors (name, email, specialty),
          profiles:user_id (full_name)
        `)
        .eq("id", consultationId)
        .single();

      if (error || !data) throw new Error("Consultation not found");

      const doctor = data.doctors as any;
      const profile = data.profiles as any;

      setMeta({
        id: data.id,
        meeting_link: data.meeting_link,
        scheduled_at: data.scheduled_at,
        status: data.status,
        meeting_notes: data.meeting_notes,
        summary_sent_at: data.summary_sent_at,
        doctorName: doctor?.name ?? "Doctor",
        doctorEmail: doctor?.email ?? "info@lexucare.com",
        doctorSpecialty: doctor?.specialty ?? "Specialist",
        patientName: profile?.full_name ?? user?.email ?? "Patient",
        patientEmail: user?.email ?? "",
        consultationType: doctor?.specialty ?? "General Consultation",
      });
    } catch (err) {
      console.error("fetchMeta error:", err);
      toast.error("Could not load consultation details");
    } finally {
      setLoadingMeta(false);
    }
  };

  // ─── Load Jitsi IFrame API ───────────────────────────────────────────────────
  useEffect(() => {
    if (!meta?.meeting_link || !jitsiContainerRef.current) return;

    const existingScript = document.getElementById("jitsi-api-script");
    const loadJitsi = () => initJitsiMeeting(meta.meeting_link!);

    if (existingScript) {
      loadJitsi();
    } else {
      const script = document.createElement("script");
      script.id = "jitsi-api-script";
      script.src = "https://meet.jit.si/external_api.js";
      script.async = true;
      script.onload = loadJitsi;
      document.head.appendChild(script);
    }

    return () => {
      if (jitsiApiRef.current) {
        jitsiApiRef.current.dispose();
        jitsiApiRef.current = null;
      }
      if (chunkTimerRef.current) clearInterval(chunkTimerRef.current);
      stopRecording();
    };
  }, [meta?.meeting_link]);

  const initJitsiMeeting = (meetingUrl: string) => {
    if (!jitsiContainerRef.current || !(window as any).JitsiMeetExternalAPI) return;

    const roomName = meetingUrl.replace("https://meet.jit.si/", "");
    const options = {
      roomName,
      parentNode: jitsiContainerRef.current,
      width: "100%",
      height: "100%",
      configOverwrite: {
        startWithAudioMuted: false,
        startWithVideoMuted: false,
        disableDeepLinking: true,
        prejoinPageEnabled: false,
        toolbarButtons: ["microphone", "camera", "hangup", "chat", "tileview", "fullscreen"],
      },
      interfaceConfigOverwrite: {
        TOOLBAR_ALWAYS_VISIBLE: true,
        DISABLE_JOIN_LEAVE_NOTIFICATIONS: false,
        DEFAULT_REMOTE_DISPLAY_NAME: meta?.doctorName || "Doctor",
        APP_NAME: "LexuCare",
        NATIVE_APP_NAME: "LexuCare",
        SHOW_JITSI_WATERMARK: false,
        SHOW_WATERMARK_FOR_GUESTS: false,
        SHOW_BRAND_WATERMARK: false,
        BRAND_WATERMARK_LINK: "",
      },
      userInfo: {
        displayName: meta?.patientName || user?.email || "Patient",
        email: user?.email || "",
      },
    };

    const api = new (window as any).JitsiMeetExternalAPI("meet.jit.si", options);
    jitsiApiRef.current = api;

    api.on("videoConferenceJoined", () => {
      console.log("Jitsi: conference joined");
      setJitsiLoaded(true);
      setMeetingStartTime(new Date());
      startAIRecording();
      setAgentStatus("🤖 AI Agent active — recording your session");
      toast.success("Joined meeting. AI Agent is recording for your summary.");
    });

    api.on("readyToClose", () => {
      console.log("Jitsi: readyToClose");
      handleMeetingEnd();
    });

    api.on("participantLeft", () => {
      console.log("Jitsi: participant left");
    });
  };

  // ─── AI Recording via MediaRecorder + Whisper ────────────────────────────────
  const startAIRecording = async () => {
    try {
      setAgentStatus("🎙️ Requesting microphone access...");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];
        if (audioBlob.size > 1000) {
          await transcribeChunk(audioBlob);
        }
      };

      // Start recording, trigger data collection every CHUNK_INTERVAL_MS
      mediaRecorder.start();
      setRecordingState("recording");
      setAgentStatus("🟢 AI Agent recording — transcribing every 30s");

      // Set up periodic chunk processing
      chunkTimerRef.current = window.setInterval(() => {
        if (mediaRecorder.state === "recording") {
          mediaRecorder.requestData();
          // Brief stop-and-restart to flush and transcribe the chunk
          mediaRecorder.stop();
          setTimeout(() => {
            if (streamRef.current?.active) {
              const newRecorder = new MediaRecorder(streamRef.current, { mimeType });
              newRecorder.ondataavailable = mediaRecorder.ondataavailable;
              newRecorder.onstop = mediaRecorder.onstop;
              newRecorder.start();
              mediaRecorderRef.current = newRecorder;
            }
          }, 500);
        }
      }, CHUNK_INTERVAL_MS);

    } catch (err) {
      console.error("Microphone error:", err);
      setAgentStatus("⚠️ Microphone access denied — AI notes will be limited");
      // Use Web Speech API as fallback
      startSpeechRecognitionFallback();
    }
  };

  // ─── Web Speech API fallback ─────────────────────────────────────────────────
  const startSpeechRecognitionFallback = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setAgentStatus("⚠️ No audio capture available — please use Chrome");
      return;
    }
    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event: any) => {
      let interim = "";
      let final = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) final += t + " ";
        else interim += t;
      }
      setCurrentLiveText(interim);
      if (final.trim()) {
        const chunk: TranscriptChunk = {
          timestamp: new Date().toLocaleTimeString(),
          text: final.trim(),
          role: "patient",
        };
        setTranscriptChunks(prev => [...prev, chunk]);
        setCurrentLiveText("");
      }
    };

    recognition.onerror = (e: any) => {
      console.error("Speech recognition error:", e.error);
      setAgentStatus("⚠️ Speech recognition error — partial transcript");
    };

    recognition.start();
    setRecordingState("recording");
    setAgentStatus("🟢 AI Agent active via Speech Recognition");
  };

  // ─── Transcribe audio chunk via OpenAI Whisper ───────────────────────────────
  const transcribeChunk = async (audioBlob: Blob) => {
    try {
      setAgentStatus("🔄 AI Agent transcribing audio...");
      const openaiKey = import.meta.env.VITE_OPENAI_API_KEY;
      if (!openaiKey) throw new Error("OpenAI key not configured");

      const formData = new FormData();
      formData.append("file", audioBlob, "chunk.webm");
      formData.append("model", "whisper-1");
      formData.append("language", "en");

      const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: formData,
      });

      if (!response.ok) {
        console.error("Whisper error:", await response.text());
        setAgentStatus("🟢 AI Agent recording (transcription error — retrying)");
        return;
      }

      const data = await response.json();
      const text = data.text?.trim();
      if (text && text.length > 3) {
        const chunk: TranscriptChunk = {
          timestamp: new Date().toLocaleTimeString(),
          text,
          role: "patient",
        };
        setTranscriptChunks(prev => [...prev, chunk]);
        setCurrentLiveText("");
        console.log("Whisper transcript:", text.substring(0, 80));
      }
      setAgentStatus("🟢 AI Agent recording — transcribing every 30s");
    } catch (err) {
      console.error("transcribeChunk error:", err);
      setAgentStatus("🟢 AI Agent recording (transcription issue)");
    }
  };

  const stopRecording = () => {
    if (chunkTimerRef.current) {
      clearInterval(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setRecordingState("processing");
  };

  // ─── Handle meeting end → send summary emails ─────────────────────────────────
  const handleMeetingEnd = useCallback(async () => {
    if (sendingEmails || emailsSent) return;
    setRecordingState("processing");
    setAgentStatus("🔄 Processing transcript and generating AI summary...");
    stopRecording();

    // Wait a moment for any final transcription
    await new Promise(r => setTimeout(r, 2000));

    setSendingEmails(true);
    const currentChunks = transcriptRef.current;
    const fullTranscript = currentChunks
      .map(c => `[${c.timestamp}] ${c.role.toUpperCase()}: ${c.text}`)
      .join("\n");

    const durationMin = meetingStartTime
      ? Math.round((Date.now() - meetingStartTime.getTime()) / 60000)
      : undefined;

    try {
      setAgentStatus("📧 Sending AI summary to patient and doctor...");
      const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
      const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/send-appointment-summary`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${SUPABASE_KEY}`,
          },
          body: JSON.stringify({
            consultationId: meta?.id,
            transcript: fullTranscript,
            patientName: meta?.patientName,
            patientEmail: meta?.patientEmail,
            doctorName: meta?.doctorName,
            doctorEmail: meta?.doctorEmail,
            scheduledAt: meta?.scheduled_at,
            consultationType: meta?.consultationType,
            meetingDurationMinutes: durationMin,
          }),
        }
      );

      const result = await response.json();
      if (result.success) {
        setEmailsSent(true);
        setRecordingState("done");
        setAgentStatus("✅ Summary emails sent to patient and doctor!");
        toast.success("Meeting notes sent to your email and your doctor!", { duration: 6000 });
      } else {
        throw new Error(result.error || "Failed to send summary");
      }
    } catch (err: any) {
      console.error("handleMeetingEnd error:", err);
      setAgentStatus("⚠️ Could not send summary — please contact support");
      toast.error("Could not send meeting summary: " + err.message);
    } finally {
      setSendingEmails(false);
    }
  }, [meta, meetingStartTime, sendingEmails, emailsSent]);

  const formatDuration = () => {
    if (!meetingStartTime) return "00:00";
    const diffMs = Date.now() - meetingStartTime.getTime();
    const mins = Math.floor(diffMs / 60000);
    const secs = Math.floor((diffMs % 60000) / 1000);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const [duration, setDuration] = useState("00:00");
  useEffect(() => {
    if (!meetingStartTime) return;
    const interval = setInterval(() => setDuration(formatDuration()), 1000);
    return () => clearInterval(interval);
  }, [meetingStartTime]);

  // ─── Guards ──────────────────────────────────────────────────────────────────
  if (loading || loadingMeta) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-blue-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-300 text-lg">Loading your meeting room...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    navigate("/auth");
    return null;
  }

  if (!meta) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-4" />
          <p className="text-gray-300 text-lg">Consultation not found</p>
          <Button onClick={() => navigate("/dashboard")} className="mt-4">Back to Dashboard</Button>
        </div>
      </div>
    );
  }

  if (!meta.meeting_link) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertTriangle className="w-10 h-10 text-yellow-400 mx-auto mb-4" />
          <p className="text-white text-xl font-semibold mb-2">Meeting Link Not Ready</p>
          <p className="text-gray-400 mb-4">The meeting link will be available after your booking payment is confirmed.</p>
          <Button onClick={() => navigate("/dashboard")} className="bg-blue-600 hover:bg-blue-700">
            Back to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const fullTranscriptText = transcriptChunks
    .map(c => `[${c.timestamp}] ${c.role.toUpperCase()}: ${c.text}`)
    .join("\n");

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Top Bar */}
      <header className="bg-gray-900 border-b border-gray-800 px-4 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center">
            <span className="text-white font-bold text-xs">L</span>
          </div>
          <div>
            <p className="text-white font-semibold text-sm">LexuCare Consultation</p>
            <p className="text-gray-400 text-xs">with {meta.doctorName} · {meta.consultationType}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {meetingStartTime && (
            <div className="flex items-center gap-1.5 bg-gray-800 rounded-full px-3 py-1">
              <Clock className="w-3.5 h-3.5 text-green-400" />
              <span className="text-green-400 text-sm font-mono">{duration}</span>
            </div>
          )}
          <Badge
            className={`text-xs ${
              recordingState === "recording" ? "bg-red-500/20 text-red-400 border-red-500/30 animate-pulse" :
              recordingState === "processing" ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" :
              recordingState === "done" ? "bg-green-500/20 text-green-400 border-green-500/30" :
              "bg-gray-700 text-gray-400 border-gray-600"
            }`}
          >
            {recordingState === "recording" && <><Mic className="w-3 h-3 mr-1 inline" />Recording</>}
            {recordingState === "processing" && <><Loader2 className="w-3 h-3 mr-1 inline animate-spin" />Processing</>}
            {recordingState === "done" && <><CheckCircle2 className="w-3 h-3 mr-1 inline" />Done</>}
            {recordingState === "idle" && <><MicOff className="w-3 h-3 mr-1 inline" />Waiting</>}
          </Badge>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Jitsi Meeting Frame */}
        <div className="flex-1 relative bg-black">
          <div ref={jitsiContainerRef} className="absolute inset-0" />
          {!jitsiLoaded && (
            <div className="absolute inset-0 bg-gray-950 flex items-center justify-center">
              <div className="text-center">
                <Loader2 className="w-10 h-10 text-blue-400 animate-spin mx-auto mb-4" />
                <p className="text-gray-300">Connecting to meeting room...</p>
                <p className="text-gray-500 text-sm mt-1">{meta.meeting_link}</p>
              </div>
            </div>
          )}
        </div>

        {/* AI Agent Sidebar */}
        <aside className="w-80 bg-gray-900 border-l border-gray-800 flex flex-col overflow-hidden">
          {/* Agent Header */}
          <div className="p-4 border-b border-gray-800">
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                recordingState === "recording" ? "bg-blue-600 animate-pulse" :
                recordingState === "done" ? "bg-green-600" : "bg-gray-700"
              }`}>
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-white font-semibold text-sm">AI Recording Agent</p>
                <p className="text-xs text-gray-400">Powered by OpenAI Whisper</p>
              </div>
            </div>

            <div className={`rounded-lg px-3 py-2 text-xs ${
              recordingState === "recording" ? "bg-blue-500/10 border border-blue-500/30 text-blue-300" :
              recordingState === "done" ? "bg-green-500/10 border border-green-500/30 text-green-300" :
              "bg-gray-800 border border-gray-700 text-gray-400"
            }`}>
              {agentStatus}
            </div>
          </div>

          {/* Live Transcript */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-gray-400" />
              <p className="text-gray-400 text-xs font-medium uppercase tracking-wide">Live Transcript</p>
            </div>

            {transcriptChunks.length === 0 && !currentLiveText && (
              <div className="text-center py-8">
                <Volume2 className="w-8 h-8 text-gray-700 mx-auto mb-2" />
                <p className="text-gray-600 text-xs">Transcript will appear here as you speak</p>
              </div>
            )}

            {transcriptChunks.map((chunk, i) => (
              <div key={i} className="bg-gray-800/60 rounded-lg px-3 py-2 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-blue-400 font-medium capitalize">{chunk.role}</span>
                  <span className="text-gray-600">{chunk.timestamp}</span>
                </div>
                <p className="text-gray-300 leading-relaxed">{chunk.text}</p>
              </div>
            ))}

            {currentLiveText && (
              <div className="bg-gray-800/40 border border-gray-700/50 rounded-lg px-3 py-2 text-xs italic">
                <p className="text-gray-500">{currentLiveText}</p>
              </div>
            )}
          </div>

          {/* Bottom Actions */}
          <div className="p-4 border-t border-gray-800 space-y-2">
            {!emailsSent ? (
              <Button
                onClick={handleMeetingEnd}
                disabled={sendingEmails}
                className="w-full bg-red-600 hover:bg-red-700 text-white gap-2"
                size="sm"
              >
                {sendingEmails ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Generating Summary...</>
                ) : (
                  <><PhoneOff className="w-4 h-4" />End Meeting & Send Summary</>
                )}
              </Button>
            ) : (
              <Button
                onClick={() => navigate("/dashboard")}
                className="w-full bg-green-600 hover:bg-green-700 text-white gap-2"
                size="sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                Summary Sent — Back to Dashboard
              </Button>
            )}
            <p className="text-center text-gray-600 text-xs">
              {emailsSent
                ? "Check your email for the AI-generated meeting summary"
                : "Ending the meeting will send AI notes to both patient and doctor"}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default MeetingRoom;
