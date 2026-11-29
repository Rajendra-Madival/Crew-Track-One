import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { X } from 'lucide-react';
import { createTeamWorkspace, joinTeamByInviteCode } from '../services/workspaceService';
import { CURRENCY_META, SPECIALTY_SUGGESTIONS, type CurrencyCode } from '../types/tracker';
import { DropdownWithCustom } from './DropdownWithCustom';

interface TeamSwitchModalProps {
  isOpen: boolean;
  user: User;
  onClose: () => void;
  onTeamReady: (teamId: string) => void;
}

export const TeamSwitchModal: React.FC<TeamSwitchModalProps> = ({
  isOpen,
  user,
  onClose,
  onTeamReady,
}) => {
  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [teamName, setTeamName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [inviteCode, setInviteCode] = useState('');
  const [specialty, setSpecialty] = useState('Full-Stack');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'create') {
        if (!teamName.trim()) throw new Error('Enter a workspace name.');
        const teamId = await createTeamWorkspace(user, { name: teamName, currency, specialty });
        onTeamReady(teamId);
        onClose();
      } else {
        if (!inviteCode.trim()) throw new Error('Enter an invite code.');
        const { teamId } = await joinTeamByInviteCode(user, { inviteCode, specialty });
        onTeamReady(teamId);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-stone-900/30 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create or join team workspace"
        className="relative z-10 w-full max-w-md bg-white border border-stone-200/80 rounded-2xl p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-stone-900">Add Team Workspace</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError('');
            }}
            className={`py-2 text-xs font-medium rounded-lg cursor-pointer ${
              mode === 'join' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            Join with Code
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError('');
            }}
            className={`py-2 text-xs font-medium rounded-lg cursor-pointer ${
              mode === 'create' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
            }`}
          >
            Create New Team
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'join' ? (
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Invite Code</label>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="CREW-XXXXXX"
                className="w-full px-3 py-2 text-sm font-mono uppercase text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Team Name</label>
                <input
                  type="text"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. HackSquad 2026"
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                >
                  {Object.entries(CURRENCY_META).map(([code, meta]) => (
                    <option key={code} value={code}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <DropdownWithCustom
            label="Your Specialty"
            value={specialty}
            options={SPECIALTY_SUGGESTIONS}
            onChange={setSpecialty}
            maxLength={80}
            placeholder="Enter custom specialty..."
          />

          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-semibold text-white bg-[#F25C2A] hover:bg-[#e05222] rounded-xl disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
          >
            {submitting ? 'Working...' : mode === 'join' ? 'Join Workspace' : 'Create Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
};
