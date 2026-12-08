import { Lead } from '@/types';
import { prisma } from '../prisma';

export async function getLeads(): Promise<Lead[]> {
  try {
    const rows = await prisma.lead.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(row => ({
      leadId: row.leadId,
      employeeId: row.employeeId,
      closerId: row.closerId || null,
      date: row.date,
      status: row.status,
      name: row.name || '',
      email: row.email,
      phone: row.phone,
      linkedIn: row.linkedIn,
      objections: row.objections,
      nextAction: row.nextAction,
      notes: row.notes || '',
      followUp: row.followUp || '',
      createdAt: row.createdAt,
      convertedAt: row.convertedAt || undefined,
      customFields: row.customFields as Record<string, any> || undefined,
    }));
  } catch {
    return [];
  }
}
