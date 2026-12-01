import { api } from './client';

export const paymentApi = {
  createPhonePeOrder: (orderId, idempotencyKey) => api.post('/payments/phonepe/order', { orderId }, { headers: { 'Idempotency-Key': idempotencyKey } }).then((response) => response.data),
  phonePePaymentStatus: (paymentId) => api.get(`/payments/phonepe/${paymentId}/status`).then((response) => response.data),
};
