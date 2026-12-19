import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { API_BASE_URL } from "../../apiBase";
import "./HelpAssistant.css";

const INITIAL_MESSAGE = {
  id: "welcome",
  from: "assistant",
  text: "Hi! I can help with ordering, payments, delivery, and your order status. What would you like to know?",
};

const QUICK_QUESTIONS = ["Track my order", "How do I order?", "Payment methods", "Delivery coverage"];

const messageWithLink = (text, label, to) => ({
  id: `${Date.now()}-${Math.random()}`,
  from: "assistant",
  text,
  link: { label, to },
});

const classifyQuestion = (question) => {
  const value = question.toLowerCase().replace(/[’]/g, "'");
  const orderIdMatch = value.match(/\border(?:\s+(?:number|no\.?|id))?\s*#?\s*(\d+)\b|#\s*(\d+)\b/i);
  const orderId = orderIdMatch ? (orderIdMatch[1] || orderIdMatch[2]) : null;
  const orderContext = Boolean(orderId) || /\b(order|my last order|latest order|order history)\b/.test(value);

  if (/\bhow (?:do|can) i (?:place|make|order)|\bplace an order\b|\bhow to order\b/.test(value) && !orderId) return { type: "faq", intent: "how-to-order" };
  if (/\b(change|edit|modify|add to|remove from)\b/.test(value) && orderContext) return { type: "order", intent: "change", orderId };
  if (/\bpayment status\b/.test(value)) return { type: "order", intent: "payment", orderId };
  if (/\b(address|deliver to|delivery location|shipping location|being delivered)\b/.test(value) && (orderContext || /\bmy (?:delivery )?address\b/.test(value))) return { type: "order", intent: "address", orderId };
  if (/\b(track|tracking|status|where is|where's|when will|when does|when can i expect|eta|arriv(?:e|al|ing|ed)|delivery time|driver|out for delivery|preparing|cooking|dispatched)\b/.test(value)) return { type: "order", intent: /\b(when will|when does|when can i expect|eta|arriv(?:e|al|ing|ed)|delivery time)\b/.test(value) ? "eta" : "status", orderId };
  if (/\b(cancel|cancellation)\b/.test(value)) return { type: "order", intent: "cancel", orderId };
  if (/\b(help|support|issue|problem|damaged|missing|wrong)\b/.test(value)) return orderContext
    ? { type: "order", intent: "support", orderId }
    : { type: "faq", intent: "support" };
  if (/\b(all|every|list|history|past|previous|my orders)\b/.test(value) && /\borders?\b/.test(value)) return { type: "order", intent: "list", orderId: null };
  if (/\b(what did i order|which items|items in|food in|dishes in|ordered items)\b/.test(value)) return { type: "order", intent: "items", orderId };
  if (/\b(total|amount|cost|bill|charged|charge|price)\b/.test(value) && (orderContext || /\bmy (?:order )?(?:total|bill|charge)\b/.test(value))) return { type: "order", intent: "total", orderId };
  if (/\b(payment|paid|refund|transaction|charged|cod|stripe)\b/.test(value) && (orderContext || /\b(?:did i pay|was i charged|payment status|payment method|refund for|transaction status)\b/.test(value))) return { type: "order", intent: "payment", orderId };
  if (/\b(when did i place|when was|placed on|order date|date of my order)\b/.test(value) && (orderContext || /\bmy order\b/.test(value))) return { type: "order", intent: "date", orderId };
  if (/\b(payment methods?|ways to pay|what payments? do you accept)\b/.test(value) && !orderContext) return { type: "faq", intent: "payment-methods" };
  if (/\b(delivery|deliver|pincode|postcode|area|coverage|shipping|fee)\b/.test(value) && !orderContext) return { type: "faq", intent: "delivery" };
  if (/\b(menu|dish|food|item|available)\b/.test(value) && !orderContext) return { type: "faq", intent: "menu" };
  if (/\b(profile|address|addresses|account|password)\b/.test(value) && !orderContext) return { type: "faq", intent: "profile" };
  if (orderContext) return { type: "order", intent: "summary", orderId };
  if (/\b(order|buy|checkout|cart)\b/.test(value)) return { type: "faq", intent: "how-to-order" };
  return { type: "faq", intent: "fallback" };
};

const createReply = (question) => {
  const classification = classifyQuestion(question);
  const { intent } = classification;
  if (classification.type === "order") return classification;
  if (intent === "how-to-order") return { type: "answer", message: messageWithLink("Browse the menu, add the items you want to your cart, then choose a delivery address and payment method at checkout.", "Browse the menu", "/food2") };
  if (intent === "payment-methods") return { type: "answer", message: { id: `${Date.now()}-payment`, from: "assistant", text: "Foodify supports Cash on Delivery and online payment through Stripe. Available options are shown during checkout. If an online payment cannot start, check My Orders and contact support from the affected order." } };
  if (intent === "delivery") return { type: "answer", message: messageWithLink("Enter your delivery address at checkout to check whether the location is serviceable. Any delivery charge and taxes are shown in the order total before you place it.", "Check at checkout", "/cart") };
  if (intent === "menu") return { type: "answer", message: messageWithLink("You can browse available dishes in the menu. Item availability and prices are shown there.", "Browse the menu", "/food2") };
  if (intent === "profile") return { type: "answer", message: messageWithLink("Manage your account details and saved delivery addresses from your profile.", "Open Profile", "/profile") };
  if (intent === "support") return { type: "answer", message: messageWithLink("Open the affected order in My Orders and choose Report an issue. That sends a support request linked to your order.", "Open My Orders", "/order") };
  if (intent === "fallback") return { type: "answer", message: messageWithLink("I can answer order status, items, total, payment, delivery address, placed date, cancellation, and support questions. For other Foodify questions, try the menu, profile, or My Orders pages.", "Open My Orders", "/order") };
  return classification;
};

const money = (value) => `₹${Number(value || 0).toFixed(2)}`;

const orderSummary = (order) => {
  const status = order.OrderStatus || "Unknown";
  const payment = order.PaymentStatus ? ` Payment: ${order.PaymentMethod || "unknown method"} — ${order.PaymentStatus}.` : " No payment record is available yet.";
  const placed = order.OrderPlaceDateTime ? ` Placed ${new Date(order.OrderPlaceDateTime).toLocaleString()}.` : "";
  return `Order #${order.OrderID} is ${status}.${payment} Total: ${money(order.Total)}.${placed} Foodify does not currently provide a live delivery ETA.`;
};

const answerFromOrder = (order, intent) => {
  const title = `Order #${order.OrderID}`;
  if (intent === "status") return orderSummary(order);
  if (intent === "eta") return `${title} is currently ${order.OrderStatus || "in progress"}. Foodify does not have a live delivery ETA yet. Check My Orders for status updates.`;
  if (intent === "items") {
    const items = order.items?.length
      ? order.items.map((item) => `${item.FoodName || "Menu item"} × ${item.Quantity}${item.LineTotal ? ` (${money(item.LineTotal)})` : ""}`).join("\n")
      : (order.FoodName ? `${order.FoodName} × ${order.FoodQuantity || 1}` : "Item details are not available for this order.");
    return `${title} contains:\n${items}`;
  }
  if (intent === "total") return `${title} total: ${money(order.Total)}. Subtotal: ${money(order.Subtotal)}; delivery: ${money(order.ShippingCharge)}; tax: ${money(order.GST_amount)}.`;
  if (intent === "payment") return order.PaymentStatus
    ? `${title} payment method: ${order.PaymentMethod || "not recorded"}. Payment status: ${order.PaymentStatus}. Order total: ${money(order.Total)}.`
    : `${title} has no payment record yet. Its current order status is ${order.OrderStatus || "Unknown"}; check My Orders for the latest details.`;
  if (intent === "address") {
    const address = order.delivery_address || {};
    const parts = [address.address, address.city, address.state, address.pincode].filter(Boolean);
    return parts.length ? `${title} delivery address: ${parts.join(", ")}.` : `A saved delivery address is not available in the details for ${title}.`;
  }
  if (intent === "date") return order.OrderPlaceDateTime
    ? `${title} was placed ${new Date(order.OrderPlaceDateTime).toLocaleString()}.`
    : `The placed date is not available for ${title}.`;
  if (intent === "cancel") {
    const canCancel = order.OrderStatus === "Pending" && order.PaymentStatus !== "Completed";
    return canCancel
      ? `${title} is Pending and can be cancelled from My Orders. I can’t cancel it for you here.`
      : `${title} cannot be cancelled online in its current state (${order.OrderStatus || "Unknown"}). Use Report an issue on the order page to contact support.`;
  }
  if (intent === "support") return `${title} is ${order.OrderStatus || "Unknown"}. Open My Orders and choose Report an issue to send a message linked to this order.`;
  if (intent === "change") return `${title} can’t be edited through the assistant. Open My Orders and report the requested change so the team can review it.`;
  if (intent === "summary") return `${orderSummary(order)} Items: ${order.items?.length ? order.items.map((item) => `${item.FoodName || "Menu item"} × ${item.Quantity}`).join(", ") : `${order.FoodName || "Item details unavailable"} × ${order.FoodQuantity || 1}`}.`;
  return `${title} is ${order.OrderStatus || "Unknown"}. I can check its status, items, total, payment, delivery address, or placed date. Tell me which detail you need.`;
};

const HelpAssistant = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const launcherRef = useRef(null);
  const closePanel = () => {
    setOpen(false);
    launcherRef.current?.focus();
  };

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, loading, open]);

  const appendMessage = (message) => setMessages((current) => [...current, message]);

  const answerOrderQuestion = async (question) => {
    const { intent, orderId } = classifyQuestion(question);
    const token = localStorage.getItem("access_token");
    if (!token) {
      appendMessage(messageWithLink("Please sign in to check your private order details. You can still browse the menu and ask general questions here.", "Sign in", "/login"));
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/food/orders/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Unable to load your orders right now.");
      const orders = await response.json();
      if (intent === "list") {
        const recent = [...orders].sort((a, b) => new Date(b.OrderPlaceDateTime || 0) - new Date(a.OrderPlaceDateTime || 0)).slice(0, 5);
        const text = recent.length
          ? `Your recent orders:\n${recent.map((order) => `#${order.OrderID} — ${order.OrderStatus || "Unknown"} — ${money(order.Total)}`).join("\n")}`
          : "There are no orders in your account yet.";
        appendMessage({ id: `${Date.now()}-orders`, from: "assistant", text, link: { label: "View My Orders", to: "/order" } });
        return;
      }
      const target = orderId
        ? orders.find((order) => String(order.OrderID) === orderId)
        : [...orders]
          .sort((a, b) => new Date(b.OrderPlaceDateTime || 0) - new Date(a.OrderPlaceDateTime || 0))
          .find((order) => !["Delivered", "Cancelled"].includes(order.OrderStatus)) || [...orders]
          .sort((a, b) => new Date(b.OrderPlaceDateTime || 0) - new Date(a.OrderPlaceDateTime || 0))[0];

      if (target) {
        appendMessage({ id: `${Date.now()}-order`, from: "assistant", text: answerFromOrder(target, intent), link: { label: "View My Orders", to: "/order" } });
      } else if (orderId) {
        appendMessage(messageWithLink(`I could not find order #${orderId} in your account. Check the order number or view your order history.`, "View My Orders", "/order"));
      } else {
        appendMessage(messageWithLink("I could not find a current order in your account. If you meant a past order, send its order number (for example, #123).", "View My Orders", "/order"));
      }
    } catch (error) {
      appendMessage(messageWithLink(`${error.message} Please try again or use the order page.`, "Open My Orders", "/order"));
    } finally {
      setLoading(false);
    }
  };

  const submitQuestion = async (question) => {
    const cleanQuestion = question.trim();
    if (!cleanQuestion || loading) return;
    appendMessage({ id: `${Date.now()}-user`, from: "user", text: cleanQuestion });
    setInput("");
    const reply = createReply(cleanQuestion);
    if (reply.type === "order") await answerOrderQuestion(cleanQuestion);
    else appendMessage(reply.message);
  };

  return (
    <div className="help-assistant">
      {open && <section className="help-panel" role="dialog" aria-modal="false" aria-labelledby="help-title" onKeyDown={(event) => { if (event.key === "Escape") closePanel(); }}>
        <header className="help-header">
          <div><span className="help-online-dot" aria-hidden="true" /><h2 id="help-title">Foodify help</h2><p>Quick answers for your order</p></div>
          <button type="button" className="help-close" aria-label="Close help assistant" onClick={closePanel}>×</button>
        </header>
        <div className="help-messages" role="log" aria-live="polite" aria-label="Conversation" ref={logRef}>
          {messages.map((message) => <div className={`help-message help-message-${message.from}`} key={message.id}>
            <p>{message.text}</p>
            {message.link && <Link to={message.link.to} onClick={() => setOpen(false)}>{message.link.label} <span aria-hidden="true">→</span></Link>}
          </div>)}
          {loading && <p className="help-loading" role="status">Checking your orders…</p>}
        </div>
        {messages.length === 1 && <div className="help-quick-questions" aria-label="Common questions">
          {QUICK_QUESTIONS.map((question) => <button type="button" key={question} onClick={() => submitQuestion(question)}>{question}</button>)}
        </div>}
        <form className="help-input-row" onSubmit={(event) => { event.preventDefault(); submitQuestion(input); }}>
          <label className="help-sr-only" htmlFor="help-question">Ask Foodify a question</label>
          <input id="help-question" ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask a question…" maxLength={300} />
          <button type="submit" aria-label="Send question" disabled={!input.trim() || loading}><span aria-hidden="true">➤</span></button>
        </form>
      </section>}
      <button ref={launcherRef} type="button" className="help-launcher" aria-label={open ? "Close help assistant" : "Open help assistant"} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="help-launcher-icon" aria-hidden="true">{open ? "×" : "?"}</span><span>{open ? "Close" : "Help"}</span>
      </button>
    </div>
  );
};

export { answerFromOrder, classifyQuestion, createReply, orderSummary };
export default HelpAssistant;
