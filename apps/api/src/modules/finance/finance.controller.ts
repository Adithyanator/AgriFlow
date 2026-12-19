import { controller } from "../../lib/resources.js";
import type { RequestHandler } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { ok } from "../../utils/http.js";
import {
  invoiceFilters,
  listSchema,
  voidInput,
  paymentInput,
} from "./finance.validation.js";
import * as service from "./finance.service.js";
import {
  billDetail,
  invoiceSummary,
  listBills,
  voidInvoice,
} from "./invoice-reads.js";

const empty = z.strictObject({});
export const invoices: RequestHandler = async (req, res) => {
  if (req.params.id) {
    empty.parse(req.query);
    return ok(
      res,
      await billDetail(res.locals.account, id.parse(req.params.id)),
    );
  }
  const result = await listBills(
    res.locals.account,
    invoiceFilters.parse(req.query),
  );
  ok(res, result.data, result.meta);
};
export const summary: RequestHandler = async (req, res) => {
  ok(
    res,
    await invoiceSummary(res.locals.account, invoiceFilters.parse(req.query)),
  );
};
export const cancel: RequestHandler = async (req, res) => {
  empty.parse(req.query);
  ok(
    res,
    await voidInvoice(
      res.locals.account,
      id.parse(req.params.id),
      voidInput.parse(req.body).reason,
    ),
  );
};
export const payments = controller(service.listpayments, (v) =>
  listSchema.parse(v),
);
export const createPayment: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.recordPayment(
      res.locals.account,
      paymentInput.parse(req.body),
    ),
    undefined,
    201,
  );
};
export const khata = controller(service.listkhata, (v) => listSchema.parse(v));
export const deposits = controller(service.listdeposits, (v) =>
  listSchema.parse(v),
);
