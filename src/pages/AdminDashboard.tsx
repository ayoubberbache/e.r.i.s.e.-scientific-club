import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  User, LogIn, LogOut, Loader2, Save, Trash2, Plus, X, Upload, Edit, 
  ToggleLeft, ToggleRight, ChevronDown, ChevronUp, ClipboardList, Users, 
  Award, Calendar, Star, Download, CheckCircle, XCircle, Menu, Car, 
  Building2, UserCheck, Clock, Filter, FileText, Check, Copy, Phone, 
  Mail, GraduationCap, Search, ExternalLink, Cpu, Camera, Building,
  ShieldCheck, Wrench, Film, Layers, Sparkles, Lock, Eye, EyeOff, KeyRound, Sliders, RefreshCw, Palette, Sun, Moon
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { Logo } from '../components/Logo';
import { DEPARTMENT_HEADS } from '../data/departmentHeads';
import { Department, EmailTemplateRecord, UserRole, DepartmentHeadUser } from '../types/portals';
import { OrganizationPortal } from '../components/portals/OrganizationPortal';
import { MediaPortal } from '../components/portals/MediaPortal';
import { ProjectsPortal } from '../components/portals/ProjectsPortal';
import { PortalMemberEvaluationModal } from '../components/portals/PortalMemberEvaluationModal';
import { EmailTemplateStudio } from '../components/admin/EmailTemplateStudio';
import { DepartmentTransferControl } from '../components/admin/DepartmentTransferControl';
import {
  loginWithServer,
  getStoredSession,
  clearAuthSession,
  getAuthHeader,
} from '../lib/authCrypto';
import { decodeHtmlEntities } from '../lib/security';

// Configuration toggle to mask/hide Projects, Organization, and Media portals from Super Admin panel
const MASK_PORTAL_BUTTONS = false;

const getAdminAuthHeaders = (): Record<string, string> => ({
  ...getAuthHeader(),
  'Content-Type': 'application/json',
});

const PLACEHOLDER_FIELD_VALUES = new Set(['', 'not provided', 'not specified', 'n/a', '—', '-']);

const getDisplayFieldValue = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const decoded = decodeHtmlEntities(value).trim();
  if (!decoded || PLACEHOLDER_FIELD_VALUES.has(decoded.toLowerCase())) {
    return null;
  }
  return decoded;
};

const readEventRegFields = (event: any) => {
  const raw =
    (event?.member_custom_roles &&
      typeof event.member_custom_roles === 'object' &&
      !Array.isArray(event.member_custom_roles)
      ? event.member_custom_roles.__reg_fields
      : null) || {};
  const isTeam = event?.registration_type === 'team';
  return {
    require_institution: typeof raw.require_institution === 'boolean' ? raw.require_institution : isTeam,
    require_phone: typeof raw.require_phone === 'boolean' ? raw.require_phone : isTeam,
    require_student_id: typeof raw.require_student_id === 'boolean' ? raw.require_student_id : false,
  };
};

export function AdminDashboard() {
  const { portalSlug } = useParams<{ portalSlug?: string }>();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<DepartmentHeadUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lockoutSeconds > 0) {
      const timer = setTimeout(() => {
        setLockoutSeconds((prev) => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [lockoutSeconds]);
  
  const [activeTab, setActiveTab] = useState<
    'leaders' | 'events' | 'event_registrations' | 'achievements' | 'star_members' | 'registrations' | 'email_studio' | 'portal_projects' | 'portal_organization' | 'portal_media'
  >('leaders');
  const [savedEmailTemplates, setSavedEmailTemplates] = useState<EmailTemplateRecord[]>([]);
  const [selectedEmailTemplateId, setSelectedEmailTemplateId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<any[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // General Registration toggle state
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [togglingRegistration, setTogglingRegistration] = useState(false);

  // Event Registrations Tab State
  const [eventsList, setEventsList] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [eventRegistrations, setEventRegistrations] = useState<any[]>([]);
  const [eventRegsLoading, setEventRegsLoading] = useState(false);
  const [clubMembers, setClubMembers] = useState<any[]>([]);
  const [attendeeFilter, setAttendeeFilter] = useState<'all' | 'members' | 'non_members'>('all');

  // Evaluation Modal State from Admin
  const [evaluatingMember, setEvaluatingMember] = useState<any | null>(null);
  const [evaluatingDept, setEvaluatingDept] = useState<Department>('Projects');
  const [memberEvalModalOpen, setMemberEvalModalOpen] = useState(false);

  // Expanded registration rows
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [formData, setFormData] = useState<any>({});
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  // Duration preset state for event deadline
  const [deadlinePreset, setDeadlinePreset] = useState<string>('custom');

  // Form Language Mode for Bilingual Admin Editing
  const [formLang, setFormLang] = useState<'both' | 'en' | 'ar'>('both');

  // Member Detail Panel & Intake Filter State
  const [selectedMember, setSelectedMember] = useState<any | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState<boolean>(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState<string>('');
  const [isEditingStudentId, setIsEditingStudentId] = useState<boolean>(false);
  const [editStudentIdVal, setEditStudentIdVal] = useState<string>('');
  const [savingStudentId, setSavingStudentId] = useState<boolean>(false);

  const handleSaveStudentId = async () => {
    if (!selectedMember) return;
    const cleaned = editStudentIdVal.replace(/\D/g, '').slice(0, 12);
    setSavingStudentId(true);
    try {
      const { error } = await supabase
        .from('registrations')
        .update({ student_id: cleaned || null })
        .eq('id', selectedMember.id);
      if (error) throw error;

      setSelectedMember((prev: any) => prev ? { ...prev, student_id: cleaned } : prev);
      setData((prev: any[]) => prev.map((item) => item.id === selectedMember.id ? { ...item, student_id: cleaned } : item));
      setIsEditingStudentId(false);
    } catch (err: any) {
      alert('Failed to update student ID: ' + (err.message || 'Error'));
    } finally {
      setSavingStudentId(false);
    }
  };
  
  // Email Automation State
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailType, setEmailType] = useState<'meeting' | 'acceptance' | 'event_invitation' | 'event_acceptance'>('meeting');
  const [emailSendingLoading, setEmailSendingLoading] = useState(false);
  const [emailSuccessMsg, setEmailSuccessMsg] = useState<string | null>(null);
  const [emailErrorMsg, setEmailErrorMsg] = useState<string | null>(null);
  const [targetEmail, setTargetEmail] = useState('');
  const [targetRecipientName, setTargetRecipientName] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('Batna Campus');
  const [meetingDateTime, setMeetingDateTime] = useState('Tomorrow at 10:00 AM');
  const [acceptanceDepts, setAcceptanceDepts] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventNotes, setEventNotes] = useState('');

  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'meeting_sent' | 'meeting_pending' | 'acceptance_sent' | 'acceptance_pending'>('all');
  const [syncingEmailLogs, setSyncingEmailLogs] = useState<boolean>(false);
  const [syncResultBanner, setSyncResultBanner] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState<boolean>(false);
  const [syncCustomApiKey, setSyncCustomApiKey] = useState<string>('');
  const [manualMeetingEmails, setManualMeetingEmails] = useState<string>('');
  const [manualAcceptanceEmails, setManualAcceptanceEmails] = useState<string>('');
  const [syncModalTab, setSyncModalTab] = useState<'api' | 'manual'>('api');

  // Multi-select Checklist & Bulk Operations State
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
  const [isBulkEmailMode, setIsBulkEmailMode] = useState<boolean>(false);
  const [bulkActionLoading, setBulkActionLoading] = useState<boolean>(false);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number; message: string } | null>(null);
  const [useApplicantDepts, setUseApplicantDepts] = useState<boolean>(true);
  const [showRecipientList, setShowRecipientList] = useState<boolean>(false);

  const handleToggleSelectMember = (id: number) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = (filteredList: any[]) => {
    const allFilteredIds = filteredList.map((m) => m.id);
    const allSelected = allFilteredIds.length > 0 && allFilteredIds.every((id) => selectedMemberIds.has(id));
    if (allSelected) {
      setSelectedMemberIds((prev) => {
        const next = new Set(prev);
        allFilteredIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedMemberIds((prev) => {
        const next = new Set(prev);
        allFilteredIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  const handleSelectFirstN = (n: number, filteredList: any[]) => {
    const slice = filteredList.slice(0, n);
    setSelectedMemberIds(new Set(slice.map((m) => m.id)));
  };

  const handleClearSelection = () => {
    setSelectedMemberIds(new Set());
  };

  const handleOpenBulkMeetingModal = () => {
    if (selectedMemberIds.size === 0) return;
    setIsBulkEmailMode(true);
    setEmailType('meeting');
    setEmailSuccessMsg(null);
    setEmailErrorMsg(null);
    setBulkProgress(null);
    setShowRecipientList(false);
    setEmailModalOpen(true);
  };

  const handleOpenBulkAcceptanceModal = () => {
    if (selectedMemberIds.size === 0) return;
    setIsBulkEmailMode(true);
    setEmailType('acceptance');
    setEmailSuccessMsg(null);
    setEmailErrorMsg(null);
    setBulkProgress(null);
    setUseApplicantDepts(true);
    setShowRecipientList(false);
    setEmailModalOpen(true);
  };

  const handleBulkApproveStatusOnly = async () => {
    const count = selectedMemberIds.size;
    if (count === 0) return;
    if (!window.confirm(`Are you sure you want to approve status for all ${count} selected members (without sending emails)?`)) {
      return;
    }

    setBulkActionLoading(true);
    try {
      const idsArray = Array.from(selectedMemberIds);
      const authHeaders = getAdminAuthHeaders();
      let updated = false;

      try {
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            action: 'bulk_update_status',
            table: 'registrations',
            ids: idsArray,
            status: 'approved'
          })
        });
        if (res.ok) updated = true;
      } catch (e) {}

      if (!updated) {
        const { error } = await supabase
          .from('registrations')
          .update({ status: 'approved' })
          .in('id', idsArray);

        if (error) throw error;
      }

      setData((prev) => prev.map((item) => selectedMemberIds.has(item.id) ? { ...item, status: 'approved' } : item));
      setSelectedMemberIds(new Set());
      alert(`Successfully approved status for ${count} members.`);
    } catch (err: any) {
      console.error('Error during bulk status approve:', err);
      alert(`Failed to approve members: ${err.message || err}`);
    } finally {
      setBulkActionLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    const count = selectedMemberIds.size;
    if (count === 0) return;
    if (!window.confirm(`Are you sure you want to permanently delete all ${count} selected members? This action cannot be undone.`)) {
      return;
    }

    setBulkActionLoading(true);
    try {
      const idsArray = Array.from(selectedMemberIds);
      const authHeaders = getAdminAuthHeaders();
      let deleted = false;

      try {
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            action: 'bulk_delete',
            table: 'registrations',
            ids: idsArray
          })
        });
        if (res.ok) deleted = true;
      } catch (e) {}

      if (!deleted) {
        const { error } = await supabase
          .from('registrations')
          .delete()
          .in('id', idsArray);

        if (error) throw error;
      }

      setData((prev) => prev.filter((item) => !selectedMemberIds.has(item.id)));
      setSelectedMemberIds(new Set());
      alert(`Successfully deleted ${count} members.`);
    } catch (err: any) {
      console.error('Error during bulk delete:', err);
      alert(`Failed to delete members: ${err.message || err}`);
    } finally {
      setBulkActionLoading(false);
    }
  };

  const handleToggleMemberEmailStatus = async (id: number, email: string, emailType: 'meeting' | 'acceptance', sent: boolean) => {
    try {
      const authHeaders = getAdminAuthHeaders();
      const res = await fetch('/api/admin-data', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'toggle_email_status',
          id,
          email,
          emailType,
          sent
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err?.error || 'Failed to update email status');
      }

      const now = sent ? new Date().toISOString() : null;
      setData(prev => prev.map(m => {
        if (m.id === id || (email && m.email?.toLowerCase() === email.toLowerCase())) {
          return {
            ...m,
            meeting_email_sent: emailType === 'meeting' ? sent : m.meeting_email_sent,
            meeting_email_sent_at: emailType === 'meeting' ? now : m.meeting_email_sent_at,
            acceptance_email_sent: emailType === 'acceptance' ? sent : m.acceptance_email_sent,
            acceptance_email_sent_at: emailType === 'acceptance' ? now : m.acceptance_email_sent_at,
          };
        }
        return m;
      }));

      if (selectedMember && (selectedMember.id === id || selectedMember.email === email)) {
        setSelectedMember((prev: any) => ({
          ...prev,
          meeting_email_sent: emailType === 'meeting' ? sent : prev.meeting_email_sent,
          meeting_email_sent_at: emailType === 'meeting' ? now : prev.meeting_email_sent_at,
          acceptance_email_sent: emailType === 'acceptance' ? sent : prev.acceptance_email_sent,
          acceptance_email_sent_at: emailType === 'acceptance' ? now : prev.acceptance_email_sent_at,
        }));
      }
    } catch (err: any) {
      alert(err.message || 'Error updating email flag');
    }
  };

  const handleManualBatchImport = async () => {
    const meetingList = manualMeetingEmails.split(/[\n,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
    const acceptanceList = manualAcceptanceEmails.split(/[\n,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);

    const logs: Array<{ email: string; type: 'meeting' | 'acceptance' }> = [];
    meetingList.forEach(email => logs.push({ email, type: 'meeting' }));
    acceptanceList.forEach(email => logs.push({ email, type: 'acceptance' }));

    if (logs.length === 0) {
      alert('Please enter at least one email address in the fields.');
      return;
    }

    setSyncingEmailLogs(true);
    try {
      const res = await fetch('/api/admin-data', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ action: 'import_email_logs', logs })
      });

      const resData = await res.json();
      if (!res.ok) throw new Error(resData?.error || 'Import failed');

      setSyncResultBanner({
        type: 'success',
        message: `Successfully marked ${resData.imported} email delivery records!`
      });
      setSyncModalOpen(false);
      setManualMeetingEmails('');
      setManualAcceptanceEmails('');
      fetchData('registrations');
      setSyncModalOpen(false);
    } catch (err: any) {
      alert(err.message || 'Error importing email logs');
    } finally {
      setSyncingEmailLogs(false);
    }
  };

  const handleSyncResendEmailLogs = async (overrideApiKey?: string) => {
    setSyncingEmailLogs(true);
    setSyncResultBanner(null);
    try {
      const res = await fetch('/api/admin-data', {
        method: 'POST',
        headers: getAdminAuthHeaders(),
        body: JSON.stringify({ 
          action: 'sync_email_logs',
          apiKey: overrideApiKey || syncCustomApiKey || undefined
        })
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData?.error || 'Failed to sync with Resend API');
      }

      setSyncResultBanner({
        type: 'success',
        message: `Sync complete! Scanned ${resData.totalFetchedFromResend} emails from Resend: ${resData.meetingEmailsFound} interview invitations & ${resData.acceptanceEmailsFound} acceptances found. Synced ${resData.syncedRecipientsCount} applicant records.`
      });

      fetchData('registrations');
    } catch (err: any) {
      console.error('Error syncing Resend email logs:', err);
      setSyncResultBanner({
        type: 'error',
        message: err.message || 'Error pulling email logs from Resend.'
      });
    } finally {
      setSyncingEmailLogs(false);
    }
  };
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);


  const handleMemberStatusChange = async (id: number, newStatus: 'approved' | 'rejected' | 'pending') => {
    setStatusUpdatingId(id);
    try {
      const authHeaders = getAdminAuthHeaders();
      let updated = false;

      try {
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            action: 'update_status',
            table: 'registrations',
            id,
            status: newStatus
          })
        });
        if (res.ok) updated = true;
      } catch (e) {}

      if (!updated) {
        const { error } = await supabase
          .from('registrations')
          .update({ status: newStatus })
          .eq('id', id);

        if (error) throw error;
      }

      setData((prev) => prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));

      if (selectedMember && selectedMember.id === id) {
        setSelectedMember((prev: any) => (prev ? { ...prev, status: newStatus } : null));
      }
    } catch (err: any) {
      console.error('Error updating member status:', err);
      alert(`Failed to update member status: ${err.message || err}`);
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleSendEmailSubmit = async () => {
    let recipientsList: Array<{ id?: number; email: string; name: string; departments?: any }> = [];

    if (isBulkEmailMode) {
      recipientsList = data
        .filter((m) => selectedMemberIds.has(m.id))
        .map((m) => ({
          id: m.id,
          email: m.email,
          name: m.full_name,
          departments: useApplicantDepts ? m.departments : (acceptanceDepts || m.departments)
        }));
    } else {
      const recipientEmail = targetEmail || selectedMember?.email;
      const recipientName = targetRecipientName || selectedMember?.full_name;
      if (!recipientEmail || !recipientName) return;
      recipientsList = [{
        id: selectedMember?.id,
        email: recipientEmail,
        name: recipientName,
        departments: acceptanceDepts || selectedMember?.departments
      }];
    }

    if (recipientsList.length === 0) {
      alert('No recipients selected');
      return;
    }

    setEmailSendingLoading(true);
    setEmailErrorMsg(null);
    setEmailSuccessMsg(null);
    setBulkProgress({
      current: 0,
      total: recipientsList.length,
      message: `Preparing to send ${recipientsList.length} email(s)...`
    });

    try {
      const authHeaders = getAdminAuthHeaders();
      const BATCH_SIZE = 40;
      let sentCount = 0;

      for (let i = 0; i < recipientsList.length; i += BATCH_SIZE) {
        const chunk = recipientsList.slice(i, i + BATCH_SIZE);
        setBulkProgress({
          current: sentCount,
          total: recipientsList.length,
          message: `Sending ${sentCount + 1}–${Math.min(sentCount + chunk.length, recipientsList.length)} of ${recipientsList.length}...`
        });

        const payload: any = {
          type: emailType,
          recipients: chunk,
          location: meetingLocation,
          dateTime: meetingDateTime,
          eventTitle: eventTitle,
          notes: eventNotes,
          departments: acceptanceDepts,
          templateId: selectedEmailTemplateId || undefined,
        };

        const res = await fetch('/api/send-recruitment-email', {
          method: 'POST',
          headers: {
            ...authHeaders,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload),
        });

        let resData: any = null;
        try {
          const text = await res.text();
          resData = text ? JSON.parse(text) : null;
        } catch {
          resData = null;
        }

        if (!res.ok) {
          throw new Error(
            resData?.error || 
            resData?.details?.message || 
            `Server returned status ${res.status}: ${res.statusText || 'Email service unavailable'}`
          );
        }

        sentCount += chunk.length;
      }

      const sentNow = new Date().toISOString();
      const targetIds = new Set(recipientsList.map((r) => r.id).filter(Boolean));
      const targetEmailSet = new Set(recipientsList.map((r) => r.email?.toLowerCase().trim()).filter(Boolean));

      setData((prev) => prev.map((item) => {
        if (targetIds.has(item.id) || (item.email && targetEmailSet.has(item.email.toLowerCase().trim()))) {
          return {
            ...item,
            meeting_email_sent: emailType === 'meeting' ? true : item.meeting_email_sent,
            meeting_email_sent_at: emailType === 'meeting' ? sentNow : item.meeting_email_sent_at,
            acceptance_email_sent: emailType === 'acceptance' ? true : item.acceptance_email_sent,
            acceptance_email_sent_at: emailType === 'acceptance' ? sentNow : item.acceptance_email_sent_at,
            status: emailType === 'acceptance' ? 'approved' : item.status,
          };
        }
        return item;
      }));

      if (selectedMember && (targetIds.has(selectedMember.id) || (selectedMember.email && targetEmailSet.has(selectedMember.email.toLowerCase().trim())))) {
        setSelectedMember((prev: any) => prev ? ({
          ...prev,
          meeting_email_sent: emailType === 'meeting' ? true : prev.meeting_email_sent,
          meeting_email_sent_at: emailType === 'meeting' ? sentNow : prev.meeting_email_sent_at,
          acceptance_email_sent: emailType === 'acceptance' ? true : prev.acceptance_email_sent,
          acceptance_email_sent_at: emailType === 'acceptance' ? sentNow : prev.acceptance_email_sent_at,
          status: emailType === 'acceptance' ? 'approved' : prev.status,
        }) : prev);
      }

      if (isBulkEmailMode) {
        const label =
          emailType === 'meeting'
            ? 'interview invitation'
            : emailType === 'event_invitation' || emailType === 'event_acceptance'
            ? 'event confirmation'
            : 'acceptance';
        setEmailSuccessMsg(`Successfully sent ${recipientsList.length} ${label} email(s)!`);
        setSelectedMemberIds(new Set());
      } else {
        setEmailSuccessMsg(`Email sent successfully to ${recipientsList[0]?.email}!`);
      }
    } catch (err: any) {
      console.error('Email sending error:', err);
      setEmailErrorMsg(err.message || 'Failed to send email');
    } finally {
      setEmailSendingLoading(false);
      setBulkProgress(null);
    }
  };

  const handleDeleteMember = async (id: number, name?: string) => {
    if (!window.confirm(`Are you sure you want to delete ${name || 'this member'}?`)) return;
    try {
      const authHeaders = getAdminAuthHeaders();
      let deleted = false;

      try {
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            action: 'delete',
            table: 'registrations',
            id
          })
        });
        if (res.ok) deleted = true;
      } catch (e) {}

      if (!deleted) {
        const { error } = await supabase.from('registrations').delete().eq('id', id);
        if (error) throw error;
      }

      if (selectedMember && selectedMember.id === id) {
        setMemberModalOpen(false);
        setSelectedMember(null);
      }
      fetchData('registrations');
    } catch (err: any) {
      console.error('Error deleting member:', err);
      alert(`Error deleting member: ${err.message || err}`);
    }
  };

  const copyToClipboard = (text: string, fieldName: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (err) {
      console.error('Clipboard copy error:', err);
    }
  };

  const copyAllMemberInfo = (member: any) => {
    const depts = Array.isArray(member.departments) ? member.departments.join(', ') : (member.departments || 'None');
    const text = `E.R.I.S.E. Member Registration Details:
-----------------------------------
Full Name: ${member.full_name || 'N/A'}
Status: ${(member.status || 'pending').toUpperCase()}
Email: ${member.email || 'N/A'}
Phone: ${member.phone || 'N/A'}
Study Year: Year ${member.study_year || 'N/A'}
Specialization: ${member.specialization || 'N/A'}
Departments: ${depts}
Registered Date: ${member.registered_at ? formatDate(member.registered_at) : 'N/A'}`;

    copyToClipboard(text, 'all');
  };

  const exportClubRegistrationsCSV = () => {
    if (data.length === 0) {
      alert('No registrations available to export.');
      return;
    }

    const headers = ['ID', 'Full Name', 'Student Edu ID', 'Email', 'Phone', 'Study Year', 'Specialization', 'Departments', 'Status', 'Meeting Email Sent', 'Meeting Sent At', 'Acceptance Email Sent', 'Acceptance Sent At', 'Registered At'];
    const rows = data.map((item) => {
      const depts = Array.isArray(item.departments) ? item.departments.join(' | ') : (item.departments || '');
      return [
        item.id,
        item.full_name || '',
        item.student_id || '',
        item.email || '',
        item.phone || '',
        item.study_year || '',
        item.specialization || '',
        depts,
        item.status || 'pending',
        item.meeting_email_sent ? 'YES' : 'NO',
        item.meeting_email_sent_at || '',
        item.acceptance_email_sent ? 'YES' : 'NO',
        item.acceptance_email_sent_at || '',
        item.registered_at || ''
      ];
    });

    const csvContent = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `erise_club_members_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const fetchEmailTemplatesList = async () => {
    try {
      const res = await fetch('/api/email-templates', { headers: getAdminAuthHeaders() });
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setSavedEmailTemplates(json.data);
      }
    } catch {}
  };

  useEffect(() => {
    const validSession = getStoredSession();
    if (validSession) {
      setIsAuthenticated(true);
      setUserRole(validSession.user.role);
      setCurrentUser(validSession.user);

      if (validSession.user.role === 'admin') {
        fetchRegistrationStatus();
        fetchEventsList();
        fetchEmailTemplatesList();
        if (!portalSlug) {
          navigate('/admin/super', { replace: true });
        }
      } else if (validSession.user.role === 'head_projects') {
        if (portalSlug !== 'projects') {
          navigate('/admin/projects', { replace: true });
        }
      } else if (validSession.user.role === 'head_organization') {
        if (portalSlug !== 'organization') {
          navigate('/admin/organization', { replace: true });
        }
      } else if (validSession.user.role === 'head_media') {
        if (portalSlug !== 'media') {
          navigate('/admin/media', { replace: true });
        }
      }
    } else {
      setIsAuthenticated(false);
      setUserRole(null);
      setCurrentUser(null);
    }
  }, [portalSlug, navigate]);

  useEffect(() => {
    if (MASK_PORTAL_BUTTONS && activeTab.startsWith('portal_')) {
      setActiveTab('leaders');
      return;
    }

    if (isAuthenticated && (!userRole || userRole === 'admin')) {
      if (activeTab === 'event_registrations') {
        fetchEventsList();
        fetchEventRegistrations(selectedEventId);
      } else if (!activeTab.startsWith('portal_')) {
        fetchData(activeTab);
      }
    }
  }, [activeTab, isAuthenticated, userRole]);

  const fetchRegistrationStatus = async () => {
    try {
      const { data } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', 'registration_open')
        .single();
      if (data) setRegistrationOpen(data.value === 'true');
    } catch (err) {
      console.error('Error fetching registration status:', err);
    }
  };

  const fetchEventsList = async () => {
    try {
      const { data } = await supabase.from('events').select('id, title, registration_enabled, registration_type').order('id', { ascending: false });
      if (data) setEventsList(data);
    } catch (err) {
      console.error('Error fetching events list:', err);
    }
  };

  const fetchEventRegistrations = async (eventIdFilter: string) => {
    setEventRegsLoading(true);
    try {
      const authHeaders = getAdminAuthHeaders();
      let fetched = false;

      try {
        const res = await fetch(`/api/admin-data?table=event_registrations&eventId=${eventIdFilter}`, {
          headers: authHeaders
        });
        if (res.ok) {
          const json = await res.json();
          setEventRegistrations(json.data || []);
          fetched = true;
        }
      } catch (e) {}

      if (!fetched) {
        let query = supabase.from('event_registrations').select(`
          *,
          events ( title, event_category, date, time, location, email_template_id, registration_type, member_custom_roles ),
          event_registration_members ( * )
        `).order('registered_at', { ascending: false });

        if (eventIdFilter !== 'all') {
          query = query.eq('event_id', Number(eventIdFilter));
        }

        const { data, error } = await query;
        if (error) throw error;
        setEventRegistrations(data || []);
      }

      // Also load approved club members for cross-referencing attendees
      try {
        const { data: approvedMembers } = await supabase
          .from('registrations')
          .select('*')
          .eq('status', 'approved');
        if (approvedMembers) setClubMembers(approvedMembers);
      } catch (e) {}
    } catch (err) {
      console.error('Error fetching event registrations:', err);
    } finally {
      setEventRegsLoading(false);
    }
  };

  // Cross-reference attendee with registered club members
  const findMatchingClubMember = (attendeeOrMember: any) => {
    if (!attendeeOrMember) return null;
    const email = (attendeeOrMember.email || '').trim().toLowerCase();
    const phone = (attendeeOrMember.phone || '').replace(/\D/g, '');
    const name = (attendeeOrMember.full_name || '').trim().toLowerCase();

    return clubMembers.find((cm) => {
      const cmEmail = (cm.email || '').trim().toLowerCase();
      const cmPhone = (cm.phone || '').replace(/\D/g, '');
      const cmName = (cm.full_name || '').trim().toLowerCase();

      if (email && cmEmail && email === cmEmail) return true;
      if (phone && cmPhone && phone.length >= 8 && phone === cmPhone) return true;
      if (name && cmName && name === cmName) return true;
      return false;
    }) || null;
  };

  const isAttendeeClubMember = (item: any): boolean => {
    const members: any[] = item.event_registration_members || [];
    if (members.length > 0) {
      return members.some((m) => !!findMatchingClubMember(m));
    }
    return !!findMatchingClubMember(item);
  };

  const toggleRegistration = async () => {
    setTogglingRegistration(true);
    try {
      const newValue = !registrationOpen;
      const authHeaders = getAdminAuthHeaders();
      let updated = false;

      // 1. Prioritize secure admin proxy (bypasses RLS with secret key)
      try {
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            action: 'toggle_registration',
            value: newValue,
            payload: { value: newValue }
          })
        });
        if (res.ok) {
          const json = await res.json();
          if (json.success) updated = true;
        }
      } catch (err) {
        console.warn('Admin proxy toggle failed, trying direct:', err);
      }

      // 2. Direct client fallback
      if (!updated) {
        const { error } = await supabase
          .from('site_settings')
          .upsert({ key: 'registration_open', value: String(newValue), updated_at: new Date().toISOString() });
        if (error) throw error;
      }

      setRegistrationOpen(newValue);
    } catch (err: any) {
      console.error('Error toggling registration:', err);
      alert('Failed to toggle registration status: ' + (err.message || 'Error'));
    } finally {
      setTogglingRegistration(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSeconds > 0) {
      setError(`Login temporarily locked. Please wait ${lockoutSeconds} seconds.`);
      return;
    }
    setLoading(true);
    setError('');

    try {
      const session = await loginWithServer(username.trim(), password.trim());
      setFailedAttempts(0);
      setPassword('');
      setIsAuthenticated(true);
      setUserRole(session.user.role);
      setCurrentUser(session.user);

      if (session.user.role === 'admin') {
        fetchRegistrationStatus();
        fetchEventsList();
        fetchEmailTemplatesList();
        navigate('/admin/super');
      } else if (session.user.role === 'head_projects') {
        navigate('/admin/projects');
      } else if (session.user.role === 'head_organization') {
        navigate('/admin/organization');
      } else if (session.user.role === 'head_media') {
        navigate('/admin/media');
      }
      return;
    } catch (err: any) {
      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);
      setPassword('');

      if (newAttempts >= 5) {
        setLockoutSeconds(30);
        setError('Security Lockout: 5 failed attempts. Login disabled for 30 seconds.');
      } else if (newAttempts >= 3) {
        setError(`Invalid credentials. ${5 - newAttempts} attempt(s) remaining before security lockout.`);
      } else {
        setError(err?.message || 'Invalid credentials. Please verify your password.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setIsAuthenticated(false);
    setUserRole(null);
    setCurrentUser(null);
    navigate('/admin');
  };

  const fetchData = async (table: string) => {
    setDataLoading(true);
    try {
      if (table === 'registrations') {
        const authHeaders = getAdminAuthHeaders();
        try {
          const res = await fetch('/api/admin-data?table=registrations', {
            headers: authHeaders
          });
          if (res.ok) {
            const json = await res.json();
            setData(json.data || []);
            return;
          }
        } catch (e) {}
      }

      const orderCol = table === 'registrations' ? 'registered_at' : 'id';
      const ascending = table !== 'registrations';
      const { data, error } = await supabase.from(table).select('*').order(orderCol, { ascending });
      if (error) throw error;
      setData(data || []);
    } catch (err) {
      console.error(`Error fetching ${table}:`, err);
    } finally {
      setDataLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this item?')) return;
    try {
      let deleted = false;
      try {
        const authHeaders = getAdminAuthHeaders();
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ action: 'delete', table: activeTab, id })
        });
        if (res.ok) deleted = true;
      } catch (e) {}

      if (!deleted) {
        const { error } = await supabase.from(activeTab).delete().eq('id', id);
        if (error) throw error;
      }
      fetchData(activeTab);
    } catch (err: any) {
      alert(`Error deleting item: ${err.message || err}`);
    }
  };

  const handleDeleteEventReg = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this event registration?')) return;
    try {
      let deleted = false;
      try {
        const authHeaders = getAdminAuthHeaders();
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ action: 'delete', table: 'event_registrations', id })
        });
        if (res.ok) deleted = true;
      } catch (e) {}

      if (!deleted) {
        const { error } = await supabase.from('event_registrations').delete().eq('id', id);
        if (error) throw error;
      }
      fetchEventRegistrations(selectedEventId);
    } catch (err: any) {
      alert(`Error deleting event registration: ${err.message || err}`);
    }
  };

  const handleEventRegStatusChange = async (id: number, newStatus: string) => {
    try {
      let updated = false;
      try {
        const authHeaders = getAdminAuthHeaders();
        const res = await fetch('/api/admin-data', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ action: 'update_status', table: 'event_registrations', id, status: newStatus })
        });
        if (res.ok) updated = true;
      } catch (e) {}

      if (!updated) {
        const { error } = await supabase.from('event_registrations').update({ status: newStatus }).eq('id', id);
        if (error) throw error;
      }
      setEventRegistrations(prev => prev.map(item => item.id === id ? { ...item, status: newStatus } : item));
    } catch (err: any) {
      alert(`Failed to update event registration status: ${err.message || err}`);
    }
  };

  const openModal = (mode: 'add' | 'edit', item?: any) => {
    setModalMode(mode);
    if (item) {
      const itemData = { ...item };
      if ((activeTab === 'events' || activeTab === 'achievements') && !itemData.images && itemData.image) {
        itemData.images = [itemData.image];
      }
      if (activeTab === 'events') {
        if (itemData.registration_type && itemData.registration_type.startsWith('custom')) {
          const parts = itemData.registration_type.split(':');
          itemData.custom_event_type = parts.slice(1).join(':').trim();
          itemData.registration_type = 'custom';
        }
        const regFields = readEventRegFields(item);
        itemData.require_institution = regFields.require_institution;
        itemData.require_phone = regFields.require_phone;
        itemData.require_student_id = regFields.require_student_id;
      }
      setFormData(itemData);
      setDeadlinePreset('custom');
    } else {
      if (activeTab === 'events') {
        const d = new Date();
        d.setDate(d.getDate() + 3);
        setFormData({
          registration_enabled: true,
          registration_type: 'individual',
          custom_event_type: '',
          min_team_size: 2,
          max_team_size: 5,
          registration_deadline: d.toISOString().slice(0, 16),
          require_institution: false,
          require_phone: false,
          require_student_id: false,
          member_custom_roles: {},
        });
        setDeadlinePreset('3');
      } else {
        setFormData({});
      }
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setFormData({});
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [field]: value }));
  };

  const handleDeadlinePresetChange = (preset: string) => {
    setDeadlinePreset(preset);
    if (preset === 'none') {
      handleInputChange('registration_deadline', null);
    } else if (preset !== 'custom') {
      const days = parseInt(preset, 10);
      const d = new Date();
      d.setDate(d.getDate() + days);
      handleInputChange('registration_deadline', d.toISOString().slice(0, 16));
    }
  };

  const handleSocialChange = (network: string, value: string) => {
    setFormData((prev: any) => ({
      ...prev,
      socials: {
        ...(prev.socials || {}),
        [network]: value
      }
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
      const filePath = `${activeTab}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('public_images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('public_images').getPublicUrl(filePath);
      handleInputChange('image', data.publicUrl);
    } catch (err: any) {
      console.error('Error uploading image:', err);
      alert('Error uploading image. Make sure the "public_images" bucket exists in Supabase Storage.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleMultiImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const currentImages: string[] = formData.images || [];
    if (currentImages.length >= 4) {
      alert('Maximum 4 images allowed.');
      return;
    }

    setUploadingImage(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
      const filePath = `${activeTab}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('public_images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('public_images').getPublicUrl(filePath);
      
      const newImages = [...currentImages, data.publicUrl];
      handleInputChange('images', newImages);
      if (!formData.image) {
        handleInputChange('image', data.publicUrl);
      }
    } catch (err: any) {
      console.error('Error uploading image:', err);
      alert('Error uploading image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const removeMultiImage = (index: number) => {
    const currentImages: string[] = [...(formData.images || [])];
    currentImages.splice(index, 1);
    handleInputChange('images', currentImages);
    if (formData.image === (formData.images || [])[index]) {
      handleInputChange('image', currentImages[0] || '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...formData };

      if (activeTab === 'events' || activeTab === 'achievements') {
        if (payload.images && payload.images.length > 0) {
          payload.image = payload.images[0];
        } else if (payload.image) {
          payload.images = [payload.image];
        }
      } else {
        delete payload.images;
      }

      if (activeTab === 'events') {
        const linkedTpl = savedEmailTemplates.find((t) => t.id === payload.email_template_id) as any;
        const tplDetails = linkedTpl?.theme_config?.eventDetails;
        if (!payload.title && tplDetails?.eventTitle) payload.title = tplDetails.eventTitle;
        if (!payload.location && tplDetails?.place) payload.location = tplDetails.place;
        if (payload.description == null || payload.description === '') {
          payload.description = tplDetails?.notes || payload.title || 'E.R.I.S.E. Event';
        }
        if (payload.title_ar == null) payload.title_ar = '';
        if (payload.description_ar == null) payload.description_ar = '';
        if (payload.location_ar == null) payload.location_ar = '';
        if (!payload.status) payload.status = 'UPCOMING';
        if (payload.no_registration === undefined) payload.no_registration = false;
        if (payload.registration_enabled === undefined) payload.registration_enabled = true;
        if (payload.registration_type === undefined) payload.registration_type = 'individual';
        if (payload.registration_type === 'custom') {
          payload.registration_type = payload.custom_event_type?.trim()
            ? `custom:${payload.custom_event_type.trim()}`
            : 'custom';
        }
        delete payload.custom_event_type;
        const existingRoles =
          payload.member_custom_roles &&
          typeof payload.member_custom_roles === 'object' &&
          !Array.isArray(payload.member_custom_roles)
            ? payload.member_custom_roles
            : {};
        payload.member_custom_roles = {
          ...existingRoles,
          __reg_fields: {
            require_institution: Boolean(payload.require_institution),
            require_phone: Boolean(payload.require_phone),
            require_student_id: Boolean(payload.require_student_id),
          },
        };
        delete payload.require_institution;
        delete payload.require_phone;
        delete payload.require_student_id;
        if (payload.start_date && !payload.date) {
          const sd = new Date(payload.start_date);
          const formatted = sd.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
          payload.date = payload.end_date && payload.end_date !== payload.start_date
            ? `${payload.start_date} – ${payload.end_date}`
            : formatted;
        }
      } else {
        delete payload.custom_event_type;
        delete payload.require_institution;
        delete payload.require_phone;
        delete payload.require_student_id;
        delete payload.registration_enabled;
        delete payload.registration_type;
        delete payload.min_team_size;
        delete payload.max_team_size;
        delete payload.no_registration;
        delete payload.registration_deadline;
        delete payload.start_date;
        delete payload.end_date;
        delete payload.status;
      }

      if (activeTab === 'achievements') {
        if (!payload.category) payload.category = 'ACHIEVEMENT';
      }
      
      if (modalMode === 'add') {
        delete payload.id;
        delete payload.created_at;
        let inserted = false;
        try {
          const { error } = await supabase.from(activeTab).insert([payload]);
          if (!error) inserted = true;
        } catch (e) {}

        if (!inserted) {
          const authHeaders = getAdminAuthHeaders();
          const res = await fetch('/api/admin-data', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ action: 'save_item', table: activeTab, item: payload })
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || 'Failed to save item');
          }
        }
      } else {
        const { id, created_at, ...updatePayload } = payload;
        let updated = false;
        try {
          const { error } = await supabase.from(activeTab).update(updatePayload).eq('id', id);
          if (!error) updated = true;
        } catch (e) {}

        if (!updated) {
          const authHeaders = getAdminAuthHeaders();
          const res = await fetch('/api/admin-data', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ action: 'save_item', table: activeTab, item: updatePayload, id })
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || 'Failed to update item');
          }
        }
      }

      closeModal();
      if (activeTab === 'events') fetchEventsList();
      fetchData(activeTab);
    } catch (err: any) {
      console.error('Error saving:', err);
      alert(`Error saving data: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleRowExpand = (id: number) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return dateStr;
    }
  };

  const exportEventRegistrationsCSV = () => {
    if (eventRegistrations.length === 0) {
      alert('No registrations available to export.');
      return;
    }

    const currentEvent = selectedEventId !== 'all' ? eventsList.find((e) => String(e.id) === String(selectedEventId)) : null;
    const cleanTitle = currentEvent ? (currentEvent.title || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_') : 'All_Events';
    const dateStr = new Date().toISOString().split('T')[0];

    const headers = [
      'Event', 'Registration Type', 'Member Standing', 'Student ID', 'Team Name', 
      'Leader / Attendee Name', 'Email', 'Phone', 'Institution', 'Study Year', 
      'Total Attendees', 'All Attendee Details', 'Companion Present', 'Companion Name', 
      'Companion Role', 'Status', 'Registered At'
    ];

    const rows = eventRegistrations.map((item) => {
      const members = item.event_registration_members || [];
      const leader = members.find((m: any) => m.is_leader) || members[0] || {};
      const isMember = isAttendeeClubMember(item);
      const allMembersStr = members.map((m: any) => `${m.full_name} (${m.phone}, ${m.email})`).join(' | ');
      const studentIdMatch = item.institution?.match(/\[ID:\s*(\d+)\]/) || item.companion_role?.match(/Student ID:\s*(\d+)/) || item.team_name?.match(/Student ID:\s*(\d+)/);
      const studentId = studentIdMatch ? studentIdMatch[1] : '—';

      return [
        item.events?.title || `Event #${item.event_id}`,
        item.registration_type || 'individual',
        isMember ? 'Club Member' : 'Non-Member (Future Invite)',
        studentId,
        item.team_name || '—',
        leader.full_name || '—',
        leader.email || '—',
        leader.phone || '—',
        item.institution || '—',
        item.study_year || '—',
        members.length || 1,
        allMembersStr || leader.full_name || '—',
        item.has_companion ? 'Yes' : 'No',
        item.companion_name || '—',
        item.companion_role || '—',
        item.status || 'pending',
        item.registered_at || ''
      ];
    });

    const csvContent = '\uFEFF' + [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ERISE_${cleanTitle}_Registrations_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export Non-Members / Future Invites CSV
  const exportFutureInvitesCSV = () => {
    const nonMemberRegs = eventRegistrations.filter((r) => !isAttendeeClubMember(r));
    if (nonMemberRegs.length === 0) {
      alert('No non-member attendees found in the current selection. All attendees are active club members!');
      return;
    }

    const currentEvent = selectedEventId !== 'all' ? eventsList.find((e) => String(e.id) === String(selectedEventId)) : null;
    const cleanTitle = currentEvent ? (currentEvent.title || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_') : 'Club';
    const dateStr = new Date().toISOString().split('T')[0];

    const headers = [
      'Attendee Name', 'Email', 'Phone', 'Institution', 'Study Year', 
      'Event / Workshop Attended', 'Registration Type', 'Companion Info', 
      'Future Outreach Status', 'First Registered At'
    ];

    const rows: any[][] = [];
    nonMemberRegs.forEach((item) => {
      const members: any[] = item.event_registration_members || [];
      const eventName = item.events?.title || `Event #${item.event_id}`;
      if (members.length > 0) {
        members.forEach((m: any) => {
          if (!findMatchingClubMember(m)) {
            rows.push([
              m.full_name || '—',
              m.email || '—',
              m.phone || '—',
              item.institution || '—',
              item.study_year || '—',
              eventName,
              item.registration_type || 'individual',
              item.has_companion ? `${item.companion_name} (${item.companion_role})` : 'None',
              'Saved for Next Recruitment / Future Event Invitations',
              item.registered_at || ''
            ]);
          }
        });
      } else {
        rows.push([
          item.team_name || 'Individual Attendee',
          item.email || '—',
          item.phone || '—',
          item.institution || '—',
          item.study_year || '—',
          eventName,
          item.registration_type || 'individual',
          item.has_companion ? `${item.companion_name} (${item.companion_role})` : 'None',
          'Saved for Next Recruitment / Future Event Invitations',
          item.registered_at || ''
        ]);
      }
    });

    const csvContent = '\uFEFF' + [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ERISE_${cleanTitle}_Future_Invites_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export Single Event CSV from Events list row
  const handleExportSingleEventCSV = async (eventItem: any) => {
    try {
      const authHeaders = getAdminAuthHeaders();
      let regs: any[] = [];
      try {
        const res = await fetch(`/api/admin-data?table=event_registrations&eventId=${eventItem.id}`, {
          headers: authHeaders
        });
        if (res.ok) {
          const json = await res.json();
          regs = json.data || [];
        }
      } catch (e) {}

      if (regs.length === 0) {
        const { data, error } = await supabase
          .from('event_registrations')
          .select(`
            *,
            events ( title ),
            event_registration_members ( * )
          `)
          .eq('event_id', eventItem.id)
          .order('registered_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          regs = data;
        }
      }

      if (regs.length === 0) {
        alert(`No registrations found for event: "${eventItem.title || eventItem.name}"`);
        return;
      }

      const cleanTitle = (eventItem.title || eventItem.name || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_');
      const dateStr = new Date().toISOString().split('T')[0];

      const headers = [
        'Event', 'Registration Type', 'Member Standing', 'Student ID', 'Team Name', 
        'Leader / Participant Name', 'Email', 'Phone', 'Institution', 'Study Year', 
        'Total Attendees', 'All Attendee Details', 'Status', 'Registered At'
      ];

      const rows = regs.map((item) => {
        const members = item.event_registration_members || [];
        const leader = members.find((m: any) => m.is_leader) || members[0] || {};
        const isMember = isAttendeeClubMember(item);
        const allMembersStr = members.map((m: any) => `${m.full_name} (${m.phone}, ${m.email})`).join(' | ');
        const studentIdMatch = item.institution?.match(/\[ID:\s*(\d+)\]/) || item.companion_role?.match(/Student ID:\s*(\d+)/) || item.team_name?.match(/Student ID:\s*(\d+)/);
        const studentId = studentIdMatch ? studentIdMatch[1] : '—';

        return [
          eventItem.title || eventItem.name || 'Event',
          item.registration_type || 'individual',
          isMember ? 'Club Member' : 'Non-Member (Future Invite)',
          studentId,
          item.team_name || '—',
          leader.full_name || '—',
          leader.email || '—',
          leader.phone || '—',
          item.institution || '—',
          item.study_year || '—',
          members.length || 1,
          allMembersStr || leader.full_name || '—',
          item.status || 'pending',
          item.registered_at || ''
        ];
      });

      const csvContent = '\uFEFF' + [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ERISE_${cleanTitle}_Registrations_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export event registrations CSV:', err);
      alert('Could not generate CSV export for this event.');
    }
  };

  const renderFormFields = () => {
    const isLeaders = activeTab === 'leaders';
    const isStar = activeTab === 'star_members';
    const isEvents = activeTab === 'events';
    const isAchievements = activeTab === 'achievements';

    return (
      <div className="space-y-4">
        {/* Language Tabs Selector */}
        <div className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider px-2">Editing Language:</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setFormLang('both')}
              className={`px-3 py-1.5 text-xs font-bold transition-all ${
                formLang === 'both'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              Both (EN & AR)
            </button>
            <button
              type="button"
              onClick={() => setFormLang('en')}
              className={`px-3 py-1.5 text-xs font-bold transition-all ${
                formLang === 'en'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setFormLang('ar')}
              className={`px-3 py-1.5 text-xs font-bold transition-all ${
                formLang === 'ar'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              العربية
            </button>
          </div>
        </div>

        {/* Name / Title (Bilingual) */}
        <div className="space-y-3">
          {(formLang === 'both' || formLang === 'en') && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span>{isLeaders || isStar ? 'Full Name' : 'Title'} (English) <span className="text-red-500">*</span></span>
                <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5">EN</span>
              </label>
              <input
                type="text"
                required
                value={formData.name || formData.title || ''}
                onChange={(e) => handleInputChange(isLeaders || isStar ? 'name' : 'title', e.target.value)}
                placeholder={isLeaders || isStar ? 'e.g. John Doe' : 'e.g. Green Hydrogen Workshop'}
                className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {(formLang === 'both' || formLang === 'ar') && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span>{isLeaders || isStar ? 'الاسم واللقب' : 'العنوان'} (بالعربية)</span>
                <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5">AR</span>
              </label>
              <input
                type="text"
                dir="rtl"
                value={formData.name_ar || formData.title_ar || ''}
                onChange={(e) => handleInputChange(isLeaders || isStar ? 'name_ar' : 'title_ar', e.target.value)}
                placeholder={isLeaders || isStar ? 'مثال: أحمد بن علي' : 'مثال: ورشة عمل الهيدروجين الأخضر'}
                className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
              />
            </div>
          )}
        </div>

        {/* Single Image for Leaders & Star Members */}
        {(isLeaders || isStar) && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Image URL or Upload</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={formData.image || ''}
                onChange={(e) => handleInputChange('image', e.target.value)}
                placeholder="https://... or click upload ->"
                className="flex-1 bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
              />
              <label className="bg-slate-100 border border-slate-300 hover:border-slate-800 cursor-pointer flex items-center justify-center px-4 transition-colors">
                {uploadingImage ? <Loader2 className="w-5 h-5 animate-spin text-slate-700" /> : <Upload className="w-5 h-5 text-slate-600" />}
                <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              </label>
            </div>
            {formData.image && (
              <div className="mt-2 h-28 w-28 border border-slate-300 overflow-hidden bg-slate-100">
                <img src={formData.image} alt="Preview" className="w-full h-full object-cover" />
              </div>
            )}
          </div>
        )}

        {/* Multi Image for Events & Achievements */}
        {(isEvents || isAchievements) && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Images (up to 4) — First image is used as cover
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-2">
              {((formData.images as string[]) || []).map((imgUrl: string, idx: number) => (
                <div key={idx} className="relative h-28 border border-slate-300 overflow-hidden group bg-slate-100">
                  <img src={imgUrl} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeMultiImage(idx)}
                    className="absolute top-1 right-1 w-6 h-6 bg-rose-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {((formData.images as string[]) || []).length < 4 && (
                <label className="h-28 border-2 border-dashed border-slate-300 hover:border-slate-800 cursor-pointer flex flex-col items-center justify-center gap-1 transition-colors bg-slate-50">
                  {uploadingImage ? <Loader2 className="w-5 h-5 animate-spin text-slate-700" /> : <Upload className="w-5 h-5 text-slate-400" />}
                  <span className="text-[10px] text-slate-500 font-medium">Add Photo</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleMultiImageUpload} />
                </label>
              )}
            </div>
          </div>
        )}

        {/* Leaders Specific Fields (Role, Specialty, Bio, Socials) */}
        {isLeaders && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Role / Position (EN) <span className="text-red-500">*</span></span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.role || ''}
                    onChange={(e) => handleInputChange('role', e.target.value)}
                    placeholder="e.g. Club President"
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>المنصب / الصفة (AR)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formData.role_ar || ''}
                    onChange={(e) => handleInputChange('role_ar', e.target.value)}
                    placeholder="مثال: رئيس النادي"
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Specialty / Status (EN)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <input
                    type="text"
                    value={formData.specialty || ''}
                    onChange={(e) => handleInputChange('specialty', e.target.value)}
                    placeholder="e.g. Renewable Energy Engineer"
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>التخصص / الحالة (AR)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formData.specialty_ar || ''}
                    onChange={(e) => handleInputChange('specialty_ar', e.target.value)}
                    placeholder="مثال: مهندس طاقات متجددة"
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            <div className="space-y-3">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Bio / Summary (EN)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <textarea
                    rows={2}
                    value={formData.bio || ''}
                    onChange={(e) => handleInputChange('bio', e.target.value)}
                    placeholder="Brief leader bio..."
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>نبذة تعريفية (AR)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <textarea
                    rows={2}
                    dir="rtl"
                    value={formData.bio_ar || ''}
                    onChange={(e) => handleInputChange('bio_ar', e.target.value)}
                    placeholder="نبذة مختصرة عن القائد..."
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">LinkedIn URL</label>
                <input
                  type="url"
                  value={formData.socials?.linkedin || ''}
                  onChange={(e) => handleSocialChange('linkedin', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  placeholder="https://linkedin.com/in/..."
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">GitHub URL</label>
                <input
                  type="url"
                  value={formData.socials?.github || ''}
                  onChange={(e) => handleSocialChange('github', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  placeholder="https://github.com/..."
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={formData.socials?.mail || ''}
                  onChange={(e) => handleSocialChange('mail', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  placeholder="email@example.com"
                />
              </div>
            </div>
          </>
        )}

        {/* Events Specific Fields */}
        {isEvents && (
          <>
            <div className="space-y-3">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Description (English)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description || ''}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    placeholder="Event description in English..."
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>وصف الفعالية (بالعربية)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={formData.description_ar || ''}
                    onChange={(e) => handleInputChange('description_ar', e.target.value)}
                    placeholder="تفاصيل ووصف الفعالية باللغة العربية..."
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={formData.start_date || ''}
                  onChange={(e) => handleInputChange('start_date', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={formData.end_date || ''}
                  onChange={(e) => handleInputChange('end_date', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Time (EN)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 09:00 AM - 04:00 PM"
                    value={formData.time || ''}
                    onChange={(e) => handleInputChange('time', e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>التوقيت (AR)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="مثال: من 09:00 صباحاً إلى 04:00 مساءً"
                    value={formData.time_ar || ''}
                    onChange={(e) => handleInputChange('time_ar', e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Location (EN)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Main Auditorium, Batna"
                    value={formData.location || ''}
                    onChange={(e) => handleInputChange('location', e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>المكان (AR)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="مثال: قاعة المحاضرات الكبرى، باتنة"
                    value={formData.location_ar || ''}
                    onChange={(e) => handleInputChange('location_ar', e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            {/* Event Registration Setup Box */}
            <div className="p-4 border border-slate-300 bg-slate-50 space-y-4 mt-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-slate-700" /> Event Registration Settings
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex items-center gap-3 p-3 border border-slate-300 bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.registration_enabled ?? true}
                    onChange={(e) => handleInputChange('registration_enabled', e.target.checked)}
                    className="w-4 h-4 accent-slate-900"
                  />
                  <span className="text-xs font-bold text-slate-900">Enable Registration Form</span>
                </label>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Registration Format</label>
                  <select
                    value={formData.registration_type || 'individual'}
                    onChange={(e) => handleInputChange('registration_type', e.target.value)}
                    className="w-full bg-white border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="hackathon">Hackathon / Ideathon (Team or Solo)</option>
                    <option value="workshop">Bootcamp / Workshop (12-Digit Student ID)</option>
                    <option value="custom">Custom Event</option>
                    <option value="individual">Standard Individual Registration</option>
                    <option value="team">Standard Team Only Registration</option>
                  </select>
                </div>
              </div>

              {/* Custom Event Category Name */}
              {formData.registration_type === 'custom' && (
                <div className="pt-2 border-t border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Custom Event Category / Title *
                  </label>
                  <input
                    type="text"
                    value={formData.custom_event_type || ''}
                    onChange={(e) => handleInputChange('custom_event_type', e.target.value)}
                    placeholder="e.g., Panel Discussion, Exhibition, Scientific Forum..."
                    className="w-full bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-800 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Specify what type of custom event this is.</p>
                </div>
              )}

              {/* Team Size options for team and hackathon */}
              {(formData.registration_type === 'team' || formData.registration_type === 'hackathon') && (
                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {formData.registration_type === 'hackathon' ? 'Min Team Size (if team)' : 'Min Team Size'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={formData.min_team_size || 2}
                      onChange={(e) => handleInputChange('min_team_size', Number(e.target.value))}
                      className="w-full bg-white border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {formData.registration_type === 'hackathon' ? 'Max Team Size (if team)' : 'Max Team Size'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={formData.max_team_size || 5}
                      onChange={(e) => handleInputChange('max_team_size', Number(e.target.value))}
                      className="w-full bg-white border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              )}

              {/* Registration Deadline Presets */}
              <div className="pt-2 border-t border-slate-200">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Registration Window / Timer Duration
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  {[
                    { id: '3', label: '3 Days' },
                    { id: '5', label: '5 Days' },
                    { id: '7', label: '7 Days' },
                    { id: 'custom', label: 'Custom Date' }
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleDeadlinePresetChange(p.id)}
                      className={`px-3 py-1.5 text-xs font-bold transition-all border ${
                        deadlinePreset === p.id 
                          ? 'bg-slate-900 text-white border-slate-900' 
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {deadlinePreset === 'custom' && (
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Set Exact Deadline Date & Time</label>
                    <input
                      type="datetime-local"
                      value={formData.registration_deadline || ''}
                      onChange={(e) => handleInputChange('registration_deadline', e.target.value)}
                      className="w-full bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-800"
                    />
                  </div>
                )}

                {/* Per-Event Registration Form Field Toggles */}
                <div className="pt-2 border-t border-slate-200 mt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Registration Form Fields</span>
                    <span className="text-[10px] text-slate-500">Full Name &amp; Email are always required</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      {
                        key: 'require_institution',
                        label: 'Require Institution & Study Year',
                        hint: 'Shows Student Affiliation, Institution & Study Year fields',
                      },
                      {
                        key: 'require_phone',
                        label: 'Require Phone Number',
                        hint: 'Shows Phone Number input for each participant',
                      },
                      {
                        key: 'require_student_id',
                        label: 'Require Student Registration Number (12 digits)',
                        hint: 'Requires a 12-digit student registration number',
                      },
                    ].map((field) => {
                      const isOn = Boolean(formData[field.key]);
                      return (
                        <button
                          key={field.key}
                          type="button"
                          role="switch"
                          aria-checked={isOn}
                          onClick={() => handleInputChange(field.key, !isOn)}
                          className={`w-full flex items-center justify-between gap-3 p-2.5 border text-left transition-colors cursor-pointer ${
                            isOn
                              ? 'bg-emerald-50/70 border-emerald-300'
                              : 'bg-white border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900">{field.label}</span>
                            <span className="block text-[11px] text-slate-500">{field.hint}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 font-mono text-[10px] font-bold border ${
                                isOn
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                            >
                              {isOn ? 'ON' : 'OFF'}
                            </span>
                            <span
                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                isOn ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                  isOn ? 'translate-x-[18px]' : 'translate-x-1'
                                }`}
                              />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-2.5 rounded bg-sky-50 border border-sky-200 text-[11px] text-sky-900 mt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Confirmation Email Trigger</span>
                    <span className="px-1.5 py-0.5 bg-white border border-sky-300 font-mono text-[10px] font-bold">After Admin Acceptance</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 mt-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Acceptance Email Template (Sent After Approval)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        closeModal();
                        setActiveTab('email_studio');
                      }}
                      className="text-[11px] font-bold text-teal-700 hover:text-teal-900 underline cursor-pointer"
                    >
                      + Create New Template
                    </button>
                  </div>
                  <select
                    value={formData.email_template_id || ''}
                    onChange={(e) => {
                      const tplId = e.target.value || null;
                      handleInputChange('email_template_id', tplId);
                      const tpl = savedEmailTemplates.find((t) => t.id === tplId) as any;
                      const details = tpl?.theme_config?.eventDetails;
                      if (details) {
                        if (!formData.title && details.eventTitle) handleInputChange('title', details.eventTitle);
                        if (!formData.location && details.place) handleInputChange('location', details.place);
                        const dt = [details.day, details.time].filter(Boolean).join(', ');
                        if (!formData.date && dt) handleInputChange('date', dt);
                      }
                    }}
                    className="w-full bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-800"
                  >
                    <option value="">Default E.R.I.S.E. Event Confirmation</option>
                    {savedEmailTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.category})
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const selectedTpl = savedEmailTemplates.find((t) => t.id === formData.email_template_id) as any;
                    const details = selectedTpl?.theme_config?.eventDetails;
                    if (!details) return null;
                    return (
                      <div className="p-2.5 rounded bg-teal-50/70 border border-teal-200 text-[11px] text-slate-700 space-y-1">
                        <div className="font-bold text-teal-900">Template Session Info:</div>
                        <div><strong>Title:</strong> {details.eventTitle || '—'}</div>
                        <div><strong>Place:</strong> {details.place || '—'} &nbsp;|&nbsp; <strong>Day &amp; Time:</strong> {[details.day, details.time].filter(Boolean).join(', ') || '—'}</div>
                        {details.notes && <div><strong>Notes:</strong> {details.notes}</div>}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Achievements Specific Fields */}
        {isAchievements && (
          <>
            <div className="space-y-3">
              {(formLang === 'both' || formLang === 'en') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Description (English)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">EN</span>
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description || ''}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    placeholder="Achievement details in English..."
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {(formLang === 'both' || formLang === 'ar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>تفاصيل الإنجاز (بالعربية)</span>
                    <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={formData.description_ar || ''}
                    onChange={(e) => handleInputChange('description_ar', e.target.value)}
                    placeholder="تفاصيل وقصة هذا الإنجاز باللغة العربية..."
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Year</label>
                <input
                  type="text"
                  placeholder="e.g. 2025"
                  value={formData.year || ''}
                  onChange={(e) => handleInputChange('year', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category (EN)</label>
                <select
                  value={formData.category || 'ACHIEVEMENT'}
                  onChange={(e) => handleInputChange('category', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                >
                  <option value="ACHIEVEMENT">ACHIEVEMENT</option>
                  <option value="EVENT PARTICIPATION">EVENT PARTICIPATION</option>
                  <option value="AWARD">AWARD</option>
                  <option value="RECOGNITION">RECOGNITION</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={formData.date || ''}
                  onChange={(e) => handleInputChange('date', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {(formLang === 'both' || formLang === 'ar') && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>الفئة أو التصنيف بالعربية</span>
                  <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                </label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="مثال: تكريم وجائزة تقديرية"
                  value={formData.category_ar || ''}
                  onChange={(e) => handleInputChange('category_ar', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                />
              </div>
            )}
          </>
        )}

        {/* Star Members Specific Fields (Organization EN & AR) */}
        {isStar && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Departments (English Tags)</label>
              <div className="flex flex-wrap gap-3">
                {['Projects', 'Organization', 'Media'].map((dept) => {
                  const currentOrgs: string[] = Array.from(
                    new Set((formData.organization || '').split(',').map((s: string) => s.trim()).filter(Boolean))
                  );
                  const isChecked = currentOrgs.includes(dept);

                  const toggleDept = (e: React.MouseEvent) => {
                    e.preventDefault();
                    let updated: string[];
                    if (isChecked) {
                      updated = currentOrgs.filter((s: string) => s !== dept);
                    } else {
                      updated = Array.from(new Set([...currentOrgs, dept]));
                    }
                    handleInputChange('organization', updated.join(', '));
                  };

                  return (
                    <label
                      key={dept}
                      onClick={toggleDept}
                      className={`flex items-center gap-2.5 px-4 py-2 border cursor-pointer font-semibold text-sm transition-all select-none ${
                        isChecked
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="w-4 h-4 accent-slate-900 cursor-pointer"
                      />
                      <span>{dept}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {(formLang === 'both' || formLang === 'ar') && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>اللجنة / القسم (بالعربية)</span>
                  <span className="text-[10px] uppercase font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5">AR</span>
                </label>
                <input
                  type="text"
                  dir="rtl"
                  placeholder="مثال: لجنة المشاريع، لجنة التنظيم"
                  value={formData.organization_ar || ''}
                  onChange={(e) => handleInputChange('organization_ar', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-sm focus:border-slate-800 focus:bg-white focus:outline-none font-arabic"
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // ─── Event Registrations Tab View ─────────────────────────────────────────
  const renderEventRegistrationsTab = () => {
    const totalCount = eventRegistrations.length;
    const approvedCount = eventRegistrations.filter(r => r.status === 'approved').length;
    const pendingCount = eventRegistrations.filter(r => !r.status || r.status === 'pending').length;
    const rejectedCount = eventRegistrations.filter(r => r.status === 'rejected').length;
    const clubMembersCount = eventRegistrations.filter(r => isAttendeeClubMember(r)).length;
    const nonMembersCount = eventRegistrations.filter(r => !isAttendeeClubMember(r)).length;

    const filteredRegistrations = eventRegistrations.filter((r) => {
      if (attendeeFilter === 'members') return isAttendeeClubMember(r);
      if (attendeeFilter === 'non_members') return !isAttendeeClubMember(r);
      return true;
    });

    return (
      <div className="space-y-4">
        {/* Header Controls */}
        <div className="bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="w-full sm:w-auto">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Filter by Event</label>
            <select
              value={selectedEventId}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                fetchEventRegistrations(e.target.value);
              }}
              className="w-full sm:w-72 bg-slate-50 border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-slate-800 focus:bg-white focus:outline-none cursor-pointer"
            >
              <option value="all">All Events ({eventsList.length})</option>
              {eventsList.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end flex-wrap">
            <div className="flex items-center gap-3 text-xs font-bold">
              <span className="text-emerald-700 font-mono">{approvedCount} Approved</span>
              <span className="text-amber-700 font-mono">{pendingCount} Pending</span>
              <span className="text-rose-700 font-mono">{rejectedCount} Rejected</span>
            </div>
            <div className="flex items-center gap-2">
              {totalCount > 0 && (
                <button
                  onClick={exportEventRegistrationsCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300 transition-colors cursor-pointer"
                  title="Export complete attendee list to CSV"
                >
                  <Download className="w-3.5 h-3.5" /> Export Event CSV
                </button>
              )}
              {nonMembersCount > 0 && (
                <button
                  onClick={exportFutureInvitesCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold border border-amber-300 transition-colors cursor-pointer"
                  title="Export non-members list for future event invitations"
                >
                  <Download className="w-3.5 h-3.5 text-amber-700" /> Export Future Invites ({nonMembersCount})
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Member Classification Filter Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            onClick={() => setAttendeeFilter('all')}
            className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border ${
              attendeeFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Participants ({totalCount})
          </button>
          <button
            onClick={() => setAttendeeFilter('members')}
            className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border ${
              attendeeFilter === 'members'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Club Members ({clubMembersCount})
          </button>
          <button
            onClick={() => setAttendeeFilter('non_members')}
            className={`px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border ${
              attendeeFilter === 'non_members'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Non-Members / Future Invites ({nonMembersCount})
          </button>
        </div>

        {/* List of Event Registrations */}
        {eventRegsLoading ? (
          <div className="flex justify-center py-12 bg-white border border-slate-200">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
          </div>
        ) : filteredRegistrations.length === 0 ? (
          <div className="bg-white border border-slate-200 p-8 text-center text-slate-500 text-xs">
            No event registrations found for this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRegistrations.map((item) => {
              const isExpanded = expandedRows.has(item.id);
              const members: any[] = item.event_registration_members || [];
              const leader = members.find((m: any) => m.is_leader) || members[0] || {};
              const isTeam = item.registration_type === 'team';
              const isMember = isAttendeeClubMember(item);
              const studentIdMatch = item.institution?.match(/\[ID:\s*(\d+)\]/) || item.companion_role?.match(/Student ID:\s*(\d+)/) || item.team_name?.match(/Student ID:\s*(\d+)/);
              const studentId = getDisplayFieldValue(item.student_id) || (studentIdMatch ? studentIdMatch[1] : null);
              const displayInstitution = getDisplayFieldValue(item.institution);
              const displayStudyYear = getDisplayFieldValue(item.study_year);

              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 transition-colors"
                >
                  {/* Collapsed Header */}
                  <div 
                    onClick={() => toggleRowExpand(item.id)}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
                        {isTeam ? <Users className="w-4 h-4" /> : <User className="w-4 h-4" />}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">
                            {isTeam ? (item.team_name || 'Team Registration') : leader.full_name}
                          </span>
                          <span className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                            item.status === 'approved' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                            item.status === 'rejected' ? 'bg-rose-50 text-rose-800 border-rose-300' :
                            'bg-amber-50 text-amber-800 border-amber-300'
                          }`}>
                            {item.status || 'pending'}
                          </span>
                          {isMember ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              Club Member
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              Non-Member (Future Invite)
                            </span>
                          )}
                          {studentId && (
                            <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-sky-50 text-sky-800 border border-sky-300">
                              Student ID: {studentId}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-500 mt-0.5">
                          Event: <strong className="text-slate-800">{item.events?.title || `#${item.event_id}`}</strong>
                          {displayInstitution ? ` • ${displayInstitution}` : ''}
                          {displayStudyYear ? (displayInstitution ? ` (${displayStudyYear})` : ` • ${displayStudyYear}`) : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 border-t md:border-t-0 pt-2.5 md:pt-0 border-slate-100 text-xs">
                      <div className="flex items-center gap-2">
                        {item.has_companion && (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold flex items-center gap-1">
                            <Car className="w-3 h-3" /> Companion
                          </span>
                        )}
                        {isTeam && (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold font-mono">
                            {members.length} Members
                          </span>
                        )}
                      </div>
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                    </div>
                  </div>

                  {/* Expanded Body */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/50 p-4 space-y-4">
                      {/* Companion Banner if present */}
                      {item.has_companion && (
                        <div className="p-3 bg-white border border-slate-200 flex items-center gap-2.5 text-xs">
                          <Car className="w-4 h-4 text-slate-600 shrink-0" />
                          <div>
                            <span className="font-bold text-slate-800 block text-xs">Accompanying Companion</span>
                            <span className="text-slate-900 font-medium">{item.companion_name}</span>
                            <span className="text-slate-500 ml-1.5">({item.companion_role})</span>
                          </div>
                        </div>
                      )}

                      {/* Non-Member Outreach Banner */}
                      {!isMember && (
                        <div className="p-3 bg-amber-50 border border-amber-200 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 text-amber-800">
                            <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              <strong>Non-member participant:</strong> Saved for upcoming recruitment cycles & future workshop invitations.
                            </span>
                          </div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-white border border-amber-300 px-2 py-0.5">
                            Future Invite Ready
                          </span>
                        </div>
                      )}

                      {/* Members Grid */}
                      <div>
                        <h4 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Registered Participant(s) ({members.length})
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {members.map((m: any, idx: number) => {
                            const matchingMember = findMatchingClubMember(m);
                            return (
                              <div key={m.id || idx} className={`p-3 bg-white border ${m.is_leader ? 'border-slate-800 shadow-xs' : 'border-slate-200'} flex flex-col justify-between`}>
                                <div>
                                  <div className="flex items-center justify-between mb-1.5">
                                    <span className="font-bold text-slate-900 text-xs">{m.full_name}</span>
                                    <div className="flex items-center gap-1">
                                      {matchingMember ? (
                                        <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9px] font-bold">
                                          Member
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-bold">
                                          Non-Member
                                        </span>
                                      )}
                                      {m.is_leader && (
                                        <span className="px-1.5 py-0.2 bg-slate-900 text-white text-[9px] font-bold uppercase">Leader</span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="space-y-0.5 text-xs text-slate-600">
                                    <p><strong className="text-slate-500 font-normal">Email:</strong> <a href={`mailto:${m.email}`} className="text-slate-800 hover:underline">{m.email}</a></p>
                                    {(() => {
                                      const displayPhone = getDisplayFieldValue(m.phone);
                                      if (!displayPhone) return null;
                                      return (
                                        <p><strong className="text-slate-500 font-normal">Phone:</strong> <a href={`tel:${displayPhone}`} className="text-slate-800 font-mono hover:underline">{displayPhone}</a></p>
                                      );
                                    })()}
                                  </div>
                                </div>

                                {matchingMember && (
                                  <div className="mt-2.5 pt-2 border-t border-slate-100">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEvaluatingMember(matchingMember);
                                        setEvaluatingDept((matchingMember.department as Department) || 'Projects');
                                        setMemberEvalModalOpen(true);
                                      }}
                                      className="w-full py-1 bg-teal-50 hover:bg-teal-100 text-[#0d5c63] border border-teal-200 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                      title="Evaluate Member Standing & Rating"
                                    >
                                      <Award className="w-3 h-3" /> Evaluate Member
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="pt-3 border-t border-slate-200 flex items-center justify-between flex-wrap gap-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {item.status !== 'approved' && (
                            <button
                              onClick={() => handleEventRegStatusChange(item.id, 'approved')}
                              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <CheckCircle className="w-3.5 h-3.5" /> Approve
                            </button>
                          )}
                          {item.status !== 'rejected' && (
                            <button
                              onClick={() => handleEventRegStatusChange(item.id, 'rejected')}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          )}
                          {item.status && item.status !== 'pending' && (
                            <button
                              onClick={() => handleEventRegStatusChange(item.id, 'pending')}
                              className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-xs font-medium transition-colors cursor-pointer"
                            >
                              Reset to Pending
                            </button>
                          )}

                          {/* Fast Evaluate Action if main attendee is a member */}
                          {isMember && (
                            <button
                              type="button"
                              onClick={() => {
                                const match = findMatchingClubMember(leader) || findMatchingClubMember(item);
                                if (match) {
                                  setEvaluatingMember(match);
                                  setEvaluatingDept((match.department as Department) || 'Projects');
                                  setMemberEvalModalOpen(true);
                                }
                              }}
                              className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-[#0d5c63] border border-teal-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" /> Evaluate Standing
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => handleDeleteEventReg(item.id)}
                          className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-300 hover:border-rose-200 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>

                      {/* Event Email Action (Combined Invitation & Selection Pass) */}
                      <div className="w-full pt-2.5 border-t border-slate-200">
                        <button
                          onClick={() => {
                            const targetName = isTeam ? (item.team_name || 'Team') : leader.full_name;
                            const linkedTplId = item.events?.email_template_id || '';
                            const linkedTpl = savedEmailTemplates.find((t) => t.id === linkedTplId) as any;
                            const tplDetails = linkedTpl?.theme_config?.eventDetails || {};
                            const evDateTime = [item.events?.date, item.events?.time].filter(Boolean).join(' • ')
                              || [tplDetails.day, tplDetails.time].filter(Boolean).join(' • ')
                              || '';
                            const evLocation = item.events?.location || tplDetails.place || '';
                            const evNotes = tplDetails.notes || '';
                            setIsBulkEmailMode(false);
                            setTargetRecipientName(targetName);
                            setTargetEmail(leader.email || '');
                            setEventTitle(item.events?.title || tplDetails.eventTitle || 'E.R.I.S.E. Event');
                            setSelectedEmailTemplateId(linkedTplId);
                            setMeetingDateTime(evDateTime);
                            setMeetingLocation(evLocation);
                            setEventNotes(evNotes);
                            setEmailType('event_invitation');
                            setEmailSuccessMsg(null);
                            setEmailErrorMsg(null);
                            setEmailModalOpen(true);
                          }}
                          className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Send Event Invitation & Selection Pass</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // ─── Intake Registrations Tab Content ────────────────────────────────────
  const renderRegistrationsTab = () => {
    const totalCount = data.length;
    const approvedCount = data.filter((r) => r.status === 'approved').length;
    const pendingCount = data.filter((r) => !r.status || r.status === 'pending').length;
    const rejectedCount = data.filter((r) => r.status === 'rejected').length;
    const meetingSentCount = data.filter((r) => Boolean(r.meeting_email_sent)).length;
    const meetingPendingCount = totalCount - meetingSentCount;
    const acceptanceSentCount = data.filter((r) => Boolean(r.acceptance_email_sent)).length;
    const acceptancePendingCount = totalCount - acceptanceSentCount;

    const filteredMembers = data.filter((item) => {
      const status = item.status || 'pending';
      if (memberStatusFilter === 'pending' || memberStatusFilter === 'approved' || memberStatusFilter === 'rejected') {
        if (status !== memberStatusFilter) return false;
      } else if (memberStatusFilter === 'meeting_sent') {
        if (!item.meeting_email_sent) return false;
      } else if (memberStatusFilter === 'meeting_pending') {
        if (item.meeting_email_sent) return false;
      } else if (memberStatusFilter === 'acceptance_sent') {
        if (!item.acceptance_email_sent) return false;
      } else if (memberStatusFilter === 'acceptance_pending') {
        if (item.acceptance_email_sent) return false;
      }

      if (memberSearchQuery.trim()) {
        const q = memberSearchQuery.toLowerCase();
        const depts = Array.isArray(item.departments) ? item.departments.join(' ') : (item.departments || '');
        const matchName = item.full_name?.toLowerCase().includes(q);
        const matchEmail = item.email?.toLowerCase().includes(q);
        const matchPhone = item.phone?.toLowerCase().includes(q);
        const matchSpec = item.specialization?.toLowerCase().includes(q);
        const matchDept = depts.toLowerCase().includes(q);
        const matchId = item.student_id?.toLowerCase().includes(q);
        return matchName || matchEmail || matchPhone || matchSpec || matchDept || matchId;
      }
      return true;
    });

    return (
      <div className="space-y-4">
        {/* Top Header Card */}
        <div className="bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-slate-900 font-bold text-base flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-slate-700" /> Club Membership Intake Status
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {registrationOpen ? 'Club intake form is currently OPEN for new student applications.' : 'Club intake form is currently CLOSED.'}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={() => setSyncModalOpen(true)}
              disabled={syncingEmailLogs}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              title="Sync or import delivered recruitment emails"
            >
              {syncingEmailLogs ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{syncingEmailLogs ? 'Syncing...' : 'Sync Email Logs'}</span>
            </button>
            {totalCount > 0 && (
              <button
                onClick={exportClubRegistrationsCSV}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            )}
            <button
              onClick={toggleRegistration}
              disabled={togglingRegistration}
              className={`flex items-center gap-2 px-4 py-1.5 font-bold text-xs transition-all shrink-0 border cursor-pointer ${
                registrationOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-rose-50 text-rose-800 border-rose-300'
              }`}
            >
              {togglingRegistration ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : registrationOpen ? (
                <ToggleRight className="w-4 h-4 text-emerald-700" />
              ) : (
                <ToggleLeft className="w-4 h-4 text-rose-700" />
              )}
              {registrationOpen ? 'Intake Open' : 'Intake Closed'}
            </button>
          </div>
        </div>

        {syncResultBanner && (
          <div className={`p-3.5 border text-xs font-medium flex items-center justify-between gap-3 ${
            syncResultBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}>
            <div className="flex items-center gap-2">
              {syncResultBanner.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{syncResultBanner.message}</span>
            </div>
            <button
              onClick={() => setSyncResultBanner(null)}
              className="text-slate-400 hover:text-slate-700 text-xs p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="bg-white border border-slate-200 p-3 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search member by name, email, phone, year, department..."
              value={memberSearchQuery}
              onChange={(e) => setMemberSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-800 focus:bg-white focus:outline-none"
            />
            {memberSearchQuery && (
              <button
                onClick={() => setMemberSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: `All (${totalCount})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'approved', label: `Approved (${approvedCount})` },
              { id: 'rejected', label: `Rejected (${rejectedCount})` },
              { id: 'meeting_sent', label: `Meeting Sent (${meetingSentCount})` },
              { id: 'meeting_pending', label: `Meeting Pending (${meetingPendingCount})` },
              { id: 'acceptance_sent', label: `Acceptance Sent (${acceptanceSentCount})` },
              { id: 'acceptance_pending', label: `Acceptance Pending (${acceptancePendingCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setMemberStatusFilter(tab.id as any)}
                className={`px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                  memberStatusFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 hover:text-slate-900 border-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bulk Selection and Action Bar */}
        {filteredMembers.length > 0 && (
          <div className="bg-slate-900 text-white p-3 sm:p-4 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-xs select-none">
                <input
                  type="checkbox"
                  checked={filteredMembers.length > 0 && filteredMembers.every((m) => selectedMemberIds.has(m.id))}
                  onChange={() => handleSelectAllFiltered(filteredMembers)}
                  className="w-4 h-4 rounded border-slate-400 text-slate-900 bg-slate-800 focus:ring-0 cursor-pointer"
                />
                <span className="flex items-center gap-1.5">
                  {selectedMemberIds.size > 0 ? (
                    <span className="text-cyan-300 font-extrabold">{selectedMemberIds.size} Selected</span>
                  ) : (
                    <span className="text-slate-300">Select All ({filteredMembers.length})</span>
                  )}
                </span>
              </label>

              <div className="h-4 w-[1px] bg-slate-700 hidden sm:block" />

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400 text-[11px] hidden sm:inline">Select:</span>
                <button
                  type="button"
                  onClick={() => handleSelectFirstN(35, filteredMembers)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  title="Select first 35 members"
                >
                  Top 35
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectFirstN(40, filteredMembers)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  title="Select first 40 members"
                >
                  Top 40
                </button>
                {selectedMemberIds.size > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="px-2 py-1 bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 border border-slate-700 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Clear ({selectedMemberIds.size})
                  </button>
                )}
              </div>
            </div>

            {/* Bulk Action Buttons */}
            {selectedMemberIds.size > 0 ? (
              <div className="flex items-center gap-2 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={handleOpenBulkMeetingModal}
                  className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                  title="Send Interview / Meeting Invitation with custom time & place"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Interview Invite ({selectedMemberIds.size})</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenBulkAcceptanceModal}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                  title="Send Recruitment Acceptance & Approve selected members"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Send Acceptance ({selectedMemberIds.size})</span>
                </button>

                <button
                  type="button"
                  onClick={handleBulkApproveStatusOnly}
                  disabled={bulkActionLoading}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  title="Approve selected members without sending emails"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Approve Only</span>
                </button>

                <button
                  type="button"
                  onClick={handleBulkDelete}
                  disabled={bulkActionLoading}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  title="Permanently delete selected members"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete ({selectedMemberIds.size})</span>
                </button>
              </div>
            ) : (
              <div className="text-slate-400 text-xs hidden lg:block italic">
                Check members to send interview invitations, accept, or delete in bulk.
              </div>
            )}
          </div>
        )}

        {/* Member List */}
        {dataLoading ? (
          <div className="flex justify-center py-12 bg-white border border-slate-200">
            <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="bg-white border border-slate-200 p-8 text-center text-slate-500 text-xs">
            {memberSearchQuery || memberStatusFilter !== 'all'
              ? 'No member registrations match your search or filter.'
              : 'No club registrations found.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredMembers.map((item) => {
              const status = item.status || 'pending';
              const isSelected = selectedMemberIds.has(item.id);
              const depts: string[] = Array.isArray(item.departments)
                ? item.departments
                : typeof item.departments === 'string'
                ? [item.departments]
                : [];

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedMember(item);
                    setMemberModalOpen(true);
                  }}
                  className={`p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors cursor-pointer group border ${
                    isSelected
                      ? 'bg-slate-50 border-slate-900 ring-1 ring-slate-900/30 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSelectMember(item.id);
                      }}
                      className="pt-1.5 pr-0.5 cursor-pointer shrink-0"
                      title={isSelected ? "Deselect member" : "Select member"}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}} // handled by wrapper onClick
                        className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                      />
                    </div>

                    <div className="w-9 h-9 bg-slate-100 border border-slate-300 text-slate-700 font-bold flex items-center justify-center text-xs uppercase shrink-0">
                      {item.full_name ? item.full_name.charAt(0) : 'M'}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">
                          {item.full_name}
                        </span>
                        <span
                          className={`px-2 py-0.2 text-[10px] font-mono uppercase border ${
                            status === 'approved'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : status === 'rejected'
                              ? 'bg-rose-50 text-rose-800 border-rose-300'
                              : 'bg-amber-50 text-amber-800 border-amber-300'
                          }`}
                        >
                          {status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                        {item.student_id ? (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 bg-cyan-50 border border-cyan-200 text-cyan-800 rounded">
                            ID: {item.student_id}
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] text-slate-400 italic">
                            No ID
                          </span>
                        )}
                        <span>Yr {item.study_year}</span>
                        {item.specialization && <span>• {item.specialization}</span>}
                        <span>• {item.email}</span>
                        <span className="font-mono">• {item.phone}</span>
                      </p>

                      {depts.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          {depts.map((d) => (
                            <span key={d} className="px-1.5 py-0.2 bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                              {d}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Email Delivery Status Badges */}
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        {item.meeting_email_sent ? (
                          <span
                            className="px-2 py-0.5 bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold flex items-center gap-1 rounded"
                            title={item.meeting_email_sent_at ? `Meeting invite sent on ${new Date(item.meeting_email_sent_at).toLocaleString()}` : 'Meeting invite sent'}
                          >
                            <Calendar className="w-2.5 h-2.5" /> Meeting Sent
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 text-slate-400 text-[10px] font-medium rounded">
                            Meeting: Not Sent
                          </span>
                        )}

                        {item.acceptance_email_sent ? (
                          <span
                            className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold flex items-center gap-1 rounded"
                            title={item.acceptance_email_sent_at ? `Acceptance email sent on ${new Date(item.acceptance_email_sent_at).toLocaleString()}` : 'Acceptance email sent'}
                          >
                            <CheckCircle className="w-2.5 h-2.5" /> Acceptance Sent
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 text-slate-400 text-[10px] font-medium rounded">
                            Acceptance: Not Sent
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between md:justify-end gap-2 shrink-0 border-t md:border-t-0 pt-2.5 md:pt-0 border-slate-100"
                  >
                    <span className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hidden sm:inline mr-2">
                      Details →
                    </span>

                    {status !== 'approved' && (
                      <button
                        onClick={() => handleMemberStatusChange(item.id, 'approved')}
                        disabled={statusUpdatingId === item.id}
                        className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Accept / Approve Member"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> <span>Accept</span>
                      </button>
                    )}

                    {status !== 'rejected' && (
                      <button
                        onClick={() => handleMemberStatusChange(item.id, 'rejected')}
                        disabled={statusUpdatingId === item.id}
                        className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Reject Member"
                      >
                        <XCircle className="w-3.5 h-3.5" /> <span>Reject</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleDeleteMember(item.id, item.full_name)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                      title="Delete Member"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  if (!isAuthenticated) {
    return (
      <div className="erise-admin-shell fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 font-sans">
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="fixed top-4 right-4 p-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:border-[#0d5c63] dark:hover:border-[#00e5ff] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-[#00e5ff]" /> : <Moon className="w-4 h-4 text-[#0d5c63]" />}
        </button>

        <div className="bg-white p-6 sm:p-8 border border-slate-300 rounded-2xl w-full max-w-md space-y-5 shadow-sm">
          <div className="text-center space-y-2.5">
            <div className="flex justify-center">
              <Logo variant="full" className="h-12 w-auto" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">
              E.R.I.S.E. Administrative Portals
            </h1>
            <div className="inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-accent" />
              <span>President, HR &amp; Department Leaders Gateway</span>
            </div>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 text-xs font-medium flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {lockoutSeconds > 0 && (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 p-3 text-xs font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0 animate-spin text-amber-700" />
              <span>Security lockout active: {lockoutSeconds}s remaining</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Dashboard Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password..."
                  disabled={lockoutSeconds > 0 || loading}
                  className="w-full bg-slate-50 border border-slate-300 pl-3.5 pr-10 py-2.5 text-slate-900 text-xs focus:border-slate-800 focus:bg-white focus:outline-none transition-colors disabled:opacity-50"
                  required
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors p-1"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Optional Username Accordion if specific user login is needed */}
            <div>
              <button
                type="button"
                onClick={() => setUsername(username ? '' : 'admin')}
                className="text-[11px] text-slate-500 hover:text-slate-800 transition-colors"
              >
                {username ? 'Hide custom username' : 'Specify custom username (optional)'}
              </button>

              {username !== '' && (
                <div className="mt-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin or ayoub_berbache"
                    disabled={lockoutSeconds > 0 || loading}
                    className="w-full bg-slate-50 border border-slate-300 px-3 py-2 text-slate-900 text-xs focus:border-slate-800 focus:bg-white focus:outline-none disabled:opacity-50"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || lockoutSeconds > 0}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 px-4 flex items-center justify-center gap-2 transition-colors disabled:opacity-50 text-xs tracking-wider uppercase cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Authenticate & Enter Dashboard</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-200 text-center">
            <p className="text-[11px] text-slate-500">
              Department credentials automatically route to the corresponding department dashboard.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ─── AUTHENTICATED DASHBOARD VIEW ──────────────────────────────────────────
  const isViewingProjects = userRole === 'head_projects' || (userRole === 'admin' && (portalSlug === 'projects' || activeTab === 'portal_projects'));
  const isViewingOrganization = userRole === 'head_organization' || (userRole === 'admin' && (portalSlug === 'organization' || activeTab === 'portal_organization'));
  const isViewingMedia = userRole === 'head_media' || (userRole === 'admin' && (portalSlug === 'media' || activeTab === 'portal_media'));

  const roleTitle = 
    userRole === 'admin' ? 'Super Admin' :
    userRole === 'head_projects' ? 'Projects Head' :
    userRole === 'head_organization' ? 'Organization Head' :
    userRole === 'head_media' ? 'Media Head' : 'Staff';

  const sidebarTabs = [
    { key: 'leaders', label: 'Leaders', icon: Users },
    { key: 'events', label: 'Events', icon: Calendar },
    { key: 'event_registrations', label: 'Event Registrations', icon: UserCheck },
    { key: 'achievements', label: 'Achievements', icon: Award },
    { key: 'star_members', label: 'Star Members', icon: Star },
    { key: 'registrations', label: 'Club Intake', icon: ClipboardList },
    { key: 'email_studio', label: 'Email Studio', icon: Palette },
  ] as const;

  const departmentLinks = [
    { slug: 'projects', label: 'Projects Portal', icon: Cpu },
    { slug: 'organization', label: 'Organization Portal', icon: Building },
    { slug: 'media', label: 'Media Portal', icon: Camera },
  ];

  return (
    <div className="erise-admin-shell fixed inset-0 z-50 overflow-hidden flex flex-col font-sans">
      {/* Top Static Header */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between z-20">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#0d5c63] text-white dark:bg-[#00e5ff] dark:text-[#060f1c] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-slate-900 text-sm sm:text-base truncate">
                {isViewingProjects ? 'Projects Administration' :
                 isViewingOrganization ? 'Organization & Logistics' :
                 isViewingMedia ? 'Media & Production' : 'E.R.I.S.E. Administrative Portal'}
              </span>
              <span className="text-slate-300 hidden xs:inline">•</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hidden xs:inline-flex">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {currentUser?.name || 'Administrator'} • <span className="font-mono text-slate-700">{roleTitle}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#00e5ff]" /> : <Moon className="w-4 h-4 text-[#0d5c63]" />}
          </button>

          {userRole === 'admin' && (isViewingProjects || isViewingOrganization || isViewingMedia) && (
            <button
              onClick={() => {
                setActiveTab('leaders');
                navigate('/admin/super');
              }}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold transition-colors cursor-pointer"
            >
              <span className="hidden sm:inline">← Return to </span>Core Admin
            </button>
          )}

          <button
            onClick={handleLogout}
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-white hover:bg-rose-500/10 text-slate-700 hover:text-rose-600 border border-slate-300 hover:border-rose-400 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> <span className="hidden xs:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Horizontal Mobile Navigation Bar for Super Admin */}
      {userRole === 'admin' && !isViewingProjects && !isViewingOrganization && !isViewingMedia && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-2 overflow-x-auto flex items-center gap-1.5 no-scrollbar shrink-0">
          {sidebarTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  setActiveTab(tab.key as any);
                  if (portalSlug !== 'super') navigate('/admin/super');
                }}
                className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 hover:text-slate-900 border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          {!MASK_PORTAL_BUTTONS && departmentLinks.map((dept) => {
            const Icon = dept.icon;
            return (
              <button
                key={dept.slug}
                onClick={() => {
                  setActiveTab(`portal_${dept.slug}` as any);
                  navigate(`/admin/${dept.slug}`);
                }}
                className="px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap bg-white text-slate-700 hover:text-slate-900 border border-slate-300 shrink-0 cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{dept.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Body Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Sidebar (Only in Super Admin core view) */}
        {userRole === 'admin' && !isViewingProjects && !isViewingOrganization && !isViewingMedia && (
          <aside className="hidden lg:flex w-56 shrink-0 bg-white border-r border-slate-200 p-3 flex-col justify-between overflow-y-auto">
            <div className="space-y-1">
              <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Club Core Modules
              </div>
              {sidebarTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => {
                      setActiveTab(tab.key as any);
                      if (portalSlug !== 'super') navigate('/admin/super');
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer border ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'text-slate-700 hover:bg-slate-100 border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}

              {!MASK_PORTAL_BUTTONS && (
                <>
                  <div className="px-2.5 pt-4 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-t border-slate-200 mt-3">
                    Department Portals
                  </div>
                  {departmentLinks.map((dept) => {
                    const Icon = dept.icon;
                    return (
                      <button
                        key={dept.slug}
                        onClick={() => {
                          setActiveTab(`portal_${dept.slug}` as any);
                          navigate(`/admin/${dept.slug}`);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2.5 text-slate-700 hover:bg-slate-100 border border-transparent transition-colors cursor-pointer"
                      >
                        <Icon className="w-4 h-4" />
                        <span>{dept.label}</span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500 space-y-1">
              <div className="font-semibold text-slate-700">Status: <span className="font-mono text-emerald-600 dark:text-emerald-400">Connected</span></div>
              <div>Unified Primary Club DB</div>
            </div>
          </aside>
        )}

        {/* Scrollable Content Viewport */}
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6 bg-dominant">
          {isViewingProjects ? (
            <ProjectsPortal isSuperAdmin={userRole === 'admin'} onBackToAdmin={() => { setActiveTab('leaders'); navigate('/admin/super'); }} />
          ) : isViewingOrganization ? (
            <OrganizationPortal isSuperAdmin={userRole === 'admin'} onBackToAdmin={() => { setActiveTab('leaders'); navigate('/admin/super'); }} />
          ) : isViewingMedia ? (
            <MediaPortal isSuperAdmin={userRole === 'admin'} onBackToAdmin={() => { setActiveTab('leaders'); navigate('/admin/super'); }} />
          ) : activeTab === 'event_registrations' ? (
            <>
              <div className="mb-4">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Event Registrations</h2>
                <p className="text-xs text-slate-500">Manage participant and team registrations per event.</p>
              </div>
              {renderEventRegistrationsTab()}
            </>
          ) : activeTab === 'email_studio' ? (
            <>
              <div className="mb-4">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Email Template Studio</h2>
                <p className="text-xs text-slate-500">Design branded workshop, bootcamp, competition, and recruitment templates with custom colors, fonts, and placed images.</p>
              </div>
              <EmailTemplateStudio onTemplatesChanged={setSavedEmailTemplates} />
            </>
          ) : activeTab === 'registrations' ? (
            <>
              <div className="mb-4">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">Club Intake Registrations</h2>
                <p className="text-xs text-slate-500">Review student applicants and approve new club recruits.</p>
              </div>
              {renderRegistrationsTab()}
            </>
          ) : (
            <>
              <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 capitalize">{activeTab.replace('_', ' ')} Management</h2>
                  <p className="text-xs text-slate-500">Manage club {activeTab.replace('_', ' ')} records.</p>
                </div>
                <button 
                  onClick={() => openModal('add')}
                  className="flex items-center gap-1.5 bg-slate-900 text-white px-3.5 py-1.5 hover:bg-slate-800 transition-colors font-bold text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add New
                </button>
              </div>

              {dataLoading ? (
                <div className="flex justify-center py-12 bg-white border border-slate-200">
                  <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
                </div>
              ) : data.length === 0 ? (
                <div className="p-8 text-center bg-white border border-slate-200 text-slate-500 text-xs">
                  No records found for this module. Click "Add New" to create one.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 overflow-hidden">
                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 uppercase tracking-wider text-[11px] border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5 font-bold w-14">ID</th>
                          <th className="px-4 py-2.5 font-bold w-20">Image</th>
                          <th className="px-4 py-2.5 font-bold">Name / Title</th>
                          <th className="px-4 py-2.5 font-bold w-28 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {data.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 text-slate-900 font-mono font-bold">{item.id}</td>
                            <td className="px-4 py-3">
                              {item.image ? (
                                <div className="w-9 h-9 border border-slate-200 overflow-hidden">
                                  <img src={item.image} alt="" className="w-full h-full object-cover" />
                                </div>
                              ) : (
                                <div className="w-9 h-9 bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] text-slate-400">None</div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col">
                                <span className="text-slate-900 font-bold text-xs">{item.name || item.title}</span>
                                {(item.name_ar || item.title_ar) && (
                                  <span className="text-xs text-emerald-800 font-arabic font-medium dir-rtl text-right">
                                    {item.name_ar || item.title_ar}
                                  </span>
                                )}
                                {(item.role || item.role_ar) && (
                                  <span className="text-[11px] text-slate-500">
                                    {item.role} {item.role_ar ? `• ${item.role_ar}` : ''}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {activeTab === 'events' && (
                                  <button
                                    type="button"
                                    onClick={() => handleExportSingleEventCSV(item)}
                                    className="p-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition-colors cursor-pointer"
                                    title="Download Event Registrations (CSV)"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button onClick={() => openModal('edit', item)} className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors cursor-pointer" title="Edit">
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => handleDelete(item.id)} className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer" title="Delete">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards View */}
                  <div className="md:hidden divide-y divide-slate-200">
                    {data.map((item) => (
                      <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.image ? (
                            <img src={item.image} alt="" className="w-11 h-11 object-cover border border-slate-200 shrink-0" />
                          ) : (
                            <div className="w-11 h-11 bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center text-[10px] text-slate-400">None</div>
                          )}
                          <div className="min-w-0">
                            <span className="block font-bold text-slate-900 text-xs truncate">{item.name || item.title}</span>
                            {(item.name_ar || item.title_ar) && (
                              <span className="block text-xs text-emerald-800 font-arabic truncate font-medium dir-rtl">
                                {item.name_ar || item.title_ar}
                              </span>
                            )}
                            {(item.role || item.role_ar) && (
                              <span className="block text-[11px] text-slate-500 truncate">
                                {item.role} {item.role_ar ? `• ${item.role_ar}` : ''}
                              </span>
                            )}
                            <span className="block text-[10px] text-slate-400 font-mono">ID #{item.id}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {activeTab === 'events' && (
                            <button
                              type="button"
                              onClick={() => handleExportSingleEventCSV(item)}
                              className="p-2 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition-colors cursor-pointer"
                              title="Download Event Registrations (CSV)"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button onClick={() => openModal('edit', item)} className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors cursor-pointer" title="Edit">
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDelete(item.id)} className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer" title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-300 w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="text-base font-bold text-slate-900 capitalize">{modalMode} {activeTab.replace('_', ' ')}</h3>
              <button onClick={closeModal} className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <form id="crud-form" onSubmit={handleSave}>
                {renderFormFields()}
              </form>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2.5 bg-slate-50">
              <button 
                type="button" 
                onClick={closeModal}
                className="px-4 py-2 border border-slate-300 font-bold text-xs text-slate-700 bg-white hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button 
                form="crud-form"
                type="submit"
                disabled={saving || uploadingImage}
                className="px-5 py-2 font-bold text-xs bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Detail Panel Modal */}
      {memberModalOpen && selectedMember && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-300 w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-slate-200 text-slate-800 font-bold flex items-center justify-center text-base uppercase shrink-0">
                  {selectedMember.full_name ? selectedMember.full_name.charAt(0) : 'M'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-slate-900 truncate">{selectedMember.full_name}</h3>
                    <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                      selectedMember.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                      selectedMember.status === 'rejected' ? 'bg-rose-50 text-rose-700 border-rose-300' :
                      'bg-amber-50 text-amber-700 border-amber-300'
                    }`}>
                      {selectedMember.status || 'pending'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    Yr {selectedMember.study_year || '—'} • {selectedMember.specialization || selectedMember.department || 'Club Member'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => { setMemberModalOpen(false); setSelectedMember(null); }}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
              {/* Student Edu Number (Matricule Étudiant - 10 Digits) */}
              <div className="p-3 bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Student Edu Number (10 Digits)
                  </span>
                  {isEditingStudentId ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleSaveStudentId}
                        disabled={savingStudentId}
                        className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        {savingStudentId ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setIsEditingStudentId(false)}
                        className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setIsEditingStudentId(true);
                        setEditStudentIdVal(selectedMember.student_id || '');
                      }}
                      className="text-[11px] font-bold text-[#0d5c63] hover:underline cursor-pointer"
                    >
                      {selectedMember.student_id ? 'Edit Number' : '+ Add 12-Digit ID'}
                    </button>
                  )}
                </div>

                {isEditingStudentId ? (
                  <div className="flex items-center gap-2 mt-2">
                    <input
                      type="text"
                      maxLength={12}
                      autoFocus
                      value={editStudentIdVal}
                      onChange={(e) => setEditStudentIdVal(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      placeholder="e.g. 202435012345 (12 digits)"
                      className="w-full text-xs font-mono px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-[#0d5c63]"
                    />
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {editStudentIdVal.length}/12
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between mt-1">
                    <span className="font-mono text-xs font-bold text-slate-900 tracking-wider">
                      {selectedMember.student_id ? (
                        <span className="px-2 py-0.5 bg-cyan-50 border border-cyan-200 text-cyan-800 rounded">
                          {selectedMember.student_id}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic font-sans font-normal">
                          No student number assigned yet. Click "Add 12-Digit ID" above to set manually.
                        </span>
                      )}
                    </span>
                    {selectedMember.student_id && (
                      <button
                        onClick={() => copyToClipboard(selectedMember.student_id, 'student_id')}
                        className="text-[11px] text-slate-500 hover:text-slate-800 font-medium ml-2 cursor-pointer"
                      >
                        {copiedField === 'student_id' ? 'Copied' : 'Copy ID'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Contact Information */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Contact Details</h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                      <a href={`mailto:${selectedMember.email}`} className="text-xs font-medium text-slate-900 hover:underline truncate">
                        {selectedMember.email}
                      </a>
                    </div>
                    <button
                      onClick={() => copyToClipboard(selectedMember.email, 'email')}
                      className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition-colors shrink-0"
                      title="Copy Email"
                    >
                      {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedField === 'email' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Phone className="w-4 h-4 text-slate-500 shrink-0" />
                      <a href={`tel:${selectedMember.phone}`} className="text-xs font-medium text-slate-900 hover:underline truncate">
                        {selectedMember.phone}
                      </a>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`https://wa.me/${selectedMember.phone?.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                        title="WhatsApp"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => copyToClipboard(selectedMember.phone, 'phone')}
                        className="flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition-colors"
                        title="Copy Phone"
                      >
                        {copiedField === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedField === 'phone' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Academic Background */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Academic Background</h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 bg-slate-50 border border-slate-200">
                    <span className="block text-[11px] text-slate-500 mb-0.5">Study Year</span>
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-slate-600" /> Year {selectedMember.study_year}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200">
                    <span className="block text-[11px] text-slate-500 mb-0.5">Specialization</span>
                    <span className="font-bold text-slate-900 text-xs">
                      {selectedMember.specialization || 'N/A (1st/2nd Year)'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Departments (Multi-Department Transfer Control) */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Department Assignment &amp; Transfer</h4>
                <DepartmentTransferControl
                  registrationId={selectedMember.id}
                  currentDepartments={
                    Array.isArray(selectedMember.departments)
                      ? selectedMember.departments
                      : typeof selectedMember.departments === 'string' && selectedMember.departments
                        ? [selectedMember.departments]
                        : []
                  }
                  onUpdated={(nextDepts) => {
                    setSelectedMember((prev: any) => prev ? { ...prev, departments: nextDepts } : prev);
                    setData((prev) => prev.map((m) => m.id === selectedMember.id ? { ...m, departments: nextDepts } : m));
                  }}
                />
              </div>

              {/* Registration Date */}
              {selectedMember.registered_at && (
                <div className="text-xs text-slate-500 pt-2 border-t border-slate-200 flex items-center gap-2 font-mono">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Registered: {formatDate(selectedMember.registered_at)}</span>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <button
                  onClick={() => copyAllMemberInfo(selectedMember)}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-800 flex items-center gap-1.5 transition-colors"
                >
                  {copiedField === 'all' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedField === 'all' ? 'Info Copied!' : 'Copy All Info'}</span>
                </button>

                <button
                  onClick={() => handleDeleteMember(selectedMember.id, selectedMember.full_name)}
                  className="px-3 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Member
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                <button
                  onClick={() => handleMemberStatusChange(selectedMember.id, 'approved')}
                  disabled={statusUpdatingId === selectedMember.id || selectedMember.status === 'approved'}
                  className={`py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-all border ${
                    selectedMember.status === 'approved'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 opacity-70 cursor-default'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600'
                  }`}
                >
                  {statusUpdatingId === selectedMember.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle className="w-3.5 h-3.5" />
                  )}
                  {selectedMember.status === 'approved' ? 'Approved' : 'Accept / Approve'}
                </button>

                <button
                  onClick={() => handleMemberStatusChange(selectedMember.id, 'rejected')}
                  disabled={statusUpdatingId === selectedMember.id || selectedMember.status === 'rejected'}
                  className={`py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-all border ${
                    selectedMember.status === 'rejected'
                      ? 'bg-rose-50 text-rose-700 border-rose-300 opacity-70 cursor-default'
                      : 'bg-rose-600 text-white hover:bg-rose-700 border-rose-600'
                  }`}
                >
                  {statusUpdatingId === selectedMember.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  {selectedMember.status === 'rejected' ? 'Rejected' : 'Reject'}
                </button>
              </div>

              {/* Recruitment Email Tracking Overview */}
              <div className="bg-slate-50 border border-slate-200 p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center justify-between">
                  <span>Recruitment Email Tracking</span>
                  <span className="text-[10px] font-normal text-slate-400">Resend Status</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2 bg-white border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-600 font-medium flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-600" /> Meeting:
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedMember.meeting_email_sent ? (
                        <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 text-[10px] border border-blue-200 flex items-center gap-1 rounded">
                          <Check className="w-3 h-3" /> Sent {selectedMember.meeting_email_sent_at ? `(${new Date(selectedMember.meeting_email_sent_at).toLocaleDateString()})` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-medium text-[10px]">Not Sent</span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleMemberEmailStatus(selectedMember.id, selectedMember.email, 'meeting', !selectedMember.meeting_email_sent)}
                        className="text-[10px] text-blue-600 hover:text-blue-800 underline font-medium cursor-pointer"
                        title="Toggle meeting email sent status manually"
                      >
                        {selectedMember.meeting_email_sent ? 'Unmark' : 'Mark Sent'}
                      </button>
                    </div>
                  </div>

                  <div className="p-2 bg-white border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-600 font-medium flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-emerald-600" /> Acceptance:
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedMember.acceptance_email_sent ? (
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 text-[10px] border border-emerald-200 flex items-center gap-1 rounded">
                          <Check className="w-3 h-3" /> Sent {selectedMember.acceptance_email_sent_at ? `(${new Date(selectedMember.acceptance_email_sent_at).toLocaleDateString()})` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-medium text-[10px]">Not Sent</span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleMemberEmailStatus(selectedMember.id, selectedMember.email, 'acceptance', !selectedMember.acceptance_email_sent)}
                        className="text-[10px] text-emerald-600 hover:text-emerald-800 underline font-medium cursor-pointer"
                        title="Toggle acceptance email sent status manually"
                      >
                        {selectedMember.acceptance_email_sent ? 'Unmark' : 'Mark Sent'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recruitment Email Automation Actions */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                <button
                  onClick={() => {
                    setIsBulkEmailMode(false);
                    setEmailType('meeting');
                    setTargetRecipientName(selectedMember.full_name || '');
                    setTargetEmail(selectedMember.email || '');
                    setEmailSuccessMsg(null);
                    setEmailErrorMsg(null);
                    setEmailModalOpen(true);
                  }}
                  className="py-2 px-2.5 bg-white text-slate-800 hover:bg-slate-100 border border-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-600" />
                  <span>{selectedMember.meeting_email_sent ? 'Resend Meeting Email' : 'Send Meeting Email'}</span>
                </button>

                <button
                  onClick={() => {
                    setIsBulkEmailMode(false);
                    setEmailType('acceptance');
                    setTargetRecipientName(selectedMember.full_name || '');
                    setTargetEmail(selectedMember.email || '');
                    setAcceptanceDepts(
                      Array.isArray(selectedMember.departments)
                        ? selectedMember.departments.join(', ')
                        : selectedMember.departments || 'Organization'
                    );
                    setEmailSuccessMsg(null);
                    setEmailErrorMsg(null);
                    setEmailModalOpen(true);
                  }}
                  className="py-2 px-2.5 bg-white text-slate-800 hover:bg-slate-100 border border-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-600" />
                  <span>{selectedMember.acceptance_email_sent ? 'Resend Acceptance Email' : 'Send Acceptance Email'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email Sync & Import Modal */}
      {syncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-white border border-slate-300 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-slate-700" />
                <h3 className="text-base font-bold text-slate-900">
                  Sync &amp; Import Recruitment Email Logs
                </h3>
              </div>
              <button 
                onClick={() => setSyncModalOpen(false)} 
                className="text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tab switch */}
            <div className="flex border-b border-slate-200">
              <button
                onClick={() => setSyncModalTab('api')}
                className={`flex-1 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  syncModalTab === 'api'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                1. Auto-Sync from Resend API
              </button>
              <button
                onClick={() => setSyncModalTab('manual')}
                className={`flex-1 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  syncModalTab === 'manual'
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                2. Quick Paste / Import Emails
              </button>
            </div>

            {syncModalTab === 'api' ? (
              <div className="space-y-4 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  Antigravity queries the Resend API to fetch all recent sent emails and automatically matches each recipient with applicant records in the database.
                </p>

                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded space-y-1.5">
                  <p className="font-bold">⚠️ Note regarding Resend API Key Permissions:</p>
                  <p className="text-[11px] leading-relaxed text-amber-800">
                    If your current key was created with <strong>"Sending access" only</strong>, Resend will deny read requests. To enable auto-syncing, generate a <strong>"Full access" API key</strong> on <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer" className="underline font-bold text-amber-900">resend.com/api-keys</a> and paste it below, or update it in Vercel.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Full-Access Resend Key (Optional if configured on Vercel)
                  </label>
                  <input
                    type="password"
                    placeholder="re_..."
                    value={syncCustomApiKey}
                    onChange={(e) => setSyncCustomApiKey(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono text-xs focus:bg-white focus:border-slate-800"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setSyncModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 border border-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncResendEmailLogs()}
                    disabled={syncingEmailLogs}
                    className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {syncingEmailLogs ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Syncing from Resend...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Run Resend Auto-Sync</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <p className="text-slate-600 leading-relaxed">
                  You can copy recipient emails from your sent log at <a href="https://resend.com/emails" target="_blank" rel="noreferrer" className="underline font-bold text-blue-700">resend.com/emails</a> and paste them below (one per line, comma or space separated).
                </p>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Meeting / Interview Email Recipients
                  </label>
                  <textarea
                    rows={3}
                    placeholder="student1@hns-re2sd.dz&#10;student2@gmail.com"
                    value={manualMeetingEmails}
                    onChange={(e) => setManualMeetingEmails(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono text-xs focus:bg-white focus:border-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Acceptance Email Recipients
                  </label>
                  <textarea
                    rows={3}
                    placeholder="student3@hns-re2sd.dz&#10;student4@gmail.com"
                    value={manualAcceptanceEmails}
                    onChange={(e) => setManualAcceptanceEmails(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 font-mono text-xs focus:bg-white focus:border-slate-800"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setSyncModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 border border-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleManualBatchImport}
                    disabled={syncingEmailLogs}
                    className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {syncingEmailLogs ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Updating Database...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Save &amp; Mark as Sent</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Email Dialog Modal */}
      {emailModalOpen && (selectedMember || targetEmail || (isBulkEmailMode && selectedMemberIds.size > 0)) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 animate-in fade-in duration-150">
          <div className="bg-white border border-slate-300 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                {emailType === 'meeting' ? (
                  <Calendar className="w-5 h-5 text-slate-700" />
                ) : emailType === 'event_invitation' ? (
                  <Mail className="w-5 h-5 text-slate-700" />
                ) : (
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                )}
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {isBulkEmailMode ? (
                    emailType === 'meeting' ? `Schedule Interview (${selectedMemberIds.size} Members)` :
                    emailType === 'acceptance' ? `Send Acceptance (${selectedMemberIds.size} Members)` :
                    emailType === 'event_invitation' ? `Send Event Invitation (${selectedMemberIds.size} Members)` :
                    `Send Event Pass (${selectedMemberIds.size} Members)`
                  ) : (
                    emailType === 'meeting' ? 'Schedule Interview Email' :
                    emailType === 'acceptance' ? 'Send Recruitment Acceptance' :
                    emailType === 'event_invitation' ? 'Send Event Invitation' :
                    'Send Event Selection Pass'
                  )}
                </h3>
              </div>
              <button 
                onClick={() => setEmailModalOpen(false)} 
                className="text-slate-500 hover:text-slate-900 p-1 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isBulkEmailMode ? (
              <div className="bg-slate-50 border border-slate-200 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    Recipients: <strong className="text-cyan-800">{selectedMemberIds.size}</strong> members selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRecipientList(!showRecipientList)}
                    className="text-cyan-700 hover:text-cyan-900 underline font-semibold text-[11px] cursor-pointer"
                  >
                    {showRecipientList ? 'Hide List' : 'View Names'}
                  </button>
                </div>
                {showRecipientList && (
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border-t border-slate-200 pt-1.5 no-scrollbar">
                    {data.filter(m => selectedMemberIds.has(m.id)).map(m => (
                      <div key={m.id} className="flex items-center justify-between text-[11px] py-0.5 border-b border-slate-100 last:border-0">
                        <span className="font-semibold text-slate-900 truncate max-w-[170px]">{m.full_name}</span>
                        <span className="text-slate-500 font-mono text-[10px] truncate max-w-[180px]">{m.email}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-600 space-y-1">
                <p>Recipient: <strong className="text-slate-900">{targetRecipientName || selectedMember?.full_name}</strong> ({targetEmail || selectedMember?.email})</p>
              </div>
            )}

            {/* Bulk Progress Indicator */}
            {bulkProgress && (
              <div className="p-3 bg-cyan-50 border border-cyan-200 text-cyan-900 text-xs rounded space-y-1.5 animate-in fade-in">
                <div className="flex items-center justify-between font-bold">
                  <span>{bulkProgress.message}</span>
                  <span>{bulkProgress.current} / {bulkProgress.total}</span>
                </div>
                <div className="w-full bg-cyan-200 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-cyan-700 h-full transition-all duration-300"
                    style={{ width: `${Math.round((bulkProgress.current / Math.max(bulkProgress.total, 1)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Resend Notice if previously sent (single mode) */}
            {!isBulkEmailMode && !emailSuccessMsg && emailType === 'meeting' && (selectedMember?.meeting_email_sent || data.find(m => m.email?.toLowerCase() === (targetEmail || '').toLowerCase())?.meeting_email_sent) && (
              <div className="p-2.5 bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-center gap-2 rounded">
                <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Notice: A meeting email was previously sent to this recipient. Submitting will resend it smoothly.</span>
              </div>
            )}

            {!isBulkEmailMode && !emailSuccessMsg && emailType === 'acceptance' && (selectedMember?.acceptance_email_sent || data.find(m => m.email?.toLowerCase() === (targetEmail || '').toLowerCase())?.acceptance_email_sent) && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 rounded">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Notice: An acceptance email was previously sent to this recipient. Submitting will resend it smoothly.</span>
              </div>
            )}

            {emailSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{emailSuccessMsg}</span>
              </div>
            )}

            {emailErrorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{emailErrorMsg}</span>
              </div>
            )}

            {!emailSuccessMsg && (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Registered Email Template (Optional Override)
                  </label>
                  <select
                    value={selectedEmailTemplateId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedEmailTemplateId(nextId);
                      const picked = savedEmailTemplates.find((t) => t.id === nextId) as any;
                      const d = picked?.theme_config?.eventDetails;
                      if (d && (emailType === 'event_invitation' || emailType === 'event_acceptance')) {
                        if (d.eventTitle) setEventTitle(d.eventTitle);
                        const dt = [d.day, d.time].filter(Boolean).join(' • ');
                        if (dt) setMeetingDateTime(dt);
                        if (d.place) setMeetingLocation(d.place);
                        if (d.notes) setEventNotes(d.notes);
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs font-semibold text-slate-900"
                  >
                    <option value="">Use Default Built-in Layout</option>
                    {savedEmailTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.category})
                      </option>
                    ))}
                  </select>
                </div>
                {!isBulkEmailMode && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Recipient Name (Greeting Name)
                      </label>
                      <input
                        type="text"
                        value={targetRecipientName}
                        onChange={(e) => setTargetRecipientName(e.target.value)}
                        placeholder="Candidate Name or Team Name"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Recipient Email Address
                      </label>
                      <input
                        type="email"
                        value={targetEmail}
                        onChange={(e) => setTargetEmail(e.target.value)}
                        placeholder="candidate@example.com"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs font-medium text-slate-900"
                      />
                    </div>
                  </>
                )}

                {(emailType === 'event_invitation' || emailType === 'event_acceptance') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Event Title
                    </label>
                    <input
                      type="text"
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      placeholder="Event Title"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs font-bold text-slate-900"
                    />
                  </div>
                )}

                {emailType !== 'acceptance' && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Date &amp; Time
                      </label>
                      <input
                        type="text"
                        value={meetingDateTime}
                        onChange={(e) => setMeetingDateTime(e.target.value)}
                        placeholder="e.g. Tuesday, Aug 5 at 14:00"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Location / Venue
                      </label>
                      <input
                        type="text"
                        value={meetingLocation}
                        onChange={(e) => setMeetingLocation(e.target.value)}
                        placeholder="e.g. Batna Campus"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs font-semibold text-slate-900"
                      />
                    </div>
                  </>
                )}

                {(emailType === 'event_invitation' || emailType === 'event_acceptance') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Important Note / Instructions (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={eventNotes}
                      onChange={(e) => setEventNotes(e.target.value)}
                      placeholder="e.g. Please bring your laptop and student ID card."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs text-slate-900"
                    />
                  </div>
                )}

                {emailType === 'acceptance' && (
                  <div>
                    {isBulkEmailMode && (
                      <div className="mb-3 p-2.5 bg-slate-50 border border-slate-200 rounded space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                          <input
                            type="checkbox"
                            checked={useApplicantDepts}
                            onChange={(e) => setUseApplicantDepts(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 cursor-pointer"
                          />
                          <span>Use each member's chosen department(s) from registration</span>
                        </label>
                        <p className="text-[10px] text-slate-500 pl-6">
                          Each applicant will receive an acceptance customized with the department(s) they selected when applying.
                        </p>
                      </div>
                    )}

                    {(!isBulkEmailMode || !useApplicantDepts) && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                          {isBulkEmailMode ? 'Override Assigned Department(s) for All' : 'Assigned Department(s)'}
                        </label>
                        <input
                          type="text"
                          value={acceptanceDepts}
                          onChange={(e) => setAcceptanceDepts(e.target.value)}
                          placeholder="e.g. Organization, Media, Projects"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 focus:border-slate-800 focus:bg-white text-xs text-slate-900"
                        />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {['Projects', 'Organization', 'Media'].map((dept) => {
                            const isIncluded = acceptanceDepts.toLowerCase().includes(dept.toLowerCase());
                            return (
                              <button
                                key={dept}
                                type="button"
                                onClick={() => {
                                  const deptsArr = acceptanceDepts ? acceptanceDepts.split(',').map(s => s.trim()).filter(Boolean) : [];
                                  if (isIncluded) {
                                    setAcceptanceDepts(deptsArr.filter(d => !d.toLowerCase().includes(dept.toLowerCase())).join(', '));
                                  } else {
                                    setAcceptanceDepts([...deptsArr, dept].join(', '));
                                  }
                                }}
                                className={`px-2.5 py-1 text-xs font-bold transition-all border cursor-pointer ${
                                  isIncluded
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                + {dept}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                      Organization members will automatically receive a required onboarding note &amp; link to the E.R.I.S.E. portal.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="px-3.5 py-1.5 border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {emailSuccessMsg ? 'Close' : 'Cancel'}
              </button>

              {!emailSuccessMsg && (
                <button
                  type="button"
                  onClick={handleSendEmailSubmit}
                  disabled={emailSendingLoading}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {emailSendingLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending Email{isBulkEmailMode ? 's...' : '...'}</span>
                    </>
                  ) : (
                    <>
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {isBulkEmailMode ? (
                          emailType === 'meeting'
                            ? `Send ${selectedMemberIds.size} Interview Invitations`
                            : `Send ${selectedMemberIds.size} Acceptances & Approve`
                        ) : (
                          emailType === 'meeting' && (selectedMember?.meeting_email_sent || data.find(m => m.email?.toLowerCase() === (targetEmail || '').toLowerCase())?.meeting_email_sent)
                            ? 'Resend Meeting Email'
                            : emailType === 'acceptance' && (selectedMember?.acceptance_email_sent || data.find(m => m.email?.toLowerCase() === (targetEmail || '').toLowerCase())?.acceptance_email_sent)
                            ? 'Resend Acceptance Email'
                            : 'Send Email'
                        )}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: MEMBER EVALUATION MODAL FROM ADMIN ──────────────────── */}
      <PortalMemberEvaluationModal
        member={evaluatingMember}
        department={evaluatingDept}
        isOpen={memberEvalModalOpen && !!evaluatingMember}
        onClose={() => {
          setMemberEvalModalOpen(false);
          setEvaluatingMember(null);
        }}
        onSaved={() => {
          setMemberEvalModalOpen(false);
          setEvaluatingMember(null);
          if (activeTab === 'event_registrations') {
            fetchEventRegistrations(selectedEventId);
          } else if (activeTab === 'registrations') {
            fetchData('registrations');
          }
        }}
        isSuperAdmin={true}
      />
    </div>
  );
}
