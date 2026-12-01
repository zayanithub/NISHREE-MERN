import {
  addAdminSupportReply,
  addCustomerSupportReply,
  createCustomerSupportTicket,
  getAdminSupportTicket,
  getCustomerSupportTicket,
  listAdminSupportTickets,
  listCustomerSupportTickets,
  updateAdminSupportTicketStatus,
} from "../service/supportTicketService.js";

export const createCustomerSupportTicketController = async (req, res, next) => {
  try {
    const ticket = await createCustomerSupportTicket(req.auth?.userId, req.validatedBody);
    return res.status(201).json({ success: true, ticket });
  } catch (error) {
    return next(error);
  }
};

export const listCustomerSupportTicketsController = async (req, res, next) => {
  try {
    const result = await listCustomerSupportTickets(req.auth?.userId, req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const getCustomerSupportTicketController = async (req, res, next) => {
  try {
    const ticket = await getCustomerSupportTicket(req.auth?.userId, req.params.ticketId);
    return res.status(200).json({ success: true, ticket });
  } catch (error) {
    return next(error);
  }
};

export const addCustomerSupportReplyController = async (req, res, next) => {
  try {
    const ticket = await addCustomerSupportReply(
      req.auth?.userId,
      req.params.ticketId,
      req.validatedBody.message,
    );
    return res.status(201).json({ success: true, ticket });
  } catch (error) {
    return next(error);
  }
};

export const listAdminSupportTicketsController = async (req, res, next) => {
  try {
    const result = await listAdminSupportTickets(req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
};

export const getAdminSupportTicketController = async (req, res, next) => {
  try {
    const ticket = await getAdminSupportTicket(req.params.ticketId);
    return res.status(200).json({ success: true, ticket });
  } catch (error) {
    return next(error);
  }
};

export const addAdminSupportReplyController = async (req, res, next) => {
  try {
    const ticket = await addAdminSupportReply(
      req.admin?.adminId,
      req.params.ticketId,
      req.validatedBody.message,
    );
    return res.status(201).json({ success: true, ticket });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminSupportTicketStatusController = async (req, res, next) => {
  try {
    const ticket = await updateAdminSupportTicketStatus(
      req.params.ticketId,
      req.validatedBody.status,
    );
    return res.status(200).json({ success: true, ticket });
  } catch (error) {
    return next(error);
  }
};
