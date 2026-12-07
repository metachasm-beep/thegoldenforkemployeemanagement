import { prisma } from '@/lib/prisma';
import { AuditLog, Employee } from '@/types';

export type CooCloserChatMessageRecord = {
  id: string;
  conversationId: string;
  channelType: 'DIRECT_COO_CLOSER' | 'CLOSER_DESK';
  channelLabel: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  createdAt: string;
};

const CLOSER_RELATED_AUDIT_ACTIONS = [
  'DISPATCH_CLOSER_LEADS',
  'UPDATE_CLOSER_ASSIGNMENT',
  'SUBMIT_CLOSER_EOD_REPORT',
  'REVIEW_CLOSER_EOD_REPORT',
  'RECYCLE_CLOSER_LEAD',
  'REMOVE_CLOSER_ASSIGNMENT',
  'VERIFY_DEMO_BY_COO',
  'CLOSER_START_SESSION',
  'CLOSER_COMPLETE_SESSION',
  'CLOSER_RESUME_SESSION',
  'CLOSER_VERIFY_SESSION',
  'CLOSER_BACKUP_PING',
];

/**
 * Server-side oversight loader strictly for Primary Manager (metachasm@gmail.com).
 * Loads:
 * 1. Read-only Direct Messages between COO and Closer(s)
 * 2. #closer-desk channel messages
 * 3. Audit trail of COO & Closer actions
 */
export async function loadCooCloserOversightStreams(employees: Employee[]): Promise<{
  cooCloserMessages: CooCloserChatMessageRecord[];
  cooCloserAuditLogs: Array<Omit<AuditLog, 'timestamp'> & { timestamp: string }>;
}> {
  const cooIds = employees
    .filter((e) => e.role === 'COO' || e.email.toLowerCase() === 'ankurotto@gmail.com')
    .map((e) => e.id);
  const closerIds = employees.filter((e) => e.role === 'Closer').map((e) => e.id);
  const trackedActorIds = Array.from(new Set([...cooIds, ...closerIds]));

  try {
    const [directConvos, closerDeskChannel, auditLogsRaw] = await Promise.all([
      cooIds.length > 0 && closerIds.length > 0
        ? prisma.conversation
            .findMany({
              where: {
                type: 'DIRECT',
                AND: [
                  { participants: { some: { employeeId: { in: cooIds } } } },
                  { participants: { some: { employeeId: { in: closerIds } } } },
                ],
              },
              include: {
                participants: { include: { employee: true } },
                messages: {
                  where: { isDeleted: false },
                  include: { sender: true },
                  orderBy: { createdAt: 'desc' },
                  take: 30,
                },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      prisma.conversation
        .findFirst({
          where: { type: 'GROUP', name: '#closer-desk' },
          include: {
            messages: {
              where: { isDeleted: false },
              include: { sender: true },
              orderBy: { createdAt: 'desc' },
              take: 40,
            },
          },
        })
        .catch(() => null),
      prisma.auditLog
        .findMany({
          where: {
            OR: [
              { action: { in: CLOSER_RELATED_AUDIT_ACTIONS } },
              ...(trackedActorIds.length > 0
                ? [{ employeeId: { in: trackedActorIds } }]
                : []),
            ],
          },
          orderBy: { timestamp: 'desc' },
          take: 120,
        })
        .catch(() => []),
    ]);

    const messages: CooCloserChatMessageRecord[] = [];

    for (const convo of directConvos) {
      const cooPart = convo.participants.find((p) => cooIds.includes(p.employeeId));
      const closerPart = convo.participants.find((p) => closerIds.includes(p.employeeId));
      const label = `DM: ${cooPart?.employee?.name || 'COO'} ↔ ${
        closerPart?.employee?.name || 'Closer'
      }`;
      for (const m of convo.messages) {
        messages.push({
          id: m.id,
          conversationId: convo.id,
          channelType: 'DIRECT_COO_CLOSER',
          channelLabel: label,
          senderId: m.senderId,
          senderName: m.sender?.name || 'Unknown',
          senderRole: m.sender?.role || 'Employee',
          content: m.content,
          createdAt: m.createdAt.toISOString(),
        });
      }
    }

    if (closerDeskChannel) {
      for (const m of closerDeskChannel.messages) {
        messages.push({
          id: m.id,
          conversationId: closerDeskChannel.id,
          channelType: 'CLOSER_DESK',
          channelLabel: '#closer-desk',
          senderId: m.senderId,
          senderName: m.sender?.name || 'Unknown',
          senderRole: m.sender?.role || 'Employee',
          content: m.content,
          createdAt: m.createdAt.toISOString(),
        });
      }
    }

    messages.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const cooCloserAuditLogs = auditLogsRaw.map((log) => ({
      id: log.id,
      employeeId: log.employeeId,
      action: log.action,
      details: log.details,
      timestamp: log.timestamp.toISOString(),
    }));

    return {
      cooCloserMessages: messages.slice(0, 60),
      cooCloserAuditLogs,
    };
  } catch (err) {
    console.error('loadCooCloserOversightStreams failed:', err);
    return {
      cooCloserMessages: [],
      cooCloserAuditLogs: [],
    };
  }
}
