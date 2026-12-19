import { API_BASE_URL } from '../../apiBase';
import React, { useCallback, useEffect, useState } from "react";
import "./Order.css";

const API = API_BASE_URL;

const Order = () => {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [supportOrderId, setSupportOrderId] = useState(null);
  const [supportMessage, setSupportMessage] = useState("");
  const [supportFeedback, setSupportFeedback] = useState("");
  const [signedIn] = useState(() => Boolean(localStorage.getItem("access_token")));

  const fetchOrders = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token) { setLoading(false); return; }
    try {
      const response = await fetch(`${API}/food/orders/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Unable to load orders");
      setOrders((await response.json()).sort((a, b) => new Date(b.OrderPlaceDateTime || 0) - new Date(a.OrderPlaceDateTime || 0)));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const paymentStatus = new URLSearchParams(window.location.search).get("payment");
    if (paymentStatus === "success") {
      localStorage.removeItem("checkout_order_id");
      localStorage.removeItem("checkout_order");
      localStorage.removeItem("checkout_idempotency_key");
    }
    fetchOrders();
    const refresh = setInterval(fetchOrders, 15000);
    return () => clearInterval(refresh);
  }, [fetchOrders]);

  const currentOrders = orders.filter((order) => !["Delivered", "Cancelled"].includes(order.OrderStatus));
  const pastOrders = orders.filter((order) => ["Delivered", "Cancelled"].includes(order.OrderStatus));

  const cancelOrder = async (orderId) => {
    setCancellingOrderId(orderId);
    setError("");
    try {
      const response = await fetch(`${API}/food/orders/${orderId}/cancel/`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to cancel this order");
      await fetchOrders();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCancellingOrderId(null);
    }
  };

  const reportOrderIssue = async (event) => {
    event.preventDefault();
    if (!supportOrderId) return;
    setSupportFeedback("");
    try {
      const response = await fetch(`${API}/food/support/requests/`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("access_token")}` },
        body: JSON.stringify({ order_id: supportOrderId, message: supportMessage }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to send this report");
      setSupportFeedback("Your report was sent to the Foodify team.");
      setSupportMessage("");
      setSupportOrderId(null);
    } catch (requestError) {
      setSupportFeedback(requestError.message);
    }
  };

  const renderOrders = (items) => (
    items.length ? items.map((order) => (
      <article className="orderitem_box" key={order.OrderID}>
        <div className="order_image_wrap">
          <img src={order.FoodImage || "/Logo.png"} alt={order.FoodName || "Food order"} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/Logo.png"; }} />
        </div>
        <div className="order_details">
          <h3>Order #{order.OrderID}</h3>
          {order.items?.length ? order.items.map((item) => (
            <p className="order_food_name" key={item.OrderItemID || `${order.OrderID}-${item.Menu}`}>
              {item.FoodName || "Menu item"} × {item.Quantity} <span>₹{Number(item.LineTotal || 0).toFixed(2)}</span>
            </p>
          )) : order.FoodName && <p className="order_food_name">{order.FoodName} × {order.FoodQuantity || 1}</p>}
          {order.delivery_address?.address && <p className="order_address">Deliver to: {order.delivery_address.address}, {order.delivery_address.city} {order.delivery_address.pincode}</p>}
          <p><strong className={`order_status status_${String(order.OrderStatus).toLowerCase().replace(/\s+/g, "-")}`}>{order.OrderStatus}</strong></p>
          {order.PaymentMethod && <p>Payment: {order.PaymentMethod} · {order.PaymentStatus}</p>}
          {order.status_updated_at && <p className="order_date">Last updated: {new Date(order.status_updated_at).toLocaleString()}</p>}
          <p>Total: <strong>₹{order.Total}</strong></p>
          <p className="order_date">{order.OrderPlaceDateTime ? new Date(order.OrderPlaceDateTime).toLocaleString() : ""}</p>
          {order.OrderStatus === "Pending" && <button className="order_cancel" type="button" disabled={cancellingOrderId === order.OrderID} onClick={() => cancelOrder(order.OrderID)}>{cancellingOrderId === order.OrderID ? "Cancelling…" : "Cancel order"}</button>}
          <button className="order_support_button" type="button" onClick={() => { setSupportOrderId(order.OrderID); setSupportFeedback(""); }}>Report an issue</button>
          {supportOrderId === order.OrderID && <form className="order_support_form" onSubmit={reportOrderIssue}>
            <label htmlFor={`order-support-${order.OrderID}`}>What can we help with?</label>
            <textarea id={`order-support-${order.OrderID}`} maxLength="2000" required value={supportMessage} onChange={(event) => setSupportMessage(event.target.value)} />
            <button type="submit">Send report</button><button type="button" onClick={() => setSupportOrderId(null)}>Close</button>
          </form>}
          {supportFeedback && <p className="order_support_feedback" role="status">{supportFeedback}</p>}
        </div>
      </article>
    )) : <div className="order_empty"><h3>{items === currentOrders ? "No current orders" : "No past orders yet"}</h3><p>{items === currentOrders ? "Your new orders will appear here." : "Delivered and cancelled orders will appear here."}</p></div>
  );

  return (
    <main className="Order_back">
      <header className="order_heading"><div><p className="order_eyebrow">YOUR FOODIFY ACCOUNT</p><h1>My Orders</h1><p>Keep track of your current orders and past meals.</p></div><a className="order_browse" href="/food2">Browse menu</a></header>
      {!signedIn ? <div className="order_empty"><h2>Sign in to view your orders</h2><p>Your order history will be waiting here.</p><a className="order_browse" href="/login">Sign in</a></div> : <>
        {error && <div className="order_error" role="alert">{error}. <button type="button" onClick={fetchOrders}>Try again</button></div>}
        {loading ? <p className="order_empty" role="status">Loading your orders...</p> : error && orders.length === 0 ? <p className="order_empty">Your order history is unavailable until the request succeeds.</p> : <>
          <section><h2>Current Orders <span className="order_count">{currentOrders.length}</span></h2><div className="orderitem_container">{renderOrders(currentOrders)}</div></section>
          <section><h2>Past Orders <span className="order_count">{pastOrders.length}</span></h2><div className="orderitem_container">{renderOrders(pastOrders)}</div></section>
        </>}
      </>}
    </main>
  );
};

export default Order;
