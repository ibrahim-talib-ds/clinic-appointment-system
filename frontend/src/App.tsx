import { FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Baby,
  Brain,
  ClipboardList,
  ArrowRight,
  Building2,
  Bell,
  CalendarDays,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  HeartPulse,
  Headset,
  History,
  Info,
  Loader2,
  Home,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LayoutGrid,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Megaphone,
  MapPin,
  Menu,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import './public-home.css';
import CommunicationCenter from './CommunicationCenter';

const DEFAULT_API = `${window.location.protocol}//${window.location.hostname}:8011/api/v1`;
const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || DEFAULT_API;

let authToken = localStorage.getItem('carepoint_token') || '';

async function apiFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  return fetch(url, { ...init, headers });
}

type Doctor = {
  doctor_id: number;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string | null;
  license_number?: string;
  is_active: boolean;
  departments?: string[];
  department_ids?: number[];
  primary_department_id?: number | null;
};

type DoctorDirectoryEntry = {
  doctor_id: number;
  name: string;
  initials: string;
  specialty: string;
  sublabel: string;
  rating: string;
  reviews: number;
  experience: string;
  license: string;
  windowLabel: string;
  availabilityBucket: 'today' | 'tomorrow' | 'week';
  languages: string;
  bio: string;
  sampleSlots: string[];
};

type Patient = {
  patient_id: number;
  first_name: string;
  last_name: string;
  phone?: string | null;
  email: string | null;
  date_of_birth?: string | null;
};

type Appointment = {
  appointment_id: number;
  patient_id: number;
  doctor_id: number;
  start_at: string;
  end_at: string;
  status: string;
  reason: string | null;
};

type Slot = { start_at: string; end_at: string; slot_minutes: number };
type StatusFilter = 'all' | 'upcoming' | 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const SPECIALTIES = [
  {
    name: 'Cardiology',
    badge: 'Primary Cardiovascular Care',
    desc: 'Dedicated to the prevention, diagnosis, and treatment of heart disease, hypertension, arrhythmia, and vascular conditions.',
    icon: HeartPulse,
    tone: 'coral',
    services: [
      'Electrocardiogram (ECG)',
      'Hypertension Management',
      'Lipid & Cholesterol Screening',
      'Cardiovascular Risk Assessment',
    ],
    staffSummary: '3 Specialists (Dr. Laylo Sharipova & Team)',
  },
  {
    name: 'Family Medicine',
    badge: 'Comprehensive Care',
    desc: 'Your primary medical home for everyday wellness, acute illness triage, chronic condition management, and health screenings.',
    icon: Stethoscope,
    tone: 'mint',
    services: [
      'Annual Physical & Check-ups',
      'Chronic Disease Management',
      'Acute Illness Treatment',
      'Preventive Screenings & Labs',
    ],
    staffSummary: '4 Specialists (Dr. Jamshed Ismoilov & Team)',
  },
  {
    name: 'Dermatology',
    badge: 'Skin, Hair & Nails',
    desc: 'Expert care for chronic skin conditions, rashes, eczema, psoriasis, acne, and proactive skin cancer screenings.',
    icon: Sparkles,
    tone: 'amber',
    services: [
      'Skin Cancer Screenings',
      'Acne & Rosacea Management',
      'Eczema & Psoriasis Care',
      'Biopsy & Minor Lesion Removal',
    ],
    staffSummary: '2 Specialists (Dr. Nilufar Davlatova & Team)',
  },
  {
    name: 'Pediatrics',
    badge: 'Infant to Adolescent Care',
    desc: 'Gentle, expert medical care focusing on child physical, emotional, and behavioral development from infancy through adolescence.',
    icon: ShieldCheck,
    tone: 'teal',
    services: [
      'Well-Child Check-ups',
      'Developmental Milestones',
      'Childhood Immunization',
      'Pediatric Acute Illness Care',
    ],
    staffSummary: '2 Specialists (Dr. Nilufar Davlatova & Team)',
  },
] as const;

const BOOKING_STEPS = [
  {
    step: '1',
    title: 'Choose Specialty & Time',
    desc: 'Filter by preferred time window, doctor, or visit reason with real-time slot checks.',
  },
  {
    step: '2',
    title: 'Create Patient Account',
    desc: 'Sign up in seconds or sign in to keep your contact details and visit history ready.',
  },
  {
    step: '3',
    title: 'Confirm & Track Visit',
    desc: 'See upcoming, confirmed, completed, or cancelled visits clearly in one place.',
  },
] as const;

const DETAILED_STEPS = [
  {
    num: '01',
    title: 'Choose Specialty & Doctor',
    desc: 'Select a clinical department (Cardiology, Family Medicine, Dermatology, Pediatrics) or search by doctor name and visit need.',
    bullets: ['Verified specialist profiles', 'Clear department focus', 'Direct slot selection'],
    icon: Search,
  },
  {
    num: '02',
    title: 'Select an Available Slot',
    desc: 'Pick an open 20 or 30-minute window synchronized to the clinic timezone without overlapping bookings.',
    bullets: ['Conflict-free slot checking', 'Morning & afternoon times', 'Asia/Dushanbe schedule'],
    icon: Clock3,
  },
  {
    num: '03',
    title: 'Register or Sign In',
    desc: 'Create a patient account with your name, email, phone, and password—or sign in to an existing account.',
    bullets: ['12+ character password guard', 'Patient profile linkage', 'Fast portal sign-in'],
    icon: Users,
  },
  {
    num: '04',
    title: 'Track & Attend Your Visit',
    desc: 'Follow your booking code (APT-XXXXX) and status across scheduled, confirmed, completed, or cancelled visits.',
    bullets: ['Instant APT booking code', 'Live status filter pills', 'Clear visit history'],
    icon: CheckCircle2,
  },
] as const;

const HIW_FAQS = [
  {
    q: 'Can I cancel or update a scheduled visit?',
    a: 'Yes. Patients and clinic staff can manage appointment statuses in the workspace according to role permissions.',
  },
  {
    q: 'What time zone are appointment slots in?',
    a: 'All clinic schedules and appointment times operate in Asia/Dushanbe.',
  },
  {
    q: 'How early should I arrive for my appointment?',
    a: 'Arriving 10–15 minutes before your selected slot time helps check-in run smoothly.',
  },
  {
    q: 'Is creating a patient account free?',
    a: 'Yes. Registering a patient account on CarePoint is free and takes under a minute.',
  },
] as const;

const ABOUT_PILLARS = [
  {
    title: 'Clinical Excellence',
    desc: 'Evidence-based care across cardiology, family medicine, dermatology, and pediatrics.',
  },
  {
    title: 'Patient Dignity',
    desc: 'Clear visit expectations, transparent schedules, and attentive follow-through.',
  },
  {
    title: 'Calm Coordination',
    desc: 'Real-time slot availability that keeps clinic teams and patients aligned.',
  },
] as const;

const ABOUT_METRICS = [
  { value: '4 Core', label: 'Clinical Departments' },
  { value: 'Asia/Dushanbe', label: 'Synchronized Clinic Timezone' },
  { value: '20–30 min', label: 'Structured Appointment Slots' },
  { value: 'Live Portal', label: 'Instant Booking & Status Tracking' },
] as const;

const LEADERSHIP_PROFILES = [
  {
    initials: 'LS',
    name: 'Dr. Laylo Sharipova',
    role: 'Cardiology Lead · 14 Years Experience',
    bio: 'Leads preventive cardiovascular care, blood pressure management, and outpatient diagnostic follow-ups.',
  },
  {
    initials: 'JI',
    name: 'Dr. Jamshed Ismoilov',
    role: 'Family Medicine Lead · 12 Years Experience',
    bio: 'Coordinates primary care check-ups, acute visit triage, and long-term wellness plans for adults.',
  },
  {
    initials: 'ND',
    name: 'Dr. Nilufar Davlatova',
    role: 'Dermatology & Pediatric Care · 9 Years Experience',
    bio: 'Provides specialized dermatologic evaluations alongside family-focused pediatric consultations.',
  },
] as const;

const MORNING_SLOTS = ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM'] as const;
const AFTERNOON_SLOTS = ['01:30 PM', '02:00 PM', '03:00 PM'] as const;

const FEATURED_DOCTORS: DoctorDirectoryEntry[] = [
  {
    doctor_id: 1,
    name: 'Dr. Laylo Sharipova',
    initials: 'LS',
    specialty: 'Cardiology',
    sublabel: 'Cardiology · Primary Specialist',
    rating: '4.9',
    reviews: 184,
    experience: '14 years',
    license: 'LIC-CARD-01',
    windowLabel: 'Available Today · Mon–Wed–Fri · 30 min slots',
    availabilityBucket: 'today',
    languages: 'Tajik, Russian, English',
    bio: 'Focuses on hypertension care, preventive cardiovascular screening, and outpatient follow-ups.',
    sampleSlots: ['09:00 AM', '09:30 AM', '10:00 AM', '11:30 AM'],
  },
  {
    doctor_id: 2,
    name: 'Dr. Jamshed Ismoilov',
    initials: 'JI',
    specialty: 'Family Medicine',
    sublabel: 'Family Medicine · Primary Care',
    rating: '4.8',
    reviews: 142,
    experience: '12 years',
    license: 'LIC-FAM-02',
    windowLabel: 'Available Today · Mon–Tue–Thu · 30 min slots',
    availabilityBucket: 'today',
    languages: 'Tajik, Russian',
    bio: 'Provides comprehensive adult check-ups, acute symptom triage, and ongoing wellness plans.',
    sampleSlots: ['10:00 AM', '10:30 AM', '11:00 AM', '01:30 PM'],
  },
  {
    doctor_id: 3,
    name: 'Dr. Nilufar Davlatova',
    initials: 'ND',
    specialty: 'Dermatology',
    sublabel: 'Dermatology & Skin Care',
    rating: '4.9',
    reviews: 96,
    experience: '9 years',
    license: 'LIC-DERM-03',
    windowLabel: 'Available Tomorrow · Tue–Thu · 20 min slots',
    availabilityBucket: 'tomorrow',
    languages: 'Tajik, English',
    bio: 'Evaluates skin conditions, allergic rashes, and routine dermatologic follow-ups.',
    sampleSlots: ['09:20 AM', '09:40 AM', '10:00 AM', '10:20 AM'],
  },
  {
    doctor_id: 4,
    name: 'Dr. Rustam Karimov',
    initials: 'RK',
    specialty: 'Pediatrics',
    sublabel: 'Pediatrics · Child Health',
    rating: '4.9',
    reviews: 128,
    experience: '11 years',
    license: 'LIC-PED-04',
    windowLabel: 'Available This Week · Wed–Sat · 30 min slots',
    availabilityBucket: 'week',
    languages: 'Tajik, Russian, English',
    bio: 'Supports infant growth checks, school health visits, and family-centered pediatric care.',
    sampleSlots: ['09:00 AM', '10:30 AM', '02:00 PM', '03:00 PM'],
  },
];

export default function App() {
  const [section, setSection] = useState<'Overview' | 'Appointments' | 'Patients' | 'Doctors'>('Overview');
  const [authenticated, setAuthenticated] = useState(Boolean(authToken));
  type AuthUser = {
    user_id?: number;
    email: string;
    role: string;
    full_name?: string | null;
    phone?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    date_of_birth?: string | null;
    license_number?: string | null;
    patient_id?: number | null;
    doctor_id?: number | null;
    is_active?: boolean;
    created_at?: string;
  };
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [publicView, setPublicView] = useState<
    'home' | 'doctors' | 'specialties' | 'how-it-works' | 'about' | 'contact' | 'book' | 'login' | 'signup'
  >('home');
  const [activeHiwStep, setActiveHiwStep] = useState<string>('01');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [homeTimeWindow, setHomeTimeWindow] = useState('any');
  const [homeSearch, setHomeSearch] = useState('');

  // Dedicated Book an Appointment state
  const [bookSpecialty, setBookSpecialty] = useState<string>('Family Medicine');
  const [bookDoctorId, setBookDoctorId] = useState<number>(2);
  const [bookDate, setBookDate] = useState<string>(localDate());
  const [bookTimeChip, setBookTimeChip] = useState<string>('10:00 AM');
  const [bookPatientName, setBookPatientName] = useState<string>('');
  const [bookPatientEmail, setBookPatientEmail] = useState<string>('');
  const [bookPatientPhone, setBookPatientPhone] = useState<string>('');
  const [bookReason, setBookReason] = useState<string>('');
  const [bookSubmitting, setBookSubmitting] = useState<boolean>(false);
  const [bookConfirmation, setBookConfirmation] = useState<{
    code: string;
    doctorName: string;
    specialty: string;
    date: string;
    time: string;
    patientName: string;
  } | null>(null);

  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    topic: 'General Inquiry / Appointment Help',
    message: '',
    existingPatient: false,
  });
  const [contactSent, setContactSent] = useState('');

  const [docSearch, setDocSearch] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('All');
  const [docAvailability, setDocAvailability] = useState<'all' | 'today' | 'tomorrow' | 'week'>('all');
  const [docSort, setDocSort] = useState<'availability' | 'name'>('availability');
  const [selectedDoctorProfile, setSelectedDoctorProfile] = useState<DoctorDirectoryEntry | null>(null);

  const [specSearch, setSpecSearch] = useState('');
  const [specFilter, setSpecFilter] = useState<
    'all' | 'Cardiology' | 'Family Medicine' | 'Dermatology' | 'Pediatrics'
  >('all');

  const [signup, setSignup] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
  });
  const [signupError, setSignupError] = useState('');
  const [signupBusy, setSignupBusy] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [authInfoNote, setAuthInfoNote] = useState('');

  type Department = { department_id: number; name: string; description: string | null; doctor_count: number };
  type ClinicNotification = { notification_id: number; appointment_id: number | null; title: string; message: string; notification_type: string; is_read: boolean; created_at: string };
  type ClinicUser = { user_id: number; email: string; role: string; is_active: boolean; created_at: string; full_name?: string | null; phone?: string | null };
  type ReportSummary = {
    generated_at: string; timezone: string; total_patients: number; active_doctors: number;
    total_appointments: number; today_appointments: number; upcoming_appointments: number;
    completed_appointments: number; cancelled_appointments: number;
    status_breakdown: Record<string, number>;
    appointments_last_7_days: Array<{ date: string; total: number }>;
  };
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [clinicUsers, setClinicUsers] = useState<ClinicUser[]>([]);
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [notifications, setNotifications] = useState<ClinicNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [departmentForm, setDepartmentForm] = useState({ name: '', description: '' });
  const [editingDepartmentId, setEditingDepartmentId] = useState<number | null>(null);
  const [editingDepartmentForm, setEditingDepartmentForm] = useState({ name: '', description: '' });
  const [newAccountForm, setNewAccountForm] = useState({ email: '', password: '', role: 'receptionist', full_name: '', phone: '', patient_id: '', doctor_id: '' });
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [editPatientForm, setEditPatientForm] = useState({ first_name: '', last_name: '', phone: '', email: '', date_of_birth: '' });
  const [departmentSelections, setDepartmentSelections] = useState<Record<number, number[]>>({});
  const [primaryDepartmentSelections, setPrimaryDepartmentSelections] = useState<Record<number, number | ''>>({});
  const [patientQuery, setPatientQuery] = useState('');
  const [apptQuery, setApptQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const [patientForm, setPatientForm] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    date_of_birth: '',
  });
  const [doctorId, setDoctorId] = useState('');
  const [patientId, setPatientId] = useState('');
  const [bookingDate, setBookingDate] = useState(localDate());
  const [bookingDepartmentId, setBookingDepartmentId] = useState<number | ''>('');
  const [bookingDoctorSearch, setBookingDoctorSearch] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotStart, setSlotStart] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const directoryDoctors = useMemo<DoctorDirectoryEntry[]>(() => {
    return doctors.filter((doc) => doc.is_active).map((doc) => {
      const fullName = `Dr. ${doc.first_name} ${doc.last_name}`.trim();
      const initials = `${doc.first_name?.[0] || 'D'}${doc.last_name?.[0] || 'R'}`.toUpperCase();
      const specialty = doc.departments?.[0] || 'General Practice';
      const departmentLabel = doc.departments?.join(' · ') || 'General clinic care';
      return {
        doctor_id: doc.doctor_id,
        name: fullName,
        initials,
        specialty,
        sublabel: departmentLabel,
        rating: 'Not rated',
        reviews: 0,
        experience: 'Not provided',
        license: doc.license_number || 'Clinic roster',
        windowLabel: 'Live availability shown during booking',
        availabilityBucket: 'week',
        languages: 'Please confirm with the clinic',
        bio: `Clinic physician in ${departmentLabel.toLowerCase()}.`,
        sampleSlots: [],
      };
    });
  }, [doctors]);

  const selectedBookDoctor = useMemo(
    () => directoryDoctors.find((d) => d.doctor_id === bookDoctorId) || directoryDoctors[0],
    [directoryDoctors, bookDoctorId]
  );

  const availableSpecialties = useMemo(
    () => Array.from(new Set(directoryDoctors.map((doctor) => doctor.specialty))).sort(),
    [directoryDoctors]
  );

  const filteredDirectoryDoctors = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    const list = directoryDoctors.filter((d) => {
      if (docSpecialty !== 'All' && d.specialty !== docSpecialty) return false;
      if (docAvailability !== 'all') {
        if (docAvailability === 'today' && d.availabilityBucket !== 'today') return false;
        if (docAvailability === 'tomorrow' && !['today', 'tomorrow'].includes(d.availabilityBucket))
          return false;
      }
      if (!q) return true;
      return `${d.name} ${d.specialty} ${d.sublabel} ${d.bio} ${d.languages}`
        .toLowerCase()
        .includes(q);
    });
    if (docSort === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [directoryDoctors, docSearch, docSpecialty, docAvailability, docSort]);

  const filteredSpecialties = useMemo(() => {
    const q = specSearch.trim().toLowerCase();
    return SPECIALTIES.filter((s) => {
      if (specFilter !== 'all' && s.name !== specFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.badge} ${s.desc} ${s.services.join(' ')}`.toLowerCase().includes(q);
    });
  }, [specSearch, specFilter]);

  async function load() {
    setLoading(true);
    try {
      const responses = await Promise.all([
        apiFetch(`${API}/doctors`),
        apiFetch(`${API}/patients`),
        apiFetch(`${API}/appointments`),
      ]);
      if (responses.some((r) => !r.ok)) {
        throw new Error('Could not load clinic records. Verify FastAPI and PostgreSQL are running.');
      }
      const [d, p, a] = await Promise.all(responses.map((r) => r.json()));
      setDoctors(d);
      setPatients(p);
      setAppointments(a);
      setDepartmentSelections(Object.fromEntries(d.map((doc: Doctor) => [doc.doctor_id, doc.department_ids || []])));
      setPrimaryDepartmentSelections(Object.fromEntries(d.map((doc: Doctor) => [doc.doctor_id, doc.primary_department_id ?? ''])));
      if (!doctorId && d.length) setDoctorId(String(d[0].doctor_id));
      if (!patientId && p.length) setPatientId(String(p[0].patient_id));
      setNotice('');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Connection error');
    } finally {
      setLoading(false);
    }
  }

  async function loadStaffResources() {
    if (!currentUser) return;
    const notificationResponse = await apiFetch(`${API}/notifications`);
    if (notificationResponse.ok) {
      const notificationData = await notificationResponse.json();
      setNotifications(notificationData.items || []);
      setUnreadNotificationCount(notificationData.unread_count || 0);
    }
    const departmentResponse = await apiFetch(`${API}/departments`);
    if (departmentResponse.ok) setDepartments(await departmentResponse.json());
    if (currentUser.role === 'patient') return;
    const reportResponse = await apiFetch(`${API}/reports/summary`);
    if (reportResponse.ok) setReportSummary(await reportResponse.json());
    if (currentUser.role === 'admin') {
      const usersResponse = await apiFetch(`${API}/users`);
      if (usersResponse.ok) setClinicUsers(await usersResponse.json());
    } else {
      setClinicUsers([]);
    }
  }

  async function markNotificationRead(notificationId: number) {
    try {
      const response = await apiFetch(`${API}/notifications/${notificationId}/read`, { method: 'PATCH' });
      if (!response.ok) return;
      const wasUnread = notifications.some((item) => item.notification_id === notificationId && !item.is_read);
      setNotifications((items) => items.map((item) => item.notification_id === notificationId ? { ...item, is_read: true } : item));
      if (wasUnread) setUnreadNotificationCount((count) => Math.max(0, count - 1));
    } catch {
      setNotice('Could not update notification status.');
    }
  }

  async function markAllNotificationsRead() {
    try {
      const response = await apiFetch(`${API}/notifications/read-all`, { method: 'PATCH' });
      if (!response.ok) throw new Error('Could not mark notifications as read');
      setNotifications((items) => items.map((item) => ({ ...item, is_read: true })));
      setUnreadNotificationCount(0);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Notification update failed');
    }
  }

  useEffect(() => {
    if (currentUser) {
      void loadStaffResources().catch(() => setNotice('Some account data could not be loaded.'));
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    const refreshNotifications = async () => {
      try {
        const response = await apiFetch(`${API}/notifications`);
        if (!response.ok) return;
        const data = await response.json();
        setNotifications(data.items || []);
        setUnreadNotificationCount(data.unread_count || 0);
      } catch {
        // A temporary network issue should not interrupt the active workspace.
      }
    };
    const intervalId = window.setInterval(() => {
      if (!document.hidden) void refreshNotifications();
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [currentUser]);

  useEffect(() => {
    if (!authenticated) return;
    apiFetch(`${API}/auth/me`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setCurrentUser)
      .catch(() => {
        authToken = '';
        localStorage.removeItem('carepoint_token');
        setAuthenticated(false);
      });
  }, [authenticated]);

  useEffect(() => {
    if (authenticated) void load();
  }, [authenticated]);

  useEffect(() => {
    if (bookingDepartmentId !== '' || !doctorId || !departments.length) return;
    const selectedDoctor = doctors.find((doctor) => String(doctor.doctor_id) === String(doctorId));
    if (!selectedDoctor) return;
    const assignedDepartment = departments.find((department) => department.department_id === selectedDoctor.primary_department_id)
      || departments.find((department) => selectedDoctor.department_ids?.includes(department.department_id) || selectedDoctor.departments?.includes(department.name));
    if (assignedDepartment) setBookingDepartmentId(assignedDepartment.department_id);
  }, [bookingDepartmentId, doctorId, departments, doctors]);

  useEffect(() => {
    if (!authenticated || !doctorId || !bookingDate) {
      setSlots([]);
      return;
    }
    let active = true;
    apiFetch(`${API}/appointments/available-slots?doctor_id=${doctorId}&appointment_date=${bookingDate}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Could not load available slots');
        return r.json();
      })
      .then((data: Slot[]) => {
        if (active) {
          setSlots(data);
          setSlotStart('');
        }
      })
      .catch((e) => {
        if (active) {
          setSlots([]);
          setNotice(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [authenticated, doctorId, bookingDate]);

  const filteredPatients = useMemo(
    () =>
      patients.filter((p) =>
        `${p.first_name} ${p.last_name} ${p.phone} ${p.email ?? ''}`
          .toLowerCase()
          .includes(patientQuery.toLowerCase())
      ),
    [patients, patientQuery]
  );

  const upcoming = useMemo(
    () =>
      appointments.filter(
        (a) => new Date(a.start_at) >= new Date() && ['scheduled', 'confirmed'].includes(a.status)
      ),
    [appointments]
  );

  const filteredAppointments = useMemo(() => {
    const pm = new Map(patients.map((p) => [p.patient_id, p]));
    const dm = new Map(doctors.map((d) => [d.doctor_id, d]));
    return appointments.filter((a) => {
      if (statusFilter === 'upcoming') {
        if (!(new Date(a.start_at) >= new Date() && ['scheduled', 'confirmed'].includes(a.status))) {
          return false;
        }
      } else if (statusFilter !== 'all' && a.status !== statusFilter) {
        return false;
      }

      if (!apptQuery.trim()) return true;
      const p = pm.get(a.patient_id);
      const d = dm.get(a.doctor_id);
      const code = `APT-${String(a.appointment_id).padStart(5, '0')}`;
      const haystack = `${code} ${p?.first_name ?? ''} ${p?.last_name ?? ''} ${d?.first_name ?? ''} ${d?.last_name ?? ''} ${a.reason ?? ''} ${a.status}`
        .toLowerCase();
      return haystack.includes(apptQuery.toLowerCase());
    });
  }, [appointments, patients, doctors, statusFilter, apptQuery]);

  const stats = [
    ['Total patients', patients.length, Users],
    ['Active doctors', doctors.length, Stethoscope],
    ['Total appointments', appointments.length, CalendarDays],
    ['Upcoming visits', upcoming.length, Clock3],
  ] as const;

  function handleHomeSearch(e: FormEvent) {
    e.preventDefault();
    const windowLabel =
      homeTimeWindow === 'morning'
        ? 'Morning'
        : homeTimeWindow === 'afternoon'
          ? 'Afternoon'
          : homeTimeWindow === 'evening'
            ? 'Late Afternoon'
            : 'Any Time';
    setDocSearch(homeSearch.trim());
    if (windowLabel !== 'Any Time') {
      setReason(`${homeSearch.trim() || 'Consultation'} · ${windowLabel} slot`.trim());
    } else if (homeSearch.trim()) {
      setReason(homeSearch.trim());
    }
    setPublicView('doctors');
  }

  function startDoctorBooking(docEntry: { doctor_id: number; specialty: string }, slotLabel?: string) {
    setBookSpecialty(docEntry.specialty);
    setBookDoctorId(docEntry.doctor_id);
    if (slotLabel) setBookTimeChip(slotLabel);
    setBookConfirmation(null);
    if (authenticated) {
      setDoctorId(String(docEntry.doctor_id));
      setReason(slotLabel ? `${docEntry.specialty} (${slotLabel})` : docEntry.specialty);
      setSection('Appointments');
    } else {
      setPublicView('book');
    }
  }

  function selectBookSpecialty(specName: string) {
    setBookSpecialty(specName);
    const match = directoryDoctors.find((d) => d.specialty === specName);
    if (match) setBookDoctorId(match.doctor_id);
  }

  async function submitPublicBooking(e: FormEvent) {
    e.preventDefault();
    setBookError('');
    const chosenSlot = publicSlots.find((s) => s.start_at === publicSlotStart);
    if (!chosenSlot) {
      setBookError('Please select an open appointment time slot for this doctor and date.');
      return;
    }
    const emailClean = bookPatientEmail.trim().toLowerCase();
    if (!emailClean || !bookPassword) {
      setBookError('Enter your email and password to confirm your appointment.');
      return;
    }
    setBookSubmitting(true);
    try {
      if (publicCheckoutMode === 'register') {
        if (bookPassword.length < 12) {
          throw new Error('Use a password with at least 12 characters to create your patient account.');
        }
        const cleanName = bookPatientName.trim() || 'Patient';
        const [firstPart, ...restParts] = cleanName.split(/\s+/);
        const lastPart = restParts.join(' ') || 'Member';
        const res = await fetch(`${API}/auth/register-and-book`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            first_name: firstPart,
            last_name: lastPart,
            email: emailClean,
            phone: bookPatientPhone.trim() || '+992000000000',
            password: bookPassword,
            doctor_id: Number(bookDoctorId),
            start_at: chosenSlot.start_at,
            end_at: chosenSlot.end_at,
            reason: bookReason.trim() || `${bookSpecialty} consultation`,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Could not complete registration and booking');
        authToken = data.access_token;
        localStorage.setItem('carepoint_token', authToken);
        setCurrentUser(data.user);
        if (data.user?.patient_id) setPatientId(String(data.user.patient_id));
        setBookPassword('');
        setAuthenticated(true);
        setPatientTab('My Visits');
        setNotice(`Welcome! Appointment APT-${String(data.appointment.appointment_id).padStart(5, '0')} is confirmed.`);
      } else {
        const loginRes = await fetch(`${API}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailClean, password: bookPassword }),
        });
        const loginData = await loginRes.json();
        if (!loginRes.ok) throw new Error(loginData.detail || 'Invalid email or password');
        if (loginData.user?.role !== 'patient' || !loginData.user?.patient_id) {
          throw new Error('Please sign in with a patient account to book a patient visit.');
        }
        authToken = loginData.access_token;
        localStorage.setItem('carepoint_token', authToken);

        const apptRes = await apiFetch(`${API}/appointments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patient_id: Number(loginData.user.patient_id),
            doctor_id: Number(bookDoctorId),
            start_at: chosenSlot.start_at,
            end_at: chosenSlot.end_at,
            reason: bookReason.trim() || `${bookSpecialty} consultation`,
          }),
        });
        const apptData = await apptRes.json();
        if (!apptRes.ok) throw new Error(apptData.detail || 'Could not book selected slot');

        setCurrentUser(loginData.user);
        setPatientId(String(loginData.user.patient_id));
        setBookPassword('');
        setAuthenticated(true);
        setPatientTab('My Visits');
        setNotice(`Appointment APT-${String(apptData.appointment_id).padStart(5, '0')} booked to your account.`);
      }
    } catch (err) {
      setBookError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setBookSubmitting(false);
    }
  }

  function submitContact(e: FormEvent) {
    e.preventDefault();
    setContactSent(
      `Inquiry prepared for ${contactForm.topic}. Our coordination desk in Dushanbe responds during clinic hours (Asia/Dushanbe).`
    );
    setContactForm({
      name: '',
      email: '',
      phone: '',
      topic: 'General Inquiry / Appointment Help',
      message: '',
      existingPatient: false,
    });
  }

  async function submitPatient(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const response = await apiFetch(`${API}/patients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...patientForm,
          email: patientForm.email || null,
          date_of_birth: patientForm.date_of_birth || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not register patient');
      setPatientForm({ first_name: '', last_name: '', phone: '', email: '', date_of_birth: '' });
      await load();
      setPatientId(String(data.patient_id));
      setNotice(`Patient ${data.first_name} ${data.last_name} registered.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Patient registration failed');
    } finally {
      setSaving(false);
    }
  }

  async function submitPatientUpdate(e: FormEvent) {
    e.preventDefault();
    if (!editingPatient) return;
    try {
      const response = await apiFetch(`${API}/patients/${editingPatient.patient_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: editPatientForm.first_name.trim(),
          last_name: editPatientForm.last_name.trim(),
          phone: editPatientForm.phone.trim(),
          email: editPatientForm.email.trim() || null,
          date_of_birth: editPatientForm.date_of_birth || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not update patient');
      setEditingPatient(null);
      await load();
      setNotice(`Patient ${data.first_name} ${data.last_name} updated.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Patient update failed');
    }
  }

  async function submitDepartment(e: FormEvent) {
    e.preventDefault();
    try {
      const response = await apiFetch(`${API}/departments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: departmentForm.name.trim(), description: departmentForm.description.trim() || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not create department');
      setDepartmentForm({ name: '', description: '' });
      await loadStaffResources();
      setNotice(`Department ${data.name} created.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Department creation failed');
    }
  }

  async function saveDepartmentEdit(e: FormEvent) {
    e.preventDefault();
    if (editingDepartmentId === null) return;
    try {
      const response = await apiFetch(`${API}/departments/${editingDepartmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editingDepartmentForm.name.trim(), description: editingDepartmentForm.description.trim() || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not update department');
      setEditingDepartmentId(null);
      await loadStaffResources();
      setNotice(`Department ${data.name} updated.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Department update failed');
    }
  }

  async function deleteDepartment(departmentId: number) {
    if (!window.confirm('Delete this department? Doctors assigned to it must be reassigned first.')) return;
    try {
      const response = await apiFetch(`${API}/departments/${departmentId}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || 'Could not delete department');
      }
      await loadStaffResources();
      await load();
      setNotice('Department deleted.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Department deletion failed');
    }
  }

  async function saveDoctorDepartments(doctorIdValue: number) {
    const departmentIds = departmentSelections[doctorIdValue] || [];
    const primary = primaryDepartmentSelections[doctorIdValue];
    try {
      const response = await apiFetch(`${API}/doctors/${doctorIdValue}/departments`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          department_ids: departmentIds,
          primary_department_id: primary === '' || primary === undefined ? null : primary,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not update department assignments');
      await load();
      await loadStaffResources();
      setNotice('Doctor department assignments saved.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Department assignment failed');
    }
  }

  async function exportAppointmentsCsv() {
    try {
      const response = await apiFetch(`${API}/reports/appointments.csv`);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || 'Could not export appointments');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'carepoint-appointments.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice('Appointment report exported.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Report export failed');
    }
  }

  async function createClinicUser(e: FormEvent) {
    e.preventDefault();
    try {
      const response = await apiFetch(`${API}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newAccountForm.email.trim(),
          password: newAccountForm.password,
          role: newAccountForm.role,
          full_name: ['admin', 'receptionist'].includes(newAccountForm.role) ? newAccountForm.full_name.trim() : null,
          phone: ['admin', 'receptionist'].includes(newAccountForm.role) ? newAccountForm.phone.trim() || null : null,
          patient_id: newAccountForm.role === 'patient' ? Number(newAccountForm.patient_id) : null,
          doctor_id: newAccountForm.role === 'doctor' ? Number(newAccountForm.doctor_id) : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not create account');
      setNewAccountForm({ email: '', password: '', role: 'receptionist', full_name: '', phone: '', patient_id: '', doctor_id: '' });
      await loadStaffResources();
      setNotice(`Account for ${data.email} created.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Account creation failed');
    }
  }

  async function toggleClinicUser(user: ClinicUser) {
    try {
      const response = await apiFetch(`${API}/users/${user.user_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not update account');
      await loadStaffResources();
      setNotice(`${data.email} is now ${data.is_active ? 'active' : 'inactive'}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Account update failed');
    }
  }

  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    const selected = slots.find((s) => s.start_at === slotStart);
    if (!selected) {
      setNotice('Select an available time slot first.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch(`${API}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: Number(patientId),
          doctor_id: Number(doctorId),
          start_at: selected.start_at,
          end_at: selected.end_at,
          reason: reason || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Booking failed');
      setReason('');
      setSlotStart('');
      await load();
      setNotice(`Appointment APT-${String(data.appointment_id).padStart(5, '0')} booked.`);
      const responseSlots = await apiFetch(
        `${API}/appointments/available-slots?doctor_id=${doctorId}&appointment_date=${bookingDate}`
      );
      if (responseSlots.ok) setSlots(await responseSlots.json());
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Booking failed');
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(id: number, status: string) {
    try {
      const response = await apiFetch(`${API}/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Status update failed');
      await load();
      setNotice(`APT-${String(id).padStart(5, '0')} marked as ${status.replace('_', ' ')}.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Status update failed');
    }
  }

  async function login(e: FormEvent) {
    e.preventDefault();
    setLoginError('');
    try {
      const response = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Login failed');
      authToken = data.access_token;
      localStorage.setItem('carepoint_token', authToken);
      setCurrentUser(data.user);
      setLoginPassword('');
      setAuthenticated(true);
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : 'Login failed');
    }
  }

  async function registerPatient(e: FormEvent) {
    e.preventDefault();
    setSignupError('');
    if (signup.password.length < 12) {
      setSignupError('Use a password with at least 12 characters.');
      return;
    }
    if (signup.password !== signup.confirm) {
      setSignupError('The passwords do not match.');
      return;
    }
    setSignupBusy(true);
    try {
      const response = await fetch(`${API}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: signup.first_name,
          last_name: signup.last_name,
          email: signup.email,
          phone: signup.phone,
          password: signup.password,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Registration failed');
      authToken = data.access_token;
      localStorage.setItem('carepoint_token', authToken);
      setCurrentUser(data.user);
      setAuthenticated(true);
    } catch (e) {
      setSignupError(e instanceof Error ? e.message : 'Registration failed');
    } finally {
      setSignupBusy(false);
    }
  }

  function logout() {
    authToken = '';
    localStorage.removeItem('carepoint_token');
    setCurrentUser(null);
    setAuthenticated(false);
    setDoctors([]);
    setPatients([]);
    setAppointments([]);
    setNotifications([]);
    setUnreadNotificationCount(0);
    setNotificationsOpen(false);
  }


  type AvailabilityWindow = {
    availability_id: number;
    doctor_id: number;
    day_of_week: number;
    start_time: string;
    end_time: string;
    slot_minutes: number;
    is_active: boolean;
  };

  const [publicSlots, setPublicSlots] = useState<Slot[]>([]);
  const [publicSlotStart, setPublicSlotStart] = useState<string>('');
  const [publicCheckoutMode, setPublicCheckoutMode] = useState<'register' | 'login'>('register');
  const [bookPassword, setBookPassword] = useState<string>('');
  const [bookError, setBookError] = useState<string>('');

  const [communicationAppointmentId, setCommunicationAppointmentId] = useState<number | null>(null);
  const [patientTab, setPatientTab] = useState<'Overview' | 'Book Visit' | 'My Visits' | 'Doctors' | 'Communications' | 'Profile' | 'Notifications'>('Overview');
  const [adminTab, setAdminTab] = useState<'Overview' | 'Appointments' | 'Book Visit' | 'Patients' | 'Doctors' | 'Departments' | 'Users' | 'Reports' | 'Communications' | 'Profile'>('Overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [profileEditing, setProfileEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    date_of_birth: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileImageUrl, setProfileImageUrl] = useState('');
  const [profileImageBusy, setProfileImageBusy] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [passwordBusy, setPasswordBusy] = useState(false);

  const [historyModal, setHistoryModal] = useState<{
    appointmentId: number;
    items: Array<{ history_id: number; old_status: string | null; new_status: string; changed_at: string; changed_by: number | null; change_note: string | null }>;
    loading: boolean;
  } | null>(null);

  const [rescheduleModal, setRescheduleModal] = useState<{
    appointment: Appointment;
    date: string;
    slots: Slot[];
    selectedStart: string;
    reason: string;
    loading: boolean;
    saving: boolean;
  } | null>(null);

  const [visitPassAppt, setVisitPassAppt] = useState<Appointment | null>(null);

  const [newDoctorForm, setNewDoctorForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    license_number: '',
    create_login: false,
    password: '',
    seed_weekday_hours: true,
  });
  const [creatingDoctor, setCreatingDoctor] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [editDoctorForm, setEditDoctorForm] = useState({ first_name: '', last_name: '', email: '', phone: '', license_number: '' });
  const [scheduleDoctor, setScheduleDoctor] = useState<Doctor | null>(null);
  const [scheduleWindows, setScheduleWindows] = useState<AvailabilityWindow[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [newWindowForm, setNewWindowForm] = useState({
    day_of_week: 1,
    start_time: '09:00',
    end_time: '17:00',
    slot_minutes: 30,
  });

  useEffect(() => {
    fetch(`${API}/doctors/public`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list: Doctor[]) => {
        if (Array.isArray(list) && list.length > 0) {
          setDoctors(list);
          setBookDoctorId((prev) => (list.some((d) => d.doctor_id === prev) ? prev : list[0].doctor_id));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (authenticated || !bookDoctorId || !bookDate) return;
    let active = true;
    fetch(`${API}/appointments/public-slots?doctor_id=${bookDoctorId}&appointment_date=${bookDate}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: Slot[]) => {
        if (!active) return;
        setPublicSlots(Array.isArray(data) ? data : []);
        setPublicSlotStart((prev) =>
          Array.isArray(data) && data.some((s) => s.start_at === prev)
            ? prev
            : data?.[0]?.start_at || ''
        );
      })
      .catch(() => {
        if (active) {
          setPublicSlots([]);
          setPublicSlotStart('');
        }
      });
    return () => {
      active = false;
    };
  }, [authenticated, bookDoctorId, bookDate]);

  useEffect(() => {
    if (!currentUser) { setProfileImageUrl(''); return; }
    let active = true;
    apiFetch(`${API}/auth/me/photo`).then(async (response) => {
      if (!response.ok) return null;
      return response.json();
    }).then((data) => {
      if (active) setProfileImageUrl(data ? `data:${data.content_type};base64,${data.image_data}` : '');
    }).catch(() => { if (active) setProfileImageUrl(''); });
    return () => { active = false; };
  }, [currentUser?.user_id]);

  async function handleProfilePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { setNotice('Choose a JPG, PNG, or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setNotice('Profile photos must be 5 MB or smaller.'); return; }
    setProfileImageBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read image'));
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.readAsDataURL(file);
      });
      const response = await apiFetch(`${API}/auth/me/photo`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content_type: file.type, image_data: dataUrl.split(',')[1] }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not upload profile photo');
      setProfileImageUrl(dataUrl);
      setNotice('Profile photo updated successfully.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Profile photo upload failed');
    } finally { setProfileImageBusy(false); }
  }

  async function removeProfilePhoto() {
    setProfileImageBusy(true);
    try {
      const response = await apiFetch(`${API}/auth/me/photo`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not remove profile photo');
      setProfileImageUrl('');
      setNotice('Profile photo removed. Your initials are shown instead.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not remove profile photo');
    } finally { setProfileImageBusy(false); }
  }

  useEffect(() => {
    if (!currentUser) return;
    setProfileForm({
      first_name: currentUser.first_name || '',
      last_name: currentUser.last_name || '',
      phone: currentUser.phone || '',
      date_of_birth: currentUser.date_of_birth || '',
    });
  }, [currentUser]);

  if (!authenticated) {
    return (
      <div className="patient-home">
        <header className="ph-nav">
          <a
            className="ph-brand"
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setMobileNavOpen(false);
              setPublicView('home');
            }}
          >
            <span className="ph-brand-mark">
              <Activity size={20} />
            </span>
            <span className="ph-brand-text">
              <b>CarePoint</b>
              <small>CLINIC & HEALTHCARE</small>
            </span>
          </a>

          <nav className="ph-links" aria-label="Primary navigation">
            {(
              [
                ['home', 'Home', Home],
                ['doctors', 'Find a Doctor', Stethoscope],
                ['specialties', 'Specialties', HeartPulse],
                ['how-it-works', 'How It Works', ListChecks],
                ['about', 'About Us', Building2],
                ['contact', 'Contact', Phone],
              ] as const
            ).map(([viewKey, label, NavIcon]) => (
              <a
                key={viewKey}
                href={`#${viewKey}`}
                className={publicView === viewKey ? 'active' : ''}
                onClick={(e) => {
                  e.preventDefault();
                  setMobileNavOpen(false);
                  setPublicView(viewKey);
                }}
              >
                <span className="ph-nav-icon">
                  <NavIcon size={15} />
                </span>
                <span>{label}</span>
              </a>
            ))}
          </nav>

          <div className="ph-nav-actions">
            {!currentUser ? (
              <>
                <button
                  type="button"
                  className="ph-signin-btn"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setPublicView('login');
                  }}
                >
                  <User size={15} />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  className="ph-register-btn"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setSignupError('');
                    setPublicView('signup');
                  }}
                >
                  <UserPlus size={15} />
                  <span>Register</span>
                </button>
                <button
                  type="button"
                  className="ph-cta-btn"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setBookConfirmation(null);
                    setPublicView('book');
                  }}
                >
                  <CalendarDays size={15} />
                  <span>Book an Appointment</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="ph-cta-btn"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setProfileMenuOpen(false);
                    setBookConfirmation(null);
                    setPublicView('book');
                  }}
                >
                  <CalendarDays size={15} />
                  <span>Book an Appointment</span>
                </button>
                <div className="ph-profile-wrap">
                  <button
                    type="button"
                    className="ph-profile-pill"
                    aria-expanded={profileMenuOpen}
                    onClick={() => setProfileMenuOpen((prev) => !prev)}
                  >
                    <span className="ph-avatar">
                      {profileImageUrl ? <img src={profileImageUrl} alt="" /> : ((currentUser.full_name || currentUser.email || 'CP')
                        .split(/[\s@]+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part: string) => part[0]?.toUpperCase() || '')
                        .join(''))}
                      <span className="ph-avatar-dot" />
                    </span>
                    <span className="ph-profile-name">
                      {currentUser.full_name || currentUser.email.split("@")[0]}
                    </span>
                    <ChevronDown size={15} />
                  </button>

                  {profileMenuOpen && (
                    <div className="ph-profile-menu">
                      <div className="ph-profile-head">
                        <span className="ph-avatar">
                          {((currentUser.full_name || currentUser.email || 'CP')
                            .split(/[\s@]+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((part: string) => part[0]?.toUpperCase() || '')
                            .join(''))}
                        </span>
                        <div className="ph-profile-head-meta">
                          <b>{currentUser.full_name || currentUser.email}</b>
                          <small>{currentUser.role || 'Patient'} Account</small>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="ph-profile-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setPublicView('book');
                        }}
                      >
                        <CalendarDays size={15} />
                        <span>My Appointments</span>
                      </button>

                      <button
                        type="button"
                        className="ph-profile-item"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setPublicView('home');
                        }}
                      >
                        <User size={15} />
                        <span>My Profile</span>
                      </button>

                      <div className="ph-profile-divider" />

                      <button
                        type="button"
                        className="ph-profile-item ph-profile-signout"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void logout();
                        }}
                      >
                        <LogOut size={15} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            className="ph-mobile-toggle"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((prev) => !prev)}
          >
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </header>

        <div className={`ph-mobile-drawer ${mobileNavOpen ? 'open' : ''}`}>
          <div className="ph-mobile-kicker">
            <Activity size={13} /> MENU · PATIENT PORTAL
          </div>

          <div className="ph-mobile-list">
            {(
              [
                ['home', 'Home', Home],
                ['doctors', 'Find a Doctor', Stethoscope],
                ['specialties', 'Specialties', HeartPulse],
                ['how-it-works', 'How It Works', ListChecks],
                ['about', 'About Us', Building2],
                ['contact', 'Contact', Phone],
              ] as const
            ).map(([viewKey, label, NavIcon]) => (
              <button
                type="button"
                key={viewKey}
                className={`ph-mobile-link ${publicView === viewKey ? 'active' : ''}`}
                onClick={() => {
                  setPublicView(viewKey);
                  setMobileNavOpen(false);
                }}
              >
                <span className="ph-mobile-link-left">
                  <NavIcon size={18} />
                  <span>{label}</span>
                </span>
                <span className="ph-mobile-link-right">
                  {publicView === viewKey && <span className="ph-mobile-dot" />}
                  <ChevronRight size={16} />
                </span>
              </button>
            ))}
          </div>

          <div className="ph-mobile-actions-label">Patient Portal & Appointments</div>
          <div className="ph-mobile-actions">
            {!currentUser ? (
              <>
                <button
                  type="button"
                  className="ph-signin-btn"
                  onClick={() => {
                    setPublicView('login');
                    setMobileNavOpen(false);
                  }}
                >
                  <User size={16} />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  className="ph-register-btn"
                  onClick={() => {
                    setSignupError('');
                    setPublicView('signup');
                    setMobileNavOpen(false);
                  }}
                >
                  <UserPlus size={16} />
                  <span>Register</span>
                </button>
                <button
                  type="button"
                  className="ph-cta-btn"
                  onClick={() => {
                    setBookConfirmation(null);
                    setPublicView('book');
                    setMobileNavOpen(false);
                  }}
                >
                  <CalendarDays size={16} />
                  <span>Book an Appointment</span>
                </button>
              </>
            ) : (
              <>
                <div className="ph-mobile-profile-card">
                  <span className="ph-avatar">
                    {((currentUser.full_name || currentUser.email || 'CP')
                      .split(/[\s@]+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part: string) => part[0]?.toUpperCase() || '')
                      .join(''))}
                    <span className="ph-avatar-dot" />
                  </span>
                  <div className="ph-profile-head-meta">
                    <b>{currentUser.full_name || currentUser.email}</b>
                    <small>{currentUser.role || 'Patient'} Account</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="ph-cta-btn"
                  onClick={() => {
                    setBookConfirmation(null);
                    setPublicView('book');
                    setMobileNavOpen(false);
                  }}
                >
                  <CalendarDays size={16} />
                  <span>Book an Appointment</span>
                </button>
                <button
                  type="button"
                  className="ph-signin-btn ph-profile-signout"
                  onClick={() => {
                    setMobileNavOpen(false);
                    void logout();
                  }}
                >
                  <LogOut size={16} />
                  <span>Sign Out</span>
                </button>
              </>
            )}
          </div>

          <div className="ph-mobile-foot">
            Asia/Dushanbe Clinic Timezone · Support +992 (37) 221-08-11
          </div>
        </div>

        {publicView === 'home' ? (
          <main className="cp-home" id="top">
            <section className="cp-hero">
              <div className="cp-hero-photo" aria-hidden="true" />
              <div className="cp-hero-shade" />
              <div className="cp-home-shell cp-hero-grid">
                <div className="cp-hero-copy">
                  <span className="cp-eyebrow">CAREPOINT CLINIC · PATIENT-FIRST CARE</span>
                  <h1>Better healthcare starts with the right <em>appointment.</em></h1>
                  <p>Find a medical department, explore clinic doctors, and book your visit with a simple, secure online experience.</p>
                  <div className="cp-hero-actions">
                    <button className="cp-home-primary" onClick={() => { setBookConfirmation(null); setPublicView('book'); }}>
                      Book an appointment <CalendarDays size={17} />
                    </button>
                    <button className="cp-home-secondary" onClick={() => setPublicView('doctors')}>
                      Explore doctors <ArrowRight size={17} />
                    </button>
                  </div>
                  <div className="cp-trust-points">
                    <span><ShieldCheck size={18}/> Secure patient accounts</span>
                    <span><CalendarDays size={18}/> Convenient scheduling</span>
                    <span><HeartPulse size={18}/> Care in one place</span>
                  </div>
                </div>
                <form className="cp-quick-book" onSubmit={(e) => { e.preventDefault(); setBookConfirmation(null); setPublicView('book'); }}>
                  <div className="cp-quick-title"><span><CalendarDays size={19}/></span><div><b>Quick appointment</b><small>Start booking in a few steps</small></div></div>
                  <label>Medical department
                    <select value={bookSpecialty} onChange={(e) => setBookSpecialty(e.target.value)}>
                      {SPECIALTIES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                    </select>
                  </label>
                  <label>Preferred date
                    <input type="date" min={localDate()} value={bookDate} onChange={(e) => setBookDate(e.target.value)} />
                  </label>
                  <button className="cp-home-primary cp-quick-submit" type="submit">Find an appointment <ArrowRight size={16}/></button>
                  <small className="cp-quick-note">Available times are checked during booking.</small>
                </form>
              </div>
            </section>

            <section className="cp-home-shell cp-departments" id="specialties">
              <div className="cp-section-heading">
                <div><span className="cp-eyebrow">OUR DEPARTMENTS</span><h2>Explore our medical departments</h2><p>Choose the type of care you are looking for.</p></div>
                <button className="cp-text-link" onClick={() => setPublicView('specialties')}>View all departments <ArrowRight size={16}/></button>
              </div>
              <div className="cp-department-grid">
                {SPECIALTIES.map(({name, desc, icon: Icon, tone}) => (
                  <button type="button" className="cp-department-card" key={name} onClick={() => { setDocSpecialty(name); setPublicView('doctors'); }}>
                    <span className={`cp-department-icon ${tone}`}><Icon size={24}/></span>
                    <span className="cp-department-name">{name}</span>
                    <span className="cp-department-desc">{desc}</span>
                    <span className="cp-card-link">Explore doctors <ArrowRight size={14}/></span>
                  </button>
                ))}
              </div>
            </section>

            <section className="cp-benefit-band">
              <div className="cp-home-shell cp-benefit-inner">
                <div className="cp-benefit-title"><span className="cp-eyebrow">WHY CAREPOINT</span><h2>Your health, our priority.</h2></div>
                <div><CalendarDays/><b>Convenient booking</b><small>Choose a suitable visit time.</small></div>
                <div><Users/><b>Doctor information</b><small>Explore clinic specialists.</small></div>
                <div><Bell/><b>Appointment updates</b><small>Stay informed about your visits.</small></div>
                <div><ShieldCheck/><b>Secure access</b><small>Your account in one place.</small></div>
              </div>
            </section>

            <section className="cp-home-shell cp-doctors-section" id="doctors">
              <div className="cp-section-heading">
                <div><span className="cp-eyebrow">MEET THE CLINIC TEAM</span><h2>Find the right doctor for your visit</h2><p>Explore the clinic directory and choose a specialist.</p></div>
                <button className="cp-text-link" onClick={() => setPublicView('doctors')}>Browse doctors <ArrowRight size={16}/></button>
              </div>
              {directoryDoctors.length > 0 ? (
                <div className="cp-doctor-grid">
                  {directoryDoctors.slice(0,4).map((doctor) => (
                    <button type="button" className="cp-doctor-card" key={doctor.doctor_id} onClick={() => { setSelectedDoctorProfile(doctor); setPublicView('doctors'); }}>
                      <span className="cp-doctor-avatar-large">{doctor.initials}</span>
                      <span className="cp-doctor-card-copy"><b>{doctor.name}</b><small>{doctor.sublabel}</small><span>View profile <ArrowRight size={14}/></span></span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="cp-doctor-empty"><Stethoscope size={24}/><div><b>Explore our doctor directory</b><p>View the clinic's available specialists and their departments.</p></div><button className="cp-home-outline" onClick={() => setPublicView('doctors')}>Find a doctor</button></div>
              )}
            </section>

            <section className="cp-home-shell cp-bottom-panels" id="how-it-works">
              <div className="cp-steps-panel">
                <span className="cp-eyebrow">HOW IT WORKS</span><h2>Book your appointment in four steps</h2>
                <div className="cp-step-row">
                  {DETAILED_STEPS.map((step) => <div className="cp-step-item" key={step.num}><span>{step.num}</span><step.icon size={22}/><b>{step.title}</b></div>)}
                </div>
              </div>
              <div className="cp-patient-panel" id="about">
                <span className="cp-eyebrow">YOUR CARE, ORGANIZED</span><h2>One place for your clinic visits.</h2>
                <p>Create a patient account to manage appointments, follow booking updates, and keep your visit history accessible.</p>
                <button className="cp-home-primary" onClick={() => { setSignupError(''); setPublicView('signup'); }}>Create a patient account <ArrowRight size={16}/></button>
              </div>
            </section>

            <footer className="cp-home-footer" id="contact">
              <div className="cp-home-shell cp-footer-grid">
                <div className="cp-footer-brand"><span className="cp-brand-symbol"><HeartPulse size={27}/></span><div><b>CarePoint</b><small>Your Health, Our Priority</small></div></div>
                <div><b>Contact the clinic</b><p><MapPin size={14}/> Rudaki Ave 42, Dushanbe</p><p><Phone size={14}/> +992 (37) 221-08-11</p></div>
                <div><b>Quick links</b><button onClick={() => setPublicView('home')}>Home</button><button onClick={() => setPublicView('specialties')}>Departments</button><button onClick={() => setPublicView('doctors')}>Our doctors</button></div>
                <div><b>Patient portal</b><button onClick={() => setPublicView('login')}>Sign in</button><button onClick={() => { setSignupError(''); setPublicView('signup'); }}>Create account</button><button onClick={() => setPublicView('book')}>Book an appointment</button></div>
              </div>
              <div className="cp-footer-bottom"><div className="cp-home-shell">© {new Date().getFullYear()} CarePoint Clinic. Patient scheduling and care coordination.</div></div>
            </footer>
          </main>
        ) : publicView === 'book' ? (
          <section className="cp-pub-book-section" style={{ maxWidth: 960, margin: '36px auto', padding: '0 20px' }}>
            <div className="cp-card">
              <div className="cp-card-head">
                <div>
                  <span className="cp-eyebrow">REAL-TIME CLINIC RESERVATION · ASIA/DUSHANBE</span>
                  <h2>Book Your Appointment</h2>
                  <p className="cp-muted-text">
                    Select a specialist, choose an open slot in Asia/Dushanbe, and confirm with your CarePoint patient account.
                  </p>
                </div>
                <button type="button" className="cp-btn-outline-sm" onClick={() => setPublicView('home')}>
                  Back to Home
                </button>
              </div>

              {bookError && (
                <div className="cp-notice-banner" style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c', marginBottom: 16 }}>
                  <span>{bookError}</span>
                  <button type="button" onClick={() => setBookError('')}>
                    <X size={15} />
                  </button>
                </div>
              )}

              <form onSubmit={submitPublicBooking} className="cp-booking-form">
                <div className="cp-form-grid-2">
                  <label className="cp-field">
                    <span>Specialist & Department</span>
                    <select
                      value={bookDoctorId}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setBookDoctorId(id);
                        const found = directoryDoctors.find((d) => d.doctor_id === id);
                        if (found) setBookSpecialty(found.specialty);
                      }}
                    >
                      {(doctors.length > 0
                        ? doctors.map((d) => ({
                            id: d.doctor_id,
                            label: `Dr. ${d.first_name} ${d.last_name} — ${
                              directoryDoctors.find((x) => x.doctor_id === d.doctor_id)?.specialty || 'Specialist'
                            }`,
                          }))
                        : directoryDoctors.map((d) => ({
                            id: d.doctor_id,
                            label: `${d.name} — ${d.specialty}`,
                          }))
                      ).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="cp-field">
                    <span>Appointment Date (Asia/Dushanbe)</span>
                    <input
                      type="date"
                      value={bookDate}
                      min={localDate()}
                      onChange={(e) => setBookDate(e.target.value)}
                      required
                    />
                  </label>
                </div>

                <div className="cp-field">
                  <span>Live Available Time Slots ({publicSlots.length} open)</span>
                  {publicSlots.length === 0 ? (
                    <div className="cp-empty-slots">
                      No unbooked slots on {bookDate} for this specialist. Try selecting a weekday (Mon–Fri) or another doctor.
                    </div>
                  ) : (
                    <div className="cp-slot-chips">
                      {publicSlots.map((s) => {
                        const tLabel = new Date(s.start_at).toLocaleTimeString('en-US', {
                          timeZone: 'Asia/Dushanbe',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        const selected = publicSlotStart === s.start_at;
                        return (
                          <button
                            key={s.start_at}
                            type="button"
                            className={`cp-slot-chip ${selected ? 'selected' : ''}`}
                            onClick={() => {
                              setPublicSlotStart(s.start_at);
                              setBookTimeChip(tLabel);
                            }}
                          >
                            <Clock3 size={14} />
                            <span>{tLabel}</span>
                            <small>{s.slot_minutes}m</small>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="cp-filter-pills" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className={`cp-filter-pill ${publicCheckoutMode === 'register' ? 'active' : ''}`}
                    onClick={() => {
                      setPublicCheckoutMode('register');
                      setBookError('');
                    }}
                  >
                    New Patient (Create Account & Book)
                  </button>
                  <button
                    type="button"
                    className={`cp-filter-pill ${publicCheckoutMode === 'login' ? 'active' : ''}`}
                    onClick={() => {
                      setPublicCheckoutMode('login');
                      setBookError('');
                    }}
                  >
                    Existing Patient (Sign In & Book)
                  </button>
                </div>

                {publicCheckoutMode === 'register' && (
                  <div className="cp-form-grid-2">
                    <label className="cp-field">
                      <span>Full Name</span>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Farzona Rahmonova"
                        value={bookPatientName}
                        onChange={(e) => setBookPatientName(e.target.value)}
                      />
                    </label>
                    <label className="cp-field">
                      <span>Phone Number</span>
                      <input
                        type="text"
                        required
                        placeholder="+992 900 123 456"
                        value={bookPatientPhone}
                        onChange={(e) => setBookPatientPhone(e.target.value)}
                      />
                    </label>
                  </div>
                )}

                <div className="cp-form-grid-2">
                  <label className="cp-field">
                    <span>Email Address</span>
                    <input
                      type="email"
                      required
                      placeholder="patient@example.com"
                      value={bookPatientEmail}
                      onChange={(e) => setBookPatientEmail(e.target.value)}
                    />
                  </label>
                  <label className="cp-field">
                    <span>
                      {publicCheckoutMode === 'register'
                        ? 'Create Password (min 12 chars)'
                        : 'Account Password'}
                    </span>
                    <input
                      type="password"
                      required
                      minLength={publicCheckoutMode === 'register' ? 12 : 1}
                      placeholder={publicCheckoutMode === 'register' ? 'At least 12 characters' : 'Enter your password'}
                      value={bookPassword}
                      onChange={(e) => setBookPassword(e.target.value)}
                    />
                  </label>
                </div>

                <label className="cp-field">
                  <span>Reason for Visit (optional)</span>
                  <input
                    type="text"
                    placeholder="Describe your symptoms or consultation goal..."
                    value={bookReason}
                    onChange={(e) => setBookReason(e.target.value)}
                  />
                </label>

                <div className="cp-form-actions">
                  <button
                    type="submit"
                    className="cp-btn-teal"
                    disabled={bookSubmitting || !publicSlotStart}
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      {bookSubmitting
                        ? 'Confirming Reservation...'
                        : publicCheckoutMode === 'register'
                          ? 'Create Account & Confirm Booking'
                          : 'Sign In & Confirm Booking'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </section>

        ) : publicView === 'contact' ? (
          <section className="ct-page" id="contact">
            <div className="ct-header">
              <span className="eyebrow">GET IN TOUCH</span>
              <h1>Contact CarePoint Clinic</h1>
              <p>
                Reach our patient coordination desk in Dushanbe for appointment questions,
                department guidance, or account support.
              </p>
            </div>

            <div className="ct-grid">
              <div className="ct-info-card">
                <span className="eyebrow">CLINIC DETAILS</span>
                <h2>Patient Support & Location</h2>
                <p className="ct-info-sub">
                  All scheduling windows and clinic hours operate in <b>Asia/Dushanbe</b>.
                </p>

                <div className="ct-info-list">
                  <div className="ct-info-item">
                    <span className="ct-info-icon">
                      <MapPin size={18} />
                    </span>
                    <div>
                      <b>Clinic Address</b>
                      <span>Rudaki Avenue, Dushanbe, Tajikistan</span>
                    </div>
                  </div>

                  <div className="ct-info-item">
                    <span className="ct-info-icon">
                      <Phone size={18} />
                    </span>
                    <div>
                      <b>Patient Desk Phone</b>
                      <span>+992 (37) 221-08-11 · Mon–Sat (08:30–17:30)</span>
                    </div>
                  </div>

                  <div className="ct-info-item">
                    <span className="ct-info-icon">
                      <Mail size={18} />
                    </span>
                    <div>
                      <b>Support & Scheduling Email</b>
                      <span>care@carepoint.clinic · appointments@carepoint.clinic</span>
                    </div>
                  </div>
                </div>

                <div className="ct-hours-box">
                  <b>Clinic Operating Hours (Asia/Dushanbe)</b>
                  <div className="ct-hours-row">
                    <span>Monday – Friday</span>
                    <b>08:30 – 17:30</b>
                  </div>
                  <div className="ct-hours-row">
                    <span>Saturday</span>
                    <b>09:00 – 14:00</b>
                  </div>
                  <div className="ct-hours-row">
                    <span>Sunday</span>
                    <b>Closed</b>
                  </div>
                </div>
              </div>

              <form className="ct-form-card" onSubmit={submitContact}>
                <span className="eyebrow">SEND A MESSAGE</span>
                <h2>How Can We Help?</h2>
                <p className="ct-form-sub">
                  Have a question about specialties, slot availability, or patient registration?
                </p>

                {contactSent && <div className="ct-sent-banner">{contactSent}</div>}

                <div className="ct-form-grid">
                  <div className="ct-field">
                    <label htmlFor="ct-name">Full Name</label>
                    <input
                      id="ct-name"
                      required
                      placeholder="Your full name"
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    />
                  </div>

                  <div className="ct-field">
                    <label htmlFor="ct-email">Email Address</label>
                    <input
                      id="ct-email"
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    />
                  </div>

                  <div className="ct-field">
                    <label htmlFor="ct-phone">Phone Number</label>
                    <input
                      id="ct-phone"
                      type="tel"
                      placeholder="+992 ..."
                      value={contactForm.phone}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    />
                  </div>

                  <div className="ct-field">
                    <label htmlFor="ct-topic">Department / Topic</label>
                    <select
                      id="ct-topic"
                      value={contactForm.topic}
                      onChange={(e) => setContactForm({ ...contactForm, topic: e.target.value })}
                    >
                      <option>General Inquiry / Appointment Help</option>
                      <option>Cardiology</option>
                      <option>Family Medicine</option>
                      <option>Dermatology</option>
                      <option>Pediatrics</option>
                    </select>
                  </div>

                  <div className="ct-field full">
                    <label htmlFor="ct-msg">Message</label>
                    <textarea
                      id="ct-msg"
                      required
                      placeholder="Share your question or preferred time window..."
                      value={contactForm.message}
                      onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    />
                  </div>
                </div>

                <label className="ct-check-row">
                  <input
                    type="checkbox"
                    checked={contactForm.existingPatient}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, existingPatient: e.target.checked })
                    }
                  />
                  <span>I already have a CarePoint patient account</span>
                </label>

                <div className="ct-submit-row">
                  <small>Timezone: Asia/Dushanbe</small>
                  <button type="submit" className="ph-cta-btn">
                    Send Message
                  </button>
                </div>
              </form>
            </div>

            <div className="hiw-cta-banner">
              <div>
                <h3>Prefer to book directly online?</h3>
                <p>Browse specialists with open slots or book an appointment right away.</p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ph-hero-secondary"
                  onClick={() => setPublicView('doctors')}
                >
                  Find a Doctor
                </button>
                <button
                  type="button"
                  className="ph-hero-primary"
                  onClick={() => {
                    setBookConfirmation(null);
                    setPublicView('book');
                  }}
                >
                  Book Appointment
                </button>
              </div>
            </div>
          </section>
        ) : publicView === 'about' ? (
          <section className="ab-page" id="about">
            <div className="ab-header">
              <span className="eyebrow">ABOUT CAREPOINT</span>
              <h1>About CarePoint Clinic & Healthcare</h1>
              <p>
                Compassionate, organized outpatient care designed around clear scheduling,
                experienced specialists, and seamless coordination for patients and clinic staff.
              </p>
            </div>

            <div className="ab-mission-grid">
              <div className="ab-mission-card">
                <span className="eyebrow">OUR PURPOSE</span>
                <h2>Patient-First Healthcare, Simplified</h2>
                <p>
                  CarePoint brings together specialist departments and modern scheduling workflows so
                  patients spend less time waiting on unclear availability and more time focused on
                  their health.
                </p>
                <div className="ab-pillars-3">
                  {ABOUT_PILLARS.map((p) => (
                    <div className="ab-pillar" key={p.title}>
                      <b>{p.title}</b>
                      <span>{p.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ab-highlight-panel">
                <div>
                  <span className="eyebrow">CLINIC OPERATIONS</span>
                  <h3>Built for Clarity & Reliability</h3>
                  <p>
                    Every slot in CarePoint is checked against active appointments in the
                    Asia/Dushanbe schedule to prevent double-bookings and keep visit statuses clear.
                  </p>
                </div>
                <div className="ab-checklist">
                  <div>✓ Verified specialist team across 4 core departments</div>
                  <div>✓ Real-time open appointment slot lookup</div>
                  <div>✓ Transparent booking codes & visit status tracking</div>
                </div>
              </div>
            </div>

            <div className="ab-metrics-4">
              {ABOUT_METRICS.map((m) => (
                <article className="ab-metric-card" key={m.label}>
                  <b>{m.value}</b>
                  <span>{m.label}</span>
                </article>
              ))}
            </div>

            <div className="ab-leaders-section">
              <h2>Medical Leadership</h2>
              <p>Experienced clinicians guiding our specialties and outpatient care standards.</p>
              <div className="ab-leaders-grid">
                {LEADERSHIP_PROFILES.map((lp) => (
                  <article className="ab-leader-card" key={lp.name}>
                    <div className="ab-leader-head">
                      <div className="ab-leader-avatar">{lp.initials}</div>
                      <div>
                        <h3>{lp.name}</h3>
                        <small>{lp.role}</small>
                      </div>
                    </div>
                    <p>{lp.bio}</p>
                  </article>
                ))}
              </div>
            </div>

            <div className="hiw-cta-banner">
              <div>
                <h3>Ready to visit CarePoint Clinic?</h3>
                <p>Browse our doctors by specialty or book an appointment slot directly.</p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ph-hero-secondary"
                  onClick={() => setPublicView('doctors')}
                >
                  Meet Our Doctors
                </button>
                <button
                  type="button"
                  className="ph-hero-primary"
                  onClick={() => {
                    setBookConfirmation(null);
                    setPublicView('book');
                  }}
                >
                  Book Appointment
                </button>
              </div>
            </div>
          </section>
        ) : publicView === 'how-it-works' ? (
          <section className="hiw-page" id="how-it-works">
            <div className="hiw-header">
              <span className="eyebrow">STEP-BY-STEP GUIDE</span>
              <h1>How Appointment Scheduling Works</h1>
              <p>
                A clear four-step process to pick a specialist, choose an open slot, register or
                sign in, and follow your visit status.
              </p>
            </div>

            <div className="hiw-stepper-bar">
              <b>Four Simple Steps to Quality Care</b>
              <div className="hiw-stepper-pills">
                {DETAILED_STEPS.map((st) => (
                  <button
                    type="button"
                    key={st.num}
                    className={`hiw-step-pill ${activeHiwStep === st.num ? 'active' : ''}`}
                    onClick={() => setActiveHiwStep(st.num)}
                  >
                    {st.num} · {st.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="hiw-grid-4">
              {DETAILED_STEPS.map((st) => {
                const StepIcon = st.icon;
                return (
                  <article
                    className={`hiw-card ${activeHiwStep === st.num ? 'highlighted' : ''}`}
                    key={st.num}
                    onMouseEnter={() => setActiveHiwStep(st.num)}
                  >
                    <div className="hiw-card-head">
                      <span className="hiw-icon-box">
                        <StepIcon size={19} />
                      </span>
                      <span className="hiw-badge-num">{st.num}</span>
                    </div>
                    <h3>{st.title}</h3>
                    <p>{st.desc}</p>
                    <ul className="hiw-bullets">
                      {st.bullets.map((b) => (
                        <li key={b}>✓ {b}</li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>

            <div className="hiw-faq-box">
              <h2>Frequently Asked Questions</h2>
              <div className="hiw-faq-grid">
                {HIW_FAQS.map((item) => (
                  <div className="hiw-faq-item" key={item.q}>
                    <b>{item.q}</b>
                    <p>{item.a}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="hiw-cta-banner">
              <div>
                <h3>Ready to schedule your appointment?</h3>
                <p>Browse specialists or book an appointment slot in minutes.</p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ph-hero-secondary"
                  onClick={() => setPublicView('doctors')}
                >
                  Browse Doctors
                </button>
                <button
                  type="button"
                  className="ph-hero-primary"
                  onClick={() => {
                    setBookConfirmation(null);
                    setPublicView('book');
                  }}
                >
                  Book Appointment
                </button>
              </div>
            </div>
          </section>
        ) : publicView === 'specialties' ? (
          <section className="spec-page" id="specialties">
            <div className="spec-header">
              <span className="eyebrow">CLINICAL DEPARTMENTS</span>
              <h1>Our Medical Specialties & Clinical Departments</h1>
              <p>
                Comprehensive healthcare across specialized clinic departments with dedicated physicians
                and modern diagnostic care.
              </p>
            </div>

            <div className="spec-toolbar">
              <div className="spec-search-box">
                <Search size={16} color="#5b727a" />
                <input
                  type="text"
                  placeholder="Search specialties, symptoms, or conditions..."
                  value={specSearch}
                  onChange={(e) => setSpecSearch(e.target.value)}
                />
              </div>

              <div className="spec-filter-pills">
                {(
                  [
                    ['all', 'All Departments'],
                    ['Cardiology', 'Cardiology'],
                    ['Family Medicine', 'Family Medicine'],
                    ['Dermatology', 'Dermatology'],
                    ['Pediatrics', 'Pediatrics'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    className={`spec-pill ${specFilter === key ? 'active' : ''}`}
                    onClick={() => setSpecFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="spec-grid-rich">
              {filteredSpecialties.map((s) => {
                const IconComponent = s.icon;
                return (
                  <article className="spec-rich-card" key={s.name}>
                    <div className={`spec-rich-top ${s.tone}`}>
                      <div className={`spec-rich-icon ${s.tone}`}>
                        <IconComponent size={22} />
                      </div>
                      <h3>{s.name}</h3>
                      <span className="spec-tag-badge">{s.badge}</span>
                    </div>

                    <div className="spec-rich-body">
                      <p className="spec-rich-desc">{s.desc}</p>

                      <div className="spec-rich-list">
                        {s.services.map((svc) => (
                          <div className="spec-rich-item" key={svc}>
                            <span>✓</span> {svc}
                          </div>
                        ))}
                      </div>

                      <div className="spec-rich-staff">
                        <Users size={14} color="#0f4c5c" />
                        <span>{s.staffSummary}</span>
                      </div>
                    </div>

                    <div className="spec-rich-actions">
                      <button
                        type="button"
                        className="fd-profile-btn"
                        onClick={() => {
                          setDocSpecialty(s.name);
                          setPublicView('doctors');
                        }}
                      >
                        View Specialists
                      </button>
                      <button
                        type="button"
                        className="ph-cta-btn"
                        onClick={() => {
                          const doc = directoryDoctors.find((d) => d.specialty === s.name);
                          if (doc) startDoctorBooking(doc);
                          else {
                            setBookSpecialty(s.name);
                            setPublicView('book');
                          }
                        }}
                      >
                        Schedule Consultation
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="spec-guide-banner">
              <div>
                <h4>Need guidance choosing the right department?</h4>
                <p>
                  Browse our specialists or schedule a primary care visit with Family Medicine.
                </p>
              </div>
              <button
                type="button"
                className="ph-cta-btn"
                onClick={() => {
                  setDocSpecialty('Family Medicine');
                  setPublicView('doctors');
                }}
              >
                Book Family Medicine Consultation
              </button>
            </div>
          </section>
        ) : publicView === 'doctors' ? (
          <section className="fd-page" id="find-a-doctor">
            <div className="fd-header">
              <span className="eyebrow">CLINIC DIRECTORY</span>
              <h1>Find the Right Doctor for Your Care</h1>
              <p>
                Browse specialists by department, check open appointment times, and book directly.
              </p>
            </div>

            <form
              className="fd-toolbar"
              onSubmit={(e) => {
                e.preventDefault();
              }}
            >
              <div className="fd-field">
                <Search size={16} color="#5b727a" />
                <input
                  type="text"
                  placeholder="Search by doctor name, specialty, or condition..."
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                />
              </div>

              <div className="fd-field">
                <Stethoscope size={16} color="#0f4c5c" />
                <select
                  aria-label="Filter by specialty"
                  value={docSpecialty}
                  onChange={(e) => setDocSpecialty(e.target.value)}
                >
                  <option value="All">All Specialties</option>
                  {availableSpecialties.map((specialty) => (
                    <option value={specialty} key={specialty}>
                      {specialty}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fd-field">
                <Clock3 size={16} color="#0f4c5c" />
                <select
                  aria-label="Sort doctors"
                  value={docSort}
                  onChange={(e) =>
                    setDocSort(e.target.value as 'availability' | 'name')
                  }
                >
                  <option value="availability">Clinic Directory Order</option>
                  <option value="name">Name A–Z</option>
                </select>
              </div>

              <button className="ph-cta-btn" type="submit">
                Search Doctors
              </button>
            </form>

            <div className="fd-layout">
              <aside className="fd-sidebar">
                <div className="fd-filter-group">
                  <b>Specialty</b>
                  {['All', ...availableSpecialties].map((spec) => (
                    <label className="fd-check" key={spec}>
                      <input
                        type="radio"
                        name="fd-spec"
                        checked={docSpecialty === spec}
                        onChange={() => setDocSpecialty(spec)}
                      />
                      <span>{spec === 'All' ? 'All Specialties' : spec}</span>
                    </label>
                  ))}
                </div>

                <div className="fd-filter-group">
                  <b>Availability</b>
                  {(
                    [
                      ['all', 'Check live availability when booking'],
                    ] as const
                  ).map(([val, label]) => (
                    <label className="fd-check" key={val}>
                      <input
                        type="radio"
                        name="fd-avail"
                        checked={docAvailability === val}
                        onChange={() => setDocAvailability(val)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  className="fd-reset-btn"
                  onClick={() => {
                    setDocSearch('');
                    setDocSpecialty('All');
                    setDocAvailability('all');
                    setDocSort('availability');
                    setSelectedDoctorProfile(null);
                  }}
                >
                  Reset filters
                </button>
              </aside>

              <div className="fd-results">
                <div className="fd-count-bar">
                  <span>
                    Showing <b>{filteredDirectoryDoctors.length}</b> specialist(s) · Timezone:{' '}
                    <b>Asia/Dushanbe</b>
                  </span>
                  <button
                    type="button"
                    className="ph-signin-btn"
                    onClick={() => setPublicView('home')}
                  >
                    ← Back to Home
                  </button>
                </div>

                {selectedDoctorProfile && (
                  <div className="fd-detail-banner">
                    <div>
                      <b>
                        {selectedDoctorProfile.name} — {selectedDoctorProfile.sublabel}
                      </b>
                      <p>
                        {selectedDoctorProfile.bio} Languages: {selectedDoctorProfile.languages} ·
                        License: {selectedDoctorProfile.license}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="fd-profile-btn"
                        onClick={() => setSelectedDoctorProfile(null)}
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        className="ph-cta-btn"
                        onClick={() => startDoctorBooking(selectedDoctorProfile)}
                      >
                        Book Appointment
                      </button>
                    </div>
                  </div>
                )}

                {filteredDirectoryDoctors.map((doc) => (
                  <article className="fd-card" key={doc.doctor_id}>
                    <div className="fd-avatar">{doc.initials}</div>
                    <div>
                      <div className="fd-card-top">
                        <h3>{doc.name}</h3>
                        <span className="fd-spec-badge">{doc.sublabel}</span>
                      </div>
                      <div className="fd-meta-line">
                        <span className="rating">Department: {doc.specialty}</span>
                        <span>License: {doc.license}</span>
                      </div>
                      <div className="fd-schedule-line">
                        <CalendarDays
                          size={13}
                          style={{ verticalAlign: '-2px', marginRight: 5, color: '#0f4c5c' }}
                        />
                        {doc.windowLabel}
                      </div>
                      <div className="fd-slots-row">
                        {doc.sampleSlots.map((slot) => (
                          <button
                            type="button"
                            className="fd-slot-chip"
                            key={slot}
                            onClick={() => startDoctorBooking(doc, slot)}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="fd-card-actions">
                      <button
                        type="button"
                        className="fd-profile-btn"
                        onClick={() => setSelectedDoctorProfile(doc)}
                      >
                        View Profile
                      </button>
                      <button
                        type="button"
                        className="ph-cta-btn"
                        onClick={() => startDoctorBooking(doc)}
                      >
                        Book Appointment
                      </button>
                    </div>
                  </article>
                ))}

                {filteredDirectoryDoctors.length === 0 && (
                  <div className="empty">
                    No doctors match your current filter. Try clearing the search or specialty.
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : publicView === 'login' ? (
          <div className="auth-stage">
            <form className="auth-card-modern" onSubmit={login}>
              <div className="auth-top-row">
                <button
                  type="button"
                  className="auth-back-btn"
                  onClick={() => {
                    setAuthInfoNote('');
                    setPublicView('home');
                  }}
                >
                  ← Back to home
                </button>
              </div>

              <div className="auth-badge-icon">
                <Activity size={22} />
              </div>

              <div className="auth-head-center">
                <small>WELCOME BACK</small>
                <h1>Sign In to CarePoint</h1>
                <p>Access your patient portal or clinic workspace.</p>
              </div>

              {loginError && <div className="login-error">{loginError}</div>}
              {authInfoNote && <div className="bk-success-box">{authInfoNote}</div>}

              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="login-email">Email Address</label>
                </div>
                <div className="auth-input-wrap">
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="login-password">Password</label>
                  <span
                    className="auth-forgot-hint"
                    onClick={() =>
                      setAuthInfoNote(
                        'Contact the CarePoint coordination desk in Dushanbe if you need account recovery.'
                      )
                    }
                  >
                    Forgot password?
                  </span>
                </div>
                <div className="auth-input-wrap">
                  <input
                    id="login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                  >
                    {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button className="auth-submit-btn" type="submit">
                Sign In →
              </button>

              <div className="auth-switch-line">
                New to CarePoint?{' '}
                <a
                  onClick={() => {
                    setAuthInfoNote('');
                    setSignupError('');
                    setPublicView('signup');
                  }}
                >
                  Create a patient account
                </a>
              </div>

              <div className="auth-tz-foot">
                Secure clinic portal · Asia/Dushanbe timezone
              </div>
            </form>
          </div>
        ) : (
          <div className="auth-stage">
            <form
              className="auth-card-modern register-wide"
              onSubmit={(e) => {
                if (!agreeTerms) {
                  e.preventDefault();
                  setSignupError('Please confirm the clinic care & privacy notice to register.');
                  return;
                }
                void registerPatient(e);
              }}
            >
              <div className="auth-top-row">
                <button
                  type="button"
                  className="auth-back-btn"
                  onClick={() => {
                    setSignupError('');
                    setPublicView('home');
                  }}
                >
                  ← Back to home
                </button>
              </div>

              <div className="auth-badge-icon">
                <Users size={22} />
              </div>

              <div className="auth-head-center">
                <small>PATIENT REGISTRATION</small>
                <h1>Create your CarePoint account</h1>
                <p>Register in seconds to schedule and manage clinic appointments in Asia/Dushanbe.</p>
              </div>

              {signupError && <div className="login-error">{signupError}</div>}

              <div className="auth-two-col">
                <div className="auth-field">
                  <div className="auth-label-row">
                    <label htmlFor="reg-first">First Name</label>
                  </div>
                  <div className="auth-input-wrap">
                    <input
                      id="reg-first"
                      required
                      maxLength={80}
                      placeholder="First name"
                      value={signup.first_name}
                      onChange={(e) => setSignup({ ...signup, first_name: e.target.value })}
                    />
                  </div>
                </div>

                <div className="auth-field">
                  <div className="auth-label-row">
                    <label htmlFor="reg-last">Last Name</label>
                  </div>
                  <div className="auth-input-wrap">
                    <input
                      id="reg-last"
                      required
                      maxLength={80}
                      placeholder="Last name"
                      value={signup.last_name}
                      onChange={(e) => setSignup({ ...signup, last_name: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="reg-email">Email Address</label>
                </div>
                <div className="auth-input-wrap">
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={signup.email}
                    onChange={(e) => setSignup({ ...signup, email: e.target.value })}
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="reg-phone">Phone Number</label>
                </div>
                <div className="auth-input-wrap">
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    minLength={3}
                    maxLength={30}
                    value={signup.phone}
                    onChange={(e) => setSignup({ ...signup, phone: e.target.value })}
                    placeholder="+992 ..."
                  />
                </div>
              </div>

              <div className="auth-two-col">
                <div className="auth-field">
                  <div className="auth-label-row">
                    <label htmlFor="reg-pass">Password</label>
                  </div>
                  <div className="auth-input-wrap">
                    <input
                      id="reg-pass"
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={signup.password}
                      onChange={(e) => setSignup({ ...signup, password: e.target.value })}
                      placeholder="At least 12 characters"
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowSignupPassword((prev) => !prev)}
                    >
                      {showSignupPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="auth-field">
                  <div className="auth-label-row">
                    <label htmlFor="reg-confirm">Confirm Password</label>
                  </div>
                  <div className="auth-input-wrap">
                    <input
                      id="reg-confirm"
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={signup.confirm}
                      onChange={(e) => setSignup({ ...signup, confirm: e.target.value })}
                      placeholder="Re-enter password"
                    />
                  </div>
                </div>
              </div>

              <label className="auth-agree-row">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                />
                <span>
                  I agree to CarePoint patient scheduling guidelines and privacy terms.
                </span>
              </label>

              <button className="auth-submit-btn" disabled={signupBusy} type="submit">
                {signupBusy ? 'Creating account…' : 'Create Patient Account'}
              </button>

              <div className="auth-switch-line">
                Already registered?{' '}
                <a
                  onClick={() => {
                    setLoginError('');
                    setPublicView('login');
                  }}
                >
                  Sign In
                </a>
              </div>

              <div className="auth-tz-foot">
                Free patient registration · Asia/Dushanbe clinic schedule
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const isPatient = currentUser?.role === 'patient';
  const canManageClinic = currentUser?.role === 'admin' || currentUser?.role === 'receptionist';
  const isDoctorRole = currentUser?.role === 'doctor';

  const NotificationMenu = (
    <div className="cp-notification-wrap">
      <button
        type="button"
        className="cp-icon-btn cp-notification-trigger"
        title="Notifications"
        aria-label={`Notifications, ${unreadNotificationCount} unread`}
        aria-expanded={notificationsOpen}
        onClick={() => setNotificationsOpen((open) => !open)}
      >
        <Bell size={17} />
        {unreadNotificationCount > 0 && <span className="cp-notification-count">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}
      </button>
      {notificationsOpen && (
        <div className="cp-notification-popover">
          <div className="cp-notification-head">
            <strong>Notifications</strong>
            <button type="button" onClick={() => void markAllNotificationsRead()} disabled={unreadNotificationCount === 0}>Mark all read</button>
          </div>
          {notifications.length === 0 ? (
            <p className="cp-notification-empty">You are all caught up.</p>
          ) : notifications.map((item) => (
            <button
              type="button"
              key={item.notification_id}
              className={`cp-notification-item ${item.is_read ? 'read' : 'unread'}`}
              onClick={() => {
                if (!item.is_read) void markNotificationRead(item.notification_id);
                setNotificationsOpen(false);
                if (item.notification_type === 'message' || item.notification_type === 'call') {
                  if (isPatient) setPatientTab('Communications');
                  else if (isDoctorRole) setAdminTab('Communications');
                } else if (isPatient) setPatientTab('My Visits');
                else setAdminTab('Appointments');
              }}
            >
              <span className="cp-notification-dot" />
              <span className="cp-notification-copy">
                <strong>{item.title}</strong>
                <span>{item.message}</span>
                <small>{new Date(item.created_at).toLocaleString()}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );


  const effectivePatientId =
    currentUser?.patient_id ?? (patients.length > 0 ? patients[0].patient_id : Number(patientId) || 0);

  const myPatientRecord = useMemo(
    () => patients.find((p) => p.patient_id === effectivePatientId) || patients[0] || null,
    [patients, effectivePatientId]
  );

  const displayFullName = useMemo(() => {
    if (currentUser?.full_name && currentUser.full_name.trim()) return currentUser.full_name.trim();
    if (myPatientRecord) return `${myPatientRecord.first_name} ${myPatientRecord.last_name}`.trim();
    if (currentUser?.email) {
      return currentUser.email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }
    return isPatient ? 'Patient' : 'Clinic Staff';
  }, [currentUser, myPatientRecord, isPatient]);

  const firstNameOnly = displayFullName.replace(/^Dr\.\s+/i, '').split(/\s+/)[0] || 'there';

  const userInitials = useMemo(() => {
    const cleaned = displayFullName.replace(/^Dr\.\s+/i, '').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return cleaned.slice(0, 2).toUpperCase() || 'CP';
  }, [displayFullName]);

  const roleBadgeLabel = useMemo(() => {
    const r = (currentUser?.role || '').toLowerCase();
    if (r === 'admin') return 'Clinic Admin';
    if (r === 'receptionist') return 'Reception Desk';
    if (r === 'doctor') return 'Attending Doctor';
    if (r === 'patient') {
      const pid = currentUser?.patient_id ?? myPatientRecord?.patient_id;
      return pid ? `Patient #${pid}` : 'Patient Portal';
    }
    return 'Workspace Member';
  }, [currentUser, myPatientRecord]);

  const doctorMap = useMemo(() => new Map(doctors.map((d) => [d.doctor_id, d])), [doctors]);
  const patientMap = useMemo(() => new Map(patients.map((p) => [p.patient_id, p])), [patients]);
  const directoryMap = useMemo(
    () => new Map(directoryDoctors.map((d) => [d.doctor_id, d])),
    [directoryDoctors]
  );

  const scheduledCount = useMemo(
    () => appointments.filter((a) => a.status === 'scheduled').length,
    [appointments]
  );
  const confirmedCount = useMemo(
    () => appointments.filter((a) => a.status === 'confirmed').length,
    [appointments]
  );
  const completedCount = useMemo(
    () => appointments.filter((a) => a.status === 'completed').length,
    [appointments]
  );
  const cancelledCount = useMemo(
    () => appointments.filter((a) => a.status === 'cancelled').length,
    [appointments]
  );

  const nextUpcomingVisit = useMemo(
    () => [...upcoming].sort((a, b) => a.start_at.localeCompare(b.start_at))[0] || null,
    [upcoming]
  );

  const lastCompletedVisit = useMemo(
    () =>
      [...appointments]
        .filter((a) => a.status === 'completed')
        .sort((a, b) => b.start_at.localeCompare(a.start_at))[0] || null,
    [appointments]
  );

  function formatClinicDateTime(iso: string) {
    try {
      const d = new Date(iso);
      const datePart = d.toLocaleDateString('en-US', {
        timeZone: 'Asia/Dushanbe',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const timePart = d.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Dushanbe',
        hour: '2-digit',
        minute: '2-digit',
      });
      return `${datePart} · ${timePart}`;
    } catch {
      return iso;
    }
  }

  function formatSlotTimeOnly(iso: string) {
    try {
      return new Date(iso).toLocaleTimeString('en-US', {
        timeZone: 'Asia/Dushanbe',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  }

  function jumpToDoctorBook(docId: number, specialty?: string) {
    setDoctorId(String(docId));
    if (specialty) setBookSpecialty(specialty);
    if (isPatient) {
      setPatientTab('Book Visit');
    } else {
      setAdminTab('Book Visit');
    }
  }

  async function openHistory(appointmentId: number) {
    setHistoryModal({ appointmentId, items: [], loading: true });
    try {
      const res = await apiFetch(`${API}/appointments/${appointmentId}/history`);
      const data = res.ok ? await res.json() : [];
      setHistoryModal({ appointmentId, items: Array.isArray(data) ? data : [], loading: false });
    } catch {
      setHistoryModal({ appointmentId, items: [], loading: false });
    }
  }

  async function submitDashboardBooking(e: FormEvent) {
    e.preventDefault();
    const chosenSlot = slots.find((s) => s.start_at === slotStart);
    const targetPatient = isPatient ? Number(currentUser?.patient_id || effectivePatientId) : Number(patientId);
    if (!targetPatient || !doctorId || !chosenSlot) {
      setNotice('Please select a patient, doctor, and available time slot.');
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch(`${API}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: targetPatient,
          doctor_id: Number(doctorId),
          start_at: chosenSlot.start_at,
          end_at: chosenSlot.end_at,
          reason: reason.trim() || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not book appointment');
      setReason('');
      setSlotStart('');
      await load();
      setNotice(`Appointment APT-${String(data.appointment_id).padStart(5, '0')} booked successfully.`);
      if (isPatient) setPatientTab('My Visits');
      else setAdminTab('Appointments');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSaving(false);
    }
  }

  async function saveProfileChanges(e: FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const payload: Record<string, string | null> = {
        first_name: profileForm.first_name.trim(),
        last_name: profileForm.last_name.trim(),
        phone: profileForm.phone.trim(),
      };
      if (isPatient) {
        payload.date_of_birth = profileForm.date_of_birth || null;
      }
      const res = await apiFetch(`${API}/auth/me`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not update profile');
      setCurrentUser(data);
      setProfileEditing(false);
      await load();
      setNotice('Profile details updated and saved.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Profile update failed');
    } finally {
      setProfileSaving(false);
    }
  }

  async function submitPasswordChange(e: FormEvent) {
    e.preventDefault();
    if (passwordForm.new_password.length < 12) {
      setNotice('New password must be at least 12 characters long.');
      return;
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setNotice('New passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await apiFetch(`${API}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not update password');
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
      setNotice('Password changed successfully.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setPasswordBusy(false);
    }
  }

  async function loadRescheduleSlots(docId: number, dateStr: string) {
    setRescheduleModal((prev) => (prev ? { ...prev, date: dateStr, loading: true, selectedStart: '' } : null));
    try {
      const res = await apiFetch(
        `${API}/appointments/available-slots?doctor_id=${docId}&appointment_date=${dateStr}`
      );
      const data: Slot[] = res.ok ? await res.json() : [];
      setRescheduleModal((prev) =>
        prev
          ? {
              ...prev,
              slots: data,
              selectedStart: data[0]?.start_at || '',
              loading: false,
            }
          : null
      );
    } catch {
      setRescheduleModal((prev) => (prev ? { ...prev, slots: [], loading: false } : null));
    }
  }

  function openReschedule(appt: Appointment) {
    const initialDate = appt.start_at.slice(0, 10) >= localDate() ? appt.start_at.slice(0, 10) : localDate();
    setRescheduleModal({
      appointment: appt,
      date: initialDate,
      slots: [],
      selectedStart: '',
      reason: appt.reason || '',
      loading: true,
      saving: false,
    });
    void loadRescheduleSlots(appt.doctor_id, initialDate);
  }

  async function submitReschedule(e: FormEvent) {
    e.preventDefault();
    if (!rescheduleModal) return;
    const chosen = rescheduleModal.slots.find((s) => s.start_at === rescheduleModal.selectedStart);
    if (!chosen) {
      setNotice('Please select a new time slot.');
      return;
    }
    setRescheduleModal((prev) => (prev ? { ...prev, saving: true } : null));
    try {
      const res = await apiFetch(
        `${API}/appointments/${rescheduleModal.appointment.appointment_id}/reschedule`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            start_at: chosen.start_at,
            end_at: chosen.end_at,
            reason: rescheduleModal.reason,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Reschedule failed');
      const id = rescheduleModal.appointment.appointment_id;
      setRescheduleModal(null);
      await load();
      setNotice(`Appointment APT-${String(id).padStart(5, '0')} rescheduled.`);
    } catch (err) {
      setRescheduleModal((prev) => (prev ? { ...prev, saving: false } : null));
      setNotice(err instanceof Error ? err.message : 'Reschedule failed');
    }
  }

  async function submitCreateDoctor(e: FormEvent) {
    e.preventDefault();
    setCreatingDoctor(true);
    try {
      const res = await apiFetch(`${API}/doctors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: newDoctorForm.first_name.trim(),
          last_name: newDoctorForm.last_name.trim(),
          email: newDoctorForm.email.trim(),
          phone: newDoctorForm.phone.trim() || null,
          license_number: newDoctorForm.license_number.trim(),
          create_login: newDoctorForm.create_login,
          password: newDoctorForm.create_login ? newDoctorForm.password : null,
          seed_weekday_hours: newDoctorForm.seed_weekday_hours,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not add doctor');
      setNewDoctorForm({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        license_number: '',
        create_login: false,
        password: '',
        seed_weekday_hours: true,
      });
      await load();
      setNotice(`Dr. ${data.first_name} ${data.last_name} added to the clinic roster.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to create doctor');
    } finally {
      setCreatingDoctor(false);
    }
  }

  async function submitDoctorUpdate(e: FormEvent) {
    e.preventDefault();
    if (!editingDoctor) return;
    try {
      const response = await apiFetch(`${API}/doctors/${editingDoctor.doctor_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: editDoctorForm.first_name.trim(),
          last_name: editDoctorForm.last_name.trim(),
          email: editDoctorForm.email.trim(),
          phone: editDoctorForm.phone.trim() || null,
          license_number: editDoctorForm.license_number.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not update doctor');
      setEditingDoctor(null);
      await load();
      setNotice(`Dr. ${data.first_name} ${data.last_name} updated.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Doctor update failed');
    }
  }

  async function toggleDoctorActive(doctor: Doctor) {
    const nextActive = !doctor.is_active;
    if (!window.confirm(nextActive ? 'Reactivate this doctor on the clinic roster?' : 'Deactivate this doctor? Their linked login will also be disabled.')) return;
    try {
      const response = await apiFetch(`${API}/doctors/${doctor.doctor_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not update doctor status');
      await load();
      await loadStaffResources();
      setNotice(`Dr. ${data.first_name} ${data.last_name} is now ${nextActive ? 'active' : 'inactive'}.${nextActive ? ' Reactivate the linked user account separately if required.' : ''}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Doctor status update failed');
    }
  }

  async function openDoctorSchedule(doc: Doctor) {
    setScheduleDoctor(doc);
    setScheduleLoading(true);
    try {
      const res = await apiFetch(`${API}/doctors/${doc.doctor_id}/availability`);
      const data = res.ok ? await res.json() : [];
      setScheduleWindows(data);
    } catch {
      setScheduleWindows([]);
    } finally {
      setScheduleLoading(false);
    }
  }

  async function addScheduleWindow(e: FormEvent) {
    e.preventDefault();
    if (!scheduleDoctor) return;
    try {
      const res = await apiFetch(`${API}/doctors/${scheduleDoctor.doctor_id}/availability`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day_of_week: Number(newWindowForm.day_of_week),
          start_time: `${newWindowForm.start_time}:00`,
          end_time: `${newWindowForm.end_time}:00`,
          slot_minutes: Number(newWindowForm.slot_minutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not add schedule window');
      setScheduleWindows((prev) => [...prev, data]);
      setNotice('Shift availability window added.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not add schedule window');
    }
  }

  async function deleteScheduleWindow(availabilityId: number) {
    if (!scheduleDoctor) return;
    try {
      const res = await apiFetch(
        `${API}/doctors/${scheduleDoctor.doctor_id}/availability/${availabilityId}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error('Could not remove window');
      setScheduleWindows((prev) => prev.filter((w) => w.availability_id !== availabilityId));
      setNotice('Availability window removed.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to remove window');
    }
  }

  const HistoryAuditModal = historyModal ? (
    <div className="cp-modal-backdrop" onClick={() => setHistoryModal(null)}>
      <div className="cp-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="cp-modal-head">
          <div>
            <span className="cp-eyebrow">AUDIT LOG</span>
            <h3>Appointment APT-{String(historyModal.appointmentId).padStart(5, '0')}</h3>
          </div>
          <button type="button" className="cp-icon-close" onClick={() => setHistoryModal(null)}>
            <X size={18} />
          </button>
        </div>
        {historyModal.loading ? (
          <p className="cp-muted-text">Loading audit trail...</p>
        ) : historyModal.items.length === 0 ? (
          <p className="cp-muted-text">No status transitions recorded yet.</p>
        ) : (
          <div className="cp-history-list">
            {historyModal.items.map((item) => (
              <div key={item.history_id} className="cp-history-item">
                <div className="cp-history-badges">
                  <span className={`cp-status-pill status-${item.old_status || 'scheduled'}`}>
                    {item.old_status || 'created'}
                  </span>
                  <span>→</span>
                  <span className={`cp-status-pill status-${item.new_status}`}>{item.new_status}</span>
                </div>
                <div className="cp-history-meta">{formatClinicDateTime(item.changed_at)} · {item.changed_by ? `User #${item.changed_by}` : 'System / legacy record'}</div>
                {item.change_note && <p className="cp-history-note">{item.change_note}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  ) : null;

  const RescheduleAppointmentModal = rescheduleModal ? (
    <div className="cp-modal-backdrop" onClick={() => setRescheduleModal(null)}>
      <div className="cp-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="cp-modal-head">
          <div>
            <span className="cp-eyebrow">MOVE APPOINTMENT · ASIA/DUSHANBE</span>
            <h3>Reschedule APT-{String(rescheduleModal.appointment.appointment_id).padStart(5, '0')}</h3>
          </div>
          <button type="button" className="cp-icon-close" onClick={() => setRescheduleModal(null)}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submitReschedule} className="cp-booking-form">
          <label className="cp-field">
            <span>New Date</span>
            <input
              type="date"
              min={localDate()}
              value={rescheduleModal.date}
              onChange={(e) => void loadRescheduleSlots(rescheduleModal.appointment.doctor_id, e.target.value)}
              required
            />
          </label>

          <div className="cp-field">
            <span>Available Time Slots</span>
            {rescheduleModal.loading ? (
              <p className="cp-muted-text">Checking open slots...</p>
            ) : rescheduleModal.slots.length === 0 ? (
              <div className="cp-empty-slots">No open slots on {rescheduleModal.date}. Pick another date.</div>
            ) : (
              <div className="cp-slot-chips">
                {rescheduleModal.slots.map((s) => (
                  <button
                    key={s.start_at}
                    type="button"
                    className={`cp-slot-chip ${rescheduleModal.selectedStart === s.start_at ? 'selected' : ''}`}
                    onClick={() =>
                      setRescheduleModal((prev) => (prev ? { ...prev, selectedStart: s.start_at } : null))
                    }
                  >
                    <Clock3 size={14} />
                    <span>
                      {formatSlotTimeOnly(s.start_at)} – {formatSlotTimeOnly(s.end_at)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="cp-field">
            <span>Visit Reason</span>
            <input
              type="text"
              value={rescheduleModal.reason}
              onChange={(e) =>
                setRescheduleModal((prev) => (prev ? { ...prev, reason: e.target.value } : null))
              }
            />
          </label>

          <div className="cp-form-actions">
            <button
              type="submit"
              className="cp-btn-teal"
              disabled={rescheduleModal.saving || !rescheduleModal.selectedStart}
            >
              <CheckCircle2 size={16} />
              <span>{rescheduleModal.saving ? 'Saving...' : 'Confirm New Time'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  const VisitPassModal = visitPassAppt
    ? (() => {
        const doc = doctorMap.get(visitPassAppt.doctor_id);
        const dir = directoryMap.get(visitPassAppt.doctor_id);
        const pat = patientMap.get(visitPassAppt.patient_id);
        return (
          <div className="cp-modal-backdrop" onClick={() => setVisitPassAppt(null)}>
            <div className="cp-modal-card cp-visit-pass" onClick={(e) => e.stopPropagation()}>
              <div className="cp-modal-head">
                <div>
                  <span className="cp-eyebrow">CAREPOINT CENTRAL CLINIC · VISIT PASS</span>
                  <h3>APT-{String(visitPassAppt.appointment_id).padStart(5, '0')}</h3>
                </div>
                <button type="button" className="cp-icon-close" onClick={() => setVisitPassAppt(null)}>
                  <X size={18} />
                </button>
              </div>

              <div className="cp-summary-stack" style={{ marginBottom: 18 }}>
                <div className="cp-summary-row">
                  <span>Patient</span>
                  <strong>{pat ? `${pat.first_name} ${pat.last_name}` : displayFullName}</strong>
                </div>
                <div className="cp-summary-row">
                  <span>Specialist</span>
                  <strong>
                    {doc ? `Dr. ${doc.first_name} ${doc.last_name}` : `Doctor #${visitPassAppt.doctor_id}`}
                  </strong>
                </div>
                <div className="cp-summary-row">
                  <span>Department</span>
                  <strong>{dir?.specialty || 'Outpatient Care'}</strong>
                </div>
                <div className="cp-summary-row">
                  <span>Date & Time (Asia/Dushanbe)</span>
                  <strong>{formatClinicDateTime(visitPassAppt.start_at)}</strong>
                </div>
                <div className="cp-summary-row">
                  <span>Status</span>
                  <span className={`cp-status-pill status-${visitPassAppt.status}`}>{visitPassAppt.status}</span>
                </div>
                <div className="cp-summary-row">
                  <span>Clinic Location</span>
                  <strong>Rudaki Ave 42, Dushanbe</strong>
                </div>
              </div>

              <div className="cp-form-actions">
                <button type="button" className="cp-btn-teal" onClick={() => window.print()}>
                  <Printer size={16} /> Print Visit Pass
                </button>
                <button type="button" className="cp-btn-outline" onClick={() => setVisitPassAppt(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()
    : null;

  const DoctorEditModal = editingDoctor ? (
    <div className="cp-modal-backdrop" onClick={() => setEditingDoctor(null)}>
      <div className="cp-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="cp-modal-head">
          <div><span className="cp-eyebrow">MEDICAL ROSTER</span><h3>Edit Dr. {editingDoctor.first_name} {editingDoctor.last_name}</h3></div>
          <button type="button" className="cp-icon-close" onClick={() => setEditingDoctor(null)}><X size={18} /></button>
        </div>
        <form onSubmit={submitDoctorUpdate} className="cp-booking-form">
          <label className="cp-field"><span>First Name</span><input required value={editDoctorForm.first_name} onChange={(e) => setEditDoctorForm({ ...editDoctorForm, first_name: e.target.value })} /></label>
          <label className="cp-field"><span>Last Name</span><input required value={editDoctorForm.last_name} onChange={(e) => setEditDoctorForm({ ...editDoctorForm, last_name: e.target.value })} /></label>
          <label className="cp-field"><span>Email</span><input type="email" required value={editDoctorForm.email} onChange={(e) => setEditDoctorForm({ ...editDoctorForm, email: e.target.value })} /></label>
          <label className="cp-field"><span>Phone</span><input value={editDoctorForm.phone} onChange={(e) => setEditDoctorForm({ ...editDoctorForm, phone: e.target.value })} /></label>
          <label className="cp-field"><span>License Number</span><input required value={editDoctorForm.license_number} onChange={(e) => setEditDoctorForm({ ...editDoctorForm, license_number: e.target.value })} /></label>
          <div className="cp-form-actions"><button type="submit" className="cp-btn-teal"><CheckCircle2 size={15} /> Save Doctor</button><button type="button" className="cp-btn-outline" onClick={() => setEditingDoctor(null)}>Cancel</button></div>
        </form>
      </div>
    </div>
  ) : null;

  const DoctorScheduleModal = scheduleDoctor ? (
    <div className="cp-modal-backdrop" onClick={() => setScheduleDoctor(null)}>
      <div className="cp-modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="cp-modal-head">
          <div>
            <span className="cp-eyebrow">WEEKLY SHIFT HOURS · ASIA/DUSHANBE</span>
            <h3>
              Dr. {scheduleDoctor.first_name} {scheduleDoctor.last_name}
            </h3>
          </div>
          <button type="button" className="cp-icon-close" onClick={() => setScheduleDoctor(null)}>
            <X size={18} />
          </button>
        </div>

        {currentUser?.role === 'admin' && (
          <form onSubmit={addScheduleWindow} className="cp-booking-form" style={{ marginBottom: 18 }}>
            <div className="cp-form-grid-2">
              <label className="cp-field">
                <span>Day of Week</span>
                <select
                  value={newWindowForm.day_of_week}
                  onChange={(e) => setNewWindowForm({ ...newWindowForm, day_of_week: Number(e.target.value) })}
                >
                  {DAY_NAMES.map((day, idx) => (
                    <option key={day} value={idx}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>
              <label className="cp-field">
                <span>Slot Length (minutes)</span>
                <select
                  value={newWindowForm.slot_minutes}
                  onChange={(e) => setNewWindowForm({ ...newWindowForm, slot_minutes: Number(e.target.value) })}
                >
                  <option value={20}>20 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </label>
            </div>
            <div className="cp-form-grid-3">
              <label className="cp-field">
                <span>Start Time</span>
                <input
                  type="time"
                  value={newWindowForm.start_time}
                  onChange={(e) => setNewWindowForm({ ...newWindowForm, start_time: e.target.value })}
                  required
                />
              </label>
              <label className="cp-field">
                <span>End Time</span>
                <input
                  type="time"
                  value={newWindowForm.end_time}
                  onChange={(e) => setNewWindowForm({ ...newWindowForm, end_time: e.target.value })}
                  required
                />
              </label>
              <div className="cp-form-actions align-end">
                <button type="submit" className="cp-btn-teal">
                  <Plus size={15} /> Add Shift
                </button>
              </div>
            </div>
          </form>
        )}

        {scheduleLoading ? (
          <p className="cp-muted-text">Loading shift windows...</p>
        ) : scheduleWindows.length === 0 ? (
          <div className="cp-empty-slots">No active weekly shift windows configured for this doctor.</div>
        ) : (
          <div className="cp-history-list">
            {scheduleWindows.map((w) => (
              <div
                key={w.availability_id}
                className="cp-history-item"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <div>
                  <strong>{DAY_NAMES[w.day_of_week]}</strong>
                  <div className="cp-history-meta">
                    {w.start_time} – {w.end_time} · {w.slot_minutes} min slots
                  </div>
                </div>
                {currentUser?.role === 'admin' && (
                  <button
                    type="button"
                    className="cp-btn-danger-sm"
                    onClick={() => void deleteScheduleWindow(w.availability_id)}
                  >
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  ) : null;

  /* ============================================================================
     PATIENT PORTAL WORKSPACE (role === 'patient')
     ============================================================================ */
  if (isPatient) {
    const patientNavItems: Array<{ id: 'Overview' | 'Book Visit' | 'My Visits' | 'Doctors' | 'Communications' | 'Profile' | 'Notifications'; label: string; icon: ReactNode }> = [
      { id: 'Overview', label: 'Overview', icon: <LayoutDashboard size={18} /> },
      { id: 'Book Visit', label: 'Book Appointment', icon: <CalendarDays size={18} /> },
      { id: 'My Visits', label: 'My Appointments', icon: <History size={18} /> },
      { id: 'Communications', label: 'Messages', icon: <MessageCircle size={18} /> },
      { id: 'Doctors', label: 'Find Doctors', icon: <Stethoscope size={18} /> },
      { id: 'Profile', label: 'My Profile', icon: <User size={18} /> },
    ];

    const specialtyFilters = ['All', ...Array.from(new Set(directoryDoctors.map((d) => d.specialty)))];

    return (
      <div className="cp-patient-shell">
        <aside className="cp-patient-sidebar">
          <button type="button" className="cp-patient-sidebar-brand" onClick={() => setPatientTab('Overview')}>
            <span className="cp-brand-mark"><HeartPulse size={22} /></span>
            <span className="cp-brand-copy"><strong>CarePoint</strong><small>Patient Portal</small></span>
          </button>
          <span className="cp-patient-side-label">YOUR HEALTH</span>
          <nav className="cp-patient-side-nav" aria-label="Patient workspace">
            {patientNavItems.map((item) => (
              <button key={item.id} type="button" className={`cp-patient-side-link ${patientTab === item.id ? 'active' : ''}`} onClick={() => setPatientTab(item.id)}>
                {item.icon}<span>{item.label}</span>
              </button>
            ))}
            <button type="button" className={`cp-patient-side-link ${patientTab === 'Notifications' ? 'active' : ''}`} onClick={() => setPatientTab('Notifications')}>
              <Bell size={18} /><span>Notifications</span>{unreadNotificationCount > 0 && <b className="cp-side-count">{unreadNotificationCount}</b>}
            </button>
            <div className="cp-patient-side-extras">
              <span className="cp-patient-side-label">MORE FROM CAREPOINT</span>
              <button type="button" className="cp-patient-side-link" onClick={() => setPatientTab('Doctors')}><Building2 size={18}/><span>Departments</span></button>
              <button type="button" className="cp-patient-side-link" onClick={() => setNotice('For appointment assistance, please contact the clinic reception during clinic hours (Asia/Dushanbe).')}><Headset size={18}/><span>Help &amp; Support</span></button>
            </div>
          </nav>
          <div className="cp-patient-sidebar-note"><ShieldCheck size={21} /><strong>Your health is our priority</strong><small>Your appointments and account are in one secure place.</small></div>
          <div className="cp-patient-sidebar-user">
            <span className="cp-avatar-sm">{profileImageUrl ? <img src={profileImageUrl} alt="" /> : userInitials}</span>
            <span><strong>{displayFullName}</strong><small>Patient account</small></span>
            <button type="button" aria-label="Sign out" onClick={logout}><LogOut size={16}/></button>
          </div>
        </aside>
        <div className="cp-patient-workspace">
        <header className="cp-patient-topbar">
          <div className="cp-patient-topbar-inner">
            <button
              type="button"
              className="cp-brand-lockup"
              onClick={() => setPatientTab('Overview')}
            >
              <span className="cp-brand-mark">
                <HeartPulse size={20} />
              </span>
              <span className="cp-brand-copy">
                <strong>CarePoint</strong>
                <small>Patient Portal</small>
              </span>
            </button>

            <nav className="cp-patient-nav" aria-label="Patient Portal Navigation">
              {patientNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`cp-patient-nav-link ${patientTab === item.id ? 'active' : ''}`}
                  onClick={() => setPatientTab(item.id)}
                >
                  {item.icon}<span>{item.label}</span>
                </button>
              ))}
            </nav>

            <div className="cp-topbar-right">
              <button
                type="button"
                className="cp-user-pill"
                onClick={() => setPatientTab('Profile')}
                aria-label="Open my profile"
              >
                <span className="cp-avatar-sm">{profileImageUrl ? <img src={profileImageUrl} alt="" /> : userInitials}</span>
                <span className="cp-user-pill-text">
                  <strong>{displayFullName}</strong>
                  <small>{roleBadgeLabel}</small>
                </span>
              </button>
              <button
                type="button"
                className="cp-icon-btn"
                title="Refresh portal data"
                aria-label="Refresh portal data"
                onClick={() => { void load(); void loadStaffResources(); }}
              >
                <RefreshCw size={16} />
              </button>
              {NotificationMenu}
            </div>
          </div>

        </header>

        <main className="cp-patient-main">
          {notice && (
            <div className="cp-notice-banner">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')}>
                <X size={15} />
              </button>
            </div>
          )}

          {patientTab === 'Overview' && (
            <div className="cp-stack-24">
              <section className="cp-welcome-hero">
                <div className="cp-welcome-copy">
                  <span className="cp-eyebrow">CAREPOINT PERSONAL HEALTH PORTAL</span>
                  <h1>Welcome back, {firstNameOnly}</h1>
                  <p>
                    {nextUpcomingVisit
                      ? `Next: ${formatClinicDateTime(nextUpcomingVisit.start_at)} with ${
                          doctorMap.get(nextUpcomingVisit.doctor_id)
                            ? `Dr. ${doctorMap.get(nextUpcomingVisit.doctor_id)!.first_name} ${
                                doctorMap.get(nextUpcomingVisit.doctor_id)!.last_name
                              }`
                            : `Doctor #${nextUpcomingVisit.doctor_id}`
                        }.`
                      : 'You have no upcoming visits scheduled. Book a consultation in under a minute.'}
                  </p>
                </div>
                <div className="cp-welcome-actions">
                  <button
                    type="button"
                    className="cp-btn-white"
                    onClick={() => setPatientTab('Book Visit')}
                  >
                    <CalendarDays size={16} /> Book New Visit
                  </button>
                  <button
                    type="button"
                    className="cp-btn-ghost-light"
                    onClick={() => setPatientTab('My Visits')}
                  >
                    View All Visits
                  </button>
                </div>
              </section>

              <section className="cp-next-visit-card">
                <div className="cp-next-visit-icon"><CalendarDays size={27}/></div>
                <div className="cp-next-visit-copy">
                  <span className="cp-eyebrow">YOUR NEXT APPOINTMENT</span>
                  {nextUpcomingVisit ? <><h2>{formatClinicDateTime(nextUpcomingVisit.start_at)}</h2><p>{doctorMap.get(nextUpcomingVisit.doctor_id) ? `Dr. ${doctorMap.get(nextUpcomingVisit.doctor_id)!.first_name} ${doctorMap.get(nextUpcomingVisit.doctor_id)!.last_name}` : `Doctor #${nextUpcomingVisit.doctor_id}`} · {nextUpcomingVisit.reason || 'General consultation'}</p></> : <><h2>No appointment booked yet</h2><p>Book your next visit with a doctor at a time that works for you.</p></>}
                </div>
                <button type="button" className="cp-btn-teal" onClick={() => setPatientTab('Book Visit')}>Book an Appointment <ArrowRight size={15}/></button>
              </section>

              <section className="cp-kpi-grid-4">
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Upcoming Visits</span>
                  <strong className="cp-kpi-value">{upcoming.length}</strong>
                  <small className="cp-kpi-sub">
                    {nextUpcomingVisit
                      ? formatClinicDateTime(nextUpcomingVisit.start_at)
                      : 'No pending appointments'}
                  </small>
                </div>
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Completed Care</span>
                  <strong className="cp-kpi-value">{appointments.filter((appointment) => appointment.status === 'completed').length}</strong>
                  <small className="cp-kpi-sub">
                    {lastCompletedVisit
                      ? `Last visit: ${formatClinicDateTime(lastCompletedVisit.start_at)}`
                      : 'Ready for your first checkup'}
                  </small>
                </div>
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Active Specialists</span>
                  <strong className="cp-kpi-value">{doctors.filter((doctor) => doctor.is_active).length}</strong>
                  <small className="cp-kpi-sub">Available clinic specialists</small>
                </div>
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Clinic Timezone</span>
                  <strong className="cp-kpi-value">UTC+5</strong>
                  <small className="cp-kpi-sub">Asia/Dushanbe · Rudaki Ave 42</small>
                </div>
              </section>

              <section className="cp-patient-quick-grid">
                <button type="button" className="cp-patient-quick-card" onClick={() => setPatientTab('Book Visit')}>
                  <span className="cp-quick-icon teal"><CalendarDays size={21}/></span><strong>Book a visit</strong><small>Choose a doctor and open time</small><ArrowRight size={16}/>
                </button>
                <button type="button" className="cp-patient-quick-card" onClick={() => setPatientTab('Doctors')}>
                  <span className="cp-quick-icon blue"><Stethoscope size={21}/></span><strong>Find doctors</strong><small>Explore clinic specialists</small><ArrowRight size={16}/>
                </button>
                <button type="button" className="cp-patient-quick-card" onClick={() => setPatientTab('My Visits')}>
                  <span className="cp-quick-icon mint"><History size={21}/></span><strong>Visit history</strong><small>Review your appointments</small><ArrowRight size={16}/>
                </button>
                <button type="button" className="cp-patient-quick-card" onClick={() => setPatientTab('Profile')}>
                  <span className="cp-quick-icon amber"><User size={21}/></span><strong>My profile</strong><small>Manage your account details</small><ArrowRight size={16}/>
                </button>
              </section>

              <section className="cp-patient-overview-grid">
                <div className="cp-card">
                  <div className="cp-card-head"><div><span className="cp-eyebrow">YOUR ACTIVITY</span><h2>Recent Notifications</h2></div><button type="button" className="cp-btn-outline-sm" onClick={() => setNotificationsOpen((open) => !open)}>View notifications</button></div>
                  {notifications.length ? <div className="cp-patient-notice-list">{notifications.slice(0,3).map((item) => <div className="cp-patient-notice-item" key={item.notification_id}><span className={item.is_read ? 'read' : 'unread'}><Bell size={16}/></span><div><strong>{item.title}</strong><small>{item.message}</small></div><time>{new Date(item.created_at).toLocaleDateString()}</time></div>)}</div> : <div className="cp-empty-slots">You're all caught up. New appointment updates will appear here.</div>}
                </div>
                <div className="cp-card cp-patient-help-card"><span className="cp-quick-icon teal"><HeartPulse size={23}/></span><span className="cp-eyebrow">CAREPOINT SUPPORT</span><h2>Need help with your visit?</h2><p>Review your appointments or contact the clinic team if you need help with a booking.</p><button type="button" className="cp-btn-teal-sm" onClick={() => setPatientTab('My Visits')}>Manage my appointments <ArrowRight size={14}/></button></div>
              </section>

              <section className="cp-card">
                <div className="cp-card-head">
                  <div>
                    <span className="cp-eyebrow">UPCOMING SCHEDULE</span>
                    <h2>Next Scheduled Appointments</h2>
                  </div>
                  <button
                    type="button"
                    className="cp-btn-teal-sm"
                    onClick={() => setPatientTab('Book Visit')}
                  >
                    <Plus size={14} /> New Booking
                  </button>
                </div>

                {upcoming.length === 0 ? (
                  <div className="cp-empty-slots">
                    No upcoming appointments yet. Click <strong>Book New Visit</strong> to reserve an open slot.
                  </div>
                ) : (
                  <div className="cp-table-wrap">
                    <table className="cp-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Specialist</th>
                          <th>Date & Time</th>
                          <th>Reason</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {upcoming.slice(0, 5).map((appt) => {
                          const doc = doctorMap.get(appt.doctor_id);
                          return (
                            <tr key={appt.appointment_id}>
                              <td>
                                <strong>APT-{String(appt.appointment_id).padStart(5, '0')}</strong>
                              </td>
                              <td>
                                {doc ? `Dr. ${doc.first_name} ${doc.last_name}` : `Doctor #${appt.doctor_id}`}
                              </td>
                              <td>{formatClinicDateTime(appt.start_at)}</td>
                              <td>{appt.reason || 'General consultation'}</td>
                              <td>
                                <span className={`cp-status-pill status-${appt.status}`}>{appt.status}</span>
                              </td>
                              <td>
                                <div className="cp-row-actions">
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => setVisitPassAppt(appt)}
                                  >
                                    <Printer size={13} /> Pass
                                  </button>
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => openReschedule(appt)}
                                  >
                                    Reschedule
                                  </button>
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => void openHistory(appt.appointment_id)}
                                  >
                                    <History size={13} /> History
                                  </button>
                                  {appt.status === 'scheduled' && (
                                    <button
                                      type="button"
                                      className="cp-btn-danger-sm"
                                      onClick={() => void changeStatus(appt.appointment_id, 'cancelled')}
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {patientTab === 'Communications' && <CommunicationCenter api={API} role="patient" userId={currentUser?.user_id || 0} initialAppointmentId={communicationAppointmentId} />}

          {patientTab === 'Book Visit' && (
            <div className="cp-booking-page">
              <section className="cp-booking-hero">
                <div className="cp-booking-hero-copy">
                  <span className="cp-booking-kicker"><ShieldCheck size={14}/> CAREPOINT APPOINTMENT SERVICE</span>
                  <h1>Book your appointment</h1>
                  <p>Choose the right specialist, find a convenient time, and reserve your visit securely.</p>
                  <div className="cp-booking-hero-points"><span><CheckCircle2 size={15}/> Live doctor availability</span><span><CheckCircle2 size={15}/> Secure booking</span></div>
                </div>
                <div className="cp-booking-hero-art" aria-hidden="true"><CalendarDays size={92}/><HeartPulse size={35}/></div>
              </section>

              <div className="cp-booking-stepper" aria-label="Appointment booking steps">
                {[{n:'01',label:'Department'},{n:'02',label:'Doctor'},{n:'03',label:'Date & time'},{n:'04',label:'Confirm'}].map((step, index) => {
                  const active = index === 0 ? true : index === 1 ? Boolean(doctorId) : index === 2 ? Boolean(doctorId && slotStart) : Boolean(doctorId && slotStart);
                  return <div className={`cp-booking-step ${active ? 'complete' : ''}`} key={step.n}><span>{active ? <Check size={15}/> : step.n}</span><strong>{step.label}</strong></div>;
                })}
              </div>

              <form onSubmit={submitDashboardBooking} className="cp-booking-workflow">
                <div className="cp-booking-main-column">
                  <section className="cp-booking-panel">
                    <div className="cp-booking-panel-head"><div className="cp-booking-panel-icon"><Building2 size={19}/></div><div><span className="cp-eyebrow">STEP 1 · SPECIALTY</span><h2>Choose a department</h2><p>Select the type of care you need.</p></div></div>
                    {departments.length ? <div className="cp-booking-departments">
                      {departments.map((department, index) => {
                        const selected = bookingDepartmentId === department.department_id;
                        const icons = [<HeartPulse size={23}/>,<Baby size={23}/>,<Brain size={23}/>,<Stethoscope size={23}/>];
                        return <button type="button" key={department.department_id} className={`cp-booking-department ${selected ? 'selected' : ''}`} onClick={() => { setBookingDepartmentId(department.department_id); setDoctorId(''); setSlotStart(''); }} aria-pressed={selected}>
                          <span className="cp-booking-department-icon">{icons[index % icons.length]}</span><strong>{department.name}</strong><small>{department.description || `${department.doctor_count} available doctor${department.doctor_count === 1 ? '' : 's'}`}</small>{selected && <span className="cp-booking-selected-mark"><Check size={13}/></span>}
                        </button>;
                      })}
                    </div> : <div className="cp-booking-empty"><Building2 size={22}/><strong>No departments are listed yet</strong><span>Please contact the clinic to arrange an appointment.</span></div>}
                  </section>

                  <section className="cp-booking-panel">
                    <div className="cp-booking-panel-head"><div className="cp-booking-panel-icon"><Stethoscope size={19}/></div><div><span className="cp-eyebrow">STEP 2 · YOUR SPECIALIST</span><h2>Choose your doctor</h2><p>{bookingDepartmentId ? 'Doctors assigned to your selected department.' : 'Select a department first, or browse all available doctors.'}</p></div></div>
                    <div className="cp-booking-doctor-tools"><label className="cp-booking-search"><Search size={17}/><input value={bookingDoctorSearch} onChange={(e) => setBookingDoctorSearch(e.target.value)} placeholder="Search doctor by name or specialty..." aria-label="Search doctors"/></label><span>{doctors.filter((doctor) => doctor.is_active && (bookingDepartmentId === '' || doctor.department_ids?.includes(Number(bookingDepartmentId)) || doctor.departments?.includes(departments.find((d) => d.department_id === bookingDepartmentId)?.name || ''))).length} doctors available</span></div>
                    <div className="cp-booking-doctors">
                      {doctors.filter((doctor) => doctor.is_active && (bookingDepartmentId === '' || doctor.department_ids?.includes(Number(bookingDepartmentId)) || doctor.departments?.includes(departments.find((d) => d.department_id === bookingDepartmentId)?.name || '')) && (`${doctor.first_name} ${doctor.last_name} ${doctor.departments?.join(' ') || ''}`).toLowerCase().includes(bookingDoctorSearch.toLowerCase())).map((doctor) => {
                        const selected = String(doctorId) === String(doctor.doctor_id);
                        const departmentLabel = doctor.departments?.join(' · ') || 'General Practice';
                        return <article key={doctor.doctor_id} className={`cp-booking-doctor ${selected ? 'selected' : ''}`}><div className="cp-booking-doctor-avatar">{`${doctor.first_name?.[0] || 'D'}${doctor.last_name?.[0] || 'R'}`.toUpperCase()}</div><div className="cp-booking-doctor-info"><strong>Dr. {doctor.first_name} {doctor.last_name}</strong><span>{departmentLabel}</span><small><span className="cp-booking-online-dot"/> Clinic specialist</small></div><button type="button" className={selected ? 'cp-booking-doctor-chosen' : 'cp-booking-doctor-select'} onClick={() => { setDoctorId(String(doctor.doctor_id)); setSlotStart(''); }}>{selected ? <><Check size={14}/> Selected</> : 'Select doctor'}</button></article>;
                      })}
                      {doctors.filter((doctor) => doctor.is_active && (bookingDepartmentId === '' || doctor.department_ids?.includes(Number(bookingDepartmentId)) || doctor.departments?.includes(departments.find((d) => d.department_id === bookingDepartmentId)?.name || '')) && (`${doctor.first_name} ${doctor.last_name} ${doctor.departments?.join(' ') || ''}`).toLowerCase().includes(bookingDoctorSearch.toLowerCase())).length === 0 && <div className="cp-booking-empty"><Stethoscope size={22}/><strong>No matching doctors</strong><span>Try another search or department.</span></div>}
                    </div>
                  </section>

                  <section className="cp-booking-panel">
                    <div className="cp-booking-panel-head"><div className="cp-booking-panel-icon"><CalendarDays size={19}/></div><div><span className="cp-eyebrow">STEP 3 · SCHEDULE</span><h2>Select a date and time</h2><p>Available appointments are updated from the clinic schedule.</p></div></div>
                    <label className="cp-booking-date-field"><span>Preferred appointment date <small>Asia/Dushanbe</small></span><input type="date" min={localDate()} value={bookingDate} onChange={(e) => { setBookingDate(e.target.value); setSlotStart(''); }} required disabled={!doctorId}/></label>
                    {!doctorId ? <div className="cp-booking-hint"><Info size={17}/> Choose a doctor to see available appointment times.</div> : slots.length ? <div className="cp-booking-slot-grid">{slots.map((slot) => <button key={slot.start_at} type="button" className={`cp-booking-time ${slotStart === slot.start_at ? 'selected' : ''}`} onClick={() => setSlotStart(slot.start_at)} aria-pressed={slotStart === slot.start_at}>{formatSlotTimeOnly(slot.start_at)}{slotStart === slot.start_at && <Check size={13}/>}</button>)}</div> : <div className="cp-booking-hint"><Clock3 size={17}/> No open appointments on this date. Please choose another date.</div>}
                    <label className="cp-booking-reason"><span>Reason for visit <small>Optional</small></span><textarea maxLength={500} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Briefly describe what you need help with..."/></label>
                  </section>
                </div>

                <aside className="cp-booking-summary-column">
                  <section className="cp-booking-summary">
                    <div className="cp-booking-summary-head"><ClipboardList size={19}/><div><strong>Appointment summary</strong><small>Review your selection</small></div></div>
                    <div className="cp-booking-summary-body">
                      <div className="cp-booking-summary-row"><span><Building2 size={16}/></span><div><small>Department</small><strong>{departments.find((d) => d.department_id === bookingDepartmentId)?.name || 'Not selected'}</strong></div></div>
                      <div className="cp-booking-summary-row"><span><Stethoscope size={16}/></span><div><small>Doctor</small><strong>{doctors.find((d) => String(d.doctor_id) === String(doctorId)) ? `Dr. ${doctors.find((d) => String(d.doctor_id) === String(doctorId))!.first_name} ${doctors.find((d) => String(d.doctor_id) === String(doctorId))!.last_name}` : 'Not selected'}</strong></div></div>
                      <div className="cp-booking-summary-row"><span><CalendarDays size={16}/></span><div><small>Date</small><strong>{doctorId ? new Date(`${bookingDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) : 'Not selected'}</strong></div></div>
                      <div className="cp-booking-summary-row"><span><Clock3 size={16}/></span><div><small>Time</small><strong>{slots.find((slot) => slot.start_at === slotStart) ? formatSlotTimeOnly(slotStart) : 'Not selected'}</strong></div></div>
                      <div className="cp-booking-summary-patient"><User size={16}/><span>Booking for <strong>{displayFullName}</strong></span></div>
                      <button type="submit" className="cp-booking-confirm" disabled={!doctorId || !slotStart || saving}>{saving ? <><Loader2 size={17} className="cp-spin"/> Confirming...</> : <><CheckCircle2 size={17}/> Confirm appointment</>}</button>
                      <p className="cp-booking-secure-note"><ShieldCheck size={14}/> Your appointment details are kept private and secure.</p>
                    </div>
                  </section>
                  <section className="cp-booking-help"><span><Headset size={20}/></span><div><strong>Need help booking?</strong><p>Our clinic team can help you choose the right specialist and time.</p><button type="button" onClick={() => setNotice('Please contact the clinic reception for booking assistance.')}>Contact clinic support <ArrowRight size={14}/></button></div></section>
                </aside>
              </form>
            </div>
          )}

          {patientTab === 'My Visits' && (
            <div className="cp-my-appointments-page">
              <section className="cp-appointments-hero">
                <div className="cp-appointments-hero-copy"><span className="cp-appointments-kicker"><CalendarDays size={14}/> CAREPOINT PATIENT PORTAL</span><h1>My Appointments</h1><p>Keep track of upcoming visits, review completed care, and manage your clinic schedule in one place.</p></div>
                <button type="button" className="cp-appointments-primary" onClick={() => setPatientTab('Book Visit')}><Plus size={17}/> Book new appointment</button>
                <div className="cp-appointments-hero-art" aria-hidden="true"><CalendarDays size={76}/><HeartPulse size={30}/></div>
              </section>
              <section className="cp-appointment-stats" aria-label="Appointment summary">
                <button type="button" className={`cp-appointment-stat upcoming ${statusFilter === 'upcoming' ? 'chosen' : ''}`} onClick={() => setStatusFilter('upcoming')}><span className="cp-appointment-stat-icon"><CalendarDays size={20}/></span><span><strong>{upcoming.length}</strong><small>Upcoming visits</small></span><ChevronRight size={17}/></button>
                <button type="button" className={`cp-appointment-stat completed ${statusFilter === 'completed' ? 'chosen' : ''}`} onClick={() => setStatusFilter('completed')}><span className="cp-appointment-stat-icon"><CheckCircle2 size={20}/></span><span><strong>{appointments.filter((a) => a.status === 'completed').length}</strong><small>Completed visits</small></span><ChevronRight size={17}/></button>
                <button type="button" className={`cp-appointment-stat pending ${statusFilter === 'scheduled' || statusFilter === 'confirmed' ? 'chosen' : ''}`} onClick={() => setStatusFilter('upcoming')}><span className="cp-appointment-stat-icon"><Clock3 size={20}/></span><span><strong>{appointments.filter((a) => ['scheduled','confirmed'].includes(a.status)).length}</strong><small>Awaiting visit</small></span><ChevronRight size={17}/></button>
                <button type="button" className={`cp-appointment-stat cancelled ${statusFilter === 'cancelled' ? 'chosen' : ''}`} onClick={() => setStatusFilter('cancelled')}><span className="cp-appointment-stat-icon"><XCircle size={20}/></span><span><strong>{appointments.filter((a) => a.status === 'cancelled').length}</strong><small>Cancelled</small></span><ChevronRight size={17}/></button>
              </section>
              <section className="cp-appointments-toolbar"><div><span className="cp-eyebrow">YOUR CARE SCHEDULE</span><h2>Appointment list</h2><p>View and manage all visits linked to your patient account.</p></div><label className="cp-appointments-search"><Search size={17}/><input value={apptQuery} onChange={(e) => setApptQuery(e.target.value)} placeholder="Search doctor, reason or reference..." aria-label="Search appointments"/>{apptQuery && <button type="button" onClick={() => setApptQuery('')} aria-label="Clear search"><X size={14}/></button>}</label></section>
              <div className="cp-appointments-filter-row">{(['all','upcoming','completed','cancelled'] as const).map((st) => <button key={st} type="button" className={`cp-appointments-filter ${statusFilter === st ? 'active' : ''}`} onClick={() => setStatusFilter(st)}>{st === 'all' ? `All appointments (${appointments.length})` : st === 'upcoming' ? `Upcoming (${upcoming.length})` : st === 'completed' ? `Completed (${appointments.filter((a) => a.status === 'completed').length})` : `Cancelled (${appointments.filter((a) => a.status === 'cancelled').length})`}</button>)}</div>
              {loading ? <div className="cp-appointments-empty"><Loader2 size={25} className="cp-spin"/><strong>Loading your appointments</strong><span>Your latest clinic schedule is being retrieved.</span></div> : filteredAppointments.length === 0 ? <div className="cp-appointments-empty"><span className="cp-appointments-empty-icon"><CalendarDays size={28}/></span><strong>{apptQuery ? 'No matching appointments' : 'No appointments in this view'}</strong><span>{apptQuery ? 'Try another doctor name, reference number, or visit reason.' : 'When you book a clinic visit, it will appear here with its status and details.'}</span>{!apptQuery && <button type="button" className="cp-btn-teal" onClick={() => setPatientTab('Book Visit')}><Plus size={15}/> Book your first appointment</button>}</div> : (
                <div className="cp-appointment-card-list">{filteredAppointments.map((appt) => {const doc=doctorMap.get(appt.doctor_id);const doctorName=doc?`Dr. ${doc.first_name} ${doc.last_name}`:`Doctor #${appt.doctor_id}`;const initials=doc?`${doc.first_name?.[0]||'D'}${doc.last_name?.[0]||'R'}`.toUpperCase():'DR';const date=new Date(appt.start_at);const canManage=['scheduled','confirmed'].includes(appt.status)&&date>=new Date();return <article className="cp-appointment-card" key={appt.appointment_id}><div className="cp-appointment-card-main"><div className="cp-appointment-doctor-avatar">{initials}</div><div className="cp-appointment-doctor-info"><div className="cp-appointment-doctor-heading"><h3>{doctorName}</h3><span className={`cp-status-pill status-${appt.status}`}>{appt.status.replace('_',' ')}</span></div><p>{appt.reason||'General consultation'}</p><small><span><CalendarDays size={14}/>{date.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric',year:'numeric'})}</span><span><Clock3 size={14}/>{date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</span></small></div></div><div className="cp-appointment-card-meta"><span>APPOINTMENT REFERENCE</span><strong>APT-{String(appt.appointment_id).padStart(5,'0')}</strong><small><MapPin size={13}/> CarePoint Clinic · Asia/Dushanbe</small></div><div className="cp-appointment-card-actions"><button type="button" className="cp-appointment-action primary" onClick={() => setVisitPassAppt(appt)}><Eye size={14}/> View pass</button><button type="button" className="cp-appointment-action" onClick={() => { setCommunicationAppointmentId(appt.appointment_id); setPatientTab('Communications'); }}><MessageCircle size={14}/> Contact doctor</button>{canManage&&<button type="button" className="cp-appointment-action" onClick={() => openReschedule(appt)}><RefreshCw size={14}/> Reschedule</button>}<button type="button" className="cp-appointment-action" onClick={() => void openHistory(appt.appointment_id)}><History size={14}/> History</button>{appt.status==='scheduled'&&date>=new Date()&&<button type="button" className="cp-appointment-action danger" onClick={() => void changeStatus(appt.appointment_id,'cancelled')}><X size={14}/> Cancel</button>}</div></article>;})}</div>
              )}
              <section className="cp-appointments-help-strip"><span><Headset size={20}/></span><div><strong>Need to change your plans?</strong><p>You can reschedule an eligible appointment or contact the clinic team for help.</p></div><button type="button" onClick={() => setNotice('For help with your appointment, please contact the clinic reception during clinic hours (Asia/Dushanbe).')}>Get support <ArrowRight size={14}/></button></section>
            </div>
          )}

          {patientTab === 'Notifications' && (
            <div className="cp-notifications-page">
              <section className="cp-notifications-hero">
                <div className="cp-notifications-hero-icon"><Bell size={31}/></div>
                <div className="cp-notifications-hero-copy"><span className="cp-eyebrow">CAREPOINT UPDATES</span><h1>Notifications</h1><p>Stay up to date with your appointments and important clinic updates.</p></div>
                <button type="button" className="cp-btn-teal" onClick={() => void markAllNotificationsRead()} disabled={unreadNotificationCount === 0}><CheckCheck size={16}/> Mark all as read</button>
              </section>
              <section className="cp-notification-summary">
                <article><span className="cp-notification-summary-icon all"><Bell size={20}/></span><div><strong>{notifications.length}</strong><small>All notifications</small></div></article>
                <article><span className="cp-notification-summary-icon unread"><Mail size={20}/></span><div><strong>{unreadNotificationCount}</strong><small>Unread</small></div></article>
                <article><span className="cp-notification-summary-icon read"><CheckCircle2 size={20}/></span><div><strong>{notifications.filter((item) => item.is_read).length}</strong><small>Read</small></div></article>
              </section>
              <section className="cp-notifications-panel">
                <div className="cp-notifications-toolbar"><div className="cp-notifications-tabs">{(['all','unread','read'] as const).map((filter) => <button type="button" key={filter} className={notificationFilter === filter ? 'active' : ''} onClick={() => setNotificationFilter(filter)}>{filter === 'all' ? <LayoutGrid size={15}/> : filter === 'unread' ? <Mail size={15}/> : <Check size={15}/>} {filter === 'all' ? 'All' : filter === 'unread' ? 'Unread' : 'Read'}{filter === 'unread' && unreadNotificationCount > 0 && <span>{unreadNotificationCount}</span>}</button>)}</div><span className="cp-notifications-live"><span/> Updates refresh automatically</span></div>
                {(() => { const visible = notifications.filter((item) => notificationFilter === 'all' || (notificationFilter === 'unread' ? !item.is_read : item.is_read)); const today = new Date(); const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime(); const startYesterday = startToday - 86400000; const groups = [{ label: 'Today', items: visible.filter((item) => new Date(item.created_at).getTime() >= startToday) }, { label: 'Yesterday', items: visible.filter((item) => { const t = new Date(item.created_at).getTime(); return t >= startYesterday && t < startToday; }) }, { label: 'Earlier', items: visible.filter((item) => new Date(item.created_at).getTime() < startYesterday) }].filter((group) => group.items.length); return visible.length === 0 ? <div className="cp-notifications-empty"><span><Bell size={27}/></span><strong>{notificationFilter === 'unread' ? 'You are all caught up' : notificationFilter === 'read' ? 'No read notifications yet' : 'No notifications yet'}</strong><p>{notificationFilter === 'unread' ? 'There are no unread updates at the moment.' : 'Appointment confirmations and clinic updates will appear here.'}</p>{notificationFilter !== 'all' && <button type="button" onClick={() => setNotificationFilter('all')}>View all notifications</button>}</div> : <div className="cp-notification-groups">{groups.map((group) => <section className="cp-notification-group" key={group.label}><h2>{group.label}<span>{group.items.length}</span></h2><div className="cp-notification-feed">{group.items.map((item) => { const kind = item.notification_type.toLowerCase(); const isAppointment = kind.includes('appointment') || item.appointment_id !== null; const Icon = kind.includes('cancel') ? XCircle : kind.includes('remind') ? CalendarClock : isAppointment ? CalendarCheck : kind.includes('clinic') || kind.includes('update') ? Megaphone : Bell; return <article key={item.notification_id} className={`cp-notification-row ${item.is_read ? 'read' : 'unread'}`}><span className={`cp-notification-type-icon ${kind.includes('cancel') ? 'cancel' : kind.includes('remind') ? 'reminder' : isAppointment ? 'appointment' : 'general'}`}><Icon size={19}/></span><div className="cp-notification-row-copy"><div className="cp-notification-row-title"><strong>{item.title}</strong>{!item.is_read && <span className="cp-notification-new">New</span>}</div><p>{item.message}</p><small><Clock3 size={13}/>{new Date(item.created_at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small></div><div className="cp-notification-row-actions">{item.appointment_id !== null && <button type="button" onClick={() => setPatientTab(item.notification_type === 'message' || item.notification_type === 'call' ? 'Communications' : 'My Visits')}>{item.notification_type === 'message' ? 'Open conversation' : item.notification_type === 'call' ? 'View call' : 'View appointment'} <ArrowRight size={13}/></button>}{!item.is_read && <button type="button" className="cp-notification-mark-read" onClick={() => void markNotificationRead(item.notification_id)} aria-label={`Mark ${item.title} as read`}><Check size={16}/><span>Mark read</span></button>}</div></article>; })}</div></section>)}</div>; })()}
              </section>
              <section className="cp-notifications-help"><span><ShieldCheck size={19}/></span><div><strong>Important clinic updates</strong><p>Notifications are linked to your account and are only visible to you. New updates are checked automatically.</p></div><span className="cp-notifications-help-status"><span/> Secure updates</span></section>
            </div>
          )}

          {patientTab === 'Doctors' && (
            <div className="cp-find-doctors-page">
              <section className="cp-find-doctors-hero">
                <div className="cp-find-doctors-hero-copy"><span className="cp-find-doctors-kicker"><Stethoscope size={14}/> CAREPOINT MEDICAL DIRECTORY</span><h1>Find the right doctor for you</h1><p>Explore our clinic's medical team, learn about their departments, and choose a doctor for your next visit.</p><button type="button" onClick={() => setPatientTab('Book Visit')}><CalendarDays size={16}/> Book an appointment <ArrowRight size={15}/></button></div>
                <div className="cp-find-doctors-hero-art" aria-hidden="true"><HeartPulse size={90}/><Plus size={27}/></div>
              </section>
              <section className="cp-find-doctors-searchbar">
                <label className="cp-find-doctors-search"><Search size={19}/><input value={docSearch} onChange={(e) => setDocSearch(e.target.value)} placeholder="Search doctor name or department..." aria-label="Search doctors"/>{docSearch && <button type="button" onClick={() => setDocSearch('')} aria-label="Clear search"><X size={15}/></button>}</label>
                <label className="cp-find-doctors-select"><span>Department</span><select value={docSpecialty} onChange={(e) => setDocSpecialty(e.target.value)}><option value="All">All departments</option>{availableSpecialties.map((sp) => <option key={sp} value={sp}>{sp}</option>)}</select><ChevronDown size={15}/></label>
                <button type="button" className="cp-find-doctors-reset" onClick={() => {setDocSearch('');setDocSpecialty('All');setSelectedDoctorProfile(null);}}><RefreshCw size={15}/> Reset</button>
              </section>
              <section className="cp-find-doctors-layout">
                <aside className="cp-find-doctors-filters">
                  <div className="cp-find-filter-heading"><SlidersHorizontal size={18}/><strong>Filter doctors</strong></div>
                  <div className="cp-find-filter-group"><span>Departments</span><button type="button" className={`cp-find-filter-option ${docSpecialty==='All'?'active':''}`} onClick={() => setDocSpecialty('All')}><span className="cp-find-check">{docSpecialty==='All'&&<Check size={12}/>}</span>All departments</button>{availableSpecialties.map((sp) => <button type="button" key={sp} className={`cp-find-filter-option ${docSpecialty===sp?'active':''}`} onClick={() => setDocSpecialty(docSpecialty===sp?'All':sp)}><span className="cp-find-check">{docSpecialty===sp&&<Check size={12}/>}</span>{sp}</button>)}</div>
                  <div className="cp-find-filter-note"><ShieldCheck size={17}/><span>Doctor information is based on the clinic's current staff records.</span></div>
                </aside>
                <div className="cp-find-doctors-results">
                  <div className="cp-find-results-heading"><div><span className="cp-eyebrow">MEET OUR MEDICAL TEAM</span><h2>Our Doctors <span>({filteredDirectoryDoctors.length})</span></h2><p>Choose a specialist and view their clinic details.</p></div><span className="cp-find-roster-badge"><span/> Active clinic roster</span></div>
                  {selectedDoctorProfile && <section className="cp-find-doctor-detail"><div className="cp-find-detail-avatar">{selectedDoctorProfile.initials}</div><div className="cp-find-detail-copy"><span className="cp-eyebrow">DOCTOR PROFILE</span><h3>{selectedDoctorProfile.name}</h3><p>{selectedDoctorProfile.bio}</p><small>{selectedDoctorProfile.sublabel} · License: {selectedDoctorProfile.license}</small></div><button type="button" className="cp-find-detail-book" onClick={() => startDoctorBooking(selectedDoctorProfile)}><CalendarDays size={15}/> Book appointment</button><button type="button" className="cp-find-detail-close" onClick={() => setSelectedDoctorProfile(null)} aria-label="Close doctor details"><X size={17}/></button></section>}
                  {loading ? <div className="cp-find-doctors-empty"><Loader2 size={25}/><strong>Loading clinic doctors</strong><span>Please wait while the staff directory is updated.</span></div> : filteredDirectoryDoctors.length===0 ? <div className="cp-find-doctors-empty"><span className="cp-find-empty-icon"><Search size={25}/></span><strong>No doctors found</strong><span>Try another name or choose a different department.</span><button type="button" onClick={() => {setDocSearch('');setDocSpecialty('All');}}>Clear filters</button></div> : <div className="cp-find-doctor-grid">{filteredDirectoryDoctors.map((doc) => <article className="cp-find-doctor-card" key={doc.doctor_id}><div className="cp-find-doctor-card-top"><div className="cp-find-doctor-avatar">{doc.initials}</div><span className="cp-find-doctor-active"><span/> Active</span></div><div className="cp-find-doctor-card-copy"><h3>{doc.name}</h3><span className="cp-find-doctor-specialty">{doc.specialty}</span><p>{doc.bio}</p></div><div className="cp-find-doctor-dept"><Building2 size={14}/><span>{doc.sublabel}</span></div><div className="cp-find-doctor-credential"><span><ShieldCheck size={14}/> Clinic record</span><strong>{doc.license}</strong></div><div className="cp-find-doctor-actions"><button type="button" className="cp-find-profile-btn" onClick={() => setSelectedDoctorProfile(doc)}><User size={15}/> View profile</button><button type="button" className="cp-find-book-btn" onClick={() => jumpToDoctorBook(doc.doctor_id,doc.specialty)}><CalendarDays size={15}/> Book</button></div></article>)}</div>}
                  <div className="cp-find-directory-foot">Showing {filteredDirectoryDoctors.length} of {directoryDoctors.length} active doctors <span>·</span> Clinic records update as staff details change.</div>
                </div>
                <aside className="cp-find-doctors-aside"><section className="cp-find-quick-info"><h3><Activity size={17}/> Directory overview</h3><div><span className="cp-find-info-icon"><Users size={19}/></span><span><strong>{directoryDoctors.length}</strong><small>Active doctors</small></span></div><div><span className="cp-find-info-icon"><Building2 size={19}/></span><span><strong>{departments.length}</strong><small>Clinic departments</small></span></div><div><span className="cp-find-info-icon"><Stethoscope size={19}/></span><span><strong>{availableSpecialties.length}</strong><small>Specialty groups</small></span></div></section><section className="cp-find-help-card"><span><Headset size={23}/></span><h3>Need help choosing?</h3><p>Our clinic reception team can help you find the right department for your needs.</p><button type="button" onClick={() => setNotice('For help choosing a doctor, please contact the clinic reception during clinic hours (Asia/Dushanbe).')}>Contact support <ArrowRight size={14}/></button></section></aside>
              </section>
            </div>
          )}

          {patientTab === 'Profile' && (
            <section className="cp-profile-layout">
              <div className="cp-stack-24">
                <div className="cp-card">
                  <div className="cp-profile-hero-row" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <span className="cp-avatar-xl">{profileImageUrl ? <img src={profileImageUrl} alt="Your profile" /> : userInitials}</span>
                      <div>
                        <span className="cp-spec-badge">Verified Patient Account</span>
                        <h2>{displayFullName}</h2>
                        <p className="cp-muted-text">
                          {currentUser?.email} · {roleBadgeLabel}
                        </p>
                      </div>
                    </div>
                    <div className="cp-profile-photo-actions">
                      <label className="cp-btn-outline-sm cp-photo-upload" htmlFor="cp-profile-photo-input">
                        <User size={14} /> {profileImageBusy ? 'Uploading…' : profileImageUrl ? 'Change Photo' : 'Upload Photo'}
                      </label>
                      <input id="cp-profile-photo-input" className="cp-visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProfilePhotoChange} disabled={profileImageBusy} />
                      {profileImageUrl && <button type="button" className="cp-btn-danger-outline" onClick={removeProfilePhoto} disabled={profileImageBusy}>Remove</button>}
                    </div>
                    <button
                      type="button"
                      className="cp-btn-outline-sm"
                      onClick={() => setProfileEditing((v) => !v)}
                    >
                      <Edit3 size={14} /> {profileEditing ? 'Cancel Edit' : 'Edit Profile'}
                    </button>
                  </div>

                  {profileEditing ? (
                    <form onSubmit={saveProfileChanges} className="cp-booking-form">
                      <div className="cp-form-grid-2">
                        <label className="cp-field">
                          <span>First Name</span>
                          <input
                            type="text"
                            required
                            value={profileForm.first_name}
                            onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                          />
                        </label>
                        <label className="cp-field">
                          <span>Last Name</span>
                          <input
                            type="text"
                            required
                            value={profileForm.last_name}
                            onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="cp-form-grid-2">
                        <label className="cp-field">
                          <span>Phone Number</span>
                          <input
                            type="text"
                            required
                            value={profileForm.phone}
                            onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                          />
                        </label>
                        <label className="cp-field">
                          <span>Date of Birth</span>
                          <input
                            type="date"
                            value={profileForm.date_of_birth}
                            onChange={(e) => setProfileForm({ ...profileForm, date_of_birth: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="cp-form-actions">
                        <button type="submit" className="cp-btn-teal" disabled={profileSaving}>
                          <Check size={16} /> {profileSaving ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="cp-profile-fields-grid">
                        <div className="cp-info-tile">
                          <label>
                            <User size={14} /> Full Name
                          </label>
                          <strong>{displayFullName}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <Mail size={14} /> Email Address
                          </label>
                          <strong>{currentUser?.email || myPatientRecord?.email || '—'}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <Phone size={14} /> Phone Number
                          </label>
                          <strong>{currentUser?.phone || myPatientRecord?.phone || '—'}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <ShieldCheck size={14} /> Patient ID
                          </label>
                          <strong>#{currentUser?.patient_id ?? myPatientRecord?.patient_id ?? '—'}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <CalendarDays size={14} /> Date of Birth
                          </label>
                          <strong>{currentUser?.date_of_birth || myPatientRecord?.date_of_birth || 'Not set'}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <Clock3 size={14} /> Clinic Timezone
                          </label>
                          <strong>Asia/Dushanbe (UTC+5)</strong>
                        </div>
                      </div>

                      <div className="cp-form-actions">
                        <button
                          type="button"
                          className="cp-btn-teal"
                          onClick={() => setPatientTab('Book Visit')}
                        >
                          <CalendarDays size={16} /> Book an Appointment
                        </button>
                        <button type="button" className="cp-btn-danger-outline" onClick={logout}>
                          <LogOut size={16} /> Sign Out
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <span className="cp-eyebrow">ACCOUNT SECURITY</span>
                      <h2>Change Password</h2>
                    </div>
                    <Lock size={18} />
                  </div>
                  <form onSubmit={submitPasswordChange} className="cp-booking-form">
                    <div className="cp-form-grid-3">
                      <label className="cp-field">
                        <span>Current Password</span>
                        <input
                          type="password"
                          required
                          value={passwordForm.current_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>New Password (12+ chars)</span>
                        <input
                          type="password"
                          required
                          minLength={12}
                          value={passwordForm.new_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Confirm New Password</span>
                        <input
                          type="password"
                          required
                          minLength={12}
                          value={passwordForm.confirm_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="cp-form-actions">
                      <button type="submit" className="cp-btn-outline" disabled={passwordBusy}>
                        <KeyRound size={15} /> {passwordBusy ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              <div className="cp-card">
                <h3>Care Summary</h3>
                <div className="cp-summary-stack">
                  <div className="cp-summary-row">
                    <span>Upcoming Visits</span>
                    <strong>{upcoming.length}</strong>
                  </div>
                  <div className="cp-summary-row">
                    <span>Completed Visits</span>
                    <strong>{completedCount}</strong>
                  </div>
                  <div className="cp-summary-row">
                    <span>Cancelled Visits</span>
                    <strong>{cancelledCount}</strong>
                  </div>
                  <div className="cp-summary-row">
                    <span>Total Bookings</span>
                    <strong>{appointments.length}</strong>
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>

        <nav className="cp-patient-mobile-nav" aria-label="Patient mobile navigation">
          {patientNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`cp-mobile-nav-item ${patientTab === item.id ? 'active' : ''}`}
              onClick={() => setPatientTab(item.id)}
            >
              {item.icon}<span>{item.label === 'Book Appointment' ? 'Book' : item.label === 'My Appointments' ? 'Visits' : item.label === 'Find Doctors' ? 'Doctors' : item.label === 'My Profile' ? 'Profile' : item.label === 'Messages' ? 'Messages' : 'Home'}</span>
            </button>
          ))}
        </nav>

        {HistoryAuditModal}
        {RescheduleAppointmentModal}
        {VisitPassModal}
        {DoctorEditModal}
        </div>
      </div>
    );
  }

  /* ============================================================================
     ADMIN / RECEPTIONIST / DOCTOR OPERATIONS WORKSPACE
     ============================================================================ */
  const adminNavItems: Array<{
    id: 'Overview' | 'Appointments' | 'Book Visit' | 'Patients' | 'Doctors' | 'Departments' | 'Users' | 'Reports' | 'Communications' | 'Profile';
    label: string;
    icon: ReactNode;
  }> = [
    { id: 'Overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'Appointments', label: 'Appointments', icon: <FileText size={17} /> },
    ...(canManageClinic ? [
      { id: 'Book Visit' as const, label: 'Book Visit', icon: <CalendarDays size={17} /> },
      { id: 'Patients' as const, label: 'Patients', icon: <Users size={17} /> },
      { id: 'Doctors' as const, label: 'Doctors & Shifts', icon: <Stethoscope size={17} /> },
    ] : []),
    ...(currentUser?.role === 'admin' ? [
      { id: 'Departments' as const, label: 'Departments', icon: <Building2 size={17} /> },
      { id: 'Users' as const, label: 'User Accounts', icon: <ShieldCheck size={17} /> },
    ] : []),
    ...(isDoctorRole ? [
      { id: 'Communications' as const, label: 'Messages & Calls', icon: <MessageCircle size={17} /> },
    ] : []),
    ...((canManageClinic || isDoctorRole) ? [
      { id: 'Reports' as const, label: 'Reports & Analytics', icon: <Activity size={17} /> },
    ] : []),
    { id: 'Profile', label: 'Profile', icon: <User size={17} /> },
  ];

  return (
    <div className="cp-admin-shell">
      <aside className={`cp-admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="cp-sidebar-top">
          <div className="cp-brand-lockup">
            <span className="cp-brand-mark">
              <HeartPulse size={20} />
            </span>
            <span className="cp-brand-copy">
              <strong>CarePoint</strong>
              <small>Clinic Operations</small>
            </span>
          </div>
          <button
            type="button"
            className="cp-icon-close cp-mobile-only"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="cp-sidebar-nav">
          {adminNavItems.map((item) => {
            const active = adminTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`cp-sidebar-link ${active ? 'active' : ''}`}
                onClick={() => {
                  setAdminTab(item.id);
                  setSidebarOpen(false);
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="cp-sidebar-footer">
          <div className="cp-sidebar-user">
            <span className="cp-avatar-sm">{profileImageUrl ? <img src={profileImageUrl} alt="" /> : userInitials}</span>
            <div>
              <strong>{displayFullName}</strong>
              <small>{roleBadgeLabel}</small>
            </div>
          </div>
          <button type="button" className="cp-btn-outline-sm" onClick={logout}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="cp-admin-body">
        <header className="cp-admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="cp-icon-btn cp-mobile-only"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <strong>{adminTab}</strong>
              <small className="cp-muted-text" style={{ display: 'block' }}>
                Asia/Dushanbe · Real-Time Clinical Queue
              </small>
            </div>
          </div>

          <label className="cp-admin-search"><Search size={16}/><input aria-label="Search appointments" value={apptQuery} onChange={(e) => setApptQuery(e.target.value)} placeholder="Search appointments..." /></label>
          <div className="cp-topbar-right">
            {NotificationMenu}
            <button
              type="button"
              className="cp-icon-btn"
              title="Sync live clinic queue"
              onClick={() => { void load(); void loadStaffResources(); }}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="cp-user-pill"
              onClick={() => setAdminTab('Profile')}
            >
              <span className="cp-avatar-sm">{profileImageUrl ? <img src={profileImageUrl} alt="" /> : userInitials}</span>
              <span className="cp-user-pill-text">
                <strong>{displayFullName}</strong>
                <small>{roleBadgeLabel}</small>
              </span>
            </button>
          </div>
          <nav className="cp-admin-feature-nav" aria-label="Clinic features">
            {adminNavItems.map((item) => (
              <button key={item.id} type="button" className={`cp-admin-feature-link ${adminTab === item.id ? 'active' : ''}`} onClick={() => setAdminTab(item.id)}>
                {item.icon}<span>{item.label}</span>
              </button>
            ))}
          </nav>
        </header>

        <main className="cp-admin-main">
          {notice && (
            <div className="cp-notice-banner">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')}>
                <X size={15} />
              </button>
            </div>
          )}

          {adminTab === 'Communications' && isDoctorRole && <CommunicationCenter api={API} role="doctor" userId={currentUser?.user_id || 0} />}

          {adminTab === 'Overview' && (
            <div className="cp-stack-24">
              <section className="cp-admin-welcome">
                <div><span className="cp-admin-welcome-kicker">CAREPOINT CLINIC OPERATIONS</span><h1>Welcome back, {firstNameOnly}.</h1><p>Here is the latest overview of your clinic activity and appointment queue.</p><small><span className="cp-live-dot"/> Live clinic workspace · Asia/Dushanbe</small></div>
                <div className="cp-admin-welcome-date"><CalendarDays size={18}/><span>{new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</span></div>
              </section>
              <section className="cp-kpi-grid-4">
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Total Appointments</span>
                  <strong className="cp-kpi-value">{appointments.length}</strong>
                  <small className="cp-kpi-sub">All recorded clinic bookings</small>
                </div>
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Total Patients</span>
                  <strong className="cp-kpi-value">{patients.length}</strong>
                  <small className="cp-kpi-sub">Registered patient records</small>
                </div>
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Active Doctors</span>
                  <strong className="cp-kpi-value">{doctors.filter((doctor) => doctor.is_active).length}</strong>
                  <small className="cp-kpi-sub">Available clinic specialists</small>
                </div>
                <div className="cp-kpi-card">
                  <span className="cp-kpi-label">Completed Visits</span>
                  <strong className="cp-kpi-value">
                    {completedCount}
                  </strong>
                  <small className="cp-kpi-sub">Visits marked as completed</small>
                </div>
              </section>

              <section className="cp-admin-analytics-grid">
                <div className="cp-card cp-admin-trend-card">
                  <div className="cp-card-head"><div><span className="cp-eyebrow">APPOINTMENT ACTIVITY</span><h2>Bookings over the last 7 days</h2></div><span className="cp-live-system-pill">Database report</span></div>
                  {reportSummary?.appointments_last_7_days?.length ? <div className="cp-admin-bars">{reportSummary.appointments_last_7_days.map((day) => { const max = Math.max(1,...reportSummary.appointments_last_7_days.map((item) => item.total)); return <div className="cp-admin-bar-col" key={day.date}><strong>{day.total}</strong><span className="cp-admin-bar-track"><i style={{height:`${Math.max(5,(day.total/max)*100)}%`}}/></span><small>{new Date(day.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'})}</small></div>; })}</div> : <div className="cp-empty-slots">Appointment trend data will appear when report data is available.</div>}
                </div>
                <div className="cp-card cp-admin-status-card">
                  <div className="cp-card-head"><div><span className="cp-eyebrow">CLINIC WORKLOAD</span><h2>Appointment status</h2></div></div>
                  <div className="cp-status-breakdown">{['scheduled','confirmed','completed','cancelled','no_show'].map((status) => { const count = reportSummary?.status_breakdown?.[status] ?? appointments.filter((item) => item.status === status).length; const total = Math.max(1,appointments.length); return <div className="cp-status-row" key={status}><span className={`cp-status-dot ${status}`}/><span>{status.replace('_',' ')}</span><strong>{count}</strong><div><i style={{width:`${Math.min(100,(count/total)*100)}%`}}/></div></div>; })}</div>
                </div>
              </section>

              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">LATEST CLINIC ACTIVITY</span><h2>Recently created appointments</h2></div><button type="button" className="cp-btn-outline-sm" onClick={() => setAdminTab('Appointments')}>View all <ArrowRight size={13}/></button></div>
                {appointments.length ? <div className="cp-admin-recent-list">{[...appointments].sort((a,b) => b.appointment_id-a.appointment_id).slice(0,5).map((appt) => { const pat=patientMap.get(appt.patient_id); const doc=doctorMap.get(appt.doctor_id); return <div className="cp-admin-recent-item" key={appt.appointment_id}><span className="cp-admin-recent-icon"><CalendarDays size={16}/></span><div><strong>{pat ? `${pat.first_name} ${pat.last_name}` : `Patient #${appt.patient_id}`}</strong><small>{doc ? `Dr. ${doc.first_name} ${doc.last_name}` : `Doctor #${appt.doctor_id}`} · APT-{String(appt.appointment_id).padStart(5,'0')}</small></div><time>{formatClinicDateTime(appt.start_at)}</time><span className={`cp-status-pill status-${appt.status}`}>{appt.status}</span></div>; })}</div> : <div className="cp-empty-slots">No appointment activity has been recorded yet.</div>}
              </section>

              <section className="cp-card">
                <div className="cp-card-head">
                  <div>
                    <span className="cp-eyebrow">LIVE OPERATIONS QUEUE</span>
                    <h2>Upcoming Clinic Visits ({upcoming.length})</h2>
                  </div>
                  <div className="cp-row-actions">
                    {canManageClinic && (
                      <button
                        type="button"
                        className="cp-btn-teal-sm"
                        onClick={() => setAdminTab('Book Visit')}
                      >
                        <Plus size={14} /> Book Walk-In
                      </button>
                    )}
                    <button
                      type="button"
                      className="cp-btn-outline-sm"
                      onClick={() => setAdminTab('Appointments')}
                    >
                      All Appointments
                    </button>
                  </div>
                </div>

                {upcoming.length === 0 ? (
                  <div className="cp-empty-slots">No upcoming scheduled or confirmed appointments.</div>
                ) : (
                  <div className="cp-table-wrap">
                    <table className="cp-table">
                      <thead>
                        <tr>
                          <th>Ref</th>
                          <th>Patient</th>
                          <th>Doctor</th>
                          <th>Date & Time</th>
                          <th>Status</th>
                          <th>Quick Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {upcoming.slice(0, 8).map((appt) => {
                          const doc = doctorMap.get(appt.doctor_id);
                          const pat = patientMap.get(appt.patient_id);
                          return (
                            <tr key={appt.appointment_id}>
                              <td>
                                <strong>APT-{String(appt.appointment_id).padStart(5, '0')}</strong>
                              </td>
                              <td>
                                {pat ? `${pat.first_name} ${pat.last_name}` : `Patient #${appt.patient_id}`}
                              </td>
                              <td>
                                {doc ? `Dr. ${doc.first_name} ${doc.last_name}` : `Doctor #${appt.doctor_id}`}
                              </td>
                              <td>{formatClinicDateTime(appt.start_at)}</td>
                              <td>
                                <span className={`cp-status-pill status-${appt.status}`}>{appt.status}</span>
                              </td>
                              <td>
                                <div className="cp-row-actions">
                                  {canManageClinic && appt.status === 'scheduled' && (
                                    <button
                                      type="button"
                                      className="cp-btn-teal-sm"
                                      onClick={() => void changeStatus(appt.appointment_id, 'confirmed')}
                                    >
                                      Confirm
                                    </button>
                                  )}
                                  {(canManageClinic || isDoctorRole) && appt.status === 'confirmed' && (
                                    <button
                                      type="button"
                                      className="cp-btn-teal-sm"
                                      onClick={() => void changeStatus(appt.appointment_id, 'completed')}
                                    >
                                      Complete
                                    </button>
                                  )}
                                  {canManageClinic && (
                                    <button
                                      type="button"
                                      className="cp-btn-outline-sm"
                                      onClick={() => openReschedule(appt)}
                                    >
                                      Reschedule
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => setVisitPassAppt(appt)}
                                  >
                                    Pass
                                  </button>
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => void openHistory(appt.appointment_id)}
                                  >
                                    History
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {adminTab === 'Patients' && canManageClinic && (
            <div className="cp-stack-24">
              <section className="cp-card">
                <div className="cp-card-head">
                  <div><span className="cp-eyebrow">PATIENT REGISTRATION</span><h2>Add a Patient</h2></div>
                </div>
                <form onSubmit={submitPatient} className="cp-booking-form">
                  <div className="cp-form-grid-3">
                    <label className="cp-field"><span>First Name</span><input required maxLength={80} value={patientForm.first_name} onChange={(e) => setPatientForm({ ...patientForm, first_name: e.target.value })} /></label>
                    <label className="cp-field"><span>Last Name</span><input required maxLength={80} value={patientForm.last_name} onChange={(e) => setPatientForm({ ...patientForm, last_name: e.target.value })} /></label>
                    <label className="cp-field"><span>Phone</span><input required maxLength={30} value={patientForm.phone} onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })} /></label>
                  </div>
                  <div className="cp-form-grid-3">
                    <label className="cp-field"><span>Email (optional)</span><input type="email" value={patientForm.email} onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })} /></label>
                    <label className="cp-field"><span>Date of Birth</span><input type="date" max={localDate()} value={patientForm.date_of_birth} onChange={(e) => setPatientForm({ ...patientForm, date_of_birth: e.target.value })} /></label>
                    <div className="cp-form-actions align-end"><button type="submit" className="cp-btn-teal" disabled={saving}><UserPlus size={15} /> {saving ? 'Saving...' : 'Register Patient'}</button></div>
                  </div>
                </form>
              </section>
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">PATIENT DIRECTORY</span><h2>Registered Patients ({patients.length})</h2></div><span className="cp-muted-text">Search and update patient details</span></div>
                <label className="cp-search-field"><Search size={16} /><input value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} placeholder="Search by patient name, email or phone" /></label>
                <div className="cp-table-wrap"><table className="cp-table">
                  <thead><tr><th>Patient</th><th>Phone</th><th>Email</th><th>Date of Birth</th><th>Action</th></tr></thead>
                  <tbody>{patients.filter((p) => `${p.first_name} ${p.last_name} ${p.email || ''} ${p.phone || ''}`.toLowerCase().includes(patientQuery.toLowerCase())).map((p) => (
                    <tr key={p.patient_id}><td><strong>{p.first_name} {p.last_name}</strong><small className="cp-table-sub">PAT-{String(p.patient_id).padStart(5, '0')}</small></td><td>{p.phone || '—'}</td><td>{p.email || '—'}</td><td>{p.date_of_birth || '—'}</td><td><button type="button" className="cp-btn-outline-sm" onClick={() => { setEditingPatient(p); setEditPatientForm({ first_name: p.first_name, last_name: p.last_name, phone: p.phone || '', email: p.email || '', date_of_birth: p.date_of_birth || '' }); }}><Edit3 size={13} /> Edit</button></td></tr>
                  ))}</tbody>
                </table></div>
              </section>
              {editingPatient && (
                <div className="cp-modal-backdrop" onClick={() => setEditingPatient(null)}>
                  <div className="cp-modal-card" onClick={(e) => e.stopPropagation()}>
                    <div className="cp-modal-head"><div><span className="cp-eyebrow">PATIENT RECORD</span><h3>Edit Patient #{editingPatient.patient_id}</h3></div><button type="button" className="cp-icon-close" onClick={() => setEditingPatient(null)}><X size={18} /></button></div>
                    <form onSubmit={submitPatientUpdate} className="cp-booking-form">
                      <label className="cp-field"><span>First Name</span><input required value={editPatientForm.first_name} onChange={(e) => setEditPatientForm({ ...editPatientForm, first_name: e.target.value })} /></label>
                      <label className="cp-field"><span>Last Name</span><input required value={editPatientForm.last_name} onChange={(e) => setEditPatientForm({ ...editPatientForm, last_name: e.target.value })} /></label>
                      <label className="cp-field"><span>Phone</span><input required value={editPatientForm.phone} onChange={(e) => setEditPatientForm({ ...editPatientForm, phone: e.target.value })} /></label>
                      <label className="cp-field"><span>Email</span><input type="email" value={editPatientForm.email} onChange={(e) => setEditPatientForm({ ...editPatientForm, email: e.target.value })} /></label>
                      <label className="cp-field"><span>Date of Birth</span><input type="date" max={localDate()} value={editPatientForm.date_of_birth} onChange={(e) => setEditPatientForm({ ...editPatientForm, date_of_birth: e.target.value })} /></label>
                      <div className="cp-form-actions"><button type="submit" className="cp-btn-teal"><CheckCircle2 size={15} /> Save Patient</button><button type="button" className="cp-btn-outline" onClick={() => setEditingPatient(null)}>Cancel</button></div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {adminTab === 'Departments' && currentUser?.role === 'admin' && (
            <div className="cp-stack-24">
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">CLINICAL STRUCTURE</span><h2>Manage Departments</h2></div></div>
                <form onSubmit={submitDepartment} className="cp-booking-form">
                  <div className="cp-form-grid-2">
                    <label className="cp-field"><span>Department Name</span><input required minLength={2} maxLength={100} value={departmentForm.name} onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })} placeholder="e.g. Neurology" /></label>
                    <label className="cp-field"><span>Description</span><input maxLength={2000} value={departmentForm.description} onChange={(e) => setDepartmentForm({ ...departmentForm, description: e.target.value })} placeholder="Short description of services" /></label>
                  </div>
                  <div className="cp-form-actions"><button type="submit" className="cp-btn-teal"><Plus size={15} /> Add Department</button></div>
                </form>
              </section>
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">DEPARTMENT DIRECTORY</span><h2>{departments.length} Departments</h2></div></div>
                <div className="cp-doctors-grid">{departments.map((department) => (
                  <article className="cp-doctor-card" key={department.department_id}>
                    {editingDepartmentId === department.department_id ? (
                      <form onSubmit={saveDepartmentEdit} className="cp-booking-form">
                        <label className="cp-field"><span>Name</span><input required value={editingDepartmentForm.name} onChange={(e) => setEditingDepartmentForm({ ...editingDepartmentForm, name: e.target.value })} /></label>
                        <label className="cp-field"><span>Description</span><input value={editingDepartmentForm.description} onChange={(e) => setEditingDepartmentForm({ ...editingDepartmentForm, description: e.target.value })} /></label>
                        <div className="cp-row-actions"><button className="cp-btn-teal-sm" type="submit">Save</button><button className="cp-btn-outline-sm" type="button" onClick={() => setEditingDepartmentId(null)}>Cancel</button></div>
                      </form>
                    ) : (
                      <>
                        <div className="cp-doctor-card-top"><span className="cp-doc-initials"><Building2 size={20} /></span><div><h4>{department.name}</h4><span className="cp-spec-badge">{department.doctor_count} assigned doctors</span></div></div>
                        <p className="cp-muted-text">{department.description || 'No department description added.'}</p>
                        <div className="cp-row-actions"><button type="button" className="cp-btn-outline-sm" onClick={() => { setEditingDepartmentId(department.department_id); setEditingDepartmentForm({ name: department.name, description: department.description || '' }); }}><Edit3 size={13} /> Edit</button><button type="button" className="cp-btn-danger-sm" onClick={() => void deleteDepartment(department.department_id)}><Trash2 size={13} /> Delete</button></div>
                      </>
                    )}
                  </article>
                ))}</div>
              </section>
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">MEDICAL TEAM ASSIGNMENTS</span><h2>Assign Doctors to Departments</h2></div></div>
                {doctors.map((doctor) => {
                  const selected = departmentSelections[doctor.doctor_id] ?? doctor.department_ids ?? [];
                  const primary = primaryDepartmentSelections[doctor.doctor_id] ?? doctor.primary_department_id ?? '';
                  return <div className="cp-department-assignment" key={doctor.doctor_id}>
                    <div><strong>Dr. {doctor.first_name} {doctor.last_name}</strong><small>{doctor.email}</small></div>
                    <label className="cp-field"><span>Departments (select multiple)</span><select multiple size={Math.min(Math.max(departments.length, 2), 5)} value={selected.map(String)} onChange={(e) => setDepartmentSelections({ ...departmentSelections, [doctor.doctor_id]: Array.from(e.target.selectedOptions, (option) => Number(option.value)) })}>{departments.map((department) => <option key={department.department_id} value={department.department_id}>{department.name}</option>)}</select></label>
                    <label className="cp-field"><span>Primary Department</span><select value={String(primary)} onChange={(e) => setPrimaryDepartmentSelections({ ...primaryDepartmentSelections, [doctor.doctor_id]: e.target.value ? Number(e.target.value) : '' })}><option value="">Use first assigned department</option>{selected.map((departmentId) => departments.find((department) => department.department_id === departmentId)).filter(Boolean).map((department) => <option key={department!.department_id} value={department!.department_id}>{department!.name}</option>)}</select></label>
                    <button type="button" className="cp-btn-teal-sm" onClick={() => void saveDoctorDepartments(doctor.doctor_id)}><CheckCircle2 size={14} /> Save Assignment</button>
                  </div>;
                })}
              </section>
            </div>
          )}

          {adminTab === 'Users' && currentUser?.role === 'admin' && (
            <div className="cp-stack-24">
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">ACCESS CONTROL</span><h2>Create a User Account</h2></div></div>
                <form onSubmit={createClinicUser} className="cp-booking-form">
                  <div className="cp-form-grid-3">
                    <label className="cp-field"><span>Email Address</span><input type="email" required value={newAccountForm.email} onChange={(e) => setNewAccountForm({ ...newAccountForm, email: e.target.value })} /></label>
                    <label className="cp-field"><span>Temporary Password (12+ characters)</span><input type="password" minLength={12} required value={newAccountForm.password} onChange={(e) => setNewAccountForm({ ...newAccountForm, password: e.target.value })} /></label>
                    <label className="cp-field"><span>Account Role</span><select value={newAccountForm.role} onChange={(e) => setNewAccountForm({ ...newAccountForm, role: e.target.value, patient_id: '', doctor_id: '' })}><option value="receptionist">Receptionist</option><option value="admin">Administrator</option><option value="doctor">Doctor</option><option value="patient">Patient</option></select></label>
                  </div>
                  {['admin', 'receptionist'].includes(newAccountForm.role) && <div className="cp-form-grid-3"><label className="cp-field"><span>Staff Full Name</span><input type="text" required minLength={2} maxLength={160} value={newAccountForm.full_name} onChange={(e) => setNewAccountForm({ ...newAccountForm, full_name: e.target.value })} /></label><label className="cp-field"><span>Contact Phone (optional)</span><input type="tel" maxLength={30} value={newAccountForm.phone} onChange={(e) => setNewAccountForm({ ...newAccountForm, phone: e.target.value })} /></label></div>}
                  {newAccountForm.role === 'doctor' && <label className="cp-field"><span>Doctor Record</span><select required value={newAccountForm.doctor_id} onChange={(e) => setNewAccountForm({ ...newAccountForm, doctor_id: e.target.value })}><option value="">Select doctor</option>{doctors.map((doctor) => <option key={doctor.doctor_id} value={doctor.doctor_id}>Dr. {doctor.first_name} {doctor.last_name}</option>)}</select></label>}
                  {newAccountForm.role === 'patient' && <label className="cp-field"><span>Patient Record</span><select required value={newAccountForm.patient_id} onChange={(e) => setNewAccountForm({ ...newAccountForm, patient_id: e.target.value })}><option value="">Select patient</option>{patients.map((patient) => <option key={patient.patient_id} value={patient.patient_id}>{patient.first_name} {patient.last_name}</option>)}</select></label>}
                  <div className="cp-form-actions"><button type="submit" className="cp-btn-teal"><UserPlus size={15} /> Create Account</button></div>
                </form>
              </section>
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">ACCOUNT DIRECTORY</span><h2>User Accounts ({clinicUsers.length})</h2></div></div>
                <div className="cp-table-wrap"><table className="cp-table"><thead><tr><th>User</th><th>Role</th><th>Created</th><th>Status</th><th>Action</th></tr></thead><tbody>{clinicUsers.map((account) => <tr key={account.user_id}><td><strong>{account.full_name || account.email}</strong><small className="cp-table-sub">{account.email} · USR-{String(account.user_id).padStart(5, '0')}</small></td><td>{account.role}</td><td>{new Date(account.created_at).toLocaleDateString()}</td><td><span className={`cp-status-pill ${account.is_active ? 'status-confirmed' : 'status-cancelled'}`}>{account.is_active ? 'Active' : 'Inactive'}</span></td><td><button type="button" className={account.is_active ? 'cp-btn-danger-sm' : 'cp-btn-outline-sm'} disabled={account.user_id === currentUser?.user_id} onClick={() => void toggleClinicUser(account)}>{account.is_active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div>
              </section>
            </div>
          )}

          {adminTab === 'Reports' && (canManageClinic || isDoctorRole) && (
            <div className="cp-stack-24">
              <section className="cp-card">
                <div className="cp-card-head"><div><span className="cp-eyebrow">LIVE CLINIC INTELLIGENCE</span><h2>Operational Summary</h2><p className="cp-muted-text">Generated {reportSummary ? new Date(reportSummary.generated_at).toLocaleString() : 'when data is available'} · Asia/Dushanbe</p></div><div className="cp-row-actions"><button type="button" className="cp-btn-outline-sm" onClick={() => void exportAppointmentsCsv()}><FileText size={14} /> Export CSV</button><button type="button" className="cp-btn-outline-sm" onClick={() => void loadStaffResources()}><RefreshCw size={14} /> Refresh Reports</button></div></div>
                {reportSummary ? (
                  <div className="cp-kpi-grid-4">
                    <div className="cp-kpi-card"><span className="cp-kpi-label">Patients</span><strong className="cp-kpi-value">{reportSummary.total_patients}</strong><small className="cp-kpi-sub">Visible clinic patient records</small></div>
                    <div className="cp-kpi-card"><span className="cp-kpi-label">Active Doctors</span><strong className="cp-kpi-value">{reportSummary.active_doctors}</strong><small className="cp-kpi-sub">Available roster</small></div>
                    <div className="cp-kpi-card"><span className="cp-kpi-label">Appointments Today</span><strong className="cp-kpi-value">{reportSummary.today_appointments}</strong><small className="cp-kpi-sub">Asia/Dushanbe local day</small></div>
                    <div className="cp-kpi-card"><span className="cp-kpi-label">Upcoming Visits</span><strong className="cp-kpi-value">{reportSummary.upcoming_appointments}</strong><small className="cp-kpi-sub">Scheduled and confirmed</small></div>
                  </div>
                ) : <p className="cp-muted-text">Loading report data...</p>}
              </section>
              {reportSummary && <div className="cp-profile-layout">
                <section className="cp-card"><div className="cp-card-head"><div><span className="cp-eyebrow">APPOINTMENT OUTCOMES</span><h2>Status Breakdown</h2></div></div>
                  {Object.entries(reportSummary.status_breakdown).map(([status, count]) => <div className="cp-report-status-row" key={status}><span>{status.replace('_', ' ')}</span><strong>{count}</strong><div className="cp-report-track"><span style={{ width: `${reportSummary.total_appointments ? (count / reportSummary.total_appointments) * 100 : 0}%` }} /></div></div>)}
                </section>
                <section className="cp-card"><div className="cp-card-head"><div><span className="cp-eyebrow">RECENT ACTIVITY</span><h2>Last Seven Days</h2></div></div>
                  {reportSummary.appointments_last_7_days.map((day) => {
                    const max = Math.max(1, ...reportSummary.appointments_last_7_days.map((item) => item.total));
                    return <div className="cp-report-day" key={day.date}><span>{new Date(day.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><div className="cp-report-track"><span style={{ width: `${(day.total / max) * 100}%` }} /></div><strong>{day.total}</strong></div>;
                  })}
                </section>
              </div>}
            </div>
          )}

          {adminTab === 'Appointments' && (
            <section className="cp-card">
              <div className="cp-card-head">
                <div>
                  <span className="cp-eyebrow">APPOINTMENT LEDGER</span>
                  <h2>All Clinic Appointments ({filteredAppointments.length})</h2>
                </div>
                <div className="cp-search-box">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Search patient, doctor, APT-#..."
                    value={apptQuery}
                    onChange={(e) => setApptQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="cp-filter-pills" style={{ marginBottom: 16 }}>
                {(
                  [
                    ['all', `All (${appointments.length})`],
                    ['upcoming', `Upcoming (${upcoming.length})`],
                    ['scheduled', `Scheduled (${scheduledCount})`],
                    ['confirmed', `Confirmed (${confirmedCount})`],
                    ['completed', `Completed (${completedCount})`],
                    ['cancelled', `Cancelled (${cancelledCount})`],
                    ['no_show', 'No-Show'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`cp-filter-pill ${statusFilter === val ? 'active' : ''}`}
                    onClick={() => setStatusFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>Ref</th>
                      <th>Patient</th>
                      <th>Doctor</th>
                      <th>Date & Time</th>
                      <th>Reason</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAppointments.map((appt) => {
                      const doc = doctorMap.get(appt.doctor_id);
                      const pat = patientMap.get(appt.patient_id);
                      return (
                        <tr key={appt.appointment_id}>
                          <td>
                            <strong>APT-{String(appt.appointment_id).padStart(5, '0')}</strong>
                          </td>
                          <td>
                            {pat ? `${pat.first_name} ${pat.last_name}` : `Patient #${appt.patient_id}`}
                          </td>
                          <td>
                            {doc ? `Dr. ${doc.first_name} ${doc.last_name}` : `Doctor #${appt.doctor_id}`}
                          </td>
                          <td>{formatClinicDateTime(appt.start_at)}</td>
                          <td>{appt.reason || '—'}</td>
                          <td>
                            <span className={`cp-status-pill status-${appt.status}`}>{appt.status}</span>
                          </td>
                          <td>
                            <div className="cp-row-actions">
                              {canManageClinic && appt.status === 'scheduled' && (
                                <button
                                  type="button"
                                  className="cp-btn-teal-sm"
                                  onClick={() => void changeStatus(appt.appointment_id, 'confirmed')}
                                >
                                  Confirm
                                </button>
                              )}
                              {(canManageClinic || isDoctorRole) && appt.status === 'confirmed' && (
                                <>
                                  <button
                                    type="button"
                                    className="cp-btn-teal-sm"
                                    onClick={() => void changeStatus(appt.appointment_id, 'completed')}
                                  >
                                    Complete
                                  </button>
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => void changeStatus(appt.appointment_id, 'no_show')}
                                  >
                                    No-Show
                                  </button>
                                </>
                              )}
                              {canManageClinic && ['scheduled', 'confirmed'].includes(appt.status) && (
                                <>
                                  <button
                                    type="button"
                                    className="cp-btn-outline-sm"
                                    onClick={() => openReschedule(appt)}
                                  >
                                    Reschedule
                                  </button>
                                  <button
                                    type="button"
                                    className="cp-btn-danger-sm"
                                    onClick={() => void changeStatus(appt.appointment_id, 'cancelled')}
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="cp-btn-outline-sm"
                                onClick={() => setVisitPassAppt(appt)}
                              >
                                Pass
                              </button>
                              <button
                                type="button"
                                className="cp-btn-outline-sm"
                                onClick={() => void openHistory(appt.appointment_id)}
                              >
                                History
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {adminTab === 'Book Visit' && (
            <div className="cp-stack-24">
              {canManageClinic && (
                <section className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <span className="cp-eyebrow">NEW PATIENT REGISTRATION</span>
                      <h2>Register Walk-In Patient</h2>
                    </div>
                  </div>
                  <form onSubmit={submitPatient} className="cp-booking-form">
                    <div className="cp-form-grid-3">
                      <label className="cp-field">
                        <span>First Name</span>
                        <input
                          type="text"
                          required
                          value={patientForm.first_name}
                          onChange={(e) => setPatientForm({ ...patientForm, first_name: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Last Name</span>
                        <input
                          type="text"
                          required
                          value={patientForm.last_name}
                          onChange={(e) => setPatientForm({ ...patientForm, last_name: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Phone Number</span>
                        <input
                          type="text"
                          required
                          value={patientForm.phone}
                          onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="cp-form-actions">
                      <button type="submit" className="cp-btn-outline" disabled={saving}>
                        <Users size={15} /> {saving ? 'Saving...' : 'Register Patient'}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="cp-card">
                <div className="cp-card-head">
                  <div>
                    <span className="cp-eyebrow">FRONT-DESK SCHEDULING</span>
                    <h2>Book Appointment for Patient</h2>
                  </div>
                </div>
                <form onSubmit={submitDashboardBooking} className="cp-booking-form">
                  <div className="cp-form-grid-3">
                    <label className="cp-field">
                      <span>Patient</span>
                      <select value={patientId} onChange={(e) => setPatientId(e.target.value)} required>
                        {patients.map((p) => (
                          <option key={p.patient_id} value={p.patient_id}>
                            #{p.patient_id} — {p.first_name} {p.last_name} ({p.phone})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Doctor</span>
                      <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
                        {doctors.map((d) => (
                          <option key={d.doctor_id} value={d.doctor_id}>
                            Dr. {d.first_name} {d.last_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="cp-field">
                      <span>Date (Asia/Dushanbe)</span>
                      <input
                        type="date"
                        min={localDate()}
                        value={bookingDate}
                        onChange={(e) => setBookingDate(e.target.value)}
                        required
                      />
                    </label>
                  </div>

                  <div className="cp-field">
                    <span>Available Slots ({slots.length})</span>
                    {slots.length === 0 ? (
                      <div className="cp-empty-slots">No open slots on {bookingDate}.</div>
                    ) : (
                      <div className="cp-slot-chips">
                        {slots.map((s) => (
                          <button
                            key={s.start_at}
                            type="button"
                            className={`cp-slot-chip ${slotStart === s.start_at ? 'selected' : ''}`}
                            onClick={() => setSlotStart(s.start_at)}
                          >
                            <Clock3 size={14} />
                            <span>
                              {formatSlotTimeOnly(s.start_at)} – {formatSlotTimeOnly(s.end_at)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <label className="cp-field">
                    <span>Visit Reason</span>
                    <input
                      type="text"
                      placeholder="Consultation reason..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>

                  <div className="cp-form-actions">
                    <button type="submit" className="cp-btn-teal" disabled={!slotStart || !canManageClinic}>
                      <CheckCircle2 size={16} /> Book Appointment
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}

          {adminTab === 'Doctors' && (
            <div className="cp-stack-24">
              {currentUser?.role === 'admin' && (
                <section className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <span className="cp-eyebrow">MEDICAL CREDENTIALING</span>
                      <h2>Add New Clinic Doctor</h2>
                    </div>
                  </div>
                  <form onSubmit={submitCreateDoctor} className="cp-booking-form">
                    <div className="cp-form-grid-3">
                      <label className="cp-field">
                        <span>First Name</span>
                        <input
                          type="text"
                          required
                          value={newDoctorForm.first_name}
                          onChange={(e) => setNewDoctorForm({ ...newDoctorForm, first_name: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Last Name</span>
                        <input
                          type="text"
                          required
                          value={newDoctorForm.last_name}
                          onChange={(e) => setNewDoctorForm({ ...newDoctorForm, last_name: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>License Number</span>
                        <input
                          type="text"
                          required
                          placeholder="e.g. LIC-CARD-09"
                          value={newDoctorForm.license_number}
                          onChange={(e) => setNewDoctorForm({ ...newDoctorForm, license_number: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="cp-form-grid-3">
                      <label className="cp-field">
                        <span>Clinic Email</span>
                        <input
                          type="email"
                          required
                          value={newDoctorForm.email}
                          onChange={(e) => setNewDoctorForm({ ...newDoctorForm, email: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Phone (optional)</span>
                        <input
                          type="text"
                          value={newDoctorForm.phone}
                          onChange={(e) => setNewDoctorForm({ ...newDoctorForm, phone: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Doctor Login Password (12+ chars)</span>
                        <input
                          type="password"
                          minLength={12}
                          placeholder="Leave blank for roster-only"
                          value={newDoctorForm.password}
                          onChange={(e) =>
                            setNewDoctorForm({
                              ...newDoctorForm,
                              password: e.target.value,
                              create_login: e.target.value.length > 0,
                            })
                          }
                        />
                      </label>
                    </div>
                    <div className="cp-form-actions">
                      <button type="submit" className="cp-btn-teal" disabled={creatingDoctor}>
                        <UserPlus size={16} />
                        <span>{creatingDoctor ? 'Adding Doctor...' : 'Add Doctor & Weekday Shifts'}</span>
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="cp-card">
                <div className="cp-card-head">
                  <div>
                    <span className="cp-eyebrow">MEDICAL TEAM ROSTER</span>
                    <h2>Clinic Doctor Roster ({doctors.filter((doctor) => doctor.is_active).length} active)</h2>
                  </div>
                </div>
                <div className="cp-doctors-grid">
                  {doctors.map((d) => {
                    const dir = directoryMap.get(d.doctor_id);
                    return (
                      <div key={d.doctor_id} className="cp-doctor-card">
                        <div className="cp-doctor-card-top">
                          <span className="cp-doc-initials">
                            {`${d.first_name[0] || 'D'}${d.last_name[0] || 'R'}`.toUpperCase()}
                          </span>
                          <div>
                            <h4>
                              Dr. {d.first_name} {d.last_name}
                            </h4>
                            <span className="cp-spec-badge">{dir?.specialty || 'Attending Specialist'}</span>
                            {!d.is_active && <span className="cp-status-pill status-cancelled">Inactive</span>}
                          </div>
                        </div>
                        <div className="cp-doc-meta">
                          <span>{d.email}</span>
                          {d.phone && (
                            <>
                              <span>·</span>
                              <span>{d.phone}</span>
                            </>
                          )}
                        </div>
                        {d.license_number && (
                          <div className="cp-doc-meta">
                            <span>License: {d.license_number}</span>
                          </div>
                        )}
                        <div className="cp-row-actions" style={{ marginTop: 'auto' }}>
                          {canManageClinic && d.is_active && (
                            <button
                              type="button"
                              className="cp-btn-teal-sm"
                              onClick={() => jumpToDoctorBook(d.doctor_id, dir?.specialty)}
                            >
                              <CalendarDays size={14} /> Book Slot
                            </button>
                          )}
                          <button
                            type="button"
                            className="cp-btn-outline-sm"
                            onClick={() => void openDoctorSchedule(d)}
                          >
                            <Clock3 size={14} /> Shift Hours
                          </button>
                          {currentUser?.role === 'admin' && (
                            <>
                              <button type="button" className="cp-btn-outline-sm" onClick={() => { setEditingDoctor(d); setEditDoctorForm({ first_name: d.first_name, last_name: d.last_name, email: d.email || '', phone: d.phone || '', license_number: d.license_number || '' }); }}>
                                <Edit3 size={13} /> Edit
                              </button>
                              <button type="button" className={d.is_active ? 'cp-btn-danger-sm' : 'cp-btn-outline-sm'} onClick={() => void toggleDoctorActive(d)}>
                                {d.is_active ? 'Deactivate' : 'Reactivate'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {adminTab === 'Profile' && (
            <section className="cp-profile-layout">
              <div className="cp-stack-24">
                <div className="cp-card">
                  <div className="cp-profile-hero-row" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <span className="cp-avatar-xl">{profileImageUrl ? <img src={profileImageUrl} alt="Your profile" /> : userInitials}</span>
                      <div>
                        <span className="cp-spec-badge">{roleBadgeLabel}</span>
                        <h2>{displayFullName}</h2>
                        <p className="cp-muted-text">{currentUser?.email}</p>
                      </div>
                    </div>
                    <div className="cp-profile-photo-actions">
                      <label className="cp-btn-outline-sm cp-photo-upload" htmlFor="cp-profile-photo-input">
                        <User size={14} /> {profileImageBusy ? 'Uploading…' : profileImageUrl ? 'Change Photo' : 'Upload Photo'}
                      </label>
                      <input id="cp-profile-photo-input" className="cp-visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProfilePhotoChange} disabled={profileImageBusy} />
                      {profileImageUrl && <button type="button" className="cp-btn-danger-outline" onClick={removeProfilePhoto} disabled={profileImageBusy}>Remove</button>}
                    </div>
                    {currentUser?.doctor_id && (
                      <button
                        type="button"
                        className="cp-btn-outline-sm"
                        onClick={() => setProfileEditing((v) => !v)}
                      >
                        <Edit3 size={14} /> {profileEditing ? 'Cancel Edit' : 'Edit Details'}
                      </button>
                    )}
                  </div>

                  {profileEditing && currentUser?.doctor_id ? (
                    <form onSubmit={saveProfileChanges} className="cp-booking-form">
                      <div className="cp-form-grid-3">
                        <label className="cp-field">
                          <span>First Name</span>
                          <input
                            type="text"
                            required
                            value={profileForm.first_name}
                            onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                          />
                        </label>
                        <label className="cp-field">
                          <span>Last Name</span>
                          <input
                            type="text"
                            required
                            value={profileForm.last_name}
                            onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                          />
                        </label>
                        <label className="cp-field">
                          <span>Phone</span>
                          <input
                            type="text"
                            required
                            value={profileForm.phone}
                            onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="cp-form-actions">
                        <button type="submit" className="cp-btn-teal" disabled={profileSaving}>
                          <Check size={16} /> {profileSaving ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="cp-profile-fields-grid">
                        <div className="cp-info-tile">
                          <label>
                            <User size={14} /> Full Name
                          </label>
                          <strong>{displayFullName}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <ShieldCheck size={14} /> System Role
                          </label>
                          <strong>{roleBadgeLabel}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <Mail size={14} /> Work Email
                          </label>
                          <strong>{currentUser?.email}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <Phone size={14} /> Direct Phone
                          </label>
                          <strong>{currentUser?.phone || 'Clinic Extension'}</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <Clock3 size={14} /> Workspace Timezone
                          </label>
                          <strong>Asia/Dushanbe (UTC+5)</strong>
                        </div>
                        <div className="cp-info-tile">
                          <label>
                            <CheckCircle2 size={14} /> Account Status
                          </label>
                          <strong>{currentUser?.is_active !== false ? 'Active & Verified' : 'Inactive'}</strong>
                        </div>
                      </div>

                      <div className="cp-form-actions">
                        <button
                          type="button"
                          className="cp-btn-teal"
                          onClick={() => setAdminTab('Overview')}
                        >
                          <LayoutDashboard size={16} /> Back to Operations Overview
                        </button>
                        <button type="button" className="cp-btn-danger-outline" onClick={logout}>
                          <LogOut size={16} /> Sign Out
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <span className="cp-eyebrow">ACCOUNT SECURITY</span>
                      <h2>Change Staff Password</h2>
                    </div>
                    <Lock size={18} />
                  </div>
                  <form onSubmit={submitPasswordChange} className="cp-booking-form">
                    <div className="cp-form-grid-3">
                      <label className="cp-field">
                        <span>Current Password</span>
                        <input
                          type="password"
                          required
                          value={passwordForm.current_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>New Password (12+ chars)</span>
                        <input
                          type="password"
                          required
                          minLength={12}
                          value={passwordForm.new_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                        />
                      </label>
                      <label className="cp-field">
                        <span>Confirm New Password</span>
                        <input
                          type="password"
                          required
                          minLength={12}
                          value={passwordForm.confirm_password}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="cp-form-actions">
                      <button type="submit" className="cp-btn-outline" disabled={passwordBusy}>
                        <KeyRound size={15} /> {passwordBusy ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              <div className="cp-card">
                <h3>Role Permissions</h3>
                <div className="cp-summary-stack">
                  <div className="cp-summary-row">
                    <span>View Clinic Schedule</span>
                    <strong>Enabled</strong>
                  </div>
                  <div className="cp-summary-row">
                    <span>Confirm / Cancel Visits</span>
                    <strong>{canManageClinic ? 'Enabled' : 'View Only'}</strong>
                  </div>
                  <div className="cp-summary-row">
                    <span>Complete Clinical Visits</span>
                    <strong>{canManageClinic || isDoctorRole ? 'Enabled' : 'Restricted'}</strong>
                  </div>
                  <div className="cp-summary-row">
                    <span>Manage Doctors & Shifts</span>
                    <strong>{currentUser?.role === 'admin' ? 'Enabled' : 'View Only'}</strong>
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {HistoryAuditModal}
      {RescheduleAppointmentModal}
      {VisitPassModal}
      {DoctorScheduleModal}
      {DoctorEditModal}
    </div>
  );
}
