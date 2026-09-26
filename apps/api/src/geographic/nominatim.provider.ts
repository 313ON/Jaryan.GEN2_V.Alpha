import type { GeographicCoordinates } from '@jaryan/shared-application';
export interface GeocodingCandidate { readonly displayName: string; readonly coordinates: GeographicCoordinates; readonly sourceIdentifier: string; readonly precision: string; }
export class NominatimGeocodingProvider {
 async search(query: string): Promise<readonly GeocodingCandidate[]> {
  const normalized=query.trim(); if(!normalized)return []; const url=new URL('https://nominatim.openstreetmap.org/search'); url.searchParams.set('q',normalized); url.searchParams.set('format','jsonv2'); url.searchParams.set('limit','5');
  const controller=new AbortController(); const timeout=setTimeout(()=>controller.abort(),8000); try { const response=await fetch(url,{signal:controller.signal,headers:{accept:'application/json','user-agent':'Jaryan.Gen2 engineering workspace'}}); if(!response.ok)return []; const payload=await response.json() as readonly {display_name?:unknown;lat?:unknown;lon?:unknown;type?:unknown}[]; return payload.flatMap((item)=>{const latitude=toFiniteNumber(item.lat);const longitude=toFiniteNumber(item.lon);return typeof item.display_name==='string'&&latitude!==null&&longitude!==null?[{displayName:item.display_name,coordinates:{latitudeDeg:latitude,longitudeDeg:longitude},sourceIdentifier:'nominatim-osm',precision:typeof item.type==='string'?item.type:'place'}]:[];}); } catch { return []; } finally { clearTimeout(timeout); }
 }
}
function toFiniteNumber(value:unknown):number|null { const parsed=typeof value==='number'?value:typeof value==='string'?Number(value):Number.NaN; return Number.isFinite(parsed)?parsed:null; }
