import { z } from 'zod';
import { getAdminClient } from './_lib/supabaseAdmin.js';
import { applySecurityCors } from './_lib/auth.js';
import { appendRowToSheet, getGoogleConfigStatus } from './_lib/googleWorkspace.js';

const MemberPayloadSchema = z.object({
  is_leader: z.boolean().optional().default(true),
  full_name: z.string().min(2).max(160),
  email: z.string().email(),
  phone: z.string().max(40).nullable().optional().default(''),
});

const LegacyPayloadSchema = z.object({
  regPayload: z.object({
    event_id: z.union([z.number().int().positive(), z.string().min(1)]),
    registration_type: z.string().max(40).nullable().optional().default('individual'),
    team_name: z.string().max(160).nullable().optional(),
    institution: z.string().max(240).nullable().optional(),
    study_year: z.string().max(120).nullable().optional(),
    student_id: z.string().max(60).nullable().optional(),
    has_companion: z.boolean().nullable().optional().default(false),
    companion_name: z.string().max(160).nullable().optional(),
    companion_role: z.string().max(120).nullable().optional(),
    status: z.string().max(40).nullable().optional().default('pending'),
  }),
  memberPayloads: z.array(MemberPayloadSchema).min(1).max(12),
});

function resolveEventRegFields(eventRow: any) {
  const raw = (eventRow?.member_custom_roles && typeof eventRow.member_custom_roles === 'object'
    ? eventRow.member_custom_roles.__reg_fields
    : null) || {};
  const isTeam = eventRow?.registration_type === 'team';
  return {
    require_institution: typeof raw.require_institution === 'boolean' ? raw.require_institution : isTeam,
    require_phone: typeof raw.require_phone === 'boolean' ? raw.require_phone : isTeam,
    require_student_id: typeof raw.require_student_id === 'boolean' ? raw.require_student_id : false,
  };
}

export default async function handler(req: any, res: any) {
  applySecurityCors(req, res, 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const parsed = LegacyPayloadSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid event registration payload', details: parsed.error.flatten() });
  }

  const { regPayload, memberPayloads } = parsed.data;
  const supabase = getAdminClient();

  try {
    const eventIdNum = Number(regPayload.event_id);
    if (!Number.isFinite(eventIdNum) || eventIdNum <= 0) {
      return res.status(400).json({ error: 'Invalid event ID' });
    }
    const { data: eventRow, error: eventErr } = await supabase
      .from('events')
      .select('id, title, date, time, location, registration_enabled, registration_type, event_category, email_template_id, member_custom_roles')
      .eq('id', eventIdNum)
      .maybeSingle();

    if (eventErr) {
      console.error('[api/submit-event-registration] events lookup error:', eventErr);
      return res.status(500).json({ error: eventErr.message || 'Database error loading event' });
    }
    if (!eventRow) {
      return res.status(404).json({ error: 'Event not found' });
    }
    if (eventRow.registration_enabled === false) {
      return res.status(403).json({ error: 'Registration for this event is closed' });
    }

    // Check duplicate email for this event
    const leader = memberPayloads.find(m => m.is_leader) || memberPayloads[0];
    const { data: existingRegs } = await supabase
      .from('event_registrations')
      .select('id, event_registration_members!inner(email)')
      .eq('event_id', eventRow.id);

    const normalizedLeaderEmail = leader.email.trim().toLowerCase();
    const alreadyRegistered = (existingRegs || []).some((r: any) =>
      Array.isArray(r.event_registration_members) &&
      r.event_registration_members.some((m: any) => String(m.email || '').toLowerCase() === normalizedLeaderEmail)
    );

    if (alreadyRegistered) {
      return res.status(409).json({ error: 'This email is already registered for this event' });
    }

    const regFields = resolveEventRegFields(eventRow);
    const normalizedRegistrationType = (regPayload.registration_type || eventRow.registration_type || 'individual').trim() || 'individual';
    const normalizedInstitution = (regPayload.institution || '').trim() || 'Not provided';
    const normalizedStudyYear = (regPayload.study_year || '').trim() || 'Not specified';
    const normalizedStudentId = (regPayload.student_id || '').trim() || null;
    const normalizedTeamName = (regPayload.team_name || '').trim() || null;
    const normalizedHasCompanion = Boolean(regPayload.has_companion);
    const normalizedCompanionName = normalizedHasCompanion ? ((regPayload.companion_name || '').trim() || null) : null;
    const normalizedCompanionRole = (regPayload.companion_role || '').trim() || null;

    const { data: regData, error: regError } = await supabase
      .from('event_registrations')
      .insert([{
        event_id: eventRow.id,
        registration_type: normalizedRegistrationType,
        team_name: normalizedTeamName,
        institution: normalizedInstitution,
        study_year: normalizedStudyYear,
        student_id: normalizedStudentId,
        has_companion: normalizedHasCompanion,
        companion_name: normalizedCompanionName,
        companion_role: normalizedCompanionRole,
        status: 'pending',
      }])
      .select('id')
      .single();

    if (regError) throw regError;

    const registrationId = regData.id;
    const finalMembers = memberPayloads.map(m => ({
      registration_id: registrationId,
      is_leader: Boolean(m.is_leader),
      full_name: m.full_name.trim(),
      email: m.email.trim().toLowerCase(),
      phone: (m.phone || '').trim(),
    }));

    const { error: membersError } = await supabase
      .from('event_registration_members')
      .insert(finalMembers);

    if (membersError) throw membersError;

    // Do NOT send the confirmation/acceptance email on registration submission.
    // Emails are sent only when an admin accepts the registration from the dashboard.
    const emailSent = false;
    const googleStatus = getGoogleConfigStatus();
    const sheetInstitution = regFields.require_institution ? normalizedInstitution : (normalizedInstitution === 'Not provided' ? '' : normalizedInstitution);
    const sheetStudyYear = regFields.require_institution ? normalizedStudyYear : (normalizedStudyYear === 'Not specified' ? '' : normalizedStudyYear);
    const sheetPhone = (leader.phone || '').trim();

    if (googleStatus.sheetsConfigured) {
      await appendRowToSheet(
        'Event_Registrations',
        ['Timestamp', 'Registration ID', 'Event', 'Type', 'Team / Ref', 'Leader Name', 'Leader Email', 'Phone', 'Institution', 'Study Year', 'Members Count', 'Status'],
        [
          new Date().toISOString(),
          String(registrationId),
          eventRow.title,
          normalizedRegistrationType,
          normalizedTeamName || '',
          leader.full_name.trim(),
          normalizedLeaderEmail,
          sheetPhone,
          sheetInstitution,
          sheetStudyYear,
          String(finalMembers.length),
          'pending',
        ]
      ).catch(() => {});
    }

    return res.status(200).json({ success: true, id: registrationId, emailSent });
  } catch (err: any) {
    console.error('[api/submit-event-registration]', err);
    return res.status(500).json({ error: err?.message || 'Failed to submit event registration' });
  }
}
