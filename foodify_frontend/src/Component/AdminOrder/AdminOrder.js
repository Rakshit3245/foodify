import { API_BASE_URL } from '../../apiBase';
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./AdminOrder.css";

const API = API_BASE_URL;

const AdminOrder = () => {
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const hasLoaded = useRef(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  const fetchOrders = useCallback(async () => {
    if (!hasLoaded.current) setLoading(true);
    try {
      const response = await fetch(`${API}/food/orderlist/`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      });
      if (!response.ok) throw new Error("Unable to load orders");
      setOrders(await response.json());
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
      hasLoaded.current = true;
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    const refresh = setInterval(fetchOrders, 10000);
    return () => clearInterval(refresh);
  }, [fetchOrders]);

  const updateStatus = async (orderId, status) => {
    setUpdatingOrderId(orderId);
    setError("");
    try {
      const response = await fetch(`${API}/food/orders/${orderId}/change-status/`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Unable to update order status");
      }
      await fetchOrders();
    } catch (requestError) {
      setError(requestError.message);
      await fetchOrders();
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const nextStatuses = {
    Pending: ["Confirmed", "Cancelled"],
    Confirmed: ["Preparing", "Cancelled"],
    Preparing: ["Out for delivery", "Cancelled"],
    "Out for delivery": ["Delivered"],
  };

  const visibleOrders = useMemo(() => orders.filter((order) => {
    const query = search.trim();
    return !query || String(order.OrderID).includes(query) || String(order.UserID).includes(query);
  }), [orders, search]);

  return (
    <div className="Admin_order">
      <header className="header">
        <div className="search-bar">
          <input aria-label="Search orders by order ID or user ID" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order or user" />
        </div>
        <button type="button" onClick={fetchOrders}>Refresh</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {loading ? <p className="orders_loading" role="status">Loading orders...</p> : <>
      <p className="order_table_hint">Scroll the table horizontally to see all columns.</p>
      <div className="order_table" role="region" aria-label="Orders table" tabIndex="0">
        <table>
          <thead><tr><th>Order</th><th>User</th><th>Amount</th><th>Status</th><th>Update</th><th>Time</th></tr></thead>
          <tbody>
            {visibleOrders.map((order) => (
              <tr key={order.OrderID}>
                <td>#{order.OrderID}</td><td>{order.UserID}</td><td>₹{order.Total}</td><td>{order.OrderStatus}</td>
                <td>{(nextStatuses[order.OrderStatus] || []).length ? <select aria-label={`Update order ${order.OrderID} status`} value={order.OrderStatus} disabled={updatingOrderId === order.OrderID} onChange={(event) => updateStatus(order.OrderID, event.target.value)}>
                  <option value={order.OrderStatus}>{order.OrderStatus}</option>{nextStatuses[order.OrderStatus].map((next) => <option key={next}>{next}</option>)}
                </select> : "—"}</td>
                <td>{order.status_updated_at ? new Date(order.status_updated_at).toLocaleString() : order.OrderPlaceDateTime ? new Date(order.OrderPlaceDateTime).toLocaleString() : ""}{order.status_updated_by ? ` · staff #${order.status_updated_by}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!error && !visibleOrders.length && <p>No orders found.</p>}
      </div>
      </>}
    </div>
  );
};

export default AdminOrder;
