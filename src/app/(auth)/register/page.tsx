"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Eye, EyeOff, ArrowRight, ArrowLeft,
  ShieldCheck, CheckCircle2, User, Mail, Phone, Lock,
  Sparkles, Building2, BadgeCheck, Zap, Briefcase, ChevronDown,
  MapPin, Image as ImageIcon
} from 'lucide-react';

import { ThemeToggle } from '@/components/theme-toggle';
import { useLanguage } from '@/components/language-provider';
import { LanguageToggle } from '@/components/language-toggle';
import { decodeJwt, getCachedUserRole } from '@/lib/auth';

type FormData = {
  name: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  designation: string;
  avatar: string;
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
  schoolAvatar: string;
};

const isValidHttpUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3>(1); // 1 = personal info, 2 = security, 3 = school setup
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    password: '',
    phone: '',
    address: '',
    designation: 'Principal',
    avatar: '',
    schoolName: '',
    schoolAddress: '',
    schoolPhone: '',
    schoolEmail: '',
    schoolAvatar: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const [focused, setFocused] = useState<Record<string, boolean>>({});

  useEffect(() => { 
    setMounted(true); 
    const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
    if (token) {
      const role = getCachedUserRole();
      router.replace(role === 'superadmin' ? '/superadmin/dashboard' : '/dashboard');
    }
  }, [router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.id]: e.target.value });
  };

  const setFocusState = (field: string, val: boolean) =>
    setFocused(prev => ({ ...prev, [field]: val }));

  const isActiveField = (field: keyof FormData) =>
    focused[field] || !!formData[field];

  const handleStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    const name = formData.name.trim();
    const email = formData.email.trim();
    const phone = formData.phone.trim();
    const address = formData.address.trim();
    const avatar = formData.avatar.trim();

    if (!name || !email || !phone || !address) {
      setError('Please fill in all required fields.');
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (avatar && !isValidHttpUrl(avatar)) {
      setError('Please enter a valid http:// or https:// avatar URL.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.password) {
      setError('Please enter a password.');
      return;
    }
    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setError('');
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const schoolName = formData.schoolName.trim();
    const schoolAddress = formData.schoolAddress.trim();
    const schoolPhone = formData.schoolPhone.trim();
    const schoolEmail = formData.schoolEmail.trim();
    const schoolAvatar = formData.schoolAvatar.trim();

    if (!schoolName || !schoolAddress || !schoolPhone || !schoolEmail) {
      setError('Please fill in all required school details.');
      return;
    }
    if (!EMAIL_REGEX.test(schoolEmail)) {
      setError('Please enter a valid school email address.');
      return;
    }
    if (schoolAvatar && !isValidHttpUrl(schoolAvatar)) {
      setError('Please enter a valid http:// or https:// school logo URL.');
      return;
    }

    setLoading(true);
    setError('');

    const name = formData.name.trim();
    const email = formData.email.trim();
    const phone = formData.phone.trim();
    const address = formData.address.trim();
    const designation = formData.designation.trim();
    const avatar = formData.avatar.trim();

    const payload = {
      name,
      email,
      password: formData.password,
      phone,
      address,
      designation,
      avatar:
        avatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'Admin')}`,
      schoolName,
      schoolAddress,
      schoolPhone,
      schoolEmail,
      schoolAvatar:
        schoolAvatar ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(schoolName || 'School')}`,
    };

    try {
      const response = await fetch('https://smart-school-backend-production.up.railway.app/auth/register', {
        method: 'POST',
        headers: { 'accept': '*/*', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const message = Array.isArray(errData?.message)
          ? errData.message.join(', ')
          : errData?.message;
        throw new Error(message || 'Registration failed. Please check your details.');
      }

      let token = '';
      let rToken = '';
      let role = '';
      try {
        const data = await response.json();
        token = data.accessToken || data.token || data.data?.accessToken || data.data?.token || '';
        rToken = data.refreshToken || data.data?.refreshToken || '';
        role = (data.user?.role || data.data?.user?.role || data.role || data.data?.role || '').toLowerCase();
      } catch { /* ignore */ }

      if (!token) {
        const loginRes = await fetch('https://smart-school-backend-production.up.railway.app/auth/login', {
          method: 'POST',
          headers: { 'accept': '*/*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: payload.email, password: payload.password }),
        });
        if (loginRes.ok) {
          const loginData = await loginRes.json();
          token = loginData.accessToken || loginData.token || loginData.data?.accessToken || loginData.data?.token || '';
          rToken = loginData.refreshToken || loginData.data?.refreshToken || '';
          role = role || (loginData.user?.role || loginData.data?.user?.role || loginData.role || loginData.data?.role || '').toLowerCase();
        }
      }

      if (token) {
        localStorage.setItem('accessToken', token);
        localStorage.setItem('token', token);
        if (rToken) {
          localStorage.setItem('refreshToken', rToken);
        }
        const resolvedRole = (role || decodeJwt(token)?.role || 'admin').toLowerCase();
        localStorage.setItem('userRole', resolvedRole);
        router.push(resolvedRole === 'superadmin' ? '/superadmin/dashboard' : '/dashboard');
      } else {
        router.push('/login');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const perks = [
    { icon: <Zap size={14} />, text: t('auth.reg.perk1') },
    { icon: <ShieldCheck size={14} />, text: t('auth.reg.perk2') },
    { icon: <BadgeCheck size={14} />, text: t('auth.reg.perk3') },
    { icon: <Building2 size={14} />, text: t('auth.reg.perk4') },
  ];

  return (
    <div className="reg-root">

      {/* ── Animated background ── */}
      <div className="reg-bg-mesh" aria-hidden="true">
        <div className="reg-orb reg-orb-1" />
        <div className="reg-orb reg-orb-2" />
        <div className="reg-orb reg-orb-3" />
        <div className="reg-grid" />
      </div>

      {/* ── Navbar ── */}
      <nav className="reg-nav">
        <Link href="/" className="reg-brand">
          <div className="reg-brand-icon">
            <img src="/logo.png" alt="SchoolCare Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <span>SchoolCare</span>
        </Link>

        <ul className="reg-nav-links">
          <li><Link href="/">Home</Link></li>
          <li><Link href="/#features">Features</Link></li>
          <li><Link href="/#pricing">Pricing</Link></li>
          <li><Link href="/#about">About</Link></li>
        </ul>

        <div className="reg-nav-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <LanguageToggle />
          <ThemeToggle />
          <span className="reg-nav-hint">{t('auth.reg.already')}</span>
          <Link href="/login" className="reg-nav-login">
            {t('auth.reg.signin')} <ArrowRight size={13} />
          </Link>
        </div>
      </nav>

      {/* ── Main body ── */}
      <div className="reg-body">

        {/* ── LEFT: value prop ── */}
        <div className="reg-left">
          <div className="reg-left-inner">
            <div className="reg-trust-badge">
              <Sparkles size={12} />
              <span>{t('auth.reg.badge')}</span>
            </div>

            <h1 className="reg-headline">
              {t('auth.reg.title').split('smarter today')[0]}
              {t('auth.reg.title').includes('smarter today') && <span className="reg-highlight">smarter today</span>}
              {!t('auth.reg.title').includes('smarter today') && <span className="reg-highlight">{t('auth.reg.title')}</span>}
            </h1>

            <p className="reg-sub">
              {t('auth.reg.sub')}
            </p>

            {/* Perks */}
            <div className="reg-perks">
              {perks.map((p, i) => (
                <div key={i} className="reg-perk">
                  <div className="reg-perk-icon">{p.icon}</div>
                  <span>{p.text}</span>
                </div>
              ))}
            </div>

            {/* Social proof */}
            <div className="reg-social-proof">
              <div className="reg-avatars">
                {['RK', 'PS', 'AS', 'MJ', 'LT'].map((init, i) => (
                  <div
                    key={i}
                    className="reg-mini-avatar"
                    style={{ marginLeft: i === 0 ? 0 : '-10px', zIndex: 10 - i }}
                  >
                    {init}
                  </div>
                ))}
              </div>
              <div className="reg-social-text">
                <div className="reg-social-stars">{'★★★★★'}</div>
                <div className="reg-social-label">{t('auth.reg.loved')}</div>
              </div>
            </div>

            {/* Feature highlight card */}
            <div className="reg-feature-card">
              <div className="reg-feature-card-header">
                <div className="reg-feature-dot green" />
                <div className="reg-feature-dot yellow" />
                <div className="reg-feature-dot red" />
                <span className="reg-feature-card-title">Production ERP Modules Included</span>
              </div>
              <div className="reg-feature-rows">
                {[
                  { label: 'Student Directory & Biometric Attendance', status: 'Active Sync', color: '#10b981' },
                  { label: 'Academic Transcripts & GPA Grading', status: 'Automated', color: '#6366f1' },
                  { label: 'Tuition Invoicing & Parent SMS Alerts', status: 'Instant SMS', color: '#f59e0b' },
                  { label: 'Staff Records, Payroll & Leave Tracking', status: 'Multi-Role', color: '#ec4899' },
                ].map((row, i) => (
                  <div key={i} className="reg-feature-row">
                    <span className="reg-feature-row-label">{row.label}</span>
                    <span
                      className="reg-feature-row-value"
                      style={{ color: row.color, fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <CheckCircle2 size={12} /> {row.status}
                    </span>
                  </div>
                ))}
              </div>
              <div className="reg-feature-card-footer">
                <Building2 size={13} style={{ color: '#7c3aed' }} />
                <span>Verified across Manor Lakes College, Talimul Quran Cadet & Whitney High</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── RIGHT: form card ── */}
        <div className="reg-right">
          <div className={`reg-card ${mounted ? 'mounted' : ''}`}>

            {/* Card brand row */}
            <div className="reg-card-header">
              <div className="reg-card-brand">
                <div className="reg-card-brand-icon">
                  <img src="/logo.png" alt="SchoolCare Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <span>SchoolCare</span>
              </div>
              <div className="reg-free-badge">
                <CheckCircle2 size={11} /> {t('auth.reg.free')}
              </div>
            </div>

            <div className="reg-portal-scope">
              <span className="reg-scope-dot" />
              <span>Institution Administrator Onboarding</span>
            </div>

            <h2 className="reg-card-title">
              {step === 1 ? t('auth.reg.step1.title') : step === 2 ? t('auth.reg.step2.title') : t('auth.reg.step3.title')}
            </h2>
            <p className="reg-card-subtitle">
              {step === 1 ? t('auth.reg.step1.sub') : step === 2 ? t('auth.reg.step2.sub') : t('auth.reg.step3.sub')}
            </p>

            {/* Sleek Segmented Stepper */}
            <div className="reg-stepper" aria-label="Registration Progress">
              <div className={`reg-step-item ${step === 1 ? 'active' : 'done'}`}>
                <div className="reg-step-bar-line" />
                <span className="reg-step-text">1. Account Details</span>
              </div>
              <div className={`reg-step-item ${step === 2 ? 'active' : step > 2 ? 'done' : 'upcoming'}`}>
                <div className="reg-step-bar-line" />
                <span className="reg-step-text">2. Account Security</span>
              </div>
              <div className={`reg-step-item ${step === 3 ? 'active' : 'upcoming'}`}>
                <div className="reg-step-bar-line" />
                <span className="reg-step-text">3. School Setup</span>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="reg-error" role="alert">
                <span className="reg-error-dot" />
                {error}
              </div>
            )}

            {/* ── STEP 1: Personal info ── */}
            {step === 1 && (
              <form onSubmit={handleStep1} className="reg-form" noValidate>

                {/* Full name */}
                <div className={`reg-field ${isActiveField('name') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><User size={15} /></div>
                  <input
                    id="name"
                    type="text"
                    className="reg-input"
                    value={formData.name}
                    onChange={handleChange}
                    onFocus={() => setFocusState('name', true)}
                    onBlur={() => setFocusState('name', false)}
                    required
                    autoComplete="name"
                    placeholder=" "
                  />
                  <label htmlFor="name" className="reg-float-label">{t('auth.reg.name')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* Email */}
                <div className={`reg-field ${isActiveField('email') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Mail size={15} /></div>
                  <input
                    id="email"
                    type="email"
                    className="reg-input"
                    value={formData.email}
                    onChange={handleChange}
                    onFocus={() => setFocusState('email', true)}
                    onBlur={() => setFocusState('email', false)}
                    required
                    autoComplete="email"
                    placeholder=" "
                  />
                  <label htmlFor="email" className="reg-float-label">{t('auth.reg.email')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* Phone */}
                <div className={`reg-field ${isActiveField('phone') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Phone size={15} /></div>
                  <input
                    id="phone"
                    type="tel"
                    className="reg-input"
                    value={formData.phone}
                    onChange={handleChange}
                    onFocus={() => setFocusState('phone', true)}
                    onBlur={() => setFocusState('phone', false)}
                    required
                    autoComplete="tel"
                    placeholder=" "
                  />
                  <label htmlFor="phone" className="reg-float-label">{t('auth.reg.phone')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* Address */}
                <div className={`reg-field ${isActiveField('address') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><MapPin size={15} /></div>
                  <input
                    id="address"
                    type="text"
                    className="reg-input"
                    value={formData.address}
                    onChange={handleChange}
                    onFocus={() => setFocusState('address', true)}
                    onBlur={() => setFocusState('address', false)}
                    required
                    autoComplete="street-address"
                    placeholder=" "
                  />
                  <label htmlFor="address" className="reg-float-label">{t('auth.reg.address')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* Avatar URL (optional) */}
                <div className={`reg-field ${isActiveField('avatar') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><ImageIcon size={15} /></div>
                  <input
                    id="avatar"
                    type="url"
                    className="reg-input"
                    value={formData.avatar}
                    onChange={handleChange}
                    onFocus={() => setFocusState('avatar', true)}
                    onBlur={() => setFocusState('avatar', false)}
                    autoComplete="url"
                    placeholder=" "
                  />
                  <label htmlFor="avatar" className="reg-float-label">{t('auth.reg.avatar')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* Designation / Role Selector */}
                <div className={`reg-field reg-select-wrap ${isActiveField('designation') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Briefcase size={15} /></div>
                  <select
                    id="designation"
                    className="reg-select"
                    value={formData.designation}
                    onChange={handleChange}
                    onFocus={() => setFocusState('designation', true)}
                    onBlur={() => setFocusState('designation', false)}
                    required
                  >
                    <option value="Principal">Principal / Head of School</option>
                    <option value="Vice Principal">Vice Principal / Academic Head</option>
                    <option value="Director">Director / Trustee / Chairman</option>
                    <option value="Administrator">Campus Administrator / IT Lead</option>
                    <option value="Teacher / Faculty">Senior Faculty Member</option>
                  </select>
                  <label
                    htmlFor="designation"
                    className="reg-float-label"
                    style={{ top: '0.55rem', fontSize: '0.68rem', fontWeight: 600 }}
                  >
                    Administrative Role
                  </label>
                  <div className="reg-select-arrow">
                    <ChevronDown size={14} />
                  </div>
                  <div className="reg-field-line" />
                </div>

                {/* Helper Note */}
                <div className="reg-helper-note">
                  <ShieldCheck size={14} />
                  <span>You will be granted Primary Master Authority to manage institution settings and staff.</span>
                </div>

                <button id="reg-next-btn" type="submit" className="reg-submit">
                  <span>{t('auth.reg.continue')}</span>
                  <ArrowRight size={16} />
                </button>
              </form>
            )}

            {/* ── STEP 2: Password ── */}
            {step === 2 && (
              <form onSubmit={handleStep2} className="reg-form" noValidate>

                {/* Admin recap summary */}
                <div className="reg-user-summary">
                  <User size={13} />
                  <span>{formData.name || 'Lead Admin'}</span>
                  <span className="reg-user-summary-dot" />
                  <span>{formData.designation}</span>
                  <span className="reg-user-summary-dot" />
                  <span style={{ opacity: 0.85 }}>{formData.email}</span>
                </div>

                {/* Password field */}
                <div className={`reg-field ${isActiveField('password') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Lock size={15} /></div>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="reg-input"
                    value={formData.password}
                    onChange={handleChange}
                    onFocus={() => setFocusState('password', true)}
                    onBlur={() => setFocusState('password', false)}
                    required
                    autoComplete="new-password"
                    placeholder=" "
                    style={{ paddingRight: '44px' }}
                  />
                  <label htmlFor="password" className="reg-float-label">{t('auth.login.password')}</label>
                  <div className="reg-field-line" />
                  <button
                    type="button"
                    className="reg-pw-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {/* Password strength hints */}
                <div className="reg-pw-hints">
                  {[
                    { label: t('auth.reg.pwHint1'), ok: formData.password.length >= 8 },
                    { label: t('auth.reg.pwHint2'), ok: /\d/.test(formData.password) },
                    { label: t('auth.reg.pwHint3'), ok: /[a-zA-Z]/.test(formData.password) },
                  ].map((h, i) => (
                    <div key={i} className={`reg-pw-hint ${h.ok ? 'ok' : ''}`}>
                      <CheckCircle2 size={11} />
                      <span>{h.label}</span>
                    </div>
                  ))}
                </div>

                <button id="reg-step2-next-btn" type="submit" className="reg-submit">
                  <span>{t('auth.reg.continue')}</span>
                  <ArrowRight size={16} />
                </button>

                <button
                  type="button"
                  className="reg-back-btn"
                  onClick={() => { setStep(1); setError(''); }}
                >
                  <ArrowLeft size={14} /> {t('auth.reg.back')}
                </button>
              </form>
            )}

            {/* ── STEP 3: School setup ── */}
            {step === 3 && (
              <form onSubmit={handleSubmit} className="reg-form" noValidate>

                {/* Admin recap summary */}
                <div className="reg-user-summary">
                  <User size={13} />
                  <span>{formData.name || 'Lead Admin'}</span>
                  <span className="reg-user-summary-dot" />
                  <span>{formData.designation}</span>
                  <span className="reg-user-summary-dot" />
                  <span style={{ opacity: 0.85 }}>{formData.email}</span>
                </div>

                {/* School Name */}
                <div className={`reg-field ${isActiveField('schoolName') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Building2 size={15} /></div>
                  <input
                    id="schoolName"
                    type="text"
                    className="reg-input"
                    value={formData.schoolName}
                    onChange={handleChange}
                    onFocus={() => setFocusState('schoolName', true)}
                    onBlur={() => setFocusState('schoolName', false)}
                    required
                    autoComplete="organization"
                    placeholder=" "
                  />
                  <label htmlFor="schoolName" className="reg-float-label">{t('auth.reg.schoolName')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* School Address */}
                <div className={`reg-field ${isActiveField('schoolAddress') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><MapPin size={15} /></div>
                  <input
                    id="schoolAddress"
                    type="text"
                    className="reg-input"
                    value={formData.schoolAddress}
                    onChange={handleChange}
                    onFocus={() => setFocusState('schoolAddress', true)}
                    onBlur={() => setFocusState('schoolAddress', false)}
                    required
                    autoComplete="street-address"
                    placeholder=" "
                  />
                  <label htmlFor="schoolAddress" className="reg-float-label">{t('auth.reg.schoolAddress')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* School Phone */}
                <div className={`reg-field ${isActiveField('schoolPhone') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Phone size={15} /></div>
                  <input
                    id="schoolPhone"
                    type="tel"
                    className="reg-input"
                    value={formData.schoolPhone}
                    onChange={handleChange}
                    onFocus={() => setFocusState('schoolPhone', true)}
                    onBlur={() => setFocusState('schoolPhone', false)}
                    required
                    autoComplete="tel"
                    placeholder=" "
                  />
                  <label htmlFor="schoolPhone" className="reg-float-label">{t('auth.reg.schoolPhone')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* School Email */}
                <div className={`reg-field ${isActiveField('schoolEmail') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><Mail size={15} /></div>
                  <input
                    id="schoolEmail"
                    type="email"
                    className="reg-input"
                    value={formData.schoolEmail}
                    onChange={handleChange}
                    onFocus={() => setFocusState('schoolEmail', true)}
                    onBlur={() => setFocusState('schoolEmail', false)}
                    required
                    autoComplete="email"
                    placeholder=" "
                  />
                  <label htmlFor="schoolEmail" className="reg-float-label">{t('auth.reg.schoolEmail')}</label>
                  <div className="reg-field-line" />
                </div>

                {/* School Logo URL (optional) */}
                <div className={`reg-field ${isActiveField('schoolAvatar') ? 'active' : ''}`}>
                  <div className="reg-field-icon"><ImageIcon size={15} /></div>
                  <input
                    id="schoolAvatar"
                    type="url"
                    className="reg-input"
                    value={formData.schoolAvatar}
                    onChange={handleChange}
                    onFocus={() => setFocusState('schoolAvatar', true)}
                    onBlur={() => setFocusState('schoolAvatar', false)}
                    autoComplete="url"
                    placeholder=" "
                  />
                  <label htmlFor="schoolAvatar" className="reg-float-label">{t('auth.reg.schoolAvatar')}</label>
                  <div className="reg-field-line" />
                </div>

                <button
                  id="reg-submit-btn"
                  type="submit"
                  className={`reg-submit ${loading ? 'loading' : ''}`}
                  disabled={loading}
                >
                  {loading ? (
                    <><span className="reg-spinner" /><span>{t('auth.reg.loading')}</span></>
                  ) : (
                    <><span>{t('auth.reg.submit')}</span><ArrowRight size={16} /></>
                  )}
                </button>

                <button
                  type="button"
                  className="reg-back-btn"
                  onClick={() => { setStep(2); setError(''); }}
                >
                  <ArrowLeft size={14} /> {t('auth.reg.backSecurity')}
                </button>
              </form>
            )}

            {/* Trust Footer */}
            <div className="reg-card-footer">
              <div className="reg-footer-item">
                <ShieldCheck size={12} />
                <span>256-bit SSL</span>
              </div>
              <div className="reg-footer-sep" />
              <div className="reg-footer-item">
                <Zap size={12} />
                <span>Instant Activation</span>
              </div>
              <div className="reg-footer-sep" />
              <div className="reg-footer-item">
                <CheckCircle2 size={12} />
                <span>No Credit Card</span>
              </div>
            </div>

            {/* Terms and Privacy Footer */}
            <p className="reg-terms">
              {t('auth.reg.terms1')}{' '}
              <Link href="/terms">{t('footer.terms')}</Link> {t('auth.reg.terms2')}{' '}
              <Link href="/privacy">{t('footer.privacy')}</Link>.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
