const createError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const statusFilters = {
  active: { orderStatus: { $in: ["pending_payment", "confirmed", "processing", "shipped"] } },
  pending: { orderStatus: "pending_payment" },
  processing: { orderStatus: { $in: ["confirmed", "processing"] } },
  shipped: { orderStatus: "shipped" },
  delivered: { orderStatus: "delivered" },
  cancelled: { orderStatus: "cancelled" },
  returned: { orderStatus: { $in: ["return_requested", "returned"] } },
  payment_failed: { paymentStatus: "failed" },
  pending_payment: { orderStatus: "pending_payment" },
  confirmed: { orderStatus: "confirmed" },
  return_requested: { orderStatus: "return_requested" },
};

const sortOptions = {
  latest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  price_low: { totalAmount: 1, createdAt: -1, _id: -1 },
  price_high: { totalAmount: -1, createdAt: -1, _id: -1 },
};

const parseDateBound = (value, fieldName) => {
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || value.length > 50) {
    throw createError(`${fieldName} must be a valid date.`);
  }

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw createError(`${fieldName} must be a valid date.`);
  }
  return date;
};

export const buildCustomerOrderQuery = (userId, options = {}) => {
  const filter = { user: userId };

  if (options.status !== undefined && options.status !== "") {
    if (typeof options.status !== "string" || !statusFilters[options.status]) {
      throw createError("Invalid order status filter.");
    }
    Object.assign(filter, statusFilters[options.status]);
  }

  const search = options.search === undefined ? "" : options.search;
  if (typeof search !== "string" || search.length > 100) {
    throw createError("Order search must be 100 characters or fewer.");
  }

  if (search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [
      { orderNumber: pattern },
      { "items.productName": pattern },
      { "items.sku": pattern },
    ];
  }

  const from = parseDateBound(options.from, "Start date");
  const to = parseDateBound(options.to, "End date");
  if (from && to && from >= to) {
    throw createError("Start date must be earlier than the end date.");
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lt = to;
  }

  const sortKey = options.sort === undefined || options.sort === "" ? "latest" : options.sort;
  if (typeof sortKey !== "string" || !sortOptions[sortKey]) {
    throw createError("Invalid order sort option.");
  }

  return { filter, sort: sortOptions[sortKey] };
};
