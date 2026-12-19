import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Account } from '@agriflow/shared';
import { db } from '../../lib/db.js';
import { saveUpload } from '../../lib/uploads.js';
import { env } from '../../config/env.js';
import { conflict, missing, audit } from '../farmers/operations.js';
export async function fuelRecord(id:string,actor:Account) {
 const fuel=await db.fuelLog.findFirst({where:{id,...(actor.role==='OPERATOR'?{OR:[{operator:{userId:actor.id}},{job:{allocation:{operator:{userId:actor.id}}}}]}:{})}});
 if(!fuel) missing('Fuel record not found.');return fuel;
}
export async function saveReceipt(id:string,actor:Account,file:Express.Multer.File) {
 await fuelRecord(id,actor);
 const key=await saveUpload(file,'image');
 try {return await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "FuelLog" WHERE id = ${id}::uuid FOR UPDATE`;
  const fuel=await tx.fuelLog.findUniqueOrThrow({where:{id},include:{job:true}});
  if(fuel.receiptKey) conflict('A receipt is already attached.');
  if(fuel.job && ['AWAITING_CONFIRMATION','COMPLETED'].includes(fuel.job.status)) conflict('Receipts are locked after work review.');
  await tx.fuelLog.update({where:{id},data:{receiptKey:key}});
  await audit(tx,actor.id,'FuelLog',id,'fuel.receipt_added');return {id};
 },{isolationLevel:'Serializable'});}catch(error){await unlink(join(env.UPLOAD_DIR,key)).catch(()=>undefined);throw error;}
}
