import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, CreditCard, CheckCircle, XCircle } from 'lucide-react';

const Pay = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patientName = searchParams.get('name') || '';
  const patientEmail = searchParams.get('email') || '';
  const doctorName = searchParams.get('doctor') || 'Dr. Michael Chen';
  const specialty = searchParams.get('specialty') || 'General Consultation';
  const symptoms = searchParams.get('symptoms') || '';
  const serviceName = searchParams.get('service') || specialty;
  const priceEur = Number(searchParams.get('price') || '50') || 50;
  const doctorEmail = searchParams.get('doctorEmail') || '';
  const confirmationId = searchParams.get('confirmationId') || '';

  const handlePayment = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase.functions.invoke('create-consultation-payment', {
        body: {
          patientName,
          patientEmail,
          patientPhone: '', // Not required anymore
          doctorName,
          doctorSpecialty: specialty,
          symptoms,
          serviceName,
          priceEur,
          doctorEmail,
          confirmationId,
        }
      });

      if (error) {
        throw new Error(error.message);
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error('No payment URL received');
      }
    } catch (err) {
      console.error('Payment error:', err);
      setError(err instanceof Error ? err.message : 'Failed to create payment session');
    } finally {
      setIsLoading(false);
    }
  };

  if (!patientName || !patientEmail) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <XCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
            <CardTitle>Invalid Payment Link</CardTitle>
            <CardDescription>
              This payment link is missing required information. Please request a new booking through our AI assistant.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate('/')} className="w-full">
              Return to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <CreditCard className="w-8 h-8 text-primary" />
          </div>
          <CardTitle>Complete Your Payment</CardTitle>
          <CardDescription>
            Secure payment for your medical consultation
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="bg-muted/50 rounded-lg p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Patient</span>
              <span className="font-medium">{patientName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium text-sm">{patientEmail}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Doctor</span>
              <span className="font-medium">{doctorName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Specialty</span>
              <span className="font-medium">{specialty}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Service</span>
              <span className="font-medium">{serviceName}</span>
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground font-medium">Total</span>
                <span className="font-bold text-lg">€{priceEur.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-lg">
              {error}
            </div>
          )}

          <Button 
            onClick={handlePayment} 
            disabled={isLoading}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <CreditCard className="mr-2 h-4 w-4" />
                Pay €{priceEur.toFixed(2)}
              </>
            )}
          </Button>

          <p className="text-xs text-muted-foreground text-center">
            Secure payment powered by Stripe. Your payment information is encrypted and secure.
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default Pay;
