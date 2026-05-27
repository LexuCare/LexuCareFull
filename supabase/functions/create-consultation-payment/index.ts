//supabase/functions/create-consultation-payment/index.ts
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface PaymentRequest {
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  doctorName: string;
  doctorSpecialty: string;
  symptoms: string;
  serviceName?: string;
  priceEur?: number;
  doctorEmail?: string;
  confirmationId?: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) {
      throw new Error("STRIPE_SECRET_KEY is not configured");
    }

    const {
      patientName,
      patientEmail,
      patientPhone,
      doctorName,
      doctorSpecialty,
      symptoms,
      serviceName,
      priceEur,
      doctorEmail,
      confirmationId,
    }: PaymentRequest = await req.json();

    // Validate required fields (phone is optional)
    if (!patientName || !patientEmail) {
      throw new Error("Missing required fields: patientName, patientEmail");
    }

    console.log("Creating payment session for:", {
      patientName,
      patientEmail,
      patientPhone,
      doctorName,
      doctorSpecialty,
    });

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Check if customer exists
    const customers = await stripe.customers.list({ email: patientEmail, limit: 1 });
    let customerId: string | undefined;
    
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
      // Update customer with phone if needed
      await stripe.customers.update(customerId, {
        name: patientName,
        phone: patientPhone,
      });
    }

    const origin = req.headers.get("origin") || "https://veloxcare.lovable.app";

    const safePriceEur = Number(priceEur);
    const unitAmount = Math.max(50, Math.round((isFinite(safePriceEur) && safePriceEur > 0 ? safePriceEur : 50) * 100));
    const productName = serviceName?.trim() || `${doctorSpecialty || "Medical"} consultation`;

    // Create checkout session with metadata for the booking
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : patientEmail,
      line_items: [
        {
          price_data: {
            currency: "eur",
            unit_amount: unitAmount,
            product_data: {
              name: productName,
              description: doctorName ? `with ${doctorName}` : undefined,
            },
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      allow_promotion_codes: true, // Enable coupon codes like "welcome100"
      success_url: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?payment=cancelled`,
      metadata: {
        patientName,
        patientEmail,
        patientPhone,
        doctorName,
        doctorSpecialty,
        symptoms,
        serviceName: productName,
        priceEur: String(unitAmount / 100),
        doctorEmail: doctorEmail ?? "",
        confirmationId: confirmationId ?? "",
      },
      payment_intent_data: {
        metadata: {
          patientName,
          patientEmail,
          patientPhone,
          doctorName,
          doctorSpecialty,
          symptoms,
          serviceName: productName,
          priceEur: String(unitAmount / 100),
          doctorEmail: doctorEmail ?? "",
          confirmationId: confirmationId ?? "",
        },
      },
    });

    console.log("Payment session created:", session.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        url: session.url,
        sessionId: session.id 
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error) {
    console.error("Error creating payment session:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
