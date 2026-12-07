import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { prisma } from '@/lib/prisma';
import { CLOSER_CONSTANTS } from '@/lib/closerEngine';

const IDLE_TIMEOUT_MS = CLOSER_CONSTANTS.IDLE_TIMEOUT_MS; // 1 hour auto-idle standby

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !(session.user as any)?.employeeId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const employeeId = (session.user as any).employeeId;
    const body = await req.json().catch(() => ({}));
    const { sessionId, idleMs = 0 } = body;

    if (!sessionId) {
      return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
    }

    const workSession = await prisma.closerWorkSession.findUnique({
      where: { id: sessionId },
    });

    if (!workSession || workSession.employeeId !== employeeId) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    if (workSession.status !== 'ACTIVE') {
      return NextResponse.json({ status: workSession.status });
    }

    const now = new Date();
    const startedAtMs = new Date(workSession.startedAt).getTime();
    const lastBeatMs = new Date(workSession.lastHeartbeatAt).getTime();
    const sessionAgeMs = Math.max(0, now.getTime() - startedAtMs);
    const elapsedSinceLastBeat = Math.max(0, now.getTime() - lastBeatMs);

    // A session can never be idle longer than the session itself has been running
    const effectiveClientIdleMs = Math.min(Number(idleMs) || 0, sessionAgeMs);

    // Auto-pause only if session has run >= 1 hour AND either client idle >= 1h or server missed heartbeat > 1h
    if (
      sessionAgeMs >= IDLE_TIMEOUT_MS &&
      (effectiveClientIdleMs >= IDLE_TIMEOUT_MS || elapsedSinceLastBeat > IDLE_TIMEOUT_MS)
    ) {
      const cappedEnd = new Date(Math.min(now.getTime(), lastBeatMs + IDLE_TIMEOUT_MS));
      const durationMinutes = Math.max(
        1,
        Math.round((cappedEnd.getTime() - startedAtMs) / 60000)
      );

      await prisma.closerWorkSession.update({
        where: { id: sessionId },
        data: {
          status: 'AUTO_PAUSED_IDLE',
          endedAt: cappedEnd,
          durationMinutes,
        },
      });

      // Clear live chatStatus badge when auto-paused
      const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (emp) {
        const cf = (emp.customFields as Record<string, any>) || {};
        await prisma.employee
          .update({
            where: { id: employeeId },
            data: { customFields: { ...cf, chatStatus: null } },
          })
          .catch(() => {});
      }

      return NextResponse.json({
        status: 'AUTO_PAUSED_IDLE',
        durationMinutes,
      });
    }

    const durationMinutes = Math.max(
      1,
      Math.round((now.getTime() - startedAtMs) / 60000)
    );

    const isTabActive = effectiveClientIdleMs < 2 * 60 * 1000;

    await prisma.closerWorkSession.update({
      where: { id: sessionId },
      data: {
        ...(isTabActive ? { lastHeartbeatAt: now } : {}),
        durationMinutes,
      },
    });

    return NextResponse.json({
      status: 'ACTIVE',
      durationMinutes,
    });
  } catch (error) {
    console.error('Closer Heartbeat error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
