import { API_BASE_URL } from '../../apiBase';
import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./Dashboard.css";
import Chartss from "./Chartss";

const API = API_BASE_URL;

const Dashboard = () => {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async () => {
    const headers = { Authorization: `Bearer ${localStorage.getItem("access_token")}` };
    try {
      const [ordersResponse, usersResponse] = await Promise.all([
        fetch(`${API}/food/orderlist/`, { headers }),
        fetch(`${API}/api/user/get-all-user/`, { headers }),
      ]);
      if (!ordersResponse.ok || !usersResponse.ok) throw new Error("Unable to load dashboard data");
      setOrders(await ordersResponse.json());
      setCustomers(await usersResponse.json());
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const refresh = setInterval(fetchDashboard, 15000);
    return () => clearInterval(refresh);
  }, [fetchDashboard]);

  const delivered = orders.filter((order) => order.OrderStatus === "Delivered");
  const earnings = orders.reduce((sum, order) => sum + Number(order.Total || 0), 0);
  const recentOrders = useMemo(() => orders.slice(-10).reverse(), [orders]);

  return (
    <div className="Admin_Dash">
      {error && <p role="alert">{error}</p>}
      <div className="Admin1">
        <div className="Adminbox"><h4>Orders Received</h4><h1>{orders.length}</h1></div>
        <div className="Adminbox"><h4>Orders Delivered</h4><h1>{delivered.length}</h1></div>
        <div className="Adminbox"><h4>Customers</h4><h1>{customers.length}</h1></div>
        <div className="Adminbox"><h4>Total Earning</h4><h1>₹{earnings.toFixed(2)}</h1></div>
      </div>
      <div className="Admin2">
        <div className="Adminbox2">
          <h2>Recent Orders</h2>
          <div className="adminbox22 Orders_Item">
            <table><thead><tr><th>Order</th><th>User</th><th>Status</th><th>Total</th></tr></thead>
              <tbody>{recentOrders.map((order) => <tr key={order.OrderID}><td>#{order.OrderID}</td><td>{order.UserID}</td><td>{order.OrderStatus}</td><td>₹{order.Total}</td></tr>)}</tbody>
            </table>
            {!recentOrders.length && <p>No orders found.</p>}
          </div>
        </div>
        <div className="Adminbox2"><h2>Earning Graph</h2><div className="adminbox22 Earning_Graph"><Chartss orders={orders} /></div></div>
      </div>
    </div>
  );
};

export default Dashboard;
