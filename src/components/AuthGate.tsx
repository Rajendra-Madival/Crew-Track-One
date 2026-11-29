import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Layers, LogOut } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { createTeamWorkspace, joinTeamByInviteCode } from '../services/workspaceService';
import { CURRENCY_META, SPECIALTY_SUGGESTIONS, type CurrencyCode } from '../types/tracker';
import { BrandLogo } from './BrandLogo';
import { DropdownWithCustom } from './DropdownWithCustom';
import { LandingPage } from './LandingPage';
import { CatGuideModal } from './CatGuideModal';

interface AuthGateProps {
  user: User | null;
  authLoading: boolean;
  intendedPath?: string;
  onNavigate?: (to: string) => void;
  onTeamReady: (teamId: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  user,
  authLoading,
  intendedPath = '',
  onNavigate,
  onTeamReady,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [teamName, setTeamName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [specialty, setSpecialty] = useState('Full-Stack');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');


  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError('');
    setSubmitting(true);
    try {
      if (mode === 'create') {
        if (!teamName.trim()) {
          throw new Error('Please enter a team workspace name.');
        }
        const teamId = await createTeamWorkspace(user, {
          name: teamName,
          currency,
          specialty,
        });
        onTeamReady(teamId);
      } else {
        if (!inviteCode.trim()) {
          throw new Error('Please enter the invite code shared by your teammate.');
        }
        const { teamId } = await joinTeamByInviteCode(user, {
          inviteCode,
          specialty,
        });
        onTeamReady(teamId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not set up team workspace.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F5F5F4] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-stone-200/80 rounded-2xl p-8 space-y-4">
          <div className="h-5 w-32 bg-stone-200 rounded animate-pulse" />
          <div className="h-8 w-64 bg-stone-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-stone-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingPage
        signingIn={signingIn}
        authError={authError}
        intendedPath={intendedPath}
        onNavigate={onNavigate}
        onGoogleSignIn={handleGoogleSignIn}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F4] flex flex-col">
      <header className="w-full border-b border-stone-200/70 bg-white/80 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <BrandLogo size="md" />
          <div className="flex items-center gap-4">
            <span className="hidden sm:inline text-sm text-stone-600 truncate max-w-[220px]">
              {user.displayName || user.email}
            </span>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>



      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-stone-200/80 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-stone-900 mb-2">
            <Layers className="w-5 h-5 text-[#F25C2A] shrink-0" />
            <h1 className="text-xl font-bold tracking-tight">Set up your team workspace</h1>
          </div>
          <p className="text-sm text-stone-600 mb-6">
            Create a new shared ledger for your squad, or enter an invite code from a teammate.
          </p>

          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setFormError('');
              }}
              className={`py-2 px-3 text-sm font-medium rounded-lg transition-colors cursor-pointer min-h-[40px] ${
                mode === 'create'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Create Team
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setFormError('');
              }}
              className={`py-2 px-3 text-sm font-medium rounded-lg transition-colors cursor-pointer min-h-[40px] ${
                mode === 'join'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Join with Code
            </button>
          </div>

          <form onSubmit={handleWorkspaceSubmit} className="space-y-4">
            {mode === 'create' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Team Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. ByteBuilders Squad"
                    className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1.5">
                    Default Fee Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
                  >
                    {Object.entries(CURRENCY_META).map(([code, meta]) => (
                      <option key={code} value={code}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">
                  Team Invite Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="CREW-XXXXXX"
                  className="w-full px-3.5 py-2 text-sm font-mono uppercase text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
                />
              </div>
            )}

            <DropdownWithCustom
              label="Your Primary Role / Specialty"
              value={specialty}
              options={SPECIALTY_SUGGESTIONS}
              onChange={setSpecialty}
              maxLength={80}
              placeholder="Enter custom specialty..."
            />

            {formError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[40px]"
            >
              {submitting
                ? mode === 'create'
                  ? 'Creating workspace...'
                  : 'Joining team...'
                : mode === 'create'
                  ? 'Create Team Workspace'
                  : 'Join Team Workspace'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
