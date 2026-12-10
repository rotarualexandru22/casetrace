import {
  addCaseAlertsRequestSchema,
  caseListQuerySchema,
  caseNoteRequestSchema,
  auditQuerySchema,
  caseTransactionQuerySchema,
  changePriorityRequestSchema,
  qaReviewRequestSchema,
  submitCaseRequestSchema,
} from "@casetrace/shared";
import type { RequestHandler } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { getCaseAudit } from "../audit/audit-trail-service.js";
import { reviewCase } from "../reviews/review-service.js";
import { getCaseSubmissions } from "../reviews/submission-view-service.js";
import { submitToQa } from "../reviews/submission-service.js";
import { getCaseSars } from "../sars/sar-service.js";
import { getCaseLinks } from "../links/link-service.js";
import { addAlerts, addNote, changePriority, startCase } from "./case-lifecycle-service.js";
import { getCaseDetail, getCasePage, getCaseTransactions } from "./case-service.js";

// Validates request input and turns service results into responses.
export function createCaseController(ctx: AppContext) {
  const list: RequestHandler = async (req, res) => {
    const query = caseListQuerySchema.parse(req.query);
    res.json(await getCasePage(ctx, query, currentUser(res).id));
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await getCaseDetail(ctx, parseIdParam(req.params.caseId)));
  };

  const transactions: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const query = caseTransactionQuerySchema.parse(req.query);
    res.json(await getCaseTransactions(ctx, caseId, query));
  };

  const sars: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    await getCaseDetail(ctx, caseId);
    res.json(await getCaseSars(ctx, caseId));
  };

  const addCaseAlerts: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const request = addCaseAlertsRequestSchema.parse(req.body);
    res.json(await addAlerts(ctx, caseId, currentUser(res).id, request));
  };

  const start: RequestHandler = async (req, res) => {
    res.json(await startCase(ctx, parseIdParam(req.params.caseId), currentUser(res).id));
  };

  const priority: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const request = changePriorityRequestSchema.parse(req.body);
    res.json(await changePriority(ctx, caseId, currentUser(res).id, request));
  };

  const note: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const request = caseNoteRequestSchema.parse(req.body);
    res.status(201).json(await addNote(ctx, caseId, currentUser(res).id, request));
  };

  const submit: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const request = submitCaseRequestSchema.parse(req.body);
    res.json(await submitToQa(ctx, caseId, currentUser(res).id, request));
  };

  const submissions: RequestHandler = async (req, res) => {
    res.json(await getCaseSubmissions(ctx, parseIdParam(req.params.caseId), currentUser(res)));
  };

  const review: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const request = qaReviewRequestSchema.parse(req.body);
    res.json(await reviewCase(ctx, caseId, currentUser(res), request));
  };

  const audit: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    res.json(await getCaseAudit(ctx, caseId, auditQuerySchema.parse(req.query)));
  };

  const links: RequestHandler = async (req, res) => {
    res.json(await getCaseLinks(ctx, parseIdParam(req.params.caseId)));
  };

  return {
    list,
    detail,
    transactions,
    links,
    sars,
    addCaseAlerts,
    start,
    priority,
    note,
    submit,
    submissions,
    review,
    audit,
  };
}
