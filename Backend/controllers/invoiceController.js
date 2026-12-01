import {
  getAdminInvoicePdf,
  getCustomerInvoicePdf,
} from "../service/invoicePdfService.js";

const sendPdf = (res, result) =>
  res
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Content-Length": String(result.buffer.length),
      "Cache-Control": "private, no-store",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
    })
    .send(result.buffer);

export const downloadCustomerInvoicePdfController = async (
  req,
  res,
  next
) => {
  try {
    if (
      req.auth?.accountType !== "user" ||
      typeof req.auth?.userId !== "string"
    ) {
      return res.status(401).json({
        success: false,
        message: "Customer authentication required.",
      });
    }

    const result = await getCustomerInvoicePdf({
      orderId: req.params.orderId,
      userId: req.auth.userId,
    });
    return sendPdf(res, result);
  } catch (error) {
    return next(error);
  }
};

export const downloadAdminInvoicePdfController = async (
  req,
  res,
  next
) => {
  try {
    const result = await getAdminInvoicePdf(req.params.invoiceId);
    return sendPdf(res, result);
  } catch (error) {
    return next(error);
  }
};
