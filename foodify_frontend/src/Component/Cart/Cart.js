import { API_BASE_URL } from '../../apiBase';
import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";
import "./Cart.css";
import CartEmpty from "./CartEmpty";

const Cart = () => {
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]); // State to store cart items
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [cartUpdating, setCartUpdating] = useState(false);
  const [cartNeedsRefresh, setCartNeedsRefresh] = useState(false);
  const operationInFlight = useRef(false);
  const cartRequest = useRef(0);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [error, setError] = useState("");
  const [fees, setFees] = useState({ shipping_charge: "30.00", gst_rate: "18.00" });

  useEffect(() => {
    fetchCartData();
    fetchAddresses();
    fetch(`${API_BASE_URL}/food/checkout-config/`)
      .then((response) => { if (!response.ok) throw new Error("Unable to load checkout fees"); return response.json(); })
      .then(setFees)
      .catch((requestError) => setError(requestError.message));
  }, []);

  const fetchAddresses = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/user/addresses/`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      });
      if (!response.ok) throw new Error("Unable to load saved addresses");
      const data = await response.json();
      setAddresses(data);
      setSelectedAddressId((current) => current || String(data[0]?.id || ""));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const fetchCartData = async () => {
    const request = ++cartRequest.current;
    try {
      const response = await fetch(`${API_BASE_URL}/food/carts/`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        },
      });
      if (!response.ok) {
        throw new Error("Failed to fetch cart data");
      }
      const cartData = await response.json();

      // Fetch data for each item in the cart
      const promises = cartData.map(async (item) => {
        const menuResponse = await fetch(
          `${API_BASE_URL}/food/menu/${item.Menu}/`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );

        if (!menuResponse.ok) {
          throw new Error(`Failed to fetch menu data for MenuID: ${item.Menu}`);
        }
        const menuData = await menuResponse.json();
        return {
          ...item,
          menuData: menuData,
        };
      });

      // Resolve all promises and set the state with updated cart items
      const updatedCartItems = await Promise.all(promises);
      if (request !== cartRequest.current) return false;
      setCartItems(updatedCartItems);
      setCartNeedsRefresh(false);
      return true;
    } catch (error) {
      if (request !== cartRequest.current) return false;
      console.error("Error fetching cart data:", error);
      setError(error.message || "Unable to load your cart");
      setCartNeedsRefresh(true);
      return false;
    }
  };

  const getItemPricing = (item) => {
    const originalPrice = Number(item.menuData.Price) || 0;
    const discount = Number(item.menuData.Discount) || 0;
    const salePrice = Number(item.menuData.SalePrice ?? (originalPrice * (1 - discount / 100)));
    return { originalPrice, discount, salePrice };
  };

  const pricing = cartItems.reduce((summary, item) => {
    const itemPricing = getItemPricing(item);
    const originalLineTotal = itemPricing.originalPrice * item.Quantity;
    const saleLineTotal = itemPricing.salePrice * item.Quantity;
    summary.originalSubtotal += originalLineTotal;
    summary.subtotal += saleLineTotal;
    summary.discount += originalLineTotal - saleLineTotal;
    return summary;
  }, { originalSubtotal: 0, subtotal: 0, discount: 0 });
  const shipping = pricing.subtotal > 0 ? Number(fees.shipping_charge) : 0;
  const gstRate = Number(fees.gst_rate) / 100;
  const gst = pricing.subtotal * gstRate;
  const grandTotal = pricing.subtotal + shipping + gst;

  // Keep the displayed cart confirmed by the server and allow only one operation
  // at a time, including the refresh that follows a write.
  const changeCart = async (cartID, quantity) => {
    if (operationInFlight.current || cartNeedsRefresh) return;
    operationInFlight.current = true;
    ++cartRequest.current;
    setCartUpdating(true);
    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/food/carts/${cartID}/`,
        {
          method: quantity === undefined ? "DELETE" : "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
          ...(quantity === undefined ? {} : { body: JSON.stringify({ Quantity: quantity }) }),
        }
      );
      if (!response.ok) {
        throw new Error("Unable to save your cart. Refresh the cart before continuing.");
      }
      // Confirm quantities and totals before allowing another action.
      await fetchCartData();
    } catch (error) {
      setError(error.message || "Unable to save your cart. Refresh the cart before continuing.");
      setCartNeedsRefresh(true);
    } finally {
      operationInFlight.current = false;
      setCartUpdating(false);
    }
  };

  const refreshCart = async () => {
    if (operationInFlight.current) return;
    operationInFlight.current = true;
    setCartUpdating(true);
    setError("");
    try {
      await fetchCartData();
    } finally {
      operationInFlight.current = false;
      setCartUpdating(false);
    }
  };

  const handleIncrement = (index) => {
    const item = cartItems[index];
    if (item.Quantity < 99) changeCart(item.CartID, item.Quantity + 1);
  };

  const handleDecrement = (index) => {
    const item = cartItems[index];
    if (item.Quantity > 1) changeCart(item.CartID, item.Quantity - 1);
  };

  const handleCheckout = async () => {
    if (operationInFlight.current || cartNeedsRefresh) return;
    const accessToken = localStorage.getItem("access_token");
    if (!accessToken) {
      navigate("/login");
      return;
    }
    if (!selectedAddressId) {
      setError("Add and select a delivery address before checkout.");
      return;
    }

    operationInFlight.current = true;
    setCheckoutLoading(true);
    setError("");
    try {
      let idempotencyKey = localStorage.getItem("checkout_idempotency_key");
      if (!idempotencyKey) {
        idempotencyKey = typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem("checkout_idempotency_key", idempotencyKey);
      }
      const response = await fetch(`${API_BASE_URL}/food/create_order/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ address_id: Number(selectedAddressId) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to create order");
      const order = data;
      localStorage.setItem("checkout_order_id", String(order.OrderID));
      localStorage.setItem("checkout_order", JSON.stringify(order));
      navigate("/payment");
    } catch (error) {
      setError(error.message || "Checkout failed. Please try again.");
    } finally {
      operationInFlight.current = false;
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="cart_back">
      {error && <p className="cart_error" role="alert">{error}</p>}
      {cartUpdating && <p role="status">Saving cart...</p>}
      {cartNeedsRefresh && <button onClick={refreshCart} disabled={cartUpdating}>Refresh cart</button>}
{pricing.subtotal < 0.01 && <CartEmpty />}
      <div className="cart">
      {pricing.subtotal > 0 && <h1>Your Cart Items</h1>}
        {cartItems.map((item, index) => (
          <div className="cart_item" key={index}>
            <div className="cart_box">
              <img
                src={item.menuData.image ? `https://res.cloudinary.com/drnj3k06u/${item.menuData.image}` : '/Logo.png'}
                onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/Logo.png'; }}
                className="img-fluid rounded-top"
                alt=""
              />

              <div className="cart_det">
                <h2>{item.menuData.foodname}</h2>
                {item.menuData.IsAvailable === false && <p className="cart_sold_out">Sold out · remove this item to continue</p>}
                <p>{item.menuData.Description}</p>
                <p>
                  {getItemPricing(item).salePrice.toFixed(2)} Rs{' '}
                  {getItemPricing(item).discount > 0 && (
                    <><del>{getItemPricing(item).originalPrice.toFixed(2)} Rs</del> ({getItemPricing(item).discount}% off)</>
                  )}
                </p>
              </div>

              <div className="cart_exp">
                <div className="cart_exp2">
                  <button onClick={() => handleIncrement(index)} disabled={cartUpdating || checkoutLoading || cartNeedsRefresh || item.Quantity >= 99 || item.menuData.IsAvailable === false} aria-label={`Increase ${item.menuData.foodname} quantity`}>+</button>
                  <input
                    type="number"
                    value={item.Quantity}
                    aria-label={`Quantity for ${item.menuData.foodname}`}
                    min="1"
                    readOnly
                  />
                  <button onClick={() => handleDecrement(index)} disabled={cartUpdating || checkoutLoading || cartNeedsRefresh || item.Quantity <= 1 || item.menuData.IsAvailable === false} aria-label={`Decrease ${item.menuData.foodname} quantity`}>-</button>
                </div>

                <div className="cart_btn">
                  <p>{(getItemPricing(item).salePrice * item.Quantity).toFixed(2)} Rs</p>
                  <button disabled={cartUpdating || checkoutLoading || cartNeedsRefresh} aria-label={`Remove ${item.menuData.foodname} from cart`} onClick={() => changeCart(item.CartID)}>
                    <i className="fa-solid fa-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      {pricing.subtotal > 0 && (
 <div className="cart_total">
 <h2>Order summary</h2>
 <section className="cart_delivery_address" aria-labelledby="delivery-address-heading">
   <h3 id="delivery-address-heading">Delivery address</h3>
   {addresses.length ? addresses.map((address) => (
     <label className="cart_address_option" key={address.id}>
       <input
         type="radio"
         name="delivery_address"
         value={address.id}
         checked={String(selectedAddressId) === String(address.id)}
         disabled={checkoutLoading}
         onChange={() => setSelectedAddressId(String(address.id))}
       />
       <span>{address.address}, {address.city}, {address.state} {address.pincode}</span>
     </label>
   )) : <p>No saved delivery address. <Link to="/profile">Add an address</Link></p>}
 </section>
 <div>
   {cartItems.map((item, index) => (
     <div key={index}>
       <p>{item.menuData.foodname} <b> {getItemPricing(item).salePrice.toFixed(2)} * {item.Quantity} = {(getItemPricing(item).salePrice * item.Quantity).toFixed(2)} Rs</b></p>
     </div>
   ))}
 </div>
 <p>Subtotal (after discount) <b>{pricing.subtotal.toFixed(2)} Rs</b></p>
 {pricing.discount > 0 && <p>You saved (already included) <b>{pricing.discount.toFixed(2)} Rs</b></p>}
 <p>Shipping <b>{shipping.toFixed(2)} Rs</b></p>
 <p>GST ({Number(fees.gst_rate)}%) <b>{gst.toFixed(2)} Rs</b></p>
 <p>Total payable <b>{grandTotal.toFixed(2)} Rs</b></p>
 <button className="" onClick={handleCheckout} disabled={checkoutLoading || cartUpdating || cartNeedsRefresh}>
   {checkoutLoading ? "Creating Order..." : "Checkout"}
 </button>
</div>

)}
    </div>
  );
};

export default Cart;
