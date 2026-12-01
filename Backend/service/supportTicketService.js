import { randomBytes } from "node:crypto";
import Order from "../models/Order.js";
import SupportTicket from "../models/SupportTicket.js";
import User from "../models/User.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const validateObjectId = (value, label) => {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    throw createError(`A valid ${label} is required.`, 400);
  }
  return value;
};

const parsePagination = (options = {}) => {
  const page = Number(options.page ?? 1);
  const limit = Number(options.limit ?? 10);
  if (!Number.isInteger(page) || page < 1) {
    throw createError("Page must be a positive integer.", 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw createError("Limit must be an integer between 1 and 50.", 400);
  }
  return { page, limit };
};

const createTicketNumber = (date = new Date()) => {
  const day = date.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `NIA-${day}-${suffix}`;
};

const customerView = (ticket, includeMessages = true) => {
  const value = ticket.toObject ? ticket.toObject() : ticket;
  const messages = (value.messages || []).map(({ message, senderType, createdAt }) => ({
    message,
    senderType,
    createdAt,
  }));
  const latestAdminMessage = [...messages].reverse().find((item) => item.senderType === "admin");
  return {
    _id: value._id,
    ticketNumber: value.ticketNumber,
    order: value.order,
    contactPhone: value.contactPhone || "",
    category: value.category,
    subject: value.subject,
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    latestResponse: latestAdminMessage || null,
    ...(includeMessages ? { messages } : {}),
  };
};

const adminView = (ticket) => {
  const value = ticket.toObject ? ticket.toObject() : ticket;
  return {
    ...value,
    messages: (value.messages || []).map(({ message, senderType, createdAt }) => ({
      message,
      senderType,
      createdAt,
    })),
  };
};

export const createCustomerSupportTicket = async (userId, data) => {
  const customerId = validateObjectId(String(userId || ""), "customer ID");
  const customer = await User.findById(customerId).select("name email phone status").lean();
  if (!customer || customer.status !== "active") {
    throw createError("An active customer account is required.", 403);
  }

  let orderId = null;
  if (data.orderId) {
    orderId = validateObjectId(data.orderId, "order ID");
    const ownedOrder = await Order.findOne({ _id: orderId, user: customerId })
      .select("_id")
      .lean();
    if (!ownedOrder) {
      throw createError("The selected order could not be found in your account.", 404);
    }
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const ticket = await SupportTicket.create({
        ticketNumber: createTicketNumber(),
        customer: customerId,
        order: orderId,
        contactPhone: data.contactPhone || customer.phone || "",
        category: data.category,
        subject: data.subject,
        messages: [{
          senderType: "customer",
          senderId: customerId,
          message: data.message,
        }],
      });
      return customerView(ticket);
    } catch (error) {
      if (error.code !== 11000 || attempt === 2) throw error;
    }
  }
  throw createError("A support ticket could not be created. Please try again.", 503);
};

export const listCustomerSupportTickets = async (userId, options = {}) => {
  const customerId = validateObjectId(String(userId || ""), "customer ID");
  const { page, limit } = parsePagination(options);
  const filter = { customer: customerId };
  const skip = (page - 1) * limit;
  const [tickets, total] = await Promise.all([
    SupportTicket.find(filter)
      .populate("order", "orderNumber")
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SupportTicket.countDocuments(filter),
  ]);
  return {
    tickets: tickets.map((ticket) => customerView(ticket, false)),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

export const getCustomerSupportTicket = async (userId, ticketId) => {
  const customerId = validateObjectId(String(userId || ""), "customer ID");
  const validatedTicketId = validateObjectId(ticketId, "ticket ID");
  const ticket = await SupportTicket.findOne({ _id: validatedTicketId, customer: customerId })
    .populate("order", "orderNumber")
    .lean();
  if (!ticket) throw createError("Support request not found.", 404);
  return customerView(ticket);
};

export const addCustomerSupportReply = async (userId, ticketId, message) => {
  const customerId = validateObjectId(String(userId || ""), "customer ID");
  const validatedTicketId = validateObjectId(ticketId, "ticket ID");
  const ticket = await SupportTicket.findOne({ _id: validatedTicketId, customer: customerId });
  if (!ticket) throw createError("Support request not found.", 404);
  if (ticket.status === "closed") {
    throw createError("This request is closed. Please create a new support request.", 409);
  }
  ticket.messages.push({ senderType: "customer", senderId: customerId, message });
  if (["waiting_for_customer", "resolved"].includes(ticket.status)) ticket.status = "open";
  await ticket.save();
  await ticket.populate("order", "orderNumber");
  return customerView(ticket);
};

export const listAdminSupportTickets = async (options = {}) => {
  const { page, limit } = parsePagination(options);
  const filter = {};
  if (options.status !== undefined && options.status !== "") {
    const statuses = ["open", "in_progress", "waiting_for_customer", "resolved", "closed"];
    if (!statuses.includes(options.status)) throw createError("Invalid support ticket status.", 400);
    filter.status = options.status;
  }
  const skip = (page - 1) * limit;
  const [tickets, total] = await Promise.all([
    SupportTicket.find(filter)
      .populate("customer", "name email phone")
      .populate("order", "orderNumber")
      .sort({ updatedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SupportTicket.countDocuments(filter),
  ]);
  return {
    tickets: tickets.map(adminView),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

export const getAdminSupportTicket = async (ticketId) => {
  const validatedTicketId = validateObjectId(ticketId, "ticket ID");
  const ticket = await SupportTicket.findById(validatedTicketId)
    .populate("customer", "name email phone")
    .populate("order", "orderNumber")
    .lean();
  if (!ticket) throw createError("Support request not found.", 404);
  return adminView(ticket);
};
export const addAdminSupportReply = async (adminId, ticketId, message) => {
  const validatedAdminId = validateObjectId(String(adminId || ""), "admin ID");
  const validatedTicketId = validateObjectId(ticketId, "ticket ID");
  const ticket = await SupportTicket.findById(validatedTicketId);
  if (!ticket) throw createError("Support request not found.", 404);
  if (ticket.status === "closed") {
    throw createError("Reopen the request before adding a reply.", 409);
  }
  ticket.messages.push({ senderType: "admin", senderId: validatedAdminId, message });
  ticket.status = "waiting_for_customer";
  await ticket.save();
  await ticket.populate([
    { path: "customer", select: "name email phone" },
    { path: "order", select: "orderNumber" },
  ]);
  return adminView(ticket);
};
export const updateAdminSupportTicketStatus = async (ticketId, status) => {
  const validatedTicketId = validateObjectId(ticketId, "ticket ID");
  const ticket = await SupportTicket.findByIdAndUpdate(
    validatedTicketId,
    { $set: { status } },
    { returnDocument: "after", runValidators: true },
  )
    .populate("customer", "name email phone")
    .populate("order", "orderNumber");
  if (!ticket) throw createError("Support request not found.", 404);
  return adminView(ticket);
};

