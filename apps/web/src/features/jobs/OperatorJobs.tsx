import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { Row } from '@agriflow/shared';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { PageHeader, StatusBadge, StatCard } from '@/components/shared/display';
import { LoadingSkeleton, ErrorState, EmptyState } from '@/components/shared/states';
import type { FeaturePage } from './types';
const day=(value:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
export function OperatorJobs({page}:{page:FeaturePage}) {
 const result=useQuery({queryKey:['operator-dashboard'],queryFn:()=>api<Row[]>('jobs?limit=100&sort=createdAt&order=desc')});
 if(result.isPending) return <LoadingSkeleton/>;
 if(result.error) return <ErrorState error={result.error} retry={()=>void result.refetch()}/>;
 const all=result.data.data, today=day(new Date().toISOString()), completed=all.filter(j=>j.status==='COMPLETED' && j.values.Finished!=='—' && day(j.values.Finished)===today);
 const jobs=all.filter(j=>page.path==='/operator/history' ? j.status==='COMPLETED' : j.status!=='COMPLETED').sort((a,b)=>a.values.Start.localeCompare(b.values.Start));
 return <div className="stack"><PageHeader page={page}/><div className="grid grid-cols-2 gap-3"><StatCard label="Completed today" value={completed.length}/><StatCard label="Working hours today" value={completed.reduce((n,j)=>n+(Number(j.values['Working hours'])||0),0).toFixed(2)}/></div>
 {!jobs.length ? <EmptyState title={page.path==='/operator/history'?'No completed jobs':'No active assignments'}/> : <div className="grid lg:grid-cols-2 gap-4">{jobs.map(job=><article key={job.id} className="panel p-5 stack"><div className="flex gap-3 items-start justify-between"><div><h2>{job.title}</h2><p>{job.values.Field} · {job.values.Village}</p></div><StatusBadge status={job.status}/></div><p><strong>{job.values.Service}</strong></p><p>{job.values.Machine}{job.values.Attachment!=='—'?' + '+job.values.Attachment:''}</p><p>{new Date(job.values.Start).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><p>{job.values['Estimated acres']} acres · {job.values['Estimated hours']} estimated hours</p><Button asChild className="min-h-12 w-full"><Link to={'/operator/jobs/'+job.id}>{job.status==='COMPLETED'?'View FieldProof':'Open assigned job'}</Link></Button></article>)}</div>}
 {(result.data.meta.total ?? 0)>100 && <p className="muted">Showing the most recent 100 jobs.</p>}</div>;
}
