const router = require("express").Router();
const Product = require("../models/Product");
const { auth, adminOnly } = require("../middleware/auth");

router.get("/", async (_req, res) => {
  try {
    const products = await Product.find({ active: true }).sort({ createdAt: -1 });
    res.json(products);
  } catch {
    res.status(500).json({ message: "Could not load products" });
  }
});

router.post("/", auth, adminOnly, async (req, res) => {
  try {
    const { name, description, category, price, stock, imageUrl } = req.body;
    if (!name || !Number.isFinite(Number(price)) || Number(price) < 0) {
      return res.status(400).json({ message: "Product name and valid price are required" });
    }
    const product = await Product.create({
      name, description, category, price: Number(price),
      stock: Math.max(0, Number(stock) || 0), imageUrl
    });
    res.status(201).json(product);
  } catch {
    res.status(500).json({ message: "Could not create product" });
  }
});

router.put("/:id", auth, adminOnly, async (req, res) => {
  try {
    const allowed = ["name", "description", "category", "price", "stock", "imageUrl", "active"];
    const update = {};
    for (const key of allowed) if (req.body[key] !== undefined) update[key] = req.body[key];
    const product = await Product.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json(product);
  } catch {
    res.status(400).json({ message: "Could not update product" });
  }
});

router.delete("/:id", auth, adminOnly, async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, { active: false }, { new: true });
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json({ message: "Product removed from shop" });
  } catch {
    res.status(400).json({ message: "Could not remove product" });
  }
});

module.exports = router;
