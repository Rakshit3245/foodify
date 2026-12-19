import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Cart from './Cart';

beforeEach(() => localStorage.clear());

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function mockCart() {
  const state = { quantity: 1, writes: [], orders: [], pending: deferred(), refresh: null, failRefresh: false };
  const response = (data) => ({ ok: true, json: async () => data });
  localStorage.setItem('access_token', 'access-token');
  global.fetch = jest.fn(async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/food/checkout-config/') return response({ shipping_charge: '30.00', gst_rate: '18.00' });
    if (path === '/api/user/addresses/') return response([{ id: 3, address: '1 Main Street', city: 'Ahmedabad' }]);
    if (path === '/food/menu/7/') return response({ MenuID: 7, foodname: 'Dhokla', Price: '100.00', Discount: '10.00', SalePrice: '90.00' });
    if (path === '/food/carts/') {
      if (state.failRefresh) throw new Error('Refresh unavailable');
      if (state.refresh) await state.refresh.promise;
      return response(state.quantity ? [{ CartID: 1, Menu: 7, Quantity: state.quantity }] : []);
    }
    if (path === '/food/carts/1/') {
      state.writes.push(options);
      const result = await state.pending.promise;
      if (!result.ok) return result;
      state.quantity = options.method === 'DELETE' ? 0 : JSON.parse(options.body).Quantity;
      return response({ Quantity: state.quantity });
    }
    if (path === '/food/create_order/') {
      state.orders.push(state.quantity);
      return response({ OrderID: 10, Total: (state.quantity * 90 * 1.18 + 30).toFixed(2) });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  return state;
}

async function showCart() {
  render(<MemoryRouter><Cart /></MemoryRouter>);
  await screen.findByRole('spinbutton', { name: 'Quantity for Dhokla' });
}

test('serializes rapid quantity actions and blocks immediate checkout until save and refresh finish', async () => {
  const state = mockCart();
  await showCart();
  const quantity = screen.getByRole('spinbutton');
  const increase = screen.getByRole('button', { name: 'Increase Dhokla quantity' });
  const decrease = screen.getByRole('button', { name: 'Decrease Dhokla quantity' });
  const checkout = screen.getByRole('button', { name: 'Checkout' });
  fireEvent.click(increase);
  fireEvent.click(increase);
  fireEvent.click(decrease);
  fireEvent.click(checkout);
  expect(state.writes).toHaveLength(1);
  expect(quantity).toHaveValue(1);
  expect(checkout).toBeDisabled();
  expect(state.orders).toEqual([]);

  state.refresh = deferred();
  await act(async () => { state.pending.resolve({ ok: true }); });
  expect(checkout).toBeDisabled();
  expect(quantity).toHaveValue(1);
  await act(async () => { state.refresh.resolve(); });
  expect(quantity).toHaveValue(2);
  expect(checkout).toBeEnabled();

  state.refresh = null;
  state.pending = deferred();
  fireEvent.click(decrease);
  fireEvent.click(checkout);
  expect(state.orders).toEqual([]);
  await act(async () => { state.pending.resolve({ ok: true }); });
  expect(quantity).toHaveValue(1);
  await act(async () => { fireEvent.click(checkout); });
  expect(state.orders).toEqual([1]);
  expect(JSON.parse(localStorage.getItem('checkout_order')).Total).toBe('136.20');
});

test('failed quantity save keeps confirmed quantity and requires a successful refresh before checkout', async () => {
  const state = mockCart();
  await showCart();
  fireEvent.click(screen.getByRole('button', { name: 'Increase Dhokla quantity' }));
  await act(async () => { state.pending.resolve({ ok: false }); });
  expect(screen.getByRole('spinbutton')).toHaveValue(1);
  const checkout = screen.getByRole('button', { name: 'Checkout' });
  expect(checkout).toBeDisabled();
  expect(screen.getByRole('alert')).toHaveTextContent('Unable to save');
  // A failed/lost response may still have persisted on the server.
  state.quantity = 2;
  state.failRefresh = true;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refresh cart' })); });
  expect(checkout).toBeDisabled();
  state.failRefresh = false;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refresh cart' })); });
  expect(screen.getByRole('spinbutton')).toHaveValue(2);
  expect(checkout).toBeEnabled();
  expect(state.orders).toEqual([]);
});

test('a failed post-save refresh blocks checkout until authoritative cart data is recovered', async () => {
  const state = mockCart();
  await showCart();
  fireEvent.click(screen.getByRole('button', { name: 'Increase Dhokla quantity' }));
  state.failRefresh = true;
  await act(async () => { state.pending.resolve({ ok: true }); });
  expect(state.quantity).toBe(2);
  expect(screen.getByRole('spinbutton')).toHaveValue(1);
  expect(screen.getByRole('button', { name: 'Checkout' })).toBeDisabled();
  state.failRefresh = false;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refresh cart' })); });
  expect(screen.getByRole('spinbutton')).toHaveValue(2);
  expect(screen.getByRole('button', { name: 'Checkout' })).toBeEnabled();
});

test('removing a cart item blocks checkout and quantity changes until the deletion is confirmed', async () => {
  const state = mockCart();
  await showCart();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Dhokla from cart' }));
  fireEvent.click(screen.getByRole('button', { name: 'Checkout' }));
  expect(screen.getByRole('button', { name: 'Increase Dhokla quantity' })).toBeDisabled();
  expect(state.orders).toEqual([]);
  await act(async () => { state.pending.resolve({ ok: true }); });
  expect(screen.queryByRole('button', { name: 'Checkout' })).not.toBeInTheDocument();
  expect(state.writes[0].method).toBe('DELETE');
});

test('cart writes cannot start while order creation is pending', async () => {
  const state = mockCart();
  const order = deferred();
  const fetchCart = global.fetch;
  global.fetch = jest.fn((url, options) => new URL(url).pathname === '/food/create_order/' ? order.promise : fetchCart(url, options));
  await showCart();
  fireEvent.click(screen.getByRole('button', { name: 'Checkout' }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Dhokla quantity' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove Dhokla from cart' }));
  expect(state.writes).toEqual([]);
  expect(screen.getByRole('button', { name: 'Creating Order...' })).toBeDisabled();
  await act(async () => { order.resolve({ ok: true, json: async () => ({ OrderID: 10, Total: '136.20' }) }); });
});

test('a late initial cart response cannot overwrite a newer confirmed quantity', async () => {
  const state = mockCart();
  const staleRead = deferred();
  const fetchCart = global.fetch;
  let cartReads = 0;
  global.fetch = jest.fn((url, options) => {
    if (new URL(url).pathname === '/food/carts/' && ++cartReads === 1) return staleRead.promise;
    return fetchCart(url, options);
  });
  render(<React.StrictMode><MemoryRouter><Cart /></MemoryRouter></React.StrictMode>);
  await screen.findByRole('spinbutton');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Dhokla quantity' }));
  await act(async () => { state.pending.resolve({ ok: true }); });
  expect(screen.getByRole('spinbutton')).toHaveValue(2);
  await act(async () => { staleRead.resolve({ ok: true, json: async () => [{ CartID: 1, Menu: 7, Quantity: 1 }] }); });
  expect(screen.getByRole('spinbutton')).toHaveValue(2);
});

test('loads cart rows and their menu details', async () => {
  global.fetch = jest.fn((url) => {
    const path = new URL(url).pathname;
    if (path === '/food/checkout-config/') return Promise.resolve({ ok: true, json: async () => ({ shipping_charge: '30.00', gst_rate: '18.00' }) });
    if (path === '/api/user/addresses/') return Promise.resolve({ ok: true, json: async () => [] });
    if (path === '/food/carts/') return Promise.resolve({ ok: true, json: async () => [{ CartID: 1, Menu: 7, Quantity: 2, Cart_Total: '200.00' }] });
    if (path === '/food/menu/7/') return Promise.resolve({ ok: true, json: async () => ({ MenuID: 7, foodname: 'Dhokla', Description: 'Fresh', Price: '100.00', image: null }) });
    throw new Error(`Unexpected request: ${path}`);
  });

  render(<MemoryRouter><Cart /></MemoryRouter>);
  await waitFor(() => expect(screen.getAllByText('Dhokla').length).toBeGreaterThan(0));
  expect(screen.getAllByText('200.00 Rs').length).toBeGreaterThan(0);
  const image = document.querySelector('.cart_box img');
  expect(image).toHaveAttribute('src', '/Logo.png');
  image.src = '/missing-food.png';
  fireEvent.error(image);
  expect(image).toHaveAttribute('src', '/Logo.png');
  expect(screen.getByRole('button', { name: 'Remove Dhokla from cart' })).toBeInTheDocument();
});

test('creates an order when checkout is clicked', async () => {
  localStorage.setItem('access_token', 'access-token');
  global.fetch = jest.fn((url) => {
    const path = new URL(url).pathname;
    if (path === '/food/checkout-config/') return Promise.resolve({ ok: true, json: async () => ({ shipping_charge: '30.00', gst_rate: '18.00' }) });
    if (path === '/api/user/addresses/') return Promise.resolve({ ok: true, json: async () => [{ id: 3, address: '1 Main Street', city: 'Ahmedabad', pincode: '380001' }] });
    if (path === '/food/carts/') return Promise.resolve({ ok: true, json: async () => [{ CartID: 1, Menu: 7, Quantity: 1, Cart_Total: '100.00' }] });
    if (path === '/food/menu/7/') return Promise.resolve({ ok: true, json: async () => ({ MenuID: 7, foodname: 'Dhokla', Description: 'Fresh', Price: '100.00', image: null }) });
    if (path === '/food/create_order/') return Promise.resolve({ ok: true, json: async () => ({ OrderID: 10, Total: '148.00' }) });
    throw new Error(`Unexpected request: ${path}`);
  });

  render(<MemoryRouter><Cart /></MemoryRouter>);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Checkout' })).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Checkout' }));

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
    'http://127.0.0.1:8000/food/create_order/',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ address_id: 3 }) }),
  ));
  await waitFor(() => expect(localStorage.getItem('checkout_order_id')).toBe('10'));
});
