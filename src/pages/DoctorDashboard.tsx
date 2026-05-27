import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { toast } from "sonner";
import { format, isSameDay, parseISO } from "date-fns";
import { 
  LogOut, 
  Calendar as CalendarIcon, 
  DollarSign, 
  Clock, 
  User,
  CheckCircle,
  XCircle,
  AlertCircle,
  Video,
} from "lucide-react";
const logo = "/favicon.png";


interface Doctor {
  id: string;
  name: string;
  specialty: string;
  email: string;
}

interface Consultation {
  id: string;
  scheduled_at: string;
  status: string;
  notes: string | null;
  meeting_link: string | null;
  summary_sent_at: string | null;
  profiles: {
    full_name: string | null;
  } | null;
}

interface Payout {
  id: string;
  amount: number;
  status: string;
  payout_date: string | null;
  created_at: string;
  consultation_id: string | null;
}

const DoctorDashboard = () => {
  const navigate = useNavigate();
  const { user, signOut, loading } = useAuth();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user && !loading) {
      navigate("/doctor-auth");
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchDoctorData();
    }
  }, [user]);

  const fetchDoctorData = async () => {
    if (!user) return;

    setIsLoading(true);

    // Fetch doctor profile
    const { data: doctorData, error: doctorError } = await supabase
      .from("doctors")
      .select("id, name, specialty, email")
      .eq("user_id", user.id)
      .maybeSingle();

    if (doctorError || !doctorData) {
      toast.error("Doctor profile not found");
      navigate("/doctor-auth");
      return;
    }

    setDoctor(doctorData);

    // Fetch consultations for this doctor
    const { data: consultationsData, error: consultationsError } = await (supabase as any)
      .from("consultations")
      .select(`
        id,
        scheduled_at,
        status,
        notes,
        meeting_link,
        summary_sent_at,
        profiles:user_id (full_name)
      `)
      .eq("doctor_id", doctorData.id)
      .order("scheduled_at", { ascending: true });

    if (!consultationsError && consultationsData) {
      setConsultations(consultationsData as unknown as Consultation[]);
    }

    // Fetch payouts
    const { data: payoutsData, error: payoutsError } = await supabase
      .from("doctor_payouts")
      .select("*")
      .eq("doctor_id", doctorData.id)
      .order("created_at", { ascending: false });

    if (!payoutsError && payoutsData) {
      setPayouts(payoutsData);
    }

    setIsLoading(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return <Badge className="bg-green-500/10 text-green-500 border-green-500/20">Completed</Badge>;
      case "upcoming":
        return <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20">Upcoming</Badge>;
      case "cancelled":
        return <Badge className="bg-red-500/10 text-red-500 border-red-500/20">Cancelled</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getPayoutStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return <Badge className="bg-green-500/10 text-green-500 border-green-500/20"><CheckCircle className="w-3 h-3 mr-1" />Completed</Badge>;
      case "pending":
        return <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20"><AlertCircle className="w-3 h-3 mr-1" />Pending</Badge>;
      case "processing":
        return <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20"><Clock className="w-3 h-3 mr-1" />Processing</Badge>;
      case "failed":
        return <Badge className="bg-red-500/10 text-red-500 border-red-500/20"><XCircle className="w-3 h-3 mr-1" />Failed</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const appointmentDates = consultations
    .filter(c => c.status === "upcoming")
    .map(c => parseISO(c.scheduled_at));

  const selectedDateConsultations = consultations.filter(c => 
    selectedDate && isSameDay(parseISO(c.scheduled_at), selectedDate)
  );

  const totalEarnings = payouts
    .filter(p => p.status === "completed")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const pendingPayouts = payouts
    .filter(p => p.status === "pending" || p.status === "processing")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  if (loading || isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-primary">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a href="/">
              <img src={logo} alt="LexuCare Logo" className="h-10 w-auto" />
            </a>
            <div className="hidden sm:block">
              <Badge variant="secondary">Doctor Portal</Badge>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="font-medium text-foreground">{doctor?.name}</p>
              <p className="text-sm text-muted-foreground">{doctor?.specialty}</p>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Welcome, Dr. {doctor?.name?.split(" ").pop()}
          </h1>
          <p className="text-muted-foreground">
            Manage your appointments and track your earnings
          </p>
        </div>

        <Tabs defaultValue="calendar" className="space-y-6">
          <TabsList>
            <TabsTrigger value="calendar" className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4" />
              Calendar
            </TabsTrigger>
            <TabsTrigger value="payouts" className="flex items-center gap-2">
              <DollarSign className="w-4 h-4" />
              Payouts
            </TabsTrigger>
          </TabsList>

          {/* Calendar Tab */}
          <TabsContent value="calendar" className="space-y-6">
            <div className="grid lg:grid-cols-3 gap-6">
              {/* Calendar */}
              <Card className="lg:col-span-1">
                <CardHeader>
                  <CardTitle className="text-lg">Appointment Calendar</CardTitle>
                  <CardDescription>Select a date to view appointments</CardDescription>
                </CardHeader>
                <CardContent>
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={setSelectedDate}
                    className="rounded-md border pointer-events-auto"
                    modifiers={{
                      appointment: appointmentDates,
                    }}
                    modifiersStyles={{
                      appointment: {
                        backgroundColor: "hsl(var(--primary) / 0.1)",
                        color: "hsl(var(--primary))",
                        fontWeight: "bold",
                      },
                    }}
                  />
                </CardContent>
              </Card>

              {/* Appointments for Selected Date */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg">
                    {selectedDate ? format(selectedDate, "MMMM d, yyyy") : "Select a Date"}
                  </CardTitle>
                  <CardDescription>
                    {selectedDateConsultations.length} appointment(s) scheduled
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {selectedDateConsultations.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <CalendarIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>No appointments scheduled for this date</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {selectedDateConsultations.map((consultation) => (
                        <div
                          key={consultation.id}
                          className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                              <User className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <p className="font-medium">
                                {consultation.profiles?.full_name || "Patient"}
                              </p>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Clock className="w-3 h-3" />
                                {format(parseISO(consultation.scheduled_at), "h:mm a")}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {consultation.meeting_link && consultation.status === "upcoming" && (
                              <Button
                                size="sm"
                                className="bg-blue-600 hover:bg-blue-700 text-white"
                                onClick={() => navigate(`/meeting/${consultation.id}`)}
                              >
                                <Video className="w-4 h-4 mr-1" />
                                Join
                              </Button>
                            )}
                            {getStatusBadge(consultation.status)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* All Upcoming Appointments */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">All Upcoming Appointments</CardTitle>
                <CardDescription>Your scheduled consultations</CardDescription>
              </CardHeader>
              <CardContent>
                {consultations.filter(c => c.status === "upcoming").length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <p>No upcoming appointments</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {consultations
                      .filter(c => c.status === "upcoming")
                      .map((consultation) => (
                        <div
                          key={consultation.id}
                          className="flex items-center justify-between p-4 rounded-lg border"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                              <User className="w-5 h-5 text-primary" />
                            </div>
                            <div>
                              <p className="font-medium">
                                {consultation.profiles?.full_name || "Patient"}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {format(parseISO(consultation.scheduled_at), "PPP 'at' p")}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {consultation.meeting_link && consultation.status === "upcoming" && (
                              <Button
                                size="sm"
                                className="bg-blue-600 hover:bg-blue-700 text-white"
                                onClick={() => navigate(`/meeting/${consultation.id}`)}
                              >
                                <Video className="w-4 h-4 mr-1" />
                                Join
                              </Button>
                            )}
                            {getStatusBadge(consultation.status)}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Payouts Tab */}
          <TabsContent value="payouts" className="space-y-6">
            {/* Stats Cards */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Total Earnings</CardDescription>
                  <CardTitle className="text-2xl text-green-500">
                    ${totalEarnings.toFixed(2)}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Pending Payouts</CardDescription>
                  <CardTitle className="text-2xl text-yellow-500">
                    ${pendingPayouts.toFixed(2)}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Total Consultations</CardDescription>
                  <CardTitle className="text-2xl">
                    {consultations.length}
                  </CardTitle>
                </CardHeader>
              </Card>
            </div>

            {/* Payout History */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Payout History</CardTitle>
                <CardDescription>Your earnings and payment status</CardDescription>
              </CardHeader>
              <CardContent>
                {payouts.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <DollarSign className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No payouts yet</p>
                    <p className="text-sm mt-2">Complete consultations to start earning</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {payouts.map((payout) => (
                      <div
                        key={payout.id}
                        className="flex items-center justify-between p-4 rounded-lg border"
                      >
                        <div>
                          <p className="font-medium">${Number(payout.amount).toFixed(2)}</p>
                          <p className="text-sm text-muted-foreground">
                            {format(parseISO(payout.created_at), "PPP")}
                          </p>
                        </div>
                        {getPayoutStatusBadge(payout.status)}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default DoctorDashboard;
