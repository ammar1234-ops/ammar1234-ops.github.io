import {resolveApiBase} from './navauric-api.mjs';
export const INTELLIGENCE_API='https://navauric-intelligence-production.up.railway.app';
export function intelligenceBase(){try{const query=new URLSearchParams(location.search),value=query.get('intelligence_api')||window.NAVAURIC_INTELLIGENCE_API||INTELLIGENCE_API;return resolveApiBase({search:'',configured:value});}catch{return INTELLIGENCE_API;}}
