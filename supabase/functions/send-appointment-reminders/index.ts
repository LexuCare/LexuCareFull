
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const defaultResHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get Twilio Credentials
    const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
    const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
    const twilioPhoneNumber = Deno.env.get('TWILIO_PHONE_NUMBER');

    if (!accountSid || !authToken || !twilioPhoneNumber) {
      console.error("Missing Twilio credentials");
      return new Response(
        JSON.stringify({ error: 'Missing Twilio credentials' }),
        { status: 500, headers: defaultResHeaders }
      );
    }

    // Determine the time window for "tomorrow"
    const startOfTomorrow = new Date();
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
    startOfTomorrow.setHours(0, 0, 0, 0);

    const endOfTomorrow = new Date();
    endOfTomorrow.setDate(endOfTomorrow.getDate() + 1);
    endOfTomorrow.setHours(23, 59, 59, 999);

    console.log(`Checking appointments between ${startOfTomorrow.toISOString()} and ${endOfTomorrow.toISOString()}`);

    // Query impending appointments
    const { data: appointments, error } = await supabase
      .from('booking_sessions')
      .select('*')
      .gte('scheduled_at', startOfTomorrow.toISOString())
      .lte('scheduled_at', endOfTomorrow.toISOString())
      .is('reminder_sent_at', null);

    if (error) {
      throw error;
    }

    if (!appointments || appointments.length === 0) {
      console.log("No reminders to send.");
      return new Response(
        JSON.stringify({ message: 'No reminders to send.' }),
        { status: 200, headers: defaultResHeaders }
      );
    }

    console.log(`Found ${appointments.length} appointments to remind.`);

    let successCount = 0;
    let failCount = 0;

    // Process each appointment
    for (const appointment of appointments) {
      if (!appointment.patient_phone) {
        console.warn(`Skipping appointment ${appointment.id} - no phone number.`);
        failCount++;
        continue;
      }

      // Format phone to E.164 conditionally (assume the phone might already have a + or not)
      let toPhone = appointment.patient_phone;
      if (!toPhone.startsWith('+')) {
        toPhone = `+${toPhone}`; // Very basic normalization, assuming country code is included
      }

      try {
        const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`;

        const webhookUrl = `${supabaseUrl}/functions/v1/twilio-webhook?appointment_id=${appointment.id}`;

        const body = new URLSearchParams({
          To: toPhone,
          From: twilioPhoneNumber,
          Url: webhookUrl,
          Method: 'POST'
        });

        console.log(`Sending Twilio call to ${toPhone} for appointment ${appointment.id}...`);

        const response = await fetch(twilioUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic ' + btoa(`${accountSid}:${authToken}`)
          },
          body: body.toString()
        });

        if (!response.ok) {
          const respText = await response.text();
          console.error(`Twilio Error calling ${toPhone}:`, respText);
          failCount++;
          continue; // Skip marking as sent
        }

        console.log(`Call initiated for ${appointment.id}`);

        // Mark reminder as sent
        const { error: updateError } = await supabase
          .from('booking_sessions')
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq('id', appointment.id);

        if (updateError) {
          console.error("Error updating reminder_sent_at:", updateError);
        } else {
          successCount++;
        }
      } catch (err) {
        console.error(`Failed to process appointment ${appointment.id}:`, err);
        failCount++;
      }
    }

    return new Response(
      JSON.stringify({ message: `Reminders completed. Success: ${successCount}, Failed: ${failCount}` }),
      { status: 200, headers: defaultResHeaders }
    );

  } catch (error: any) {
    console.error("Exception in send-appointment-reminders:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
})
