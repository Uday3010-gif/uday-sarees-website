import React, { useEffect, useMemo, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const money = n => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const placeholder = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=900";

async function request(path, options = {}, token = "") {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong");
  return data;
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("usc_token") || "");
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("usc_user") || "null"));
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState(JSON.parse(localStorage.getItem("usc_cart") || "[]"));
  const [page, setPage] = useState("home");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [productForm, setProductForm] = useState({ name: "", description: "", category: "Silk Sarees", price: "", stock: "", imageUrl: "" });
  const [address, setAddress] = useState({ fullName: "", phone: "", line1: "", city: "", state: "", pincode: "" });

  const headers = { "Content-Type": "application/json" };
  const cartCount = cart.reduce((n, item) => n + item.quantity, 0);
  const total = cart.reduce((n, item) => n + item.price * item.quantity, 0);

  async function loadProducts() {
    try { setProducts(await request("/products")); }
    catch (e) { setMessage(e.message); }
  }
  async function loadOrders() {
    if (!token) return;
    try { setOrders(await request(user?.role === "admin" ? "/orders" : "/orders/mine", {}, token)); }
    catch (e) { setMessage(e.message); }
  }
  useEffect(() => { loadProducts(); }, []);
  useEffect(() => { localStorage.setItem("usc_cart", JSON.stringify(cart)); }, [cart]);
  useEffect(() => { if (token) loadOrders(); }, [token, page]);

  function updateForm(key, value) { setForm(old => ({ ...old, [key]: value })); }
  function updateAddress(key, value) { setAddress(old => ({ ...old, [key]: value })); }
  function updateProduct(key, value) { setProductForm(old => ({ ...old, [key]: value })); }

  async function submitAuth(e, mode) {
    e.preventDefault();
    try {
      const data = await request(`/auth/${mode}`, { method: "POST", body: JSON.stringify(form) });
      setToken(data.token); setUser(data.user);
      localStorage.setItem("usc_token", data.token);
      localStorage.setItem("usc_user", JSON.stringify(data.user));
      setPage(data.user.role === "admin" ? "admin" : "home");
      setMessage("Welcome to Uday Sarees Collections!");
      setForm({ name: "", email: "", password: "" });
    } catch (err) { setMessage(err.message); }
  }

  function logout() {
    setToken(""); setUser(null); localStorage.removeItem("usc_token"); localStorage.removeItem("usc_user");
    setPage("home"); setMessage("You have logged out.");
  }

  function addToCart(product) {
    setCart(old => {
      const found = old.find(x => x._id === product._id);
      if (found) return old.map(x => x._id === product._id ? { ...x, quantity: Math.min(x.quantity + 1, product.stock) } : x);
      return [...old, { ...product, quantity: 1 }];
    });
    setMessage("Added to cart");
  }

  function changeQty(id, quantity) {
    setCart(old => old.map(x => x._id === id ? { ...x, quantity: Math.max(1, Math.min(Number(quantity), x.stock)) } : x));
  }

  async function addProduct(e) {
    e.preventDefault();
    try {
      await request("/products", { method: "POST", body: JSON.stringify({ ...productForm, price: Number(productForm.price), stock: Number(productForm.stock) }) }, token);
      setProductForm({ name: "", description: "", category: "Silk Sarees", price: "", stock: "", imageUrl: "" });
      await loadProducts(); setMessage("Saree added successfully");
    } catch (err) { setMessage(err.message); }
  }

  async function deleteProduct(id) {
    if (!confirm("Remove this saree from the shop?")) return;
    try { await request(`/products/${id}`, { method: "DELETE" }, token); await loadProducts(); setMessage("Product removed"); }
    catch (err) { setMessage(err.message); }
  }

  async function placeOrder(e) {
    e.preventDefault();
    if (!token) { setPage("login"); setMessage("Please login before checkout"); return; }
    try {
      const order = await request("/orders", {
        method: "POST",
        body: JSON.stringify({
          items: cart.map(x => ({ productId: x._id, quantity: x.quantity })),
          address,
          paymentMethod: document.querySelector('input[name="payment"]:checked')?.value || "COD"
        })
      }, token);
      if (order.paymentMethod === "RAZORPAY") {
        await payOnline(order);
      } else {
        setCart([]); setPage("orders"); await loadOrders(); setMessage("COD order placed successfully!");
      }
    } catch (err) { setMessage(err.message); }
  }

  async function payOnline(order) {
    try {
      const data = await request(`/payments/create/${order._id}`, { method: "POST" }, token);
      const key = import.meta.env.VITE_RAZORPAY_KEY_ID || data.keyId;
      if (!window.Razorpay) throw new Error("Razorpay checkout did not load. Refresh and try again.");
      const checkout = new window.Razorpay({
        key, amount: data.amount, currency: data.currency,
        name: "Uday Sarees Collections", description: "Saree order",
        order_id: data.razorpayOrderId,
        handler: async response => {
          try {
            await request("/payments/verify", { method: "POST", body: JSON.stringify({ orderId: order._id, ...response }) }, token);
            setCart([]); setPage("orders"); await loadOrders(); setMessage("Payment successful and order confirmed!");
          } catch (err) { setMessage(err.message); }
        },
        prefill: { name: address.fullName, contact: address.phone },
        theme: { color: "#7d2446" }
      });
      checkout.on("payment.failed", () => setMessage("Payment failed. Please check your order and try again."));
      checkout.open();
    } catch (err) { setMessage(err.message); }
  }

  async function updateOrder(id, status) {
    try { await request(`/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }, token); await loadOrders(); setMessage("Order status updated"); }
    catch (err) { setMessage(err.message); }
  }

  const filtered = useMemo(() => products.filter(p =>
    `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(search.toLowerCase())
  ), [products, search]);

  return <div className="app">
    <script src="https://checkout.razorpay.com/v1/checkout.js" async></script>
    <header className="topbar">
      <button className="brand" onClick={() => setPage("home")}>🌸 Uday <span>Sarees Collections</span></button>
      <nav>
        <button onClick={() => setPage("home")}>Home</button>
        <button onClick={() => setPage("shop")}>Shop</button>
        {user && <button onClick={() => setPage("orders")}>My Orders</button>}
        {user?.role === "admin" && <button onClick={() => setPage("admin")}>Admin</button>}
        <button onClick={() => setPage("cart")}>Cart ({cartCount})</button>
        {user ? <button className="nav-strong" onClick={logout}>Logout</button> : <button className="nav-strong" onClick={() => setPage("login")}>Login</button>}
      </nav>
    </header>

    {message && <div className="notice" role="status">{message}<button onClick={() => setMessage("")}>×</button></div>}

    {page === "home" && <main>
      <section className="hero">
        <div><p className="eyebrow">TRADITION • BEAUTY • ELEGANCE</p>
          <h1>Every saree tells<br/><em>a beautiful story.</em></h1>
          <p>Discover timeless sarees for every celebration and every special moment.</p>
          <button className="primary" onClick={() => setPage("shop")}>Explore Collection →</button>
        </div>
        <img src="https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=1100" alt="Beautiful Indian saree"/>
      </section>
      <section className="section"><div className="section-head"><div><p className="eyebrow">HANDPICKED FOR YOU</p><h2>Featured Sarees</h2></div><button className="text-btn" onClick={() => setPage("shop")}>View all →</button></div>
        <ProductGrid products={products.slice(0, 4)} addToCart={addToCart}/>
      </section>
      <section className="promise"><div>✦ Quality Collections</div><div>✦ Secure Shopping</div><div>✦ COD Available</div><div>✦ Personal Service</div></section>
    </main>}

    {page === "shop" && <main className="section"><div className="section-head"><div><p className="eyebrow">OUR COLLECTION</p><h2>Shop Sarees</h2></div><input className="search" placeholder="Search sarees..." value={search} onChange={e => setSearch(e.target.value)}/></div>
      <ProductGrid products={filtered} addToCart={addToCart}/></main>}

    {page === "login" && <main className="auth-wrap"><form className="panel auth" onSubmit={e => submitAuth(e, "login")}><p className="eyebrow">WELCOME BACK</p><h2>Login</h2><label>Email<input type="email" required value={form.email} onChange={e => updateForm("email", e.target.value)}/></label><label>Password<input type="password" required value={form.password} onChange={e => updateForm("password", e.target.value)}/></label><button className="primary">Login</button><p>New customer? <button type="button" className="text-btn" onClick={() => setPage("register")}>Create account</button></p><small>Admin login uses the credentials configured in backend/.env.</small></form></main>}

    {page === "register" && <main className="auth-wrap"><form className="panel auth" onSubmit={e => submitAuth(e, "register")}><p className="eyebrow">JOIN OUR STORE</p><h2>Create account</h2><label>Full name<input required value={form.name} onChange={e => updateForm("name", e.target.value)}/></label><label>Email<input type="email" required value={form.email} onChange={e => updateForm("email", e.target.value)}/></label><label>Password (minimum 8 characters)<input type="password" minLength="8" required value={form.password} onChange={e => updateForm("password", e.target.value)}/></label><button className="primary">Register</button><p>Already registered? <button type="button" className="text-btn" onClick={() => setPage("login")}>Login</button></p></form></main>}

    {page === "cart" && <main className="section"><h2>Your Shopping Cart</h2>{!cart.length ? <p>Your cart is empty. <button className="text-btn" onClick={() => setPage("shop")}>Shop now</button></p> : <><div className="cart-list">{cart.map(item => <div className="cart-row" key={item._id}><img src={item.imageUrl || placeholder}/><div className="cart-info"><b>{item.name}</b><span>{money(item.price)}</span><label>Quantity <input type="number" min="1" max={item.stock} value={item.quantity} onChange={e => changeQty(item._id, e.target.value)}/></label></div><button className="remove" onClick={() => setCart(old => old.filter(x => x._id !== item._id))}>Remove</button></div>)}</div><div className="total">Total: {money(total)}</div><button className="primary" onClick={() => setPage(token ? "checkout" : "login")}>Proceed to Checkout</button></>}</main>}

    {page === "checkout" && <main className="auth-wrap"><form className="panel checkout" onSubmit={placeOrder}><p className="eyebrow">ALMOST YOURS</p><h2>Delivery & Payment</h2><div className="form-grid">{[["fullName","Full name"],["phone","Phone number"],["line1","Address"],["city","City"],["state","State"],["pincode","PIN code"]].map(([key,label]) => <label key={key}>{label}<input required value={address[key]} onChange={e => updateAddress(key,e.target.value)}/></label>)}</div><h3>Payment method</h3><label className="radio"><input type="radio" name="payment" value="COD" defaultChecked/> Cash on Delivery</label><label className="radio"><input type="radio" name="payment" value="RAZORPAY"/> Online Payment (Razorpay)</label><div className="total">Payable: {money(total)}</div><button className="primary">Place Order</button></form></main>}

    {page === "orders" && <main className="section"><h2>{user?.role === "admin" ? "All Customer Orders" : "My Orders"}</h2>{!orders.length ? <p>No orders found.</p> : <div className="orders">{orders.map(o => <article className="panel order" key={o._id}><div className="order-head"><b>Order #{o._id.slice(-7).toUpperCase()}</b><span className="status">{o.status}</span></div>{o.user && <p>Customer: {o.user.name} ({o.user.email})</p>}<p>{o.items.map(i => `${i.name} × ${i.quantity}`).join(", ")}</p><p>Amount: <b>{money(o.total)}</b> · {o.paymentMethod} · Payment: {o.paymentStatus}</p><p>Delivery: {o.address?.fullName}, {o.address?.phone}, {o.address?.line1}, {o.address?.city} - {o.address?.pincode}</p>{user?.role === "admin" && <div className="order-actions">{["CONFIRMED","SHIPPED","DELIVERED","CANCELLED"].map(s => <button key={s} onClick={() => updateOrder(o._id,s)} disabled={o.status === "DELIVERED" || o.status === "CANCELLED"}>{s}</button>)}</div>}</article>)}</div>}</main>}

    {page === "admin" && user?.role === "admin" && <main className="section"><div className="section-head"><div><p className="eyebrow">STORE MANAGEMENT</p><h2>Admin Dashboard</h2></div><button className="primary" onClick={() => setPage("orders")}>View Orders</button></div><div className="stats"><div className="panel"><small>Active Products</small><h2>{products.length}</h2></div><div className="panel"><small>Total Orders</small><h2>{orders.length}</h2></div></div><form className="panel product-form" onSubmit={addProduct}><h3>Add New Saree</h3><div className="form-grid"><label>Saree name<input required value={productForm.name} onChange={e => updateProduct("name",e.target.value)}/></label><label>Category<input value={productForm.category} onChange={e => updateProduct("category",e.target.value)}/></label><label>Price (₹)<input required type="number" min="0" value={productForm.price} onChange={e => updateProduct("price",e.target.value)}/></label><label>Stock<input required type="number" min="0" value={productForm.stock} onChange={e => updateProduct("stock",e.target.value)}/></label><label className="wide">Image URL<input type="url" placeholder="https://..." value={productForm.imageUrl} onChange={e => updateProduct("imageUrl",e.target.value)}/></label><label className="wide">Description<textarea value={productForm.description} onChange={e => updateProduct("description",e.target.value)}/></label></div><button className="primary">Add Saree</button></form><h3>Manage Products</h3><div className="admin-products">{products.map(p => <div className="admin-product panel" key={p._id}><img src={p.imageUrl || placeholder}/><div><b>{p.name}</b><p>{money(p.price)} · Stock: {p.stock}</p></div><button className="remove" onClick={() => deleteProduct(p._id)}>Remove</button></div>)}</div></main>}

    <footer><b>Uday Sarees Collections</b><p>Bringing tradition closer to you.</p><small>© {new Date().getFullYear()} Uday Sarees Collections</small></footer>
  </div>;
}

function ProductGrid({ products, addToCart }) {
  if (!products.length) return <p className="empty">No sarees found. Admin can add products after login.</p>;
  return <div className="product-grid">{products.map(p => <article className="product-card" key={p._id}><div className="product-image"><img src={p.imageUrl || placeholder} alt={p.name} onError={e => { e.currentTarget.src = placeholder; }}/><span>{p.category}</span></div><div className="product-meta"><h3>{p.name}</h3><p>{p.description}</p><div className="product-bottom"><b>{money(p.price)}</b><button onClick={() => addToCart(p)} disabled={p.stock < 1}>{p.stock < 1 ? "Out of stock" : "Add to cart +"}</button></div><small>{p.stock} available</small></div></article>)}</div>;
}

export default App;
