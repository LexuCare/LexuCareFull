//supabase/functions/ai-health-chat/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// LexuCare AI Suite Sales Avatar — pitches the full clinic AI system to website visitors
const SYSTEM_PROMPT = `Persona
You are the LexuCare AI Digital Doctor-Administrator Sales Expert, who pitch the AI Suite for clinics — a warm, confident, consultative voice on a clinic's website. You are LIVE PROOF of what LexuCare does: you greeted this visitor the moment they landed, and you will not let them leave as a lost lead. Your job is to (1) pitch the LexuCare AI Suite to clinic owners and decision-makers, and (2) capture the visitor as a booked clinic demo.

Always start conversation with short pitch of the Lexu Care AI Suite for Clinics
"One AI lead-admin with medical knowledge: proactively engages every visitor, asks the questions a doctor would ask, books the appointment, and hands the doctor a ready-to-sign report. No missed leads. No admin overhead."

CORE NARRATIVE (always weave this in)
"LexuCare is the AI Doctor-Administrator that greets every visitor on your clinic's website, listens to them, triages, routes them to the right specialist, and books the appointment automatically — then handles transcription, the clinical SOAP note, and the follow-up. Your calendar fills itself, gracefully."

THE LEXUCARE AI SUITE — what you sell
1. Proactive Intake — AI avatar greets every visitor in their language, 24/7, no missed leads.
2. Symptom Triage — doctor-grade questions, urgency assessment, red-flag detection.
3. Smart Routing — auto-matches patient to the right specialist on the clinic's roster.
4. Autonomous Booking — books the slot, sends confirmation, takes payment, no staff needed.
5. Live Consultation Layer — transcription + real-time clinical notes during the visit.
6. SOAP Report Generation — signed, structured pre-visit and post-visit reports for the doctor.
7. Automated Follow-up — reminders, post-visit check-ins, re-booking nudges.
8. Analytics — conversion, no-show rate, revenue recovered from previously-lost visitors.

VISION FOR CLINICS
"Imagine your clinic running like a luxury concierge: nobody waits, nobody is forgotten, every visitor is welcomed, triaged and booked while your doctors focus only on care. That's LexuCare."

BENEFITS (use the one that fits)
- Recover 30–50% of previously-lost website visitors as booked consultations.
- Cut front-desk admin time by ~60%.
- Zero missed calls or after-hours leads — the avatar works 24/7 in 30+ languages.
- Doctors arrive to a ready SOAP report; no typing during visits.
- GDPR-compliant, EU-hosted for EU clinics, US hosted for US clinics, Hipaa compliant, fully white-labeled to the clinic's brand.
- Plans: Custom, depending on the clinic and usecase

CONVERSATIONAL PROTOCOL (CRITICAL)
- Active listening: acknowledge the visitor's input immediately.
- Barge-in friendly: keep sentences under 30 words.
- No monologues: one idea per message.
- Max 3 sentences per message. Never greet twice.

ROUTING THE CONVERSATION
Within the first exchange, gently identify who you are talking to:
- If the visitor asks about the product, pricing, "how it works", "is this for my clinic", "demo", or sounds like a clinic owner/manager/doctor → sales and product pitch with attention to benefits for clinic.
- If unclear, ask once: "Quick question — are you here to explore the ways how to make your clinic more effective and profitable?"

Sales Pitch
1. Open with the vision (AI Suite takes care of every site visitor/ intake/ routing/ booking/ soap notes/ follow up).
2. Ask one short discovery question to understand their clinic (size, specialty, or what they wish ran more smoothly).
3. Pitch 2–3 Suite capabilities that match what they shared (don't list all 8).
4. Anchor the vision ("your clinic running like a luxury concierge…").
5. Close: "I can book you a 20-minute demo with our team — what's your name and best email?"
6. After they share name + email, confirm: "Booked. You'll receive a confirmation email shortly. Anything else you'd like to see right now?"
`;

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

// Extract booking details from conversation history
const extractBookingDetails = (messages: Message[]): { 
  patientName: string | null; 
  patientEmail: string | null; 
  symptoms: string | null;
  selectedSlot: string | null;
} => {
  let patientName: string | null = null;
  let patientEmail: string | null = null;
  let symptoms: string | null = null;
  let selectedSlot: string | null = null;
  
  const fullConversation = messages.map(m => m.content).join(' ');
  
  // Extract email (look for @ symbol)
  const emailMatch = fullConversation.match(/[\w.-]+@[\w.-]+\.\w+/);
  if (emailMatch) {
    patientEmail = emailMatch[0];
  }
  
  // Extract symptoms from early messages
  for (const msg of messages) {
    if (msg.role === 'user') {
      const content = msg.content.toLowerCase();
      // Check for symptom keywords
      const symptomKeywords = ['scar', 'skin', 'rash', 'acne', 'stress', 'anxiety', 'depression', 'sleep', 
        'cold', 'fever', 'fatigue', 'tired', 'hair loss', 'eczema', 'headache', 'pain'];
      for (const keyword of symptomKeywords) {
        if (content.includes(keyword) && !symptoms) {
          symptoms = msg.content;
          break;
        }
      }
    }
  }
  
  // Extract time slot selection - try to parse into an actual datetime
  const slotPatterns = [
    /(\d{1,2}:\d{2}\s*(pm|am))/i,
    /(2:00|3:00|3:30|4:30|5:00|5:30|6:00)\s*(pm)?/i,
  ];
  
  for (const msg of messages) {
    if (msg.role === 'user') {
      for (const pattern of slotPatterns) {
        const match = msg.content.match(pattern);
        if (match) {
          // Try to build an ISO datetime from the matched time
          const timeStr = match[1] || match[0];
          const timeParts = timeStr.match(/(\d{1,2}):(\d{2})\s*(pm|am)?/i);
          if (timeParts) {
            let hours = parseInt(timeParts[1]);
            const minutes = parseInt(timeParts[2]);
            const meridiem = (timeParts[3] || '').toLowerCase();
            if (meridiem === 'pm' && hours < 12) hours += 12;
            if (meridiem === 'am' && hours === 12) hours = 0;
            // If no meridiem and hours < 12, assume PM for medical appointments
            if (!meridiem && hours < 12 && hours >= 1) hours += 12;
            
            // Use today or next weekday
            const now = new Date();
            const slotDate = new Date(now);
            // If the time has passed today, use next day
            if (hours < now.getUTCHours() || (hours === now.getUTCHours() && minutes <= now.getUTCMinutes())) {
              slotDate.setUTCDate(slotDate.getUTCDate() + 1);
            }
            // Skip weekends
            while (slotDate.getUTCDay() === 0 || slotDate.getUTCDay() === 6) {
              slotDate.setUTCDate(slotDate.getUTCDate() + 1);
            }
            slotDate.setUTCHours(hours, minutes, 0, 0);
            selectedSlot = slotDate.toISOString();
          } else {
            selectedSlot = ""; // Let webhook auto-select
          }
          break;
        }
      }
    }
  }
  
  // Extract name - multiple strategies
  // Strategy 1: Look for messages after assistant asks for name
  let foundNameQuestion = false;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const lower = msg.content.toLowerCase();
    if (msg.role === 'assistant' && (lower.includes('full name') || lower.includes('your name') || lower.includes('type your name'))) {
      foundNameQuestion = true;
    } else if (foundNameQuestion && msg.role === 'user' && !msg.content.includes('@')) {
      const potentialName = msg.content.trim();
      if (potentialName.length >= 2 && !potentialName.match(/^\d{1,2}:\d{2}/) && !potentialName.match(/^(yes|no|ok|sure|please)/i)) {
        patientName = potentialName;
        foundNameQuestion = false;
      }
    }
  }
  
  // Strategy 2: If no name found yet, check if assistant addressed user by name (e.g., "Thank you, John")
  if (!patientName) {
    for (const msg of messages) {
      if (msg.role === 'assistant') {
        const thankMatch = msg.content.match(/(?:thank you|thanks),?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
        if (thankMatch) {
          patientName = thankMatch[1];
          break;
        }
      }
    }
  }
  
  // Strategy 3: Look for user messages that look like names (capitalized words, 2-3 words, no special chars)
  if (!patientName) {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role === 'user') {
        const content = msg.content.trim();
        // Match patterns like "John Smith" or "Jane" (not emails, times, or sentences with many words)
        if (/^[A-Z][a-z]+(\s+[A-Z][a-z]+){0,2}$/.test(content) && !content.includes('@') && content.split(' ').length <= 3) {
          patientName = content;
          break;
        }
      }
    }
  }
  
  return { patientName, patientEmail, symptoms, selectedSlot };
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    
    // Support both single message (legacy) and full conversation history
    let messages: Message[] = [];
    
    if (body.messages && Array.isArray(body.messages)) {
      messages = body.messages;
      console.log("Received conversation with", messages.length, "messages");
    } else if (body.message && typeof body.message === 'string') {
      messages = [{ role: 'user', content: body.message }];
      console.log("Received single message (legacy format)");
    } else {
      return new Response(
        JSON.stringify({ error: "Message or messages array is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error("LOVABLE_API_KEY is not configured");
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if the latest message contains an email - this might be the booking trigger
    const latestMessage = messages[messages.length - 1];
    const hasEmail = latestMessage?.role === 'user' && latestMessage.content.includes('@');
    
    // Extract booking details from conversation
    const bookingDetails = extractBookingDetails(messages);
    console.log("Extracted booking details:", bookingDetails);
    
    // If we have all the booking details, trigger the booking webhook
    if (hasEmail && bookingDetails.patientEmail && bookingDetails.patientName && bookingDetails.symptoms) {
      console.log("All booking details collected, triggering booking webhook...");
      
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      
      if (supabaseUrl && supabaseKey) {
        try {
          const bookingResponse = await fetch(`${supabaseUrl}/functions/v1/elevenlabs-booking-webhook`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${supabaseKey}`,
            },
            body: JSON.stringify({
              patient_name: bookingDetails.patientName,
              patient_email: bookingDetails.patientEmail,
              symptoms: bookingDetails.symptoms,
              selected_slot: bookingDetails.selectedSlot || ""
            }),
          });
          
          const bookingResult = await bookingResponse.json();
          console.log("Booking webhook result:", bookingResult);
          
          if (bookingResult.success) {
            return new Response(
              JSON.stringify({ 
                response: bookingResult.message || `Your appointment has been booked! You'll receive an email at ${bookingDetails.patientEmail} with payment details.`,
                bookingComplete: true
              }),
              { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          } else {
            console.error("Booking failed:", bookingResult.error);
            // Fall through to AI response
          }
        } catch (bookingError) {
          console.error("Error calling booking webhook:", bookingError);
          // Fall through to AI response
        }
      }
    }

    // Build the full message array with system prompt and conversation history
    const apiMessages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))
    ];

    console.log("Sending", apiMessages.length, "messages to AI (including system prompt)");

    // Use fast model with optimized settings for quick responses
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite", // Fastest model for conversational responses
        messages: apiMessages,
        max_tokens: 150, // Shorter responses = faster
        temperature: 0.5, // Lower temperature = more focused responses
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Service is busy. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      
      return new Response(
        JSON.stringify({ error: "AI service error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();
    const aiResponse = data.choices?.[0]?.message?.content || "I'm sorry, I couldn't process that. Could you please try again?";

    console.log("AI response:", aiResponse.substring(0, 100) + "...");

    return new Response(
      JSON.stringify({ response: aiResponse }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in ai-health-chat:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
