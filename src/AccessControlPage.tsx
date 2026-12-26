import { createAccessControlApi, portalsOpenedBy } from '@manacommunityapp/api-sdk';
import { AccessControlView } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const accessApi = createAccessControlApi(api);

export default function AccessControlPage() {
  return <AccessControlView client={accessApi} scope="society" portalsOpenedBy={portalsOpenedBy} />;
}
