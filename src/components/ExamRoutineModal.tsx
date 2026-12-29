"use client";

import React, { useState, useEffect } from 'react';
import { X, Calendar, FileText, Users, Loader2, Download } from 'lucide-react';
import { useLanguage } from '@/components/language-provider';
import { getPdfTools } from '@/lib/pdf';

const API_BASE_URL = 'https://smart-school-backend-production.up.railway.app';
const getApiToken = () => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('accessToken') || localStorage.getItem('token') || '';
  }
  return '';
};

// ── Palette ──────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const C = {
  navy:         [15,  23,  42]  as RGB, // slate-900
  primary:      [30,  64, 175]  as RGB, // blue-800
  primaryLight: [219,234, 254]  as RGB, // blue-100
  primaryBg:    [239,246, 255]  as RGB, // blue-50
  accent:       [245,158,  11]  as RGB, // amber-400
  green:        [21, 128,  61]  as RGB, // green-700
  greenLight:   [220,252, 231]  as RGB,
  greenBorder:  [134,239, 172]  as RGB,
  red:          [185,  28,  28] as RGB,
  redLight:     [254, 226, 226] as RGB,
  redBorder:    [252, 165, 165] as RGB,
  orange:       [194,  65,  12] as RGB, // orange-700
  amber:        [161,  98,   7] as RGB, // amber-700
  white:        [255, 255, 255] as RGB,
  gray50:       [249, 250, 251] as RGB,
  gray100:      [243, 244, 246] as RGB,
  gray200:      [229, 231, 235] as RGB,
  gray400:      [156, 163, 175] as RGB,
  gray500:      [107, 114, 128] as RGB,
  gray600:      [ 75,  85,  99] as RGB,
  gray700:      [ 55,  65,  81] as RGB,
  gray900:      [ 17,  24,  39] as RGB,
  blue500:      [ 59, 130, 246] as RGB,
};

const GRADE_COLOR: Record<string, RGB> = {
  'A+': C.green,
  'A':  [22, 163,  74],
  'B+': C.primary,
  'B':  C.blue500,
  'C+': C.amber,
  'C':  [217, 119,   6],
  'D':  C.orange,
  'F':  C.red,
};

// ── Interfaces ────────────────────────────────────────────────────────────────
interface Exam {
  id: string;
  exam_name: string;
  description: string;
  start_date: string;
  end_date: string;
  isPublished: boolean;
  assignments: {
    id: string;
    class:    { name: string; uuid: string };
    subject:  { name: string; uuid: string };
    examiner: { name: string; uuid: string };
    date:     string;
    syllabus: string;
  }[];
}
interface SectionEntity { id: string; name: string; classId: string }
interface StudentEntity {
  id: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  rollNumber?: string;
  roll_number?: string;
}
interface ExamRoutineModalProps { exam: Exam; onClose: () => void }

// ── Pure helpers ──────────────────────────────────────────────────────────────
const getGrade = (pct: number): string => {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C+';
  if (pct >= 40) return 'C';
  if (pct >= 33) return 'D';
  return 'F';
};

const studentLabel = (s: StudentEntity) =>
  s.name || `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || 'Unknown';

const rollLabel = (s: StudentEntity) =>
  s.rollNumber || s.roll_number || '—';

// ── HTML / Unicode PDF helpers (uses browser shaping so Bangla/English/any script renders cleanly) ──
const rgbCss = (c: RGB) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const normText = (value: string | number | null | undefined) =>
  String(value ?? '').normalize('NFC');

const escText = (value: string | number | null | undefined) =>
  escapeHtml(normText(value));

const resolveCssUrls = (cssText: string, baseUrl: string) =>
  cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote: string, rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed || /^(data:|blob:|https?:|\/\/)/i.test(trimmed)) return match;
    try {
      return `url(${quote}${new URL(trimmed, baseUrl).href}${quote})`;
    } catch {
      return match;
    }
  });

const quoteFontFamily = (name: string) => {
  const clean = name.trim().replace(/^['"]+|['"]+$/g, '');
  if (!clean) return '';
  if (/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|-apple-system|ui-sans-serif|ui-serif|ui-monospace)$/i.test(clean)) {
    return clean;
  }
  return `"${clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
};

const normalizeFontList = (raw: string) =>
  raw
    .split(',')
    .map(quoteFontFamily)
    .filter(Boolean);

const preloadFontsInDoc = async (targetDoc: Document, families: string[], sampleText: string) => {
  if (!('fonts' in targetDoc)) return;
  const preloadText = `${sampleText} ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহড়ঢ়য়বাংলাইংরেজিগণিতবিজ্ঞান০১২৩৪৫৬৭৮৯`;
  const loads: Promise<unknown>[] = [];
  for (const fam of families) {
    const quoted = quoteFontFamily(fam);
    if (!quoted) continue;
    for (const weight of ['400', '500', '600', '700']) {
      loads.push(targetDoc.fonts.load(`${weight} 14px ${quoted}`, preloadText));
    }
  }
  await Promise.allSettled(loads);
  await targetDoc.fonts.ready;
};

const collectFontResources = (sampleText: string) => {
  const fontFaceRules: string[] = [];
  const externalFontLinks: string[] = [];

  const extractRules = (rules: CSSRuleList | undefined, baseUrl: string) => {
    if (!rules) return;
    Array.from(rules).forEach((rule) => {
      if (rule.type === CSSRule.FONT_FACE_RULE) {
        fontFaceRules.push(resolveCssUrls(rule.cssText, baseUrl));
      } else if ('cssRules' in rule) {
        extractRules((rule as CSSGroupingRule).cssRules, baseUrl);
      }
    });
  };

  Array.from(document.styleSheets).forEach((sheet) => {
    const baseUrl = sheet.href || window.location.href;
    try {
      extractRules(sheet.cssRules, baseUrl);
    } catch {
      if (sheet.href && /fonts\.googleapis\.com/i.test(sheet.href)) {
        externalFontLinks.push(sheet.href);
      }
    }
  });

  const bodyStyle = getComputedStyle(document.body);
  const outfitFamilies = normalizeFontList(bodyStyle.getPropertyValue('--font-outfit'));
  const hindFamilies = normalizeFontList(bodyStyle.getPropertyValue('--font-hind-siliguri'));
  const hasBengali = /[\u0980-\u09FF]/.test(sampleText);

  // Hind Siliguri covers both Bengali and Latin subsets, so prefer it when Bengali text is present
  // so html2canvas FontMetrics baseline/height match mixed Bangla + English lines seamlessly.
  const orderedAppFamilies = hasBengali
    ? [...hindFamilies, '"Hind Siliguri"', ...outfitFamilies, '"Outfit"']
    : [...outfitFamilies, '"Outfit"', ...hindFamilies, '"Hind Siliguri"'];

  const fallbackFamilies = [
    '"Noto Sans Bengali"',
    '"Noto Sans Devanagari"',
    '"Noto Sans Arabic"',
    '"Noto Sans"',
    '"Nirmala UI"',
    '"SolaimanLipi"',
    '"Kalpurush"',
    '"Vrinda"',
    'system-ui',
    '-apple-system',
    'sans-serif',
  ];

  const fontFamily = Array.from(new Set([...orderedAppFamilies, ...fallbackFamilies])).join(', ');
  const primaryFamilies = Array.from(
    new Set([outfitFamilies[0], hindFamilies[0], '"Hind Siliguri"', '"Outfit"'].filter((f): f is string => Boolean(f)))
  );

  return { fontFaceRules, externalFontLinks, primaryFamilies, fontFamily };
};

async function withPdfSandbox(
  pageW: number,
  pageH: number,
  sampleText: string,
  fn: (doc: Document, fontFamily: string) => Promise<void>
) {
  const { fontFaceRules, externalFontLinks, primaryFamilies, fontFamily } = collectFontResources(sampleText);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${pageW}px`;
  iframe.style.height = `${pageH}px`;
  iframe.style.border = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error('Unable to initialize PDF render frame');

    const lang = escapeHtml(document.documentElement.lang || 'en');
    const linksHtml = externalFontLinks
      .map(href => `<link rel="stylesheet" href="${escapeHtml(href)}">`)
      .join('\n');

    doc.open();
    doc.write(`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
${linksHtml}
<style>
${fontFaceRules.join('\n')}
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  letter-spacing: 0px !important;
  font-kerning: normal;
  font-variant-ligatures: normal;
}
html, body {
  width: ${pageW}px;
  background: #ffffff;
  color: ${rgbCss(C.navy)};
  font-family: ${fontFamily};
  -webkit-font-smoothing: antialiased;
  line-height: 1.4;
}
table {
  border-collapse: separate;
  border-spacing: 0;
  width: 100%;
  table-layout: fixed;
}
th, td {
  font-family: ${fontFamily};
  word-break: normal;
  overflow-wrap: normal;
}
</style>
</head>
<body></body>
</html>`);
    doc.close();

    // Wait for any external Google Fonts stylesheets inside the iframe
    const linkEls = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'));
    await Promise.allSettled(
      linkEls.map(el =>
        new Promise<void>(resolve => {
          const link = el as HTMLLinkElement;
          if (link.sheet) { resolve(); return; }
          link.addEventListener('load', () => resolve(), { once: true });
          link.addEventListener('error', () => resolve(), { once: true });
          setTimeout(resolve, 4000);
        })
      )
    );

    // Preload fonts in BOTH parent document (used by html2canvas FontMetrics + ctx.fillText)
    // and iframe document (used for DOM layout measurement before capture).
    await Promise.all([
      preloadFontsInDoc(document, primaryFamilies, sampleText),
      preloadFontsInDoc(doc, primaryFamilies, sampleText),
    ]);

    await fn(doc, fontFamily);
  } finally {
    iframe.remove();
  }
}

async function waitForLayout(win: Window | null) {
  if (!win) return;
  await new Promise<void>(resolve =>
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => resolve()))
  );
}

async function renderPagesToPdf(
  iframeDoc: Document,
  pages: HTMLElement[],
  options: { orientation: 'portrait' | 'landscape'; format: 'a4' | 'a3'; pageW: number; pageH: number; filename: string }
) {
  const [{ jsPDF }, html2canvasModule] = await Promise.all([
    getPdfTools(),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasModule.default;
  const doc = new jsPDF({ orientation: options.orientation, unit: 'mm', format: options.format });
  const pdfW = doc.internal.pageSize.width;
  const pdfH = doc.internal.pageSize.height;

  for (let i = 0; i < pages.length; i++) {
    iframeDoc.body.innerHTML = '';
    iframeDoc.body.appendChild(pages[i]);
    await waitForLayout(iframeDoc.defaultView);

    const canvas = await html2canvas(pages[i], {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: options.pageW,
      height: options.pageH,
      windowWidth: options.pageW,
      windowHeight: options.pageH,
      x: 0,
      y: 0,
      scrollX: 0,
      scrollY: 0,
    });
    if (i > 0) doc.addPage();
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  }

  doc.save(options.filename);
}

// ═══════════════════════════════════════════════════════════════════════════════
export default function ExamRoutineModal({ exam, onClose }: ExamRoutineModalProps) {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'routine' | 'results'>('routine');

  const [selectedClassId,   setSelectedClassId]   = useState('');
  const [sections,          setSections]           = useState<SectionEntity[]>([]);
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [marksForm, setMarksForm] = useState<Record<string, {
    marksObtained: number | string;
    totalMarks:    number | string;
    loading?:      boolean;
  }>>({});
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [students,        setStudents]        = useState<StudentEntity[]>([]);
  const [loadingSections, setLoadingSections] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // PDF state
  const [allExamMarks,          setAllExamMarks]          = useState<any[]>([]);
  const [schoolInfo,            setSchoolInfo]            = useState<any>(null);
  const [generatingClassPDF,    setGeneratingClassPDF]    = useState(false);
  const [generatingStudentPDFId,setGeneratingStudentPDFId]= useState<string | null>(null);

  // Derived: unique classes from exam assignments
  const uniqueClasses = Array.from(
    new Map(
      exam.assignments
        ?.filter(a => a.class?.uuid && a.class?.name)
        .map(a => [a.class.uuid, a.class])
    ).values()
  );

  // Derived: subjects for the currently selected class
  const classSubjects = Array.from(
    new Map(
      exam.assignments
        ?.filter(a => a.class?.uuid === selectedClassId && a.subject?.uuid)
        .map(a => [a.subject.uuid, a.subject])
    ).values()
  );

  // ── API helpers ─────────────────────────────────────────────────────────────
  const getUserSchoolId = () => {
    try {
      const payload = JSON.parse(atob(getApiToken().split('.')[1]));
      return payload.schoolId;
    } catch { return null; }
  };

  const authHeaders = () => ({
    'accept': '*/*',
    'Authorization': `Bearer ${getApiToken()}`
  });

  const fetchLatestMarks = async (): Promise<any[]> => {
    const res  = await fetch(`${API_BASE_URL}/admin/marks?examId=${exam.id}`, { headers: authHeaders() });
    const json = await res.json();
    return Array.isArray(json.data) ? json.data : (Array.isArray(json) ? json : []);
  };

  const refreshAllExamMarks = async () => {
    try { setAllExamMarks(await fetchLatestMarks()); }
    catch (e) { console.error('Failed to refresh marks', e); }
  };

  // ── On mount: fetch marks + school info ─────────────────────────────────────
  useEffect(() => { refreshAllExamMarks(); }, [exam.id]); // eslint-disable-line

  useEffect(() => {
    const run = async () => {
      try {
        const res   = await fetch(`${API_BASE_URL}/admin/schools`, { headers: authHeaders() });
        const json  = await res.json();
        const list: any[] = Array.isArray(json) ? json : (json.data || []);
        const uid   = getUserSchoolId();
        const found = list.find(s => s.schoolId === uid || s.id === uid);
        if (found) setSchoolInfo(found);
      } catch(e) { console.error('school info', e); }
    };
    run();
  }, []); // eslint-disable-line

  // ── Marks save: individual ──────────────────────────────────────────────────
  const handleSaveMarks = async (studentId: string) => {
    const form = marksForm[studentId];
    if (!form || form.marksObtained === '' || form.totalMarks === '') {
      alert(t('exams.results.enterBothMarks') || 'Please enter both marks obtained and total marks'); return;
    }
    const assignment = exam.assignments.find(
      a => a.class?.uuid === selectedClassId && a.subject?.uuid === selectedSubjectId
    );
    if (!assignment?.examiner?.uuid) { alert(t('exams.results.examinerNotFound') || 'Examiner not found for this subject'); return; }

    setMarksForm(prev => ({ ...prev, [studentId]: { ...prev[studentId], loading: true } }));
    try {
      const res = await fetch(`${API_BASE_URL}/admin/marks`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId:    exam.id,
          teacherId: assignment.examiner.uuid,
          schoolId:  getUserSchoolId(),
          marks: [{
            studentId,
            subjectId:      selectedSubjectId,
            marksObtained:  Number(form.marksObtained),
            totalMarks:     Number(form.totalMarks)
          }]
        })
      });
      if (!res.ok) throw new Error();
      alert(t('exams.results.marksSaved') || 'Marks saved!');
      await refreshAllExamMarks();
    } catch { alert(t('exams.results.saveFailed') || 'Failed to save marks'); }
    finally {
      setMarksForm(prev => ({ ...prev, [studentId]: { ...prev[studentId], loading: false } }));
    }
  };

  // ── Marks save: bulk ────────────────────────────────────────────────────────
  const handleSaveAllMarks = async () => {
    const payload = students.flatMap(st => {
      const f = marksForm[st.id];
      if (!f || f.marksObtained === '' || f.totalMarks === '') return [];
      return [{ studentId: st.id, subjectId: selectedSubjectId,
                marksObtained: Number(f.marksObtained), totalMarks: Number(f.totalMarks) }];
    });
    if (!payload.length) { alert(t('exams.results.noMarksToSave') || 'No marks entered to save'); return; }

    const assignment = exam.assignments.find(
      a => a.class?.uuid === selectedClassId && a.subject?.uuid === selectedSubjectId
    );
    if (!assignment?.examiner?.uuid) { alert(t('exams.results.examinerNotFound') || 'Examiner not found for this subject'); return; }

    setIsSavingAll(true);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/marks`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId:    exam.id,
          teacherId: assignment.examiner.uuid,
          schoolId:  getUserSchoolId(),
          marks:     payload
        })
      });
      if (!res.ok) throw new Error();
      alert(t('exams.results.allMarksSaved') || 'All marks saved!');
      await refreshAllExamMarks();
    } catch { alert(t('exams.results.saveFailed') || 'Failed to save all marks'); }
    finally { setIsSavingAll(false); }
  };

  // ── Fetch sections when class changes ───────────────────────────────────────
  useEffect(() => {
    if (!selectedClassId) {
      setSections([]); setSelectedSectionId(''); setSelectedSubjectId(''); setStudents([]); return;
    }
    const run = async () => {
      setLoadingSections(true);
      setSelectedSectionId(''); setSelectedSubjectId(''); setStudents([]);
      try {
        const res  = await fetch(
          `${API_BASE_URL}/admin/sections?schoolId=${getUserSchoolId()}&limit=1000`,
          { headers: authHeaders() }
        );
        const json = await res.json();
        let all: SectionEntity[] = json.data?.data || json.data || json || [];
        if (!Array.isArray(all)) all = [];
        setSections(all.filter(s => s.classId === selectedClassId));
      } catch(e) { console.error(e); }
      finally { setLoadingSections(false); }
    };
    run();
  }, [selectedClassId]); // eslint-disable-line

  // ── Fetch students when section changes ─────────────────────────────────────
  useEffect(() => {
    if (!selectedClassId || !selectedSectionId) { setStudents([]); return; }
    const run = async () => {
      setLoadingStudents(true);
      try {
        const res  = await fetch(
          `${API_BASE_URL}/general/students/${selectedClassId}?sectionId=${selectedSectionId}`,
          { headers: authHeaders() }
        );
        const json = await res.json();
        let all: StudentEntity[] = json.data?.data || json.data || json || [];
        if (!Array.isArray(all)) all = [];
        setStudents(all);
      } catch(e) { console.error(e); }
      finally { setLoadingStudents(false); }
    };
    run();
  }, [selectedClassId, selectedSectionId]); // eslint-disable-line

  // ── Pre-fill marks form ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!selectedClassId || !selectedSectionId || !selectedSubjectId || !students.length) return;
    let cancelled = false;
    const run = async () => {
      try {
        const marks = await fetchLatestMarks();
        if (cancelled) return;
        const filtered = marks.filter(m => m.subjectId === selectedSubjectId);
        const next: Record<string, { marksObtained: number | string; totalMarks: number | string; loading?: boolean }> = {};
        filtered.forEach((m: { studentId: string; marksObtained: number | string; totalMarks: number | string }) => {
          next[m.studentId] = { marksObtained: m.marksObtained, totalMarks: m.totalMarks };
        });
        setMarksForm(next);
      } catch(e) { console.error(e); }
    };
    run();
    return () => { cancelled = true; };
  }, [exam.id, selectedClassId, selectedSectionId, selectedSubjectId, students]); // eslint-disable-line

  const fmtDate = (d: string) =>
    d ? new Date(d).toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : (t('exams.status.datesTba') || 'TBA');

  // ════════════════════════════════════════════════════════════════════════════
  // PDF 1 — STUDENT RESULT CARD  (all classes in a single table, single page)
  // ════════════════════════════════════════════════════════════════════════════
  const generateStudentResultPDF = async (student: StudentEntity) => {
    setGeneratingStudentPDFId(student.id);
    try {
      const latestMarks = await fetchLatestMarks();
      const schoolName  = schoolInfo?.name || 'School Management System';
      const name        = studentLabel(student);
      const roll        = rollLabel(student);

      // Find all marks belonging to this student
      const studentMarks     = latestMarks.filter((m: any) => m.studentId === student.id);
      const markedSubjectIds = new Set(studentMarks.map((m: any) => m.subjectId as string));

      // Determine all relevant classes: selectedClassId + any class where student has marks
      const relevantClassIds = new Set<string>([selectedClassId]);
      exam.assignments.forEach(a => {
        if (a.class?.uuid && a.subject?.uuid && markedSubjectIds.has(a.subject.uuid)) {
          relevantClassIds.add(a.class.uuid);
        }
      });

      // Gather subjects across all classes
      interface SubjectRowItem {
        className: string;
        subjectName: string;
        obtained: number | null;
        total: number | null;
        pct: number | null;
        grade: string;
      }

      const allRows: SubjectRowItem[] = [];
      let grandObtained = 0;
      let grandTotal = 0;
      let hasAnyMarks = false;

      const sortedClassIds = Array.from(relevantClassIds);

      sortedClassIds.forEach(classId => {
        const asgns = exam.assignments
          .filter(a => a.class?.uuid === classId)
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        const className = asgns[0]?.class?.name || uniqueClasses.find(c => c.uuid === classId)?.name || 'Class';

        asgns.forEach(a => {
          const mark = studentMarks.find((x: any) => x.subjectId === a.subject?.uuid);
          const obt = mark != null && mark.marksObtained != null ? Number(mark.marksObtained) : null;
          const tot = mark != null && mark.totalMarks != null ? Number(mark.totalMarks) : null;

          if (obt !== null && tot !== null) {
            grandObtained += obt;
            grandTotal += tot;
            hasAnyMarks = true;
          }

          const pct = obt !== null && tot !== null && tot > 0 ? (obt / tot) * 100 : null;
          const grade = pct !== null ? getGrade(pct) : '—';

          allRows.push({
            className,
            subjectName: a.subject?.name || '—',
            obtained: obt,
            total: tot,
            pct,
            grade
          });
        });
      });

      const overallPct = grandTotal > 0 ? (grandObtained / grandTotal) * 100 : null;
      const overallGrade = overallPct !== null ? getGrade(overallPct) : '—';
      const isPassed = overallPct !== null && overallPct >= 33;

      // Create Portrait A4 PDF via browser rendering so Bangla, English, and any Unicode font shape perfectly
      const pageW = 794;
      const pageH = 1123;
      const padX = 52;
      const innerW = pageW - padX * 2; // 690px
      const uniqueClassNames = Array.from(new Set(allRows.map(r => normText(r.className)))).join(', ');
      const selSecName = sections.find(s => s.id === selectedSectionId)?.name || '—';
      const dateIssued = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const generatedAt = new Date().toLocaleString();
      const sessionText = `${exam.exam_name}   •   Academic Session: ${fmtDate(exam.start_date)} – ${fmtDate(exam.end_date)}`;

      const sampleText = [
        schoolName, exam.exam_name, name, roll, uniqueClassNames, selSecName, dateIssued,
        ...allRows.map(r => r.subjectName),
      ].join(' ');

      const colWidths = [42, 268, 106, 96, 96, 82]; // sum = 690px
      const colgroupHtml = `<colgroup>${colWidths.map(w => `<col style="width:${w}px">`).join('')}</colgroup>`;

      const fullHeaderHtml = `
        <div style="width:100%;flex-shrink:0;">
          <div style="height:13px;background:${rgbCss(C.primary)};"></div>
          <div style="background:${rgbCss(C.navy)};padding:20px ${padX}px 22px;text-align:center;">
            <div dir="auto" style="font-size:22px;font-weight:700;color:#ffffff;line-height:1.35;">${escText(schoolName)}</div>
            <div style="font-size:12.5px;font-weight:500;color:rgb(191,219,254);margin-top:6px;line-height:1.35;">OFFICIAL STUDENT EXAMINATION RESULT CARD</div>
            <div dir="auto" style="font-size:11px;font-weight:400;color:rgb(226,232,240);margin-top:7px;line-height:1.4;">${escText(sessionText)}</div>
          </div>
          <div style="height:7px;background:${rgbCss(C.accent)};"></div>
        </div>
      `;

      const contHeaderHtml = `
        <div style="width:100%;flex-shrink:0;">
          <div style="background:${rgbCss(C.navy)};padding:12px ${padX}px;text-align:center;">
            <div dir="auto" style="font-size:11.5px;font-weight:700;color:#ffffff;line-height:1.35;">${escText(`${schoolName}  —  ${exam.exam_name}  —  ${name}  (continued)`)}</div>
          </div>
          <div style="height:5px;background:${rgbCss(C.accent)};"></div>
        </div>
      `;

      const infoCardHtml = `
        <div style="margin:24px ${padX}px 20px;padding:14px 20px 16px;background:${rgbCss(C.primaryBg)};border:1px solid ${rgbCss(C.primaryLight)};border-radius:10px;">
          <div dir="auto" style="font-size:15.5px;font-weight:700;color:${rgbCss(C.navy)};line-height:1.4;margin-bottom:10px;">${escText(name)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px 24px;font-size:10.5px;line-height:1.45;">
            ${[
              ['Roll No', roll],
              ['Class(es)', uniqueClassNames || '—'],
              ['Section', selSecName],
              ['Date Issued', dateIssued],
            ].map(([lbl, val]) => `
              <div>
                <span style="font-weight:700;color:${rgbCss(C.primary)};">${escText(lbl)}: </span>
                <span dir="auto" style="font-weight:400;color:${rgbCss(C.gray700)};">${escText(val)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      const theadHtml = `
        <thead>
          <tr>
            ${[
              { label: '#', align: 'center' },
              { label: 'Subject', align: 'left' },
              { label: 'Marks Obtained', align: 'center' },
              { label: 'Full Marks', align: 'center' },
              { label: 'Percentage', align: 'center' },
              { label: 'Grade', align: 'center' },
            ].map((h, idx) => `
              <th style="background:${rgbCss(C.navy)};color:#ffffff;font-weight:700;font-size:10.5px;text-align:${h.align};padding:10px 8px;border-right:${idx < 5 ? `1px solid ${rgbCss(C.gray700)}` : 'none'};line-height:1.35;">${escText(h.label)}</th>
            `).join('')}
          </tr>
        </thead>
      `;

      const rowHtmls: string[] = allRows.map((r, i) => {
        const bg = i % 2 === 1 ? rgbCss(C.gray50) : '#ffffff';
        const gColor = GRADE_COLOR[r.grade] ? rgbCss(GRADE_COLOR[r.grade]) : rgbCss(C.navy);
        const cells = [
          { text: String(i + 1), align: 'center', weight: 400, color: rgbCss(C.gray700) },
          { text: r.subjectName, align: 'left', weight: 700, color: rgbCss(C.navy), autoDir: true },
          { text: r.obtained !== null ? String(r.obtained) : '—', align: 'center', weight: 400, color: rgbCss(C.gray700) },
          { text: r.total !== null ? String(r.total) : '—', align: 'center', weight: 400, color: rgbCss(C.gray700) },
          { text: r.pct !== null ? `${r.pct.toFixed(1)}%` : '—', align: 'center', weight: 400, color: rgbCss(C.gray700) },
          { text: r.grade, align: 'center', weight: 700, color: gColor },
        ];
        return `<tr>${cells.map((c, ci) => `<td ${c.autoDir ? 'dir="auto"' : ''} style="background:${bg};color:${c.color};font-weight:${c.weight};font-size:11.5px;text-align:${c.align};padding:9px 8px;border-bottom:1px solid ${rgbCss(C.gray200)};border-left:${ci === 0 ? `1px solid ${rgbCss(C.gray200)}` : 'none'};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.45;vertical-align:middle;">${escText(c.text)}</td>`).join('')}</tr>`;
      });

      const overallGradeColor = GRADE_COLOR[overallGrade] ? rgbCss(GRADE_COLOR[overallGrade]) : rgbCss(C.navy);
      rowHtmls.push(`
        <tr>
          <td style="background:${rgbCss(C.primaryLight)};border-bottom:1px solid ${rgbCss(C.gray200)};border-left:1px solid ${rgbCss(C.gray200)};border-right:1px solid ${rgbCss(C.gray200)};padding:10px 8px;"></td>
          <td style="background:${rgbCss(C.primaryLight)};color:${rgbCss(C.navy)};font-weight:700;font-size:11.5px;text-align:left;padding:10px 8px;border-bottom:1px solid ${rgbCss(C.gray200)};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.45;">${escText(`GRAND TOTAL (${allRows.length} Subjects)`)}</td>
          <td style="background:${rgbCss(C.primaryLight)};color:${rgbCss(C.navy)};font-weight:700;font-size:11.5px;text-align:center;padding:10px 8px;border-bottom:1px solid ${rgbCss(C.gray200)};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.45;">${hasAnyMarks ? escText(grandObtained) : '—'}</td>
          <td style="background:${rgbCss(C.primaryLight)};color:${rgbCss(C.navy)};font-weight:700;font-size:11.5px;text-align:center;padding:10px 8px;border-bottom:1px solid ${rgbCss(C.gray200)};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.45;">${grandTotal > 0 ? escText(grandTotal) : '—'}</td>
          <td style="background:${rgbCss(C.primaryLight)};color:${rgbCss(C.navy)};font-weight:700;font-size:11.5px;text-align:center;padding:10px 8px;border-bottom:1px solid ${rgbCss(C.gray200)};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.45;">${overallPct !== null ? escText(`${overallPct.toFixed(1)}%`) : '—'}</td>
          <td style="background:${rgbCss(C.primaryLight)};color:${overallGradeColor};font-weight:700;font-size:12px;text-align:center;padding:10px 8px;border-bottom:1px solid ${rgbCss(C.gray200)};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.45;">${escText(overallGrade)}</td>
        </tr>
      `);

      const bgCard = isPassed ? C.greenLight : C.redLight;
      const borderCard = isPassed ? C.greenBorder : C.redBorder;
      const badgeBg = isPassed ? C.green : C.red;

      const scaleGrades = ['A+ (90-100%)', 'A (80-89%)', 'B+ (70-79%)', 'B (60-69%)', 'C+ (50-59%)', 'C (40-49%)', 'D (33-39%)', 'F (<33%)'];
      const rawGrades   = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F'];

      const summaryAndLegendHtml = `
        <div style="margin:26px ${padX}px 0;">
          <div style="background:${rgbCss(bgCard)};border:1px solid ${rgbCss(borderCard)};border-radius:10px;padding:16px 26px 18px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
              <div style="font-size:11px;font-weight:700;color:${rgbCss(C.gray500)};">RESULT SUMMARY</div>
              <div style="background:${rgbCss(badgeBg)};color:#ffffff;font-size:10px;font-weight:700;padding:5px 22px;border-radius:8px;line-height:1.2;">${isPassed ? 'PASSED' : 'FAILED'}</div>
            </div>
            <div style="display:flex;gap:48px;">
              ${[
                ['Total Marks Obtained', grandTotal > 0 ? `${grandObtained} / ${grandTotal}` : '—', rgbCss(C.navy)],
                ['Overall Percentage', overallPct !== null ? `${overallPct.toFixed(2)}%` : '—', rgbCss(C.navy)],
                ['Final Grade', overallGrade, overallGradeColor],
              ].map(([lbl, val, col]) => `
                <div>
                  <div style="font-size:10px;color:${rgbCss(C.gray600)};margin-bottom:4px;line-height:1.3;">${escText(lbl)}</div>
                  <div style="font-size:16px;font-weight:700;color:${col};line-height:1.3;">${escText(val)}</div>
                </div>
              `).join('')}
            </div>
          </div>
          <div style="display:flex;gap:4px;margin-top:24px;">
            ${scaleGrades.map((label, i) => {
              const gKey = rawGrades[i];
              const isCurrent = overallGrade === gKey;
              const col = rgbCss(GRADE_COLOR[gKey] || C.gray400);
              return `
                <div style="flex:1;text-align:center;">
                  <div style="height:9px;background:${col};margin-bottom:5px;"></div>
                  <div style="font-size:7.8px;font-weight:${isCurrent ? 700 : 400};color:${isCurrent ? col : rgbCss(C.gray600)};line-height:1.3;">${escText(label)}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      const sigHtml = `
        <div style="padding:26px ${padX}px 14px;display:flex;gap:38px;flex-shrink:0;">
          ${['Class Teacher', 'Exam Controller', 'Principal / Headmaster'].map(title => `
            <div style="flex:1;text-align:center;">
              <div style="border-top:1px solid ${rgbCss(C.gray400)};padding-top:7px;font-size:10px;color:${rgbCss(C.gray500)};line-height:1.3;">${escText(title)}</div>
            </div>
          `).join('')}
        </div>
      `;

      const footerHtml = (pageNum: number) => `
        <div style="padding:0 ${padX}px 18px;flex-shrink:0;">
          <div style="text-align:center;font-size:8.5px;color:${rgbCss(C.gray400)};margin-bottom:4px;line-height:1.3;">This is a computer-generated grade card. Issued for academic verification.</div>
          <div style="display:flex;justify-content:space-between;font-size:9px;color:${rgbCss(C.gray400)};line-height:1.3;">
            <span>${escText(`Page ${pageNum}`)}</span>
            <span dir="auto">${escText(`Generated: ${generatedAt}`)}</span>
          </div>
        </div>
      `;

      const filename = `${name.replace(/\s+/g, '_')}_${exam.exam_name.replace(/\s+/g, '_')}_Result.pdf`;

      await withPdfSandbox(pageW, pageH, sampleText, async (iframeDoc) => {
        const probe = iframeDoc.createElement('div');
        probe.style.width = `${pageW}px`;
        probe.innerHTML = `
          <div data-m="header">${fullHeaderHtml}</div>
          <div data-m="cont">${contHeaderHtml}</div>
          <div data-m="info">${infoCardHtml}</div>
          <div style="padding:0 ${padX}px;">
            <table style="width:${innerW}px;">${colgroupHtml}${theadHtml}<tbody data-m="tbody">${rowHtmls.join('')}</tbody></table>
          </div>
          <div data-m="summary">${summaryAndLegendHtml}</div>
          <div data-m="sig">${sigHtml}</div>
          <div data-m="footer">${footerHtml(1)}</div>
        `;
        iframeDoc.body.appendChild(probe);
        await waitForLayout(iframeDoc.defaultView);

        const hHeader = (probe.querySelector('[data-m="header"]') as HTMLElement).getBoundingClientRect().height;
        const hCont = (probe.querySelector('[data-m="cont"]') as HTMLElement).getBoundingClientRect().height;
        const hInfo = (probe.querySelector('[data-m="info"]') as HTMLElement).getBoundingClientRect().height;
        const hThead = (probe.querySelector('thead') as HTMLElement).getBoundingClientRect().height;
        const hSummary = (probe.querySelector('[data-m="summary"]') as HTMLElement).getBoundingClientRect().height;
        const hSig = (probe.querySelector('[data-m="sig"]') as HTMLElement).getBoundingClientRect().height;
        const hFooter = (probe.querySelector('[data-m="footer"]') as HTMLElement).getBoundingClientRect().height;
        const rowHeights = Array.from(probe.querySelectorAll('[data-m="tbody"] > tr')).map(
          tr => (tr as HTMLElement).getBoundingClientRect().height
        );

        const chunks: string[][] = [];
        let rowIdx = 0;
        let isFirst = true;
        while (rowIdx < rowHtmls.length) {
          const topUsed = isFirst ? hHeader + hInfo : hCont + 20;
          const avail = pageH - topUsed - hThead - hFooter - 16;
          let used = 0;
          const bucket: string[] = [];
          while (rowIdx < rowHtmls.length) {
            const rh = rowHeights[rowIdx] || 36;
            if (bucket.length > 0 && used + rh > avail) break;
            bucket.push(rowHtmls[rowIdx]);
            used += rh;
            rowIdx++;
          }
          chunks.push(bucket);
          isFirst = false;
        }
        if (chunks.length === 0) chunks.push([]);

        const lastChunkIdx = chunks.length - 1;
        const lastUsedHeight = chunks[lastChunkIdx].reduce((sum, _, idx) => {
          const globalIdx = rowHtmls.length - chunks[lastChunkIdx].length + idx;
          return sum + (rowHeights[globalIdx] || 36);
        }, 0);
        const lastTopUsed = lastChunkIdx === 0 ? hHeader + hInfo : hCont + 20;
        const summaryFitsOnLast = lastTopUsed + hThead + lastUsedHeight + hSummary + hSig + hFooter <= pageH;

        const pagesSpec: Array<{ isFirst: boolean; rows: string[]; showSummary: boolean; showSig: boolean }> = chunks.map((rows, idx) => ({
          isFirst: idx === 0,
          rows,
          showSummary: idx === lastChunkIdx && summaryFitsOnLast,
          showSig: idx === lastChunkIdx && summaryFitsOnLast,
        }));

        if (!summaryFitsOnLast) {
          pagesSpec.push({ isFirst: false, rows: [], showSummary: true, showSig: true });
        }

        probe.remove();
        const pageEls: HTMLElement[] = pagesSpec.map((spec, idx) => {
          const el = iframeDoc.createElement('div');
          el.style.width = `${pageW}px`;
          el.style.height = `${pageH}px`;
          el.style.background = '#ffffff';
          el.style.display = 'flex';
          el.style.flexDirection = 'column';
          el.style.overflow = 'hidden';
          el.innerHTML = `
            ${spec.isFirst ? fullHeaderHtml : contHeaderHtml}
            ${spec.isFirst ? infoCardHtml : '<div style="height:20px;flex-shrink:0;"></div>'}
            ${spec.rows.length > 0 ? `
              <div style="padding:0 ${padX}px;">
                <table style="width:${innerW}px;">${colgroupHtml}${theadHtml}<tbody>${spec.rows.join('')}</tbody></table>
              </div>
            ` : ''}
            ${spec.showSummary ? summaryAndLegendHtml : ''}
            <div style="flex:1;"></div>
            ${spec.showSig ? sigHtml : ''}
            ${footerHtml(idx + 1)}
          `;
          return el;
        });

        await renderPagesToPdf(iframeDoc, pageEls, {
          orientation: 'portrait',
          format: 'a4',
          pageW,
          pageH,
          filename,
        });
      });
    } catch (err) {
      console.error(err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setGeneratingStudentPDFId(null);
    }
  };

  // ════════════════════════════════════════════════════════════════════════════
  // PDF 2 — CLASS RESULT SHEET  (multi-class/all subjects, ranked, landscape A4/A3)
  // ════════════════════════════════════════════════════════════════════════════
  const generateClassResultPDF = async () => {
    if (!selectedClassId || !selectedSectionId || !students.length) return;
    setGeneratingClassPDF(true);
    try {
      const latestMarks  = await fetchLatestMarks();
      const schoolName   = schoolInfo?.name || 'School Management System';
      const selClass     = uniqueClasses.find(c => c.uuid === selectedClassId);
      const selSection   = sections.find(s => s.id === selectedSectionId);

      // Collect student IDs in current list
      const currentStudentIds = new Set(students.map(s => s.id));

      // Find all marks for these students
      const studentMarks = latestMarks.filter((m: any) => currentStudentIds.has(m.studentId));
      const markedSubjectIds = new Set(studentMarks.map((m: any) => m.subjectId as string));

      // Relevant classes: selectedClassId + any class where these students have marks
      const relevantClassIds = new Set<string>([selectedClassId]);
      exam.assignments.forEach(a => {
        if (a.class?.uuid && a.subject?.uuid && markedSubjectIds.has(a.subject.uuid)) {
          relevantClassIds.add(a.class.uuid);
        }
      });

      // Collect all subjects belonging to these relevant classes (in routine order),
      // merging same-named subjects across classes into a single column.
      interface MergedSubjectCol {
        subjectName: string;
        // All subjectIds that share this name (across different classes)
        subjectIds: string[];
        // All classNames that have this subject (for header label)
        classNames: string[];
      }

      const isMultiClass = relevantClassIds.size > 1;

      // Build ordered merged columns: one entry per unique subject name
      const mergedColMap = new Map<string, MergedSubjectCol>();

      Array.from(relevantClassIds).forEach(classId => {
        const asgns = exam.assignments
          .filter(a => a.class?.uuid === classId)
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        const className = asgns[0]?.class?.name || uniqueClasses.find(c => c.uuid === classId)?.name || 'Class';

        asgns.forEach(a => {
          if (!a.subject?.uuid) return;
          const sName = (a.subject.name || 'Subject').normalize('NFC').trim();
          if (!mergedColMap.has(sName)) {
            mergedColMap.set(sName, { subjectName: sName, subjectIds: [], classNames: [] });
          }
          const col = mergedColMap.get(sName)!;
          if (!col.subjectIds.includes(a.subject.uuid)) col.subjectIds.push(a.subject.uuid);
          if (!col.classNames.includes(className)) col.classNames.push(className);
        });
      });

      const relevantCols: MergedSubjectCol[] = Array.from(mergedColMap.values());

      // Determine all class names involved (for deciding header labels)
      const allClassNames = Array.from(new Set(
        Array.from(relevantClassIds).map(cid => {
          const asgns = exam.assignments.filter(a => a.class?.uuid === cid);
          return asgns[0]?.class?.name || uniqueClasses.find(c => c.uuid === cid)?.name || 'Class';
        })
      ));

      // Column header labels:
      // - Single class: just subject name
      // - Multi-class, subject shared by all classes: just subject name
      // - Multi-class, subject unique to some classes: "SubjectName\n(Class1, Class2)"
      const subjectHeaderLabels = relevantCols.map(col => {
        if (!isMultiClass) return col.subjectName;
        if (col.classNames.length < allClassNames.length) {
          return `${col.subjectName}\n(${col.classNames.join(', ')})`;
        }
        return col.subjectName;
      });

      // ── Build per-student data ──────────────────────────────────────────────
      const studentData = students.map(st => {
        let totalObt = 0, totalMax = 0, hasAny = false;
        const markCells = relevantCols.map(col => {
          // Search across all subjectIds that belong to this merged column
          const m = latestMarks.find((x: any) =>
            x.studentId === st.id && col.subjectIds.includes(x.subjectId)
          );
          if (m && m.marksObtained != null) {
            totalObt += Number(m.marksObtained);
            totalMax += Number(m.totalMarks);
            hasAny = true;
            return { obtained: Number(m.marksObtained), total: Number(m.totalMarks) };
          }
          return null as null;
        });
        const pct = hasAny && totalMax > 0 ? (totalObt / totalMax) * 100 : null;
        return { st, markCells, totalObt, totalMax, pct, hasAny, passed: pct !== null && pct >= 33 };
      });

      // ── Drop columns where NO student has any mark ──────────────────────────
      // Find which column indices have at least one non-null mark
      const activeColIndices = relevantCols
        .map((_, ci) => ci)
        .filter(ci => studentData.some(sd => sd.markCells[ci] !== null));

      // Rebuild studentData with only the active columns, recalculating totals
      const prunedStudentData = studentData.map(sd => {
        let totalObt = 0, totalMax = 0, hasAny = false;
        const markCells = activeColIndices.map(ci => {
          const cell = sd.markCells[ci];
          if (cell) {
            totalObt += cell.obtained;
            totalMax += cell.total;
            hasAny = true;
          }
          return cell;
        });
        const pct = hasAny && totalMax > 0 ? (totalObt / totalMax) * 100 : null;
        return { st: sd.st, markCells, totalObt, totalMax, pct, hasAny, passed: pct !== null && pct >= 33 };
      });

      // Update relevantCols and headers to only active columns
      const activeRelevantCols   = activeColIndices.map(ci => relevantCols[ci]);
      const activeHeaderLabels   = activeColIndices.map(ci => subjectHeaderLabels[ci]);

      // Sort for ranking
      const sorted = [...prunedStudentData].sort((a, b) => {
        if (!a.hasAny && !b.hasAny) return 0;
        if (!a.hasAny) return 1;
        if (!b.hasAny) return -1;
        return (b.pct ?? 0) - (a.pct ?? 0);
      });
      let curRank = 1;
      const ranked = sorted.map((row, i) => {
        if (i > 0 && row.hasAny && sorted[i-1].hasAny && row.pct !== sorted[i-1].pct) curRank = i + 1;
        return { ...row, rank: row.hasAny ? curRank : null };
      });

      // ── Summary stats ───────────────────────────────────────────────────────
      const withMarks  = prunedStudentData.filter(s => s.hasAny);
      const avgPct     = withMarks.length ? withMarks.reduce((a,b) => a + (b.pct??0), 0) / withMarks.length : 0;
      const highestPct = withMarks.length ? Math.max(...withMarks.map(s => s.pct??0)) : 0;
      const lowestPct  = withMarks.length ? Math.min(...withMarks.map(s => s.pct??0)) : 0;
      const passCount  = withMarks.filter(s => s.passed).length;
      const passRate   = withMarks.length ? (passCount / withMarks.length) * 100 : 0;

      // ── Choose page format dynamically (A3 when many subjects) ─────────────
      const useA3 = activeRelevantCols.length > 9;
      const pageW = useA3 ? 1587 : 1123;
      const pageH = useA3 ? 1123 : 794;
      const padX = 48;
      const innerW = pageW - padX * 2;
      const displayedClasses = Array.from(new Set(activeRelevantCols.flatMap(c => c.classNames))).join(', ') || selClass?.name || '—';
      const generatedAt = new Date().toLocaleString();
      const subtitleText = `Class(es): ${displayedClasses}   •   Section: ${selSection?.name ?? '—'}   •   Exam: ${exam.exam_name}   •   ${fmtDate(exam.start_date)} – ${fmtDate(exam.end_date)}`;

      const sampleText = [
        schoolName, exam.exam_name, displayedClasses, selSection?.name || '',
        ...activeHeaderLabels,
        ...ranked.map(r => studentLabel(r.st)),
        ...ranked.map(r => rollLabel(r.st)),
      ].join(' ');

      const fullHeaderHtml = `
        <div style="width:100%;flex-shrink:0;">
          <div style="height:15px;background:${rgbCss(C.primary)};"></div>
          <div style="background:${rgbCss(C.navy)};padding:24px ${padX}px 24px;text-align:center;">
            <div dir="auto" style="font-size:${useA3 ? 30 : 27}px;font-weight:700;color:#ffffff;line-height:1.3;">${escText(schoolName)}</div>
            <div style="font-size:${useA3 ? 15 : 13.5}px;font-weight:700;color:rgb(147,197,253);margin-top:8px;line-height:1.3;">COMPREHENSIVE CLASS EXAMINATION RESULT SHEET</div>
            <div dir="auto" style="font-size:${useA3 ? 12 : 11}px;font-weight:400;color:rgb(203,213,225);margin-top:8px;line-height:1.4;">${escText(subtitleText)}</div>
          </div>
          <div style="height:10px;background:${rgbCss(C.accent)};"></div>
        </div>
      `;

      const contHeaderHtml = `
        <div style="width:100%;flex-shrink:0;">
          <div style="background:${rgbCss(C.navy)};padding:12px ${padX}px;text-align:center;">
            <div dir="auto" style="font-size:11.5px;font-weight:700;color:#ffffff;line-height:1.35;">${escText(`${schoolName}  —  ${exam.exam_name}  —  ${displayedClasses} / ${selSection?.name ?? '—'}  (continued)`)}</div>
          </div>
          <div style="height:5px;background:${rgbCss(C.accent)};"></div>
        </div>
      `;

      type Stat = { label: string; value: string; color: RGB };
      const stats: Stat[] = [
        { label: 'Total Students',  value: students.length.toString(),                           color: C.primary },
        { label: 'Results Entered', value: `${withMarks.length} / ${students.length}`,          color: C.primary },
        { label: 'Class Average',   value: withMarks.length ? `${avgPct.toFixed(1)}%`    : '—', color: C.amber   },
        { label: 'Highest Score',   value: withMarks.length ? `${highestPct.toFixed(1)}%`: '—', color: C.green   },
        { label: 'Lowest Score',    value: withMarks.length ? `${lowestPct.toFixed(1)}%` : '—', color: C.orange  },
        { label: 'Pass Rate',       value: withMarks.length ? `${passRate.toFixed(1)}%`  : '—',
          color: passRate >= 80 ? C.green : passRate >= 50 ? C.amber : C.red },
        { label: 'Passed / Total',  value: `${passCount} / ${withMarks.length}`,                color: C.green   },
      ];

      const statsRowHtml = `
        <div style="padding:20px ${padX}px 18px;display:flex;gap:11px;flex-shrink:0;">
          ${stats.map(({ label, value, color }) => `
            <div style="flex:1;background:#ffffff;border:1px solid ${rgbCss(C.gray200)};border-radius:8px;box-shadow:2px 2px 0 rgb(215,219,227);text-align:center;">
              <div style="height:10px;background:${rgbCss(color)};border-top-left-radius:7px;border-top-right-radius:7px;"></div>
              <div style="padding:12px 6px 12px;">
                <div style="font-size:${useA3 ? 20 : 18}px;font-weight:700;color:${rgbCss(color)};line-height:1.25;">${escText(value)}</div>
                <div style="font-size:8px;color:${rgbCss(C.gray500)};margin-top:6px;line-height:1.3;">${escText(label.toUpperCase())}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      // Column widths summing to innerW
      const rankW = 42;
      const rollW = 50;
      const nameW = useA3 ? 175 : 145;
      const totalW = 74;
      const pctW = 52;
      const gradeW = 48;
      const fixedW = rankW + rollW + nameW + totalW + pctW + gradeW;
      const subCount = activeRelevantCols.length;
      const subW = subCount > 0 ? (innerW - fixedW) / subCount : 0;
      const colWidths = [rankW, rollW, nameW, ...Array(subCount).fill(subW), totalW, pctW, gradeW];
      const colgroupHtml = `<colgroup>${colWidths.map(w => `<col style="width:${w}px">`).join('')}</colgroup>`;

      const numCols = 3 + subCount + 3;
      const baseHeadFontSize = subCount > 12 ? 9.2 : 10.2;
      const cellFontSize = subCount > 12 ? 9.8 : 10.6;
      const tHead = ['Rank', 'Roll', 'Student Name', ...activeHeaderLabels, 'Total', '%', 'Grade'];

      const buildTheadHtml = (headFontSize: number) => `
        <thead>
          <tr>
            ${tHead.map((h, ci) => {
              const lines = normText(h).split('\n').map(line => escapeHtml(line)).join('<br>');
              return `<th ${ci >= 3 && ci < 3 + subCount ? 'dir="auto"' : ''} style="background:${rgbCss(C.navy)};color:#ffffff;font-weight:700;font-size:${headFontSize}px;text-align:center;padding:${isMultiClass ? '10px 4px' : '9px 4px'};border-right:${ci < numCols - 1 ? `1px solid ${rgbCss(C.gray700)}` : 'none'};line-height:1.4;vertical-align:middle;">${lines}</th>`;
            }).join('')}
          </tr>
        </thead>
      `;

      const rowHtmls: string[] = ranked.map((row, ri) => {
        const bg = ri % 2 === 1 ? 'rgb(248,250,252)' : '#ffffff';
        const subCells = row.markCells.map(m => m ? `${m.obtained}/${m.total}` : '—');
        const gradeText = row.pct !== null ? getGrade(row.pct) : '—';
        const cells = [
          row.rank !== null ? String(row.rank) : '—',
          rollLabel(row.st),
          studentLabel(row.st),
          ...subCells,
          row.hasAny ? `${row.totalObt}/${row.totalMax}` : '—',
          row.pct !== null ? `${row.pct.toFixed(1)}%` : '—',
          gradeText,
        ];
        const totalCI = numCols - 3;
        const gradeCI = numCols - 1;

        return `<tr>${cells.map((val, ci) => {
          let color = rgbCss(C.gray700);
          let fontWeight = 400;
          let fontSize = cellFontSize;
          let align = 'center';

          if (ci === 0) {
            fontWeight = 700;
            if (row.rank === 1) color = 'rgb(161,98,7)';
            else if (row.rank === 2) color = 'rgb(100,116,139)';
            else if (row.rank === 3) color = 'rgb(180,83,9)';
          } else if (ci === 2) {
            align = 'left';
            fontWeight = 700;
            color = rgbCss(C.navy);
          } else if (ci === totalCI) {
            fontWeight = 700;
            color = rgbCss(C.navy);
          } else if (ci === gradeCI) {
            fontWeight = 700;
            fontSize = cellFontSize + 1.2;
            if (GRADE_COLOR[gradeText]) color = rgbCss(GRADE_COLOR[gradeText]);
          }

          if (row.hasAny && !row.passed && ci >= totalCI) {
            color = rgbCss(C.red);
            fontWeight = 700;
          }
          if (ci >= 3 && ci < totalCI && val === '—') {
            color = rgbCss(C.gray400);
          }

          const padCell = ci === 2 ? '8px 8px' : '8px 4px';
          return `<td ${ci === 1 || ci === 2 ? 'dir="auto"' : ''} style="background:${bg};color:${color};font-weight:${fontWeight};font-size:${fontSize}px;text-align:${align};padding:${padCell};border-bottom:1px solid ${rgbCss(C.gray200)};border-left:${ci === 0 ? `1px solid ${rgbCss(C.gray200)}` : 'none'};border-right:1px solid ${rgbCss(C.gray200)};line-height:1.4;vertical-align:middle;">${escText(val)}</td>`;
        }).join('')}</tr>`;
      });

      const grades = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F'];
      const gradeRanges = ['≥90%', '≥80%', '≥70%', '≥60%', '≥50%', '≥40%', '≥33%', '<33%'];

      const gradeDistHtml = `
        <div style="padding:20px ${padX}px 0;flex-shrink:0;">
          <div style="font-size:10px;font-weight:700;color:${rgbCss(C.gray700)};margin-bottom:8px;line-height:1.3;">GRADE DISTRIBUTION</div>
          <div style="display:flex;gap:8px;">
            ${grades.map((g, gi) => {
              const cnt = withMarks.filter(s => s.pct !== null && getGrade(s.pct) === g).length;
              const col = rgbCss(GRADE_COLOR[g] || C.gray500);
              return `
                <div style="flex:1;background:${col};border-radius:8px;padding:10px 6px 8px;text-align:center;color:#ffffff;">
                  <div style="font-size:22px;font-weight:700;line-height:1.15;">${cnt}</div>
                  <div style="font-size:10.5px;font-weight:700;margin-top:2px;line-height:1.2;">${escText(g)}</div>
                  <div style="font-size:8px;font-weight:400;margin-top:2px;color:rgba(255,255,255,0.94);line-height:1.2;">${escText(gradeRanges[gi])}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      const sigHtml = `
        <div style="padding:18px ${padX}px 12px;flex-shrink:0;">
          <div style="border-top:1px solid ${rgbCss(C.gray200)};padding-top:18px;display:flex;gap:56px;">
            ${['Class Teacher', 'Exam Controller', 'Principal / Head Master'].map(lbl => `
              <div style="flex:1;text-align:center;">
                <div style="border-top:1px solid ${rgbCss(C.gray400)};padding-top:6px;font-size:10px;color:${rgbCss(C.gray500)};line-height:1.3;">${escText(lbl)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      const footerHtml = (pageNum: number) => `
        <div style="padding:0 ${padX}px 14px;display:flex;justify-content:space-between;font-size:9px;color:${rgbCss(C.gray400)};line-height:1.3;flex-shrink:0;">
          <span>${escText(`Page ${pageNum}`)}</span>
          <span dir="auto">${escText(`Generated: ${generatedAt}`)}</span>
        </div>
      `;

      const filename = `${exam.exam_name}_${selClass?.name || 'Class'}_${selSection?.name || 'Section'}_ClassResult.pdf`
        .normalize('NFC')
        .replace(/\s+/g, '_');

      await withPdfSandbox(pageW, pageH, sampleText, async (iframeDoc) => {
        let fittedHeadFontSize = baseHeadFontSize;
        const theadHtmlInit = buildTheadHtml(fittedHeadFontSize);
        const probe = iframeDoc.createElement('div');
        probe.style.width = `${pageW}px`;
        probe.innerHTML = `
          <div data-m="header">${fullHeaderHtml}</div>
          <div data-m="cont">${contHeaderHtml}</div>
          <div data-m="stats">${statsRowHtml}</div>
          <div style="padding:0 ${padX}px;">
            <table style="width:${innerW}px;">${colgroupHtml}${theadHtmlInit}<tbody data-m="tbody">${rowHtmls.join('')}</tbody></table>
          </div>
          <div data-m="dist">${gradeDistHtml}</div>
          <div data-m="sig">${sigHtml}</div>
          <div data-m="footer">${footerHtml(1)}</div>
        `;
        iframeDoc.body.appendChild(probe);
        await waitForLayout(iframeDoc.defaultView);

        // Shrink subject header font size if any single unbreakable word (e.g. Bangla) overflows its column,
        // keeping words intact so conjunct shaping is never broken by mid-word wrapping.
        while (fittedHeadFontSize > 6.8) {
          const thEls = Array.from(probe.querySelectorAll('thead th')) as HTMLElement[];
          const hasOverflow = thEls.some(th => th.scrollWidth > th.clientWidth + 1);
          if (!hasOverflow) break;
          fittedHeadFontSize = Number((fittedHeadFontSize - 0.5).toFixed(1));
          thEls.forEach(th => { th.style.fontSize = `${fittedHeadFontSize}px`; });
        }
        await waitForLayout(iframeDoc.defaultView);
        const theadHtml = buildTheadHtml(fittedHeadFontSize);

        const hHeader = (probe.querySelector('[data-m="header"]') as HTMLElement).getBoundingClientRect().height;
        const hCont = (probe.querySelector('[data-m="cont"]') as HTMLElement).getBoundingClientRect().height;
        const hStats = (probe.querySelector('[data-m="stats"]') as HTMLElement).getBoundingClientRect().height;
        const hThead = (probe.querySelector('thead') as HTMLElement).getBoundingClientRect().height;
        const hDist = (probe.querySelector('[data-m="dist"]') as HTMLElement).getBoundingClientRect().height;
        const hSig = (probe.querySelector('[data-m="sig"]') as HTMLElement).getBoundingClientRect().height;
        const hFooter = (probe.querySelector('[data-m="footer"]') as HTMLElement).getBoundingClientRect().height;
        const rowHeights = Array.from(probe.querySelectorAll('[data-m="tbody"] > tr')).map(
          tr => (tr as HTMLElement).getBoundingClientRect().height
        );

        const chunks: string[][] = [];
        let rowIdx = 0;
        let isFirst = true;
        while (rowIdx < rowHtmls.length) {
          const topUsed = isFirst ? hHeader + hStats : hCont + 18;
          const avail = pageH - topUsed - hThead - hFooter - 12;
          let used = 0;
          const bucket: string[] = [];
          while (rowIdx < rowHtmls.length) {
            const rh = rowHeights[rowIdx] || 32;
            if (bucket.length > 0 && used + rh > avail) break;
            bucket.push(rowHtmls[rowIdx]);
            used += rh;
            rowIdx++;
          }
          chunks.push(bucket);
          isFirst = false;
        }
        if (chunks.length === 0) chunks.push([]);

        const lastChunkIdx = chunks.length - 1;
        const lastUsedHeight = chunks[lastChunkIdx].reduce((sum, _, idx) => {
          const globalIdx = rowHtmls.length - chunks[lastChunkIdx].length + idx;
          return sum + (rowHeights[globalIdx] || 32);
        }, 0);
        const lastTopUsed = lastChunkIdx === 0 ? hHeader + hStats : hCont + 18;
        const distAndSigFit = lastTopUsed + hThead + lastUsedHeight + hDist + hSig + hFooter <= pageH;

        const pagesSpec: Array<{ isFirst: boolean; rows: string[]; showDist: boolean; showSig: boolean }> = chunks.map((rows, idx) => ({
          isFirst: idx === 0,
          rows,
          showDist: idx === lastChunkIdx && distAndSigFit,
          showSig: idx === lastChunkIdx && distAndSigFit,
        }));

        if (!distAndSigFit) {
          pagesSpec.push({ isFirst: false, rows: [], showDist: true, showSig: true });
        }

        probe.remove();
        const pageEls: HTMLElement[] = pagesSpec.map((spec, idx) => {
          const el = iframeDoc.createElement('div');
          el.style.width = `${pageW}px`;
          el.style.height = `${pageH}px`;
          el.style.background = '#ffffff';
          el.style.display = 'flex';
          el.style.flexDirection = 'column';
          el.style.overflow = 'hidden';
          el.innerHTML = `
            ${spec.isFirst ? fullHeaderHtml : contHeaderHtml}
            ${spec.isFirst ? statsRowHtml : '<div style="height:18px;flex-shrink:0;"></div>'}
            ${spec.rows.length > 0 ? `
              <div style="padding:0 ${padX}px;">
                <table style="width:${innerW}px;">${colgroupHtml}${theadHtml}<tbody>${spec.rows.join('')}</tbody></table>
              </div>
            ` : ''}
            ${spec.showDist ? gradeDistHtml : ''}
            <div style="flex:1;"></div>
            ${spec.showSig ? sigHtml : ''}
            ${footerHtml(idx + 1)}
          `;
          return el;
        });

        await renderPagesToPdf(iframeDoc, pageEls, {
          orientation: 'landscape',
          format: useA3 ? 'a3' : 'a4',
          pageW,
          pageH,
          filename,
        });
      });
    } catch(err) {
      console.error(err);
      alert(t('exams.results.pdfGenFailed') || 'Failed to generate class result PDF. Please try again.');
    } finally {
      setGeneratingClassPDF(false);
    }
  };

  // ════════════════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════════════════
  return (
    <div className="modal-overlay animate-fade-in">
      <div className="modal-content" style={{ maxWidth: '72rem', height: '85vh', display: 'flex', flexDirection: 'column' }}>

        {/* ── Modal Header ── */}
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
              <FileText size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--foreground)' }}>{exam.exam_name}</h2>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--muted-foreground)' }}>
                {fmtDate(exam.start_date)} — {fmtDate(exam.end_date)}
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)', padding: '0.5rem', borderRadius: '0.5rem' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--muted)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
            <X size={24} />
          </button>
        </div>

        {/* ── Tabs ── */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '0 1.5rem', background: 'var(--background)' }}>
          {(['routine', 'results'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{
              padding: '1rem 1.5rem', border: 'none', background: 'transparent', fontWeight: 600, fontSize: '0.95rem', cursor: 'pointer',
              color:        activeTab === tab ? 'var(--primary)' : 'var(--muted-foreground)',
              borderBottom: activeTab === tab ? '2px solid var(--primary)' : '2px solid transparent',
              display: 'flex', alignItems: 'center', gap: '0.5rem', transition: 'all 0.2s',
            }}>
              {tab === 'routine' ? <Calendar size={18} /> : <Users size={18} />}
              {tab === 'routine' ? (t('exams.routine.tabRoutine') || 'Exam Routine') : (t('exams.routine.tabResults') || 'Manage Results')}
            </button>
          ))}
        </div>

        {/* ── Body ── */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, background: 'var(--background)' }}>

          {/* ════ Exam Routine Tab ════ */}
          {activeTab === 'routine' && (
            <div className="animate-fade-in">
              {(!exam.assignments || !exam.assignments.length) ? (
                <div style={{ padding: '4rem 0', textAlign: 'center', color: 'var(--muted-foreground)' }}>
                  <Calendar size={48} style={{ opacity: 0.2, margin: '0 auto 1rem' }} />
                  <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>{t('exams.routine.noRoutine') || 'No routine found'}</p>
                  <p>{t('exams.routine.noRoutineDesc') || 'There are no subjects assigned to this exam yet.'}</p>
                </div>
              ) : (
                <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '1rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead style={{ background: 'var(--glass-bg)', borderBottom: '1px solid var(--border)' }}>
                      <tr>
                        {[
                          t('exams.routine.thDate') || 'Date',
                          t('exams.routine.thClass') || 'Class',
                          t('exams.routine.thSubject') || 'Subject',
                          t('exams.routine.thExaminer') || 'Examiner',
                          t('exams.routine.thSyllabus') || 'Syllabus',
                        ].map(h => (
                          <th key={h} style={{ padding: '1rem', fontWeight: 600, fontSize: '0.85rem', color: 'var(--muted-foreground)' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {exam.assignments.slice().sort((a,b)=>new Date(a.date).getTime()-new Date(b.date).getTime()).map(a => (
                        <tr key={a.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '1rem', fontSize: '0.9rem', fontWeight: 500 }}>{fmtDate(a.date)}</td>
                          <td style={{ padding: '1rem', fontSize: '0.9rem' }}>{a.class?.name  || '—'}</td>
                          <td style={{ padding: '1rem', fontSize: '0.9rem', fontWeight: 500 }}>{a.subject?.name || '—'}</td>
                          <td style={{ padding: '1rem', fontSize: '0.9rem', color: 'var(--muted-foreground)' }}>{a.examiner?.name || '—'}</td>
                          <td style={{ padding: '1rem', fontSize: '0.85rem', color: 'var(--muted-foreground)' }}>{a.syllabus || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ════ Manage Results Tab ════ */}
          {activeTab === 'results' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

              {/* Filters */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', background: 'var(--card)', padding: '1.25rem', borderRadius: '1rem', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                    {t('exams.results.selectClass') || 'Select Class'}
                  </label>
                  <select className="input" value={selectedClassId} onChange={e => { setSelectedClassId(e.target.value); setMarksForm({}); }}>
                    <option value="">{t('exams.results.chooseClass') || '— Choose Class —'}</option>
                    {uniqueClasses.map(c => <option key={c.uuid} value={c.uuid}>{c.name}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                    {t('exams.results.selectSection') || 'Select Section'} {loadingSections && <Loader2 size={12} className="animate-spin inline" />}
                  </label>
                  <select className="input" value={selectedSectionId} onChange={e => { setSelectedSectionId(e.target.value); setMarksForm({}); }} disabled={!selectedClassId || loadingSections}>
                    <option value="">{t('exams.results.chooseSection') || '— Choose Section —'}</option>
                    {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                    {t('exams.results.selectSubject') || 'Select Subject'}
                  </label>
                  <select className="input" value={selectedSubjectId} onChange={e => { setSelectedSubjectId(e.target.value); setMarksForm({}); }} disabled={!selectedClassId}>
                    <option value="">{t('exams.results.chooseSubject') || '— Choose Subject —'}</option>
                    {classSubjects.map(s => <option key={s.uuid} value={s.uuid}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Students table */}
              <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '1rem', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {!selectedClassId || !selectedSectionId || !selectedSubjectId ? (
                  <div style={{ padding: '4rem 0', textAlign: 'center', color: 'var(--muted-foreground)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <Users size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                    <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>{t('exams.results.selectPromptTitle') || 'Select Class, Section and Subject'}</p>
                    <p>{t('exams.results.selectPromptDesc') || 'Choose all three filters above to view students and manage their results.'}</p>
                  </div>
                ) : loadingStudents ? (
                  <div style={{ padding: '4rem 0', textAlign: 'center', color: 'var(--muted-foreground)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <Loader2 size={32} className="animate-spin text-primary" style={{ marginBottom: '1rem' }} />
                    <p>{t('exams.results.loadingStudents') || 'Loading students…'}</p>
                  </div>
                ) : !students.length ? (
                  <div style={{ padding: '4rem 0', textAlign: 'center', color: 'var(--muted-foreground)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>{t('exams.results.noStudents') || 'No students found'}</p>
                    <p>{t('exams.results.noStudentsDesc') || 'There are no students enrolled in this section.'}</p>
                  </div>
                ) : (
                  <div style={{ overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--glass-bg)', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, zIndex: 10 }}>
                        <tr>
                          {[
                            t('exams.results.thRoll') || 'Roll No.',
                            t('exams.results.thName') || 'Student Name',
                            t('exams.results.thMarksObtained') || 'Marks Obtained',
                            t('exams.results.thTotalMarks') || 'Total Marks',
                            t('exams.results.thActions') || 'Actions',
                          ].map(h => (
                            <th key={h} style={{ padding: '1rem', fontWeight: 600, fontSize: '0.85rem', color: 'var(--muted-foreground)' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {students.map(st => (
                          <tr key={st.id} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '1rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--foreground)' }}>{rollLabel(st)}</td>
                            <td style={{ padding: '1rem', fontSize: '0.95rem', fontWeight: 500, color: 'var(--foreground)' }}>{studentLabel(st)}</td>
                            <td style={{ padding: '1rem' }}>
                              <input type="number" className="input"
                                style={{ width: 100, padding: '0.4rem 0.75rem', fontSize: '0.9rem', border: '1px solid var(--border)', borderRadius: '0.5rem', background: 'var(--background)' }}
                                placeholder="0"
                                value={marksForm[st.id]?.marksObtained ?? ''}
                                onChange={e => setMarksForm(p => ({ ...p, [st.id]: { ...p[st.id], marksObtained: e.target.value } }))} />
                            </td>
                            <td style={{ padding: '1rem' }}>
                              <input type="number" className="input"
                                style={{ width: 100, padding: '0.4rem 0.75rem', fontSize: '0.9rem', border: '1px solid var(--border)', borderRadius: '0.5rem', background: 'var(--background)' }}
                                placeholder="100"
                                value={marksForm[st.id]?.totalMarks ?? ''}
                                onChange={e => setMarksForm(p => ({ ...p, [st.id]: { ...p[st.id], totalMarks: e.target.value } }))} />
                            </td>
                            <td style={{ padding: '1rem' }}>
                              {/* View student result PDF — shows ALL classes */}
                              <button
                                onClick={() => generateStudentResultPDF(st)}
                                disabled={generatingStudentPDFId === st.id}
                                title="Download Student Result Card (all classes)"
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                                  padding: '0.4rem 0.85rem', fontSize: '0.82rem', fontWeight: 600,
                                  border: '1.5px solid var(--primary)', borderRadius: '0.5rem',
                                  background: 'transparent', color: 'var(--primary)',
                                  cursor: generatingStudentPDFId === st.id ? 'not-allowed' : 'pointer',
                                  opacity: generatingStudentPDFId === st.id ? 0.6 : 1,
                                  transition: 'background 0.18s, color 0.18s',
                                }}
                                onMouseEnter={e => { if (generatingStudentPDFId !== st.id) { e.currentTarget.style.background='var(--primary)'; e.currentTarget.style.color='white'; }}}
                                onMouseLeave={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.color='var(--primary)'; }}>
                                {generatingStudentPDFId === st.id
                                  ? <Loader2 size={13} className="animate-spin" />
                                  : <Download size={13} />}
                                {t('exams.results.viewResult') || 'View Result'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Sticky footer */}
                    <div style={{ padding: '1.25rem', borderTop: '1px solid var(--border)', background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', bottom: 0, zIndex: 10 }}>
                      {/* Class Result PDF */}
                      <button
                        onClick={generateClassResultPDF}
                        disabled={generatingClassPDF || !students.length}
                        title="Download ranked class result sheet (all subjects)"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                          padding: '0.6rem 1.25rem', fontSize: '0.88rem', fontWeight: 600,
                          border: '1.5px solid var(--primary)', borderRadius: '0.5rem',
                          background: 'transparent', color: 'var(--primary)',
                          cursor: generatingClassPDF || !students.length ? 'not-allowed' : 'pointer',
                          opacity: generatingClassPDF || !students.length ? 0.6 : 1,
                          transition: 'background 0.18s, color 0.18s',
                        }}
                        onMouseEnter={e => { if (!generatingClassPDF && students.length) { e.currentTarget.style.background='var(--primary)'; e.currentTarget.style.color='white'; }}}
                        onMouseLeave={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.color='var(--primary)'; }}>
                        {generatingClassPDF ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                        {t('exams.results.classResultPDF') || 'Class Result PDF'}
                      </button>

                      {/* Submit All Marks */}
                      <button
                        className="btn"
                        onClick={handleSaveAllMarks}
                        disabled={isSavingAll}
                        style={{ padding: '0.6rem 1.5rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '0.5rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: isSavingAll ? 'not-allowed' : 'pointer', opacity: isSavingAll ? 0.7 : 1 }}>
                        {isSavingAll && <Loader2 size={16} className="animate-spin" />}
                        {t('exams.results.submitAllMarks') || 'Submit All Marks'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
