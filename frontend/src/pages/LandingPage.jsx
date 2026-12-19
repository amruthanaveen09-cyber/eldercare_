import React from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Pill,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  PhoneCall,
  BellRing,
  ArrowRight,
  ShieldCheck,
  HeartHandshake,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { BrandLogo, Button, Badge } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Users,
    title: 'Resident Management',
    desc: 'Maintain clear profiles for every resident with room numbers, emergency contacts, allergies, and assigned medicines.',
  },
  {
    icon: Pill,
    title: 'Medicine Management',
    desc: 'Record prescribed dosages, timings, start/end dates, and special instructions with strict safety boundaries.',
  },
  {
    icon: CalendarClock,
    title: 'Daily Schedule & Alarms',
    desc: 'Organise doses into Morning, Afternoon, Evening, and Night rounds with real-time audio and visual reminders.',
  },
  {
    icon: CheckSquare,
    title: 'Medication Checklist',
    desc: 'Interactive caregiver checklist to verify every dose is given on time, prevent duplicates, and sign off rounds.',
  },
  {
    icon: ClipboardList,
    title: 'Administration History',
    desc: 'Permanent, accountable administration logs with controlled admin corrections and CSV report exports.',
  },
  {
    icon: PhoneCall,
    title: 'Onboard Doctor Directory',
    desc: 'Immediate one-tap access to on-duty doctors, emergency phone numbers, and hospital tie-up details.',
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-background text-ink">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandLogo showTagline={false} />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-semibold text-ink-muted md:flex">
            <a href="#home" className="transition-colors hover:text-primary">
              Home
            </a>
            <a href="#features" className="transition-colors hover:text-primary">
              Features
            </a>
            <a href="#about" className="transition-colors hover:text-primary">
              About
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to={isAuthenticated ? '/dashboard' : '/login'}>
              <Button variant="primary" size="sm">
                {isAuthenticated ? 'Open Dashboard' : 'Login'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="home" className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6">
            <Badge variant="secondary" className="mb-4">
              <HeartHandshake className="h-3.5 w-3.5" /> Built for Old-Age Home Caregivers
            </Badge>
            <h1 className="text-3xl font-extrabold tracking-tight text-primary sm:text-4xl lg:text-5xl lg:leading-[1.15]">
              Better Medication Management. Better Elderly Care.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              An organised digital platform that helps old-age homes manage resident information,
              medication schedules, administration checklists, and emergency doctor contacts
              efficiently.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={isAuthenticated ? '/dashboard' : '/login'}>
                <Button variant="primary" size="lg">
                  Get Started <ArrowRight className="h-5 w-5" />
                </Button>
              </Link>
              <a href="#features">
                <Button variant="outline" size="lg">
                  Explore Features
                </Button>
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-5 text-sm text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-success" /> Role-based access
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BellRing className="h-4 w-4 text-secondary" /> Real-time dose alarms
              </span>
              <span className="inline-flex items-center gap-1.5">
                <PhoneCall className="h-4 w-4 text-danger" /> Emergency doctor directory
              </span>
            </div>
          </div>

          {/* Dashboard Preview Illustration */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-border bg-background p-4 shadow-card-hover sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-danger/70" />
                  <span className="h-3 w-3 rounded-full bg-warning/80" />
                  <span className="h-3 w-3 rounded-full bg-success/80" />
                  <span className="ml-2 text-xs font-semibold text-ink-muted">
                    ElderCare • Morning Round Preview
                  </span>
                </div>
                <Badge variant="success">Live Checklist</Badge>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-border bg-surface p-3">
                  <p className="text-xs font-medium text-ink-muted">Residents</p>
                  <p className="mt-1 text-xl font-bold text-primary">24</p>
                </div>
                <div className="rounded-xl border border-border bg-surface p-3">
                  <p className="text-xs font-medium text-ink-muted">Administered</p>
                  <p className="mt-1 text-xl font-bold text-success">18 / 22</p>
                </div>
                <div className="rounded-xl border border-border bg-surface p-3">
                  <p className="text-xs font-medium text-ink-muted">Pending</p>
                  <p className="mt-1 text-xl font-bold text-warning-dark">4</p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {[
                  {
                    name: 'Lakshmi Devi • Room 102',
                    med: 'Metformin 500 mg • 08:00 AM',
                    status: 'Administered',
                    badge: 'success',
                    icon: CheckCircle2,
                  },
                  {
                    name: 'Raghavan Nair • Room 105',
                    med: 'Amlodipine 5 mg • 08:30 AM',
                    status: 'Due Now',
                    badge: 'warning',
                    icon: Clock,
                  },
                  {
                    name: 'Mary Thomas • Room 108',
                    med: 'Atorvastatin 10 mg • 09:00 AM',
                    status: 'Pending',
                    badge: 'neutral',
                    icon: Clock,
                  },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <div
                      key={row.name}
                      className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-bold text-primary">{row.name}</p>
                        <p className="text-xs text-ink-muted">{row.med}</p>
                      </div>
                      <Badge variant={row.badge}>
                        <Icon className="h-3.5 w-3.5" /> {row.status}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
            Everything Caregivers Need in One Place
          </h2>
          <p className="mt-2.5 text-base text-ink-muted">
            Designed for clarity, speed, and accountability during busy morning and evening medication rounds.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-border bg-surface p-6 shadow-card transition-shadow hover:shadow-card-hover"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-secondary-50 text-secondary-dark">
                <Icon className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-primary">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="border-t border-border bg-surface">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-border bg-primary-50/50 p-8 sm:p-10">
            <h2 className="text-2xl font-bold text-primary">About ElderCare</h2>
            <p className="mt-3 text-base leading-relaxed text-ink">
              In many old-age homes, medication tracking still relies on handwritten registers and
              verbal shift handovers, increasing the risk of missed doses, duplicate administrations,
              or delayed medical escalation.
            </p>
            <p className="mt-3 text-base leading-relaxed text-ink-muted">
              ElderCare replaces paper logs with a structured digital workflow: caregivers follow a
              clear round-by-round checklist, receive timely audio reminders when doses are due,
              record exact administration timestamps, and have immediate access to onboard doctor
              contacts in emergencies.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-primary text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <BrandLogo light showTagline />
            <p className="mt-2 text-xs text-white/75">
              Simplifying Medication Care, One Reminder at a Time.
            </p>
          </div>
          <div className="text-xs text-white/75 sm:text-right">
            <p className="font-semibold text-white">Academic Community Project</p>
            <p className="mt-0.5">Medication Management System for Old-Age Homes</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
