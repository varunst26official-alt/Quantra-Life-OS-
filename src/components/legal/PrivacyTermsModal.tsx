import React from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface PrivacyTermsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyTermsModal: React.FC<PrivacyTermsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl border border-[#e4e9f1] shadow-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e4e9f1] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm font-extrabold text-[#243047]">
              Privacy Policy &amp; Terms of Service
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and terms"
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-600 leading-relaxed">
          <section className="space-y-1">
            <h4 className="font-extrabold text-[#243047]">1. Local-First &amp; Private Storage</h4>
            <p>
              Quantra Life OS stores your financial, wellness, and productivity records locally on
              your device or inside your personal Google Drive private <code>appDataFolder</code>.
              Quantra cannot access your other Google Drive files.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-extrabold text-[#243047]">2. Zero-Knowledge Document Parsing</h4>
            <p>
              Bank CSVs, GPay statements, and Demat CAS PDFs are parsed locally in your browser/app.
              Your raw statements are never sold or shared with third-party advertisers.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-extrabold text-[#243047]">3. Health &amp; Financial Disclaimers</h4>
            <p>
              Workout splits, nutrition targets, and FIRE/allocation projections are informational
              tools and do not constitute medical, investment, or tax advice. Consult a qualified
              professional before making major health or financial decisions.
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-extrabold text-[#243047]">4. Data Export &amp; Account Deletion</h4>
            <p>
              You can export encrypted backups or permanently wipe your local and synced vault data
              at any time via <strong>Data Settings</strong>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
