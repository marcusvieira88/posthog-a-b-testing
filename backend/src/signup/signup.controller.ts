import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import {
  createRegistrationSchema,
  getFlowQuerySchema,
} from './signup.schemas.js';
import type { CreateRegistrationDto, GetFlowQuery } from './signup.schemas.js';
import { SignupService } from './signup.service.js';

@Controller('signup')
export class SignupController {
  constructor(private readonly signup: SignupService) {}

  /** The steps and fields the app must render for this visitor's variant. */
  @Get('flow')
  getFlow(@Query({ schema: getFlowQuerySchema }) query: GetFlowQuery) {
    return this.signup.getFlow(query.distinctId);
  }

  @Post('registrations')
  @HttpCode(201)
  async register(
    @Body({ schema: createRegistrationSchema }) dto: CreateRegistrationDto,
  ) {
    const r = await this.signup.register(dto);
    return {
      id: r.id,
      confirmationCode: r.confirmationCode,
      variant: r.variant,
      createdAt: r.createdAt,
    };
  }

  @Get('registrations/:id')
  findOne(@Param('id', { schema: z.uuid() }) id: string) {
    const r = this.signup.findOne(id);
    if (!r) throw new NotFoundException();
    return r;
  }
}
