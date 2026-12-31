// dhanish — 31-12-2026: Complete Admin Staff Directory, Service Assignments, IST Weekly Schedules, Time-Off & Studio Holidays UI

import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Calendar,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Archive,
  X,
  Upload,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Trash2,
  SlidersHorizontal,
  Clock,
} from 'lucide-react';
import {
  archiveAdminStaff,
  assignServiceToStaff,
  createAdminStaff,
  createStaffTimeOff,
  createStudioHoliday,
  deleteStaffTimeOff,
  deleteStudioHoliday,
  fetchAdminStaffDetail,
  fetchAdminStaffList,
  fetchStudioHolidays,
  saveStaffWeeklySchedule,
  unassignServiceFromStaff,
  updateAdminStaff,
} from '../../services/adminStaffService';
import { uploadImageToCloudinary, validateImageFile } from '../../services/cloudinaryService';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import { useToast } from '../../context/ToastContext';

const WEEKDAYS = [
  { dow: 1, label: 'Monday' },
  { dow: 2, label: 'Tuesday' },
  { dow: 3, label: 'Wednesday' },
  { dow: 4, label: 'Thursday' },
  { dow: 5, label: 'Friday' },
  { dow: 6, label: 'Saturday' },
  { dow: 0, label: 'Sunday' },
];

const EMPTY_PROFILE = {
  id: null,
  displayName: '',
  specialty: '',
  bio: '',
  avatarUrl: '',
  isActive: true,
};

function buildDefaultWeek(existing = []) {
  const byDow = new Map(existing.map((s) => [s.dayOfWeek, s]));
  return WEEKDAYS.map(({ dow, label }) => {
    const found = byDow.get(dow);
    return {
      dayOfWeek: dow,
      label,
      isWorking: found ? Boolean(found.isWorking) : dow !== 0,
      startTime: found?.startTime || '10:00',
      endTime: found?.endTime || '19:00',
    };
  });
}

function formatDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminStaff() {
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('staff'); // 'staff' | 'holidays'

  // Staff directory state
  const [staffList, setStaffList] = useState([]);
  const [canManageProfiles, setCanManageProfiles] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create / Edit Staff Profile modal
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [profileForm, setProfileForm] = useState(EMPTY_PROFILE);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Manage Staff Operations drawer (Assignments + Weekly Schedule + Time-Off)
  const [manageStaffId, setManageStaffId] = useState(null);
  const [staffDetail, setStaffDetail] = useState(null);
  const [availableServices, setAvailableServices] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [weekDraft, setWeekDraft] = useState(buildDefaultWeek());
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Time-off form inside Manage drawer
  const [timeOffStart, setTimeOffStart] = useState('');
  const [timeOffEnd, setTimeOffEnd] = useState('');
  const [timeOffReason, setTimeOffReason] = useState('');
  const [timeOffConflicts, setTimeOffConflicts] = useState([]);
  const [savingTimeOff, setSavingTimeOff] = useState(false);

  // Studio Holidays tab state
  const [holidays, setHolidays] = useState([]);
  const [holidaysLoading, setHolidaysLoading] = useState(false);
  const [holidayForm, setHolidayForm] = useState({
    holidayDate: '',
    name: '',
    isFullDay: true,
    startTime: '12:00',
    endTime: '15:00',
  });
  const [savingHoliday, setSavingHoliday] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminStaffList({ page: 1, pageSize: 50, status: statusFilter, q: appliedSearch });
      setStaffList(res.staff || []);
      setCanManageProfiles(Boolean(res.canManageStaffProfiles));
    } catch (err) {
      setError(err?.message || 'Unable to load staff directory.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, appliedSearch]);

  const loadHolidays = useCallback(async () => {
    setHolidaysLoading(true);
    try {
      const res = await fetchStudioHolidays();
      setHolidays(res.holidays || []);
    } catch (err) {
      addToast(err?.message || 'Unable to load studio holidays.', 'error');
    } finally {
      setHolidaysLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    if (activeTab === 'holidays') loadHolidays();
  }, [activeTab, loadHolidays]);

  const openManageDrawer = async (staffId) => {
    setManageStaffId(staffId);
    setStaffDetail(null);
    setDetailLoading(true);
    setTimeOffConflicts([]);
    try {
      const res = await fetchAdminStaffDetail(staffId);
      setStaffDetail(res.staff);
      setAvailableServices(res.availableServices || []);
      setWeekDraft(buildDefaultWeek(res.staff?.schedules || []));
    } catch (err) {
      addToast(err?.message || 'Unable to load staff details.', 'error');
      setManageStaffId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validationErr = validateImageFile(file);
    if (validationErr) {
      addToast(validationErr, 'error');
      e.target.value = '';
      return;
    }
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadImageToCloudinary(file, { folder: 'nail-art-staff' });
      if (uploaded.isLocalPreview) {
        addToast('Cloudinary preset not configured; enter an HTTPS URL or configure Cloudinary.', 'error');
      } else {
        setProfileForm((prev) => ({ ...prev, avatarUrl: uploaded.url }));
        addToast('Avatar uploaded.', 'success');
      }
    } catch (err) {
      addToast(err?.message || 'Upload failed.', 'error');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (savingProfile || uploadingAvatar) return;
    setSavingProfile(true);
    try {
      const payload = {
        ...(profileForm.id ? { id: profileForm.id } : {}),
        displayName: profileForm.displayName.trim(),
        specialty: profileForm.specialty.trim(),
        bio: profileForm.bio.trim(),
        avatarUrl: profileForm.avatarUrl.trim() || null,
        isActive: Boolean(profileForm.isActive),
      };
      if (profileForm.id) {
        await updateAdminStaff(payload);
        addToast(`Updated "${payload.displayName}".`, 'success');
      } else {
        await createAdminStaff(payload);
        addToast(`Created staff profile "${payload.displayName}".`, 'success');
      }
      setProfileDrawerOpen(false);
      await loadStaff();
    } catch (err) {
      addToast(err?.message || 'Could not save staff profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleArchiveStaff = async (member) => {
    if (!window.confirm(`Archive "${member.displayName}"? Existing appointment history will be preserved.`)) return;
    try {
      const res = await archiveAdminStaff(member.id);
      addToast(res.message || 'Staff member archived.', 'info');
      await loadStaff();
    } catch (err) {
      addToast(err?.message || 'Could not archive staff member.', 'error');
    }
  };

  const handleToggleAssignment = async (serviceId, currentlyAssigned) => {
    if (!staffDetail) return;
    try {
      if (currentlyAssigned) {
        await unassignServiceFromStaff({ staffId: staffDetail.id, serviceId });
        addToast('Service unassigned.', 'info');
      } else {
        await assignServiceToStaff({ staffId: staffDetail.id, serviceId });
        addToast('Service assigned.', 'success');
      }
      await Promise.all([openManageDrawer(staffDetail.id), loadStaff()]);
    } catch (err) {
      addToast(err?.message || 'Could not update assignment.', 'error');
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!staffDetail || savingSchedule) return;
    setSavingSchedule(true);
    try {
      await saveStaffWeeklySchedule({
        staffId: staffDetail.id,
        days: weekDraft.map((d) => ({
          dayOfWeek: d.dayOfWeek,
          isWorking: d.isWorking,
          startTime: d.startTime,
          endTime: d.endTime,
        })),
      });
      addToast('Weekly IST schedule saved.', 'success');
      await openManageDrawer(staffDetail.id);
    } catch (err) {
      addToast(err?.message || 'Could not save schedule.', 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleCreateTimeOff = async (acknowledgeConflicts = false) => {
    if (!staffDetail || savingTimeOff) return;
    if (!timeOffStart || !timeOffEnd) {
      addToast('Select both start and end date/time.', 'error');
      return;
    }
    setSavingTimeOff(true);
    try {
      await createStaffTimeOff({
        staffId: staffDetail.id,
        startAt: new Date(timeOffStart).toISOString(),
        endAt: new Date(timeOffEnd).toISOString(),
        reason: timeOffReason.trim(),
        acknowledgeConflicts,
      });
      addToast('Staff time-off saved.', 'success');
      setTimeOffStart('');
      setTimeOffEnd('');
      setTimeOffReason('');
      setTimeOffConflicts([]);
      await openManageDrawer(staffDetail.id);
    } catch (err) {
      if (err?.code === 'APPOINTMENT_CONFLICT' && Array.isArray(err?.data?.conflicts)) {
        setTimeOffConflicts(err.data.conflicts);
        addToast('Existing active appointments overlap this time-off. Review conflicts before confirming.', 'error');
      } else {
        addToast(err?.message || 'Could not save time-off.', 'error');
      }
    } finally {
      setSavingTimeOff(false);
    }
  };

  const handleDeleteTimeOff = async (id) => {
    try {
      await deleteStaffTimeOff(id);
      addToast('Time-off removed.', 'info');
      if (staffDetail) await openManageDrawer(staffDetail.id);
    } catch (err) {
      addToast(err?.message || 'Could not remove time-off.', 'error');
    }
  };

  const handleCreateHoliday = async (e) => {
    e.preventDefault();
    if (savingHoliday) return;
    setSavingHoliday(true);
    try {
      await createStudioHoliday({
        holidayDate: holidayForm.holidayDate,
        name: holidayForm.name.trim(),
        isFullDay: holidayForm.isFullDay,
        ...(holidayForm.isFullDay ? {} : { startTime: holidayForm.startTime, endTime: holidayForm.endTime }),
      });
      addToast('Studio closure added.', 'success');
      setHolidayForm({ holidayDate: '', name: '', isFullDay: true, startTime: '12:00', endTime: '15:00' });
      await loadHolidays();
    } catch (err) {
      addToast(err?.message || 'Could not save studio holiday.', 'error');
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (h) => {
    if (!window.confirm(`Remove studio holiday "${h.name}" on ${h.holidayDate}?`)) return;
    try {
      await deleteStudioHoliday(h.id);
      addToast('Studio holiday removed.', 'info');
      await loadHolidays();
    } catch (err) {
      addToast(err?.message || 'Could not remove holiday.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">
            Staff, Schedules &amp; Studio Holidays
          </h1>
          <p className="text-xs text-[#7A7279] mt-1">
            Manage artists, service assignments, weekly Asia/Kolkata schedules, leave, and closures.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'staff'
                ? 'bg-[#8E3A59] text-white'
                : 'bg-white border border-[#F0E6E5] text-[#1E1A1D]'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Staff Directory
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('holidays')}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'holidays'
                ? 'bg-[#8E3A59] text-white'
                : 'bg-white border border-[#F0E6E5] text-[#1E1A1D]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" /> Studio Holidays
          </button>
        </div>
      </div>

      {/* TAB 1: STAFF DIRECTORY */}
      {activeTab === 'staff' && (
        <div className="space-y-5">
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-4 flex flex-col sm:flex-row gap-3 items-center justify-between text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchInput.trim());
              }}
              className="flex flex-1 flex-wrap gap-2 w-full"
            >
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#A89FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search artist name or specialty..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Archived</option>
              </select>
              <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#8E3A59] text-white font-semibold cursor-pointer">
                Search
              </button>
            </form>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadStaff}
                className="p-2.5 rounded-xl border border-[#F0E6E5] bg-white cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#8E3A59] ${loading ? 'animate-spin' : ''}`} />
              </button>
              {canManageProfiles && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileForm(EMPTY_PROFILE);
                    setProfileDrawerOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#1E1A1D] hover:bg-[#8E3A59] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Staff
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="bg-white rounded-3xl border border-[#F0E6E5] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F5] text-[#7A7279] border-b border-[#F0E6E5] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5">Artist</th>
                    <th className="px-4 py-3.5">Specialty</th>
                    <th className="px-4 py-3.5">Services / Bookings</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6E5]">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#7A7279]">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59] mb-2" />
                        Loading staff...
                      </td>
                    </tr>
                  ) : staffList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#7A7279]">
                        <Users className="w-6 h-6 mx-auto text-[#D4C5C8] mb-2" />
                        No staff profiles found.
                      </td>
                    </tr>
                  ) : (
                    staffList.map((member) => (
                      <tr key={member.id} className="hover:bg-[#FAF7F5]/60">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full overflow-hidden bg-[#F8EEF0] border border-[#F0E6E5] shrink-0">
                              <ImageWithFallback
                                src={member.avatarUrl}
                                alt={member.displayName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="font-semibold text-[#1E1A1D]">{member.displayName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[#6E6368]">{member.specialty || '—'}</td>
                        <td className="px-4 py-3.5 text-[#6E6368]">
                          {member.assignedServiceCount} services • {member.appointmentCount} bookings
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold ${
                              member.isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            {member.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                            {member.isActive ? 'Active' : 'Archived'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openManageDrawer(member.id)}
                              className="px-3 py-1.5 rounded-xl bg-[#FAF7F5] hover:bg-[#8E3A59] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" /> Schedule &amp; Services
                            </button>
                            {canManageProfiles && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProfileForm({
                                      id: member.id,
                                      displayName: member.displayName,
                                      specialty: member.specialty,
                                      bio: member.bio,
                                      avatarUrl: member.avatarUrl || '',
                                      isActive: member.isActive,
                                    });
                                    setProfileDrawerOpen(true);
                                  }}
                                  className="p-2 rounded-xl bg-[#FAF7F5] hover:bg-[#1E1A1D] hover:text-white cursor-pointer"
                                  title="Edit Profile"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {member.isActive && (
                                  <button
                                    type="button"
                                    onClick={() => handleArchiveStaff(member)}
                                    className="p-2 rounded-xl bg-[#FAF7F5] hover:bg-rose-600 hover:text-white text-[#7A7279] cursor-pointer"
                                    title="Archive Staff"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STUDIO HOLIDAYS & PARTIAL CLOSURES */}
      {activeTab === 'holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start text-xs">
          <form
            onSubmit={handleCreateHoliday}
            className="lg:col-span-5 bg-white rounded-3xl border border-[#F0E6E5] p-6 space-y-4"
          >
            <h2 className="font-serif text-xl text-[#1E1A1D]">Add Studio Holiday / Closure</h2>
            <div>
              <label className="block font-medium text-[#1E1A1D] mb-1">Holiday Name *</label>
              <input
                type="text"
                required
                value={holidayForm.name}
                onChange={(e) => setHolidayForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Diwali Studio Holiday"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E1A1D] mb-1">Date (Asia/Kolkata) *</label>
              <input
                type="date"
                required
                value={holidayForm.holidayDate}
                onChange={(e) => setHolidayForm((p) => ({ ...p, holidayDate: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={holidayForm.isFullDay}
                onChange={(e) => setHolidayForm((p) => ({ ...p, isFullDay: e.target.checked }))}
              />
              <span className="font-medium text-[#1E1A1D]">Full-day studio closure</span>
            </label>
            {!holidayForm.isFullDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Closed From (IST)</label>
                  <input
                    type="time"
                    value={holidayForm.startTime}
                    onChange={(e) => setHolidayForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Closed Until (IST)</label>
                  <input
                    type="time"
                    value={holidayForm.endTime}
                    onChange={(e) => setHolidayForm((p) => ({ ...p, endTime: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={savingHoliday}
              className="w-full py-3 rounded-xl bg-[#8E3A59] hover:bg-[#1E1A1D] text-white font-semibold cursor-pointer"
            >
              {savingHoliday ? 'Saving...' : 'Save Studio Closure'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#F0E6E5] p-6 space-y-4">
            <h2 className="font-serif text-xl text-[#1E1A1D]">Scheduled Studio Closures ({holidays.length})</h2>
            {holidaysLoading ? (
              <div className="py-10 text-center text-[#7A7279]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59]" />
              </div>
            ) : holidays.length === 0 ? (
              <p className="text-[#7A7279] py-6">No studio holidays or partial closures configured yet.</p>
            ) : (
              <div className="divide-y divide-[#F0E6E5]">
                {holidays.map((h) => (
                  <div key={h.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#1E1A1D]">{h.name}</div>
                      <div className="text-[11px] text-[#7A7279]">
                        {h.holidayDate} •{' '}
                        {h.isFullDay ? 'Full-day closure' : `Partial closure: ${h.startTime} – ${h.endTime} IST`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteHoliday(h)}
                      className="p-2 rounded-xl hover:bg-rose-50 text-rose-700 cursor-pointer"
                      title="Delete Holiday"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE / EDIT STAFF PROFILE DRAWER */}
      {profileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-md bg-white h-full overflow-y-auto p-6 space-y-5 shadow-2xl text-xs">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0E6E5]">
              <h2 className="font-serif text-xl text-[#1E1A1D]">
                {profileForm.id ? 'Edit Staff Profile' : 'Add Staff Member'}
              </h2>
              <button type="button" onClick={() => setProfileDrawerOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5 text-[#7A7279]" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block font-medium text-[#1E1A1D] mb-1">Display Name *</label>
                <input
                  type="text"
                  required
                  value={profileForm.displayName}
                  onChange={(e) => setProfileForm((p) => ({ ...p, displayName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#1E1A1D] mb-1">Specialty / Title</label>
                <input
                  type="text"
                  value={profileForm.specialty}
                  onChange={(e) => setProfileForm((p) => ({ ...p, specialty: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#1E1A1D] mb-1">Biography</label>
                <textarea
                  rows={3}
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-medium text-[#1E1A1D]">Profile Image (Cloudinary / HTTPS)</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={profileForm.avatarUrl}
                    onChange={(e) => setProfileForm((p) => ({ ...p, avatarUrl: e.target.value }))}
                    placeholder="https://res.cloudinary.com/..."
                    className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                  <label className="px-3 py-2 rounded-xl border border-[#F0E6E5] bg-[#FAF7F5] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[#8E3A59]" />}
                    <span>Upload</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarUpload} className="hidden" />
                  </label>
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileForm.isActive}
                  onChange={(e) => setProfileForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                <span className="font-medium text-[#1E1A1D]">Active artist (eligible for bookings)</span>
              </label>
              <button
                type="submit"
                disabled={savingProfile || uploadingAvatar}
                className="w-full py-3 rounded-xl bg-[#8E3A59] hover:bg-[#1E1A1D] text-white font-semibold cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Save Staff Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MANAGE ASSIGNMENTS, WEEKLY SCHEDULE & TIME-OFF DRAWER */}
      {manageStaffId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl text-xs">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0E6E5]">
              <div>
                <h2 className="font-serif text-xl text-[#1E1A1D]">
                  {staffDetail ? staffDetail.displayName : 'Manage Staff'}
                </h2>
                <p className="text-[11px] text-[#7A7279]">
                  Service Assignments • Weekly IST Schedule • Time-Off &amp; Breaks
                </p>
              </div>
              <button type="button" onClick={() => setManageStaffId(null)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5 text-[#7A7279]" />
              </button>
            </div>

            {detailLoading || !staffDetail ? (
              <div className="py-16 text-center text-[#7A7279]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59]" />
              </div>
            ) : (
              <div className="space-y-6">
                {/* 1. Service Assignments */}
                <div className="p-4 rounded-2xl border border-[#F0E6E5] space-y-3">
                  <h3 className="font-semibold text-[#1E1A1D]">Assigned Studio Services</h3>
                  {availableServices.length === 0 ? (
                    <p className="text-[#7A7279] text-[11px]">No services created yet. Add services in Studio Services first.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableServices.map((svc) => {
                        const assigned = staffDetail.assignedServiceIds.includes(svc.id);
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            disabled={!assigned && !svc.isActive}
                            onClick={() => handleToggleAssignment(svc.id, assigned)}
                            className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                              assigned
                                ? 'bg-[#F8EEF0] border-[#8E3A59] text-[#1E1A1D]'
                                : 'bg-[#FAF7F5] border-[#F0E6E5] text-[#6E6368]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{svc.name}</div>
                              <div className="text-[10px] opacity-80">
                                {svc.durationMinutes}m {!svc.isActive ? '(Archived)' : ''}
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase shrink-0">
                              {assigned ? 'Assigned' : 'Assign'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. Weekly IST Schedule */}
                <form onSubmit={handleSaveSchedule} className="p-4 rounded-2xl border border-[#F0E6E5] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-[#1E1A1D] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#8E3A59]" /> Weekly Working Hours (Asia/Kolkata)
                    </h3>
                    <button
                      type="submit"
                      disabled={savingSchedule}
                      className="px-4 py-1.5 rounded-xl bg-[#8E3A59] text-white font-semibold cursor-pointer"
                    >
                      {savingSchedule ? 'Saving...' : 'Save Schedule'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {weekDraft.map((day, idx) => (
                      <div key={day.dayOfWeek} className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-[#F0E6E5] last:border-0">
                        <label className="flex items-center gap-2 w-28 font-medium text-[#1E1A1D] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={day.isWorking}
                            onChange={(e) => {
                              const next = [...weekDraft];
                              next[idx] = { ...day, isWorking: e.target.checked };
                              setWeekDraft(next);
                            }}
                          />
                          <span>{day.label}</span>
                        </label>
                        {day.isWorking ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              value={day.startTime}
                              onChange={(e) => {
                                const next = [...weekDraft];
                                next[idx] = { ...day, startTime: e.target.value };
                                setWeekDraft(next);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F5] border border-[#F0E6E5]"
                            />
                            <span>to</span>
                            <input
                              type="time"
                              value={day.endTime}
                              onChange={(e) => {
                                const next = [...weekDraft];
                                next[idx] = { ...day, endTime: e.target.value };
                                setWeekDraft(next);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F5] border border-[#F0E6E5]"
                            />
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#7A7279] italic">Day Off</span>
                        )}
                      </div>
                    ))}
                  </div>
                </form>

                {/* 3. Staff Time-Off & Breaks */}
                <div className="p-4 rounded-2xl border border-[#F0E6E5] space-y-3">
                  <h3 className="font-semibold text-[#1E1A1D]">Time-Off &amp; Breaks</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="datetime-local"
                      value={timeOffStart}
                      onChange={(e) => setTimeOffStart(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                    />
                    <input
                      type="datetime-local"
                      value={timeOffEnd}
                      onChange={(e) => setTimeOffEnd(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={timeOffReason}
                      onChange={(e) => setTimeOffReason(e.target.value)}
                      placeholder="Reason (e.g. Lunch break, Personal leave)"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                    />
                    <button
                      type="button"
                      disabled={savingTimeOff}
                      onClick={() => handleCreateTimeOff(false)}
                      className="px-4 py-2 rounded-xl bg-[#1E1A1D] hover:bg-[#8E3A59] text-white font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  {timeOffConflicts.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                      <p className="font-semibold">
                        Warning: {timeOffConflicts.length} active appointment(s) overlap this time-off:
                      </p>
                      <ul className="list-disc pl-4 text-[11px]">
                        {timeOffConflicts.map((c) => (
                          <li key={c.id}>
                            #{c.bookingNumber} ({formatDateTime(c.startAt)}) — {c.status}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[11px]">
                        Existing appointments will NOT be automatically cancelled. Confirm only if you will handle them manually.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCreateTimeOff(true)}
                        className="px-3 py-1.5 rounded-lg bg-amber-700 text-white font-semibold cursor-pointer"
                      >
                        Acknowledge Conflict &amp; Save Time-Off
                      </button>
                    </div>
                  )}

                  <div className="divide-y divide-[#F0E6E5] pt-2">
                    {(staffDetail.timeOff || []).length === 0 ? (
                      <p className="text-[#7A7279] text-[11px]">No time-off entries recorded.</p>
                    ) : (
                      staffDetail.timeOff.map((t) => (
                        <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-[#1E1A1D]">
                              {formatDateTime(t.startAt)} → {formatDateTime(t.endAt)}
                            </div>
                            <div className="text-[11px] text-[#7A7279]">{t.reason || 'Time-off'}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteTimeOff(t.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-700 cursor-pointer"
                            title="Remove Time-Off"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
