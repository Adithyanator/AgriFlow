import { ResourcePage } from '@/components/shared/ResourcePage';
import type { FeaturePage } from './types';
import { useRecords } from './hooks';
import { options } from './components';
import { OperatorJobs } from './OperatorJobs';
export function Page({page}:{page:FeaturePage}) {
 if(page.path.startsWith('/operator') && !page.path.endsWith('/:id')) return <OperatorJobs page={page}/>;
 return <ResourcePage page={page} useRecords={useRecords} options={options}/>;
}
