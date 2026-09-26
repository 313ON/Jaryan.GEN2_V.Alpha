import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createSiteIntelligenceEvidenceSnapshot, createArchitecturalSiteAnalysisSnapshot, verifySiteIntelligenceEvidenceSnapshot, verifyArchitecturalSiteAnalysisSnapshot, type SiteIntelligenceEvidenceSnapshotInput, type ArchitecturalSiteAnalysisSnapshotInput, type SiteIntelligenceEvidenceSnapshot, type ArchitecturalSiteAnalysisSnapshot } from '@jaryan/shared-domain';
import { PrismaService } from '../prisma.service.js';

@Injectable()
export class SiteIntelligenceSnapshotRepository {
  constructor(private readonly prisma: PrismaService) {}

  async appendPair(projectId: string, evidenceInput: SiteIntelligenceEvidenceSnapshotInput, analysisInput: ArchitecturalSiteAnalysisSnapshotInput) {
    const evidence = createSiteIntelligenceEvidenceSnapshot(evidenceInput);
    const analysis = createArchitecturalSiteAnalysisSnapshot(analysisInput);
    const result = await this.prisma.$transaction(async (tx) => {
      const evidenceRow = await tx.siteIntelligenceEvidenceSnapshot.create({ data: { projectId, snapshotId: evidence.snapshotId, siteLocationId: evidence.siteLocationId, fingerprint: evidence.fingerprint, payload: evidence as unknown as Prisma.InputJsonValue } });
      const analysisRow = await tx.architecturalSiteAnalysisSnapshot.create({ data: { projectId, snapshotId: analysis.snapshotId, siteLocationId: analysis.siteLocationId, fingerprint: analysis.fingerprint, payload: analysis as unknown as Prisma.InputJsonValue } });
      return { evidenceStorageId: evidenceRow.storageId, analysisStorageId: analysisRow.storageId };
    });
    return { ...result, evidence, analysis };
  }

  async appendEvidence(projectId: string, input: SiteIntelligenceEvidenceSnapshotInput) {
    const evidence = createSiteIntelligenceEvidenceSnapshot(input);
    const row = await this.prisma.siteIntelligenceEvidenceSnapshot.create({ data: { projectId, snapshotId: evidence.snapshotId, siteLocationId: evidence.siteLocationId, fingerprint: evidence.fingerprint, payload: evidence as unknown as Prisma.InputJsonValue } });
    return { storageId: row.storageId, evidence };
  }

  async getEvidence(projectId: string, snapshotId: string): Promise<SiteIntelligenceEvidenceSnapshot | null> {
    const row = await this.prisma.siteIntelligenceEvidenceSnapshot.findUnique({ where: { snapshotId } });
    if (!row || row.projectId !== projectId) return null;
    const snapshot = row.payload as unknown as SiteIntelligenceEvidenceSnapshot;
    if (snapshot.fingerprint !== row.fingerprint || !verifySiteIntelligenceEvidenceSnapshot(snapshot)) throw new Error('Site intelligence evidence fingerprint mismatch.');
    return snapshot;
  }

  async getAnalysis(projectId: string, snapshotId: string): Promise<ArchitecturalSiteAnalysisSnapshot | null> {
    const row = await this.prisma.architecturalSiteAnalysisSnapshot.findUnique({ where: { snapshotId } });
    if (!row || row.projectId !== projectId) return null;
    const snapshot = row.payload as unknown as ArchitecturalSiteAnalysisSnapshot;
    if (snapshot.fingerprint !== row.fingerprint || !verifyArchitecturalSiteAnalysisSnapshot(snapshot)) throw new Error('Architectural site analysis fingerprint mismatch.');
    return snapshot;
  }
}
