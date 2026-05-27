import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Heart, LogOut, Calendar, Clock, Star, User, Video, X } from "lucide-react";
import { format } from "date-fns";

import doctor1 from "@/assets/doctor-1.jpg";
import doctor2 from "@/assets/doctor-2.jpg";
import doctor3 from "@/assets/doctor-3.jpg";
import doctor4 from "@/assets/doctor-4.jpg";
import doctor5 from "@/assets/doctor-5.jpg";
import doctor6 from "@/assets/doctor-6.jpg";
import doctor7 from "@/assets/doctor-7.jpg";
import doctor8 from "@/assets/doctor-8.jpg";
import doctor9 from "@/assets/doctor-9.jpg";
import doctor10 from "@/assets/doctor-10.jpg";

interface Doctor {
  id: string;
  name: string;
  specialty: string;
  rating: number;
  reviews: number;
  image_url: string | null;
  available: boolean;
  next_available: string | null;
}

// Static doctor data for display
const staticDoctors: Doctor[] = [
  { id: 'cdcfcae7-49af-44fd-ae10-d79c9087e71c', name: "Dr. Michael Chen", specialty: "General Physician", rating: 4.9, reviews: 312, image_url: doctor1, available: true, next_available: null },
  { id: '4605de26-28dd-4402-a038-e43c0b935060', name: "Dr. Emma Svenson", specialty: "Psychologist", rating: 4.8, reviews: 256, image_url: doctor2, available: true, next_available: null },
  { id: 'cbdd69c6-114e-4d02-a94d-320d706dcae1', name: "Dr. Angela Williams", specialty: "Dermatologist", rating: 4.9, reviews: 198, image_url: doctor3, available: true, next_available: null },
  { id: '367f5522-d351-45b4-af24-dea2d1201589', name: "Dr. Henrik Lindqvist", specialty: "Cardiologist", rating: 4.9, reviews: 287, image_url: doctor4, available: true, next_available: null },
  { id: '22918fae-49f8-40fb-be42-aecec9dc98fb', name: "Dr. Sofia Müller", specialty: "Pulmonologist", rating: 4.7, reviews: 203, image_url: doctor5, available: true, next_available: null },
  { id: 'c400a362-f0d6-4462-9ace-57959cb0470a', name: "Dr. Isabelle Dupont", specialty: "Gynecologist", rating: 4.8, reviews: 234, image_url: doctor6, available: true, next_available: null },
  { id: '7ee2430e-c615-44ff-8fe7-b611a18ce81a', name: "Dr. Lars Eriksen", specialty: "Neurologist", rating: 4.9, reviews: 278, image_url: doctor7, available: true, next_available: null },
  { id: '0e0a3def-7e8a-4b76-ae1e-e5b958d107e0', name: "Dr. Clara Rossi", specialty: "Orthopedic Surgeon", rating: 4.8, reviews: 189, image_url: doctor8, available: true, next_available: null },
  { id: 'ab100972-60c2-4501-bf0e-f91ca3ac83fb', name: "Dr. Eva Kowalski", specialty: "Gastroenterologist", rating: 4.7, reviews: 221, image_url: doctor9, available: true, next_available: null },
  { id: '381b33d5-0b98-4831-a838-0402dbc1d33b', name: "Dr. Thomas Bergmann", specialty: "ENT Specialist", rating: 4.8, reviews: 195, image_url: doctor10, available: true, next_available: null },
];

interface Consultation {
  id: string;
  scheduled_at: string;
  status: string;
  notes: string | null;
  meeting_link: string | null;
  summary_sent_at: string | null;
  doctors: Doctor;
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, loading, signOut } = useAuth();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [bookingDoctor, setBookingDoctor] = useState<Doctor | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    setLoadingData(true);
    
    // Use static doctors data
    setDoctors(staticDoctors);

    // Fetch user's consultations with doctor info
    const { data: consultationsData, error: consultationsError } = await (supabase as any)
      .from("consultations")
      .select(`
        *,
        doctors (*)
      `)
      .eq("user_id", user?.id)
      .order("scheduled_at", { ascending: true });

    if (consultationsError) {
      console.error("Error fetching consultations:", consultationsError);
    } else {
      setConsultations(consultationsData || []);
    }

    setLoadingData(false);
  };

  const handleBookConsultation = async (doctor: Doctor, scheduledAt: Date) => {
    if (!user) return;

    const { error } = await supabase.from("consultations").insert({
      user_id: user.id,
      doctor_id: doctor.id,
      scheduled_at: scheduledAt.toISOString(),
      status: "upcoming",
    });

    if (error) {
      toast.error("Failed to book consultation");
      console.error(error);
    } else {
      toast.success(`Consultation booked with ${doctor.name}`);
      setBookingDoctor(null);
      fetchData();
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const handleCancelConsultation = async (consultationId: string) => {
    const { error } = await supabase
      .from("consultations")
      .update({ status: "cancelled" })
      .eq("id", consultationId);

    if (error) {
      toast.error("Failed to cancel consultation");
      console.error(error);
    } else {
      toast.success("Consultation cancelled successfully");
      fetchData();
    }
  };

  const now = new Date();
  const upcomingConsultations = consultations.filter(c => new Date(c.scheduled_at) >= now);
  const pastConsultations = consultations.filter(c => new Date(c.scheduled_at) < now);

  if (loading || loadingData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-primary">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container-tight py-4 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-gradient flex items-center justify-center">
              <Heart className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-display text-xl font-bold text-foreground">LexuCare</span>
          </a>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <User className="w-4 h-4" />
              <span>{user?.email}</span>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container-tight py-8">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold text-foreground mb-2">
            Welcome back!
          </h1>
          <p className="text-muted-foreground">
            Manage your consultations and book appointments with our doctors.
          </p>
        </div>

        <Tabs defaultValue="consultations" className="space-y-6">
          <TabsList>
            <TabsTrigger value="consultations" className="flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              My Consultations
            </TabsTrigger>
            <TabsTrigger value="doctors" className="flex items-center gap-2">
              <User className="w-4 h-4" />
              Available Doctors
            </TabsTrigger>
          </TabsList>

          <TabsContent value="consultations" className="space-y-6">
            {/* Upcoming Consultations */}
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground mb-4">
                Upcoming Consultations ({upcomingConsultations.length})
              </h2>
              {upcomingConsultations.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-8 text-center text-muted-foreground">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No upcoming consultations</p>
                    <p className="text-sm">Book an appointment with one of our doctors</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4">
                  {upcomingConsultations.filter(c => c.doctors).map((consultation) => (
                    <Card key={consultation.id} className="card-hover">
                      <CardContent className="flex items-center justify-between p-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                            <User className="w-6 h-6 text-primary" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-foreground">
                              {consultation.doctors?.name ?? "Unknown Doctor"}
                            </h3>
                            <p className="text-sm text-primary">
                              {consultation.doctors?.specialty ?? "Specialist"}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="flex items-center gap-2 text-foreground">
                            <Calendar className="w-4 h-4" />
                            {format(new Date(consultation.scheduled_at), "MMM d, yyyy")}
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground text-sm">
                            <Clock className="w-4 h-4" />
                            {format(new Date(consultation.scheduled_at), "h:mm a")}
                          </div>
                        </div>
                        <Badge variant="secondary" className="bg-success/10 text-success">
                          Upcoming
                        </Badge>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            className="bg-primary-gradient"
                            onClick={() =>
                              consultation.meeting_link
                                ? navigate(`/meeting/${consultation.id}`)
                                : window.open("https://meet.jit.si", "_blank")
                            }
                          >
                            <Video className="w-4 h-4 mr-2" />
                            Join
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive hover:text-destructive-foreground">
                                <X className="w-4 h-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Cancel Consultation</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to cancel your appointment with {consultation.doctors?.name ?? "this doctor"} on {format(new Date(consultation.scheduled_at), "MMM d, yyyy 'at' h:mm a")}?
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Keep Appointment</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleCancelConsultation(consultation.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Cancel Appointment
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Completed Consultations */}
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground mb-4">
                Past Consultations ({pastConsultations.length})
              </h2>
              {pastConsultations.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-8 text-center text-muted-foreground">
                    <Clock className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No past consultations yet</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4">
                  {pastConsultations.filter(c => c.doctors).map((consultation) => (
                    <Card key={consultation.id} className="opacity-75">
                      <CardContent className="flex items-center justify-between p-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                            <User className="w-6 h-6 text-muted-foreground" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-foreground">
                              {consultation.doctors?.name ?? "Unknown Doctor"}
                            </h3>
                            <p className="text-sm text-muted-foreground">
                              {consultation.doctors?.specialty ?? "Specialist"}
                            </p>
                          </div>
                        </div>
                        <div className="text-right text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4" />
                            {format(new Date(consultation.scheduled_at), "MMM d, yyyy")}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">Completed</Badge>
                          {consultation.summary_sent_at && (
                            <Badge className="bg-green-500/10 text-green-600 border-green-500/20 text-xs">
                              ✉ Summary Sent
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="doctors">
            <h2 className="font-display text-xl font-semibold text-foreground mb-4">
              Our Doctors
            </h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {doctors.map((doctor) => (
                <Card key={doctor.id} className="card-hover overflow-hidden">
                  <div className="aspect-square bg-muted relative">
                    {doctor.image_url ? (
                      <img
                        src={doctor.image_url}
                        alt={doctor.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <User className="w-20 h-20 text-muted-foreground/30" />
                      </div>
                    )}
                    <div className="absolute top-4 right-4">
                      <Badge
                        className={
                          doctor.available
                            ? "bg-success/90 text-success-foreground"
                            : "bg-muted text-muted-foreground"
                        }
                      >
                        <span
                          className={`w-2 h-2 rounded-full mr-1.5 ${
                            doctor.available ? "bg-success-foreground animate-pulse" : "bg-muted-foreground"
                          }`}
                        />
                        {doctor.available ? "Available Now" : `Next: ${doctor.next_available}`}
                      </Badge>
                    </div>
                  </div>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{doctor.name}</CardTitle>
                    <CardDescription className="text-primary font-medium">
                      {doctor.specialty}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-2 mb-4">
                      <Star className="w-4 h-4 fill-warning text-warning" />
                      <span className="font-semibold">{doctor.rating}</span>
                      <span className="text-muted-foreground text-sm">
                        ({doctor.reviews} reviews)
                      </span>
                    </div>
                    <Dialog open={bookingDoctor?.id === doctor.id} onOpenChange={(open) => !open && setBookingDoctor(null)}>
                      <DialogTrigger asChild>
                        <Button
                          variant={doctor.available ? "default" : "outline"}
                          className={doctor.available ? "w-full bg-primary-gradient" : "w-full"}
                          onClick={() => setBookingDoctor(doctor)}
                        >
                          Book Consultation
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Book with {doctor.name}</DialogTitle>
                          <DialogDescription>
                            Select a time slot for your consultation
                          </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-3 py-4">
                          {[1, 2, 3].map((hoursFromNow) => {
                            const time = new Date();
                            time.setHours(time.getHours() + hoursFromNow);
                            time.setMinutes(0, 0, 0);
                            return (
                              <Button
                                key={hoursFromNow}
                                variant="outline"
                                className="justify-start"
                                onClick={() => handleBookConsultation(doctor, time)}
                              >
                                <Clock className="w-4 h-4 mr-2" />
                                {format(time, "h:mm a")} - Today
                              </Button>
                            );
                          })}
                          {[1, 2].map((daysFromNow) => {
                            const time = new Date();
                            time.setDate(time.getDate() + daysFromNow);
                            time.setHours(10, 0, 0, 0);
                            return (
                              <Button
                                key={`day-${daysFromNow}`}
                                variant="outline"
                                className="justify-start"
                                onClick={() => handleBookConsultation(doctor, time)}
                              >
                                <Calendar className="w-4 h-4 mr-2" />
                                {format(time, "MMM d, h:mm a")}
                              </Button>
                            );
                          })}
                        </div>
                      </DialogContent>
                    </Dialog>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default Dashboard;
