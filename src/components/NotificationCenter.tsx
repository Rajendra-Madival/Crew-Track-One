import React, { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCheck, Clock, Coins, X } from 'lucide-react';
import type { AppNotification } from '../types/tracker';

interface NotificationCenterProps {
  isOpen: boolean;
  notifications: AppNotification[];
  browserAlertsEnabled: boolean;
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onToggleBrowserAlerts: () => Promise<void>;
  browserPermissionStatus: string;
  onSelectNotification: (notif: AppNotification) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  notifications,
  browserAlertsEnabled,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onToggleBrowserAlerts,
  browserPermissionStatus,
  onSelectNotification,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | 'deadline' | 'payment'>('all');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'deadline') return n.category === 'deadline';
    if (filter === 'payment') return n.category === 'payment';
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-stone-900/25 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Notifications"
        className="relative z-10 w-full sm:max-w-md bg-white border-l border-stone-200 h-full flex flex-col overflow-hidden"
      >
        <header className="px-5 py-4 border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900">Notifications</h2>
            <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
              {unreadCount} unread · {notifications.length} total alerts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Browser Alerts & Filter Bar */}
        <div className="px-5 py-3 border-b border-stone-200/80 bg-stone-50/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleBrowserAlerts}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer min-h-[40px] ${
                browserAlertsEnabled
                  ? 'text-white bg-stone-900 border-stone-900'
                  : 'text-stone-700 bg-white border-stone-200 hover:bg-stone-100'
              }`}
            >
              {browserAlertsEnabled ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              {browserAlertsEnabled ? 'Browser Alerts Active' : 'Enable Browser Alerts'}
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer min-h-[38px]"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {browserPermissionStatus && (
            <p className="text-xs text-stone-600">{browserPermissionStatus}</p>
          )}

          <select
            aria-label="Filter notifications"
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value as 'all' | 'unread' | 'deadline' | 'payment')
            }
            className="w-full px-3 py-2 text-xs font-medium text-stone-800 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
          >
            <option value="all">Show: All Alerts ({notifications.length})</option>
            <option value="unread">Unread Only ({unreadCount})</option>
            <option value="deadline">Deadline Alerts</option>
            <option value="payment">Payment Alerts</option>
          </select>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
          {filtered.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-stone-900">All caught up</p>
              <p className="text-xs text-stone-500 mt-1">
                Upcoming registration deadlines and pending teammate payments appear here.
              </p>
            </div>
          ) : (
            filtered.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  onMarkRead(n.id);
                  onSelectNotification(n);
                }}
                className={`px-5 py-4 hover:bg-stone-50 transition-colors cursor-pointer flex items-start gap-3 ${
                  !n.read ? 'bg-[#F25C2A]/[0.05]' : ''
                }`}
              >
                <div
                  className={`mt-0.5 shrink-0 ${
                    n.severity === 'critical'
                      ? 'text-red-600'
                      : n.severity === 'warning'
                        ? 'text-[#F25C2A]'
                        : 'text-stone-700'
                  }`}
                >
                  {n.category === 'deadline' ? (
                    <Clock className="w-4 h-4" />
                  ) : (
                    <Coins className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm leading-snug ${
                      !n.read ? 'font-semibold text-stone-900' : 'font-medium text-stone-700'
                    }`}
                  >
                    {n.title}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">{n.detail}</p>
                </div>

                {!n.read && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMarkRead(n.id);
                    }}
                    className="text-xs font-medium text-[#c94418] hover:text-[#a83611] shrink-0 px-2 py-1 rounded-lg hover:bg-[#F25C2A]/10 cursor-pointer"
                  >
                    Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
