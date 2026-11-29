import { Body, Controller, Get, Param, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { MinRole } from '../../guards/min-role';
import { LeaveRequestsService } from './leave-requests.service';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto';

interface RequestWithUser {
  user: {
    id: string;
    role: string;
    organizationId?: string | null;
  };
}

@ApiTags('leave-requests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly leaveRequestsService: LeaveRequestsService) {}

  @Get()
  @Roles(MinRole.VIEWER)
  @ApiOperation({ summary: 'List leave requests for the current organization' })
  findAll(@Request() req: RequestWithUser) {
    return this.leaveRequestsService.findAll(req.user);
  }

  @Put(':id')
  @Roles(MinRole.SUPERVISOR)
  @ApiOperation({ summary: 'Approve or reject a pending leave request' })
  review(
    @Param('id') id: string,
    @Body() dto: ReviewLeaveRequestDto,
    @Request() req: RequestWithUser,
  ) {
    return this.leaveRequestsService.review(id, dto, req.user);
  }
}
