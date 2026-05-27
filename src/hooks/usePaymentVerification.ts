import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface BookingDetails {
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  doctorName: string;
  doctorSpecialty: string;
  symptoms: string;
}

interface PaymentVerificationResult {
  isVerifying: boolean;
  paymentSuccess: boolean | null;
  bookingDetails: BookingDetails | null;
}

export const usePaymentVerification = (): PaymentVerificationResult => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isVerifying, setIsVerifying] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState<boolean | null>(null);
  const [bookingDetails, setBookingDetails] = useState<BookingDetails | null>(null);

  useEffect(() => {
    const payment = searchParams.get('payment');
    const sessionId = searchParams.get('session_id');

    if (payment === 'success' && sessionId) {
      verifyPayment(sessionId);
    } else if (payment === 'cancelled') {
      toast.error('Payment was cancelled. Your appointment has not been booked.');
      // Clear URL params
      setSearchParams({});
    }
  }, [searchParams]);

  const verifyPayment = async (sessionId: string) => {
    setIsVerifying(true);
    
    try {
      const { data, error } = await supabase.functions.invoke('verify-payment', {
        body: { sessionId }
      });

      if (error) {
        console.error('Payment verification error:', error);
        toast.error('Failed to verify payment. Please contact support.');
        setPaymentSuccess(false);
      } else if (data?.paid) {
        setPaymentSuccess(true);
        setBookingDetails(data.bookingDetails);
        toast.success('Payment successful! Your appointment has been confirmed and a confirmation email has been sent.');
      } else {
        toast.error('Payment was not completed. Please try again.');
        setPaymentSuccess(false);
      }
    } catch (err) {
      console.error('Payment verification failed:', err);
      toast.error('An error occurred while verifying payment.');
      setPaymentSuccess(false);
    } finally {
      setIsVerifying(false);
      // Clear URL params after verification
      setSearchParams({});
    }
  };

  return { isVerifying, paymentSuccess, bookingDetails };
};
