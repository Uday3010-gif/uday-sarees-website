const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    name: String,
    imageUrl: String,
    price: Number,
    quantity: Number
  }],
  total: { type: Number, required: true },
  address: {
    fullName: String, phone: String, line1: String, city: String,
    state: String, pincode: String
  },
  paymentMethod: { type: String, enum: ["COD", "RAZORPAY"], required: true },
  paymentStatus: { type: String, enum: ["PENDING", "PAID", "FAILED"], default: "PENDING" },
  razorpayOrderId: String,
  razorpayPaymentId: String,
  status: {
    type: String,
    enum: ["PLACED", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"],
    default: "PLACED"
  }
}, { timestamps: true });

module.exports = mongoose.model("Order", orderSchema);
