import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/hooks/useAuth";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import DoctorAuth from "./pages/DoctorAuth";
import DoctorDashboard from "./pages/DoctorDashboard";
import ClinicAuth from "./pages/ClinicAuth";
import ClinicDashboard from "./pages/ClinicDashboard";
import Careers from "./pages/Careers";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import CookiePolicy from "./pages/CookiePolicy";
import TermsOfService from "./pages/TermsOfService";
import Pay from "./pages/Pay";
import MeetingRoom from "./pages/MeetingRoom";
import EmbedAvatar from "./pages/EmbedAvatar";
import AdminTrace from "./pages/AdminTrace";
import NotFound from "./pages/NotFound";
import DemoClinic from "./pages/DemoClinic";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/doctor-auth" element={<DoctorAuth />} />
              <Route path="/doctor-dashboard" element={<DoctorDashboard />} />
              <Route path="/clinic/auth" element={<ClinicAuth />} />
              <Route path="/clinic/dashboard" element={<ClinicDashboard />} />
              <Route path="/careers" element={<Careers />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/cookie-policy" element={<CookiePolicy />} />
              <Route path="/terms-of-service" element={<TermsOfService />} />
              <Route path="/pay" element={<Pay />} />
              <Route path="/meeting/:consultationId" element={<MeetingRoom />} />
              <Route path="/embed/avatar" element={<EmbedAvatar />} />
              <Route path="/admin/trace" element={<AdminTrace />} />
              <Route path="/demo" element={<DemoClinic />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
