import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveTerrainIntelligence } from '../src/site-intelligence.ts';
const provenance={provider:'fixture',sourceIdentifier:'fixture-dem',retrievedAt:'2026-09-26T00:00:00.000Z',coordinates:{latitudeDeg:35,longitudeDeg:51},temporalCoverage:null,spatialResolution:'coarse',authorityStatus:'NON_AUTHORITATIVE',limitations:['not survey grade']};
test('terrain analysis uses boundary samples deterministically',()=>{const result=deriveTerrainIntelligence([{latitudeDeg:35,longitudeDeg:51,elevationM:100},{latitudeDeg:35.001,longitudeDeg:51,elevationM:110},{latitudeDeg:35,longitudeDeg:51.001,elevationM:105},{latitudeDeg:35.001,longitudeDeg:51.001,elevationM:115}],provenance);assert.equal(result.minimumElevationM.value,100);assert.equal(result.maximumElevationM.value,115);assert.equal(result.meanElevationM.value,107.5);assert.equal(result.elevationRangeM.value,15);});
test('terrain analysis preserves unknown for no samples',()=>{const result=deriveTerrainIntelligence([],provenance);assert.equal(result.sampleCount,0);assert.equal(result.meanElevationM.status,'UNKNOWN');assert.equal(result.meanElevationM.value,null);});
