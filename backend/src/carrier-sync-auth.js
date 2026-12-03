import { createRemoteJWKSet, jwtVerify } from 'jose';

const issuer = 'https://token.actions.githubusercontent.com';
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
const repository = 'parkgeunhun/hyetaekso';
export const collectionPath = '/api/carrier-sync';

export async function authorizedCollector(assertion, origin, keySet = keys) {
  if (typeof assertion !== 'string' || !assertion || assertion.length > 16000 || !origin) return false;
  try {
    const { payload } = await jwtVerify(assertion, keySet, {
      issuer, audience: new URL(collectionPath, origin).href, algorithms: ['RS256'],
      requiredClaims: ['exp', 'iat', 'nbf', 'repository', 'workflow_ref', 'ref', 'event_name'],
      maxTokenAge: '10 minutes', clockTolerance: 5
    });
    return payload.repository === repository && payload.ref === 'refs/heads/main' &&
      payload.workflow_ref === repository + '/.github/workflows/carrier-sync.yml@' + payload.ref &&
      ['schedule', 'workflow_dispatch', 'push'].includes(payload.event_name);
  } catch {
    return false;
  }
}
