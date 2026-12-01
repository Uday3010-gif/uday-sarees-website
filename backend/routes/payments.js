const router = require("express").Router();
const crypto = require("crypto");
const Razorpay = require("razorpay");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { auth } = require("../middleware/auth");

function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay is not configured");
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
}

router.post("/create/:orderId", auth, async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.orderId, user: req.user._id });
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.paymentMethod !== "RAZORPAY" || order.paymentStatus === "PAID") {
      return res.status(400).json({ message: "This order cannot be paid online" });
    }
    const rpOrder = await razorpayClient().orders.create({
      amount: Math.round(order.total * 100),
      currency: "INR",
      receipt: order._id.toString()
    });
    order.razorpayOrderId = rpOrder.id;
    await order.save();
    res.json({ razorpayOrderId: rpOrder.id, amount: rpOrder.amount, currency: rpOrder.currency, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    res.status(503).json({ message: err.message || "Could not start payment" });
  }
});

router.post("/verify", auth, async (req, res) => {
  try {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order || order.razorpayOrderId !== razorpay_order_id) return res.status(400).json({ message: "Order/payment mismatch" });
    const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(String(razorpay_signature || ""));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      order.paymentStatus = "FAILED";
      await order.save();
      return res.status(400).json({ message: "Payment verification failed" });
    }
    if (order.paymentStatus !== "PAID") {
      for (const item of order.items) {
        const result = await Product.updateOne(
          { _id: item.product, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } }
        );
        if (result.modifiedCount !== 1) {
          return res.status(409).json({ message: "Stock changed; contact support before retrying" });
        }
      }
      order.paymentStatus = "PAID";
      order.razorpayPaymentId = razorpay_payment_id;
      await order.save();
    }
    res.json({ message: "Payment verified", order });
  } catch {
    res.status(500).json({ message: "Payment verification failed" });
  }
});

module.exports = router;
