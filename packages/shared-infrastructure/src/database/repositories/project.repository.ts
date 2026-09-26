import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { Project, Prisma } from '@prisma/client';

@Injectable()
export class ProjectRepository {
  constructor(private prisma: PrismaService) {}

  async findById(id: string) {
    return this.prisma.project.findUnique({
      where: { id },
      include: { members: true, siteLocation: true }
    });
  }

  async findProjectById(id: string) {
    return this.findById(id);
  }

  async listUserProjects(userId: string): Promise<Project[]> {
    return this.prisma.project.findMany({
      where: {
        members: { some: { userId } }
      }
    });
  }

  async listByUser(userId: string): Promise<readonly Project[]> {
    return this.listUserProjects(userId);
  }

  async createProject(ownerId: string, data: Prisma.ProjectCreateInput): Promise<Project> {
    return this.prisma.project.create({
      data: {
        ...data,
        members: {
          create: {
            userId: ownerId,
            role: 'OWNER'
          }
        }
      }
    });
  }

  async upsertSiteLocation(projectId: string, input: { locationIdentity: string; latitudeDeg: number; longitudeDeg: number; state: string; source?: string | null; provenance: Prisma.InputJsonValue; boundary?: Prisma.InputJsonValue | null }) {
    const { boundary, ...locationInput } = input;
    const boundaryValue = boundary === null ? Prisma.JsonNull : boundary;
    const boundaryField = boundary === undefined ? {} : { boundary: boundaryValue };
    return this.prisma.siteLocation.upsert({ where: { projectId }, create: { projectId, ...locationInput, ...boundaryField }, update: { ...locationInput, ...boundaryField } });
  }

  async findSiteLocation(projectId: string) {
    return this.prisma.siteLocation.findUnique({ where: { projectId } });
  }
}
