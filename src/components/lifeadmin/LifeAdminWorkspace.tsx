import React, { useState, useEffect } from 'react';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useAuthStore } from '@/stores/authStore';
import { SectionHero } from '@/components/layout/SectionHero';
import {
  FileText,
  AlertTriangle,
  Plus,
  Trash2,
  Pencil,
  ShieldCheck,
  Calendar,
  HeartHandshake,
  Phone,
  Copy,
  Check,
  CheckCircle2,
  Circle,
  X,
  FileCheck,
  ShieldAlert,
  Upload,
  Eye,
  Download,
  FileSpreadsheet,
  File as FileIcon,
  Car,
  Home,
  Receipt,
  CreditCard,
  Briefcase,
  HeartPulse,
  Clock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import { SuperAdminDashboard } from '@/components/admin/SuperAdminDashboard';
import { BottomSheetDrawer } from '@/components/ui/BottomSheetDrawer';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { STAGGER_CONTAINER, FADE_SLIDE_UP } from '@/utils/motionPresets';
import { DocumentItem } from '@/types/lifeos';

export const LifeAdminWorkspace: React.FC = () => {
  const {
    documents,
    addDocument,
    updateDocument,
    deleteDocument,
    emergencyInfo,
    saveEmergencyInfo,
    adminChecklists,
    addChecklist,
    updateChecklist,
    toggleChecklist,
    deleteChecklist,
  } = useLifeOSStore();

  // Active Sub-Tab: 'VAULT' | 'EMERGENCY' | 'CHECKLISTS' | 'SUPER_ADMIN'
  const [activeTab, setActiveTab] = useState<'VAULT' | 'EMERGENCY' | 'CHECKLISTS' | 'SUPER_ADMIN'>('VAULT');

  // Modals & Forms
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);
  const [editingChkId, setEditingChkId] = useState<string | null>(null);
  const [isEmergencyEditOpen, setIsEmergencyEditOpen] = useState(false);
  const [filterDocCategory, setFilterDocCategory] = useState<string>('ALL');

  // Modal dismiss & back button synchronization hooks
  useModalDismiss(isDocModalOpen, () => setIsDocModalOpen(false), 'add-doc');
  useModalDismiss(isChecklistModalOpen, () => setIsChecklistModalOpen(false), 'add-checklist');
  useModalDismiss(isEmergencyEditOpen, () => setIsEmergencyEditOpen(false), 'emergency-profile');

  // Document Form
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<'ID_CARD' | 'INSURANCE' | 'PROPERTY' | 'VEHICLE' | 'TAX_RECORD'>('ID_CARD');
  const [docNumber, setDocNumber] = useState('');
  const [docExpiry, setDocExpiry] = useState('2030-01-01');
  const [docAuthority, setDocAuthority] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docFileName, setDocFileName] = useState<string | undefined>(undefined);
  const [docMimeType, setDocMimeType] = useState<string | undefined>(undefined);
  const [docFileSizeBytes, setDocFileSizeBytes] = useState<number | undefined>(undefined);
  const [docFileDataUrl, setDocFileDataUrl] = useState<string | undefined>(undefined);
  const [docFileError, setDocFileError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  useModalDismiss(!!previewDoc, () => setPreviewDoc(null), 'vault-doc-preview');

  // Checklist Form
  const [chkTitle, setChkTitle] = useState('');
  const [chkFreq, setChkFreq] = useState<'ANNUAL' | 'BIANNUAL' | 'QUARTERLY' | 'MONTHLY'>('ANNUAL');
  const [chkDueDate, setChkDueDate] = useState('2027-03-31');
  const [chkCat, setChkCat] = useState('TAX');

  // Emergency Form State - Empty defaults for clean user isolation
  const [emBlood, setEmBlood] = useState(emergencyInfo?.bloodGroup || '');
  const [emAllergies, setEmAllergies] = useState(emergencyInfo?.allergies || '');
  const [emConditions, setEmConditions] = useState(emergencyInfo?.medicalConditions || '');
  const [emPrimName, setEmPrimName] = useState(emergencyInfo?.primaryContactName || '');
  const [emPrimPhone, setEmPrimPhone] = useState(emergencyInfo?.primaryContactPhone || '');
  const [emPrimRel, setEmPrimRel] = useState(emergencyInfo?.primaryContactRelation || '');
  const [emSecName, setEmSecName] = useState(emergencyInfo?.secondaryContactName || '');
  const [emSecPhone, setEmSecPhone] = useState(emergencyInfo?.secondaryContactPhone || '');
  const [emPhysician, setEmPhysician] = useState(emergencyInfo?.physicianName || '');
  const [emPhysicianPhone, setEmPhysicianPhone] = useState(emergencyInfo?.physicianPhone || '');
  const [emTpa, setEmTpa] = useState(emergencyInfo?.tpaHelpline || '');
  const [emNotes, setEmNotes] = useState(emergencyInfo?.notes || '');

  // Synchronize state when store updates or resets
  useEffect(() => {
    setEmBlood(emergencyInfo?.bloodGroup || '');
    setEmAllergies(emergencyInfo?.allergies || '');
    setEmConditions(emergencyInfo?.medicalConditions || '');
    setEmPrimName(emergencyInfo?.primaryContactName || '');
    setEmPrimPhone(emergencyInfo?.primaryContactPhone || '');
    setEmPrimRel(emergencyInfo?.primaryContactRelation || '');
    setEmSecName(emergencyInfo?.secondaryContactName || '');
    setEmSecPhone(emergencyInfo?.secondaryContactPhone || '');
    setEmPhysician(emergencyInfo?.physicianName || '');
    setEmPhysicianPhone(emergencyInfo?.physicianPhone || '');
    setEmTpa(emergencyInfo?.tpaHelpline || '');
    setEmNotes(emergencyInfo?.notes || '');
  }, [emergencyInfo]);

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const expiringSoonCount = documents.filter((d) => d.status === 'EXPIRING_SOON').length;

  const filteredDocs = documents.filter(
    (d) => filterDocCategory === 'ALL' || d.category === filterDocCategory
  );

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const decodeTextFromDataUrl = (dataUrl?: string) => {
    if (!dataUrl) return '';
    try {
      const base64 = dataUrl.split(',')[1];
      if (!base64) return '';
      return atob(base64);
    } catch {
      return '';
    }
  };

  const clearDocAttachment = () => {
    setDocFileName(undefined);
    setDocMimeType(undefined);
    setDocFileSizeBytes(undefined);
    setDocFileDataUrl(undefined);
    setDocFileError(null);
  };

  const handleDocFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileError(null);

    if (file.size > 3 * 1024 * 1024) {
      setDocFileError('File exceeds 3 MB limit for encrypted local vault storage.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      if (!result) {
        setDocFileError('Could not read file contents.');
        return;
      }
      setDocFileName(file.name);
      setDocMimeType(file.type || 'application/octet-stream');
      setDocFileSizeBytes(file.size);
      setDocFileDataUrl(result);
      if (!docTitle.trim()) {
        setDocTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
      }
    };
    reader.onerror = () => setDocFileError('Failed to read selected file.');
    reader.readAsDataURL(file);
  };

  const handleDownloadDoc = (doc: DocumentItem) => {
    if (!doc.fileDataUrl) return;
    const link = document.createElement('a');
    link.href = doc.fileDataUrl;
    link.download = doc.fileName || `${doc.title.replace(/\s+/g, '_')}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenEditDocument = (doc: DocumentItem) => {
    setEditingDocId(doc.id);
    setDocTitle(doc.title);
    setDocCategory(doc.category);
    setDocNumber(doc.documentNumber);
    setDocExpiry(doc.expiryDate || '');
    setDocAuthority(doc.authority || '');
    setDocNotes(doc.notes || '');
    setDocFileName(doc.fileName);
    setDocMimeType(doc.mimeType);
    setDocFileSizeBytes(doc.fileSizeBytes);
    setDocFileDataUrl(doc.fileDataUrl);
    setDocFileError(null);
    setIsDocModalOpen(true);
  };

  const handleCreateDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docNumber.trim()) return;

    const docPayload = {
      title: docTitle.trim(),
      category: docCategory,
      documentNumber: docNumber.trim(),
      expiryDate: docExpiry || undefined,
      status: 'ACTIVE' as const,
      authority: docAuthority.trim() || 'Official Issuing Authority',
      notes: docNotes.trim() || undefined,
      fileName: docFileName,
      mimeType: docMimeType,
      fileSizeBytes: docFileSizeBytes,
      fileDataUrl: docFileDataUrl,
    };

    if (editingDocId) {
      updateDocument(editingDocId, docPayload);
      showToast(`Document "${docTitle.trim()}" updated successfully!`);
    } else {
      addDocument(docPayload);
      showToast(`Document "${docTitle.trim()}" vaulted securely!`);
    }

    setDocTitle('');
    setDocNumber('');
    setDocNotes('');
    clearDocAttachment();
    setEditingDocId(null);
    setIsDocModalOpen(false);
  };

  const handleQuickAddDocTemplate = (template: {
    title: string;
    category: 'ID_CARD' | 'INSURANCE' | 'PROPERTY' | 'VEHICLE' | 'TAX_RECORD';
    documentNumber: string;
    authority: string;
    yearsExpiry: number;
    notes: string;
  }) => {
    const exp = new Date();
    exp.setFullYear(exp.getFullYear() + template.yearsExpiry);
    const expiryDateStr = exp.toISOString().split('T')[0];

    addDocument({
      title: template.title,
      category: template.category,
      documentNumber: template.documentNumber,
      expiryDate: expiryDateStr,
      status: 'ACTIVE',
      authority: template.authority,
      notes: template.notes,
    });
    showToast(`Template added: ${template.title}`);
  };

  const handleOpenEditChecklist = (chk: any) => {
    setEditingChkId(chk.id);
    setChkTitle(chk.title);
    setChkFreq(chk.frequency);
    setChkDueDate(chk.dueDate);
    setChkCat(chk.category);
    setIsChecklistModalOpen(true);
  };

  const handleCreateChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chkTitle.trim() || !chkDueDate) return;

    const chkPayload = {
      title: chkTitle.trim(),
      frequency: chkFreq,
      dueDate: chkDueDate,
      category: chkCat,
    };

    if (editingChkId) {
      updateChecklist(editingChkId, chkPayload);
      showToast(`Checklist item "${chkTitle.trim()}" updated!`);
    } else {
      addChecklist(chkPayload);
      showToast(`Recurring item "${chkTitle.trim()}" added to administrative tracker!`);
    }

    setChkTitle('');
    setEditingChkId(null);
    setIsChecklistModalOpen(false);
  };

  const handleSaveEmergency = (e: React.FormEvent) => {
    e.preventDefault();
    saveEmergencyInfo({
      bloodGroup: emBlood,
      allergies: emAllergies,
      medicalConditions: emConditions,
      primaryContactName: emPrimName,
      primaryContactPhone: emPrimPhone,
      primaryContactRelation: emPrimRel,
      secondaryContactName: emSecName,
      secondaryContactPhone: emSecPhone,
      physicianName: emPhysician,
      physicianPhone: emPhysicianPhone,
      tpaHelpline: emTpa,
      notes: emNotes,
    });
    setIsEmergencyEditOpen(false);
    showToast('Emergency medical profile updated and saved to database!');
  };

  const user = useAuthStore((s) => s.user);

  const handleCopyEmergencySummary = () => {
    const summary = `🚨 EMERGENCY MEDICAL SUMMARY 🚨
Name: ${user?.fullName || 'User'}
Blood Group: ${emBlood || 'Not specified'}
Allergies: ${emAllergies || 'None reported'}
Medical Conditions: ${emConditions || 'None reported'}
Primary Contact: ${emPrimName || 'None configured'} ${emPrimRel ? `(${emPrimRel})` : ''} - ${emPrimPhone || 'N/A'}
Secondary Contact: ${emSecName || 'None configured'} - ${emSecPhone || 'N/A'}
Physician: ${emPhysician || 'None configured'} - ${emPhysicianPhone || 'N/A'}
24x7 TPA Helpline: ${emTpa || 'N/A'}
Notes: ${emNotes || 'None'}`;

    navigator.clipboard.writeText(summary);
    showToast('Emergency summary copied to clipboard! 📋');
  };

  const scrollToSection = (id: string) => {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        const headerOffset = 130;
        const elementPosition = el.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({
          top: Math.max(0, offsetPosition),
          behavior: 'smooth',
        });
      }
    }, 150);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 right-5 z-50 bg-[#17365d] text-white px-4 py-2.5 rounded-xl shadow-lg border border-slate-700 flex items-center gap-2 text-xs font-bold"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. Amber Hero Banner */}
      <SectionHero
        section="lifeadmin"
        onPrimaryAction={() => {
          setEditingDocId(null);
          setDocTitle('');
          setDocNumber('');
          setDocNotes('');
          setIsDocModalOpen(true);
        }}
        primaryActionLabel="+ Add a Document"
        onSecondaryAction={() => {
          setActiveTab('EMERGENCY');
          scrollToSection('emergency-card-section');
        }}
        secondaryActionLabel="View Emergency Card"
      />

      {/* 2. Top 4 Life Admin Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Vaulted Docs</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#fff0df] text-[#b27635] flex items-center justify-center shrink-0">
              <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {documents.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#6f7c91] mt-0.5 font-medium truncate">Encrypted vault</div>
        </article>

        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Renewals</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {expiringSoonCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-rose-600 mt-0.5 font-bold truncate">Within 60 days</div>
        </article>

        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Emergency</span>
            <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${
              emergencyInfo && (emergencyInfo.bloodGroup || emergencyInfo.primaryContactName)
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-slate-100 text-slate-400'
            }`}>
              <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {emergencyInfo && (emergencyInfo.bloodGroup || emergencyInfo.primaryContactName) ? '100%' : '0%'}
          </div>
          <div className={`text-[10px] sm:text-[11px] mt-0.5 font-bold truncate ${
            emergencyInfo && (emergencyInfo.bloodGroup || emergencyInfo.primaryContactName)
              ? 'text-emerald-600'
              : 'text-slate-400'
          }`}>
            {emergencyInfo && (emergencyInfo.bloodGroup || emergencyInfo.primaryContactName)
              ? 'Contacts active'
              : 'Not configured'}
          </div>
        </article>

        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Checklists</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {adminChecklists.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-blue-600 mt-0.5 font-bold truncate">Recurring tasks</div>
        </article>
      </div>

      {/* 3. Sub-Tab Navigation */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 border-b border-[#e4e9f1] pb-2.5 text-xs font-bold w-full">
        <button
          onClick={() => setActiveTab('VAULT')}
          className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 ${
            activeTab === 'VAULT'
              ? 'bg-[#b27635] text-white shadow-xs'
              : 'text-[#6f7c91] hover:text-[#243047] hover:bg-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Encrypted Vault ({documents.length})</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('EMERGENCY');
            scrollToSection('emergency-card-section');
          }}
          className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 ${
            activeTab === 'EMERGENCY'
              ? 'bg-[#b27635] text-white shadow-xs'
              : 'text-[#6f7c91] hover:text-[#243047] hover:bg-white'
          }`}
        >
          <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Emergency Card</span>
        </button>
        <button
          onClick={() => setActiveTab('CHECKLISTS')}
          className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 ${
            activeTab === 'CHECKLISTS'
              ? 'bg-[#b27635] text-white shadow-xs'
              : 'text-[#6f7c91] hover:text-[#243047] hover:bg-white'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Checklists ({adminChecklists.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('SUPER_ADMIN')}
          className={`px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'SUPER_ADMIN'
              ? 'bg-[#17365d] text-white shadow-xs'
              : 'text-[#6f7c91] hover:text-[#243047] hover:bg-white'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
          <span>Super Admin Command Hub</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* SUBTAB 1: ENCRYPTED DOCUMENT VAULT                       */}
      {/* ======================================================== */}
      {activeTab === 'VAULT' && (
        <section className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#e4e9f1] gap-3">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
                Document Vault & Expiry Reminders
              </h3>
              <p className="text-xs text-[#6f7c91]">
                Passports, vehicle titles, property agreements, and insurance policies with expiry tracking
              </p>
            </div>
            <button
              onClick={() => {
                setEditingDocId(null);
                setDocTitle('');
                setDocNumber('');
                setDocNotes('');
                setIsDocModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white text-xs font-bold transition-all shadow-md shadow-[#b27635]/20 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Vault Document</span>
            </button>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pb-1 text-[11px] font-bold">
            {['ALL', 'ID_CARD', 'INSURANCE', 'PROPERTY', 'VEHICLE', 'TAX_RECORD'].map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterDocCategory(cat)}
                className={`px-3 py-1.5 rounded-full transition-all cursor-pointer ${
                  filterDocCategory === cat
                    ? 'bg-[#17365d] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                {cat === 'ALL' ? 'All Documents' : cat.replace('_', ' ')}
              </button>
            ))}
          </div>

          {filteredDocs.length === 0 ? (
            documents.length === 0 ? (
              <div className="p-8 sm:p-12 text-center bg-slate-50/50 rounded-3xl border border-dashed border-slate-300 space-y-6">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-[#b27635] flex items-center justify-center mx-auto border border-amber-200">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-extrabold text-slate-900">Your Document Vault is Empty</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    Safeguard critical identification cards, vehicle titles, property agreements, and insurance policies with expiry tracking.
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      setEditingDocId(null);
                      setDocTitle('');
                      setDocNumber('');
                      setDocNotes('');
                      setIsDocModalOpen(true);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white text-xs font-bold transition-all shadow-md shadow-[#b27635]/20 cursor-pointer flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Vault First Document</span>
                  </button>
                </div>

                {/* 1-Click Starter Templates */}
                <div className="pt-4 border-t border-slate-200 max-w-2xl mx-auto">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3 text-center">
                    Or initialize with 1-click official document templates
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                    <button
                      onClick={() =>
                        handleQuickAddDocTemplate({
                          title: 'National Passport',
                          category: 'ID_CARD',
                          documentNumber: 'Z1234567',
                          authority: 'Passport Seva / Govt of India',
                          yearsExpiry: 10,
                          notes: 'Primary international travel identity document.',
                        })
                      }
                      className="p-3.5 rounded-2xl border border-blue-200 bg-blue-50/50 hover:bg-blue-50 hover:border-blue-400 transition-all text-left group cursor-pointer shadow-2xs"
                    >
                      <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between">
                        <span>📘 Passport</span>
                        <span className="text-[10px] text-blue-700 font-bold group-hover:translate-x-0.5 transition-transform">+ Add</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">ID Card • 10-Yr Validity</div>
                    </button>

                    <button
                      onClick={() =>
                        handleQuickAddDocTemplate({
                          title: 'Motor Vehicle Driving License',
                          category: 'VEHICLE',
                          documentNumber: 'DL-04202300098',
                          authority: 'Regional Transport Office (RTO)',
                          yearsExpiry: 15,
                          notes: 'Permanent non-transport & transport vehicle permit.',
                        })
                      }
                      className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 hover:border-amber-400 transition-all text-left group cursor-pointer shadow-2xs"
                    >
                      <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between">
                        <span>🚗 Driving License</span>
                        <span className="text-[10px] text-amber-700 font-bold group-hover:translate-x-0.5 transition-transform">+ Add</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">Vehicle • 15-Yr Validity</div>
                    </button>

                    <button
                      onClick={() =>
                        handleQuickAddDocTemplate({
                          title: 'Comprehensive Health Floater Policy',
                          category: 'INSURANCE',
                          documentNumber: 'POL-HLT-998822',
                          authority: 'HDFC ERGO / Star Health',
                          yearsExpiry: 1,
                          notes: 'Family cashless hospitalization health policy card.',
                        })
                      }
                      className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 hover:border-emerald-400 transition-all text-left group cursor-pointer shadow-2xs"
                    >
                      <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between">
                        <span>🏥 Health Insurance</span>
                        <span className="text-[10px] text-emerald-700 font-bold group-hover:translate-x-0.5 transition-transform">+ Add</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">Insurance • Annual Renewal</div>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200">
                <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <h4 className="text-xs font-extrabold text-slate-700">
                  No documents found under category &quot;{filterDocCategory.replace('_', ' ')}&quot;
                </h4>
                <button
                  onClick={() => setFilterDocCategory('ALL')}
                  className="mt-3 px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-all cursor-pointer"
                >
                  Show All Documents ({documents.length})
                </button>
              </div>
            )
          ) : (
            <motion.div
              variants={STAGGER_CONTAINER}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {filteredDocs.map((doc) => {
                const isImage = doc.mimeType?.startsWith('image/') && !!doc.fileDataUrl;
                const isPdf = doc.mimeType === 'application/pdf' || doc.fileName?.toLowerCase().endsWith('.pdf');
                const isSpreadsheet = doc.fileName?.toLowerCase().endsWith('.csv') || doc.mimeType?.includes('csv');
                const fileExt = doc.fileName?.split('.').pop()?.toUpperCase() || '';

                return (
                  <motion.div
                    key={doc.id}
                    variants={FADE_SLIDE_UP}
                    whileHover={{ y: -3 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    className="group rounded-2xl border border-[#e4e9f1] bg-white shadow-xs hover:shadow-md hover:border-[#b27635]/40 transition-shadow overflow-hidden flex flex-col justify-between"
                  >
                    {/* Visual File Preview Header */}
                    {doc.fileDataUrl ? (
                      <div
                        onClick={() => setPreviewDoc(doc)}
                        className="relative h-36 bg-slate-100 border-b border-[#e4e9f1] overflow-hidden cursor-pointer flex items-center justify-center"
                      >
                        {isImage ? (
                          <img
                            src={doc.fileDataUrl}
                            alt={doc.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1.5 px-4 text-center">
                            <div
                              className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs ${
                                isPdf
                                  ? 'bg-rose-100 text-rose-600'
                                  : isSpreadsheet
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-blue-100 text-blue-700'
                              }`}
                            >
                              {isSpreadsheet ? (
                                <FileSpreadsheet className="w-6 h-6" />
                              ) : (
                                <FileText className="w-6 h-6" />
                              )}
                            </div>
                            <span className="text-[11px] font-bold text-slate-700 truncate max-w-[200px]">
                              {doc.fileName || doc.title}
                            </span>
                            {doc.fileSizeBytes && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                {fileExt} • {formatFileSize(doc.fileSizeBytes)}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/20 transition-colors flex items-center justify-center">
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity px-3 py-1.5 rounded-full bg-white/95 text-[#243047] text-[11px] font-extrabold shadow-md flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5 text-[#b27635]" />
                            Preview
                          </span>
                        </div>
                        {fileExt && (
                          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[9px] font-extrabold tracking-wider uppercase backdrop-blur-xs">
                            {fileExt}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="h-2 bg-gradient-to-r from-[#b27635] via-[#d49752] to-[#17365d]" />
                    )}

                    <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#fff0df] text-[#b27635] uppercase tracking-wide">
                            {doc.category.replace('_', ' ')}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => setPreviewDoc(doc)}
                              className="text-slate-400 hover:text-[#17365d] transition-colors cursor-pointer p-1 rounded-lg hover:bg-slate-100"
                              title="View document details & preview"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {doc.fileDataUrl && (
                              <button
                                onClick={() => handleDownloadDoc(doc)}
                                className="text-slate-400 hover:text-emerald-700 transition-colors cursor-pointer p-1 rounded-lg hover:bg-emerald-50"
                                title="Download file"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => handleOpenEditDocument(doc)}
                              className="text-slate-400 hover:text-[#b27635] transition-colors cursor-pointer p-1 rounded-lg hover:bg-amber-50"
                              title="Edit document"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteDocument(doc.id)}
                              className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer p-1 rounded-lg hover:bg-rose-50"
                              title="Delete document"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <h4 className="text-sm font-extrabold text-[#243047] mt-2.5 leading-snug">
                          {doc.title}
                        </h4>
                        <div className="text-xs font-mono text-slate-600 mt-1">
                          Doc #: {doc.documentNumber}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                          Issued by: {doc.authority}
                        </div>
                        {doc.notes && (
                          <p className="text-[11px] text-slate-500 italic mt-1.5 line-clamp-2">
                            {doc.notes}
                          </p>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-600 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {doc.expiryDate ? doc.expiryDate : 'No expiry'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-extrabold ${
                            doc.status === 'EXPIRING_SOON'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {doc.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </section>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 2: EMERGENCY MEDICAL & CONTACT CARD               */}
      {/* ======================================================== */}
      {activeTab === 'EMERGENCY' && (
        <section id="emergency-card-section" className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-6">
          {/* Subheader and Action buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#e4e9f1] gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-rose-600 font-black text-sm">🚨</span>
                <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
                  Emergency Medical & Hospital Readiness Profile
                </h3>
              </div>
              <p className="text-xs text-[#6f7c91]">
                Critical information accessible for immediate first-responder and hospital admission use
              </p>
            </div>

            <div className="flex items-center gap-2">
              {emergencyInfo && (emergencyInfo.bloodGroup || emergencyInfo.primaryContactName) && (
                <button
                  onClick={handleCopyEmergencySummary}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Summary</span>
                </button>
              )}
              <button
                onClick={() => setIsEmergencyEditOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{emergencyInfo && (emergencyInfo.bloodGroup || emergencyInfo.primaryContactName) ? 'Edit Emergency Details' : 'Configure Profile'}</span>
              </button>
            </div>
          </div>

          {!emergencyInfo || (!emergencyInfo.bloodGroup && !emergencyInfo.primaryContactName && !emergencyInfo.physicianName) ? (
            <div className="py-12 px-6 text-center border-2 border-dashed border-[#e4e9f1] rounded-2xl bg-[#faf8f5]/60 flex flex-col items-center justify-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center text-2xl shadow-xs">
                🚨
              </div>
              <h4 className="font-extrabold text-sm sm:text-base text-[#243047]">
                No Emergency Medical Profile Configured
              </h4>
              <p className="text-xs text-[#6f7c91] max-w-md mx-auto leading-relaxed">
                Your emergency readiness profile is completely fresh. Add your blood group, emergency next-of-kin contacts, primary physician, and insurance TPA helpline for critical hospital admissions.
              </p>
              <button
                onClick={() => setIsEmergencyEditOpen(true)}
                className="mt-2 px-5 py-2.5 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white text-xs font-bold transition-all shadow-md shadow-[#b27635]/20 cursor-pointer flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Configure Emergency Details</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* Medical Vital Strip */}
              <div className="p-5 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-3">
                <div className="flex items-center gap-2 text-rose-700 text-xs font-extrabold uppercase">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Medical Vitals</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Blood Group:</span>
                  <div className="text-xl font-extrabold text-rose-900">{emBlood || 'Not specified'}</div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Known Drug/Food Allergies:</span>
                  <div className="text-xs font-bold text-slate-800">{emAllergies || 'None reported'}</div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Chronic Medical Conditions:</span>
                  <div className="text-xs font-bold text-slate-800">{emConditions || 'None reported'}</div>
                </div>
              </div>

              {/* Primary & Secondary Contacts */}
              <div className="p-5 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                <div className="flex items-center gap-2 text-amber-800 text-xs font-extrabold uppercase">
                  <Phone className="w-4 h-4" />
                  <span>Emergency Contacts</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Primary Contact:</span>
                  <div className="text-sm font-extrabold text-slate-800">
                    {emPrimName || 'None configured'} {emPrimRel ? `(${emPrimRel})` : ''}
                  </div>
                  {emPrimPhone && <div className="text-xs font-mono font-bold text-amber-900">{emPrimPhone}</div>}
                </div>
                <div className="pt-2 border-t border-amber-200">
                  <span className="text-[11px] text-slate-500 font-medium">Secondary Contact:</span>
                  <div className="text-sm font-extrabold text-slate-800">{emSecName || 'None configured'}</div>
                  {emSecPhone && <div className="text-xs font-mono font-bold text-amber-900">{emSecPhone}</div>}
                </div>
              </div>

              {/* Hospital & Insurance Hotline */}
              <div className="p-5 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-3">
                <div className="flex items-center gap-2 text-blue-800 text-xs font-extrabold uppercase">
                  <HeartHandshake className="w-4 h-4" />
                  <span>Physician & Cashless TPA</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 font-medium">Primary Physician:</span>
                  <div className="text-sm font-extrabold text-slate-800">{emPhysician || 'Not assigned'}</div>
                  {emPhysicianPhone && <div className="text-xs font-mono font-bold text-blue-900">{emPhysicianPhone}</div>}
                </div>
                <div className="pt-2 border-t border-blue-200">
                  <span className="text-[11px] text-slate-500 font-medium">24x7 Cashless Hospital TPA Helpline:</span>
                  <div className="text-sm font-extrabold text-blue-900 font-mono">{emTpa || 'Not configured'}</div>
                  {emNotes && <p className="text-[10px] text-slate-600 mt-0.5">{emNotes}</p>}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 3: RECURRING LIFE ADMIN CHECKLISTS                */}
      {/* ======================================================== */}
      {activeTab === 'CHECKLISTS' && (
        <section className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#e4e9f1]">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#b27635]" />
                <span>Annual & Periodic Administrative Checklists</span>
              </h3>
              <p className="text-xs text-[#6f7c91]">
                Never miss an income tax filing, pollution check, vehicle insurance renewal, or annual health screening
              </p>
            </div>
            <button
              onClick={() => {
                setEditingChkId(null);
                setChkTitle('');
                setIsChecklistModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white text-xs font-bold transition-all shadow-md shadow-[#b27635]/20 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Checklist Item</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {adminChecklists.map((chk) => (
              <div
                key={chk.id}
                className="py-3.5 flex items-center justify-between gap-3 text-xs group"
              >
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      toggleChecklist(chk.id);
                      showToast(chk.isCompleted ? 'Checklist reset' : 'Marked as completed! 🎉');
                    }}
                    className="shrink-0 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer"
                  >
                    {chk.isCompleted ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5 hover:text-[#b27635]" />
                    )}
                  </button>

                  <div>
                    <div
                      className={`font-bold ${
                        chk.isCompleted ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {chk.title}
                    </div>
                    <div className="text-[11px] text-slate-500 font-medium">
                      Due: {chk.dueDate} · Category: {chk.category}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-extrabold uppercase mr-1">
                    {chk.frequency}
                  </span>
                  <button
                    onClick={() => handleOpenEditChecklist(chk)}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-[#b27635] transition-colors cursor-pointer p-1"
                    title="Edit item"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteChecklist(chk.id)}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer p-1"
                    title="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 4: SUPER ADMIN COMMAND HUB                        */}
      {/* ======================================================== */}
      {activeTab === 'SUPER_ADMIN' && (
        <SuperAdminDashboard />
      )}

      {/* Vault Document Modal (Full-Length Pull-Down Drawer) */}
      <BottomSheetDrawer
        isOpen={isDocModalOpen}
        onClose={() => setIsDocModalOpen(false)}
        title={editingDocId ? 'Edit Vaulted Document' : 'Vault Official Document'}
        subtitle="Upload PDF, image, Word, TXT, or CSV with encrypted local preview"
        icon={<ShieldCheck className="w-5 h-5 text-[#b27635]" />}
      >
        <form onSubmit={handleCreateDocument} className="space-y-4 text-xs font-semibold">
          {/* Multi-Format File Upload & Live Preview */}
          <div>
            <label className="block text-slate-700 mb-1.5">
              Attach Document File (PDF, JPG/PNG/WebP, DOCX, TXT, CSV — Max 3 MB)
            </label>
            {!docFileDataUrl ? (
              <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-[#d8ccb8] bg-[#fffaf3] hover:bg-[#fff3e2] hover:border-[#b27635] transition-all cursor-pointer text-center">
                <div className="w-10 h-10 rounded-xl bg-[#b27635]/10 text-[#b27635] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[#243047] font-extrabold">Tap to select or drop a file</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supports PDF, PNG, JPG, WebP, DOCX, TXT, CSV
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.txt,.csv"
                  onChange={handleDocFileUpload}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="rounded-2xl border border-[#e4e9f1] bg-slate-50 overflow-hidden">
                {docMimeType?.startsWith('image/') ? (
                  <div className="relative h-44 bg-slate-900/5 flex items-center justify-center">
                    <img
                      src={docFileDataUrl}
                      alt={docFileName || 'Document preview'}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : docMimeType === 'application/pdf' || docFileName?.toLowerCase().endsWith('.pdf') ? (
                  <div className="h-44 bg-slate-100 border-b border-[#e4e9f1]">
                    <iframe
                      src={docFileDataUrl}
                      title={docFileName || 'PDF Preview'}
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : (
                  <div className="p-4 flex items-center gap-3 bg-white border-b border-[#e4e9f1]">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#243047] truncate">{docFileName}</p>
                      <p className="text-[10px] text-slate-500">
                        {docMimeType || 'Document'} {docFileSizeBytes ? `• ${formatFileSize(docFileSizeBytes)}` : ''}
                      </p>
                    </div>
                  </div>
                )}
                <div className="px-3.5 py-2.5 flex items-center justify-between bg-white text-[11px]">
                  <span className="font-bold text-slate-700 truncate max-w-[210px]">
                    {docFileName} {docFileSizeBytes ? `(${formatFileSize(docFileSizeBytes)})` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="text-[#17365d] hover:underline cursor-pointer font-bold">
                      Replace
                      <input
                        type="file"
                        accept="image/*,.pdf,.doc,.docx,.txt,.csv"
                        onChange={handleDocFileUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={clearDocAttachment}
                      className="text-rose-600 hover:underline font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}
            {docFileError && (
              <p className="text-[11px] font-bold text-rose-600 mt-1.5">{docFileError}</p>
            )}
          </div>

          <div>
            <label className="block text-slate-700 mb-1">Document Title *</label>
            <input
              type="text"
              required
              placeholder="e.g., Passport, Health Card, Driver License"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#b27635] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 mb-1">Category</label>
              <CustomSelect
                value={docCategory}
                onChange={(val) => setDocCategory(val as any)}
                options={[
                  { value: 'ID_CARD', label: 'ID Card / Passport', icon: <CreditCard className="w-4 h-4 text-blue-600" /> },
                  { value: 'INSURANCE', label: 'Insurance Policy', icon: <HeartPulse className="w-4 h-4 text-emerald-600" /> },
                  { value: 'PROPERTY', label: 'Property Deed / Khata', icon: <Home className="w-4 h-4 text-amber-600" /> },
                  { value: 'VEHICLE', label: 'Vehicle Title / RC', icon: <Car className="w-4 h-4 text-indigo-600" /> },
                  { value: 'TAX_RECORD', label: 'Tax Filing / PAN', icon: <Receipt className="w-4 h-4 text-purple-600" /> },
                ]}
              />
            </div>
            <div>
              <label className="block text-slate-700 mb-1">Document / Reg # *</label>
              <input
                type="text"
                required
                placeholder="e.g., ID or Registration Number"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono focus:border-[#b27635] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                value={docExpiry}
                onChange={(e) => setDocExpiry(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono focus:border-[#b27635] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-700 mb-1">Issuing Authority</label>
              <input
                type="text"
                placeholder="e.g., Issuing Department or Authority"
                value={docAuthority}
                onChange={(e) => setDocAuthority(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#b27635] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 mb-1">Storage Location / Safe Notes</label>
            <textarea
              rows={2}
              placeholder="e.g., Physical location or digital vault notes"
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#b27635] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e4e9f1]">
            <button
              type="button"
              onClick={() => setIsDocModalOpen(false)}
              className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white font-bold shadow-sm cursor-pointer"
            >
              {editingDocId ? 'Update Document' : 'Save to Vault'}
            </button>
          </div>
        </form>
      </BottomSheetDrawer>

      {/* Full-Screen Vault Document Preview Lightbox */}
      <AnimatePresence>
        {previewDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewDoc(null)}
            className="fixed inset-0 z-[10000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 20 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#fff0df] text-[#b27635] uppercase">
                      {previewDoc.category.replace('_', ' ')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-extrabold ${
                        previewDoc.status === 'EXPIRING_SOON'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {previewDoc.status.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#243047] truncate mt-1">
                    {previewDoc.title}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      const docToEdit = previewDoc;
                      setPreviewDoc(null);
                      handleOpenEditDocument(docToEdit);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-[#243047] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#b27635]" />
                    <span>Edit</span>
                  </button>
                  {previewDoc.fileDataUrl && (
                    <button
                      onClick={() => handleDownloadDoc(previewDoc)}
                      className="px-3 py-1.5 rounded-xl bg-[#17365d] hover:bg-[#1e4679] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                  <button
                    onClick={() => setPreviewDoc(null)}
                    className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Entered Document Metadata Details */}
              <div className="px-5 py-3.5 bg-white border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Document / Reg #</div>
                  <div className="font-mono font-bold text-[#243047] mt-0.5 break-all">
                    {previewDoc.documentNumber}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Issuing Authority</div>
                  <div className="font-semibold text-[#243047] mt-0.5">
                    {previewDoc.authority || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Expiry Date</div>
                  <div className="font-mono font-semibold text-[#243047] mt-0.5">
                    {previewDoc.expiryDate || 'No expiry'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Attached File</div>
                  <div className="font-semibold text-[#243047] mt-0.5 truncate">
                    {previewDoc.fileName
                      ? `${previewDoc.fileName}${previewDoc.fileSizeBytes ? ` (${formatFileSize(previewDoc.fileSizeBytes)})` : ''}`
                      : 'Metadata only'}
                  </div>
                </div>
                {previewDoc.notes && (
                  <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-100">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Storage Location / Safe Notes</div>
                    <div className="text-xs text-slate-700 mt-0.5 whitespace-pre-wrap">
                      {previewDoc.notes}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-auto p-4 bg-slate-100 flex items-center justify-center min-h-[260px]">
                {previewDoc.mimeType?.startsWith('image/') && previewDoc.fileDataUrl ? (
                  <img
                    src={previewDoc.fileDataUrl}
                    alt={previewDoc.title}
                    className="max-h-[60dvh] max-w-full rounded-xl object-contain shadow-md"
                  />
                ) : (previewDoc.mimeType === 'application/pdf' ||
                    previewDoc.fileName?.toLowerCase().endsWith('.pdf')) &&
                  previewDoc.fileDataUrl ? (
                  <iframe
                    src={previewDoc.fileDataUrl}
                    title={previewDoc.title}
                    className="w-full h-[58dvh] rounded-xl bg-white border border-slate-200"
                  />
                ) : (previewDoc.mimeType?.startsWith('text/') ||
                    previewDoc.fileName?.toLowerCase().endsWith('.txt') ||
                    previewDoc.fileName?.toLowerCase().endsWith('.csv')) &&
                  previewDoc.fileDataUrl ? (
                  <pre className="w-full h-[52dvh] overflow-auto p-4 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap">
                    {decodeTextFromDataUrl(previewDoc.fileDataUrl) || 'Unable to decode text preview.'}
                  </pre>
                ) : (
                  <div className="text-center space-y-3 p-8 bg-white rounded-2xl border border-slate-200 max-w-sm">
                    <FileIcon className="w-10 h-10 text-[#b27635] mx-auto" />
                    <div className="text-sm font-extrabold text-[#243047]">
                      {previewDoc.fileName || previewDoc.title}
                    </div>
                    <p className="text-xs text-slate-500">
                      {previewDoc.fileDataUrl
                        ? 'Direct inline preview is not available for this binary format. Use Download to open in your device viewer.'
                        : 'No file attached to this vaulted record yet. Click Edit above to attach a PDF, image, or document file.'}
                    </p>
                    {previewDoc.fileDataUrl && (
                      <button
                        onClick={() => handleDownloadDoc(previewDoc)}
                        className="px-4 py-2 rounded-xl bg-[#b27635] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download File
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Emergency Profile Modal */}
      <AnimatePresence>
        {isEmergencyEditOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/45 backdrop-blur-xs cursor-pointer overflow-y-auto overscroll-contain"
            onClick={() => setIsEmergencyEditOpen(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 35, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 35, scale: 0.98 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-6 pb-safe-bottom shadow-2xl border border-[#e4e9f1] space-y-4 max-h-[min(90vh,calc(100dvh-1rem))] sm:max-h-[90vh] overflow-y-auto cursor-default"
            >
              <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden -mt-2 mb-2" />
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-base text-[#243047]">
                  Edit Emergency Medical & Contacts
                </h3>
                <button
                  onClick={() => setIsEmergencyEditOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEmergency} className="space-y-3 text-xs font-semibold">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1">Blood Group</label>
                    <input
                      type="text"
                      value={emBlood}
                      onChange={(e) => setEmBlood(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Allergies</label>
                    <input
                      type="text"
                      value={emAllergies}
                      onChange={(e) => setEmAllergies(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Medical Conditions</label>
                  <input
                    type="text"
                    value={emConditions}
                    onChange={(e) => setEmConditions(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-slate-700 mb-1">Primary Contact</label>
                    <input
                      type="text"
                      value={emPrimName}
                      onChange={(e) => setEmPrimName(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      value={emPrimPhone}
                      onChange={(e) => setEmPrimPhone(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Relation</label>
                    <input
                      type="text"
                      value={emPrimRel}
                      onChange={(e) => setEmPrimRel(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1">Secondary Contact Name</label>
                    <input
                      type="text"
                      value={emSecName}
                      onChange={(e) => setEmSecName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Secondary Phone</label>
                    <input
                      type="text"
                      value={emSecPhone}
                      onChange={(e) => setEmSecPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1">Physician Name</label>
                    <input
                      type="text"
                      value={emPhysician}
                      onChange={(e) => setEmPhysician(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Physician Phone</label>
                    <input
                      type="text"
                      value={emPhysicianPhone}
                      onChange={(e) => setEmPhysicianPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">24x7 TPA Emergency Helpline</label>
                  <input
                    type="text"
                    value={emTpa}
                    onChange={(e) => setEmTpa(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Emergency Card Notes</label>
                  <input
                    type="text"
                    value={emNotes}
                    onChange={(e) => setEmNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e4e9f1]">
                  <button
                    type="button"
                    onClick={() => setIsEmergencyEditOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#b27635] text-white font-bold"
                  >
                    Save Emergency Profile
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Checklist Modal (Full-Length Pull-Down Drawer) */}
      <BottomSheetDrawer
        isOpen={isChecklistModalOpen}
        onClose={() => setIsChecklistModalOpen(false)}
        title={editingChkId ? 'Edit Administrative Item' : 'Add Recurring Administrative Item'}
        subtitle="Track annual legal, tax, vehicle, and compliance renewals"
        icon={<Calendar className="w-5 h-5 text-[#b27635]" />}
      >
        <form onSubmit={handleCreateChecklist} className="space-y-4 text-xs font-semibold">
          <div>
            <label className="block text-slate-700 mb-1">Checklist Title *</label>
            <input
              type="text"
              required
              placeholder="e.g., Annual Tax Filing, Vehicle Insurance Renewal"
              value={chkTitle}
              onChange={(e) => setChkTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#b27635] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 mb-1">Frequency</label>
              <CustomSelect
                value={chkFreq}
                onChange={(val) => setChkFreq(val as any)}
                options={[
                  { value: 'ANNUAL', label: 'Annual', icon: <Calendar className="w-4 h-4 text-amber-600" /> },
                  { value: 'BIANNUAL', label: 'Biannual', icon: <Clock className="w-4 h-4 text-blue-600" /> },
                  { value: 'QUARTERLY', label: 'Quarterly', icon: <Clock className="w-4 h-4 text-emerald-600" /> },
                  { value: 'MONTHLY', label: 'Monthly', icon: <Clock className="w-4 h-4 text-purple-600" /> },
                ]}
              />
            </div>
            <div>
              <label className="block text-slate-700 mb-1">Category</label>
              <CustomSelect
                value={chkCat}
                onChange={(val) => setChkCat(val)}
                options={[
                  { value: 'TAX', label: 'Tax Filing', icon: <Receipt className="w-4 h-4 text-purple-600" /> },
                  { value: 'VEHICLE', label: 'Vehicle & Transport', icon: <Car className="w-4 h-4 text-indigo-600" /> },
                  { value: 'FINANCE', label: 'Finance & Legal', icon: <Briefcase className="w-4 h-4 text-amber-600" /> },
                  { value: 'HEALTH', label: 'Health & Medical', icon: <HeartPulse className="w-4 h-4 text-emerald-600" /> },
                  { value: 'HOME', label: 'Home & Property', icon: <Home className="w-4 h-4 text-blue-600" /> },
                ]}
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 mb-1">Due Date</label>
            <input
              type="date"
              value={chkDueDate}
              onChange={(e) => setChkDueDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#b27635] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e4e9f1]">
            <button
              type="button"
              onClick={() => setIsChecklistModalOpen(false)}
              className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#b27635] hover:bg-[#976025] text-white font-bold shadow-sm cursor-pointer"
            >
              {editingChkId ? 'Update Item' : 'Add Checklist'}
            </button>
          </div>
        </form>
      </BottomSheetDrawer>
    </div>
  );
};
