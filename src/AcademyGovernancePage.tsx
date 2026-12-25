import { createAcademyApi } from '@manacommunityapp/api-sdk';
import { AcademyGovernanceView } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const academyApi = createAcademyApi(api);

export default function AcademyGovernancePage() {
  return <AcademyGovernanceView api={academyApi} />;
}
