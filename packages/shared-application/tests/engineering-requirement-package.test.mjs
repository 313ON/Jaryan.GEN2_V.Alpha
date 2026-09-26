import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveEngineeringRequirementPackage, solveSuperAdobe } from '@jaryan/shared-application';

const inputs = { innerDiameterM: 5.2, wallThicknessM: 0.4, bagWidthM: 0.4, rowHeightM: 0.2, domeHeightM: 3.6, geometryType: 'circular', compactedDensityKgM3: 1800 };

test('requirement package exposes site context without fabricating site facts', () => {
  const execution = solveSuperAdobe({ projectId: 'project-site-context', inputs });
  assert.ok(execution);
  const packageResult = deriveEngineeringRequirementPackage({ projectId: 'project-site-context', objectId: 'object-site-context', objectType: 'SUPERADOBE_STRUCTURE', execution });
  assert.equal(packageResult.siteContext.location.latitudeDeg.status, 'UNKNOWN');
  assert.equal(packageResult.siteContext.terrain.elevationM.value, null);
  assert.equal(packageResult.siteContext.vegetation.clearanceRequirement.status, 'UNKNOWN');
  assert.equal(packageResult.materials.find((item) => item.item === 'Soil / fill')?.basis.sourceCalculationId, 'SA-GEOM-001');
});
