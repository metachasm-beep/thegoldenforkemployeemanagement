'use server';
import { put } from '@vercel/blob';
import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';
import { extractCustomFields } from '@/lib/customFieldsUtils';
import { toIstDateKey } from '@/lib/hiringMetrics';
import {
  addDaysToIstDateKey,
  getKraftshalaMeta,
  isKraftshalaEmployee,
  KRAFTSHALA_CONSTANTS,
  KRAFTSHALA_ROLE,
} from '@/lib/kraftshala';
import { getSessionUser, requireManagerOrHR, logAction, createNotification, requireManager } from './core';

export async function addEmployee(data: FormData) {
  const user = await requireManagerOrHR();
  const requestedRole = data.get('role') as string;
  
  if (user.role === 'HR' && (requestedRole === 'Manager' || requestedRole === 'HR')) {
    throw new Error('HR is not authorized to create Manager or HR roles.');
  }
  
  if (requestedRole === 'Manager' && user.email !== 'metachasm@gmail.com') {
    throw new Error('Only the Head Manager can add other managers.');
  }

  try {
    const phone = ((data.get('phone') as string) || '').trim();
    const extractedCustom = extractCustomFields(data);
    if (phone) {
      extractedCustom.phone = phone;
    }

    const isKraftshala = requestedRole === KRAFTSHALA_ROLE;
    const todayIST = toIstDateKey(new Date());

    if (isKraftshala) {
      const cohortName =
        ((data.get('cohortName') as string) || '').trim() || 'Kraftshala Project Cohort';
      const projectStartDate =
        ((data.get('projectStartDate') as string) || '').trim() || todayIST;
      const projectEndDate =
        ((data.get('projectEndDate') as string) || '').trim() ||
        addDaysToIstDateKey(projectStartDate, KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS);
      const mentorContact = ((data.get('mentorContact') as string) || '').trim();

      extractedCustom.partnerOrg = KRAFTSHALA_CONSTANTS.PARTNER_ORG;
      extractedCustom.isPartnerStudent = true;
      extractedCustom.excludeFromHrHiring = true;
      extractedCustom.cohortName = cohortName;
      extractedCustom.projectStartDate = projectStartDate;
      extractedCustom.projectEndDate = projectEndDate;
      if (mentorContact) {
        extractedCustom.mentorContact = mentorContact;
      }
    }

    const rawBase = Number(data.get('baseSalary'));
    const rawProb = Number(data.get('probationSalary'));
    const rawComm = Number(data.get('commissionRate'));
    const rawTarget = Number(data.get('target'));
    const rawProbDur = Number(data.get('probationDuration'));

    const emp = await prisma.employee.create({
      data: {
        name: ((data.get('name') as string) || '').trim(),
        role: requestedRole,
        email: ((data.get('email') as string) || '').trim().toLowerCase(),
        startDate: isKraftshala ? extractedCustom.projectStartDate || todayIST : todayIST,
        baseSalary: isKraftshala ? 0 : Number.isFinite(rawBase) ? rawBase : 0,
        probationSalary: isKraftshala ? 0 : Number.isFinite(rawProb) ? rawProb : 15000,
        commissionRate: isKraftshala
          ? Number.isFinite(rawComm) && rawComm > 0
            ? rawComm
            : KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT
          : Number.isFinite(rawComm)
          ? rawComm
          : 0,
        target: Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 5,
        probationDuration: isKraftshala
          ? 0
          : Number.isFinite(rawProbDur) && rawProbDur >= 0
          ? rawProbDur
          : 1,
        managerId: (data.get('managerId') as string) || null,
        isProbation: false,
        failedMonths: 0,
        penalty: 0,
        customFields: extractedCustom,
      }
    });
    await logAction('CREATE_EMPLOYEE', {
      employeeId: emp.id,
      name: emp.name,
      role: emp.role,
      hiredByName: user.name || user.email || 'Team',
      hiredByRole: user.role || 'Manager',
      ...(isKraftshala && {
        excludeFromHrHiring: true,
        isPartnerStudent: true,
        partnerOrg: KRAFTSHALA_CONSTANTS.PARTNER_ORG,
        cohortName: extractedCustom.cohortName,
      }),
    });
    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/leaderboard');
    return { success: true };
  } catch (e: any) {
    console.error(e);
    if (e.code === 'P2002' || (e.message && e.message.includes('Unique constraint failed') && e.message.includes('email'))) {
      return { success: false, error: 'An employee with this email already exists in the system.' };
    }
    return { success: false, error: 'Database error occurred. Please check the input values.' };
  }
}

export async function offboardEmployee(employeeId: string, formData?: FormData) {
  const user = await requireManagerOrHR();
  
  if (user.role === 'HR') {
    const existing = await prisma.offboardRequest.findFirst({
      where: { employeeId, status: 'Pending' }
    });
    if (!existing) {
      await prisma.offboardRequest.create({
        data: { employeeId, requestedBy: user.employeeId, status: 'Pending' }
      });
      await logAction('OFFBOARD_REQUEST_CREATED', { employeeId });
      revalidatePath('/team');
      revalidatePath('/approvals');
    }
    return;
  }

  try {
    const targetEmployee = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!targetEmployee) throw new Error('Employee not found');

    if (targetEmployee.role === 'Manager' && user.email !== 'metachasm@gmail.com') {
      throw new Error('Only the Head Manager can remove other managers.');
    }

    // Preserve original executive attribution (and Kraftshala cohort provenance) on leads when offboarding
    const isTargetKraftshala = isKraftshalaEmployee(targetEmployee as any);
    const targetKsMeta = isTargetKraftshala ? getKraftshalaMeta(targetEmployee as any) : null;
    const empLeads = await prisma.lead.findMany({
      where: { employeeId },
      select: { leadId: true, customFields: true },
    });
    for (const l of empLeads) {
      const cf = (l.customFields as Record<string, any>) || {};
      const nextCf: Record<string, any> = { ...cf };
      let changed = false;
      if (!nextCf.createdByName) {
        nextCf.createdByName = targetEmployee.name.trim();
        changed = true;
      }
      if (isTargetKraftshala && targetKsMeta) {
        if (!nextCf.createdByPartner) {
          nextCf.createdByPartner = targetKsMeta.partnerOrg;
          changed = true;
        }
        if (!nextCf.createdByCohort) {
          nextCf.createdByCohort = targetKsMeta.cohortName;
          changed = true;
        }
      }
      if (changed) {
        await prisma.lead.update({
          where: { leadId: l.leadId },
          data: { customFields: nextCf },
        });
      }
    }

    await prisma.employee.delete({
      where: { id: employeeId }
    });
    await logAction('OFFBOARD_EMPLOYEE', { employeeId });
    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/leaderboard');
  } catch (e) {
    console.error(e);
  }
}

export async function approveOffboardRequest(requestId: string, employeeId: string) {
  const user = await requireManager();
  try {
    const targetEmployee = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!targetEmployee) throw new Error('Employee not found');

    if (targetEmployee.role === 'Manager' && user.email !== 'metachasm@gmail.com') {
      throw new Error('Only the Head Manager can approve the removal of other managers.');
    }

    await prisma.offboardRequest.update({
      where: { id: requestId },
      data: { status: 'Approved' }
    });

    // Preserve original executive attribution (and Kraftshala cohort provenance) on leads when approving offboard request
    const isTargetKraftshala = isKraftshalaEmployee(targetEmployee as any);
    const targetKsMeta = isTargetKraftshala ? getKraftshalaMeta(targetEmployee as any) : null;
    const empLeads = await prisma.lead.findMany({
      where: { employeeId },
      select: { leadId: true, customFields: true },
    });
    for (const l of empLeads) {
      const cf = (l.customFields as Record<string, any>) || {};
      const nextCf: Record<string, any> = { ...cf };
      let changed = false;
      if (!nextCf.createdByName) {
        nextCf.createdByName = targetEmployee.name.trim();
        changed = true;
      }
      if (isTargetKraftshala && targetKsMeta) {
        if (!nextCf.createdByPartner) {
          nextCf.createdByPartner = targetKsMeta.partnerOrg;
          changed = true;
        }
        if (!nextCf.createdByCohort) {
          nextCf.createdByCohort = targetKsMeta.cohortName;
          changed = true;
        }
      }
      if (changed) {
        await prisma.lead.update({
          where: { leadId: l.leadId },
          data: { customFields: nextCf },
        });
      }
    }

    await prisma.employee.delete({
      where: { id: employeeId }
    });
    await logAction('OFFBOARD_EMPLOYEE', { employeeId, requestId });
    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/approvals');
    revalidatePath('/leaderboard');
  } catch(e) {
    console.error(e);
  }
}

export async function rejectOffboardRequest(requestId: string) {
  await requireManager();
  try {
    await prisma.offboardRequest.update({
      where: { id: requestId },
      data: { status: 'Rejected' }
    });
    await logAction('REJECT_OFFBOARD_REQUEST', { requestId });
    revalidatePath('/team');
    revalidatePath('/approvals');
  } catch(e) {
    console.error(e);
  }
}

export async function forceLogoutEmployee(employeeId: string, formData?: FormData) {
  await requireManagerOrHR();
  try {
    await prisma.employee.update({
      where: { id: employeeId },
      data: { sessionVersion: { increment: 1 } }
    });
    await logAction('FORCE_LOGOUT', { targetEmployeeId: employeeId });
    revalidatePath('/team');
  } catch (e) {
    console.error(e);
  }
}

export async function uploadAvatar(fd: FormData) {
  // [SECURITY] Verify the caller can only upload an avatar for themselves
  // unless they are a Manager or HR.
  const user = await getSessionUser();
  const employeeId = fd.get('employeeId') as string;
  if (user.employeeId !== employeeId && user.role !== 'Manager' && user.role !== 'HR') {
    throw new Error('Forbidden: You can only update your own avatar.');
  }

  try {
    const file = fd.get('file') as File;
    
    if (!file) {
      throw new Error("No file uploaded");
    }
    
    // Upload to Vercel Blob
    const blob = await put(`avatars/${employeeId}-${file.name}`, file, {
      access: 'public',
    });
    
    // Save URL to DB
    await prisma.employee.update({
      where: { id: employeeId },
      data: { avatarUrl: blob.url }
    });
    
    await logAction('AVATAR_UPLOAD', { message: 'Profile picture updated to blob' });
    revalidatePath('/', 'layout');
    return { success: true, url: blob.url };
  } catch (e: any) {
    console.error("Blob upload error:", e);
    return { success: false, error: e.message };
  }
}

export async function updateProfile(employeeId: string, data: Record<string, any>) {
  // [SECURITY] Verify the caller is either updating their own profile or is a Manager/HR.
  const user = await getSessionUser();
  if (user.employeeId !== employeeId && user.role !== 'Manager' && user.role !== 'HR') {
    throw new Error('Forbidden: You can only update your own profile.');
  }

  try {
    const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
    const hasCustomUpdate = data.customFields !== undefined || data.phone !== undefined;
    const mergedCustomFields = hasCustomUpdate
      ? {
          ...((existing?.customFields as Record<string, any>) || {}),
          ...(data.customFields || {}),
          ...(data.phone !== undefined && { phone: String(data.phone).trim() }),
        }
      : undefined;

    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        ...(data.panNumber !== undefined && { panNumber: data.panNumber }),
        ...(data.aadhaarNumber !== undefined && { aadhaarNumber: data.aadhaarNumber }),
        ...(mergedCustomFields !== undefined && { customFields: mergedCustomFields })
      }
    });
    
    await logAction('UPDATE_PROFILE', { targetEmployeeId: employeeId });
    revalidatePath('/settings');
    revalidatePath('/team');
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function updateEmployee(fd: FormData) {
  // [SECURITY] Require Manager, COO, or HR to update employee details.
  await requireManagerOrHR();
  try {
    const employeeId = fd.get('employeeId') as string;
    const requestedRole = fd.get('role') as string | null;
    const baseSalary = parseInt(fd.get('baseSalary') as string);
    const probationSalary = parseInt(fd.get('probationSalary') as string);
    const probationDurationRaw = fd.get('probationDuration');
    const probationDuration = probationDurationRaw ? parseInt(probationDurationRaw as string) : NaN;
    const commissionRate = parseInt(fd.get('commissionRate') as string);
    const target = parseInt(fd.get('target') as string);
    const managerId = fd.get('managerId') as string || null;
    const phone = fd.get('phone');

    const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
    const existingCf = (existing?.customFields as Record<string, any>) || {};
    const mergedCustomFields: Record<string, any> = {
      ...existingCf,
      ...extractCustomFields(fd),
    };
    if (phone !== null && phone !== undefined) {
      mergedCustomFields.phone = String(phone).trim();
    }

    const wasKraftshala = isKraftshalaEmployee(existing as any);
    const nextRole = requestedRole || existing?.role || '';
    const nowKraftshala = nextRole === KRAFTSHALA_ROLE;

    if (nowKraftshala) {
      const cohortName = fd.get('cohortName');
      const projectStartDate = fd.get('projectStartDate');
      const projectEndDate = fd.get('projectEndDate');
      const mentorContact = fd.get('mentorContact');
      mergedCustomFields.partnerOrg = KRAFTSHALA_CONSTANTS.PARTNER_ORG;
      mergedCustomFields.isPartnerStudent = true;
      mergedCustomFields.excludeFromHrHiring = true;
      if (cohortName !== null && cohortName !== undefined && String(cohortName).trim()) {
        mergedCustomFields.cohortName = String(cohortName).trim();
      }
      if (projectStartDate !== null && projectStartDate !== undefined && String(projectStartDate).trim()) {
        mergedCustomFields.projectStartDate = String(projectStartDate).trim();
      }
      if (projectEndDate !== null && projectEndDate !== undefined && String(projectEndDate).trim()) {
        mergedCustomFields.projectEndDate = String(projectEndDate).trim();
      }
      if (mentorContact !== null && mentorContact !== undefined) {
        mergedCustomFields.mentorContact = String(mentorContact).trim();
      }
    } else if (wasKraftshala) {
      // Transitioning from Kraftshala Student to an official role still stays excluded from HR hiring target
      mergedCustomFields.isPartnerStudent = false;
      mergedCustomFields.excludeFromHrHiring = true;
      mergedCustomFields.convertedFromPartner = KRAFTSHALA_CONSTANTS.PARTNER_ORG;
      if (!mergedCustomFields.convertedAt) {
        mergedCustomFields.convertedAt = toIstDateKey(new Date());
      }
    }

    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        ...(requestedRole ? { role: requestedRole } : {}),
        baseSalary: nowKraftshala ? 0 : isNaN(baseSalary) ? existing?.baseSalary ?? 0 : baseSalary,
        probationSalary: nowKraftshala ? 0 : isNaN(probationSalary) ? existing?.probationSalary ?? 15000 : probationSalary,
        ...(nowKraftshala
          ? { probationDuration: 0 }
          : !isNaN(probationDuration) && probationDuration >= 0
          ? { probationDuration }
          : {}),
        commissionRate: isNaN(commissionRate)
          ? existing?.commissionRate ?? (nowKraftshala ? KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT : 0)
          : commissionRate,
        target: isNaN(target) ? existing?.target ?? 5 : target,
        managerId: managerId === '' ? null : managerId,
        customFields: mergedCustomFields,
      }
    });

    await logAction('UPDATE_EMPLOYEE', { targetEmployeeId: employeeId, role: nextRole, baseSalary, probationSalary, commissionRate, target, managerId });

    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/leaderboard');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function bulkAddKraftshalaCohort(params: {
  cohortName: string;
  projectStartDate?: string;
  projectEndDate?: string;
  managerId?: string | null;
  mentorContact?: string;
  commissionRate?: number;
  students: { name: string; email: string; phone?: string }[];
}) {
  const user = await requireManagerOrHR();

  try {
    const todayIST = toIstDateKey(new Date());
    const cohortName = (params.cohortName || '').trim() || 'Kraftshala Project Cohort';
    const projectStartDate = (params.projectStartDate || '').trim() || todayIST;
    const projectEndDate =
      (params.projectEndDate || '').trim() ||
      addDaysToIstDateKey(projectStartDate, KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS);
    const mentorContact = (params.mentorContact || '').trim();
    const incentivePercent =
      params.commissionRate && params.commissionRate > 0 && params.commissionRate <= 100
        ? params.commissionRate
        : KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT;

    const existingRows = await prisma.employee.findMany({ select: { email: true } });
    const existingEmails = new Set(existingRows.map((e) => e.email.trim().toLowerCase()));

    let createdCount = 0;
    const skippedEmails: string[] = [];
    const errors: string[] = [];

    for (const s of params.students) {
      const email = (s.email || '').trim().toLowerCase();
      const name = (s.name || '').trim();
      const phone = (s.phone || '').trim();
      if (!email || !name) continue;

      if (existingEmails.has(email)) {
        skippedEmails.push(email);
        continue;
      }

      try {
        const cf: Record<string, any> = {
          partnerOrg: KRAFTSHALA_CONSTANTS.PARTNER_ORG,
          isPartnerStudent: true,
          excludeFromHrHiring: true,
          cohortName,
          projectStartDate,
          projectEndDate,
          ...(phone ? { phone } : {}),
          ...(mentorContact ? { mentorContact } : {}),
        };

        const emp = await prisma.employee.create({
          data: {
            name,
            role: KRAFTSHALA_ROLE,
            email,
            startDate: projectStartDate,
            baseSalary: 0,
            probationSalary: 0,
            commissionRate: incentivePercent,
            target: KRAFTSHALA_CONSTANTS.DEFAULT_TARGET,
            probationDuration: 0,
            managerId: params.managerId || null,
            isProbation: false,
            failedMonths: 0,
            penalty: 0,
            customFields: cf,
          },
        });

        await logAction('CREATE_EMPLOYEE', {
          employeeId: emp.id,
          name: emp.name,
          role: KRAFTSHALA_ROLE,
          hiredByName: user.name || user.email || 'Team',
          hiredByRole: user.role || 'Manager',
          excludeFromHrHiring: true,
          isPartnerStudent: true,
          partnerOrg: KRAFTSHALA_CONSTANTS.PARTNER_ORG,
          cohortName,
        });

        existingEmails.add(email);
        createdCount += 1;
      } catch (err: any) {
        errors.push(`${email}: ${err?.message || 'Failed to add'}`);
      }
    }

    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/leaderboard');
    return { success: true, createdCount, skippedEmails, errors };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Bulk cohort onboarding failed' };
  }
}

export async function convertKraftshalaStudentToHire(params: {
  employeeId: string;
  targetRole: 'Part-Time Sales Executive' | 'Sales Executive' | 'Closer';
  managerId?: string | null;
}) {
  const user = await requireManagerOrHR();

  try {
    const existing = await prisma.employee.findUnique({ where: { id: params.employeeId } });
    if (!existing) {
      return { success: false, error: 'Student record not found.' };
    }

    const todayIST = toIstDateKey(new Date());
    const meta = getKraftshalaMeta(existing as any);
    const existingCf = (existing.customFields as Record<string, any>) || {};

    const presets: Record<
      'Part-Time Sales Executive' | 'Sales Executive' | 'Closer',
      { baseSalary: number; probationSalary: number; commissionRate: number; target: number; probationDuration: number }
    > = {
      'Part-Time Sales Executive': {
        baseSalary: 18000,
        probationSalary: 6000,
        commissionRate: 3600,
        target: 5,
        probationDuration: 1,
      },
      'Sales Executive': {
        baseSalary: 45000,
        probationSalary: 15000,
        commissionRate: 5000,
        target: 5,
        probationDuration: 1,
      },
      Closer: {
        baseSalary: 60000,
        probationSalary: 30000,
        commissionRate: 10,
        target: 10,
        probationDuration: 2,
      },
    };

    const preset = presets[params.targetRole];

    // Explicitly remains excluded from HR monthly hiring target per policy
    const nextCf: Record<string, any> = {
      ...existingCf,
      isPartnerStudent: false,
      excludeFromHrHiring: true,
      convertedFromPartner: KRAFTSHALA_CONSTANTS.PARTNER_ORG,
      convertedFromCohort: meta.cohortName,
      convertedAt: todayIST,
      convertedByName: user.name || user.email || 'Team',
    };

    await prisma.employee.update({
      where: { id: existing.id },
      data: {
        role: params.targetRole,
        startDate: todayIST,
        baseSalary: preset.baseSalary,
        probationSalary: preset.probationSalary,
        commissionRate: preset.commissionRate,
        target: preset.target,
        probationDuration: preset.probationDuration,
        ...(params.managerId !== undefined ? { managerId: params.managerId || null } : {}),
        customFields: nextCf,
      },
    });

    await logAction('CONVERT_KRAFTSHALA_STUDENT', {
      employeeId: existing.id,
      name: existing.name,
      fromRole: existing.role,
      toRole: params.targetRole,
      cohortName: meta.cohortName,
      excludeFromHrHiring: true,
    });

    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/leaderboard');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to convert student' };
  }
}

export async function offboardKraftshalaCohort(cohortName: string) {
  const user = await requireManagerOrHR();

  try {
    const cleanCohort = cohortName.trim();
    const allStudents = await prisma.employee.findMany({
      where: { role: KRAFTSHALA_ROLE },
    });
    const cohortStudents = allStudents.filter(
      (s) => getKraftshalaMeta(s as any).cohortName === cleanCohort
    );

    if (cohortStudents.length === 0) {
      return { success: false, error: 'No active Kraftshala students found in this cohort.' };
    }

    if (user.role === 'HR') {
      let requestedCount = 0;
      for (const student of cohortStudents) {
        const existing = await prisma.offboardRequest.findFirst({
          where: { employeeId: student.id, status: 'Pending' },
        });
        if (!existing) {
          await prisma.offboardRequest.create({
            data: { employeeId: student.id, requestedBy: user.employeeId, status: 'Pending' },
          });
          requestedCount += 1;
        }
      }
      await logAction('OFFBOARD_KRAFTSHALA_COHORT_REQUESTED', {
        cohortName: cleanCohort,
        requestedCount,
      });
      revalidatePath('/team');
      revalidatePath('/approvals');
      return {
        success: true,
        mode: 'requested' as const,
        count: requestedCount,
      };
    }

    // Manager or COO: preserve full lead attribution then remove cohort accounts
    for (const student of cohortStudents) {
      const empLeads = await prisma.lead.findMany({
        where: { employeeId: student.id },
        select: { leadId: true, customFields: true },
      });
      for (const l of empLeads) {
        const cf = (l.customFields as Record<string, any>) || {};
        await prisma.lead.update({
          where: { leadId: l.leadId },
          data: {
            customFields: {
              ...cf,
              createdByName: cf.createdByName || student.name.trim(),
              createdByPartner: cf.createdByPartner || KRAFTSHALA_CONSTANTS.PARTNER_ORG,
              createdByCohort: cf.createdByCohort || cleanCohort,
            },
          },
        });
      }
      await prisma.employee.delete({ where: { id: student.id } });
    }

    await logAction('OFFBOARD_KRAFTSHALA_COHORT', {
      cohortName: cleanCohort,
      offboardedCount: cohortStudents.length,
    });

    revalidatePath('/');
    revalidatePath('/team');
    revalidatePath('/leaderboard');
    return {
      success: true,
      mode: 'offboarded' as const,
      count: cohortStudents.length,
    };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Failed to offboard cohort' };
  }
}
