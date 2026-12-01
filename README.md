# Uday Sarees Collections

Full-stack saree ecommerce starter:
- React + Vite frontend
- Express + MongoDB backend
- Separate customer/admin authentication
- Admin product management and order status management
- Customer cart, checkout, COD, and Razorpay checkout integration

## Requirements
- Node.js LTS
- MongoDB Atlas account (or local MongoDB)
- Razorpay account only if enabling online payments

## 1. Backend setup
Open a terminal:
```bash
cd backend
npm install
```
Copy `.env.example` to `.env` and fill in values:
- `MONGODB_URI`: MongoDB connection string
- `JWT_SECRET`: long random secret
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: initial admin account
- Razorpay keys are optional until online payment is enabled

Start backend:
```bash
npm run dev
```
API runs at `http://localhost:5000`.

The first admin account is created automatically when the server starts if the configured email does not already exist. Keep the admin password private and change it after first login.

## 2. Frontend setup
Open another terminal:
```bash
cd frontend
npm install
```
Copy `.env.example` to `.env`:
```env
VITE_API_URL=http://localhost:5000/api
VITE_RAZORPAY_KEY_ID=
```
Start:
```bash
npm run dev
```
Open the local URL printed by Vite (usually http://localhost:5173).

## 3. First use
1. Sign in as admin using the credentials in backend `.env`.
2. Add products in Admin Dashboard. Product image can be an image URL.
3. Register a customer account.
4. Browse products, add to cart, and place a COD order.
5. For online payment, configure Razorpay keys in backend and frontend `.env`, restart both servers.

## 4. Razorpay
Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in backend `.env`, and `VITE_RAZORPAY_KEY_ID` in frontend `.env`.
Use Razorpay test keys first. The backend creates the order and verifies the payment signature before marking an order paid. Do not expose the secret key in frontend code.

## 5. Before going live
This is a starter implementation, not a production audit. Before accepting real payments:
- Use HTTPS and secure production secrets.
- Configure MongoDB network access and backups.
- Configure a real image storage service rather than arbitrary image URLs.
- Add shipping rates, tax/GST invoices, return/refund policies, privacy policy and terms.
- Configure Razorpay webhooks and reconcile payment/order status.
- Add rate limiting, email/SMS notifications, logging, monitoring and security review.
- Deploy frontend/backend and set exact production CORS origins.
