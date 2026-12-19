import { z } from 'zod';
import { listSchema } from '@agriflow/shared';
import type { Prisma } from '@prisma/client';
import type { RequestHandler } from 'express';
import { db } from '../../lib/db.js';
import { row } from '../../lib/resources.js';
import { ok } from '../../utils/http.js';
const filter=listSchema.extend({source:z.enum(['CALL','MISSED_CALL','WHATSAPP_VOICE','']).default(''),from:z.iso.date().optional(),to:z.iso.date().optional(),callback:z.enum(['true','false']).optional()});
export const requestCollection:RequestHandler=async(req,res)=>{
 const q=filter.parse(req.query);
 const where:Prisma.EnquiryWhereInput={
  ...(q.status==='PENDING'||q.status==='PROCESSED'?{status:q.status}:{}),
  ...(q.source?{source:q.source}:{}),...(q.callback?{callbackRequired:q.callback==='true'}:{}),
  ...(q.q?{OR:[{contactName:{contains:q.q,mode:'insensitive'}},{phone:{contains:q.q}},{notes:{contains:q.q,mode:'insensitive'}}]}:{}),
  ...(q.from||q.to?{receivedAt:{...(q.from?{gte:new Date(q.from+'T00:00:00+05:30')}:{}),...(q.to?{lte:new Date(q.to+'T23:59:59.999+05:30')}:{})}}:{}),
 };
 const [records,total]=await db.$transaction([db.enquiry.findMany({where,include:{_count:{select:{enquiryAttachment_enquiry:true}}},skip:(q.page-1)*q.limit,take:q.limit,orderBy:[q.sort==='title'?{contactName:q.order}:q.sort==='status'?{status:q.order}:{createdAt:q.order},{id:'asc'}]}),db.enquiry.count({where})]);
 ok(res,records.map(e=>row(e,e.contactName,e.status,{Contact:e.contactName,Phone:e.phone,Source:e.source,Received:e.receivedAt.toISOString(),Notes:e.notes,Callback:e.callbackRequired?'Required':'No',Audio:e._count.enquiryAttachment_enquiry})),{page:q.page,limit:q.limit,total,statuses:['PENDING','PROCESSED']});
};
