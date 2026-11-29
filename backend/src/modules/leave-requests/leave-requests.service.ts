import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto';

type LeaveRequestRow = Prisma.LeaveRequestGetPayload<{
  include: {
    personnel: { select: { name: true; unitId: true } };
    reviewedBy: { select: { name: true } };
  };
}>;

interface LeaveActor {
  id: string;
  organizationId?: string | null;
}

@Injectable()
export class LeaveRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(actor: LeaveActor) {
    const rows = await this.prisma.leaveRequest.findMany({
      where: { organizationId: actor.organizationId ?? null },
      include: {
        personnel: { select: { name: true, unitId: true } },
        reviewedBy: { select: { name: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });

    return rows.map(row => this.toResponse(row));
  }

  async review(id: string, dto: ReviewLeaveRequestDto, actor: LeaveActor) {
    const existing = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: { personnel: { select: { name: true, unitId: true } } },
    });

    if (!existing || existing.organizationId !== (actor.organizationId ?? null)) {
      throw new NotFoundException('İzin talebi bulunamadı');
    }
    if (existing.status !== 'PENDING') {
      throw new ConflictException('İzin talebi zaten sonuçlandırılmış');
    }

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: dto.status,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
      include: {
        personnel: { select: { name: true, unitId: true } },
        reviewedBy: { select: { name: true } },
      },
    });

    return this.toResponse(updated);
  }

  private toResponse(row: LeaveRequestRow) {
    return {
      id: row.id,
      personnelId: row.personnelId,
      personnelName: row.personnel?.name || row.personnelId,
      unit: row.unitId || row.personnel?.unitId || '',
      type: row.type,
      startDate: row.startDate,
      endDate: row.endDate,
      days: row.days,
      reason: row.reason || '',
      status: row.status,
      submittedAt: row.submittedAt,
      reviewedBy: row.reviewedBy?.name,
      reviewedAt: row.reviewedAt,
    };
  }
}
