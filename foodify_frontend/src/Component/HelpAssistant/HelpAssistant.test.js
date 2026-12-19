import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HelpAssistant, { answerFromOrder, classifyQuestion, createReply } from "./HelpAssistant";

const renderAssistant = () => render(<MemoryRouter><HelpAssistant /></MemoryRouter>);

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn();
});

afterEach(() => jest.restoreAllMocks());

test("routes common how-to questions to relevant customer pages", () => {
  expect(createReply("How do I order?").message.link.to).toBe("/food2");
  expect(createReply("Track my order").type).toBe("order");
  expect(createReply("How can I cancel my order?").type).toBe("order");
  expect(createReply("Which payment methods do you accept?").message.text).toMatch(/Cash on Delivery/);
  expect(createReply("Do you deliver to my area?").message.link.to).toBe("/cart");
  expect(createReply("I need help with a damaged order")).toMatchObject({ type: "order", intent: "support" });
  expect(createReply("What is the weather today?").message.text).toMatch(/status, items, total, payment/);
});

test.each([
  ["What is the status of order #123?", "status"],
  ["When will order #123 arrive?", "eta"],
  ["What did I order in order #123?", "items"],
  ["What is the total for order #123?", "total"],
  ["Was my payment successful for order #123?", "payment"],
  ["Where is order #123 being delivered?", "address"],
  ["When was order #123 placed?", "date"],
  ["Can I cancel order #123?", "cancel"],
  ["I need help with a damaged order #123", "support"],
  ["Can you change order #123?", "change"],
  ["Can I change the address for order #123?", "change"],
  ["Payment status for order #123", "payment"],
  ["Show all my orders", "list", null],
])("understands the order question: %s", (question, intent, orderId = "123") => {
  expect(classifyQuestion(question)).toMatchObject({ type: "order", intent, orderId });
});

test("answers order questions using the returned order fields", () => {
  const order = {
    OrderID: 123,
    OrderStatus: "Preparing",
    OrderPlaceDateTime: "2026-10-17T10:00:00Z",
    Total: "419.40",
    Subtotal: "330.00",
    ShippingCharge: "30.00",
    GST_amount: "59.40",
    PaymentMethod: "COD",
    PaymentStatus: "Pending",
    delivery_address: { address: "1 Main Street", city: "Ahmedabad", pincode: "380001" },
    items: [{ FoodName: "Dhokla", Quantity: 2, LineTotal: "180.00" }],
  };

  expect(answerFromOrder(order, "items")).toContain("Dhokla × 2 (₹180.00)");
  expect(answerFromOrder(order, "total")).toContain("total: ₹419.40");
  expect(answerFromOrder(order, "payment")).toContain("payment method: COD. Payment status: Pending.");
  expect(answerFromOrder(order, "address")).toContain("Ahmedabad");
  expect(answerFromOrder({ ...order, OrderStatus: "Pending" }, "cancel")).toContain("can be cancelled from My Orders");
  expect(answerFromOrder({ ...order, OrderStatus: "Preparing" }, "cancel")).toContain("cannot be cancelled online");
  expect(answerFromOrder(order, "support")).toContain("Report an issue");
  expect(answerFromOrder(order, "change")).toContain("can’t be edited through the assistant");
});

test("opens an accessible panel and asks signed-out customers to sign in for order status", async () => {
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.click(screen.getByRole("button", { name: "Track my order" }));

  expect(await screen.findByText(/Please sign in to check your private order details/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  expect(global.fetch).not.toHaveBeenCalled();
});

test("closes the help panel with the Escape key", () => {
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Open help assistant" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByRole("button", { name: "Open help assistant" })).toHaveFocus();
});

test("looks up a matching order through the authenticated customer orders endpoint", async () => {
  localStorage.setItem("access_token", "customer-token");
  global.fetch.mockResolvedValue({
    ok: true,
    json: async () => [
      { OrderID: 123, OrderStatus: "Preparing", PaymentStatus: "Pending", OrderPlaceDateTime: "2026-10-17T10:00:00Z" },
      { OrderID: 999, OrderStatus: "Pending", PaymentStatus: "Pending", OrderPlaceDateTime: "2026-10-17T11:00:00Z" },
    ],
  });
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Ask Foodify a question" }), { target: { value: "Track order #123" } });
  fireEvent.click(screen.getByRole("button", { name: "Send question" }));

  expect(await screen.findByText(/Order #123 is Preparing/)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith("http://127.0.0.1:8000/food/orders/", {
    headers: { Authorization: "Bearer customer-token" },
  });
  expect(screen.getByText(/does not currently provide a live delivery ETA/)).toBeInTheDocument();
});

test("answers an item question with the requested customer's order contents", async () => {
  localStorage.setItem("access_token", "customer-token");
  global.fetch.mockResolvedValue({ ok: true, json: async () => [
    { OrderID: 123, OrderStatus: "Confirmed", Total: "148.00", items: [{ FoodName: "Dhokla", Quantity: 2, LineTotal: "100.00" }] },
  ] });
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Ask Foodify a question" }), { target: { value: "What did I order in #123?" } });
  fireEvent.click(screen.getByRole("button", { name: "Send question" }));

  expect(await screen.findByText(/Dhokla × 2 \(₹100\.00\)/)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledWith("http://127.0.0.1:8000/food/orders/", {
    headers: { Authorization: "Bearer customer-token" },
  });
});

test("shows the latest active order when the customer asks generally for tracking", async () => {
  localStorage.setItem("access_token", "customer-token");
  global.fetch.mockResolvedValue({ ok: true, json: async () => [
    { OrderID: 12, OrderStatus: "Delivered", OrderPlaceDateTime: "2026-10-16T10:00:00Z" },
    { OrderID: 13, OrderStatus: "Out for delivery", OrderPlaceDateTime: "2026-10-17T10:00:00Z" },
  ] });
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.click(screen.getByRole("button", { name: "Track my order" }));

  expect(await screen.findByText(/Order #13 is Out for delivery/)).toBeInTheDocument();
});

test("offers the order page when the customer has no active order", async () => {
  localStorage.setItem("access_token", "customer-token");
  global.fetch.mockResolvedValue({ ok: true, json: async () => [] });
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.click(screen.getByRole("button", { name: "Track my order" }));

  expect(await screen.findByText(/could not find a current order/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "View My Orders" })).toHaveAttribute("href", "/order");
});

test("reports order lookup failures without exposing raw order information", async () => {
  localStorage.setItem("access_token", "customer-token");
  global.fetch.mockResolvedValue({ ok: false, json: async () => ({}) });
  renderAssistant();
  fireEvent.click(screen.getByRole("button", { name: "Open help assistant" }));
  fireEvent.click(screen.getByRole("button", { name: "Track my order" }));

  expect(await screen.findByText(/Unable to load your orders right now/)).toBeInTheDocument();
});
