import React, { useState, useEffect } from 'react';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { SectionHero } from '@/components/layout/SectionHero';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { Code2, TrendingUp, HeartPulse, Briefcase, Palette } from 'lucide-react';
import { backgroundTimerManager } from '@/services/backgroundTimerService';
import {
  BookOpen,
  Award,
  Clock,
  Plus,
  Play,
  Pause,
  RotateCcw,
  Star,
  CheckCircle2,
  Trash2,
  Pencil,
  Check,
  X,
  Compass,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import { STAGGER_CONTAINER, FADE_SLIDE_UP } from '@/utils/motionPresets';

export const LearningWorkspace: React.FC = () => {
  const {
    learningItems,
    addLearningItem,
    learningBooks,
    addBook,
    updateBook,
    deleteBook,
  } = useLifeOSStore();

  // Active Sub-Tab: 'SKILLS' | 'STUDY_TIMER' | 'BOOKS'
  const [activeTab, setActiveTab] = useState<'SKILLS' | 'STUDY_TIMER' | 'BOOKS'>('SKILLS');

  // Modals
  const [isSkillModalOpen, setIsSkillModalOpen] = useState(false);
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);

  // Modal dismiss & back button synchronization hooks
  useModalDismiss(isSkillModalOpen, () => setIsSkillModalOpen(false), 'add-skill');
  useModalDismiss(isBookModalOpen, () => setIsBookModalOpen(false), 'add-book');

  // Skill Form (Zero Preloaded Defaults; User Defined)
  const [title, setTitle] = useState('');
  const [field, setField] = useState('');
  const [targetHours, setTargetHours] = useState(0);
  const [skillNotes, setSkillNotes] = useState('');

  // Book Form
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookCategory, setBookCategory] = useState('');
  const [bookTotalPages, setBookTotalPages] = useState(0);
  const [bookNotes, setBookNotes] = useState('');

  // Live Study Stopwatch
  const [selectedSkillId, setSelectedSkillId] = useState(learningItems[0]?.id || '');
  const [studySeconds, setStudySeconds] = useState(0);
  const [isStudyTimerRunning, setIsStudyTimerRunning] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Stopwatch timer effect with Background Resilience & Lock-Screen Notifications
  useEffect(() => {
    // Check if background stopwatch was already running across tab switch
    const currentElapsed = backgroundTimerManager.getCurrentSeconds(3001);
    if (currentElapsed !== null && currentElapsed > 0 && !isStudyTimerRunning) {
      setStudySeconds(currentElapsed);
      setIsStudyTimerRunning(true);
    }

    if (isStudyTimerRunning) {
      const selectedSkill = learningItems.find((item) => item.id === selectedSkillId);
      const skillName = selectedSkill ? selectedSkill.title : 'Deep Learning';
      backgroundTimerManager.startStopwatch({
        id: 3001,
        title: `📚 Study Stopwatch: ${skillName}`,
        category: 'STUDY',
        initialSeconds: studySeconds,
        preserveIfRunning: true,
        onTick: (elapsedSeconds) => {
          setStudySeconds(elapsedSeconds);
        },
      });
    } else if (!isStudyTimerRunning) {
      backgroundTimerManager.pauseTimer(3001);
    }

    return () => {
      backgroundTimerManager.detachHandlers(3001);
    };
  }, [isStudyTimerRunning, selectedSkillId]);

  const handleSaveStudySession = () => {
    if (studySeconds < 60) {
      alert('Please study for at least 1 minute before saving the session.');
      return;
    }
    const hours = Math.round((studySeconds / 3600) * 10) / 10;
    backgroundTimerManager.stopTimer(3001);
    setIsStudyTimerRunning(false);
    setStudySeconds(0);
    showToast(`Logged ${hours} hours of deep learning!`);
  };

  const totalHoursSpent = learningItems.reduce((acc, item) => acc + item.hoursSpent, 0);

  const handleCreateSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    addLearningItem({
      title: title.trim(),
      field,
      progressPercent: 10,
      hoursSpent: 0,
      targetHours: Number(targetHours) || 20,
      status: 'IN_PROGRESS',
      notes: skillNotes.trim() || undefined,
    });

    setTitle('');
    setSkillNotes('');
    setIsSkillModalOpen(false);
    showToast(`Learning goal "${title.trim()}" added to roadmap!`);
  };

  const handleOpenEditBook = (book: any) => {
    setEditingBookId(book.id);
    setBookTitle(book.title);
    setBookAuthor(book.author);
    setBookCategory(book.category);
    setBookTotalPages(book.totalPages);
    setBookNotes(book.notes || '');
    setIsBookModalOpen(true);
  };

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTitle.trim()) return;

    if (editingBookId) {
      updateBook(editingBookId, {
        title: bookTitle.trim(),
        author: bookAuthor.trim() || 'Unknown Author',
        category: bookCategory,
        totalPages: Number(bookTotalPages) || 300,
        notes: bookNotes.trim() || undefined,
      });
      showToast(`"${bookTitle.trim()}" updated successfully!`);
    } else {
      addBook({
        title: bookTitle.trim(),
        author: bookAuthor.trim() || 'Unknown Author',
        category: bookCategory,
        currentPage: 0,
        totalPages: Number(bookTotalPages) || 300,
        status: 'IN_PROGRESS',
        rating: 5,
        notes: bookNotes.trim() || undefined,
      });
      showToast(`"${bookTitle.trim()}" added to your bookshelf!`);
    }

    setBookTitle('');
    setBookAuthor('');
    setBookNotes('');
    setEditingBookId(null);
    setIsBookModalOpen(false);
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

      {/* 1. Purple Hero Banner */}
      <SectionHero
        section="learning"
        onPrimaryAction={() => setIsSkillModalOpen(true)}
        primaryActionLabel="+ Add Learning Goal"
        onSecondaryAction={() => {
          setActiveTab('STUDY_TIMER');
          scrollToSection('study-stopwatch-section');
        }}
        secondaryActionLabel="Open Study Stopwatch"
      />

      {/* 2. Top 4 Learning Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Active goals</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#f1eaff] text-[#8a5bd6] flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {learningItems.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#6f7c91] mt-0.5 font-medium truncate">Skills in progression</div>
        </article>

        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Study time</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {totalHoursSpent} hrs
          </div>
          <div className="text-[10px] sm:text-[11px] text-indigo-600 mt-0.5 font-bold truncate">Compounding skills</div>
        </article>

        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Books in library</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            {learningBooks.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-amber-600 mt-0.5 font-bold truncate">
            {learningBooks.filter((b) => b.status === 'COMPLETED').length} completed
          </div>
        </article>

        <article className="bg-white border border-[#e4e9f1] rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[#6f7c91] truncate">Knowledge</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#243047] tracking-tight mt-1.5">
            Level 4
          </div>
          <div className="text-[10px] sm:text-[11px] text-emerald-600 mt-0.5 font-bold truncate">Senior Polymath</div>
        </article>
      </div>

      {/* 3. Sub-Tab Navigation (All sections visible without horizontal scroll) */}
      <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 border-b border-[#e4e9f1] pb-2.5 text-xs font-bold w-full max-w-full min-w-0">
        <button
          onClick={() => setActiveTab('SKILLS')}
          className={`px-2 sm:px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 text-[11px] sm:text-xs ${
            activeTab === 'SKILLS'
              ? 'bg-[#8a5bd6] text-white shadow-xs'
              : 'bg-white sm:bg-transparent text-[#6f7c91] hover:text-[#243047] hover:bg-white border border-[#e4e9f1] sm:border-transparent'
          }`}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Skills</span>
        </button>
        <button
          onClick={() => {
            setActiveTab('STUDY_TIMER');
            scrollToSection('study-stopwatch-section');
          }}
          className={`px-2 sm:px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 text-[11px] sm:text-xs ${
            activeTab === 'STUDY_TIMER'
              ? 'bg-[#8a5bd6] text-white shadow-xs'
              : 'bg-white sm:bg-transparent text-[#6f7c91] hover:text-[#243047] hover:bg-white border border-[#e4e9f1] sm:border-transparent'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Stopwatch</span>
        </button>
        <button
          onClick={() => setActiveTab('BOOKS')}
          className={`px-2 sm:px-4 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 text-[11px] sm:text-xs ${
            activeTab === 'BOOKS'
              ? 'bg-[#8a5bd6] text-white shadow-xs'
              : 'bg-white sm:bg-transparent text-[#6f7c91] hover:text-[#243047] hover:bg-white border border-[#e4e9f1] sm:border-transparent'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Books ({learningBooks.length})</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* SUBTAB 1: SKILL TREES & ROADMAPS                         */}
      {/* ======================================================== */}
      {activeTab === 'SKILLS' && (
        <section className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#e4e9f1]">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
                Active Competency Roadmaps
              </h3>
              <p className="text-xs text-[#6f7c91]">
                Master technical, financial, and wellness disciplines with verified hours
              </p>
            </div>
            <button
              onClick={() => setIsSkillModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#8a5bd6] hover:bg-[#7747c4] text-white text-xs font-bold transition-all shadow-md shadow-[#8a5bd6]/20 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Goal</span>
            </button>
          </div>

          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {learningItems.map((item) => (
              <motion.div
                key={item.id}
                variants={FADE_SLIDE_UP}
                whileHover={{ y: -3 }}
                className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 flex flex-col justify-between transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#f1eaff] text-[#8a5bd6] uppercase">
                      {item.field}
                    </span>
                    <span className="text-xs font-extrabold text-slate-800">
                      {item.progressPercent}%
                    </span>
                  </div>

                  <h4 className="text-sm font-extrabold text-slate-800 mt-2">
                    {item.title}
                  </h4>
                  {item.notes && (
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{item.notes}</p>
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>
                      {item.hoursSpent} / {item.targetHours} hours completed
                    </span>
                    <span className="text-emerald-700">
                      {item.targetHours - item.hoursSpent > 0
                        ? `${item.targetHours - item.hoursSpent}h left`
                        : 'Mastered!'}
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${item.progressPercent}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className="h-full bg-[#8a5bd6] rounded-full"
                    />
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </section>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 2: ACTIVE STUDY STOPWATCH                         */}
      {/* ======================================================== */}
      {activeTab === 'STUDY_TIMER' && (
        <section id="study-stopwatch-section" className="bg-white border border-[#e4e9f1] rounded-3xl p-8 shadow-xs max-w-xl mx-auto space-y-6 text-center">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#f1eaff] text-[#8a5bd6] text-xs font-extrabold">
              📖 Live Study Logger
            </span>
            <h3 className="text-xl font-extrabold text-[#243047] mt-2">
              Deep Study Session Stopwatch
            </h3>
            <p className="text-xs text-[#6f7c91]">
              Record focused learning time directly into your compounding knowledge database.
            </p>
          </div>

          <div className="text-left">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Select Skill Area to Credit:
            </label>
            <CustomSelect
              value={selectedSkillId}
              onChange={(val) => setSelectedSkillId(val)}
              placeholder="Choose a skill goal..."
              leadingIcon={<Compass className="w-4 h-4 text-[#8a5bd6]" />}
              options={learningItems.map((item) => {
                const fieldLabel = (item.field || '').trim();
                const fLower = fieldLabel.toLowerCase();
                const icon = fLower.includes('finance') ? (
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                ) : fLower.includes('health') ? (
                  <HeartPulse className="w-4 h-4 text-rose-500" />
                ) : fLower.includes('leader') ? (
                  <Briefcase className="w-4 h-4 text-amber-600" />
                ) : fLower.includes('design') ? (
                  <Palette className="w-4 h-4 text-purple-600" />
                ) : (
                  <Code2 className="w-4 h-4 text-[#8a5bd6]" />
                );
                return {
                  value: item.id,
                  label: fieldLabel ? `${item.title} (${fieldLabel})` : item.title,
                  description: `${item.hoursSpent} / ${item.targetHours} hrs completed`,
                  icon,
                };
              })}
            />
          </div>

          {/* Stopwatch Display */}
          <div className="py-4">
            <div className="text-4xl sm:text-6xl lg:text-7xl font-mono font-black text-[#8a5bd6] tracking-tight">
              {Math.floor(studySeconds / 3600)}:
              {Math.floor((studySeconds % 3600) / 60)
                .toString()
                .padStart(2, '0')}
              :{(studySeconds % 60).toString().padStart(2, '0')}
            </div>
            <div className="text-xs font-bold text-slate-500 mt-2">Hours : Minutes : Seconds</div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            <button
              onClick={() => setIsStudyTimerRunning(!isStudyTimerRunning)}
              className="px-6 py-3 rounded-2xl bg-[#8a5bd6] hover:bg-[#7747c4] text-white text-sm font-extrabold transition-all shadow-lg shadow-[#8a5bd6]/30 cursor-pointer flex items-center gap-2"
            >
              {isStudyTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isStudyTimerRunning ? 'Pause Stopwatch' : 'Start Study Timer'}</span>
            </button>
            <button
              onClick={handleSaveStudySession}
              disabled={studySeconds < 60}
              className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-extrabold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save & Log Hours</span>
            </button>
            <button
              onClick={() => {
                backgroundTimerManager.stopTimer(3001);
                setIsStudyTimerRunning(false);
                setStudySeconds(0);
              }}
              className="p-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all cursor-pointer"
              title="Reset stopwatch"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 3: BOOKS & COURSE VAULT                           */}
      {/* ======================================================== */}
      {activeTab === 'BOOKS' && (
        <section className="bg-white border border-[#e4e9f1] rounded-3xl p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#e4e9f1]">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-600" />
                <span>Personal Library & Reading Progress</span>
              </h3>
              <p className="text-xs text-[#6f7c91]">
                Track pages read, personal annotations, and ratings across core literature
              </p>
            </div>
            <button
              onClick={() => {
                setEditingBookId(null);
                setBookTitle('');
                setBookAuthor('');
                setBookNotes('');
                setIsBookModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#8a5bd6] hover:bg-[#7747c4] text-white text-xs font-bold transition-all shadow-md shadow-[#8a5bd6]/20 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Book</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {learningBooks.map((book) => {
              const readPercent = Math.min(
                100,
                Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100)
              );

              return (
                <div
                  key={book.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 uppercase">
                        {book.category}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditBook(book)}
                          className="text-slate-300 hover:text-amber-600 transition-colors cursor-pointer p-0.5"
                          title="Edit book"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteBook(book.id)}
                          className="text-slate-300 hover:text-rose-600 transition-colors cursor-pointer p-0.5"
                          title="Delete book"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4 className="text-sm font-extrabold text-slate-800 mt-2">{book.title}</h4>
                    <p className="text-[11px] text-slate-500 font-medium">By {book.author}</p>
                    {book.notes && (
                      <p className="text-[11px] text-slate-600 italic mt-1 line-clamp-2">
                        "{book.notes}"
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                      <span>
                        Page {book.currentPage} of {book.totalPages} ({readPercent}%)
                      </span>
                      <div className="flex items-center gap-1 text-amber-500">
                        <Star className="w-3 h-3 fill-current" />
                        <span className="text-slate-700">{book.rating}/5</span>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full"
                        style={{ width: `${readPercent}%` }}
                      />
                    </div>

                    {/* Quick page updater */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        onClick={() => {
                          const next = Math.min(book.totalPages, book.currentPage + 20);
                          updateBook(book.id, { currentPage: next });
                          showToast(`Logged +20 pages for "${book.title}"`);
                        }}
                        className="flex-1 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 transition-all cursor-pointer"
                      >
                        +20 Pages Read
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Add Skill Goal Modal */}
      <AnimatePresence>
        {isSkillModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/45 backdrop-blur-xs cursor-pointer overflow-y-auto overscroll-contain"
            onClick={() => setIsSkillModalOpen(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 35, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 35, scale: 0.98 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 pb-safe-bottom shadow-2xl border border-[#e4e9f1] space-y-4 max-h-[min(90vh,calc(100dvh-1rem))] sm:max-h-[85vh] overflow-y-auto cursor-default"
            >
              <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden -mt-2 mb-2" />
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-base text-[#243047]">Add Learning Goal</h3>
                <button
                  onClick={() => setIsSkillModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateSkill} className="space-y-4 text-xs font-semibold">
                <div>
                  <label className="block text-slate-700 mb-1">Skill / Goal Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., System Design, Cloud Architecture"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1">Knowledge Field</label>
                    <select
                      value={field}
                      onChange={(e) => setField(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value="Engineering">Engineering</option>
                      <option value="Finance">Finance & Investing</option>
                      <option value="Health">Health & Physiology</option>
                      <option value="Leadership">Leadership & Management</option>
                      <option value="Design">Product Design</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Target Hours</label>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      placeholder="e.g. 50"
                      value={targetHours === 0 ? '' : targetHours}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/^0+(?=\d)/, '');
                        setTargetHours(raw === '' ? 0 : Math.max(0, Number(raw)));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-[#8a5bd6] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Milestone Description / Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Key syllabus topics or certification target..."
                    value={skillNotes}
                    onChange={(e) => setSkillNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e4e9f1]">
                  <button
                    type="button"
                    onClick={() => setIsSkillModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#8a5bd6] text-white font-bold"
                  >
                    Add Goal
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Book Modal */}
      <AnimatePresence>
        {isBookModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/45 backdrop-blur-xs cursor-pointer overflow-y-auto overscroll-contain"
            onClick={() => setIsBookModalOpen(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 35, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 35, scale: 0.98 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 pb-safe-bottom shadow-2xl border border-[#e4e9f1] space-y-4 max-h-[min(90vh,calc(100dvh-1rem))] sm:max-h-[85vh] overflow-y-auto cursor-default"
            >
              <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden -mt-2 mb-2" />
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-base text-[#243047]">
                  {editingBookId ? 'Edit Book Record' : 'Add Book to Vault'}
                </h3>
                <button
                  onClick={() => setIsBookModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateBook} className="space-y-4 text-xs font-semibold">
                <div>
                  <label className="block text-slate-700 mb-1">Book Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Book or Publication Title"
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 mb-1">Author</label>
                    <input
                      type="text"
                      placeholder="e.g., Author Name"
                      value={bookAuthor}
                      onChange={(e) => setBookAuthor(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 mb-1">Total Pages</label>
                    <input
                      type="number"
                      min="10"
                      value={bookTotalPages}
                      onChange={(e) => setBookTotalPages(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    placeholder="e.g., Software Engineering"
                    value={bookCategory}
                    onChange={(e) => setBookCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Reading Notes / Takeaway</label>
                  <textarea
                    rows={2}
                    placeholder="Key concepts or reading plan..."
                    value={bookNotes}
                    onChange={(e) => setBookNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e4e9f1]">
                  <button
                    type="button"
                    onClick={() => setIsBookModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#8a5bd6] text-white font-bold"
                  >
                    {editingBookId ? 'Update Book' : 'Add Book'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
