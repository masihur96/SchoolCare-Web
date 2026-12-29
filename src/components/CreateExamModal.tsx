"use client";

import React, { useState, useEffect } from 'react';
import { X, Loader2, Check, AlertCircle, Plus, Trash2, Calendar } from 'lucide-react';
import { useLanguage } from '@/components/language-provider';

const API_BASE_URL = 'https://smart-school-backend-production.up.railway.app';
const getApiToken = () => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('accessToken') || localStorage.getItem('token') || '';
  }
  return '';
};

interface ClassEntity {
  id: string;
  name: string;
  schoolId?: string;
}

interface SubjectEntity {
  id: string;
  name: string;
  classId: string;
  code?: string;
}

interface TeacherEntity {
  id: string;
  name: string;
}

interface AssignmentInput {
  id: string | number;
  class_uid: string;
  subject_uid: string;
  examiner_uid: string;
  date: string;
  syllabus: string;
}

interface Exam {
  id: string;
  exam_name: string;
  description: string;
  start_date: string;
  end_date: string;
  isPublished: boolean;
  assignments: {
    id: string;
    class: { name: string; uuid: string };
    subject: { name: string; uuid: string };
    examiner: { name: string; uuid: string };
    date: string;
    syllabus: string;
  }[];
}

interface CreateExamModalProps {
  examToEdit?: Exam | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CreateExamModal({ examToEdit, onClose, onSuccess }: CreateExamModalProps) {
  const { t, language } = useLanguage();
  const [examName, setExamName] = useState(examToEdit?.exam_name || '');
  const [description, setDescription] = useState(examToEdit?.description || '');
  const [startDate, setStartDate] = useState(examToEdit?.start_date?.split('T')[0] || '');
  const [endDate, setEndDate] = useState(examToEdit?.end_date?.split('T')[0] || '');
  const [isPublished, setIsPublished] = useState(examToEdit?.isPublished || false);
  
  const [assignments, setAssignments] = useState<AssignmentInput[]>(
    examToEdit?.assignments && examToEdit.assignments.length > 0
      ? examToEdit.assignments.map(a => ({
          id: a.id,
          class_uid: a.class?.uuid || '',
          subject_uid: a.subject?.uuid || '',
          examiner_uid: a.examiner?.uuid || '',
          date: a.date?.split('T')[0] || '',
          syllabus: a.syllabus || ''
        }))
      : [{
          id: Date.now(),
          class_uid: '',
          subject_uid: '',
          examiner_uid: '',
          date: '',
          syllabus: ''
        }]
  );

  const [classes, setClasses] = useState<ClassEntity[]>([]);
  const [subjects, setSubjects] = useState<SubjectEntity[]>([]);
  const [teachers, setTeachers] = useState<TeacherEntity[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [affectedId, setAffectedId] = useState<string | null>(null);
  const [filterClass, setFilterClass] = useState<string>('all');

  const getUserSchoolId = () => {
    try {
      const payload = JSON.parse(atob(getApiToken().split('.')[1]));
      return payload.schoolId;
    } catch (e) {
      return null;
    }
  };

  const userSchoolId = getUserSchoolId();

  useEffect(() => {
    const fetchData = async () => {
      setLoadingData(true);
      try {
        const headers = {
          'accept': '*/*',
          'Authorization': `Bearer ${getApiToken()}`
        };
        
        const [classesRes, subjectsRes, teachersRes] = await Promise.all([
          fetch(`${API_BASE_URL}/admin/classes?schoolId=${userSchoolId}&limit=1000`, { headers }),
          fetch(`${API_BASE_URL}/admin/subjects?schoolId=${userSchoolId}&limit=1000`, { headers }),
          fetch(`${API_BASE_URL}/admin/users?role=teacher&limit=1000&schoolId=${userSchoolId}`, { headers })
        ]);
        
        const classesJson = await classesRes.json();
        const subjectsJson = await subjectsRes.json();
        const teachersJson = await teachersRes.json();
        
        let fetchedClasses = classesJson.data?.data || classesJson.data || classesJson || [];
        if (!Array.isArray(fetchedClasses)) fetchedClasses = [];
        if (userSchoolId) {
          fetchedClasses = fetchedClasses.filter((c: any) => c.schoolId === userSchoolId);
        }
        
        let fetchedSubjects = subjectsJson.data?.data || subjectsJson.data || subjectsJson || [];
        if (!Array.isArray(fetchedSubjects)) fetchedSubjects = [];
        
        let fetchedTeachers = teachersJson.data?.data || teachersJson.data || teachersJson || [];
        if (!Array.isArray(fetchedTeachers)) fetchedTeachers = [];
        
        setClasses(fetchedClasses);
        setSubjects(fetchedSubjects);
        setTeachers(fetchedTeachers);
      } catch (err) {
        console.error(err);
        setErrorMsg(t('exams.modal.loadFailed') || 'Failed to load classes, subjects, or teachers.');
      } finally {
        setLoadingData(false);
      }
    };
    
    if (userSchoolId) {
      fetchData();
    }
  }, [userSchoolId]);

  const formatNum = (n: number) => (language === 'bn' ? n.toLocaleString('bn-BD') : n.toString());

  const assignmentClassOptions = (() => {
    const counts = new Map<string, number>();
    assignments.forEach(a => {
      if (a.class_uid) {
        counts.set(a.class_uid, (counts.get(a.class_uid) || 0) + 1);
      }
    });
    const orderedIds = [
      ...classes.map(c => c.id).filter(id => counts.has(id)),
      ...Array.from(counts.keys()).filter(id => !classes.some(c => c.id === id)),
    ];
    return orderedIds.map(id => ({
      id,
      name:
        classes.find(c => c.id === id)?.name ||
        examToEdit?.assignments?.find(a => a.class?.uuid === id)?.class?.name ||
        id,
      count: counts.get(id) || 0,
    }));
  })();

  const activeFilterClass =
    filterClass === 'all' || assignmentClassOptions.some(c => c.id === filterClass)
      ? filterClass
      : 'all';

  const visibleAssignments =
    examToEdit && activeFilterClass !== 'all'
      ? assignments.filter(a => a.class_uid === activeFilterClass || !a.class_uid)
      : assignments;

  const handleAddAssignment = () => {
    setAssignments([...assignments, {
      id: Date.now(),
      class_uid: activeFilterClass !== 'all' ? activeFilterClass : '',
      subject_uid: '',
      examiner_uid: '',
      date: '',
      syllabus: ''
    }]);
  };

  const handleRemoveAssignment = (id: string | number) => {
    if (assignments.length === 1) return;
    setAssignments(assignments.filter(a => a.id !== id));
  };

  const updateAssignment = (id: string | number, field: keyof AssignmentInput, value: string) => {
    setAssignments(assignments.map(a => {
      if (a.id === id) {
        if (field === 'class_uid') {
          return { ...a, class_uid: value, subject_uid: '' };
        }
        return { ...a, [field]: value };
      }
      return a;
    }));
  };

  const handleSubmit = async () => {
    if (!examName || !startDate || !endDate) {
      setErrorMsg(t('exams.modal.fillRequired') || 'Please fill in exam name, start date, and end date.');
      return;
    }

    // Validate assignments
    for (let i = 0; i < assignments.length; i++) {
      const a = assignments[i];
      if (!a.class_uid || !a.subject_uid || !a.examiner_uid || !a.date) {
        if (examToEdit && activeFilterClass !== 'all' && a.class_uid && a.class_uid !== activeFilterClass) {
          setFilterClass('all');
        }
        const numStr = language === 'bn' ? (i + 1).toLocaleString('bn-BD') : (i + 1).toString();
        setErrorMsg((t('exams.modal.fillAssignment') || 'Please fill in all required fields for assignment #{num}').replace('{num}', numStr));
        return;
      }
    }
    
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');
    setAffectedId(null);
    
    try {
      const payload = {
        exam_name: examName,
        description: description,
        start_date: startDate,
        end_date: endDate,
        isPublished: isPublished,
        assignments: assignments.map(a => {
          const payloadAssignment: any = {
            class_uid: a.class_uid,
            subject_uid: a.subject_uid,
            examiner_uid: a.examiner_uid,
            date: a.date,
            syllabus: a.syllabus || ''
          };
          if (examToEdit && typeof a.id === 'string') {
            payloadAssignment.id = a.id;
          }
          return payloadAssignment;
        })
      };

      const url = examToEdit 
        ? `${API_BASE_URL}/admin/exams/${examToEdit.id}`
        : `${API_BASE_URL}/admin/exams`;

      const res = await fetch(url, {
        method: examToEdit ? 'PUT' : 'POST',
        headers: {
          'accept': '*/*',
          'Authorization': `Bearer ${getApiToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      
      const json = await res.json();
      
      if (!res.ok) {
        throw new Error(json.message || `Failed to ${examToEdit ? 'update' : 'create'} exam`);
      }
      
      setSuccessMsg(examToEdit ? (t('exams.modal.successUpdated') || 'Exam updated successfully!') : (t('exams.modal.successCreated') || 'Exam created successfully!'));
      setTimeout(() => {
        onSuccess();
      }, 1500);
      
    } catch (err: any) {
      console.error(err);
      let errorText = err.message || 'An error occurred during submission.';
      if (Array.isArray(err.message)) {
          errorText = err.message.join(', ');
      }
      const uuidMatch = errorText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      const matchedId = uuidMatch ? uuidMatch[0] : null;
      setAffectedId(matchedId);
      if (examToEdit && matchedId && activeFilterClass !== 'all') {
        const isHidden = assignments.some(
          a =>
            a.class_uid !== activeFilterClass &&
            Boolean(a.class_uid) &&
            (a.class_uid === matchedId || a.subject_uid === matchedId || a.examiner_uid === matchedId || String(a.id) === matchedId)
        );
        if (isHidden) setFilterClass('all');
      }
      setErrorMsg(errorText);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay animate-fade-in">
      <div className="modal-content" style={{ maxWidth: '64rem' }}>
        
        {/* Header */}
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
              <Calendar size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--foreground)' }}>
                {examToEdit ? (t('exams.modal.editTitle') || 'Edit Exam') : (t('exams.modal.createTitle') || 'Create New Exam')}
              </h2>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--muted-foreground)' }}>
                {examToEdit ? (t('exams.modal.editSubtitle') || 'Update exam details and routines.') : (t('exams.modal.createSubtitle') || 'Set up exam details and attach class/subject routines.')}
              </p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)', padding: '0.5rem', borderRadius: '0.5rem', transition: 'background 0.2s' }} onMouseEnter={e => e.currentTarget.style.background='var(--muted)'} onMouseLeave={e => e.currentTarget.style.background='transparent'}>
            <X size={24} />
          </button>
        </div>
        
        {/* Body */}
        <div style={{ padding: '2rem', overflowY: 'auto', flex: 1 }}>
          {errorMsg && (
            <div style={{ padding: '1rem', background: 'var(--destructive)', color: 'white', borderRadius: '0.5rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={18} /> {errorMsg}
            </div>
          )}
          
          {successMsg && (
            <div style={{ padding: '1rem', background: 'var(--success)', color: 'white', borderRadius: '0.5rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Check size={18} /> {successMsg}
            </div>
          )}

          {loadingData ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4rem 0', gap: '1rem' }}>
              <Loader2 size={32} className="text-primary" style={{ animation: 'spin 1s linear infinite' }} />
              <p style={{ color: 'var(--muted-foreground)' }}>{t('exams.modal.loadingData') || 'Loading form data...'}</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              
              {/* Main Exam Info */}
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--foreground)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '50%', background: 'var(--primary)', color: 'white', fontSize: '0.75rem' }}>
                    {language === 'bn' ? (1).toLocaleString('bn-BD') : 1}
                  </span>
                  {t('exams.modal.step1') || 'Exam Details'}
                </h3>
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.25rem', background: 'var(--card)', padding: '1.5rem', borderRadius: '1rem', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', gridColumn: '1 / -1' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                      {t('exams.modal.examName') || 'Exam Name'} *
                    </label>
                    <input type="text" className="input" value={examName} onChange={(e) => setExamName(e.target.value)} placeholder={t('exams.modal.examNamePlaceholder') || 'e.g. Mid-Term Exam 2026'} />
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', gridColumn: '1 / -1' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                      {t('exams.modal.description') || 'Description'}
                    </label>
                    <textarea className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('exams.modal.descriptionPlaceholder') || 'Briefly describe this exam...'} style={{ minHeight: '80px', padding: '0.75rem' }} />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                      {t('exams.modal.startDate') || 'Start Date'} *
                    </label>
                    <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--foreground)' }}>
                      {t('exams.modal.endDate') || 'End Date'} *
                    </label>
                    <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', gridColumn: '1 / -1', marginTop: '0.5rem' }}>
                    <input type="checkbox" id="isPublished" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }} />
                    <label htmlFor="isPublished" style={{ fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>
                      {t('exams.modal.publishImmediately') || 'Publish Immediately (Visible to students/teachers)'}
                    </label>
                  </div>
                </div>
              </div>

              {/* Assignments Section */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: 'var(--foreground)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', borderRadius: '50%', background: 'var(--accent)', color: 'white', fontSize: '0.75rem' }}>
                      {language === 'bn' ? (2).toLocaleString('bn-BD') : 2}
                    </span>
                    {t('exams.modal.step2') || 'Assignments & Routines'}
                  </h3>
                  <button onClick={handleAddAssignment} className="btn" style={{ background: 'rgba(var(--primary-rgb), 0.1)', color: 'var(--primary)', border: '1px solid var(--primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', padding: '0.4rem 0.75rem' }}>
                    <Plus size={16} /> <span>{t('exams.modal.addClass') || 'Add Class'}</span>
                  </button>
                </div>

                {examToEdit && (
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', padding: '0.75rem 1rem', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '0.75rem' }}>
                    <label htmlFor="edit-exam-class-filter" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>
                      {t('exams.filterByClass') || 'Filter by Class'}
                    </label>
                    <select
                      id="edit-exam-class-filter"
                      className="input"
                      value={activeFilterClass}
                      onChange={(e) => setFilterClass(e.target.value)}
                      style={{ height: '36px', fontSize: '0.85rem', padding: '0.35rem 0.65rem', maxWidth: '240px' }}
                    >
                      <option value="all">
                        {t('exams.allClasses') || 'All Classes'} ({formatNum(assignments.length)})
                      </option>
                      {assignmentClassOptions.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatNum(c.count)})
                        </option>
                      ))}
                    </select>
                    {activeFilterClass !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setFilterClass('all')}
                        className="btn"
                        style={{ height: '36px', padding: '0 0.65rem', fontSize: '0.8rem', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--muted-foreground)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                      >
                        <X size={14} />
                        <span>{t('exams.allClasses') || 'All Classes'}</span>
                      </button>
                    )}
                    <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>
                      {formatNum(visibleAssignments.length)} / {formatNum(assignments.length)}
                    </span>
                  </div>
                )}
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {visibleAssignments.map((assignment, index) => {
                    const isSubjectMissing = !loadingData && subjects.length > 0 && Boolean(assignment.subject_uid) && !subjects.some(s => s.id === assignment.subject_uid);
                    const isClassAffected = Boolean(affectedId && assignment.class_uid === affectedId);
                    const isSubjectAffected = isSubjectMissing || Boolean(affectedId && assignment.subject_uid === affectedId);
                    const isExaminerAffected = Boolean(affectedId && assignment.examiner_uid === affectedId);
                    const isRowAffected = isSubjectAffected || isClassAffected || isExaminerAffected || Boolean(affectedId && String(assignment.id) === affectedId);

                    return (
                    <div key={assignment.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr) auto', gap: '1rem', alignItems: 'end', background: isRowAffected ? 'rgba(239, 68, 68, 0.08)' : 'var(--glass-bg)', padding: '1rem', borderRadius: '0.75rem', border: isRowAffected ? '2px solid var(--destructive)' : '1px solid var(--border)' }}>
                      {isRowAffected && (
                        <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--destructive)', fontSize: '0.78rem', fontWeight: 600 }}>
                          <AlertCircle size={14} />
                          <span>
                            {isSubjectAffected
                              ? `Affected item: Subject not found (${assignment.subject_uid})`
                              : `Affected item (${affectedId})`}
                          </span>
                        </div>
                      )}
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: isClassAffected ? 'var(--destructive)' : 'var(--muted-foreground)' }}>
                          {t('exams.modal.class') || 'Class'} *
                        </label>
                        <select className="input" value={assignment.class_uid} onChange={(e) => updateAssignment(assignment.id, 'class_uid', e.target.value)} style={{ padding: '0.5rem', height: '38px', fontSize: '0.85rem', ...(isClassAffected ? { borderColor: 'var(--destructive)' } : {}) }}>
                          <option value="">{t('exams.modal.selectClass') || 'Select Class'}</option>
                          {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: isSubjectAffected ? 'var(--destructive)' : 'var(--muted-foreground)' }}>
                          {t('exams.modal.subject') || 'Subject'} *
                        </label>
                        <select className="input" value={assignment.subject_uid} onChange={(e) => updateAssignment(assignment.id, 'subject_uid', e.target.value)} style={{ padding: '0.5rem', height: '38px', fontSize: '0.85rem', ...(isSubjectAffected ? { borderColor: 'var(--destructive)' } : {}) }} disabled={!assignment.class_uid}>
                          <option value="">{t('exams.modal.selectSubject') || 'Select Subject'}</option>
                          {subjects.filter(s => s.classId === assignment.class_uid).map(s => <option key={s.id} value={s.id}>{s.name} {s.code ? `(${s.code})` : ''}</option>)}
                        </select>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: isExaminerAffected ? 'var(--destructive)' : 'var(--muted-foreground)' }}>
                          {t('exams.modal.examiner') || 'Examiner'} *
                        </label>
                        <select className="input" value={assignment.examiner_uid} onChange={(e) => updateAssignment(assignment.id, 'examiner_uid', e.target.value)} style={{ padding: '0.5rem', height: '38px', fontSize: '0.85rem', ...(isExaminerAffected ? { borderColor: 'var(--destructive)' } : {}) }}>
                          <option value="">{t('exams.modal.selectTeacher') || 'Select Teacher'}</option>
                          {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--muted-foreground)' }}>
                          {t('exams.modal.examDate') || 'Exam Date'} *
                        </label>
                        <input type="date" className="input" value={assignment.date} onChange={(e) => updateAssignment(assignment.id, 'date', e.target.value)} style={{ padding: '0.5rem', height: '38px', fontSize: '0.85rem' }} />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--muted-foreground)' }}>
                          {t('exams.modal.syllabus') || 'Syllabus'}
                        </label>
                        <input type="text" className="input" value={assignment.syllabus} onChange={(e) => updateAssignment(assignment.id, 'syllabus', e.target.value)} placeholder={t('exams.modal.syllabusPlaceholder') || 'e.g. Chapter 1-5'} style={{ padding: '0.5rem', height: '38px', fontSize: '0.85rem' }} />
                      </div>

                      <div style={{ paddingBottom: '2px' }}>
                        <button 
                          onClick={() => handleRemoveAssignment(assignment.id)} 
                          className="btn" 
                          disabled={assignments.length === 1}
                          style={{ width: '38px', height: '38px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: assignments.length === 1 ? 'var(--muted)' : 'rgba(239, 68, 68, 0.1)', color: assignments.length === 1 ? 'var(--muted-foreground)' : 'var(--destructive)', border: 'none' }}
                          title={t('exams.modal.removeAssignment') || 'Remove assignment'}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* Footer */}
        <div style={{ padding: '1.5rem', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', background: 'var(--glass-bg)' }}>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <button className="btn" onClick={onClose} disabled={submitting} style={{ border: '1px solid var(--border)', background: 'transparent' }}>
              {t('exams.modal.cancel') || 'Cancel'}
            </button>
            <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting || loadingData} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {submitting ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
              {submitting ? (t('exams.modal.saving') || 'Saving...') : examToEdit ? (t('exams.modal.saveUpdate') || 'Update Exam') : (t('exams.modal.saveCreate') || 'Create Exam')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
