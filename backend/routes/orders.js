const router = require("express").Router();
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { auth, adminOnly } = require("../middleware/auth");

router.post("/", auth, async (req, res) => {
  try {
    const { items, address, paymentMethod } = req.body;
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: "Cart is empty" });
    if (!address?.fullName || !address?.phone || !address?.line1 || !address?.city || !address?.pincode) {
      return res.status(400).json({ message: "Complete delivery address is required" });
    }
    if (!["COD", "RAZORPAY"].includes(paymentMethod)) return res.status(400).json({ message: "Invalid payment method" });

    const ids = items.map(i => i.productId);
    if (ids.some(id => !mongoose.isValidObjectId(id))) return res.status(400).json({ message: "Invalid product" });
    const products = await Product.find({ _id: { $in: ids }, active: true });
    const normalized = [];
    let total = 0;
    for (const item of items) {
      const p = products.find(x => x._id.toString() === item.productId);
      const quantity = Math.floor(Number(item.quantity));
      if (!p || !Number.isInteger(quantity) || quantity < 1 || p.stock < quantity) {
        return res.status(400).json({ message: "A product is unavailable or has insufficient stock" });
      }
      normalized.push({ product: p._id, name: p.name, imageUrl: p.imageUrl, price: p.price, quantity });
      total += p.price * quantity;
    }

    const order = await Order.create({
      user: req.user._id, items: normalized, total, address, paymentMethod,
      paymentStatus: "PENDING"
    });
    if (paymentMethod === "COD") {
      for (const item of normalized) {
        await Product.findByIdAndUpdate(item.product, { $inc: { stock: -item.quantity } });
      }
    }
    res.status(201).json(order);
  } catch {
    res.status(500).json({ message: "Could not place order" });
  }
});

router.get("/mine", auth, async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(orders);
});

router.get("/", auth, adminOnly, async (_req, res) => {
  const orders = await Order.find().populate("user", "name email").sort({ createdAt: -1 });
  res.json(orders);
});

router.patch("/:id/status", auth, adminOnly, async (req, res) => {
  const allowed = ["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: "Invalid order status" });
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: "Order not found" });
  if (order.status === "CANCELLED" || order.status === "DELIVERED") {
    return res.status(400).json({ message: "This order can no longer be changed" });
  }
  if (req.body.status === "CANCELLED" && order.paymentStatus === "PAID") {
    return res.status(400).json({ message: "Refund must be handled before cancelling a paid order" });
  }
  if (req.body.status === "CANCELLED") {
    for (const item of order.items) {
      await Product.findByIdAndUpdate(item.product, { $inc: { stock: item.quantity } });
    }
  }
  order.status = req.body.status;
  await order.save();
  res.json(order);
});

module.exports = router;
