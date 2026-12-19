import { Router } from 'express';
import { id } from '@agriflow/shared';
import { resource } from '../../lib/resources.js';
import { ok, HttpError } from '../../utils/http.js';
import { authorize } from '../../middleware/auth.js';
import { db } from '../../lib/db.js';
import { upload } from '../../lib/uploads.js';
import { privateFile } from '../jobs/media.js';
import { fuel } from './fuel.controller.js';
import { fuelInput } from './fuel.validation.js';
import { recordFuel } from './fuel.service.js';
import { fuelRecord, saveReceipt } from './receipts.js';
export const router = Router();
router.get('/fuel/options',authorize('fuel'),async(_req,res)=>ok(res,await db.equipment.findMany({where:{isAttachment:false,...(res.locals.account.role==='OPERATOR'?{resourceAllocation_equipment:{some:{status:'ACTIVE',operator:{userId:res.locals.account.id}}}}:{})},select:{id:true,name:true}})));
router.post('/fuel/:id/receipt',authorize('fuel',true),upload.single('receipt'),async(req,res)=>{
 if(!req.file) throw new HttpError(400,'VALIDATION_ERROR','A receipt image is required.');
 ok(res,await saveReceipt(id.parse(req.params.id),res.locals.account,req.file),{},201);
});
router.get('/fuel/:id/receipt',authorize('fuel'),async(req,res)=>{
 const fuel=await fuelRecord(id.parse(req.params.id),res.locals.account);
 if(!fuel.receiptKey) throw new HttpError(404,'NOT_FOUND','No receipt recorded.');
 const bytes=await privateFile(fuel.receiptKey);res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff').type(bytes[0]===0x89?'image/png':'image/jpeg').send(bytes);
});
router.use(resource('fuel',fuel,[async(req,res)=>ok(res,await recordFuel(fuelInput.parse(req.body),res.locals.account),{},201)]));
