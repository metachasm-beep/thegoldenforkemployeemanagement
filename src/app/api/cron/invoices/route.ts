import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import { derivePayrollContext, getLeadConversionOwnerId } from '@/lib/payroll';
import { calculateMonthlyCompensation, getLeadNetAnnualRevenue } from '@/lib/compensation';
import {
  calculateKraftshalaCompensation,
  isKraftshalaEmployee,
  KRAFTSHALA_CONSTANTS,
} from '@/lib/kraftshala';

export const maxDuration = 300; // 5 minutes (Vercel Pro)

export async function GET(request: Request) {
  try {
    // Basic authorization for the cron job
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const employees = await getEmployees();
    const leads = await getLeads();
    
    // Determine the target month (e.g., if run on Sept 1, generate invoices for August)
    const now = new Date();
    let year = now.getFullYear();
    let monthNum = now.getMonth(); // 0-indexed. If Jan (0), this gives 0, which we handle below.
    
    if (monthNum === 0) {
      monthNum = 12;
      year -= 1;
    }
    const monthString = `${year}-${monthNum.toString().padStart(2, '0')}`;
    const targetDate = new Date(year, monthNum - 1, 15); // middle of the target month

    const results = [];
    
    for (const emp of employees) {
      // Check if invoice already exists
      const existing = await prisma.invoice.findFirst({
        where: { employeeId: emp.id, month: monthString }
      });
      
      if (existing) {
        results.push({ employeeId: emp.id, status: 'skipped', reason: 'already_exists' });
        continue;
      }

      // Kraftshala project students earn ₹0 base + 10% of sales made; skip ₹0 invoices
      if (isKraftshalaEmployee(emp)) {
        const credited = leads.filter((l) => {
          if (getLeadConversionOwnerId(l) !== emp.id || l.status !== 'Converted') return false;
          const d = l.convertedAt ? new Date(l.convertedAt) : new Date(l.date);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === monthString;
        });
        const netRev = credited.reduce((sum, l) => sum + getLeadNetAnnualRevenue(l), 0);
        const ksComp = calculateKraftshalaCompensation({
          incentivePercent: emp.commissionRate || KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT,
          netRevenueClosed: netRev,
          conversions: credited.length,
        });
        if (ksComp.totalPayout <= 0) {
          results.push({ employeeId: emp.id, status: 'skipped', reason: 'kraftshala_zero_sales' });
          continue;
        }
        await prisma.invoice.create({
          data: {
            employeeId: emp.id,
            month: monthString,
            conversions: credited.length,
            baseSalary: 0,
            commission: ksComp.incentivePayout,
            grossAmount: ksComp.grossPayout,
            tdsDeduction: ksComp.tdsDeduction,
            amount: ksComp.totalPayout,
            status: 'Generated',
          },
        });
        await prisma.auditLog.create({
          data: {
            employeeId: emp.id,
            action: 'GENERATE_INVOICE_CRON',
            details: JSON.stringify({
              month: monthString,
              amount: ksComp.totalPayout,
              partnerOrg: 'Kraftshala',
            }),
          },
        });
        results.push({ employeeId: emp.id, status: 'success' });
        continue;
      }

      const { conversions, lastMonthSales, teamSales, isMonthOne } = derivePayrollContext(
        emp,
        leads,
        employees,
        targetDate
      );

      const compensation = calculateMonthlyCompensation(
        emp.baseSalary,
        (emp as any).probationSalary || 15000,
        emp.target,
        emp.commissionRate,
        conversions,
        isMonthOne,
        0, // previous cumulative sales would require historical lead tracking, simplified here
        lastMonthSales,
        teamSales
      );

      const totalCommission = compensation.performanceBonus + compensation.milestoneBonus + compensation.leadershipBonus;
      
      await prisma.invoice.create({
        data: {
          employeeId: emp.id,
          month: monthString,
          conversions,
          baseSalary: compensation.basePayout,
          commission: totalCommission,
          grossAmount: compensation.grossPayout,
          tdsDeduction: compensation.tdsDeduction,
          amount: compensation.totalPayout,
          status: 'Generated'
        }
      });
      
      await prisma.auditLog.create({
        data: {
          employeeId: emp.id,
          action: 'GENERATE_INVOICE_CRON',
          details: JSON.stringify({ month: monthString, amount: compensation.totalPayout })
        }
      });
      
      results.push({ employeeId: emp.id, status: 'success' });
    }

    return NextResponse.json({ success: true, month: monthString, results });
  } catch (error: any) {
    console.error('Cron Invoice Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
