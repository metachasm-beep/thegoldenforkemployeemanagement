'use server';
import { put } from '@vercel/blob';
import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';

export async function getSessionUser() {
  const session = await getServerSession(authOptions);
  return session?.user as any;
}

export async function requireManager() {
  const user = await getServerSession(authOptions);
  const u = user?.user as any;
  if (!u || u.role !== 'Manager') {
    throw new Error('Forbidden: Sole Proprietor / Manager access required.');
  }
  return u;
}

export async function requirePrimaryManager() {
  const user = await getSessionUser();
  if (
    !user ||
    user.role !== 'Manager' ||
    String(user.email || '').trim().toLowerCase() !== 'metachasm@gmail.com'
  ) {
    throw new Error('Forbidden: Primary Manager (metachasm@gmail.com) access required.');
  }
  return user;
}

export async function requireManagerOrCOO() {
  const user = await getSessionUser();
  if (!user || (user.role !== 'Manager' && user.role !== 'COO')) {
    throw new Error('Forbidden: Manager or COO access required.');
  }
  return user;
}

export async function requireManagerOrHR() {
  const user = await getSessionUser();
  if (!user || (user.role !== 'Manager' && user.role !== 'HR' && user.role !== 'COO')) {
    throw new Error('Forbidden: Manager, COO, or HR access required.');
  }
  return user;
}

export async function logAction(action: string, details: any) {
  try {
    const user = await getSessionUser();
    if (!user?.employeeId) return;

    await prisma.auditLog.create({
      data: {
        employeeId: user.employeeId,
        action,
        details: JSON.stringify(details),
      },
    });
  } catch (e) {
    console.error('Audit log failed:', e);
  }
}

export async function createNotification(
  recipientId: string,
  message: string,
  link: string | null = null
) {
  try {
    await prisma.notification.create({
      data: { recipientId, message, link },
    });
  } catch (e) {
    console.error('Notification failed:', e);
  }
}

export async function markNotificationRead(id: string) {
  try {
    await prisma.notification.update({
      where: { id },
      data: { read: true },
    });
    revalidatePath('/');
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function getMyNotifications() {
  try {
    const user = await getSessionUser();
    if (!user?.employeeId) return [];

    return await prisma.notification.findMany({
      where: { recipientId: user.employeeId, read: false },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  } catch {
    return [];
  }
}
