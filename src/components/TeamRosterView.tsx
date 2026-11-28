import React, { useState } from 'react';
import { Check, Copy, RefreshCw, Shield } from 'lucide-react';
import {
  CURRENCY_META,
  SPECIALTY_SUGGESTIONS,
  type CurrencyCode,
  type Opportunity,
  type TeamMember,
  type TeamWorkspace,
} from '../types/tracker';
import { DropdownWithCustom } from './DropdownWithCustom';

interface TeamRosterViewProps {
  team: TeamWorkspace;
  members: TeamMember[];
  opportunities: Opportunity[];
  currentUserId: string;
  isAdmin: boolean;
  onUpdateSettings: (updates: { name: string; currency: CurrencyCode }) => Promise<void>;
  onRegenerateInvite: () => Promise<string>;
  onUpdateMember: (
    member: TeamMember,
    updates: { specialty?: string; role?: 'admin' | 'member' },
  ) => Promise<void>;
}

export const TeamRosterView: React.FC<TeamRosterViewProps> = ({
  team,
  members,
  opportunities,
  currentUserId,
  isAdmin,
  onUpdateSettings,
  onRegenerateInvite,
  onUpdateMember,
}) => {
  const [copied, setCopied] = useState(false);
  const [teamName, setTeamName] = useState(team.name);
  const [currency, setCurrency] = useState<CurrencyCode>(team.currency);
  const [savingSettings, setSavingSettings] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(team.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback(`Invite code: ${team.inviteCode}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingSettings(true);
    setFeedback('');
    try {
      await onUpdateSettings({ name: teamName, currency });
      setFeedback('Workspace settings saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRegenerate = async () => {
    if (!isAdmin) return;
    setRegenerating(true);
    setFeedback('');
    try {
      await onRegenerateInvite();
      setFeedback('Generated a fresh invite code.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to regenerate code.');
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-stone-200/80 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">Invite Teammates</h2>
            <p className="text-xs text-stone-500 mt-1">
              Share this invite code with teammates so they can sign in with Google and join{' '}
              <span className="font-medium text-stone-900">{team.name}</span>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl font-mono text-sm font-semibold text-stone-900 tracking-wide min-h-[40px] flex items-center">
              {team.inviteCode}
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer shrink-0 min-h-[40px]"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              {regenerating ? 'Rotating code...' : 'Generate new invite code'}
            </button>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-stone-200/80 rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-stone-900">Workspace Settings</h2>
          <p className="text-xs text-stone-500 mt-1 mb-4">
            {isAdmin
              ? 'Update your shared team name or default fee currency.'
              : 'Only workspace admins can modify workspace settings.'}
          </p>

          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Team Name</label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={100}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 disabled:bg-stone-50 disabled:text-stone-500 min-h-[40px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Default Currency
              </label>
              <select
                disabled={!isAdmin}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 disabled:bg-stone-50 disabled:text-stone-500 min-h-[40px]"
              >
                {Object.entries(CURRENCY_META).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-1">
                <span className="text-xs text-stone-600">{feedback}</span>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-4 py-2 text-sm font-medium text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[40px]"
                >
                  {savingSettings ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            )}
          </form>
        </section>
      </div>

      <section className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200/80 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">Team Members</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {members.length} {members.length === 1 ? 'member' : 'members'} in this workspace
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200/80 bg-stone-50/70 text-xs font-medium text-stone-500">
                <th className="py-3 px-6">Member</th>
                <th className="py-3 px-4">Primary Specialty</th>
                <th className="py-3 px-4 text-right">Assigned Events</th>
                <th className="py-3 px-6 text-right">Workspace Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {members.map((m) => {
                const assignedCount = opportunities.filter(
                  (o) =>
                    o.status !== 'archived' && o.participants.some((p) => p.uid === m.uid),
                ).length;
                const canEditSpecialty = isAdmin || m.uid === currentUserId;
                const isOwner = m.uid === team.ownerId;

                return (
                  <tr key={m.uid} className="hover:bg-stone-50/70">
                    <td className="py-3.5 px-6 align-top">
                      <div className="flex items-center gap-3">
                        {m.photoURL ? (
                          <img
                            src={m.photoURL}
                            alt={m.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center shrink-0">
                            {m.displayName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-stone-900 truncate">
                            {m.displayName}
                            {m.uid === currentUserId ? ' (You)' : ''}
                          </p>
                          {isOwner && (
                            <p className="text-xs text-stone-500 flex items-center gap-1">
                              <Shield className="w-3 h-3 text-[#F25C2A]" />
                              Workspace Owner
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 min-w-[200px] align-top">
                      {canEditSpecialty ? (
                        <DropdownWithCustom
                          compact
                          ariaLabel={`Specialty for ${m.displayName}`}
                          value={m.specialty}
                          options={SPECIALTY_SUGGESTIONS}
                          onChange={(nextVal) => onUpdateMember(m, { specialty: nextVal })}
                          maxLength={80}
                          placeholder="Custom specialty..."
                        />
                      ) : (
                        <span className="text-xs text-stone-600">{m.specialty || 'Member'}</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-stone-700 align-top">
                      {assignedCount}
                    </td>

                    <td className="py-3.5 px-6 text-right align-top">
                      {isAdmin && !isOwner ? (
                        <select
                          value={m.role}
                          onChange={(e) =>
                            onUpdateMember(m, { role: e.target.value as 'admin' | 'member' })
                          }
                          aria-label={`Workspace role for ${m.displayName}`}
                          className="text-xs font-medium text-stone-800 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-stone-900"
                        >
                          <option value="member">Member</option>
                          <option value="admin">Admin</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-stone-700 capitalize">
                          {m.role}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
