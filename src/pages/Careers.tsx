import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Briefcase, Search, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
const logo = "/favicon.png";

const categories = [
  { id: "all", name: "All Positions", count: 0 },
  { id: "clinics", name: "Clinics", count: 0 },
  { id: "doctors", name: "Doctors", count: 0 },
  { id: "engineering", name: "Engineering", count: 0 },
  { id: "marketing", name: "Marketing", count: 0 },
];

const Careers = () => {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container-tight flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="LexuCare Logo" className="h-10 w-auto rounded-lg" />
          </Link>
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-gradient-to-b from-primary/5 to-background py-16 md:py-24">
        <div className="container-tight text-center">
          <Badge variant="secondary" className="mb-4">
            <Briefcase className="mr-1 h-3 w-3" />
            Careers at LexuCare
          </Badge>
          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground md:text-5xl lg:text-6xl">
            Join Our Team
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
            Help us revolutionize healthcare by making quality medical care accessible to everyone, everywhere.
          </p>
        </div>
      </section>

      {/* Filters Section */}
      <section className="border-b border-border/40 bg-muted/30 py-6">
        <div className="container-tight">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            {/* Search */}
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search positions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Category Filter */}
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Filter:</span>
            </div>
          </div>

          {/* Category Pills */}
          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((category) => (
              <Button
                key={category.id}
                variant={selectedCategory === category.id ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedCategory(category.id)}
                className="rounded-full"
              >
                {category.name}
                <Badge
                  variant={selectedCategory === category.id ? "secondary" : "outline"}
                  className="ml-2 h-5 min-w-5 rounded-full px-1.5"
                >
                  {category.count}
                </Badge>
              </Button>
            ))}
          </div>
        </div>
      </section>

      {/* Job Listings Section */}
      <section className="py-16 md:py-24">
        <div className="container-tight">
          {/* Empty State */}
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-muted/20 py-16 text-center">
            <div className="mb-4 rounded-full bg-primary/10 p-4">
              <Briefcase className="h-8 w-8 text-primary" />
            </div>
            <h3 className="font-display text-xl font-semibold text-foreground">
              No Openings Available
            </h3>
            <p className="mt-2 max-w-md text-muted-foreground">
              We don't have any open positions at the moment. Please check back later or subscribe to our newsletter to be notified when new opportunities arise.
            </p>
            <Button className="mt-6" variant="outline">
              Subscribe for Updates
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/40 bg-muted/30 py-8">
        <div className="container-tight text-center">
          <p className="text-sm text-muted-foreground">
            © 2026 LexuCare. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Careers;
