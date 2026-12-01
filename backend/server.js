require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");

const app = express();
app.use(cors({
    origin: "http://localhost:5173"
}));
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => res.json({ message: "Uday Sarees Collections API is running" }));

app.use("/api/auth", require("./routes/auth"));
app.use("/api/products", require("./routes/products"));
app.use("/api/orders", require("./routes/orders"));
app.use("/api/payments", require("./routes/payments"));

async function start() {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
    throw new Error("Set MONGODB_URI and JWT_SECRET in backend/.env");
  }
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("MongoDB connected");

  const email = (process.env.ADMIN_EMAIL || "").toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || "";
  if (email && password) {
    const existing = await User.findOne({ email });
    if (!existing) {
      const passwordHash = await bcrypt.hash(password, 12);
      await User.create({
        name: process.env.ADMIN_NAME || "Admin",
        email,
        passwordHash,
        role: "admin"
      });
      console.log("Initial admin account created:", email);
    }
  }

  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`Server running at http://localhost:${port}`));
}
start().catch(err => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
