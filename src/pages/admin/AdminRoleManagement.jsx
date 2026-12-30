// dhanish — 30-12-2026: Super Admin Role & Permission Management Dashboard (/admin/role-management)

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  UserCog,
  History,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  X,
  Lock,
} from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useToast } from '../../context/ToastContext';
import { ROLES } from '../../utils/rbac';
import {
  PERMISSION_METADATA,
  listUserProfiles,
  updateUserRoleAndPermissions,
  listRoleAuditLogs,
} from '../../services/roleManagementService';

const ROLE_BADGE_STYLES = {
  super_admin: 'bg-[#8E3A59] text-white',
  admin: 'bg-[#1E1A1D] text-white',
  manager: 'bg-[#EEF2FF] text-[#4338CA] border border-indigo-200',
  customer: 'bg-[#FAF7F5] text-[#6E6368] border border-[#EDE4E6]',
};

const ROLE_OPTIONS = [
  { value: ROLES.CUSTOMER, label: 'Customer', desc: 'Standard storefront & appointment client.' },
  { value: ROLES.MANAGER, label: 'Manager', desc: 'Studio operations with granular permissions below.' },
  { value: ROLES.ADMIN, label: 'Admin', desc: 'Full business management, payments, refunds & reports.' },
  { value: ROLES.SUPER_ADMIN, label: 'Super Admin', desc: 'Owner-level access including staff role management & audit logs.' },
];

export default function AdminRoleManagement() {
  const { adminUser } = useAdminAuth();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'audit'
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Edit modal & confirmation state
  const [editingUser, setEditingUser] = useState(null);
  const [draftRole, setDraftRole] = useState(ROLES.CUSTOMER);
  const [draftPermissions, setDraftPermissions] = useState([]);
  const [draftIsActive, setDraftIsActive] = useState(true);
  const [confirmStep, setConfirmStep] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRows, logRows] = await Promise.all([
        listUserProfiles({ search, roleFilter, statusFilter }),
        listRoleAuditLogs(50),
      ]);
      setUsers(profileRows);
      setAuditLogs(logRows);
    } catch (err) {
      setError(err.message || 'Failed to load role management data.');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const userEmailById = useMemo(() => {
    const map = {};
    users.forEach((u) => {
      map[u.id] = u.email;
    });
    return map;
  }, [users]);

  const openEditor = (target) => {
    setEditingUser(target);
    setDraftRole(target.role || ROLES.CUSTOMER);
    setDraftPermissions(Array.isArray(target.permissions) ? [...target.permissions] : []);
    setDraftIsActive(target.is_active !== false);
    setConfirmStep(false);
    setModalError(null);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditingUser(null);
    setConfirmStep(false);
    setModalError(null);
  };

  const togglePermission = (permKey) => {
    setDraftPermissions((prev) =>
      prev.includes(permKey) ? prev.filter((p) => p !== permKey) : [...prev, permKey]
    );
  };

  const isEditingSelf = Boolean(editingUser && adminUser && editingUser.id === adminUser.id);

  const hasPendingChanges = useMemo(() => {
    if (!editingUser) return false;
    const origPerms = Array.isArray(editingUser.permissions) ? [...editingUser.permissions].sort() : [];
    const nextPerms = draftRole === ROLES.MANAGER ? [...draftPermissions].sort() : [];
    return (
      draftRole !== editingUser.role ||
      draftIsActive !== (editingUser.is_active !== false) ||
      JSON.stringify(origPerms) !== JSON.stringify(nextPerms)
    );
  }, [editingUser, draftRole, draftPermissions, draftIsActive]);

  const handleConfirmSave = async () => {
    if (!editingUser || !adminUser) return;
    setIsSaving(true);
    setModalError(null);

    try {
      const actorProfile = {
        id: adminUser.id,
        role: adminUser.role,
        permissions: adminUser.permissions || [],
        is_active: adminUser.isActive !== false,
      };

      await updateUserRoleAndPermissions({
        actorProfile,
        targetUserId: editingUser.id,
        nextRole: draftRole,
        nextPermissions: draftRole === ROLES.MANAGER ? draftPermissions : [],
        nextIsActive: draftIsActive,
      });

      addToast(`Updated role & access for ${editingUser.email}`, 'success');
      setEditingUser(null);
      setConfirmStep(false);
      await loadData();
    } catch (err) {
      setModalError(err.message || 'Could not update user permissions.');
      setConfirmStep(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#8E3A59]">
            <ShieldCheck className="w-4 h-4" />
            <span>Super Admin Access Control</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D] mt-0.5">
            Role &amp; Permission Management
          </h1>
          <p className="text-xs text-[#6E6368] mt-1">
            Promote email or Google-authenticated customers to Manager or Admin, assign granular Manager permissions, and review audited privilege changes.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="px-4 py-2 rounded-full bg-white border border-[#EDE4E6] hover:border-[#8E3A59] text-xs font-semibold text-[#1E1A1D] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#EDE4E6] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'users'
              ? 'bg-[#8E3A59] text-white'
              : 'bg-white border border-[#EDE4E6] text-[#6E6368] hover:text-[#1E1A1D]'
          }`}
        >
          <UserCog className="w-3.5 h-3.5" />
          <span>Users &amp; Roles ({users.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'audit'
              ? 'bg-[#8E3A59] text-white'
              : 'bg-white border border-[#EDE4E6] text-[#6E6368] hover:text-[#1E1A1D]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Audit History ({auditLogs.length})</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#FFF1F2] border border-[#E85D75]/30 text-[#BE123C] text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === 'users' ? (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white rounded-2xl border border-[#EDE4E6] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-[#6E6368] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by email or customer name (including Google accounts)..."
                aria-label="Search users by email or name"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] text-xs text-[#1E1A1D] focus:border-[#8E3A59]"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by role"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] text-xs text-[#1E1A1D]"
              >
                <option value="all">All Roles</option>
                <option value="customer">Customer</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by account status"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] text-xs text-[#1E1A1D]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white rounded-3xl border border-[#EDE4E6] overflow-hidden shadow-xs">
            {loading ? (
              <div className="p-10 text-center text-xs text-[#6E6368]">Loading user accounts...</div>
            ) : users.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6E6368]">
                No user profiles match your current search or filter criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAF7F5] border-b border-[#EDE4E6] text-[11px] uppercase tracking-wider text-[#6E6368]">
                      <th className="py-3 px-4 font-semibold">User</th>
                      <th className="py-3 px-4 font-semibold">Role</th>
                      <th className="py-3 px-4 font-semibold">Manager Permissions</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE4E6] text-xs">
                    {users.map((u) => {
                      const isSelf = adminUser && u.id === adminUser.id;
                      const perms = Array.isArray(u.permissions) ? u.permissions : [];
                      return (
                        <tr key={u.id} className="hover:bg-[#FAF7F5]/60">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-[#1E1A1D]">
                              {u.full_name || 'Unnamed User'}{' '}
                              {isSelf && (
                                <span className="text-[10px] text-[#8E3A59] font-bold">(You)</span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#6E6368]">{u.email}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                ROLE_BADGE_STYLES[u.role] || ROLE_BADGE_STYLES.customer
                              }`}
                            >
                              {(u.role || 'customer').replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 max-w-xs">
                            {u.role === ROLES.ADMIN || u.role === ROLES.SUPER_ADMIN ? (
                              <span className="text-[11px] text-[#6E6368]">All operational permissions</span>
                            ) : u.role === ROLES.MANAGER ? (
                              perms.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {perms.map((p) => (
                                    <span
                                      key={p}
                                      className="px-2 py-0.5 rounded-full bg-[#F8EEF0] text-[#8E3A59] text-[10px] font-medium"
                                    >
                                      {p}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#B45309]">No permissions assigned</span>
                              )
                            ) : (
                              <span className="text-[11px] text-[#A89FA4]">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {u.is_active !== false ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E]">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BE123C]">
                                <XCircle className="w-3.5 h-3.5" /> Inactive
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditor(u)}
                              className="px-3.5 py-1.5 rounded-full border border-[#EDE4E6] bg-white hover:border-[#8E3A59] hover:text-[#8E3A59] text-xs font-semibold text-[#1E1A1D] cursor-pointer transition-colors"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Audit History Tab */
        <div className="bg-white rounded-3xl border border-[#EDE4E6] overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-10 text-center text-xs text-[#6E6368]">Loading audit history...</div>
          ) : auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#6E6368]">
              No role or permission changes have been recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#EDE4E6]">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 sm:p-5 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1E1A1D]">
                      {log.action} — {userEmailById[log.entity_id] || log.entity_id}
                    </span>
                    <span className="text-[11px] text-[#6E6368]">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6E6368] flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Before:{' '}
                      <strong className="text-[#1E1A1D]">
                        {log.before_state?.role || '—'} ({log.before_state?.is_active ? 'active' : 'inactive'})
                      </strong>
                    </span>
                    <span>
                      After:{' '}
                      <strong className="text-[#8E3A59]">
                        {log.after_state?.role || '—'} ({log.after_state?.is_active ? 'active' : 'inactive'})
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Role & Permission Editor Modal with Confirmation */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#EDE4E6] max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#EDE4E6] pb-4">
              <div>
                <h2 className="font-serif text-xl text-[#1E1A1D]">Manage Access</h2>
                <p className="text-xs text-[#6E6368]">
                  {editingUser.full_name || 'User'} • {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-[#6E6368] hover:text-[#1E1A1D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-[#FFF1F2] border border-[#E85D75]/30 text-[#BE123C] text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            {isEditingSelf && (
              <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-amber-200 text-[#B45309] text-xs flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Super Admin protection active: you cannot demote or deactivate your own account.
                </span>
              </div>
            )}

            {!confirmStep ? (
              <div className="space-y-5 text-xs">
                {/* Role Selection */}
                <div className="space-y-2">
                  <label className="block font-semibold text-[#1E1A1D]">Assigned Role</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ROLE_OPTIONS.map((opt) => {
                      const disabled = isEditingSelf && opt.value !== ROLES.SUPER_ADMIN;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={disabled}
                          onClick={() => setDraftRole(opt.value)}
                          className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            draftRole === opt.value
                              ? 'border-[#8E3A59] bg-[#F8EEF0]'
                              : 'border-[#EDE4E6] bg-[#FAF7F5] hover:border-[#8E3A59]/50'
                          }`}
                        >
                          <p className="font-semibold text-[#1E1A1D]">{opt.label}</p>
                          <p className="text-[11px] text-[#6E6368] mt-0.5">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Granular Manager Permissions */}
                {draftRole === ROLES.MANAGER && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-[#1E1A1D]">
                        Granular Manager Permissions ({draftPermissions.length}/11)
                      </label>
                      <button
                        type="button"
                        onClick={() => setDraftPermissions([])}
                        className="text-[11px] text-[#8E3A59] hover:underline cursor-pointer"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                      {PERMISSION_METADATA.map((perm) => {
                        const checked = draftPermissions.includes(perm.key);
                        return (
                          <label
                            key={perm.key}
                            className={`p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer ${
                              checked ? 'border-[#8E3A59] bg-[#F8EEF0]/60' : 'border-[#EDE4E6] bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePermission(perm.key)}
                              className="mt-0.5 accent-[#8E3A59]"
                            />
                            <div>
                              <p className="font-semibold text-[#1E1A1D] text-[11px]">{perm.label}</p>
                              <p className="text-[10px] text-[#6E6368] leading-snug">{perm.description}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Account Active Toggle */}
                <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E6] flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-[#1E1A1D]">Account Active</p>
                    <p className="text-[11px] text-[#6E6368]">
                      Deactivated accounts are immediately blocked from signing in and accessing protected routes.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftIsActive}
                    disabled={isEditingSelf}
                    onChange={(e) => setDraftIsActive(e.target.checked)}
                    aria-label="Account active status"
                    className="w-4 h-4 accent-[#8E3A59] cursor-pointer disabled:cursor-not-allowed"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#EDE4E6]">
                  <button
                    type="button"
                    onClick={closeEditor}
                    className="px-4 py-2 rounded-full border border-[#EDE4E6] text-[#6E6368] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!hasPendingChanges}
                    onClick={() => setConfirmStep(true)}
                    className="px-5 py-2 rounded-full bg-[#8E3A59] hover:bg-[#742E48] text-white font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Review &amp; Confirm Change
                  </button>
                </div>
              </div>
            ) : (
              /* Explicit Confirmation Step */
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-[#FFFBEB] border border-amber-200 text-[#B45309] flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-[#1E1A1D]">Confirm Sensitive Privilege Change</p>
                    <p>
                      This change takes effect immediately in Supabase RLS and will be permanently recorded in the security audit log.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E6] space-y-2">
                  <p>
                    <span className="text-[#6E6368]">Account:</span>{' '}
                    <strong className="text-[#1E1A1D]">{editingUser.email}</strong>
                  </p>
                  <p>
                    <span className="text-[#6E6368]">Role:</span>{' '}
                    <span className="line-through text-[#6E6368]">{editingUser.role}</span> →{' '}
                    <strong className="text-[#8E3A59]">{draftRole}</strong>
                  </p>
                  <p>
                    <span className="text-[#6E6368]">Status:</span>{' '}
                    <strong className="text-[#1E1A1D]">{draftIsActive ? 'Active' : 'Inactive'}</strong>
                  </p>
                  {draftRole === ROLES.MANAGER && (
                    <p>
                      <span className="text-[#6E6368]">Permissions:</span>{' '}
                      <strong className="text-[#1E1A1D]">
                        {draftPermissions.length > 0 ? draftPermissions.join(', ') : 'None'}
                      </strong>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#EDE4E6]">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setConfirmStep(false)}
                    className="px-4 py-2 rounded-full border border-[#EDE4E6] text-[#6E6368] font-semibold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleConfirmSave}
                    className="px-5 py-2 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? 'Applying Change...' : 'Apply Audited Change'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
