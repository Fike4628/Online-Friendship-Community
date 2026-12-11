import { getMembershipPayment, latestMembershipPayment, startMembershipPayment } from '../services/paymentService.js';

export const paymentController = {
  async start(req, res) {
    res.status(201).json(await startMembershipPayment(req.user, req.valid.body, req.ip));
  },
  async latest(req, res) {
    res.json(await latestMembershipPayment(req.user));
  },
  async show(req, res) {
    res.json(await getMembershipPayment(req.user, req.valid.params.reference));
  },
};
